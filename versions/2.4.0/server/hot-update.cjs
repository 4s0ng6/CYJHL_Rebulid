const fs=require('node:fs'),path=require('node:path');
const format=require('./update-format.cjs'),client=require('./client-release.cjs');
function load(root=path.resolve(__dirname,'..'),folder=path.join(root,'updates')){
  const file=path.join(folder,'current.json');
  if(!fs.existsSync(file))return null;
  const trust=JSON.parse(fs.readFileSync(path.join(root,'update-public.json'),'utf8'));
  const envelope=JSON.parse(fs.readFileSync(file,'utf8')),manifest=format.verify(envelope,trust);
  const expected=client.snapshot(root);
  if(manifest.contentID!==expected.contentID||manifest.clientReleaseID!==expected.clientReleaseID)throw Error('Update target does not match installed server/client sources');
  const blobs=new Map();
  for(const entry of manifest.files){
    const location=path.join(folder,'objects',entry.blob+'.gz'),stat=fs.statSync(location);
    const compressed=fs.readFileSync(location);
    if(!stat.isFile()||stat.size!==entry.compressedBytes||format.hash(compressed)!==entry.blob)throw Error('Missing or damaged update object');
    const raw=require('node:zlib').gunzipSync(compressed,{maxOutputLength:entry.bytes+1});
    if(raw.length!==entry.bytes||format.hash(raw)!==entry.sha256)throw Error('Invalid expanded update object');
    blobs.set(entry.blob,{location,size:entry.compressedBytes});
  }
  return {envelope,manifest,blobs};
}
// Each process owns one immutable release. Deploy server code and target together, then restart.
const release=load();
if(release&&!client.matches(release.manifest))throw Error('Update target changed during server startup');
function negotiate(query){
  if(!release)return {status:'unavailable',message:'服务端尚未发布配套更新，请稍后重试'};
  const m=release.manifest;
  if(query.get('protocol')!=='1'||!/^\d+$/.test(query.get('shell')||'')||Number(query.get('shell'))<m.minShell
    ||query.get('baseline')!==m.baselineID)return {status:'apk-required',version:m.version,message:'本次更新需要安装新版客户端'};
  return {status:query.get('release')===m.clientReleaseID&&query.get('content')===m.contentID?'current':'update',manifest:release.envelope};
}
function serve(req,res,pathname){
  const match=/^\/updates\/objects\/([a-f0-9]{64})\.gz$/.exec(pathname),entry=match&&release?.blobs.get(match[1]);
  if(!entry){res.writeHead(404);res.end();return;}
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{Allow:'GET, HEAD'});res.end();return;}
  let start=0,end=entry.size-1,status=200;
  if(req.headers.range){
    const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
    start=range?Number(range[1]):-1;end=range&&range[2]?Number(range[2]):end;
    if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>end||end>=entry.size){res.writeHead(416,{'Content-Range':'bytes */'+entry.size});res.end();return;}
    status=206;
  }
  res.writeHead(status,{'Content-Type':'application/gzip','Content-Length':end-start+1,'Accept-Ranges':'bytes',
    'Cache-Control':'public, max-age=31536000, immutable','ETag':'"'+match[1]+'"',
    ...(status===206?{'Content-Range':`bytes ${start}-${end}/${entry.size}`}:{})});
  if(req.method==='HEAD'){res.end();return;}
  const stream=fs.createReadStream(entry.location,{start,end});
  stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res);
}
module.exports={load,negotiate,serve};
