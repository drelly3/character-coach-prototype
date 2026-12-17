const type='arc-portable-v1';
const photoUrl=/^data:(image\/(jpeg|png));base64,([A-Za-z0-9+/]+={0,2})$/;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const count=x=>Object.keys(x||{}).length;
const label=(n,word)=>`${n} ${word}${n===1?'':'s'}`;
const byteLength=b=>Math.floor(b.length*3/4)-(b.endsWith('==')?2:b.endsWith('=')?1:0);
export function prepareTransfer(s){
 if(s?.onboarded!==true||!Array.isArray(s.habits)||!s.habits.length)throw Error('No saved tracker was found in this copy. Open the old Arc Tracker on the device and in the same browser or Home Screen app where your progress still appears.');
 const photos=[], photoIds=new Map();
 const pin=data=>{if(photoIds.has(data))return photoIds.get(data);const match=photoUrl.exec(data||'');if(!match)throw Error('At least one saved photo is not readable as JPEG or PNG. The transfer file was not created.');const id=crypto.randomUUID();photos.push({id,mime:match[1],base64:match[3]});photoIds.set(data,id);return id;};
 const tracker={onboarded:true,coachFace:s.coachFace,archetype:s.archetype,habits:s.habits.map(h=>({id:h.id,name:h.name,tag:h.tag,sched:h.sched||{every:'daily'}})),log:s.log||{},backfillAwards:s.backfillAwards||{},xp:s.xp,proofs:Object.fromEntries(Object.entries(s.proofs||{}).map(([d,v])=>[d,pin(v)])),dayPhotos:Object.fromEntries(Object.entries(s.dayPhotos||{}).map(([d,v])=>[d,v.map(pin)]))};
 return {kind:type,tracker,photos};
}
const excluded='Optional habit attachments, videos, PDFs, notes, coach chats, reminder settings, and sharing permissions stay in your old tracker. They are not imported.';
export function mountLegacyTransfer({root,readSaved,verify}){
 const section=document.createElement('section');section.className='setup-box';section.innerHTML=`<h2>Copy to an email account</h2><p>Download a private transfer file from the saved tracker on this device. Keep it to yourself: it contains your progress and photos.</p><p>${excluded}</p><button class="btn ghost" type="button" data-read-transfer>Prepare transfer file</button><p role="status" data-transfer-info></p>`;
 root.append(section);
 section.querySelector('[data-read-transfer]').onclick=async e=>{const button=e.currentTarget,out=section.querySelector('[data-transfer-info]');button.disabled=true;try{if(!(await verify()))throw Error('Your current tracker session could not be checked. Nothing was exported.');if(!section.isConnected)return;const file=prepareTransfer(readSaved());const blob=new Blob([JSON.stringify(file)],{type:'application/json'});if(blob.size>17000000)throw Error('This tracker is too large for the one-time import. Nothing was exported.');const href=URL.createObjectURL(blob),a=document.createElement('a');a.href=href;a.download='arc-tracker-transfer.json';a.click();setTimeout(()=>URL.revokeObjectURL(href),10000);out.textContent='Transfer file created. Your old tracker was not changed.';}catch(err){out.textContent=err.message||'Could not create the file. Nothing was exported.';}finally{button.disabled=false;}};
}
export async function mountAccountImport({root,back,profile}){
 const box=document.createElement('section');root.replaceChildren(box);
 box.innerHTML=`<button class="btn ghost" type="button" data-import-back>Back to account</button><h1>Bring over your saved tracker</h1><p class="sub">Open the old Arc Tracker where your progress still appears and download its transfer file from Setup first.</p><div class="card" data-import-body>Checking this account…</div>`;
 box.querySelector('[data-import-back]').onclick=back;
 const pane=box.querySelector('[data-import-body]');
 const api=(opts={})=>fetch('/api/import',{credentials:'same-origin',cache:'no-store',...opts});
 let info;try{const r=await api();if(!r.ok)throw Error();info=await r.json();}catch{pane.textContent='Could not check import eligibility. Nothing was uploaded.';return;}
 if(!info.empty){pane.textContent='This account already has a tracker. One-time import only works before you start a new tracker.';return;}
 if(!box.isConnected)return;
 pane.innerHTML=`<p>Importing into <strong>${esc(info.address)}</strong>. This makes a copy and does not erase your old tracker.</p><p style="margin-top:12px">${excluded}</p><label style="display:block;margin:12px 0">Arc Tracker transfer file <input type="file" accept=".json,application/json" data-import-file></label><div data-import-review></div><p role="status" data-import-status></p>`;
 const review=pane.querySelector('[data-import-review]'), status=pane.querySelector('[data-import-status]');
 const input=pane.querySelector('[data-import-file]');let preview=0;
 input.onchange=async()=>{
  const stamp=++preview,f=input.files?.[0];review.replaceChildren();status.textContent='';if(!f)return;
  let draft;
  try{
   if(f.size>Math.ceil(info.limit.totalPhotoBytes*4/3)+260000)throw Error('This file is over the account import limit. Nothing was uploaded.');
   draft=JSON.parse(await f.text());if(stamp!==preview||!box.isConnected)return;
   if(draft.kind!==type||!draft.tracker?.onboarded||!Array.isArray(draft.tracker.habits)||!Array.isArray(draft.photos))throw Error('This is not an Arc Tracker transfer file.');
   const sizes=draft.photos.map(x=>typeof x?.base64==='string'?byteLength(x.base64):Infinity);
   if(sizes.length>info.limit.photoCount||sizes.some(n=>n<=0||n>info.limit.photoBytes)||sizes.reduce((a,b)=>a+b,0)>info.limit.totalPhotoBytes)throw Error('The photo collection is over this account’s import limit. Nothing was uploaded.');
  }catch(e){if(stamp===preview&&box.isConnected)status.textContent=e instanceof SyntaxError?'This is not an Arc Tracker transfer file. Nothing was uploaded.':e.message;return;}
  const days=Object.keys(draft.tracker.log||{}).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  const dateRange=days.length>1?` (${days[0]} through ${days.at(-1)})`:days.length===1?` (${days[0]})`:'';
  const names=draft.tracker.habits.slice(0,6).map(h=>`<li>${esc(h?.name)}</li>`).join('');
  review.innerHTML=`<h2>Review the copy</h2><p>${label(draft.tracker.habits.length,'habit')}, ${label(count(draft.tracker.log),'day')} with saved check-offs${dateRange}, ${label(draft.photos.length,'photo')}.</p><ul style="padding-inline-start:20px;margin:8px 0">${names}</ul><p>Destination: <strong>${esc(info.address)}</strong></p><button class="btn" type="button" data-import-confirm>Copy to this account</button>`;
  review.querySelector('[data-import-confirm]').onclick=async ev=>{
   const button=ev.currentTarget;button.disabled=true;input.disabled=true;status.textContent='Copying your tracker…';
   try{const r=await api({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:type,profile,tracker:draft.tracker,photos:draft.photos})});if(!box.isConnected)return;const result=await r.json().catch(()=>({}));if(r.status!==201||result.revision!==1){status.textContent=result.error||'The copy was not confirmed. Reopen the tracker and check your account before retrying.';button.disabled=false;input.disabled=false;return;}status.textContent='Copied to your account. Your old tracker was not changed.';review.innerHTML='<button class="btn" type="button" data-open-imported>Open your tracker</button>';review.querySelector('[data-open-imported]').onclick=()=>location.reload();}
   catch{if(box.isConnected){status.textContent='Could not confirm the copy. Reopen the tracker and check your account before retrying.';button.disabled=false;input.disabled=false;}}
  };
 };
}
