const {resourceURL}=require('./source-origin.cjs');
const {reportPath}=require('../context.cjs');
const fs=require('fs'),path=require('path');
const root=require('../context.cjs').root,oriRoot=require('../context.cjs').oriRoot,outRoot=oriRoot;
const bases=[require('../context.cjs').assetRoot,require('../context.cjs').patchRoot,require('../context.cjs').apkRoot];
const chars='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function uuid(id){if(id.length!==22)return id;let h=id.slice(0,2);for(let i=2;i<22;i+=2){const a=chars.indexOf(id[i]),b=chars.indexOf(id[i+1]);h+=(a>>2).toString(16)+((a&3)<<2|b>>4).toString(16)+(b&15).toString(16);}return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');}
const jobs=[],unknown=[];
for(const name of process.argv.slice(2)){
 const d=path.join(outRoot,'assets',name),c=JSON.parse(fs.readFileSync(path.join(d,fs.readdirSync(d).find(n=>n.startsWith('config.')))));
 const imp=Object.fromEntries(Array.from({length:(c.versions.import||[]).length/2},(_,i)=>[c.versions.import[2*i],c.versions.import[2*i+1]]));
 for(let i=0;i<(c.versions.native||[]).length;i+=2){
  const index=c.versions.native[i],id=uuid(typeof index==='number'?c.uuids[index]:index),ver=c.versions.native[i+1];
  let ext;
  for(const base of bases){const dir=path.join(base,name,'import',id.slice(0,2));if(!fs.existsSync(dir))continue;const f=fs.readdirSync(dir).find(n=>n.startsWith(id+'.')&&n.endsWith('.json'));if(f){ext=fs.readFileSync(path.join(dir,f),'utf8').match(/"(\.(?:png|jpg|jpeg|webp|mp3|wav|ogg|m4a|ttf|mbin|bin|skel|plist|atlas|txt))"/)?.[1];if(ext)break;}}
  if(!ext)ext={'cc.Texture2D':'.png','cc.TTFFont':'.ttf'}[c.types[c.paths[index]?.[1]]];
  if(!ext){unknown.push([name,id]);continue;}
  const p=`assets/${name}/native/${id.slice(0,2)}/${id}.${ver}${ext}`,bare=p.replace('.'+ver+ext,ext);
  if(bases.some(base=>fs.existsSync(path.join(base,p.slice(7)))||fs.existsSync(path.join(base,bare.slice(7)))))continue;jobs.push(p);
 }
}
console.log('missing native',jobs.length,'unknown extensions',unknown.length);let done=0;const failed=[];
(async()=>{await Promise.all(Array.from({length:12},async()=>{while(jobs.length){const p=jobs.shift();for(let attempt=0;attempt<3;attempt++){try{const r=await fetch(resourceURL(p),{signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error(r.status);const b=Buffer.from(await r.arrayBuffer()),out=path.join(outRoot,p);fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,b);if(++done%100===0)console.log('native cached',done);break;}catch(e){if(attempt===2)failed.push([p,e.message]);}}}}));fs.writeFileSync(reportPath('native-failures.json'),JSON.stringify({failed,unknown},null,2));console.log('native complete',done,'failures',failed.length);})().catch(console.error);
