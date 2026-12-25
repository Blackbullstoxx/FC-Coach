import {context,defaultProfile,eligible,games,localStamp,makeMatch,nameEq,opponentDirectory,orient,pairShots,prematch,resultOf,strength,summary,validateCareer,validateShot,deltaSec,fields} from "./fc-core.js";
                                                                                               
const now=()=>new Date().toLocaleString("sv-SE",{timeZone:"Europe/Berlin"}).replace(" ","T");
// Local deterministic store, isolated from the live Sites database.
let rows                 ;
export function loadSnapshot(snapshot    ){
 if(snapshot?.schemaVersion!==1||!Array.isArray(snapshot.records))throw Error("Expected schemaVersion 1 export");
 rows=new Map();
 for(const row of snapshot.records){
  if(!row||typeof row.kind!=="string"||typeof row.id!=="string"||typeof row.stamp!=="string"||typeof row.payload!=="string")throw Error("Invalid export row");
  const key=row.kind+"\0"+row.id;if(rows.has(key))throw Error("Duplicate export record");
  const data=JSON.parse(row.payload);rows.set(key,{...row,data});
 }
}
const db=()=>({batch:async(writes      )=>{const next=new Map(rows);for(const w of writes){if(w)next.set(w.kind+"\0"+w.id,w);}rows=next;}});
async function records(_owner       )               {if(!rows)throw Error("No snapshot loaded");return structuredClone([...rows.values()].sort((a,b)=>a.stamp.localeCompare(b.stamp)));}
function stmt(_owner       ,kind       ,id       ,stamp       ,data    ){return {kind,id,stamp,payload:JSON.stringify(data),data:structuredClone(data)}}
async function put(owner       ,kind       ,id       ,stamp       ,data    ){await db().batch([stmt(owner,kind,id,stamp,data)])}
export async function getState(owner       ){
 const rows=await records(owner);
 const profile=rows.find(r=>r.kind==="profile")?.data                           ;
 const shots=rows.filter(r=>r.kind==="shot").map(r=>r.data        );
 const matches=rows.filter(r=>r.kind==="match").map(r=>r.data         ).sort((a,b)=>b.capturedAt.localeCompare(a.capturedAt));
 const focuses=rows.filter(r=>r.kind==="focus").map(r=>r.data         ).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
 const tactics=shots.filter(s=>s.type==="tactic").sort((a,b)=>b.capturedAt.localeCompare(a.capturedAt));
 const used=new Set(matches.flatMap(m=>m.sourceIds));const pending=shots.filter(s=>["facts","opponent","results"].includes(s.type)&&!used.has(s.id));
 return {profile:profile??defaultProfile,matches,focuses,tactics,pending,analysis:context(matches),opponents:opponentDirectory(matches)};
}
const str=(v    ,n       )=>typeof v==="string"?v.trim().slice(0,n):"";
export async function execute(owner       ,action       ,args    ={})             {
 if(action==="get_state")return getState(owner);
 if(action==="set_profile"){
 const p=args.profile??args;const current=(await getState(owner)).profile;
 const profile              ={...current,username:str(p.username??current.username,100),team:str(p.team??current.team,100),platform:str(p.platform??current.platform,50),controls:str(p.controls??current.controls,50)};
 if(!profile.username||!profile.team||!profile.platform||!profile.controls)throw Error("Username, team, platform and controls are required");
 if(p.baseline){validateCareer(p.baseline);profile.baseline={...p.baseline,capturedAt:localStamp(p.baseline.capturedAt)}}
 await put(owner,"profile","profile",now(),profile);return {profile};
 }
 if(action==="import_screenshots"){
 if(!Array.isArray(args.screenshots)||!args.screenshots.length||args.screenshots.length>150)throw Error("Provide 1–150 extracted screenshots per batch");
 const rows=await records(owner);const profile=rows.find(r=>r.kind==="profile")?.data??defaultProfile;
 const stored=rows.filter(r=>r.kind==="shot").map(r=>r.data        );const matches=rows.filter(r=>r.kind==="match").map(r=>r.data         );
 const additions       =[],duplicates      =[],errors      =[];
 for(let i=0;i<args.screenshots.length;i++){try{const s=validateShot(args.screenshots[i]);const prior=[...stored,...additions].find(p=>p.type===s.type&&p.capturedAt===s.capturedAt||s.fingerprint&&p.fingerprint===s.fingerprint);if(prior){duplicates.push({index:i,id:prior.id});continue}
 const id=s.type+"-"+s.capturedAt;additions.push({...s,id});
 }catch(e){errors.push({index:i,message:(e         ).message})}}
 const all=[...stored,...additions];const updates        =[];const used=new Set(matches.flatMap(m=>m.sourceIds));
 // An optional result screenshot can resolve a previously imported mirror match.
 for(const m of matches.filter(m=>m.status!=="ready")){
 const candidates=all.filter(s=>s.type==="results"&&!used.has(s.id)&&deltaSec(s.capturedAt,m.capturedAt)<=120&&nameEq(s.data.opponentUsername,m.opponent.username)&&(!profile.username||nameEq(s.data.username,profile.username)));
 if(candidates.length!==1)continue;const r=candidates[0];const f=all.find(s=>s.id===m.sourceIds[0]),o=all.find(s=>s.id===m.sourceIds[1]);
 if(!f||!o)continue;const revised=makeMatch(f,o,r,profile,all.filter(s=>s.type==="tactic"));if(m.side){revised.side=m.side;revised.status=revised.outcome?"ready":"needs_result"}updates.push(revised);used.add(r.id);
 }
 const updatedIds=new Set(updates.map(m=>m.id));const existing=matches.map(m=>updatedIds.has(m.id)?updates.find(u=>u.id===m.id) :m);
 const paired=pairShots(all,profile,existing);
 // Assign a tactic entered after the match import by its capture timestamp.
 const tactics=all.filter(s=>s.type==="tactic").sort((a,b)=>b.capturedAt.localeCompare(a.capturedAt));
 const allMatches=[...existing,...paired.matches];const finalUpdates=allMatches.map(m=>{const t=tactics.find(t=>t.capturedAt<=m.capturedAt);return {...m,tacticId:t?.id??null}}).filter(m=>paired.matches.some(n=>n.id===m.id)||updates.some(n=>n.id===m.id)||matches.find(n=>n.id===m.id)?.tacticId!==m.tacticId);
 const writes=[...additions.map(s=>stmt(owner,"shot",s.id,s.capturedAt,s)),...finalUpdates.map(m=>stmt(owner,"match",m.id,m.capturedAt,m))];
 if(writes.length)await db().batch(writes);
 return {accepted:additions.length,duplicates,errors,newMatches:paired.matches.length,updated:updates.length,needsConfirmation:[...paired.matches,...updates].filter(m=>m.status!=="ready"),unpaired:paired.pending.map(s=>({id:s.id,type:s.type,capturedAt:s.capturedAt,data:s.type==="opponent"?{username:s.data.username}:s.type==="facts"?{left:s.data.left.team,right:s.data.right.team,score:[s.data.left.goals,s.data.right.goals]}:undefined}))};
 }
 if(action==="set_tactics"){
 const effectiveAt=typeof args.effectiveAt==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(args.effectiveAt)?args.effectiveAt+"T00:00:00":args.effectiveAt;
 const parsed=validateShot({type:"tactic",capturedAt:effectiveAt,data:args.tactic,notes:"User-confirmed effective date; not an original image capture timestamp"});
 const t     ={...parsed,id:"tactic-"+parsed.capturedAt};
 await put(owner,"shot",t.id,t.capturedAt,t);
 const state=await getState(owner);const writes=state.matches.map(m=>{const assigned=state.tactics.find(t=>t.capturedAt<=m.capturedAt)?.id??null;return assigned!==m.tacticId?stmt(owner,"match",m.id,m.capturedAt,{...m,tacticId:assigned}):null}).filter(x=>x!==null);if(writes.length)await db().batch(writes);
 return{tactic:t};
 }
 if(action==="pair_pending"){
 const rows=await records(owner);const profile=rows.find(r=>r.kind==="profile")?.data??defaultProfile;
 const stored=rows.filter(r=>r.kind==="shot").map(r=>r.data        ),matches=rows.filter(r=>r.kind==="match").map(r=>r.data         );
 const used=new Set(matches.flatMap(m=>m.sourceIds));const f=stored.find(s=>s.id===args.factsId&&s.type==="facts"),o=stored.find(s=>s.id===args.opponentId&&s.type==="opponent"),r=args.resultId?stored.find(s=>s.id===args.resultId&&s.type==="results"):undefined;
 if(!f||!o||args.resultId&&!r||[f,o,...(r?[r]:[])].some(s=>used.has(s.id)))throw Error("Select unpaired screenshot records of the correct type");
 if(r&&!nameEq(r.data.opponentUsername,o.data.username))throw Error("Result opponent does not match profile");
 if(args.side&&!["left","right"].includes(args.side))throw Error("Invalid side");
 const m=makeMatch(args.side?{...f,data:{...f.data,side:args.side}}:f,o,r,profile,stored.filter(s=>s.type==="tactic"));
 await put(owner,"match",m.id,m.capturedAt,m);return{match:m};
 }
 if(action==="correct_match"){
 const rows=await records(owner);const m=rows.find(r=>r.kind==="match"&&r.id===args.id)?.data                   ;if(!m)throw Error("Match not found");
 if(!str(args.reason,1000))throw Error("Explain the verified correction");
 const facts=args.facts??m.facts,opponent=args.opponent??m.opponent;
 validateShot({type:"facts",capturedAt:m.capturedAt,data:facts});validateShot({type:"opponent",capturedAt:m.capturedAt,data:opponent});
 const profile=rows.find(r=>r.kind==="profile")?.data??defaultProfile;const shots=rows.filter(r=>r.kind==="shot").map(r=>r.data        );
 const f     ={id:m.sourceIds[0],type:"facts",capturedAt:m.capturedAt,data:{...facts,side:args.side??m.side??facts.side}},o     ={id:m.sourceIds[1],type:"opponent",capturedAt:m.capturedAt,data:opponent};const r=m.officialResult?{id:m.sourceIds[2],type:"results"         ,capturedAt:m.capturedAt,data:m.officialResult}:undefined;
 const next=makeMatch(f,o,r,profile,shots.filter(s=>s.type==="tactic"));
 if(args.outcome){if(!["W","D","L"].includes(args.outcome))throw Error("Invalid outcome");next.outcome=args.outcome;next.preCareer=prematch(opponent,next.outcome);next.status=!next.side?"needs_side":"ready"}
 await db().batch([stmt(owner,"revision",crypto.randomUUID(),now(),{previous:m,reason:str(args.reason,1000)}),stmt(owner,"match",next.id,next.capturedAt,next)]);return{match:next};
 }
 if(action==="resolve_match"){
 const rows=await records(owner);const m=rows.find(r=>r.kind==="match"&&r.id===args.id)?.data                   ;if(!m)throw Error("Match not found");
 if(args.side!==undefined&&args.side!==null&&!["left","right"].includes(args.side))throw Error("Side must be left or right");if(args.outcome!==undefined&&args.outcome!==null&&!["W","D","L"].includes(args.outcome))throw Error("Outcome must be W, D or L");
 if(args.side)m.side=args.side;
 if(args.outcome)m.outcome=args.outcome;else if(m.complete&&m.side&&!m.officialResult)m.outcome=resultOf(m.facts[m.side].goals,m.facts[m.side==="left"?"right":"left"].goals);
 m.preCareer=prematch(m.opponent,m.outcome);m.status=!m.side?"needs_side":!m.outcome?"needs_result":"ready";if(args.notes)m.notes=str(args.notes,1000);await put(owner,"match",m.id,m.capturedAt,m);return {match:m};
 }
 if(action==="save_focus"){
 const s=await getState(owner);if(!str(args.title,200)||!str(args.advice,2000)||!str(args.rationale,2000))throw Error("Title, actionable advice and rationale required");
 if(!Array.isArray(args.metrics)||!args.metrics.length||!args.metrics.every((x    )=>typeof x==="string"))throw Error("Specify evaluation metrics");
 const active=s.focuses.find(f=>f.status==="active");if(active)throw Error("Review or complete the current coaching focus before creating a new one");
 const createdAt=now();const focus      ={id:crypto.randomUUID(),createdAt,title:str(args.title,200),advice:str(args.advice,2000),rationale:str(args.rationale,2000),metrics:args.metrics.slice(0,8),targetMatches:Math.max(5,Math.min(100,Number(args.targetMatches)||20)),status:"active",baseline:summary(s.matches.slice(0,30)).metrics};
 await put(owner,"focus",focus.id,focus.createdAt,focus);return {focus};
 }
 if(action==="review_focus"){
 const s=await getState(owner);const f=s.focuses.find(f=>f.id===args.id);if(!f)throw Error("Coaching focus not found");if(!str(args.review,5000))throw Error("Review required");
 f.review=str(args.review,5000);if(args.complete===true)f.status="completed";await put(owner,"focus",f.id,f.createdAt,f);return{focus:f};
 }
 if(action==="get_context"){
 const s=await getState(owner);const n=Math.max(1,Math.min(100,Number(args.limit)||30));const filter=s.matches.slice(0,n);return {profile:s.profile,analysis:s.analysis,latestMatches:filter,focuses:s.focuses,tactics:s.tactics,pending:s.pending.map(p=>({id:p.id,type:p.type,capturedAt:p.capturedAt})),notes:["Use only verified completed matches with identified side for performance metrics. Result-only and incomplete matches are excluded from performance metrics. Compare opponent strata with sufficient samples rather than raw results. Career WDL is corrected for the completed encounter; the displayed division, titles and promotion counts are post-match snapshots and may have changed.","Do not infer specific controller behaviours from aggregate data. Recommend one practical, testable adjustment with a clear rationale and evaluation metrics; distinguish observation from hypothesis. Use Classic PS5 controls only when verified. Avoid claiming causal improvement or an absolute opponent skill score. Assess data sufficiency before saving advice."]};
 }
 if(action==="get_opponents"){const s=await getState(owner);const q=str(args.query,200).toLowerCase();return {opponents:s.opponents.filter(o=>!q||o.username.toLowerCase().includes(q)).slice(0,100)}}
 if(action==="list_matches"){const s=await getState(owner);const q=str(args.opponent,200).toLowerCase();return{matches:s.matches.filter(m=>!q||m.opponent.username.toLowerCase().includes(q)).slice(0,Math.max(1,Math.min(100,Number(args.limit)||30)))}}
 if(action==="export_data"){return {schemaVersion:1,records:await records(owner)}}
 throw Error("Unknown action");
}
