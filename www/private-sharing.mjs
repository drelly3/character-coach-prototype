// Private sharing (sender side) for the Arc Tracker. Hidden unless this tracker copy was bound
// through the verified sender flow (?sharing-bind= one-time reference). All API calls are
// same-origin to /__share/* and authenticated by the tracker's own access-key cookie.
// Day photos are NOT offered here: that category stays disabled pending a separate scoped review.
const knownDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const localId=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,40}$/.test(s);
const profileId=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const mimePrefix=/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/;
const own=(o,k)=>Object.hasOwn(o||{},k);
function assert(ok,tag){if(!ok)throw Error(tag);}
const PART=524288;

export function trackerWindowAt(now,sourceZone){
 assert(now instanceof Date&&Number.isFinite(now.getTime()),'Tracker clock unavailable');
 let parts;try{parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:sourceZone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).map(p=>[p.type,p.value]));}catch{throw Error('Confirm tracker timezone');}
 assert(typeof sourceZone==='string'&&sourceZone.length>0,'Confirm tracker timezone');
 const local=parts.year+'-'+parts.month+'-'+parts.day,today=now.toISOString().slice(0,10);
 const yesterday=new Date(Date.parse(local+'T00:00:00Z')-864e5).toISOString().slice(0,10);
 return {today,yesterday,anchor:today+'/'+local,collision:today===yesterday};
}
export function snapshot({profile,verifiedProfile,sourceZone,window,renderedAnchor,habits,log,proofs,dayPhotos,now=new Date()}){
 assert(profileId(profile)&&profile===verifiedProfile,'Open the tracker copy that holds your progress');
 const expected=trackerWindowAt(now,sourceZone);
 assert(window?.anchor===expected.anchor&&window.today===expected.today&&window.yesterday===expected.yesterday&&renderedAnchor===expected.anchor,'Tracker dates changed. Review the current dates again.');
 assert(Array.isArray(habits)&&habits.length<=6&&habits.every(h=>localId(h.id)&&typeof h.name==='string'&&h.name.trim()),'Tracker habits unavailable');
 assert(new Set(habits.map(h=>h.id)).size===habits.length,'Tracker habits unavailable');
 const dates=[{key:expected.today,mode:'today',locked:false},{key:expected.yesterday,mode:'yesterday',locked:expected.collision}];
 return {profile,sourceZone,anchor:expected.anchor,dates:dates.map(d=>({...d,dayPhotos:d.locked?[]:(Array.isArray(dayPhotos?.[d.key])?dayPhotos[d.key]:[]).filter(x=>typeof x==='string'&&x.length<=2796240&&mimePrefix.test(x)).map((data,ix)=>({ref:String(ix),data})),items:d.locked?[]:habits.map((h,i)=>{
  const p=proofs?.[d.key];
  const checked=own(log?.[d.key],h.id)&&typeof log[d.key][h.id]==='boolean'?log[d.key][h.id]:null;
  const sample=i===0&&h.id==='h1'&&checked===true&&typeof p==='string'&&p.length<=2796240&&mimePrefix.test(p)?p:null;
  return {ref:h.id,label:h.name.trim().slice(0,60),checked,existingPhoto:sample};
 })}))};
}
export function review(snapshot,selection){
 assert(Array.isArray(selection)&&selection.length>0&&selection.length<=24,'Choose at least one item');
 const seen=new Set;return selection.map(({date,kind,ref})=>{
  assert(knownDate(date)&&localId(ref)&&['checkoff','existing-habit-photo','new-habit-photo','day-photo'].includes(kind),'Unrecognized item');
  const d=snapshot.dates.find(x=>x.key===date&&!x.locked), h=d?.items.find(a=>a.ref===ref);
  const k=date+':'+kind+':'+ref;
  if(kind==='day-photo'){const dp=d?.dayPhotos.find(a=>a.ref===ref);assert(dp&&!seen.has(k),'Select a valid tracker item');seen.add(k);return {date,mode:d.mode,kind,ref,label:'Day photo',data:dp.data};}
  assert(h&&!seen.has(k),'Select a valid tracker item');seen.add(k);
  if(kind==='checkoff')assert(typeof h.checked==='boolean','No check-off recorded');
  if(kind==='existing-habit-photo')assert(h.existingPhoto,'No eligible existing habit photo');
  if(kind==='new-habit-photo')assert(ref==='h1','Not an eligible habit photo');
  return {date,mode:d.mode,kind,ref,label:h.label,...(kind==='checkoff'?{checked:h.checked}:kind==='existing-habit-photo'?{data:h.existingPhoto}:{})};
 });
}
export function confirmCurrent({opened,current,selection}){
 assert(opened.profile===current.profile&&opened.sourceZone===current.sourceZone&&opened.anchor===current.anchor,'Tracker dates or profile changed. Review again.');
 const before=review(opened,selection),after=review(current,selection);
 assert(JSON.stringify(before)===JSON.stringify(after),'Selected tracker items changed. Review again.');
 return after;
}

