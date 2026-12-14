import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
const tmp=mkdtempSync(join(tmpdir(),'arc-coach-'));
try {
 const [{filename}]=JSON.parse(execFileSync('npm',['pack','@mlc-ai/web-llm@0.2.89','--json','--pack-destination',tmp],{encoding:'utf8'}));
 const content=execFileSync('tar',['-xOf',join(tmp,filename),'package/lib/index.js'],{maxBuffer:10*1024*1024});
 const digest=createHash('sha256').update(content).digest('hex');
 if(digest!=='2655840c7eb90cd8b310a3e3394a91fae30d20012fd8274e9291d688e88325b5')throw Error('Unexpected runtime checksum');
 writeFileSync('www/coach-runtime.mjs',content);
 writeFileSync('www/coach-runtime-license.txt',execFileSync('tar',['-xOf',join(tmp,filename),'package/LICENSE']));
} finally {rmSync(tmp,{recursive:true,force:true});}
