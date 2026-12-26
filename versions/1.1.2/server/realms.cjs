// Realm scope is request-local; global access is an explicit server-side choice.
// No process.env switching and no separate writers for the shared role journal.
const fs=require('node:fs'),path=require('node:path');
const context=new(require('node:async_hooks').AsyncLocalStorage)();
const file=path.join(require('./paths.cjs').dataDir,'realms.json');
const initial=()=>({version:1,defaultServerId:1,servers:[{id:1,name:'一区',enabled:true}]});
// Original SvrListView.getSvrLabel consumes row[4], using these exact text IDs.
const statusTextIDs=Object.freeze({1:1032,2:1029,3:1030,4:1031,5:1033});
function nativeStatus(value){const number=typeof value==='string'&&/^[1-5]$/.test(value)?Number(value):value;if(!Number.isInteger(number)||!Object.hasOwn(statusTextIDs,number))throw Error('服务器状态须为新服、流畅、拥挤、爆满或维护');return number;}
function statusOf(row){return row.nativeStatus===undefined?(row.enabled?2:5):nativeStatus(row.nativeStatus);}
function statusOptions(){const text=require('./config/skills-extra.json').text;return Object.entries(statusTextIDs).map(([value,id])=>({value:Number(value),name:text[id]}));}
function id(value){if(typeof value==='number'&&Number.isSafeInteger(value)&&value>0)return value;if(typeof value==='string'&&/^[1-9]\d*$/.test(value)&&Number.isSafeInteger(Number(value)))return Number(value);throw Error('服务器编号无效');}
function validate(value){
 if(!value||value.version!==1||!Array.isArray(value.servers)||!value.servers.length||value.servers.length>1000)throw Error('服务器配置格式无效');
 const seen=new Set(),servers=value.servers.map(row=>{const key=id(row?.id);if(seen.has(key)||typeof row.name!=='string'||!row.name.trim()||row.name.length>40||typeof row.enabled!=='boolean')throw Error('服务器配置无效');
  if(row.shortName!==undefined&&(typeof row.shortName!=='string'||!row.shortName.trim()||Array.from(row.shortName.trim()).length>8||/[\[\]【】<>\r\n]/.test(row.shortName)))throw Error('区服简称须为1至8字，不能包含括号或换行');
  const status=statusOf(row);if(row.enabled!==(status!==5))throw Error('服务器开放状态与原版状态不一致');
  seen.add(key);return{id:key,name:row.name.trim(),enabled:row.enabled,...(row.shortName===undefined?{}:{shortName:row.shortName.trim()}),...(row.nativeStatus===undefined?{}:{nativeStatus:status})};});
 const defaultServerId=id(value.defaultServerId);if(!seen.has(1)||!seen.has(defaultServerId))throw Error('服务器配置必须保留默认一区');
 return{version:1,defaultServerId,servers};
}
let registry=fs.existsSync(file)?validate(JSON.parse(fs.readFileSync(file,'utf8'))):initial();
function lookup(value){const key=id(value),row=registry.servers.find(r=>r.id===key);if(!row)throw Error('服务器不存在');return row;}
function current(){return context.getStore()?.serverID||1;}
function global(){return context.getStore()?.global===true;}
function withServer(value,fn){const serverID=lookup(value).id;return context.run({serverID,global:false},fn);}
function withGlobal(fn){return context.run({...context.getStore(),serverID:current(),global:true},fn);}
function roleServer(role){return role?.serverID===undefined?1:id(role.serverID);}
function allows(role){return !!role&&(global()||roleServer(role)===current());}
function assertRole(role){if(!allows(role))throw Error('角色不属于当前服务器');}
function assertOpen(value=current()){if(statusOf(lookup(value))===5)throw Error('服务器维护中，请稍后登录');}
function fromRequest(req){const query=new URL(req.url||'/', 'http://127.0.0.1').searchParams;return lookup(req.headers?.['x-local-server']??query.get('server')??1).id;}
// Native role displays split "shortName_roleName" on ASCII underscore. Old
// registries remain valid and unchanged on disk; normalize only their display.
function describe(value){const row=lookup(value),status=statusOf(row);return{...row,shortName:(row.shortName||row.id+'服').replaceAll('_','＿'),nativeStatus:status,status:status===5?'maintenance':'open',statusText:require('./config/skills-extra.json').text[statusTextIDs[status]]};}
function roleInfo(role){const row=describe(roleServer(role));return{serverID:row.id,serverId:row.id,serverName:row.name,serverShortName:row.shortName,serverStatus:row.status,serverStatusText:row.statusText,serverNativeStatus:row.nativeStatus};}
function roleLabel(role){return describe(roleServer(role)).shortName+'_'+role.baseValueAy[1];}
function view(){const {servers,defaultServerId}=registry;return{servers:servers.map(row=>describe(row.id)),defaultServerId};}
// Optimistic revision without changing the backup schema or old realm files.
function revision(){return require('node:crypto').createHash('sha256').update(JSON.stringify(registry)).digest('hex');}
function configure(data){
 if(!data||typeof data!=='object'||Array.isArray(data))throw Error('服务器配置无效');
 if(data.expectedRevision!==undefined && data.expectedRevision!==revision())
   throw Object.assign(Error('区服列表已变化，请重新读取后再编辑。'),{code:'STALE_REALMS'});
 if(typeof data.shortName==='string'&&data.shortName.includes('_'))throw Error('区服简称不能包含半角下划线 _，可使用全角 ＿');
 const next=structuredClone(registry),key=data.id===undefined?Math.max(...next.servers.map(r=>r.id))+1:id(data.id),old=next.servers.find(r=>r.id===key);
 if(data.id!==undefined&&!old)throw Error('服务器不存在；新增服务器请省略编号');
 if(data.enabled!==undefined&&typeof data.enabled!=='boolean')throw Error('服务器开放状态无效');
 let status=data.nativeStatus===undefined?(old?statusOf(old):2):nativeStatus(data.nativeStatus);
 if(data.enabled!==undefined){if(data.nativeStatus!==undefined&&data.enabled!==(status!==5))throw Error('服务器开放状态与原版状态不一致');if(data.nativeStatus===undefined)status=data.enabled?(status===5?2:status):5;}
 const row={id:key,name:data.name??old?.name,enabled:status!==5,nativeStatus:status,...(data.shortName!==undefined||old?.shortName!==undefined?{shortName:data.shortName??old.shortName}:{})};
 if(old)next.servers[next.servers.indexOf(old)]=row;else next.servers.push(row);
 const checked=validate(next);fs.mkdirSync(path.dirname(file),{recursive:true});require('./backup-files.cjs').write(file,checked);registry=checked;return view();
}
function restore(value){registry=validate(value);}
module.exports={current,global,withServer,withGlobal,roleServer,allows,assertRole,assertOpen,fromRequest,view,configure,validate,restore,id,describe,roleInfo,roleLabel,statusOptions,
 revision,snapshot:()=>structuredClone(registry),reload:()=>{registry=fs.existsSync(file)?validate(JSON.parse(fs.readFileSync(file,'utf8'))):initial();}};
