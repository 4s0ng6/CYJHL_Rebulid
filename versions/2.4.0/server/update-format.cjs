// Signed, complete client snapshots. Only JavaScript/WebView content is updateable.
const crypto=require('node:crypto');
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const HEX=/^[a-f0-9]{64}$/;
const MAX_FILE=16*1024*1024,MAX_TOTAL=64*1024*1024,MAX_FILES=512;
function clientPath(name){
  return typeof name==='string'&&/^client\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.(?:js|css|html|json)$/.test(name)
    &&!name.split('/').some(p=>p==='.'||p==='..'||p.includes('..'))
    &&(/^client\/(app|rules|systems)\//.test(name)||['index.html','content-profile.json','server-list.json','shell.css','account-login.js','local-bridge.js','local-systems.js'].some(file=>name==='client/'+file));
}
function identity(contentID,files){
  if(!HEX.test(contentID))throw Error('Invalid client content identity');
  return hash(JSON.stringify(['maplebz-client-v1',contentID,files.map(f=>[f.path,f.bytes,f.sha256])]));
}
function validate(value){
  if(value?.protocol!==1||!HEX.test(value.contentID)||!HEX.test(value.baselineID)||!HEX.test(value.clientReleaseID)
    ||!/^\d+\.\d+\.\d+$/.test(value.version)||!Number.isSafeInteger(value.sequence)||value.sequence<1
    ||!Number.isSafeInteger(value.minShell)||value.minShell<59||!Array.isArray(value.files)
    ||!value.files.length||value.files.length>MAX_FILES)throw Error('Invalid update manifest');
  let previous='',total=0;const folded=new Set();
  for(const file of value.files){
    if(!clientPath(file.path)||file.path<=previous||folded.has(file.path.toLowerCase())
      ||!HEX.test(file.sha256)||!HEX.test(file.blob)||!Number.isSafeInteger(file.bytes)
      ||file.bytes<0||file.bytes>MAX_FILE||!Number.isSafeInteger(file.compressedBytes)
      ||file.compressedBytes<1||file.compressedBytes>MAX_FILE+65536)throw Error('Invalid update file');
    previous=file.path;folded.add(file.path.toLowerCase());total+=file.bytes;
  }
  if(total>MAX_TOTAL||!value.files.some(f=>f.path==='client/index.html')
    ||!value.files.some(f=>f.path==='client/content-profile.json')
    ||identity(value.contentID,value.files)!==value.clientReleaseID)throw Error('Invalid client snapshot');
  return value;
}
function verify(envelope,trust){
  if(trust?.algorithm!=='RSA-SHA256'||!HEX.test(trust.keyID)||envelope?.format!==1||envelope.keyID!==trust.keyID
    ||typeof envelope.payload!=='string'||envelope.payload.length>400000||typeof envelope.signature!=='string')throw Error('Invalid update signature envelope');
  const der=Buffer.from(trust.publicKey,'base64'),payload=Buffer.from(envelope.payload,'base64');
  if(hash(der)!==trust.keyID||payload.toString('base64')!==envelope.payload)throw Error('Invalid update key or payload');
  const key=crypto.createPublicKey({key:der,type:'spki',format:'der'});
  if(key.asymmetricKeyType!=='rsa'||key.asymmetricKeyDetails.modulusLength<3072
    ||!crypto.verify('RSA-SHA256',payload,key,Buffer.from(envelope.signature,'base64')))throw Error('Update signature rejected');
  return validate(JSON.parse(payload.toString('utf8')));
}
module.exports={hash,HEX,MAX_FILE,MAX_TOTAL,MAX_FILES,clientPath,identity,validate,verify};
