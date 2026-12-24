const fs=require('fs'),path=require('path'),store=require('../store.cjs'),file=path.join(store.dir,'rogue-node-players.json');
const object=value=>value&&typeof value==='object'&&!Array.isArray(value);
function validState(state){return object(state)&&object(state.nodes)&&Object.values(state.nodes).every(rows=>Array.isArray(rows)&&rows.every(object))&&Array.isArray(state.botRoleIDs)&&state.botRoleIDs.every(id=>Number.isSafeInteger(id)&&id>0);}
function read(){
 const data=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{nodes:{},botRoleIDs:[]};
 if(data?.version===2){
  if(!object(data.servers)||Object.entries(data.servers).some(([id,state])=>!/^\d+$/.test(id)||String(Number(id))!==id||!Number.isSafeInteger(Number(id))||Number(id)<1||!validState(state)))throw Error('无量节点库格式不支持，原数据已保留');
  return data;
 }
 if(data?.version!==undefined&&data.version!==1||!validState(data))throw Error('无量节点库格式不支持，原数据已保留');
 return{version:2,servers:{1:data}};
}
let db=read();
const key=run=>require('./progression.cjs').season+':'+run.levelId+':'+run.mapData.td.pId;
function current(){return db.servers[store.serverID()]||{nodes:{},botRoleIDs:[]};}
function edit(fn){const next=structuredClone(db),state=next.servers[store.serverID()]||={nodes:{},botRoleIDs:[]};fn(state);require('../backup-files.cjs').write(file,next);db=next;}
function record(id,run){
 store.withServer(store.serverID(),()=>store.withRole(id,()=>store.get()));
 if(Number(run.role?.roleID)!==Number(id))throw Error('无量节点角色身份无效');
 edit(state=>{const node=key(run),rows=state.nodes[node]||[];state.nodes[node]=[...rows.filter(r=>Number(r.roleID)!==Number(id)),structuredClone(run.role)].slice(-100);if(Object.keys(state.nodes).length>5000)delete state.nodes[Object.keys(state.nodes)[0]];});
}
function candidates(id,run){return (current().nodes[key(run)]||[]).filter(r=>Number(r.roleID)!==Number(id)).map(r=>({...structuredClone(r),serverID:store.serverID()}));}
function configure(ids){
 const active=new Set(store.withServer(store.serverID(),()=>require('../accounts.cjs').list())
   .filter(u=>u.roleID&&!u.creationPending).map(u=>Number(u.roleID)));
 if(!Array.isArray(ids)||ids.some(id=>!active.has(Number(id))))throw Error('人机账号无效');
 const selected=[...new Set(ids.map(Number))];
 edit(state=>{state.botRoleIDs=selected;});return [...selected];
}
function settings(){
 const ids=current().botRoleIDs;
 if(!ids.length)return [];
 const active=new Set(store.list({createdOnly:true}).map(row=>row.roleID));
 return ids.filter(id=>active.has(id));
}
module.exports={record,candidates,configure,settings};
