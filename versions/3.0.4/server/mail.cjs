const store=require('./store.cjs'),inventory=require('./inventory.cjs'),crypto=require('crypto');
const {item}=require('./config/tables.json');
const validInbox = inbox => inbox && typeof inbox === 'object' && !Array.isArray(inbox);
function canDeliver(role,id) {
  const inbox=role.adminMail;
  return inbox === undefined || (validInbox(inbox) && !Object.hasOwn(inbox,id));
}

function send(data){
  const quick=Object.hasOwn(data,'loadout');
  const targets=[...new Set(data.targetIDs?.map(Number)||[])];
  const active=new Set(require('./accounts.cjs').list().filter(u=>u.roleID&&(!quick||!u.creationPending)).map(u=>Number(u.roleID)));
  if(!targets.length||targets.length>500||targets.some(id=>!active.has(id)))throw Error('请选择有效目标账号');
  if(quick){
    if(data.rows!==undefined||!data.loadout||typeof data.requestID!=='string'||!/^[a-f0-9]{32}$/.test(data.requestID))
      throw Error('快捷配装须单独发送，请重新选择');
    const attachment=require('./quick-loadout.cjs').attachment(data.loadout);
    const id='loadout-'+data.requestID;
    const batch=crypto.createHash('sha256').update(JSON.stringify([targets.sort((a,b)=>a-b),attachment.loadout])).digest('hex');
    return deliver(targets,id,{...attachment,batch});
  }
  const rows=inventory.validate(data.rows),id=crypto.randomUUID();
  const {costs,canHold}=require('./gameplay-inventory.cjs');
  const Item=costs(rows.map(r=>[r.itemID,r.quantity]));
  if(Object.entries(Item).some(([key,n])=>!canHold(key,n)))throw Error('邮件附件合计超过持有上限');
  const title=String(data.title||'飞鸽传书'),content=String(data.content||'服主发送的物品与资源');
  return deliver(targets,id,{Item,rows,title,content});
}

function deliver(targets,id,attachment){
  const time=Date.now();
  store.updateMany(targets,roles=>{
    for(const role of Object.values(roles)){
      if(!canDeliver(role,id)){
        if(attachment.batch && validInbox(role.adminMail) && role.adminMail[id]?.batch===attachment.batch)continue;
        throw Error('邮箱记录异常或发送编号重复，已保留原数据');
      }
      role.adminMail??={};
      role.adminMail[id]={id,time,state:0,msg:attachment.loadout?'localLoadoutTitle':'localAdminMailTitle',email:'localAdminMailBody',...attachment};
    }
  },{mailOnly:true});
  return {ok:true,id,targets:targets.length};
}

function rpc(method,p){
  if(!['getGMGiveItemList','GetGMGiveItem','GetEmailState'].includes(method))return null;
  const {adminMail:inbox={},roleID,lifeEpoch=0}=store.get();
  if(!validInbox(inbox))return {eRet:0,message:'邮箱记录异常，已保留原数据'};
  if(method==='getGMGiveItemList'){
    for(const m of Object.values(inbox))if(m?.loadout){delete m.loadout;delete m.batch;}
    return {eRet:1,AwardList:inbox};
  }
  if(method==='GetEmailState')return {eRet:1,emailState:Number(Object.values(inbox).some(m=>m?.state===0))};
  const indexID=p.indexID,mail=Object.hasOwn(inbox,indexID)&&inbox[indexID];
  if(!mail)return {eRet:0,message:'邮件不存在'};
  const result={eRet:1,rewardArray:{},equipObj:{},indexID,roleID,lifeEpoch};
  if(mail.state===1)return {...result,already:true};
  const quick=String(indexID).startsWith('loadout-');
  if(mail.state!==0 || (quick ? !mail.loadout || mail.id!==indexID : !Array.isArray(mail.rows) || !mail.rows.length))
    return {eRet:0,message:'邮件记录异常，已保留原数据'};
  try {
    const saved=store.update(role=>{
      const m=role.adminMail[indexID];
      if(quick){
        try { Object.assign(result,require('./quick-loadout.cjs').grant(role,m)); }
        catch(error){ throw new inventory.GrantError(error.message); }
      }else for(const row of m.rows){
        inventory.grant(role,row);
        const {id,itemID,quantity}=row,{equipObj,rewardArray}=result;
        if(row.kind==='item'&&item[id].EquipType>0)(equipObj[id]??=[1,0,0])[1]+=quantity;
        else rewardArray[itemID]=(rewardArray[itemID]||0)+quantity;
      }
      m.state=1;
      m.claimedAt=Date.now();
    });
    return {...result,psych:saved.veinObj?.[0]||0};
  } catch (error) {
    if (error instanceof inventory.GrantError) return {eRet:0,localUnsupported:true,message:error.message};
    throw error;
  }
}
module.exports={send,rpc,canDeliver};
