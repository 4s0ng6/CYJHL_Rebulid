const {trans_gift:catalog}=require('./config/battle-config.json').tables;
const inventory=require('./gameplay-inventory.cjs'),schedule=require('./activity-schedule.cjs');
const natural=n=>Number.isSafeInteger(n)&&n>=0;
function ledger(role,w) {
  const saved=role.spreadFirePack;
  if(saved!==undefined){
    if(saved?.version!==1 || !natural(saved.start) || !natural(saved.end) || saved.start>saved.end ||
      !Array.isArray(saved.gs) || new Set(saved.gs).size!==saved.gs.length ||
      !saved.gs.every((id,index)=>Number.isSafeInteger(id)&&Object.hasOwn(catalog,id)&&
        catalog[id].unlock.every(pre=>saved.gs.indexOf(pre)>=0&&saved.gs.indexOf(pre)<index)))
      throw Error('传火礼包领取记录无效');
    if(saved.start<=w.end&&w.start<=saved.end)return {...saved,end:Math.max(w.end,saved.end)};
  }
  return {version:1,start:w.start,end:w.end,gs:[]};
}
function canClaimFree(gs){
  return Object.values(catalog).some(row=>!row.cost.length&&!gs.includes(row.id)&&row.unlock.every(id=>gs.includes(id)));
}
function red(role,now) {
  const w=schedule.windowFor(80,now);
  if(!w.open)return false;
  try{return canClaimFree(ledger(role,w).gs);}catch{return false;}
}
function rpc(method,p={}){
  if(method!=='getTransGift'&&method!=='buyTransGift')return null;
  try{
    const w=schedule.windowFor(80),store=require('./store.cjs'),role=store.get();
    if(!w.open)throw Error('传火礼包未开放');
    if(p.roleID!==undefined&&Number(p.roleID)!==role.roleID)throw Error('角色不匹配');
    const view=s=>({eRet:1,transGiftDatas:{gs:s.gs},endTime:w.end,transGiftShow:canClaimFree(s.gs),
      localGiftPeriod:role.roleID+'-'+s.start});
    if(method==='getTransGift')return view(ledger(role,w));
    const row=Number.isSafeInteger(p.giftId)&&catalog[p.giftId];
    if(!row)throw Error('礼包编号无效');
    let result;
    store.update(r=>{
      const s=ledger(r,w);
      if(view(s).localGiftPeriod!==p.localGiftPeriod)throw Error('传火礼包场次已更新，请重新打开活动');
      if(s.gs.includes(row.id))throw Error('此礼包已领取');
      if(!row.unlock.every(id=>s.gs.includes(id)))throw Error('请先领取前置礼包');
      if(row.cost.length){
        const [type,price]=row.cost,currency=type===1?1:8888;
        if(![1,2].includes(type)||!natural(price)||!natural(inventory.count(r,currency)))throw Error('礼包价格或余额无效');
        if(!inventory.pay(r,[[currency,price]]))throw Error(type===1?'黄金不足':'元宝不足');
      }
      const rewardArray={};
      for(const [id,n] of inventory.parse(row.item)){
        const before=inventory.count(r,id);
        if(!natural(before)||!natural(before+n))throw Error('礼包奖励数量无效');
        inventory.change(r,id,n); rewardArray[id]=(rewardArray[id]||0)+n;
      }
      s.gs.push(row.id);r.spreadFirePack=s;
      result={...view(s),rewardArray};
    });
    return result;
  }catch(error){return {eRet:0,localUnsupported:true,message:error.message};}
}
module.exports={rpc,red};
