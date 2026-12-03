const {resourceURL}=require('./source-origin.cjs');
const {reportPath}=require('../context.cjs');
const fs=require('fs'),path=require('path');
const dir=path.join(require('../context.cjs').oriRoot,'assets/maps');
const c=JSON.parse(fs.readFileSync(path.join(dir,fs.readdirSync(dir).find(n=>n.startsWith('config.')))));
const chars='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function uuid(id){if(id.length!==22)return id;let h=id.slice(0,2);for(let i=2;i<22;i+=2){const a=chars.indexOf(id[i]),b=chars.indexOf(id[i+1]);h+=(a>>2).toString(16)+((a&3)<<2|b>>4).toString(16)+(b&15).toString(16);}return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');}
const jobs=[];for(let i=0;i<c.versions.native.length;i+=2){const id=uuid(c.uuids[c.versions.native[i]]);jobs.push(`native/${id.slice(0,2)}/${id}.${c.versions.native[i+1]}.mbin`);}
let done=0;const failures=[];
(async()=>{await Promise.all(Array.from({length:12},async()=>{while(jobs.length){const p=jobs.shift(),out=path.join(dir,p);if(fs.existsSync(out))continue;for(let attempt=0;attempt<3;attempt++){try{const r=await fetch(resourceURL('assets/maps/'+p),{signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error(r.status);const bytes=Buffer.from(await r.arrayBuffer());fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,bytes);if(++done%200===0)console.log('maps cached',done);break;}catch(e){if(attempt===2)failures.push([p,e.message]);}}}}));fs.writeFileSync(reportPath('map-failures.json'),JSON.stringify(failures));console.log('maps complete',done,'failures',failures.length);})().catch(console.error);
