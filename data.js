import {context, defaultProfile, opponentDirectory} from './fc-core.js';
export function parseSnapshot(raw){
  if(raw?.schemaVersion!==1||!Array.isArray(raw.records)) throw new Error('Unsupported FC Coach backup format. Expected schema version 1.');
  const seen=new Set();
  const rows=raw.records.map(r=>{
    if(!r||typeof r.kind!=='string'||typeof r.id!=='string'||typeof r.stamp!=='string'||typeof r.payload!=='string') throw new Error('Invalid backup record.');
    const key=r.kind+'\0'+r.id;
    if(seen.has(key))throw new Error('Duplicate record in backup.');seen.add(key);
    const data=JSON.parse(r.payload);
    if(!data||typeof data!=='object'||Array.isArray(data))throw new Error('Invalid record payload.');
    return {...r,data};
  });
  const profile=rows.find(r=>r.kind==='profile')?.data||defaultProfile;
  const matches=rows.filter(r=>r.kind==='match').map(r=>r.data).sort((a,b)=>b.capturedAt.localeCompare(a.capturedAt));
  for(const m of matches)if(!m.facts?.left||!m.facts?.right||!m.opponent?.username||!Array.isArray(m.sourceIds)||!['ready','needs_side','needs_result'].includes(m.status)||![null,'left','right'].includes(m.side)||![null,'W','D','L'].includes(m.outcome))throw new Error('Invalid match record in backup.');
  const shots=rows.filter(r=>r.kind==='shot').map(r=>r.data);
  const focuses=rows.filter(r=>r.kind==='focus').map(r=>r.data).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  const tactics=shots.filter(s=>s.type==='tactic').sort((a,b)=>b.capturedAt.localeCompare(a.capturedAt));
  const used=new Set(matches.flatMap(m=>m.sourceIds));
  const pending=shots.filter(s=>['facts','opponent','results'].includes(s.type)&&!used.has(s.id));
  return {profile,matches,focuses,tactics,pending,analysis:context(matches),opponents:opponentDirectory(matches),raw};
}
export function latestSnapshot(entries){
  return entries.filter(e=>e['.tag']==='file'&&/^FC-Coach-\d{4}-\d{2}-\d{2}-(?:\d{6}|initial)\.json$/i.test(e.name)).sort((a,b)=>{
    const aa=a.name.replace(/initial/i,'000000'),bb=b.name.replace(/initial/i,'000000');
    return bb.localeCompare(aa)||String(b.server_modified).localeCompare(String(a.server_modified));
  })[0]??null;
}
