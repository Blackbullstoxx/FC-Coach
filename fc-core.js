                                
                                
export const fields=[
 ["possession","Possession","%"],["recovery","Ball recovery time"," s"],["shots","Shots",""],["xg","Expected goals",""],
 ["passes","Passes",""],["duels","Duels / tackles",""],["duelsWon","Duels won",""],["interceptions","Interceptions",""],["saves","Saves",""],
 ["fouls","Fouls",""],["offsides","Offsides",""],["corners","Corners",""],["freeKicks","Free kicks",""],["penalties","Penalties",""],
 ["yellowCards","Yellow cards",""],["redCards","Red cards",""],["dribbleAccuracy","Dribble success","%"],["shotAccuracy","Shot accuracy","%"],["passAccuracy","Pass accuracy","%"]
]         ;
                                             
                                                                                      
                                                                                    
                                                                                                                                                                     
                                                                                                                                          
                                                                                                                                                              
                                                                                                                                                                                                                              
                                                                                                                             
                                                                                                                                              
                                                                                                                                                                                                                                                                                        
                                                                                                                                                                                                                 
                                                                    
export const defaultProfile              ={username:"",team:"FC Barcelona",platform:"PS5",controls:"Classic"};
export const cleanName=(s       )=>s.toLowerCase().replace(/[^a-z0-9]/g,"");
export const nameEq=(a       ,b       )=>a.trim().toLowerCase()===b.trim().toLowerCase();
export const teamEq=(a       ,b       )=>{const n=(s       )=>cleanName(s).replace(/^fc/,"").replace(/fc$/,"");return n(a)===n(b)};
export const localStamp=(s       )=>{const x=s.trim().replace(/^(\d{4}):(\d{2}):(\d{2})/,"$1-$2-$3").replace(" ","T");if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(x)||Number.isNaN(Date.parse(x+"Z"))||new Date(x+"Z").toISOString().slice(0,19)!==x)throw Error("Use exact capture time YYYY-MM-DDTHH:mm:ss (PS5 local clock, no timezone).");return x};
export const epoch=(s       )=>Date.parse(s+"Z");
export const deltaSec=(a       ,b       )=>Math.abs(epoch(a)-epoch(b))/1000;
export const resultOf=(a       ,b       )        =>a>b?"W":a<b?"L":"D";
export const timeSeconds=(s       )=>{const m=/^(\d{1,3}):(\d{2})$/.exec(s);if(!m||Number(m[2])>=60)throw Error("Match time must be MM:SS");return Number(m[1])*60+Number(m[2])};
const isInt=(n    ,min=0,max=1e7)=>Number.isInteger(n)&&n>=min&&n<=max;
const numberOrNull=(n    ,min       ,max       )=>n==null||(typeof n==="number"&&Number.isFinite(n)&&n>=min&&n<=max);
function nonempty(s    ,label       ){if(typeof s!=="string"||!s.trim()||s.length>200)throw Error(label+" is missing or invalid");}
export function validateCareer(c    ){if(!c||!["wins","draws","losses"].every(k=>isInt(c[k]))||!isInt(c.division,1,10))throw Error("Invalid career W-D-L or division");for(const k of ["season","promotions","relegations","titles","seasonWins","seasonDraws","seasonLosses"])if(c[k]!=null&&!isInt(c[k]))throw Error("Invalid "+k);}
export function validateTeam(t    ){if(!t)throw Error("Missing team statistics");nonempty(t.team,"Team");if(!isInt(t.goals,0,100))throw Error("Invalid goals");for(const [k,,unit] of fields){const v=t[k];if(!numberOrNull(v,0,unit==="%"?100:10000))throw Error("Invalid "+k);if(v!=null&&k!=="xg"&&k!=="recovery"&&!Number.isInteger(v))throw Error("Expected an integer for "+k)}if(t.duels!=null&&t.duelsWon!=null&&t.duelsWon>t.duels)throw Error("Won duels exceed attempts");}
export function validateShot(s    )                {if(!s||!["facts","opponent","results","tactic","career"].includes(s.type))throw Error("Unknown screenshot type");const capturedAt=localStamp(s.capturedAt);const data=s.data;
 if(!data||typeof data!=="object")throw Error("Missing extracted data");
 if(s.type==="facts"){validateTeam(data.left);validateTeam(data.right);timeSeconds(data.matchTime);if(data.left.possession!=null&&data.right.possession!=null&&Math.abs(data.left.possession+data.right.possession-100)>1)throw Error("Possession must total approximately 100%");if(data.side!=null&&!["left","right"].includes(data.side))throw Error("Invalid side");}
 if(s.type==="opponent"){validateCareer(data);nonempty(data.username,"Opponent username")}
 if(s.type==="results"){for(const k of ["username","opponentUsername","yourTeam","opponentTeam"])nonempty(data[k],k);if(!isInt(data.yourGoals,0,100)||!isInt(data.opponentGoals,0,100))throw Error("Invalid result");if(data.outcome!=null&&!["W","D","L"].includes(data.outcome))throw Error("Invalid outcome")}
 if(s.type==="career"){validateCareer(data)}
 if(s.type==="tactic"){for(const k of ["formation","buildUp","defensiveApproach"])nonempty(data[k],k);if(data.depth!=null&&!isInt(data.depth,1,100))throw Error("Depth must be 1–100")}
 return {type:s.type,capturedAt,fingerprint:typeof s.fingerprint==="string"&&/^[a-f0-9]{64}$/i.test(s.fingerprint)?s.fingerprint.toLowerCase():undefined,data,notes:typeof s.notes==="string"?s.notes.slice(0,1000):undefined};
}
export function prematch(o         ,outcome             )            {if(!outcome)return null;const c={wins:o.wins-(outcome==="L"?1:0),draws:o.draws-(outcome==="D"?1:0),losses:o.losses-(outcome==="W"?1:0),division:o.division,season:o.season,promotions:o.promotions,relegations:o.relegations,titles:o.titles};return Math.min(c.wins,c.draws,c.losses)<0?null:c}
export function orient(f      ,profile              ,r              )          {
 if(f.side)return f.side;
 if(r){const l=teamEq(f.left.team,r.yourTeam)&&teamEq(f.right.team,r.opponentTeam)&&f.left.goals===r.yourGoals&&f.right.goals===r.opponentGoals;
 const q=teamEq(f.right.team,r.yourTeam)&&teamEq(f.left.team,r.opponentTeam)&&f.right.goals===r.yourGoals&&f.left.goals===r.opponentGoals;
 if(l!==q)return l?"left":"right";}
 const l=teamEq(f.left.team,profile.team),q=teamEq(f.right.team,profile.team);return l!==q?(l?"left":"right"):null;
}
export function makeMatch(f     ,o     ,r               ,profile              ,tactics       )      {
 const facts=f.data         , opponent=o.data            ;const rr=r?.data                          ;
 const side=orient(facts,profile,rr);const complete=timeSeconds(facts.matchTime)>=90*60;const derived=side?resultOf(facts[side].goals,facts[side==="left"?"right":"left"].goals):facts.left.goals===facts.right.goals?"D":null;
 const outcome=rr?(rr.outcome??resultOf(rr.yourGoals,rr.opponentGoals)):complete?derived:null;
 const preCareer=prematch(opponent,outcome);
 const tactic=tactics.filter(t=>t.capturedAt<=f.capturedAt).sort((a,b)=>b.capturedAt.localeCompare(a.capturedAt))[0];
 return {id:f.id,capturedAt:f.capturedAt,facts,opponent,preCareer,side,outcome,officialResult:rr,complete,status:!side?"needs_side":!outcome?"needs_result":"ready",sourceIds:[f.id,o.id,...(r?[r.id]:[])],tacticId:tactic?.id??null};
}
export function pairShots(shots       ,profile              ,existing        =[]){
 const used=new Set(existing.flatMap(m=>m.sourceIds));const fresh=shots.filter(s=>!used.has(s.id));const facts=fresh.filter(s=>s.type==="facts"),opps=fresh.filter(s=>s.type==="opponent"),rs=fresh.filter(s=>s.type==="results"),tactics=shots.filter(s=>s.type==="tactic");const pairs        =[];
 const within=(a     ,b     )=>deltaSec(a.capturedAt,b.capturedAt)<=120;
 for(const f of facts.sort((a,b)=>a.capturedAt.localeCompare(b.capturedAt))){const candidates=opps.filter(o=>within(f,o)&&!used.has(o.id));if(candidates.length!==1)continue;const o=candidates[0];if(facts.filter(other=>within(other,o)&&!used.has(other.id)).length!==1)continue;
 const resultCandidates=rs.filter(r=>!used.has(r.id)&&within(f,r)&&nameEq(r.data.opponentUsername,o.data.username)&&(!profile.username||nameEq(r.data.username,profile.username)));
 const r=resultCandidates.length===1?resultCandidates[0]:undefined;const m=makeMatch(f,o,r,profile,tactics);pairs.push(m);for(const id of m.sourceIds)used.add(id);}
 return {matches:pairs,pending:fresh.filter(s=>["facts","opponent","results"].includes(s.type)&&!used.has(s.id))};
}
export const games=(c       )=>c.wins+c.draws+c.losses;
export const ppm=(c       )=>games(c)?(3*c.wins+c.draws)/games(c):null;
export const winRate=(c       )=>games(c)?100*c.wins/games(c):null;
export const strength=(c            )=>{if(!c)return{label:"Unknown",ppg:null,band:"unknown",matches:0};const n=games(c),p=ppm(c);return{label:n<15?"Limited history":p >=2?"High career PPG":p >=1.4?"Mid career PPG":"Low career PPG",ppg:p,matches:n,band:n<15?"limited":(c.division<=3?"D1–3":c.division<=6?"D4–6":"D7–10")+" · "+(p >=2?"2.0+ PPG":p >=1.4?"1.4–1.99 PPG":"<1.4 PPG")}};
export function oriented(m      ){if(!m.side)return null;return {you:m.facts[m.side],opp:m.facts[m.side==="left"?"right":"left"]}}
export function eligible(m      ){return m.complete&&m.side!==null&&m.status==="ready"}
const mean=(a         )=>a.length?a.reduce((s,n)=>s+n,0)/a.length:null;
const ratio=(p                  ,mult=1)=>{const d=p.reduce((s,x)=>s+x[1],0);return d?p.reduce((s,x)=>s+x[0],0)/d*mult:null};
export function summary(matches        ){
 const valid=matches.filter(eligible);const scores=matches.filter(m=>m.outcome);const win=scores.filter(m=>m.outcome==="W").length,draw=scores.filter(m=>m.outcome==="D").length,loss=scores.filter(m=>m.outcome==="L").length;
 const data=valid.map(m=>oriented(m) );
 const metrics                           ={},counts                      ={};
 for(const [k] of fields){for(const side of ["you","opp"]         ){const v=data.map(x=>x[side][k]).filter((n)            =>typeof n==="number");metrics[side+"_"+k]=mean(v);counts[side+"_"+k]=v.length}}
 const each=(key       ,fn                                                  )=>{const v=data.map(fn).filter((n)            =>typeof n==="number"&&Number.isFinite(n));metrics[key]=mean(v);counts[key]=v.length};
 each("xgDiff",x=>x.you.xg!=null&&x.opp.xg!=null?x.you.xg-x.opp.xg:null);each("goalsMinusXg",x=>x.you.xg!=null?x.you.goals-x.you.xg:null);each("goalsFor",x=>x.you.goals);each("goalsAgainst",x=>x.opp.goals);
 for(const side of ["you","opp"]         ){for(const [key,a,b,mult] of [["xgPerShot","xg","shots",1],["duelSuccess","duelsWon","duels",100],["goalConversion","goals","shots",100]]         ){const v=data.map(x=>[x[side][a],x[side][b]]).filter(x=>x.every(n=>typeof n==="number"))                     ;metrics[side+"_"+key]=ratio(v,mult);counts[side+"_"+key]=v.length}}
 return {total:matches.length,valid:valid.length,knownResults:scores.length,win,draw,loss,winRate:scores.length?100*win/scores.length:null,pointsPerMatch:scores.length?(3*win+draw)/scores.length:null,metrics,counts};
}
export function context(matches        ){const sorted=[...matches].sort((a,b)=>a.capturedAt.localeCompare(b.capturedAt));const windows=[10,30,100].map(n=>({window:n,current:summary(sorted.slice(-n)),previous:summary(sorted.slice(-2*n,-n))}));const strata=new Map                ();for(const m of sorted){const k=strength(m.preCareer).band;strata.set(k,[...(strata.get(k)??[]),m])}const trends=[];for(let i=0;i<sorted.length;i+=10)trends.push({label:String(i+1)+"–"+String(Math.min(i+10,sorted.length)),...summary(sorted.slice(i,i+10))});return {all:summary(sorted),windows,trends,strata:[...strata.entries()].map(([key,v])=>({key,...summary(v)}))}}
export function opponentDirectory(matches        ){const groups=new Map                ();for(const m of matches){const k=m.opponent.username.toLowerCase();groups.set(k,[...(groups.get(k)??[]),m])}return [...groups.values()].map(ms=>{ms.sort((a,b)=>b.capturedAt.localeCompare(a.capturedAt));const latest=ms[0];return{username:latest.opponent.username,career:latest.opponent,preCareer:latest.preCareer,strength:strength(latest.preCareer),lastSeen:latest.capturedAt,summary:summary(ms),matches:ms.map(m=>({id:m.id,date:m.capturedAt,outcome:m.outcome,score:m.side?[m.facts[m.side].goals,m.facts[m.side==="left"?"right":"left"].goals]:null}))}}).sort((a,b)=>b.lastSeen.localeCompare(a.lastSeen))}
