import {repairedResources} from '../assets/resource-repairs.js';
// Original bytes live in the signed client snapshot, leaving the APK's Cocos
// resources/baseline intact. Only these pinned missing native URLs are repaired.
let installed=false;
export function installResourceRepairs(){
  if(installed)return;installed=true;
  const downloader=cc.assetManager.downloader,cache=new Map(),audio=new Map();
  function entry(url){
    const address=new URL(url,location.href);
    return address.origin===location.origin?repairedResources[address.pathname.replace(/\.raw$/,'')]:null;
  }
  function bytes(row){
    if(!cache.has(row.file))cache.set(row.file,fetch(new URL('../assets/'+row.file,import.meta.url)).then(response=>{
      if(!response.ok)throw Error('原资源补充数据读取失败');return response.json();
    }).then(data=>{
      if(data.sha256!==row.sha256||data.bytes!==row.bytes)throw Error('原资源补充清单不一致');
      const raw=atob(data.data),result=Uint8Array.from(raw,c=>c.charCodeAt(0));
      if(result.byteLength!==row.bytes)throw Error('原资源补充数据不完整');
      return result;
    }).catch(error=>{cache.delete(row.file);throw error;}));
    return cache.get(row.file);
  }
  function wrap(original){return function(url,options,done){
    const row=entry(url);if(!row)return original.call(this,url,options,done);
    bytes(row).then(data=>{
      if(row.type==='image/gif')return done(null,data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength));
      // Keep the engine's WEB_AUDIO/DOM_AUDIO selection and parser unchanged.
      if(!audio.has(row.file))audio.set(row.file,URL.createObjectURL(new Blob([data],{type:row.type})));
      original.call(this,audio.get(row.file),options,done);
    }).catch(error=>done(error));
  };}
  // GIFCache copies .bin into .gif when first opened. Cover both initialization
  // orders while retaining its original multi-frame GIF parser.
  for(const ext of ['.bin','.gif','.wav']){
    const original=downloader._downloaders[ext];
    if(original)downloader.register(ext,wrap(original));
  }
}