// Stable event id for a photo so re-uploads are idempotent.
async function eventId(date,habit,dataUrl){
 const {mime,bytes}=bytesOf(dataUrl),digests=await partDigests(bytes);
 const d=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([date,habit,mime,bytes.length,digests])));
 return btoa(String.fromCharCode(...new Uint8Array(d))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
}
function bytesOf(dataUrl){
 const [head,b64]=dataUrl.split(',');
 const mime=/^data:(image\/(?:jpeg|png));/.exec(head)?.[1];
 const bin=atob(b64),out=new Uint8Array(bin.length);
 for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i);
 return {mime,bytes:out};
}
async function partDigests(bytes){
 const out=[];for(let i=0;i<bytes.length;i+=PART){const d=await crypto.subtle.digest('SHA-256',bytes.subarray(i,i+PART));out.push(btoa(String.fromCharCode(...new Uint8Array(d))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,''));}
 return out;
}

const labelDate=ds=>new Intl.DateTimeFormat('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(ds+'T12:00:00Z'));
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const style=`<style>.arcshare{max-width:620px;margin:0 auto;padding:4px 0 22px;color:#eff5ff}.arcshare h1{margin:8px 0 4px;font-size:27px}.arcshare h2{font-size:17px;margin:0 0 5px}.arcshare h3{font-size:14px;margin:10px 0 4px}.arcshare p{font-size:14px;line-height:1.46;margin:5px 0;color:#b1c0d7}.arcshare .cue{font-size:10px;letter-spacing:.13em;font-weight:700;text-transform:uppercase;color:#53e3f8}.arcshare .card{margin:9px 0;padding:10px 14px}.arcshare label{display:flex;gap:10px;align-items:flex-start;padding:5px 0;font-size:14px;line-height:1.37}.arcshare input{width:18px;height:18px;accent-color:#6de9f7;margin:1px 0 0}.arcshare button{min-height:42px;margin:4px 6px 4px 0}.arcshare small{display:block;line-height:1.4;color:#aab9cf}.arcshare img{object-fit:contain;display:block;max-height:210px;max-width:100%;border-radius:9px;margin-top:8px}.arcshare .chip{display:inline-block;padding:4px 9px;background:#213247;color:#9feefd;border-radius:99px;font-size:12px;font-weight:650}.arcshare a{color:#9feefd}.arcshare ul{padding-left:20px;margin:10px 0;line-height:1.55;font-size:14px}</style>`;

// store: same-origin API adapter (base '/__share').
function makeStore(base){
 const call=async(path,{method='GET',body,raw}={})=>{
  const h={};let payload=raw;
  if(body!==undefined){h['Content-Type']='application/json';payload=JSON.stringify(body);}
  const r=await fetch(base+path,{method,headers:h,body:payload,credentials:'same-origin',cache:'no-store'});
  if(!r.ok)throw Error(r.status===409?'The tracker day changed. Review the current dates again.':r.status===422?'The photo upload did not match. Try again.':'Sharing is not available for this tracker copy.');
  return r.status===204?null:r.json();
 };
 return {
  start:(zone,anchor)=>call('/source/start',{method:'POST',body:{zone,anchor}}),
  finish:ref=>call('/source/finish',{method:'POST',body:{ref}}),
  state:()=>call('/state'),
  consent:(anchor,items)=>call('/consent',{method:'POST',body:{anchor,items}}),
  addItems:(anchor,items)=>call('/add-items',{method:'POST',body:{anchor,items}}),
  checkoff:(row)=>call('/checkoff',{method:'POST',body:row}),
  createPhoto:(meta)=>call('/photos',{method:'POST',body:meta}),
  putPart:(pid,i,bytes)=>call('/photos/'+pid+'/'+i,{method:'PUT',raw:bytes}),
  publish:(pid)=>call('/photos/'+pid+'/publish',{method:'POST',body:{}}),
  removePhoto:(pid)=>call('/photos/'+pid,{method:'DELETE'}),
  revoke:()=>call('/revoke',{method:'POST',body:{}}),
 };
}

export async function openPrivateSharing({root,back,getSource,getSession,base=new URL('./__share',location.href).pathname}){
 const store=makeStore(base);
 const viewerName='Andrel';
 const loadSnapshot=async()=>{
  const freshSession=await getSession();
  const source=getSource();
  if(!freshSession.sourceZone||new Intl.DateTimeFormat('en',{timeZone:freshSession.sourceZone}).resolvedOptions().timeZone!==source.sourceZone)throw Error('Tracker timezone changed. Review from the right tracker copy.');
  return snapshot({...source,verifiedProfile:freshSession.profile});
 };
 let opened,marked=[],reviewed,addingMore=false,dayPhotoEnabled=false;
 function draw(title,intro,html){root.innerHTML=`${style}<section class="arcshare"><button id="arcshareBack" class="btn ghost">Progress</button><div class="cue">Private sharing · Sender</div><h1>${title}</h1><p>${intro}</p>${html}<p id="arcshareStatus" role="status"></p></section>`;root.scrollTop=0;root.querySelector('#arcshareBack').onclick=back;}
 function status(x){const el=root.querySelector('#arcshareStatus');if(el)el.textContent=x;}

 async function uploadPhoto(date,ref,label,dataUrl,taken,kind){
  const {mime,bytes}=bytesOf(dataUrl);
  const meta={day:date,habit:ref,event:await eventId(date,ref,dataUrl),taken,mime,length:bytes.length,digests:await partDigests(bytes)};
  const {photo}=await store.createPhoto(meta);
  for(let i=0;i<meta.digests.length;i++)await store.putPart(photo,i,bytes.subarray(i*PART,(i+1)*PART));
  await store.publish(photo);
 }
 // Push the current truth for every consented check-off, and upload any photo that a
 // new-habit-photo permission covers but the share does not have yet.
 async function sync(state){
  const snap=await loadSnapshot();
  const w=trackerWindowAt(new Date(),snap.sourceZone);
  const rev=JSON.parse(localStorage.getItem('arcShareRev')||'{}');
  for(const item of state.items.filter(i=>i.kind==='checkoff')){
   const d=snap.dates.find(x=>x.key===item.day),h=d?.items.find(a=>a.ref===item.habit);
   if(!d||!h||typeof h.checked!=='boolean')continue;
   const key=item.day+':'+item.habit,next=(rev[key]?.revision||0)+ (rev[key]?.checked===h.checked?0:1);
   if(rev[key]?.checked===h.checked)continue;
   await store.checkoff({day:item.day,habit:item.habit,event:'c-'+key.replace(':','-'),checked:h.checked,revision:next});
   rev[key]={checked:h.checked,revision:next};
  }
  localStorage.setItem('arcShareRev',JSON.stringify(rev));
  return w;
 }

 async function active(){
  let state=await store.state();
  try{await sync(state);state=await store.state();}catch(e){/* leave the management options accessible */}
  dayPhotoEnabled=state.dayPhotoEnabled===true;
  const photos=state.photos.filter(p=>p.ready);
  draw('Sharing with '+viewerName,'Only the selected check-offs and photos are visible.',`<div class="card"><span class="chip">Read-only</span><h2 style="margin-top:9px">Active until you stop</h2><p>Up to 2 MB per photo and 48 MB total. At the limit, new photos wait. Nothing is deleted automatically.</p></div>${photos.length?`<div class="card"><h2>Shared photos</h2>${photos.map((p,i)=>`<p>${esc(labelDate(p.day))} · ${p.habit==='_day'?'Day photo':'Habit proof photo'}</p><button class="btn ghost" data-drop-photo="${i}">Remove photo</button>`).join('')}</div>`:''}<button class="btn ghost" id="arcshareMore">Share more items</button><button class="btn ghost" id="arcshareStop">Stop sharing</button>`);
  for(const button of root.querySelectorAll('[data-drop-photo]'))button.onclick=()=>{const row=photos[+button.dataset.dropPhoto];
   draw('Remove this photo?','Andrel will no longer be able to open this shared copy.',`<div class="card"><p>${esc(labelDate(row.day))} · ${row.habit==='_day'?'Day photo':'Habit proof photo'}</p><p>The original and the rest of the share stay in place.</p></div><button class="btn" id="arcshareDropConfirm">Remove shared photo</button><button class="btn ghost" id="arcshareKeepPhoto">Keep photo</button>`);
   root.querySelector('#arcshareKeepPhoto').onclick=active;
   root.querySelector('#arcshareDropConfirm').onclick=async ev=>{const b=ev.currentTarget;b.disabled=true;try{await store.removePhoto(row.id);await active();status('The shared photo was removed.');}catch(e){b.disabled=false;status(e.message);}};
  };
  root.querySelector('#arcshareMore').onclick=async()=>{try{opened=await loadSnapshot();addingMore=true;marked=[];chooser();}catch(e){status(e.message);}};
  root.querySelector('#arcshareStop').onclick=()=>{
   draw('Stop sharing?','Andrel will lose access to future views and the shared copies will be removed.',`<div class="card"><p>This cannot remove photos someone already saved. It won’t change your own tracker.</p></div><button class="btn" id="arcshareStopConfirm">Stop sharing now</button><button class="btn ghost" id="arcshareKeep">Keep sharing</button>`);
   root.querySelector('#arcshareKeep').onclick=active;
   root.querySelector('#arcshareStopConfirm').onclick=async ev=>{const b=ev.currentTarget;b.disabled=true;try{await store.revoke();localStorage.removeItem('arcShareRev');localStorage.removeItem('arcShareEnabled');draw('Sharing stopped','Andrel can no longer open this share. Your local tracker is unchanged.','<div class="card"><h2>Nothing is shared now</h2></div>');}catch(e){b.disabled=false;status(e.message);}};
  };
 }

 function chooser(){
  const caption=d=>(d.mode==='today'?'Today':'Yesterday')+' · '+labelDate(d.key);
  const makeRow=(d,h,k,text)=>`<label><input type="checkbox" data-choice data-date="${d.key}" data-kind="${k}" data-ref="${esc(h.ref)}"> <span>${esc(text)}</span></label>`;
  const days=opened.dates.map(d=>`<div class="card"><h2>${esc(caption(d))}</h2>${d.locked?'<p>These tracker dates overlap. Yesterday cannot be shared right now.</p>':`${d.items.filter(h=>typeof h.checked==='boolean').map(h=>makeRow(d,h,'checkoff',h.label+' check-off · '+(h.checked?'done':'not done'))).join('')||'<p>No check-offs recorded for this date.</p>'}${d.items.filter(h=>h.existingPhoto).map(h=>makeRow(d,h,'existing-habit-photo','Share the existing '+h.label+' proof photo')).join('')}${dayPhotoEnabled&&d.dayPhotos.length?`<h3>Day photos</h3>${d.dayPhotos.map(dp=>`<label><input type="checkbox" data-choice data-date="${d.key}" data-kind="day-photo" data-ref="${dp.ref}"> <span>Day photo ${Number(dp.ref)+1}</span><img alt="Day photo ${Number(dp.ref)+1}" src="${dp.data}"></label>`).join('')}`:''}`}</div>`).join('');
  draw(addingMore?'Share more items':'Choose what to share','Only the items you select will be shared with the verified viewer.',`<div class="card"><span class="chip">One viewer</span><h3>${viewerName} · verified viewer</h3><p>Read-only until you stop sharing. Videos, files and notes stay private.</p></div>${days}<button class="btn" id="arcshareReview">Review sharing</button>`);
  for(const input of root.querySelectorAll('[data-choice]')){input.checked=marked.some(a=>a.date===input.dataset.date&&a.kind===input.dataset.kind&&a.ref===input.dataset.ref);input.onchange=()=>status('');}
  root.querySelector('#arcshareReview').onclick=()=>{try{marked=[...root.querySelectorAll('[data-choice]:checked')].map(i=>({date:i.dataset.date,kind:i.dataset.kind,ref:i.dataset.ref}));reviewed=review(opened,marked);summary();}catch(e){status(e.message);}};
 }
 function summary(){
  draw('Review before sharing',viewerName+' will see this exact selection, read-only.',`<div class="card"><h2>Visible to ${viewerName}</h2><ul>${reviewed.map(i=>`<li><strong>${esc(labelDate(i.date))}</strong> · ${esc(i.label)} ${i.kind==='checkoff'?(i.checked?'check-off (done)':'check-off (not done)'):i.kind==='existing-habit-photo'?'existing proof photo':'(selected)'}</li>`).join('')}</ul>${reviewed.filter(i=>i.kind==='existing-habit-photo'||i.kind==='day-photo').map(i=>`<img alt="Selected ${esc(i.label)} proof preview" src="${i.data}">`).join('')}<p>Photos stay shared until you remove them or stop sharing.</p></div><button class="btn" id="arcshareConfirm">Share selected progress</button><button class="btn ghost" id="arcshareEdit">Change selection</button>`);
  root.querySelector('#arcshareEdit').onclick=chooser;
  root.querySelector('#arcshareConfirm').onclick=async ev=>{
   const b=ev.currentTarget;b.disabled=true;
   try{
    const current=await loadSnapshot(),bound=confirmCurrent({opened,current,selection:marked});
    const items=[];
    for(const i of bound){
     if(i.kind==='checkoff')items.push({day:i.date,mode:i.mode,habit:i.ref,kind:'checkoff',event:'',label:i.label});
     else if(i.kind==='existing-habit-photo')items.push({day:i.date,mode:i.mode,habit:i.ref,kind:'existing-photo',event:await eventId(i.date,i.ref,i.data)});
     else if(i.kind==='day-photo')items.push({day:i.date,mode:i.mode,habit:'_day',kind:'day-photo',event:await eventId(i.date,'_day',i.data)});
     else throw Error('Choose a saved item.');
    }
    if(addingMore)await store.addItems(opened.anchor,items);else await store.consent(opened.anchor,items);
    for(const i of bound.filter(x=>x.kind==='existing-habit-photo'))await uploadPhoto(i.date,i.ref,i.label,i.data,Math.floor(Date.now()/1000),'existing-habit-photo');
    for(const i of bound.filter(x=>x.kind==='day-photo'))await uploadPhoto(i.date,'_day',i.label,i.data,Math.floor(Date.now()/1000),'day-photo');
    addingMore=false;
    await active();
   }catch(e){b.disabled=false;status(e.message);}
  };
 }

 const state = await store.state().catch(()=>null);
 if(state?.state==='active')return active();
 if(state?.state==='pending'){
  try{opened=await loadSnapshot();dayPhotoEnabled=state.dayPhotoEnabled===true;chooser();}
  catch(e){draw('Open your original tracker','Nothing has been shared.','');status(e.message);}
  return;
 }
 const refKey='arcSourceRef';
 function waiting(ref){
  draw('Verify your tracker code','Nothing is shared until you select and review your items.',`<div class="card"><p>Tracker code: <b id="arcshareRef">${esc(ref)}</b></p><p>It expires in 10 minutes and works once. Use it with Andrel's invite code on the verified sender page, then come back to this same tracker copy.</p><p><a rel="noreferrer noopener" target="_blank" href="https://arc-tracker-private-sender.pages.dev/">Open sender page</a></p></div><button class="btn" id="arcshareFinish">Finish connection</button><button class="btn ghost" id="arcshareRestart">Start over</button>`);
  root.querySelector('#arcshareFinish').onclick=async e=>{const b=e.currentTarget;b.disabled=true;try{
    const snap=await loadSnapshot();if(!hasItems(snap))throw Error('Open the tracker copy where you can see your progress. Nothing has been shared.');
    await store.finish(ref);const state=await store.state();localStorage.removeItem(refKey);opened=snap;dayPhotoEnabled=state.dayPhotoEnabled===true;chooser();
  }catch{b.disabled=false;status('No verified connection yet. Check the codes and return to this same tracker copy.');}};
  root.querySelector('#arcshareRestart').onclick=()=>{localStorage.removeItem(refKey);begin();};
 }
 function hasItems(snap){return snap.dates.some(d=>d.dayPhotos.length||d.items.some(h=>typeof h.checked==='boolean'||h.existingPhoto));}
 function begin(){
  draw('Connect this tracker copy','Before you start, make sure this copy shows the progress you want to share.',`<div class="card"><p>If you usually use the Home Screen icon, open Arc Tracker from that icon rather than from Safari. Nothing will be moved or shared at this step.</p></div><button class="btn" id="arcshareStart">Start connection</button>`);
  root.querySelector('#arcshareStart').onclick=async e=>{const b=e.currentTarget;b.disabled=true;try{const snap=await loadSnapshot();if(!hasItems(snap))throw Error('No shareable items in this copy for Today or Yesterday. Nothing was connected.');const x=await store.start(snap.sourceZone,snap.anchor);localStorage.setItem(refKey,x.ref);waiting(x.ref);}catch(e){b.disabled=false;status(e.message);}};
 }
 const ref=localStorage.getItem(refKey);
 if(ref&&/^[-_A-Za-z0-9]{16}$/.test(ref))waiting(ref);else begin();
}
