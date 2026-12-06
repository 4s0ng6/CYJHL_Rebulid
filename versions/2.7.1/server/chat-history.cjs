// Public local-world history belongs to the realm, not a websocket session.
const fs=require('node:fs'),path=require('node:path'),store=require('./store.cjs');
const file=path.join(store.dir,'chat-history.json'),LIMIT=20;
let saved;
function state(){
  if(saved)return saved;
  const data=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{schemaVersion:1,realms:{}};
  if(data.schemaVersion!==1||!data.realms||typeof data.realms!=='object'||Array.isArray(data.realms))throw Error('聊天历史结构不受支持，原记录已保留');
  for(const [id,rows]of Object.entries(data.realms))if(!/^[1-9]\d*$/.test(id)||!Array.isArray(rows)||rows.some(row=>!row||!Number.isSafeInteger(row.SenderId)||typeof row.SenderName!=='string'||typeof row.SendContext!=='string'||!Number.isSafeInteger(row.sendTime)))throw Error('聊天历史记录无效，原记录已保留');
  saved=data;return saved;
}
function read(serverID){return structuredClone((state().realms[serverID]||[]).slice(-LIMIT));}
function append(serverID,item){
  if(!Number.isSafeInteger(Number(serverID))||Number(serverID)<1)throw Error('聊天区服无效');
  const next=structuredClone(state());next.realms[serverID]=[...(next.realms[serverID]||[]),structuredClone(item)].slice(-LIMIT);
  require('./backup-files.cjs').write(file,next);saved=next;
}
module.exports={read,append,LIMIT,reload(){saved=undefined;}};
