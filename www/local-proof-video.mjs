import {pdfSelected,safeFileName,PHOTO_LIMIT} from './habit-evidence-policy.mjs';
// Device-only videos. The app binds the store to a verified session profile, never to picker input.
// A clip never changes a photo, a habit completion, XP, or the old tracker JSON.
export async function openLocalVideoStore(name = 'arc-video-prototype-v1', { limit = 200_000_000 } = {}) {
  const open = indexedDB.open(name, 1);
  open.onupgradeneeded = () => { open.result.createObjectStore('clips', { keyPath: ['profile', 'day', 'slot'] }); open.result.createObjectStore('usage'); };
  const LIMIT = Math.min(200_000_000, limit);
  const db = await new Promise((ok, fail) => { open.onsuccess = () => ok(open.result); open.onerror = () => fail(open.error); });
  let session = null;
  const urls = new Set(), pending = new Set();
  function setVerifiedProfile(id) {
    if (id && session?.profile === id) return;
    if (id != null && !/^[a-f0-9]{64}$/.test(id)) throw new Error('Expected a verified profile ID');
    for (const url of urls) URL.revokeObjectURL(url);
    urls.clear();
    for (const tx of pending) { try { tx.abort(); } catch {} }
    session = id ? {profile: id} : null;
  }
  function active() { if (!session) throw new Error('No verified profile'); return session; }
  function check(token) { if (token !== session) throw new Error('The active profile changed'); }
  function verifySlot(day, slot) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^(habit-[A-Za-z0-9_-]{1,55}|extra-[1-6]|photo-[A-Za-z0-9_-]{1,55}|file-[A-Za-z0-9_-]{1,55})$/.test(slot)) throw new Error('Invalid video slot');
  }
  async function saveClip(day, slot, blob, clockStillCurrent, fixtureAbort = false) {
    verifySlot(day,slot);
    if (!/^(habit-|extra-)/.test(slot) || !(blob instanceof Blob) || !/^video\/(mp4|quicktime|webm)$/.test(blob.type) || !blob.size || blob.size > 50_000_000) {
      throw new Error('Choose a video smaller than or equal to 50 MB');
    }
    return storeAttachment(day,slot,blob,clockStillCurrent,fixtureAbort);
  }
  async function saveHabitFile(day,slot,file,guard){
    verifySlot(day,slot);const owner=active();if(!slot.startsWith('file-')||!await pdfSelected(file))throw Error('Not an approved file');check(owner);
    return storeAttachment(day,slot,new Blob([file],{type:'application/octet-stream'}),guard,false,{kind:'file',name:safeFileName(file.name)});
  }
  async function storeAttachment(day,slot,blob,clockStillCurrent,fixtureAbort,meta={}){
    const token=active();
    if (!clockStillCurrent()) throw new Error('The selected day changed');
    await new Promise((ok, fail) => {
      let issue;
      const tx = db.transaction(['clips','usage'], 'readwrite'); pending.add(tx);
      const clips=tx.objectStore('clips'), usage=tx.objectStore('usage');
      const previous=clips.get([token.profile,day,slot]), total=usage.get(token.profile);
      total.onsuccess=()=>{
        if (token!==session || !clockStillCurrent() || fixtureAbort) { tx.abort(); return; }
        const next=(total.result||0)-(previous.result?.blob.size||0)+blob.size;
        if(next>LIMIT){issue=new Error('limit');tx.abort();return;}
        const written=clips.put({profile:token.profile,day,slot,blob,...meta});
        usage.put(next,token.profile);
        written.onsuccess=()=>{if(token!==session||!clockStillCurrent())tx.abort();};
      };
      tx.onabort = () => { pending.delete(tx); fail(issue || tx.error || new Error('Video not saved; prior clip kept')); };
      tx.oncomplete = () => { pending.delete(tx); ok(); };
    });
    check(token);
  }
  async function clipURL(day,slot) {
    verifySlot(day,slot);
    const token = active();
    const req = db.transaction('clips').objectStore('clips').get([token.profile,day,slot]);
    const clip = await new Promise((ok,fail) => { req.onsuccess = () => ok(req.result); req.onerror = () => fail(req.error); });
    check(token);
    if (!clip || clip.kind === "file") return null;
    const url = URL.createObjectURL(clip.blob); urls.add(url); return url;
  }
  function releaseURL(url) { if (urls.delete(url)) URL.revokeObjectURL(url); }
  async function removeClip(day, slot, stillCurrent) {
    verifySlot(day,slot);
    const token = active();
    if(!stillCurrent()) throw new Error('The selected day changed');
    await new Promise((ok,fail)=>{
      const tx=db.transaction(['clips','usage'],'readwrite'); pending.add(tx);
      const clips=tx.objectStore('clips'),usage=tx.objectStore('usage');
      const prior=clips.get([token.profile,day,slot]), total=usage.get(token.profile);
      total.onsuccess=()=>{
        if(token!==session||!stillCurrent()){tx.abort();return;}
        if(prior.result){
          const req=clips.delete([token.profile,day,slot]);
          req.onsuccess=()=>{if(token!==session||!stillCurrent())tx.abort();};
          usage.put(Math.max(0,(total.result||0)-prior.result.blob.size),token.profile);
        }
      };
      tx.onabort=()=>{pending.delete(tx);fail(tx.error||new Error('Clip kept'));};
      tx.oncomplete=()=>{pending.delete(tx);ok();};
    });
    check(token);
  }
  async function eraseProfile(stillCurrent) {
    const token = active();
    if (!stillCurrent()) throw new Error('The active profile changed');
    await new Promise((ok,fail)=>{
      const tx=db.transaction(['clips','usage'],'readwrite'); pending.add(tx);
      tx.objectStore('usage').delete(token.profile);
      const req=tx.objectStore('clips').openCursor(IDBKeyRange.bound([token.profile], [token.profile, []]));
      req.onsuccess=()=>{ if(token!==session||!stillCurrent()) { tx.abort(); return; } const cursor=req.result; if(cursor) {cursor.delete(); cursor.continue();} };
      tx.onabort=()=>{pending.delete(tx);fail(tx.error||new Error('Clips kept'));};
      tx.oncomplete=()=>{pending.delete(tx);ok();};
    });
    check(token);
  }
  async function listClips() {
    const token=active(), records=[];
    const tx=db.transaction('clips'), range=IDBKeyRange.bound([token.profile],[token.profile,[]]);
    const req=tx.objectStore('clips').openCursor(range);
    await new Promise((ok,fail)=>{
      req.onsuccess=()=>{ const c=req.result; if(!c){ok();return;} records.push({day:c.value.day,slot:c.value.slot,size:c.value.blob.size,...(c.value.kind?{kind:c.value.kind,name:c.value.name}:{})});c.continue(); };
      req.onerror=()=>fail(req.error);
    });
    check(token);
    return records.reverse();
  }
  async function habitEvidence(day,habit){
    const tokens=['habit-','photo-','file-'].map(k=>k+habit);tokens.forEach(slot=>verifySlot(day,slot));const token=active();
    const dbStore=db.transaction('clips').objectStore('clips');
    const list=await Promise.all(tokens.map(slot=>new Promise((resolve,reject)=>{const r=dbStore.get([token.profile,day,slot]);r.onsuccess=()=>resolve(r.result?{slot,name:r.result.name||'',bytes:r.result.blob.size}:null);r.onerror=()=>reject(r.error);})));check(token);return {video:list[0],photo:list[1],file:list[2]};
  }
  async function documentDownload(day,slot){
    verifySlot(day,slot);if(!slot.startsWith('file-'))return null;const token=active();
    const req=db.transaction('clips').objectStore('clips').get([token.profile,day,slot]);
    const entry=await new Promise((ok,fail)=>{req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error);});check(token);
    if(!entry||entry.kind!=='file')return null;const url=URL.createObjectURL(entry.blob);urls.add(url);return {url,name:entry.name};
  }
  function close() { setVerifiedProfile(null); db.close(); }
  return {setVerifiedProfile, saveClip, saveHabitFile, clipURL, documentDownload, releaseURL, removeClip, eraseProfile, listClips, habitEvidence, close};
}
