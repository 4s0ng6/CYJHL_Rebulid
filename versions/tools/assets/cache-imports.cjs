const {resourceURL}=require('./source-origin.cjs');
const {reportPath}=require('../context.cjs');
const fs=require('fs'),path=require('path');
const root=require('../context.cjs').oriRoot;
const chars='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function uuid(id){if(id.length!==22)return id;let h=id.slice(0,2);for(let i=2;i<22;i+=2){const a=chars.indexOf(id[i]),b=chars.indexOf(id[i+1]);h+=(a>>2).toString(16)+((a&3)<<2|b>>4).toString(16)+(b&15).toString(16);}return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');}
const jobs=[];
for(const name of process.argv.slice(2)){
 const dir=path.join(root,'assets',name),file=fs.readdirSync(dir).find(n=>n.startsWith('config.'));
 const c=JSON.parse(fs.readFileSync(path.join(dir,file)));const versions=c.versions?.import||[];
 for(let i=0;i<versions.length;i+=2){const id=typeof versions[i]==='number'?uuid(c.uuids[versions[i]]):versions[i];jobs.push(`assets/${name}/import/${id.slice(0,2)}/${id}.${versions[i+1]}.json`);}
}
let done=0,failed=[];
(async()=>{await Promise.all(Array.from({length:20},async()=>{while(jobs.length){const p=jobs.shift(),out=path.join(root,p);if(fs.existsSync(out))continue;try{const r=await fetch(resourceURL(p),{signal:AbortSignal.timeout(60000)});if(!r.ok)throw Error(r.status);const b=Buffer.from(await r.arrayBuffer());fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,b);if(++done%100===0)console.log('cached',done,'remaining',jobs.length);}catch(e){failed.push([p,e.message]);}}}));fs.writeFileSync(reportPath('cache-failures.json'),JSON.stringify(failed,null,2));console.log('DONE',done,'FAILED',failed.length);})().catch(console.error);
