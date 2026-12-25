import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {createDropboxClient} from '../dropbox.js';
import {createVault} from '../auth-vault.js';

const storage=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}};
function device(){
  let record;
  const store={get:async()=>record,put:async v=>{record=structuredClone(v)},delete:async()=>{record=undefined}};
  return {vault:createVault(store,webcrypto),record:()=>record,localStorage:storage()};
}
function browser(d,fetch){
  const href='https://example.github.io/FC-Coach/';
  const loc={href,search:'',assign(url){this.assigned=url}};
  const env={localStorage:d.localStorage,sessionStorage:storage(),location:loc,history:{replaceState(){loc.href=href;loc.search=''}},crypto:webcrypto,fetch};
  return {env,client:createDropboxClient(env,d.vault)};
}
const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
const freshToken={access_token:'test-access-only',expires_in:14400};
async function authorize(b,stay){
  await b.client.connect(stay);
  const auth=new URL(b.env.location.assigned);
  assert.equal(auth.searchParams.get('token_access_type'),stay?'offline':'online');
  assert.equal(auth.searchParams.get('scope'),'files.metadata.read files.content.read');
  assert.equal(auth.searchParams.get('code_challenge_method'),'S256');
  b.env.location.search='?code=test-code&state='+auth.searchParams.get('state');
  b.env.location.href+=b.env.location.search;
  assert.equal(await b.client.handleCallback(),true);
}

test('remembered sign-in uses encrypted device vault and restores with an empty session',async()=>{
  const d=device();let grants=[];
  const fetch=async(url,{body})=>{
    assert.equal(url,'https://api.dropboxapi.com/oauth2/token');
    assert.equal(body.has('client_secret'),false);
    grants.push(body.get('grant_type'));
    if(body.get('grant_type')==='authorization_code'){
      assert.ok(body.get('code_verifier'));
      return response({...freshToken,refresh_token:'test-refresh-only'});
    }
    assert.equal(body.get('refresh_token'),'test-refresh-only');
    return response({...freshToken,access_token:'test-renewed-access'});
  };
  const b=browser(d,fetch);
  await authorize(b,true);
  assert.equal(await b.client.hasRemembered(),true);
  assert.equal(d.record().key.extractable,false);
  assert.ok(d.record().ciphertext instanceof ArrayBuffer);
  assert.equal(JSON.stringify(d.record()).includes('test-refresh-only'),false);
  assert.equal(b.env.sessionStorage.getItem('fc-coach:dropbox-session').includes('test-refresh-only'),false);
  // New browser context with the same device database and no sessionStorage.
  const reopened=browser(d,fetch);
  assert.equal(reopened.client.session(),null);
  assert.equal((await reopened.client.ensureSession()).accessToken,'test-renewed-access');
  assert.deepEqual(grants,['authorization_code','refresh_token']);
  await reopened.client.signOut();
  assert.equal(d.record(),undefined);
  assert.equal(reopened.client.session(),null);
  assert.equal(await browser(d,fetch).client.ensureSession(),null);
});
test('session-only mode does not request or retain a refresh credential',async()=>{
  const d=device();
  await d.vault.save({clientId:'bz8wfbvjl44j92x',refreshToken:'old-test-refresh'});
  const b=browser(d,async()=>response(freshToken));
  await authorize(b,false);
  assert.equal(d.record(),undefined);
  assert.equal(await browser(d,async()=>assert.fail('refresh not expected')).client.ensureSession(),null);
});
test('invalid_grant clears remembered sign-in',async()=>{
  const d=device();
  await d.vault.save({clientId:'bz8wfbvjl44j92x',refreshToken:'test-refresh'});
  const b=browser(d,async()=>response({error:'invalid_grant'},400));
  await assert.rejects(b.client.ensureSession(),/expired or been revoked/);
  assert.equal(d.record(),undefined);
});
test('temporary failure preserves remembered credential for retry',async()=>{
  const d=device();
  await d.vault.save({clientId:'bz8wfbvjl44j92x',refreshToken:'test-refresh'});
  const b=browser(d,async()=>response({error:'server_error'},503));
  await assert.rejects(b.client.ensureSession(),/Try Sync Dropbox again/);
  assert.equal(await b.client.hasRemembered(),true);
  assert.ok(d.record());
});
test('wrong OAuth state prevents exchange',async()=>{
  const d=device(),b=browser(d,async()=>assert.fail('unauthorised token exchange'));
  await b.client.connect(true);
  b.env.location.search='?code=test-code&state=wrong';
  await assert.rejects(b.client.handleCallback(),/could not be verified/);
  assert.equal(d.record(),undefined);
});
test('expired access token is renewed once and Dropbox request is retried',async()=>{
  const d=device();let refreshes=0,lists=0;
  const b=browser(d,async(url,{body,headers})=>{
    if(url.endsWith('/oauth2/token')){
      if(body.get('grant_type')==='authorization_code')return response({...freshToken,refresh_token:'test-refresh'});
      refreshes++;return response({...freshToken,access_token:'renewed'});
    }
    if(url.endsWith('/files/list_folder')){
      lists++;
      if(lists===1)return response({},401);
      assert.equal(headers.Authorization,'Bearer renewed');
      return response({entries:[],has_more:false});
    }
    assert.fail('unexpected request');
  });
  await authorize(b,true);
  await assert.rejects(b.client.fetchLatest(),/No FC Coach backup/);
  assert.equal(refreshes,1);assert.equal(lists,2);
});
test('unavailable persistent storage falls back to temporary session without leaking token',async()=>{
  const d=device();
  d.vault.save=async()=>{throw Error('Storage unavailable')};
  const b=browser(d,async()=>response({...freshToken,refresh_token:'test-refresh'}));
  await authorize(b,true);
  assert.ok(b.client.session());
  assert.equal(await b.client.hasRemembered(),false);
  assert.match(b.client.warning(),/could not save/);
  assert.equal(d.record(),undefined);
});
test('disconnect during a pending renewal cannot restore the session afterwards',async()=>{
  const d=device();
  await d.vault.save({clientId:'bz8wfbvjl44j92x',refreshToken:'test-refresh'});
  let release,started;
  const ready=new Promise(r=>started=r);
  const b=browser(d,async()=>{started();return new Promise(r=>release=r)});
  const renewal=b.client.ensureSession();
  await ready;
  const disconnect=b.client.signOut();
  release(response(freshToken));
  assert.equal(await renewal,null);
  await disconnect;
  assert.equal(b.client.session(),null);
  assert.equal(d.record(),undefined);
});
