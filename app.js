import {eligible,fields,games,oriented,ppm,summary,winRate} from './fc-core.js';
import {parseSnapshot} from './data.js';
import * as dbx from './dropbox.js?v=20261225-auth2';
const tabs=['Overview','Matches','Analytics','Opponents','Coach','Import','Settings'];
const symbols=['◉','▤','⌁','◎','✦','＋','⚙'];
const root=document.querySelector('#app');
let tab='Overview',state=null,source=null,period='30',opponentSort='strength',q='',expanded='',error='',notice='',busy=true,remembered=false,staySignedIn=false,lastSync=0;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(n,d=1,s='')=>n==null?'—':Number(n).toFixed(d)+s;
const date=s=>{if(!s)return '—';const [d,t]=String(s).split('T');return esc(d.split('-').reverse().join('.')+(t?' · '+t.slice(0,5):''))};
const result=m=>m.outcome??'?';
const classResult=r=>r==='W'?'win':r==='L'?'loss':r==='D'?'draw':'unknown';
const labelMetric=k=>({xgDiff:'xG difference',goalsMinusXg:'Goals minus xG',goalsFor:'Goals scored',goalsAgainst:'Goals conceded',you_xgPerShot:'xG per shot',opp_xgPerShot:'Opponent xG per shot',you_duelSuccess:'Duel success',opp_duelSuccess:'Opponent duel success',you_goalConversion:'Goals / shots'})[k]??fields.find(([i])=>k==='you_'+i||k==='opp_'+i)?.[1]??k;
const card=(content,cls='')=>`<section class="panel ${cls}">${content}</section>`;
const empty=content=>`<div class="empty">${content}</div>`;
const btn=(label,action,cls='secondary',val='')=>`<button class="${cls}" data-action="${esc(action)}" data-value="${esc(val)}" ${busy&&['sync','connect','disconnect'].includes(action)?'disabled':''}>${esc(label)}</button>`;
const title=(label,aside='')=>`<div class="section-title"><h2>${esc(label)}</h2>${aside}</div>`;
const metric=(name,value,detail)=>card(`<span>${esc(name)}</span><strong>${esc(value)}</strong><small>${esc(detail)}</small>`,'metric');
const badge=r=>`<span class="result ${classResult(r)}">${esc(r??'?')}</span>`;
const score=m=>{const p=oriented(m);return `<span class="score">${esc((p?.you??m.facts.left).goals)}–${esc((p?.opp??m.facts.right).goals)}</span>`};
const baseItem=(name,v)=>`<span><strong>${esc(v)}</strong>${esc(name)}</span>`;
const periodSelect=()=>`<select id="period" aria-label="Period">${[['10','Last 10'],['30','Last 30'],['100','Last 100'],['all','All matches']].map(([v,l])=>`<option value="${v}" ${period===v?'selected':''}>${l}</option>`).join('')}</select>`;
const search=placeholder=>`<input id="search" aria-label="${esc(placeholder)}" placeholder="${esc(placeholder)}" value="${esc(q)}">`;
function matchDetail(m){const p=oriented(m),l=p?.you??m.facts.left,r=p?.opp??m.facts.right;return `<div class="detail"><div class="detail-head"><div><small>${date(m.capturedAt)} · ${esc(m.facts.matchTime)}</small><h3>${esc(l.team)} vs ${esc(r.team)}</h3><span>${m.complete?'Completed':'Incomplete / review result'}</span></div><b class="result-number">${esc(l.goals)}–${esc(r.goals)}</b></div>${m.status!=='ready'?`<div class="warningbox"><b>Confirmation needed</b><p>Confirm your side or the official outcome in the FC Coach plugin (Dropbox-based). Unknown statistics are not included in performance analysis.</p>${btn('Copy review prompt','copy-review','secondary',m.id)}</div>`:''}<div class="stats-header"><b>${p?'You':'Left'}</b><span>Match facts</span><b>${p?'Opponent':'Right'}</b></div>${fields.map(([k,label,unit])=>`<div class="stat-line"><b>${l[k]==null?'—':esc(l[k]+unit)}</b><span>${esc(label)}</span><b>${r[k]==null?'—':esc(r[k]+unit)}</b></div>`).join('')}<p class="muted">Opponent record (as seen after match): ${esc(m.opponent.wins)}–${esc(m.opponent.draws)}–${esc(m.opponent.losses)} · Division ${esc(m.opponent.division)}</p><p class="muted">Estimated pre-match record: ${m.preCareer?esc(m.preCareer.wins+'–'+m.preCareer.draws+'–'+m.preCareer.losses):'Unavailable'} · ${ratingStars(opponentTier({preCareer:m.preCareer,career:m.opponent}))}</p></div>`}
function matchRow(m){
  const opponent={preCareer:m.preCareer,career:m.opponent},tier=opponentTier(opponent),rate=opponentWin(opponent);
  return `<div class="match"><button class="match-row" data-action="expand" data-value="${esc(m.id)}" aria-expanded="${expanded===m.id}">${badge(result(m))}<div class="match-name"><b>${esc(m.opponent.username)}</b><div class="match-opponent-context">${ratingStars(tier)}<small>${rate==null?'Win rate unavailable':fmt(rate,1,'%')+' career win rate'+(tier.confidence==='Provisional'?' · Provisional':'')}</small></div><small>${date(m.capturedAt)} · Div ${esc(m.opponent.division)}${m.status!=='ready'?' · Review':''}${!m.complete?' · Incomplete':''}</small></div>${score(m)}<span class="chevron">${expanded===m.id?'−':'+'}</span></button>${expanded===m.id?matchDetail(m):''}</div>`;
}
function trend(data){const values=data.flatMap(t=>[t.metrics.you_xg,t.metrics.opp_xg]).filter(n=>n!=null&&Number.isFinite(n));if(!values.length)return empty('Not enough data for a trend.');const W=600,H=240,L=42,R=12,T=16,B=36,plotW=W-L-R,plotH=H-T-B,max=Math.max(1,Math.ceil(Math.max(...values))),x=i=>L+(data.length===1?plotW/2:i/(data.length-1)*plotW),y=n=>T+(1-n/max)*plotH;let grid='',series='';for(let i=0;i<=4;i++){const n=max*i/4;grid+=`<line x1="${L}" x2="${W-R}" y1="${y(n)}" y2="${y(n)}" stroke="#294053" stroke-dasharray="3 5"/><text x="${L-8}" y="${y(n)+4}" text-anchor="end">${fmt(n,1)}</text>`}for(const [key,color] of [['you_xg','#b9f46b'],['opp_xg','#ef9b74']]){let last=null;data.forEach((v,i)=>{const n=v.metrics[key];if(n==null){last=null;return}const point=[x(i),y(n)];if(last)series+=`<line x1="${last[0]}" y1="${last[1]}" x2="${point[0]}" y2="${point[1]}" stroke="${color}" stroke-width="3"/>`;series+=`<circle cx="${point[0]}" cy="${point[1]}" r="4" fill="${color}"><title>${esc(v.label)}: ${fmt(n,2)}</title></circle>`;last=point})}const labels=data.map((v,i)=>data.length<8||i%Math.ceil(data.length/7)===0?`<text x="${x(i)}" y="${H-10}" text-anchor="middle">${esc(v.label)}</text>`:'').join('');return `<div class="chart-legend"><span>● xG created</span><span>● xG conceded</span></div><div class="chart"><svg viewBox="0 0 ${W} ${H}" width="100%" height="100%" role="img" aria-label="Expected goals created and conceded by ten-match block" class="trend-svg">${grid}${series}${labels}</svg></div>`}
function activeFocus(active,matches){const count=matches.filter(m=>eligible(m)&&m.capturedAt>active.createdAt).length;return `<h3>${esc(active.title)}</h3><p class="advice">${esc(active.advice)}</p><div class="progress"><div style="width:${Math.min(100,count/Math.max(1,active.targetMatches)*100)}%"></div></div><small>${count} / ${esc(active.targetMatches)} eligible matches since focus</small>`}
// Keep career-based estimates comparable with the opponent tier. Imported
// results may be incomplete, so never invent a newer career record or division.
function latestPlayerCareer(s){
  const valid=c=>c&&[c.wins,c.draws,c.losses].every(n=>Number.isInteger(n)&&n>=0)&&Number.isInteger(c.division)&&c.division>=1&&c.division<=10&&typeof c.capturedAt==='string';
  const candidates=[];
  if(valid(s.profile.baseline))candidates.push(s.profile.baseline);
  for(const r of s.raw?.records??[]){
    if(r.kind!=='shot'||!r.id.startsWith('career-'))continue;
    try{
      const shot=JSON.parse(r.payload);
      const c={...shot.data,capturedAt:shot.capturedAt};
      if(shot.type==='career'&&valid(c))candidates.push(c);
    }catch{}
  }
  return candidates.sort((a,b)=>b.capturedAt.localeCompare(a.capturedAt))[0]??null;
}
function playerRating(s){
  const c=latestPlayerCareer(s),recentForm=[...s.matches].filter(m=>m.status==='ready'&&['W','D','L'].includes(result(m))).sort((a,b)=>a.capturedAt.localeCompare(b.capturedAt)).slice(-10).map(result),tier=opponentTier({preCareer:c,career:c,recentForm});
  return `<section class="player-rating" aria-label="Estimated player level"><div class="player-rating-main"><span class="rating-label">Estimated player level</span>${ratingStars(tier,true)}<small>${c?'Division '+esc(c.division)+' · '+esc(games(c))+' career matches'+(tier.confidence?' · '+tier.confidence:''):'No verified career record'}</small></div><div class="rating-stats"><div><strong>${fmt(c?winRate(c):null,1,'%')}</strong><span>Career win rate</span></div><div><strong>${fmt(c?ppm(c):null,2)}</strong><span>Career PPG</span></div></div><small class="rating-foot">${c?'Verified career · '+date(c.capturedAt)+' · '+esc(c.wins+'–'+c.draws+'–'+c.losses)+' W–D–L':'Import a career screenshot to establish your rating.'}</small></section>`;
}
const signed=n=>n==null?'—':(n>0?'+':'')+fmt(n,2);
function overviewMetric(label,value,detail='',tone=''){
  return `<div class="overview-metric ${tone}"><span>${esc(label)}</span><strong>${esc(value)}</strong>${detail?`<small>${esc(detail)}</small>`:''}</div>`;
}
function overview(s,matches,stats,active){
  const m=stats.metrics, wd=stats.knownResults?stats.win+'–'+stats.draw+'–'+stats.loss:'—';
  const count=stats.valid+' completed · '+stats.knownResults+' results';
  const xgTone=m.xgDiff==null?'':m.xgDiff>0?'positive':m.xgDiff<0?'negative':'';
  return `${playerRating(s)}<div class="overview-metric-head"><div><h2>Performance</h2><small>${esc(count)}</small></div>${periodSelect()}</div><section class="overview-metrics" aria-label="Key performance metrics">
    ${overviewMetric('Win rate',fmt(stats.winRate,1,'%'),wd+' W–D–L','key-metric')}
    ${overviewMetric('Points / match',fmt(stats.pointsPerMatch,2),'','key-metric')}
    ${overviewMetric('xG difference',signed(m.xgDiff),'',xgTone+' key-metric')}
    ${overviewMetric('Goals for',fmt(m.goalsFor,1))}
    ${overviewMetric('Goals against',fmt(m.goalsAgainst,1))}
    ${overviewMetric('Shot accuracy',fmt(m.you_shotAccuracy,1,'%'))}
    ${overviewMetric('xG created',fmt(m.you_xg,2))}
    ${overviewMetric('xG conceded',fmt(m.opp_xg,2))}
    ${overviewMetric('Pass accuracy',fmt(m.you_passAccuracy,1,'%'))}
    ${overviewMetric('Dribble success',fmt(m.you_dribbleAccuracy,1,'%'))}
    ${overviewMetric('Tackle success',fmt(m.you_duelSuccess,1,'%'))}
    ${overviewMetric('Interceptions',fmt(m.you_interceptions,1))}
  </section><p class="overview-metric-note">Per-match averages for completed matches; results and PPG include all confirmed outcomes. Tackle success is pooled.</p><div class="columns overview-below">${card(title('Performance trend','<small>10-match blocks</small>')+trend(s.analysis.trends))}${card(title('Current focus')+(active?activeFocus(active,matches):empty('<b>No active assignment</b><p>Collect enough comparable matches before choosing your first coaching focus.</p>'))+btn('Open coach','tab','secondary','Coach'))}</div>`;
}
function analytics(s,stats){return `<div class="toolbar"><h2>Compare performance</h2>${periodSelect()}</div><p class="muted">${stats.valid} of ${stats.total} matches eligible (completed, identified side). Missing metrics remain unknown, not zero.</p>${card('<h2>Chance creation and defending</h2>'+trend(s.analysis.trends))}${card(`<h2>Performance metrics</h2><div class="stats-header"><b>You</b><span>Per match averages</span><b>Opp.</b></div>${fields.map(([k,label,unit])=>`<div class="stat-line"><b>${fmt(stats.metrics['you_'+k],k==='xg'?2:1,unit)}</b><span>${esc(label)}</span><b>${fmt(stats.metrics['opp_'+k],k==='xg'?2:1,unit)}</b></div>`).join('')}<div class="stat-line"><b>${fmt(stats.metrics.you_xgPerShot,3)}</b><span>xG per shot · pooled</span><b>${fmt(stats.metrics.opp_xgPerShot,3)}</b></div><div class="stat-line"><b>${fmt(stats.metrics.you_duelSuccess,1,'%')}</b><span>Duel success · pooled</span><b>${fmt(stats.metrics.opp_duelSuccess,1,'%')}</b></div>`)}${card('<h2>Opponent context</h2><p class="muted">Career PPG and observed division are grouped, not treated as an absolute skill rating. Small samples are not reliable.</p>'+(s.analysis.strata.length?s.analysis.strata.map(t=>`<div class="list-row"><div><b>${esc(t.key)}</b><small>${t.valid} eligible matches · ${t.knownResults} known results</small></div><span>xG diff ${fmt(t.metrics.xgDiff,2)}</span></div>`).join(''):empty('No opponent strata yet.')))}`}
// Approximate opponent context, not an absolute skill or matchmaking rating.
function recentResults(value){
  const values=Array.isArray(value)?value:typeof value==='string'?value.trim().toUpperCase().split(/[\s,;|–-]+/).flatMap(x=>/^[WDL]+$/.test(x)?x.split(''):[x]):[];
  return values.map(x=>typeof x==='string'?x.toUpperCase():String(x?.outcome??x?.result??'').toUpperCase()).filter(x=>['W','D','L'].includes(x)).slice(-10);
}
function opponentTier(o){
  const c=o.preCareer, observed=o.career??c, n=c?games(c):0;
  if(!c||!n)return {rank:0,label:'No verified career games',score:null};
  const parts=[[50,ppm(c)/3],[20,c.wins/n]];
  const valid=x=>Number.isInteger(x)&&x>=0;
  if(valid(observed?.titles)&&valid(observed?.season)&&observed.season>1)
    parts.push([15,Math.min(1,observed.titles/(observed.season-1))]);
  const form=recentResults(observed?.recentForm??observed?.form??c.recentForm??c.form??o.recentForm);
  if(form.length)parts.push([10,form.reduce((sum,r)=>sum+(r==='W'?3:r==='D'?1:0),0)/(3*form.length)]);
  if(valid(observed?.promotions)&&valid(observed?.relegations)&&observed.promotions+observed.relegations>0)
    parts.push([5,observed.promotions/(observed.promotions+observed.relegations)]);
  const weight=parts.reduce((sum,[w])=>sum+w,0);
  const score=parts.reduce((sum,[w,v])=>sum+w*v,0)/weight;
  const rank=score>=.70?5:score>=.55?4:score>=.40?3:score>=.25?2:1;
  return {rank,score,confidence:n<15?'Provisional':n<50?'Limited sample':'Established',coverage:weight};
}
function ratingStars(tier,large=false){
  const label=tier.rank?tier.rank+' out of 5 stars · '+tier.confidence+' · Score '+Math.round(tier.score*100)+'/100 · Data coverage '+tier.coverage+'%':'Not rated — '+tier.label;
  return `<span class="star-rating stars-${tier.rank}${large?' rating-value':''}" role="img" aria-label="${esc(label)}" title="${esc(label)}"><span aria-hidden="true">${'★'.repeat(tier.rank)}</span><span class="star-empty" aria-hidden="true">${'☆'.repeat(5-tier.rank)}</span></span>`;
}
const opponentWin=o=>o.preCareer?winRate(o.preCareer):null;
const opponentPpg=o=>o.preCareer?ppm(o.preCareer):null;
const opponentGames=o=>o.preCareer?games(o.preCareer):null;
const sortOpponentOptions=[['strength','Estimated star rating'],['recent','Most recent'],['winRate','Career win rate'],['ppg','Career PPG'],['division','Division'],['games','Career games']];
function orderOpponents(a,b){
  const rate=o=>opponentWin(o)??-1,ppg=o=>opponentPpg(o)??-1;
  let order=0;
  if(opponentSort==='strength')order=(opponentTier(b).score??-1)-(opponentTier(a).score??-1)||ppg(b)-ppg(a);
  else if(opponentSort==='winRate')order=rate(b)-rate(a);
  else if(opponentSort==='ppg')order=ppg(b)-ppg(a);
  else if(opponentSort==='division')order=(a.career.division??99)-(b.career.division??99);
  else if(opponentSort==='games')order=(opponentGames(b)??-1)-(opponentGames(a)??-1);
  return order||b.lastSeen.localeCompare(a.lastSeen)||a.username.localeCompare(b.username);
}
function opponentRow(o){
  const c=o.preCareer, observed=o.career, tier=opponentTier(o), n=opponentGames(o), w=opponentWin(o), p=opponentPpg(o);
  const expandedRow=expanded===o.username;
  const record=c?c.wins+'–'+c.draws+'–'+c.losses:'Unavailable';
  const recent=observed.wins+'–'+observed.draws+'–'+observed.losses;
  const info=baseItem('Career W–D–L before match',record)+baseItem('Career games',n??'—')+baseItem('Win rate',fmt(w,1,'%'))+baseItem('Points per game',fmt(p,2));
  const history=baseItem('Promotions',observed.promotions??'—')+baseItem('Relegations',observed.relegations??'—')+baseItem('Titles',observed.titles??'—')+baseItem('Season',observed.season??'—');
  const h2h=baseItem('Your W–D–L',o.summary.win+'–'+o.summary.draw+'–'+o.summary.loss)+baseItem('Your win rate',fmt(o.summary.winRate,1,'%'))+baseItem('Encounters',o.summary.total);
  return `<div class="match"><button class="match-row opponent-row" data-action="expand" data-value="${esc(o.username)}" aria-expanded="${expandedRow}"><div class="avatar">${esc(o.username.slice(0,2).toUpperCase())}</div><div class="match-name"><b>${esc(o.username)}</b>${ratingStars(tier)}<small>Div ${esc(observed.division??'—')} · ${n==null?'Career games unknown':esc(n)+' career games'+(tier.confidence==='Provisional'?' · Provisional':'')}</small></div><div class="opponent-quick"><strong>${fmt(w,1,'%')}</strong><small>Win rate</small><span>${fmt(p,2)} PPG</span></div><span class="chevron">${expandedRow?'−':'+'}</span></button>${expandedRow?`<div class="detail opponent-detail"><h3>Career before your last encounter</h3><div class="opponent-facts">${info}</div><h3>Observed career achievements</h3><div class="opponent-facts">${history}</div><p class="muted">Last observed W–D–L: ${esc(recent)} · Division ${esc(observed.division??'—')} · ${date(o.lastSeen)}. The record includes your encounter; division and achievements are observed snapshots.</p><h3>Head-to-head</h3><div class="opponent-facts">${h2h}</div>${o.matches.map(m=>`<div class="list-row"><span>${date(m.date)}</span>${badge(m.outcome)}<b>${esc(m.score?.join('–')??'—')}</b></div>`).join('')}</div>`:''}</div>`;
}
function opponents(s){
  const list=s.opponents.filter(o=>o.username.toLowerCase().includes(q.toLowerCase())).sort(orderOpponents);
  const controls=`<div class="opponent-controls">${search('Search username')}<select id="opponent-sort" aria-label="Sort opponents">${sortOpponentOptions.map(([v,l])=>`<option value="${v}" ${opponentSort===v?'selected':''}>${l}</option>`).join('')}</select></div>`;
  const method='<details class="opponent-method"><summary>How star ratings are estimated</summary><p class="muted">The same weighted score is used for you and your opponents: career points per game (50%), career win rate (20%), titles per completed season (15%), recent form (10%, up to the last 10 results), and promotions as a share of promotions plus relegations (5%). Current division has no weight. Missing components are omitted and remaining weights rescaled. Stars: 1 below 25, 2 from 25, 3 from 40, 4 from 55, 5 from 70 (out of 100). Ratings below 15 career games are provisional, not capped. Opponent career W–D–L excludes your encounter when known; achievements and available form are observed snapshots. Your recent recorded results are used if no form snapshot is available. Title divisions are unknown.</p></details>';
  return card(title(s.opponents.length+' opponents')+controls+method+(list.length?list.map(opponentRow).join(''):empty(s.opponents.length?'No opponents match your search.':'Your opponent directory will populate automatically.')));
}
function coach(s,active){return card(title('Current focus','<span class="tag">AI COACHING</span>')+(active?activeFocus(active,s.matches)+`<p>${esc(active.rationale)}</p><h3>Evaluation metrics</h3><ul>${active.metrics.map(x=>`<li>${esc(labelMetric(x))}</li>`).join('')}</ul>${active.review?`<p>${esc(active.review)}</p>`:''}`:empty('<b>Start with a reliable baseline</b><p>Ask FC Coach in ChatGPT to assess your data and set one actionable focus when the evidence supports it.</p>'))+'<p class="muted">Coaching runs in ChatGPT, not in this read-only dashboard.</p>')+card('<h2>Coaching history</h2>'+(s.focuses.some(f=>f.status==='completed')?s.focuses.filter(f=>f.status==='completed').map(f=>`<div class="list-row"><div><b>${esc(f.title)}</b><small>${esc(f.review??'Completed')}</small></div><span>${date(f.createdAt)}</span></div>`).join(''):empty('No completed coaching cycles.')))+card('<h2>Tactical profiles</h2>'+(s.tactics.length?s.tactics.map(t=>`<div class="tactic"><div class="section-title"><h3>${esc(t.data.formation)} · ${esc(t.data.name??'Tactical profile')}</h3><small>${date(t.capturedAt)}</small></div><div class="baseline">${baseItem('Build-up',t.data.buildUp)}${baseItem('Defence',t.data.defensiveApproach)}${baseItem('Depth',t.data.depth??'—')}</div>${(t.data.players??[]).map(p=>`<div class="list-row"><b>${esc(p.position)} · ${esc(p.name)}</b><small>${esc(p.role)} · ${esc(p.focus)}</small></div>`).join('')}${(t.data.warnings??[]).map(w=>`<p class="warning-text">• ${esc(w)}</p>`).join('')}</div>`).join(''):empty('No tactical profiles yet.')))}
function imports(s){const needs=s.matches.filter(m=>m.status!=='ready');return card(title('Batch import through ChatGPT','<span class="tag">RECOMMENDED</span>')+'<p>Attach original PS5 screenshots to a chat with the FC Coach plugin (Dropbox-based). After extraction, validation and backup, sync this dashboard to load the latest available snapshot.</p><div class="steps"><div><b>Match Facts + opponent profile</b><small>Two screenshots per match</small></div><div><b>Season Results</b><small>Add for same-team matches or unclear official outcomes</small></div><div><b>Team Management</b><small>Only when tactics change</small></div></div><p class="muted">Timestamp-based pairing uses a provisional 120-second window. No image bytes are stored in the database. Large batches may need to be split. Uncertain readings must be reviewed before import.</p>'+btn('Copy import prompt','copy-import'))+card('<h2>Review queue</h2>'+(!needs.length&&!s.pending.length?empty('No unresolved matches or screenshot pairs.'):[...needs.map(matchRow),...s.pending.map(p=>`<div class="list-row"><div><b>${esc(p.type)}</b><small>${date(p.capturedAt)}</small></div><span>Unpaired</span></div>`)].join('')))+card('<h2>Structured import</h2><p>Send already-extracted JSON to the Dropbox-based FC Coach plugin in ChatGPT. This dashboard does not write or change the database.</p>')}
function connection(){return card(title('Private Dropbox connection')+`<p>Sign in to your dedicated, read-only Dropbox app folder. Your data is downloaded directly into this browser and never sent to GitHub.</p>${remembered?'<p class="muted" role="status">Sign-in remembered on this device.</p>':''}<label style="display:flex;gap:12px;align-items:center;margin:16px 0"><input id="stay-signed-in" type="checkbox" style="width:22px;min-height:22px;flex-shrink:0;accent-color:#b6f36b" ${staySignedIn?'checked':''} ${busy?'disabled':''}> Stay signed in on this device</label><p class="muted">Enable only on a personal device. A reusable read-only credential is stored in this browser. Disconnect to remove it.</p><div class="actions">${btn(remembered?'Reconnect Dropbox':'Connect Dropbox','connect','primary')}${(dbx.session()||remembered)?btn('Disconnect','disconnect'):''}</div><details><summary>Connection settings</summary><div class="form-grid"><label>Dropbox app key (public identifier)<input id="app-key" autocomplete="off" type="text" placeholder="App key" value="${esc(dbx.getClientId())}"></label><label>OAuth redirect URL<input readonly value="${esc(dbx.redirectUri())}"></label></div><p class="muted">Never enter your app secret. Without remembered sign-in, your Dropbox session expires after a short period.</p></details><hr><h3>Open a local backup instead</h3><p class="muted">For offline viewing or testing, choose an FC Coach JSON export. The file stays in your browser and does not upload.</p><input type="file" id="local-file" accept=".json,application/json" aria-label="Open FC Coach JSON backup" ${busy?'disabled':''}>`)}
function settings(s){return card('<h2>Player profile</h2><div class="baseline">'+[['Username',s.profile.username],['Team',s.profile.team],['Platform',s.profile.platform],['Controls',s.profile.controls]].map(([k,v])=>baseItem(k,v)).join('')+'</div><p class="muted">Edit your profile in the FC Coach plugin (Dropbox-based).</p>')+connection()+card('<h2>Data and privacy</h2><p>Your backup data is read-only. Disconnect removes the saved credential and browser session, and clears the displayed data. No tokens, personal records or backups are stored in GitHub.</p>'+btn('Export displayed JSON backup','export'))}
function render(){const matches=state?.matches??[],needs=matches.filter(m=>m.status!=='ready'),active=state?.focuses.find(f=>f.status==='active');let content='';if(!state)content=busy?card('<p role="status">Loading your private dashboard…</p>'):connection();else{const selected=period==='all'?matches:matches.slice(0,Number(period)),stats=summary(selected);if(tab==='Overview')content=overview(state,matches,stats,active);if(tab==='Matches')content=card(title(matches.length+' matches',search('Search opponent or team'))+(matches.length?matches.filter(m=>(m.opponent.username+' '+m.facts.left.team+' '+m.facts.right.team).toLowerCase().includes(q.toLowerCase())).map(matchRow).join(''):empty('No real matches imported yet.')));if(tab==='Analytics')content=analytics(state,stats);if(tab==='Opponents')content=opponents(state);if(tab==='Coach')content=coach(state,active);if(tab==='Import')content=imports(state);if(tab==='Settings')content=settings(state)}root.innerHTML=`<div class="shell"><aside><div class="brand"><div class="brand-icon">FC<span>.</span></div><div><b>FC Coach</b><small>ONLINE SEASONS</small></div></div><nav>${tabs.map((t,i)=>`<button class="nav ${tab===t?'active':''}" data-action="tab" data-value="${t}" ${tab===t?'aria-current="page"':''}><span class="nav-symbol">${symbols[i]}</span>${t}${t==='Import'&&needs.length?`<em>${needs.length}</em>`:''}</button>`).join('')}</nav><div class="sidebar-bottom"><span class="live-dot ${state?'':'offline'}"></span>${state?'Private data':'Disconnected'}<br><small>${esc(state?.profile.username||'Personal dashboard')}</small></div></aside><main class="${state&&tab==='Overview'?'overview-page':''}"><header><div><p class="eyebrow">YOUR PERFORMANCE CENTRE</p><h1>${tab}</h1></div><div class="actions">${btn(busy?'Loading…':'Sync Dropbox','sync','primary')}${state?btn('＋ Import matches','tab','secondary','Import'):''}</div></header>${source&&tab!=='Overview'?`<div class="source-note"><small>${esc(source.local?'Local file':'Dropbox snapshot')} · ${esc(source.name)}${source.modified?' · '+date(source.modified):''}</small></div>`:''}${error?`<div role="alert" class="error">${esc(error)} ${btn('Dismiss','dismiss','secondary')}</div>`:''}${notice?`<div role="status" class="notice">${esc(notice)}</div>`:''}${content}${source&&tab==='Overview'?`<div class="source-note overview-source"><small>${esc(source.local?'Local file':'Dropbox snapshot')} · ${esc(source.name)}${source.modified?' · '+date(source.modified):''}</small></div>`:''}</main></div>`}
function navigate(t){tab=t;q='';expanded='';notice='';render();window.scrollTo({top:0,behavior:'instant'})}
async function sync(){
  if(busy)return;
  error='';notice='';busy=true;render();
  try{
    if(!await dbx.ensureSession()){
      if(!source?.local){state=null;source=null}
      notice='Connect Dropbox to sync your data.';
      return;
    }
    const result=await dbx.fetchLatest();
    state=result.state;source={name:result.name,modified:result.modified,local:false};
    notice=dbx.warning()||'Latest Dropbox snapshot loaded.';lastSync=Date.now();
  }catch(e){
    if(!dbx.session()&&!source?.local){state=null;source=null}
    error=e.message;
  }finally{
    remembered=await dbx.hasRemembered();staySignedIn=remembered||staySignedIn;
    busy=false;render();
  }
}
async function copy(value){await navigator.clipboard.writeText(value);notice='Prompt copied.';render()}
root.addEventListener('click',async e=>{const b=e.target.closest('button[data-action]');if(!b)return;const {action,value}=b.dataset;try{if(action==='tab')navigate(value);else if(action==='expand'){expanded=expanded===value?'':value;render()}else if(action==='sync')await sync();else if(action==='connect'){const key=document.querySelector('#app-key')?.value.trim();if(!key)throw Error('Enter your Dropbox app key.');if(key!==dbx.getClientId()){await dbx.signOut();state=null;source=null;dbx.setClientId(key)}await dbx.connect(staySignedIn)}else if(action==='disconnect'){busy=true;state=null;source=null;remembered=false;staySignedIn=false;error='';notice='';render();try{await dbx.signOut();notice='Disconnected. Saved sign-in and displayed data cleared.'}catch{error='Could not remove the saved sign-in. Clear this website’s data in your browser or revoke FC Coach access in Dropbox.'}finally{busy=false;render()}}else if(action==='dismiss'){error='';render()}else if(action==='copy-import')await copy('FC Coach (Dropbox-based primary plugin): import these original PS5 screenshots in a batch. Read EXIF capture timestamps and hashes, extract all visible statistics, pair and report unresolved records. Do not invent missing data.');else if(action==='copy-review')await copy('FC Coach (Dropbox-based primary plugin): review pending match '+value+' and ask me for any necessary confirmations.');else if(action==='export'&&state){const url=URL.createObjectURL(new Blob([JSON.stringify(state.raw,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='fc-coach-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}}catch(err){error=err.message;render()}});
root.addEventListener('input',e=>{if(e.target.id==='search'){q=e.target.value;const cursor=e.target.selectionStart;render();const i=document.querySelector('#search');i?.focus();i?.setSelectionRange(cursor,cursor)}});
root.addEventListener('change',async e=>{if(e.target.id==='stay-signed-in'){staySignedIn=e.target.checked}if(e.target.id==='period'){period=e.target.value;render()}if(e.target.id==='opponent-sort'){opponentSort=e.target.value;render()}if(e.target.id==='local-file'){const file=e.target.files?.[0];if(!file)return;try{state=parseSnapshot(JSON.parse(await file.text()));source={name:file.name,local:true};error='';notice='Local backup loaded. No data has been uploaded.';navigate('Overview');notice='Local backup loaded. No data has been uploaded.';render()}catch(err){error=err.message;render()}}});
// Fresh launches restore the remembered session; returning to the app refreshes
// the dashboard at most once per minute, without background tasks.
function resume(){if(!busy&&source&&!source.local&&(!dbx.session()||Date.now()-lastSync>60000))void sync()}
window.addEventListener('focus',resume);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')resume()});
render();
try{
  const callback=await dbx.handleCallback();
  remembered=await dbx.hasRemembered();staySignedIn=remembered;
  busy=false;
  if(callback||dbx.session()||remembered)await sync();else render();
}catch(e){busy=false;error=e.message;remembered=await dbx.hasRemembered();staySignedIn=remembered;render()}

