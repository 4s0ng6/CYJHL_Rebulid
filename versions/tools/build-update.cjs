// Publish complete signed metadata plus compressed content-addressed objects.
// Clients fetch only hashes missing locally; no sequence of old patches is needed.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib');
const {spawnSync}=require('node:child_process');
const workspace=path.resolve(__dirname,'../..');
function atomic(file,bytes){
  fs.mkdirSync(path.dirname(file),{recursive:true});const temp=file+'.'+crypto.randomUUID()+'.tmp';
  const fd=fs.openSync(temp,'wx');try{fs.writeFileSync(fd,bytes);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
  fs.renameSync(temp,file);
}
function checkSequence(previous,manifest){
  if(!previous)return;
  const keys=['protocol','version','baselineID','contentID','clientReleaseID','minShell'];
  if(previous.sequence>manifest.sequence||previous.sequence===manifest.sequence&&keys.some(key=>previous[key]!==undefined&&previous[key]!==manifest[key]))
    throw Error('New content requires an increasing publication sequence');
}
function build({root,output,sequence,minShell,python='python',initKey=false}){
  const format=require(path.join(root,'server/update-format.cjs'));
  const policyMinimum=JSON.parse(fs.readFileSync(path.join(root,'update-policy.json'),'utf8')).minShellBuild;
  minShell??=policyMinimum;
  if(!Number.isSafeInteger(minShell)||minShell<policyMinimum)throw Error('Minimum shell cannot be below this source policy');
  const publicFile=path.join(root,'update-public.json'),privateFile=path.join(root,'android/signing/update-release.pem');
  if(initKey){
    if(fs.existsSync(publicFile)||fs.existsSync(privateFile))throw Error('Update signing key already exists; never rotate it implicitly');
    const pair=crypto.generateKeyPairSync('rsa',{modulusLength:3072});
    const publicKey=pair.publicKey.export({type:'spki',format:'der'});
    fs.mkdirSync(path.dirname(privateFile),{recursive:true});
    fs.writeFileSync(privateFile,pair.privateKey.export({type:'pkcs8',format:'pem'}),{flag:'wx',mode:0o600});
    atomic(publicFile,JSON.stringify({algorithm:'RSA-SHA256',keyID:format.hash(publicKey),publicKey:publicKey.toString('base64')},null,2)+'\n');
    return {keyCreated:true,publicKeyID:format.hash(publicKey)};
  }
  if(!Number.isSafeInteger(sequence)||sequence<1)throw Error('Specify a positive --sequence for the content publication');
  const trust=JSON.parse(fs.readFileSync(publicFile,'utf8'));
  const key=crypto.createPrivateKey(fs.readFileSync(privateFile));
  if(format.hash(crypto.createPublicKey(key).export({type:'spki',format:'der'}))!==trust.keyID)throw Error('Update signing key does not match the installed public key');
  const original=spawnSync(python,['-B',path.join(root,'android/online_inputs.py')],{encoding:'utf8',windowsHide:true});
  if(original.error||original.status!==0)throw Error(original.error?.message||original.stderr);
  const baseline=JSON.parse(original.stdout),snapshot=require(path.join(root,'server/client-release.cjs')).snapshot(root);
  const blobs=new Map();
  const files=snapshot.files.map(entry=>{
    const raw=fs.readFileSync(path.join(root,entry.path));
    if(raw.length!==entry.bytes||format.hash(raw)!==entry.sha256)throw Error('Client source changed during publication: '+entry.path);
    const compressed=zlib.gzipSync(raw,{level:9}),blob=format.hash(compressed);
    blobs.set(blob,compressed);return {...entry,blob,compressedBytes:compressed.length};
  });
  const manifest=format.validate({protocol:1,version:JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8')).version,
    sequence,minShell,baselineID:baseline.baselineID,contentID:snapshot.contentID,clientReleaseID:snapshot.clientReleaseID,files});
  const payload=Buffer.from(JSON.stringify(manifest));
  // The build directory is disposable. A released sequence must remain
  // protected after cleanup, so also compare the durable release metadata.
  const releaseFile=path.join(root,'../server/server-release.json');
  if(fs.existsSync(releaseFile)){const release=JSON.parse(fs.readFileSync(releaseFile,'utf8'));if(release.update)checkSequence({version:release.version,...release.update},manifest);}
  const envelope={format:1,keyID:trust.keyID,payload:payload.toString('base64'),signature:crypto.sign('RSA-SHA256',payload,key).toString('base64')};
  format.verify(envelope,trust);
  const current=path.join(output,'current.json');
  if(fs.existsSync(current)){
    const previous=format.verify(JSON.parse(fs.readFileSync(current,'utf8')),trust);
    checkSequence(previous,manifest);
  }
  for(const [id,bytes]of blobs)atomic(path.join(output,'objects',id+'.gz'),bytes);
  atomic(current,JSON.stringify(envelope)+'\n');
  atomic(path.join(root,'android/build/update-bootstrap.json'),JSON.stringify({trust,manifest:envelope})+'\n');
  return {version:manifest.version,sequence,clientReleaseID:manifest.clientReleaseID,baselineID:manifest.baselineID,
    files:files.length,compressedBytes:[...blobs.values()].reduce((sum,b)=>sum+b.length,0),output,originalFiles:baseline.originalFiles};
}
if(require.main===module){
  const args=process.argv.slice(2),arg=name=>args[args.indexOf(name)+1];
  const registry=require('../manifest.json'),entry=registry.versions.find(v=>v.version===arg('--version')&&v.mode==='online');
  if(!args.includes('--version')||!entry)throw Error('Specify the registered online --version');
  const root=path.join(workspace,'versions',entry.directory),output=path.resolve(args.includes('--output')?arg('--output'):path.join(root,'android/build/updates'));
  if(!output.startsWith(workspace+path.sep)||output.split(path.sep).some(part=>['data','signing'].includes(part)))throw Error('Update output must be a workspace build/export directory');
  console.log(JSON.stringify(build({root,output,sequence:Number(arg('--sequence')),minShell:args.includes('--min-shell')?Number(arg('--min-shell')):undefined,
    python:process.env.BZ_PYTHON||'python',initKey:args.includes('--init-key')})));
}
module.exports={build};
