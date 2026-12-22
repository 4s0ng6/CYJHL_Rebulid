const store=require('./store.cjs'),B=require('./config/battle-config.json').tables;
const inventory=require('./gameplay-inventory.cjs');
function rpc(method,p) {
  if(method==='setPlayerCardWingId') {
    const id=Number(p.wId),role=store.get();
    if(!Number.isInteger(id)||id!==0&&(!B.Cosmetic[id]||!role.wArr?.includes(id)))return {eRet:2};
    store.update(r=>{r.wId=id;});
    return {eRet:1,wId:id};
  }
  if(method!=='BeginTitivate')return null;
  const choices=p.itemObj,role=store.get(),costs=[];
  if(!choices||Array.isArray(choices)||!Object.keys(choices).length)return {eRet:2};
  for(const [slot,value]of Object.entries(choices)) {
    const id=Number(value),cfg=B.titivate[id];
    if(![1,2,3,4].includes(Number(slot))||!Number.isInteger(id)||id!==0&&cfg?.class!==Number(slot))return {eRet:2};
    if(id>0&&role.titivateObj[slot]!==id)costs.push(cfg.deduction);
  }
  const totals=inventory.costs(costs);
  if(!inventory.canPay(role,totals))return {eRet:2};
  store.update(r=>{
    if(!inventory.pay(r,costs))throw Error('装扮材料不足');
    Object.assign(r.titivateObj,choices);
    r.titivateExpiresAt=(Math.floor((Date.now()+8*3600000)/86400000)+1)*86400000-8*3600000;
  });
  return {eRet:1,titivateObj:store.get().titivateObj};
}
module.exports={rpc};
