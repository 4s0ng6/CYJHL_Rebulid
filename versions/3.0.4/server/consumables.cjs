const store=require('./store.cjs'),T=require('./config/tables.json'),B=require('./config/battle-config.json').tables,inventory=require('./gameplay-inventory.cjs');
const {integer,quantity}=require('./consumable-quantity.cjs');
const medicine=require('./medicine.cjs');
const effects=new Set([1,2,3,4,5,6,14,15,20,23,25,26,28,29,32,33,47,57,70,78,81]);
const failed=message=>({eRet:0,message,localUnsupported:true});
const vitals=({baseValueAy:b})=>({hp:b[27],hplimit:b[28],mp:b[29]});
// These three fishing drops are backed by explicit shell and pearl rows.
// Other Effect 8 items can have event or account requirements.
const shells={4059:3060,4063:3061,4064:3062};
// TW 20261223 names the possible outputs but gives no per-item weights.
// Follow the local compatibility rule: one independent uniform draw per box.
const festivalBoxes={
  10937:[[10938,1],[10939,1],[10940,1]],
  10941:[[10943,1],[10944,1],[10945,1],[10946,1],[10947,1]],
  10983:[[1,66],[4584,6],[6658,20],[4003,50000]]
};
function openShell(id,n){
  const item=T.item[id],drop=T.drop[shells[id]];
  if(item?.Type!==2||item.Effect!==8||item.Data1!==shells[id]||!drop||drop.Item1?.id!==4110||drop.probability1!==100)
    return failed('贝壳掉落配置无法核实，已保留物品');
  const role=store.get(),owned=role.itemObj[id];
  if(!Number.isSafeInteger(n)||!Number.isSafeInteger(owned)||owned<n)return {eRet:2};
  const maximum={};
  for(let slot=1;slot<=30;slot++){
    const entry=drop['Item'+slot];
    if(!entry)continue;
    const dest=entry.id,rate=drop['probability'+slot];
    if(!(dest===4110||dest>=4089&&dest<=4093)||T.item[dest]?.Type!==2||entry.quantity!==1||
        !Number.isInteger(rate)||rate<1||rate>100)return failed('贝壳掉落配置无法核实，已保留物品');
    maximum[dest]=(maximum[dest]||0)+n;
  }
  for(const [key,amount]of Object.entries(maximum)){
    const count=Object.hasOwn(role.itemObj,key)?role.itemObj[key]:0;
    if(!Number.isSafeInteger(count)||count<0||!Number.isSafeInteger(count+amount))return {eRet:2};
  }
  const {reward}=require('./game.cjs'),rewardArray={};
  store.update(next=>{
    inventory.change(next,id,-n);
    for(let i=0;i<n;i++){
      const gain=reward(next,item.Data1);
      for(const [key,amount]of Object.entries(gain.rewardArray))rewardArray[key]=(rewardArray[key]||0)+amount;
    }
  });
  return {eRet:1,itemID:id,itemNum:n,rewardArray};
}
function restoreAfterBattle(role, tower = false) {
  if (!(role.bloodEndTime > Date.now())) return false;
  // Rebuild the returning character's limits: a combatant may still have
  // a temporary stat loss or be in a different form when the fight ends.
  const extras = tower ? require('./tower/state.cjs').battleData(role) : {};
  const player = require('./battle-runtime.cjs').player(role, extras);
  role.baseValueAy[27] = role.baseValueAy[28] = player.hp.finalValue;
  role.baseValueAy[29] = player.mp.finalValue;
  return true;
}
function rpc(method,p){
  if(method!=='useItem')return null;
  const special=require('./training-consumables.cjs').rpc(method,p) ||
    require('./fixed-fashion-gifts.cjs').rpc(method,p) ||
    require('./fixed-potential-gifts.cjs').rpc(method,p) ||
    require('./fixed-resource-gifts.cjs').rpc(method,p) ||
    require('./verified-gifts.cjs').rpc(method,p);
  if(special)return special;
  const id=integer(p.itemID),item=T.item[id],n=quantity(p.itemNum,999);
  if(Object.hasOwn(shells,id))return openShell(id,n);
  if(!item||item.Type!==2||!Number.isSafeInteger(n))return {eRet:2};
  if(Object.hasOwn(festivalBoxes,id)){
    if(item.Effect!==13||item.Data1!==id)return failed('礼包配置已变更，已保留道具');
    const pool=festivalBoxes[id],crypto=require('node:crypto');
    return require('./fixed-gift-transaction.cjs').openBoxes(id,n,()=>pool[crypto.randomInt(pool.length)]);
  }
  const role=store.get();
  const effect=item.Effect;
  const tower=effect!==1&&p.tower&&role.towerRun;
  const temporary=tower&&B.lh_temporary[id]&&inventory.count(role,id)<n;
  const owned=temporary?role.towerRun.items[id]??0:inventory.count(role,id);
  if(!Number.isSafeInteger(owned)||owned<n)return {eRet:2};
  // Consultation books are reusable through upgradeSkill.
  if(!effects.has(effect))return failed('此道具的特殊效果尚未实现');
  let limits;
  if([1,2,3,4,6,23,25,33,47].includes(effect))
    limits=require('./battle-runtime.cjs').player(role,tower?require('./tower/state.cjs').battleData(role):{});
  const restorative=effect===23||effect===33;
  const heal=restorative&&medicine.plan(item,n,role.baseValueAy,limits);
  if(restorative&&!heal)return failed(n!==1&&medicine.mapEffect(item)===23
    ?'此药每次只能使用一颗，未消耗药品':'当前无法使用此药，已保留道具');
  if(heal&&!heal.values){
    // A full server-side role may still have a wounded actor on the map.
    // Send the saved values even though there is no attribute delta.
    return {...failed(heal.message),itemID:id,...vitals(role)};
  }
  if(effect===4&&limits.age.finalValue<16)return {eRet:2};
  if(effect===5){
    const book=B.master_book[id];
    if(!book||!T.skill[item.Data1]||role.skillMap[item.Data1])return {eRet:2};
    if(!require('./gameplay-conditions.cjs').book(role,book))return {eRet:2};
    if(n!==1)return {eRet:2};
  }
  if(effect===20&&(n!==1||!B.formula[item.Data1]||(role.formulaArr||[]).map(Number).includes(item.Data1)))return {eRet:5};
  if([26,28,70,78,81].includes(effect)&&n!==1)return {eRet:2};
  if(effect===70 && role.housekeeper!==undefined){
    const h=role.housekeeper;
    if(!h || typeof h!=='object' || Array.isArray(h) ||
        (h.helperIdArr!==undefined&&!Array.isArray(h.helperIdArr)))
      return failed('管家记录异常，已保留原存档');
  }
  if(effect===81 && role.weaponSkins!==undefined && !Array.isArray(role.weaponSkins))
    return failed('武器图纸记录异常，已保留原存档');
  if(effect===26&&(!B.mount[item.Data1]||Object.hasOwn(role.mountsObj||{},item.Data1))||effect===28&&(!B.player_title[item.Data1]||Object.hasOwn(role.titleObj||{},item.Data1))||effect===70&&(!B.helper[item.Data1]||role.housekeeper?.helperIdArr?.includes(item.Data1))||effect===78&&(!B.Cosmetic[item.Data1]||role.wArr?.includes(item.Data1))||effect===81&&(!B.weaponskin[item.Data1]||role.weaponSkins?.includes(item.Data1)))return {eRet:2};
  if(effect===57&&(!item.SpecialData.length||!item.SpecialData.every(k=>B.skill_Trick[k])))return failed('该口诀包裹缺少原版内容配置');
  if(effect===47){const max=Math.max(0,...Object.entries(role.skillMap).filter(([k])=>T.skill[k]?.Type===3).map(([,v])=>v[0]))*Number(require('./config/constants.json')[33]);if(role.baseValueAy[32]+item.Data1*n>max)return {eRet:2};}
  const result={eRet:1,itemID:id,itemNum:n};
  store.update(r=>{
    if(temporary)r.towerRun.items[id]-=n;
    else inventory.change(r,id,-n);
    const b=r.baseValueAy;
    switch(effect){
      case 1:b[31]=Math.min(limits.hunger.finalValue,b[31]+item.Data1*n);break;
      case 2:b[27]=Math.min(limits.hp.limit,b[27]+item.Data1*n);break;
      case 3:b[29]=Math.min(limits.mp.finalValue,b[29]+item.Data1*n);break;
      case 4:b[21]+=item.Data1*n;break;
      case 5:r.skillMap[item.Data1]=[1,0,0];require('./skill-catalog.cjs').unlock(r);break;
      case 6:b[28]=Math.min(limits.hp.finalValue,b[28]+item.Data1*n);break;
      case 14:b[42]=0;break;
      case 15:b[41]=item.Data1===0?0:Math.max(0,b[41]+item.Data1*n);break;
      case 20:(r.formulaArr||=[]).push(item.Data1);result.formulaID=item.Data1;break;
      case 23:case 33:Object.assign(b,heal.values);break;
      case 25:b[27]=Math.min(limits.hp.limit,b[27]+item.Data1*n);b[29]=Math.min(limits.mp.finalValue,b[29]+item.Data2*n);break;
      case 26:r.mountsObj||={e:0};r.mountsObj[item.Data1]=1;r.mountsObj.e=item.Data1;result.mountID=item.Data1;break;
      case 28:r.titleObj||={};r.titleObj[item.Data1]=1;result.titleID=item.Data1;break;
      case 29:r.bloodEndTime=Math.max(Date.now(),r.bloodEndTime||0)+item.Data1*n*1000;result.bloodEndTime=r.bloodEndTime;break;
      case 32:result.hanyusuiTime=require('./training-rules.cjs').addHanyusui(r,item.Data1*n);break;
      case 47:b[32]+=item.Data1*n;result.mpnum=item.Data1*n;break;
      case 57:r.skillGrasp||={skillGrasp:{},knackBag:[]};result.getKnackIds=Array.from({length:n},()=>item.SpecialData).flat();r.skillGrasp.knackBag.push(...result.getKnackIds);result.knackBag=require('./grasp-policy.cjs').publicGrasp(r.skillGrasp).knackBag;break;
      case 70:r.housekeeper||={};r.housekeeper.helperIdArr||=[];r.housekeeper.helperIdArr.push(item.Data1);result.housekeeper={helperId:item.Data1};break;
      case 78:r.wArr||=[];if(!r.wArr.includes(item.Data1))r.wArr.push(item.Data1);r.wId=item.Data1;result.wId=r.wId;result.wArr=r.wArr;break;
      case 81:r.weaponSkins||=[];r.weaponSkins.push(item.Data1);result.weaponSkinId=item.Data1;break;
    }
  });
  if(restorative||[2,3,6,25].includes(effect))Object.assign(result,vitals(store.get()));
  if(effect===32)result.localTrainingState=require('./training-rules.cjs').clientState(store.get());
  if(temporary)result.towerItemNum=store.get().towerRun.items[id];
  return result;
}
module.exports={rpc,restoreAfterBattle};
