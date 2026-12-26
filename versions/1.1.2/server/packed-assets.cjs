'use strict';
// Only read the private, installer-verified pack. File names from the
// network are dictionary keys, never offsets or filesystem destinations.
const fs = require('node:fs');
const path = require('node:path');
const inflate = require('node:util').promisify(require('node:zlib').inflate);
const MAX_BLOCK = 64 * 1024 * 1024;
const MAX_CACHE = 4 * 1024 * 1024;
const bare = name => name.replace(/\.([a-f0-9]{5})(?=\.[^.]+$)/, '');

function open(folder) {
  const file=path.join(folder,'assets.bin');
  const bytes=fs.statSync(file).size;
  if (!bytes) throw Error('离线资源包为空');
  let handle;
  // Only installer-provided index names can allocate a cache entry.
  const available=new Set(fs.readdirSync(folder).filter(n=>n.endsWith('.json')).map(n=>n.slice(0,-5)));
  const empty=Object.freeze(Object.create(null));
  const indexes=new Map(), inflight=new Map(), cache=new Map();
  let cached=0;
  function index(name) {
    if (!available.has(name)) return empty;
    if (!indexes.has(name)) {
      const source=path.join(folder,name+'.json');
      indexes.set(name,JSON.parse(fs.readFileSync(source,'utf8')));
    }
    return indexes.get(name);
  }
  function lookup(p) {
    const parts=/^assets\/([a-zA-Z0-9_-]+)\/((?:native|import)\/.+)$/.exec(p);
    if (!parts) return;
    const [,bundle,key]=parts;
    const web=index('web-'+bundle);
    let span=web[key];
    if (!span) {
      const plain=bare(key);
      span=(plain!==key && web[plain]) || index('fallback-'+bundle)[plain];
    }
    if (!span && key.startsWith('native/')) {
      const names=index('native'), filename=path.posix.basename(key);
      if (Object.hasOwn(names,filename)) span=names[filename];
      else {
        const base=bare(filename);
        if (Object.hasOwn(names,base)) span=names[base];
      }
    }
    if (!span) return;
    const [start,size,raw,offset,length]=span;
    if (span.length!==5 || !span.every(n=>Number.isSafeInteger(n)&&n>=0) ||
        raw>MAX_BLOCK || size>raw || start+size>bytes || offset+length>raw)
      throw Error('离线资源索引无效');
    return span;
  }
  async function block(start,size,raw) {
    const fd=await (handle??=fs.promises.open(file,'r'));
    const packed=Buffer.allocUnsafe(size);
    for (let read=0;read<size;) {
      const {bytesRead}=await fd.read(packed,read,size-read,start+read);
      if (!bytesRead) throw Error('离线资源不完整');
      read+=bytesRead;
    }
    const data=size===raw?packed:await inflate(packed,{maxOutputLength:raw});
    if (data.length!==raw) throw Error('离线资源长度不符');
    return data;
  }
  async function read([start,size,raw,offset,length]) {
    if (!length) return Buffer.alloc(0);
    const key=start+'-'+size+'-'+raw;
    let data=cache.get(key);
    if (data) {
      // Retain the shared blocks most recently requested by Cocos.
      cache.delete(key);cache.set(key,data);
    } else {
      let pending=inflight.get(key);
      if (!pending) {
        pending=block(start,size,raw).then(data=>{
          // Only shared blocks are worth retaining. Large images stream once.
          if (length!==raw && raw<=MAX_CACHE) {
            while (cached+raw>MAX_CACHE) {
              const oldest=cache.keys().next().value;
              cached-=cache.get(oldest).length;
              cache.delete(oldest);
            }
            cache.set(key,data);cached+=raw;
          }
          return data;
        }).finally(()=>inflight.delete(key));
        inflight.set(key,pending);
      }
      data=await pending;
    }
    return data.subarray(offset,offset+length);
  }
  return {lookup,read,async close(){if(handle)await (await handle).close();}};
}
module.exports={open};
