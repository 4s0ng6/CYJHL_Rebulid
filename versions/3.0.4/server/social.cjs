const store = require("./store.cjs"),
  T = require("./config/tables.json"),
  S = require("./config/social.json").tables;
const fail = (message) => ({ eRet: 0, localUnsupported: true, message });
const inventory=require('./gameplay-inventory.cjs');
const {integer}=require('./consumable-quantity.cjs');
const {amount}=require('./fixed-gift-transaction.cjs');
const available=(row,now)=>row?.ontime>0&&row.ontime<=now&&now<=row.offtime;
// These are the timed mount listings that received real shop dates in TW
// 20261223. Never sell a placeholder, promotional or permanent mount by ID.
const timedMounts=[1003,1004,1007,1013,1014,1015,1031,1032,1042,1045,1046,1058,1060,1074,1075];
function fashionList(type){
  const FashionArr=[],FashionTimeMap={};
  for(const row of Object.values(S.fashionall)){
    const item=T.item[row.id];
    if(!item||require('./collections.cjs').excluded(item))continue;
    if(type===1){
      if(!row.type.includes(1)||!row.ontime||!row.offtime)continue;
      (FashionTimeMap[row.ontime+'_'+row.offtime]||=[]).push(row.id);
    }
    FashionArr.push([row.id,0]);
  }
  return {eRet:1,type,FashionArr,FashionTimeMap};
}
function wearFashion(role,p,now){
  const obj=p.itemObj;
  if(!obj||typeof obj!=='object'||Array.isArray(obj)||!Object.keys(obj).length)return fail('时装参数无效');
  const purchases=[],costs=[],slots={};
  for(const [slot,data] of Object.entries(obj)){
    if(!['8','9'].includes(slot)||!Array.isArray(data)||data.length<1||data.length>3)return fail('时装部位无效');
    const id=integer(data[0]);
    if(!Number.isSafeInteger(id)||id<0||id&&T.item[id]?.EquipType!==Number(slot))return fail('时装部位不符');
    slots[slot]=id||null;
    if(!id)continue;
    if(Object.hasOwn(role.PlayerEquip,id)){
      const item=role.PlayerEquip[id];
      if(!Array.isArray(item)||item[0]!==1||!Number.isSafeInteger(item[1])||item[1]<=0)return fail('时装记录异常');
      continue;
    }
    const row=S.fashionall[id];
    if(data[1]!==1||![1,2].includes(data[2])||!available(row,now)||!row.type.includes(1)||
       require('./collections.cjs').excluded(T.item[id]))return fail('时装未解锁或已下架');
    // FashionShopAlertUI sends 1 (gold) or 2 (rare clothing voucher).
    // The limited listing uses limit, not the normal shop's price.
    const price=inventory.parse(row.limit)[data[2]-1];
    if(!price||price[0]!==[1,7298][data[2]-1]||!Number.isSafeInteger(price[1])||price[1]<=0)
      return fail('时装兑换配置无效');
    purchases.push(id);costs.push(price);
  }
  try{store.update(r=>{
    if(!inventory.pay(r,costs))throw Error('金条或稀有服装券不足');
    for(const id of purchases)inventory.change(r,id,1);
    Object.assign(r.equipments,slots);
  });}catch(error){return fail(error.message);}
  return {eRet:1,titivateObj:role.titivateObj,localWardrobe:{roleID:role.roleID,slots}};
}
function ride(role,p,now){
  const id=integer(p.moutsID),row=S.mount[id],bag=role.mountsObj===undefined?{}:role.mountsObj;
  if(!bag||typeof bag!=='object'||Array.isArray(bag)||!Number.isSafeInteger(id)||id!==0&&!row||
     ![0,1].includes(p.type??0))return fail('坐骑或记录无效');
  const owned=Object.hasOwn(bag,id);
  let cost=0,replace=0;
  if(id&&!owned){
    if(p.type!==0||!timedMounts.includes(id)||!available(row,now))return fail('坐骑未解锁或已下架');
    if(row.replace){
      if(Object.hasOwn(bag,row.replace))replace=row.replace;
      else if(amount(role,row.bag)||role.storageObj?.item?.[row.bag]||role.storageObj?.equip?.[row.bag])
        return fail('请先使用坐骑包裹');
      if(p.upgradeFrom!==replace||replace&&![0,1].includes(bag[replace]))return fail('坐骑升级状态变化，请重新确认');
    }
    cost=replace?row.upgrade:row.price;
    if(!Number.isSafeInteger(cost)||cost<=0)return fail('坐骑价格配置无效');
  }
  try{store.update(r=>{
    if(cost&&!inventory.pay(r,[[1,cost]]))throw Error('金条不足');
    r.mountsObj||={e:0};
    if(replace)delete r.mountsObj[replace];
    if(cost)r.mountsObj[id]=0;
    r.mountsObj.e=id;
    if(p.type===1)r.sycnType=Number(p.sync)||0;
  });}catch(error){return fail(error.message);}
  return {eRet:1,type:p.type||0,sync:store.get().sycnType||0,localWardrobe:{roleID:role.roleID,mount:id,replace}};
}
function rpc(method, p) {
  const r = store.get();
  if((method==='BuyMount'||method==='BuyFashion')&&p.roleID!==undefined&&integer(p.roleID)!==r.roleID)
    return fail('角色不匹配');
  switch (method) {
    case "getPlayerEmojis":
      return { eRet: 1, emojis: [1] };
    case "setPlayerCardType":
    case "setPlayerCardMoutsSycn": {
      store.update((role) => {
        if (method === "setPlayerCardType") role.bodyType = Number(p.type) || 0;
        else role.sycnType = Number(p.sycn) || 0;
      });
      return {
        eRet: 1,
        type: Number(p.type) || 0,
        sycn: store.get().sycnType || 0,
        e: r.mountsObj?.e || 0,
      };
    }
    case "equipTitle": {
      const id = Number(p.id),
        flag = Number(p.flag);
      if (
        ![0, 1].includes(flag) ||
        (flag &&
          (!require("./collections.cjs").titleIDs.has(id) ||
            !Object.hasOwn(r.titleObj || {}, id)))
      )
        return { eRet: 2 };
      store.update((role) => {
        (role.titleObj ||= {}).e = flag ? id : 0;
        role.equipTitle = role.titleObj.e;
      });
      return { eRet: 1, id, flag };
    }
    case "GetFashionList":
      return fashionList(Number(p.type)||0);
    case "BuyFashion":
      return wearFashion(r,p,Date.now());
    case "GetMountsList": {
      const now=Date.now(),owned=Object.keys(r.mountsObj||{}).map(Number).filter(id=>S.mount[id]);
      return {eRet:1,MountsArr:[...new Set([...owned,...timedMounts.filter(id=>available(S.mount[id],now))])]};
    }
    case "BuyMount":
      return ride(r,p,Date.now());
    case "getFriendPartner":
      return {
        eRet: 1,
        isUnlock: 1,
        friendPartnerDatas: r.friendPartners || {},
        notFriendPartnerData: {},
        happinessNum: r.marryObj?.happinessNum || 0,
      };
    case "getMarryHappinessNum":
      return { eRet: 1, happinessNum: r.marryObj?.happinessNum || 0 };
    case "setFriendPartnerShow": {
      if (
        ![1, 2, 3].includes(Number(p.type)) ||
        ![0, 1].includes(Number(p.state))
      )
        return fail("伙伴显示参数无效");
      store.update((role) => {
        role.setting ||= [0, 0, 0];
        role.setting[p.type - 1] = p.state;
      });
      return { eRet: 1 };
    }
    case "upFriendPartnerFollow":
    case "upFriendPartnerGoFight": {
      const id = Number(p.fpId),
        key = method === "upFriendPartnerFollow" ? "s" : "fs";
      if (!r.friendPartners?.[id]) return fail("伙伴未解锁");
      const fps = r.friendPartners[id][key] ? 0 : 1;
      store.update((role) => {
        for (const [k, f] of Object.entries(role.friendPartners))
          if (S.Friend[k]?.type === S.Friend[id]?.type)
            f[key] = Number(k) === id ? fps : 0;
      });
      return { eRet: 1, fpId: id, fps };
    }
    case "upFriendPartnerSkill": {
      const id = Number(p.fpId),
        f = r.friendPartners?.[id], cf = S.Friend[id], slot = Number(p.type)-1;
      if (!f || !cf || ![0,1].includes(slot) || !Array.isArray(p.skillIds) || p.skillIds.length!==1)
        return fail("伙伴技能不匹配");
      const skillID=Number(p.skillIds[0]), skill=S.Friend_skill[skillID];
      // Spouses choose from Friend_skill, filtered by the original menu rules.
      // skill_single only defines their initial skill, not all available skills.
      const kind=cf.type===1?cf.type1:0;
      const unlocked=!skill?.unlock||skill.unlock==='0'||Number(r.marryObj?.wifeobj?.lv||0)>=Number(skill.unlock.split(',')[1]);
      const allowed=cf.type===1 && slot===0 && skill && cf.skill_type.includes(skill.type) &&
        (!skill.friendtype1.length||skill.friendtype1.includes(kind)) && skill.scene?.some(n=>[1,2,3].includes(n)) && unlocked;
      if(!allowed && !(cf.specialskill||[]).includes(skillID) && !(slot===0?cf.skill_single:cf.skill_multiple).includes(skillID))return fail('该伙伴尚未解锁此技能');
      store.update((role) => {
        role.friendPartners[id].ws ||= {};
        role.friendPartners[id].ws[slot] = [skillID];
      });
      return {
        eRet: 1,
        friendPartnerData: { [id]: store.get().friendPartners[id] },
      };
    }
    case "unlockFriendPartner": {
      const id = Number(p.fpId);
      return r.friendPartners?.[id]
        ? { eRet: 1, pId: id, friendPartnerData: r.friendPartners[id] }
        : fail("原版配置中没有该伙伴");
    }
    default:
      return null;
  }
}
module.exports = { rpc };
