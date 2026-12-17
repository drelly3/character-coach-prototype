// Staging defaults only. Production options require explicit approval.
export const PDF_LIMIT=10_000_000;
export const PHOTO_LIMIT=10_000_000;
export const VIDEO_LIMIT=50_000_000;
export const MANAGED_LIMIT=200_000_000;
export function photoSelected(file){return file instanceof Blob&&file.size>0&&file.size<=PHOTO_LIMIT&&/^image\/(jpeg|png|heic|heif|webp|gif|avif)(?:-sequence)?$/i.test(file.type);}
export function videoSelected(file){return file instanceof Blob&&file.size>0&&file.size<=VIDEO_LIMIT&&/^video\/(mp4|quicktime|webm)$/i.test(file.type);}
export async function pdfSelected(file){
 if(!(file instanceof Blob)||file.size<6||file.size>PDF_LIMIT||!/\.pdf$/i.test(file.name||'')||!['application/pdf','application/octet-stream',''].includes(file.type))return false;
 const head=await file.slice(0,12).text();if(!/^%PDF-[12]\.[0-9](?:\r|\n)/.test(head))return false;
 const tail=await file.slice(Math.max(0,file.size-2048)).text();return /startxref[\r\n \t]+[0-9]+[\r\n \t]+%%EOF[\r\n \t]*$/.test(tail);
}
export const safeFileName=(name='evidence')=>String(name).split(/[\\/]/).at(-1).replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,90)||'evidence';
const specs=[['photo','Photo','image/*'],['video','Video','video/mp4,video/quicktime,video/webm'],['file','File','application/pdf,.pdf']];
export function evidenceChoiceMarkup(id){
 if(typeof id!=='string'||!/^[A-Za-z0-9_-]{1,55}$/.test(id))return '';
 const key='evidence-choice-'+id;
 return `<div class="habit-evidence-menu" data-attachment-choice data-habit="${id}"><button type="button" class="habit-evidence-action" aria-expanded="false" aria-controls="${key}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.5"/><path d="m3 17 5-4 3 2 4-4 6 5"/></svg> Add evidence</button><div class="habit-evidence-types" id="${key}" role="group" aria-label="Evidence type" hidden>${specs.map(([k,l,a])=>`<label>${l}<input type="file" aria-label="Add ${l.toLowerCase()}" accept="${a}" data-kind="${k}"></label>`).join('')}</div><p role="status"></p></div>`;
}
export function wireEvidenceChoice(root,choose){
 const button=root.querySelector('button'), options=root.querySelector('[role=group]');
 const open=v=>{options.hidden=!v;button.setAttribute('aria-expanded',String(v));};
 button.onclick=()=>open(options.hidden);
 root.addEventListener('keydown',e=>{if(e.key==='Escape'){open(false);button.focus();}});
 for(const f of options.querySelectorAll('input'))f.onchange=()=>{const selected=f.files?.[0],kind=f.dataset.kind;f.value='';if(selected){open(false);choose(kind,selected,root.querySelector('[role=status]'));}};
}
