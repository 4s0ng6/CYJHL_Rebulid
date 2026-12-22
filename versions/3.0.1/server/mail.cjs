const store=require('./store.cjs'),inventory=require('./inventory.cjs'),crypto=require('crypto');
const {item}=require('./config/tables.json');
const validInbox = inbox => inbox && typeof inbox === 'object' && !Array.isArray(inbox);
function canDeliver(role,id) {
  const inbox=role.adminMail;
  return inbox === undefined || (validInbox(inbox) && !Object.hasOwn(inbox,id));
}

function send(data){
  const rows=inventory.validate(data.rows),targets=[...new Set(data.targetIDs?.map(Number)||[])];
  const active=new Set(require('./accounts.cjs').list().map(u=>Number(u.roleID)));
  if(!targets.length||targets.length>500||targets.some(id=>!active.has(id)))throw Error('请选择有效目标账号');
  const id=crypto.randomUUID(),time=Date.now();
  const {costs,canHold}=require('./gameplay-inventory.cjs');
  const Item=costs(rows.map(r=>[r.itemID,r.quantity]));
  if(Object.entries(Item).some(([key,n])=>!canHold(key,n)))throw Error('邮件附件合计超过持有上限');
  const title=String(data.title||'飞鸽传书'),content=String(data.content||'服主发送的物品与资源');
  store.updateMany(targets,roles=>{
    for(const role of Object.values(roles)){
      if(!canDeliver(role,id))throw Error('邮箱记录异常，已保留原数据');
      role.adminMail??={};
      role.adminMail[id]={id,time,state:0,msg:'localAdminMailTitle',email:'localAdminMailBody',Item,rows,title,content};
    }
  },{mailOnly:true});
  return {ok:true,id,targets:targets.length};
}

function rpc(method,p){
  if(!['getGMGiveItemList','GetGMGiveItem','GetEmailState'].includes(method))return null;
  const {adminMail:inbox={}}=store.get();
  if(!validInbox(inbox))return {eRet:0,message:'邮箱记录异常，已保留原数据'};
  if(method==='getGMGiveItemList')return {eRet:1,AwardList:inbox};
  if(method==='GetEmailState')return {eRet:1,emailState:Number(Object.values(inbox).some(m=>m?.state===0))};
  const indexID=p.indexID,mail=Object.hasOwn(inbox,indexID)&&inbox[indexID];
  if(!mail)return {eRet:0,message:'邮件不存在'};
  const rewardArray={},equipObj={};
  if(mail.state===1)return {eRet:1,already:true,rewardArray,equipObj};
  if(mail.state!==0 || !Array.isArray(mail.rows) || !mail.rows.length)
    return {eRet:0,message:'邮件记录异常，已保留原数据'};
  try {
    store.update(role=>{
      const m=role.adminMail[indexID];
      for(const row of m.rows){
        inventory.grant(role,row);
        const {id,itemID,quantity}=row;
        if(row.kind==='item'&&item[id].EquipType>0)(equipObj[id]??=[1,0,0])[1]+=quantity;
        else rewardArray[itemID]=(rewardArray[itemID]||0)+quantity;
      }
      m.state=1;
      m.claimedAt=Date.now();
    });
  } catch (error) {
    if (error instanceof inventory.GrantError) return {eRet:0,message:error.message};
    throw error;
  }
  return {eRet:1,rewardArray,equipObj,psych:store.get().veinObj?.[0]||0,indexID};
}
module.exports={send,rpc,canDeliver};
