// Immutable offline client identity; no update or download implementation.
const crypto=require('node:crypto');
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const HEX=/^[a-f0-9]{64}$/;
function clientPath(name){
  return typeof name==='string'&&/^client\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.(?:js|css|html|json)$/.test(name)
    &&!name.split('/').some(p=>p==='.'||p==='..'||p.includes('..'))
    &&(/^client\/(app|rules|systems)\//.test(name)||['index.html','content-profile.json','server-list.json','shell.css','account-login.js','local-bridge.js','local-systems.js'].some(file=>name==='client/'+file));
}
function identity(contentID,files){
  if(!HEX.test(contentID))throw Error('Invalid client content identity');
  return hash(JSON.stringify(['maplebz-client-v1',contentID,files.map(f=>[f.path,f.bytes,f.sha256])]));
}

module.exports={hash,clientPath,identity};
