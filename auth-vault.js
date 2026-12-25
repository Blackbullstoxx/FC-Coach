// Device-only credential vault. The key is non-extractable, but same-origin
// scripts can still use it: this is not protection against compromised code.
const DB='fc-coach-dashboard-auth-v1', STORE='credentials', ID='dropbox';

function idbStorage(){
  async function operation(mode, action){
    if(!globalThis.indexedDB) throw Error('Persistent browser storage is unavailable.');
    const db=await new Promise((resolve,reject)=>{
      const req=indexedDB.open(DB,1);
      req.onupgradeneeded=()=>req.result.createObjectStore(STORE);
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
      req.onblocked=()=>reject(Error('Credential storage is blocked.'));
    });
    try {
      return await new Promise((resolve,reject)=>{
        const tx=db.transaction(STORE,mode);
        const req=action(tx.objectStore(STORE));
        tx.oncomplete=()=>resolve(req.result);
        tx.onerror=()=>reject(tx.error||req.error);
        tx.onabort=()=>reject(tx.error||Error('Credential storage was interrupted.'));
      });
    } finally { db.close(); }
  }
  return {
    get:()=>operation('readonly',s=>s.get(ID)),
    put:value=>operation('readwrite',s=>s.put(value,ID)),
    delete:()=>globalThis.indexedDB?operation('readwrite',s=>s.delete(ID)):Promise.resolve()
  };
}

export function createVault(storage=idbStorage(), crypt=globalThis.crypto){
  return {
    async read(){
      const record=await storage.get();
      if(!record)return null;
      const decoded=await crypt.subtle.decrypt({name:'AES-GCM',iv:record.iv},record.key,record.ciphertext);
      const value=JSON.parse(new TextDecoder().decode(decoded));
      if(typeof value.clientId!=='string'||typeof value.refreshToken!=='string'||!value.refreshToken)
        throw Error('Invalid stored credential.');
      return value;
    },
    async save(value){
      const key=await crypt.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
      const iv=crypt.getRandomValues(new Uint8Array(12));
      const ciphertext=await crypt.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify(value)));
      await storage.put({key,iv,ciphertext});
    },
    async clear(){ await storage.delete(); }
  };
}
