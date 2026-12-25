import {latestSnapshot,parseSnapshot} from './data.js';
import {createVault} from './auth-vault.js?v=20261225-auth2';
const KEY='fc-coach:client-id', SESSION='fc-coach:dropbox-session', PENDING='fc-coach:pending-oauth';
const scopes='files.metadata.read files.content.read';
const TOKEN_URL='https://api.dropboxapi.com/oauth2/token';
const encode=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');

export function createDropboxClient(env=globalThis,vault=createVault()){
  const {localStorage,sessionStorage,location,history,crypto}=env;
  const redirectUri=()=>new URL('./',location.href).href;
  const getClientId=()=>localStorage.getItem(KEY)||'bz8wfbvjl44j92x';
  const setClientId=k=>{if(!/^[a-zA-Z0-9_-]+$/.test(k))throw Error('Enter the public Dropbox app key, not an access token or app secret.');localStorage.setItem(KEY,k)};
  const random=()=>encode(crypto.getRandomValues(new Uint8Array(32)));
  let refreshing=null,generation=0,remembered=false,warning='';
  function session(){
    try{
      const s=JSON.parse(sessionStorage.getItem(SESSION)||'null');
      if(s?.accessToken&&s.expiresAt>Date.now()+30000&&s.clientId===getClientId())return s;
      sessionStorage.removeItem(SESSION);
    }catch{}
    return null;
  }
  function saveSession(token,clientId){
    if(typeof token.access_token!=='string'||!token.access_token||!Number.isFinite(token.expires_in)||token.expires_in<=0)throw Error('Dropbox did not return a valid session.');
    const s={accessToken:token.access_token,expiresAt:Date.now()+token.expires_in*1000,clientId};
    sessionStorage.setItem(SESSION,JSON.stringify(s));
    return s;
  }
  async function signOut(){
    generation++;
    sessionStorage.removeItem(SESSION);
    sessionStorage.removeItem(PENDING);
    remembered=false;warning='';
    // Finish any in-flight refresh before deleting so it cannot resurrect a credential.
    if(refreshing)await refreshing.catch(()=>{});
    await vault.clear();
  }
  async function connect(staySignedIn=false){
    const clientId=getClientId();
    if(!clientId)throw Error('Set your Dropbox app key first.');
    // Choosing session only also removes any previously saved credential.
    if(!staySignedIn)await signOut().catch(()=>{throw Error('Could not clear the saved connection. Clear this website’s data before continuing.')});
    const verifier=random(),state=random();
    const challenge=encode(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)));
    sessionStorage.setItem(PENDING,JSON.stringify({verifier,state,clientId,redirect:redirectUri(),started:Date.now(),staySignedIn}));
    const url=new URL('https://www.dropbox.com/oauth2/authorize');
    url.search=new URLSearchParams({client_id:clientId,response_type:'code',redirect_uri:redirectUri(),code_challenge:challenge,code_challenge_method:'S256',state,scope:scopes,token_access_type:staySignedIn?'offline':'online'}).toString();
    location.assign(url.href);
  }
  const exchange=body=>env.fetch(TOKEN_URL,{method:'POST',body:new URLSearchParams(body),cache:'no-store',referrerPolicy:'no-referrer'});
  async function handleCallback(){
    const params=new URLSearchParams(location.search);
    if(!params.has('code')&&!params.has('error'))return false;
    const raw=sessionStorage.getItem(PENDING);
    sessionStorage.removeItem(PENDING);
    history.replaceState(null,'',redirectUri());
    if(params.has('error'))throw Error('Dropbox authorisation was not completed.');
    const pending=raw?JSON.parse(raw):null;
    if(!pending||pending.state!==params.get('state')||pending.clientId!==getClientId()||pending.redirect!==redirectUri()||Date.now()-pending.started>15*60*1000)throw Error('Dropbox sign-in could not be verified. Please connect again.');
    const result=await exchange({code:params.get('code'),grant_type:'authorization_code',client_id:pending.clientId,code_verifier:pending.verifier,redirect_uri:pending.redirect});
    if(!result.ok)throw Error('Dropbox sign-in failed. Check the configured redirect URL and app key.');
    const token=await result.json();
    saveSession(token,pending.clientId);
    if(pending.staySignedIn){
      try{
        if(typeof token.refresh_token!=='string'||!token.refresh_token)throw Error('No refresh token.');
        await vault.save({clientId:pending.clientId,refreshToken:token.refresh_token});
        remembered=true;
      }catch{
        remembered=false;
        warning='Dropbox connected for this session, but this device could not save the sign-in. You may need to reconnect next time.';
      }
    }
    return true;
  }
  async function ensureSession(force=false){
    if(!force){
      const current=session();
      if(current)return current;
    }
    if(refreshing)return refreshing;
    if(force)sessionStorage.removeItem(SESSION);
    const started=generation;
    refreshing=(async()=>{
      let saved;
      try{saved=await vault.read()}catch{
        // A browser may disable or evict persistent storage. Never store plaintext.
        remembered=false;return null;
      }
      if(started!==generation||!saved)return null;
      if(saved.clientId!==getClientId()){await vault.clear();remembered=false;return null}
      remembered=true;
      const result=await exchange({grant_type:'refresh_token',client_id:saved.clientId,refresh_token:saved.refreshToken});
      if(started!==generation)return null;
      if(!result.ok){
        let reason;
        try{reason=(await result.json()).error}catch{}
        if(reason==='invalid_grant'||result.status===401){
          await vault.clear();remembered=false;
          throw Error('Your saved Dropbox connection has expired or been revoked. Please connect again.');
        }
        throw Error('Could not renew the Dropbox connection. Try Sync Dropbox again.');
      }
      const token=await result.json();
      if(started!==generation)return null;
      return saveSession(token,saved.clientId);
    })();
    try{return await refreshing}finally{refreshing=null}
  }
  async function api(url,body,headers={}){
    const request=s=>env.fetch(url,{method:'POST',headers:{Authorization:'Bearer '+s.accessToken,...headers},body,cache:'no-store',referrerPolicy:'no-referrer'});
    let s=await ensureSession();
    if(!s)throw Error('Dropbox session expired. Connect again.');
    let r=await request(s);
    if(r.status===401){
      s=await ensureSession(true);
      if(!s)throw Error('Dropbox session expired. Connect again.');
      r=await request(s);
      if(r.status===401){sessionStorage.removeItem(SESSION);throw Error('Dropbox rejected the renewed connection. Disconnect and connect again.')}
    }
    if(r.status===403)throw Error('Dropbox permission denied. Check the read-only app scopes.');
    if(!r.ok)throw Error('Dropbox request failed ('+r.status+').');
    return r;
  }
  async function fetchLatest(){
    let entries=[],page=await (await api('https://api.dropboxapi.com/2/files/list_folder',JSON.stringify({path:'',recursive:false,include_deleted:false}),{'Content-Type':'application/json'})).json();
    entries.push(...page.entries);
    while(page.has_more){page=await (await api('https://api.dropboxapi.com/2/files/list_folder/continue',JSON.stringify({cursor:page.cursor}),{'Content-Type':'application/json'})).json();entries.push(...page.entries)}
    const record=latestSnapshot(entries);
    if(!record)throw Error('No FC Coach backup has been synced to the Dropbox app folder yet.');
    const response=await api('https://content.dropboxapi.com/2/files/download',null,{'Dropbox-API-Arg':JSON.stringify({path:record.id||record.path_lower})});
    return {state:parseSnapshot(await response.json()),name:record.name,modified:record.server_modified};
  }
  async function hasRemembered(){
    if(remembered)return true;
    try{remembered=(await vault.read())?.clientId===getClientId();return remembered}catch{return false}
  }
  return {redirectUri,getClientId,setClientId,session,signOut,connect,handleCallback,ensureSession,fetchLatest,hasRemembered,warning:()=>warning};
}
let client;
const current=()=>client??=createDropboxClient();
export const redirectUri=()=>current().redirectUri();
export const getClientId=()=>current().getClientId();
export const setClientId=k=>current().setClientId(k);
export const session=()=>current().session();
export const signOut=()=>current().signOut();
export const connect=stay=>current().connect(stay);
export const handleCallback=()=>current().handleCallback();
export const ensureSession=()=>current().ensureSession();
export const fetchLatest=()=>current().fetchLatest();
export const hasRemembered=()=>current().hasRemembered();
export const warning=()=>current().warning();
