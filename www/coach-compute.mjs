import {CreateMLCEngine,prebuiltAppConfig} from './coach-runtime.mjs';
const id='LFM2.5-1.2B-Instruct-q4f16_1-MLC';
const base=prebuiltAppConfig.model_list.find(m=>m.model_id===id);
const model='https://huggingface.co/mlc-ai/LFM2.5-1.2B-Instruct-q4f16_1-MLC/resolve/5ee9872852480fda71940dbc384ef11bd48347d1/';
const model_lib='https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/b8abdcc3cf23f1ad9ad72c865377d246961ffdc4/web-llm-models/v0_2_87/base/LFM2.5-1.2B-Instruct-q4f16_1_cs1k-webgpu.wasm';
// Network is only used for the immutable model download. Once loaded, never allow fetch while handling prompts.
const networkFetch=self.fetch.bind(self);
let downloading=false;
self.fetch=async (input,init)=>{
 if(!downloading)throw Error('Network disabled outside model load');
 const u=new URL(input instanceof Request?input.url:String(input),self.location.href);
 if(!(u.hostname==='huggingface.co'||u.hostname.endsWith('.huggingface.co')||u.hostname.endsWith('.hf.co')||u.hostname==='raw.githubusercontent.com'))throw Error('Unexpected model asset host');
 return networkFetch(input,{...init,credentials:'omit',referrerPolicy:'no-referrer'});
};
let engine=null;
self.onmessage=async({data:d})=>{const post=(type,result)=>self.postMessage({type,id:d.id,result});try{
 if(d.type==='load'){
  const a=await self.navigator.gpu?.requestAdapter();if(!a?.features.has('shader-f16'))throw Error('This browser does not offer the WebGPU support needed for private Coach. Nothing was downloaded.');
  downloading=true;
  try { engine=await CreateMLCEngine(id,{appConfig:{model_list:[{...base,model,model_lib}]},initProgressCallback:r=>{
    const text=String(r.text||'');
    const detail=text.match(/^(Fetching param cache|Loading model from cache)\[(\d+)\/(\d+)\]/);
    const phase=detail?.[1]==='Loading model from cache'?'prepare':detail||text.startsWith('Start to fetch params')?'download':'start';
    post('progress',{phase,percent:Math.round(Math.max(0,Math.min(1,r.progress||0))*100),completed:detail?Number(detail[2]):0,total:detail?Number(detail[3]):0});
   }}); } finally {downloading=false;} post('ok',true);return;
 }
 if(d.type!=='reply'||!engine)throw Error('Private Coach is not ready.');
 const o=await engine.chat.completions.create({messages:d.messages,temperature:0.2,max_tokens:100,stream:false});const text=o.choices?.[0]?.message?.content?.trim();if(!text)throw Error('Empty response');post('ok',text);
}catch(e){
 const message=String(e?.message||'');
 const noSpace=e?.name==='QuotaExceededError'||/quota exceeded|not enough (?:disk|storage) space|disk (?:is )?full/i.test(message);
 post('error',message.startsWith('This browser')?message:noSpace
  ?'Safari could not save the model because it ran out of browser storage. Free some space and retry on Wi-Fi, or keep using tracker answers.'
  :'Private Coach could not finish on this device.');
}};
