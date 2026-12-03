// No store/accounts dependencies: identity checks run before reading role data.
const fs=require('node:fs'),path=require('node:path');
const format=require('./client-identity.cjs');
function snapshot(root=path.resolve(__dirname,'..')){
  const profile=JSON.parse(fs.readFileSync(path.join(root,'client/content-profile.json'),'utf8'));
  const contract=require(path.join(root,'client/systems/content-contract.js'));
  const contentID=format.hash(contract.canonical(profile)),files=[];
  function visit(directory){
    for(const entry of fs.readdirSync(directory,{withFileTypes:true})){
      if(entry.isSymbolicLink())throw Error('Client release cannot contain symlinks');
      const source=path.join(directory,entry.name);
      if(entry.isDirectory())visit(source);
      else if(entry.isFile()){
        const name=path.relative(root,source).replaceAll('\\','/');
        if(!format.clientPath(name))throw Error('Unsupported client update path: '+name);
        const bytes=fs.readFileSync(source);files.push({path:name,bytes:bytes.length,sha256:format.hash(bytes)});
      }
    }
  }
  visit(path.join(root,'client'));files.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
  return {contentID,clientReleaseID:format.identity(contentID,files),files};
}
let current;
function get(){return current??=snapshot();}
function identity(){const {contentID,clientReleaseID}=get();return {contentID,clientReleaseID};}
function matches(value){const expected=identity();return !!value&&value.contentID===expected.contentID&&value.clientReleaseID===expected.clientReleaseID;}
function fromRequest(req){
  return {contentID:req.headers['x-maple-content'],clientReleaseID:req.headers['x-maple-release']};
}
function guarded(req,pathname,admin){
  if(pathname==='/local/logout')return false; // Revoke old sessions even after a deployment.
  if(pathname.startsWith('/local/'))return true;
  if(pathname.startsWith('/online/'))return true;
  if(['/api/role','/api/equipment','/api/catalog'].includes(pathname))return !admin;
  return req.method==='POST'&&!/^\/(api|updates)(\/|$)/.test(pathname)&&pathname!=='/GetServerList';
}
module.exports={snapshot,get,identity,matches,fromRequest,guarded};
