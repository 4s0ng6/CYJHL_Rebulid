const inventory=require('./gameplay-inventory.cjs');
const MAX_BATCH=999;
const {integer}=require('./consumable-quantity.cjs');
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const resources={4001:35,4002:18,4003:34};
// Missing values mean zero. Present invalid values must never be repaired by
// inventory.count's legacy ||0 defaults during a reward transaction.
function amount(role,id){
  let owner,key;
  if(id===1){owner=role;key='curGold';}
  else if(Object.hasOwn(resources,id)){owner=role.baseValueAy;key=resources[id];if(!Array.isArray(owner))return NaN;}
  else {owner=role.itemObj;key=id;if(!record(owner))return NaN;}
  return Object.hasOwn(owner,key)?owner[key]:0;
}
// These paths only issue stackable items, gold and base resources. Check
// every balance before writing, including when a batch repeats a reward.
function grant(role,rewards){
  const items=require('./config/tables.json').item,entries=Object.entries(rewards);
  if(!entries.length)throw Error('奖励为空');
  for(const [key,n] of entries){
    const id=Number(key),current=amount(role,id);
    if(!Number.isSafeInteger(id)||id<=0||String(id)!==key||id===8888||!items[id]||items[id].EquipType||
       !Number.isSafeInteger(n)||n<1||!Number.isSafeInteger(current)||current<0||!inventory.canHold(id,current+n))
      throw Error('奖励或库存异常，已保留道具');
  }
  for(const [key,n] of entries){
    const id=Number(key),index=resources[id];
    if(index!==undefined&&!Object.hasOwn(role.baseValueAy,index))role.baseValueAy[index]=0;
    inventory.change(role,id,n);
  }
}
function openBoxes(id,n,draw){
  const store=require('./store.cjs');
  if(!Number.isSafeInteger(n)||n<1||n>MAX_BATCH)return {eRet:2};
  const rewardArray={};
  try{store.update(role=>{
    const owned=amount(role,id);
    if(!Number.isSafeInteger(owned)||owned<n)throw Error('道具数量不足');
    for(let i=0;i<n;i++){
      const [key,increase]=draw(i);
      rewardArray[key]=(rewardArray[key]||0)+increase;
    }
    grant(role,rewardArray);
    inventory.change(role,id,-n);
  });}catch(error){return {eRet:0,message:error.message};}
  return {eRet:1,itemID:id,itemNum:n,rewardArray};
}
function rewardsFor(role,row,n,rewardsOf){
  if(!Number.isSafeInteger(n)||n<1||n>MAX_BATCH)return null;
  const owned=amount(role,row.id);
  if(!Number.isSafeInteger(owned)||owned<n)return null;
  const entries=rewardsOf(row,role);
  if(!Array.isArray(entries)||!entries.length)return null;
  const rewards={};
  for(const {id,quantity} of entries){
    const increase=quantity*n,total=(rewards[id]||0)+increase;
    if(!Number.isSafeInteger(increase)||increase<=0||!Number.isSafeInteger(total))return null;
    rewards[id]=total;
  }
  for(const [key,increase] of Object.entries(rewards)){
    const current=amount(role,Number(key));
    if(!Number.isSafeInteger(current)||current<0||!inventory.canHold(key,current+increase))return null;
  }
  return rewards;
}
function createService({contracts,contract,rewardsOf=row=>row.rewards}){
  const ids=new Set(contracts.map(row=>row.id));
  function rpc(method,p={}){
    if(method!=='useItem')return null;
    const id=integer(p.itemID);if(!ids.has(id))return null;
    let row;try{row=contract(id);}catch(error){return {eRet:0,localUnsupported:true,message:error.message};}
    const n=p.itemNum===undefined?1:integer(p.itemNum),store=require('./store.cjs');
    if(!rewardsFor(store.get(),row,n,rewardsOf))return {eRet:2,message:'道具数量、奖励库存或本次使用数量无效'};
    let rewardArray;
    try{store.update(role=>{
      row=contract(id);rewardArray=rewardsFor(role,row,n,rewardsOf);
      if(!rewardArray)throw Error('道具数量或奖励库存已改变');
      inventory.change(role,id,-n);
      for(const [key,quantity] of Object.entries(rewardArray)){
        const rewardID=Number(key),index=resources[rewardID];
        if(index!==undefined&&!Object.hasOwn(role.baseValueAy,index))role.baseValueAy[index]=0;
        inventory.change(role,rewardID,quantity);
      }
    });}catch(error){return {eRet:0,message:error.message};}
    // main sends committed absolute balances; this delta is presentation only.
    // Another funded request consumes another item; this is not a replay token.
    return {eRet:1,itemID:id,itemNum:n,rewardArray};
  }
  return {rpc,contract,contracts,MAX_BATCH};
}
module.exports={createService,MAX_BATCH,amount,grant,openBoxes};
