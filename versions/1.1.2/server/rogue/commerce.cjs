const R = require("./state.cjs"),
  { B } = R,
  upgrades = require("../config/systems.json").equip_up;
const names = new Set([
  "getRogueExchangeGoods",
  "rogueExchangeGoods",
  "rogueSellStore",
  "rogueTianjieshiSellStore",
  "rgEquipUpgrade",
]);
const {integer}=require('../consumable-quantity.cjs');
const natural=n=>Number.isSafeInteger(n)&&n>=0;
const record=x=>x!==null && typeof x==='object' && !Array.isArray(x);
const stoneMethods=new Set([...names].filter(name=>name!=='rogueSellStore'));
// HumanNpc types 116 and 123. Only the dragon crystal exists outside
// the final boss scene. The regular merchant uses its own shelf identity.
function stoneAvailable(run,method,p) {
  const m=run.mapData,td=m?.td,level=B.rogue_level[run.levelId];
  if (!level || run.initState!==3 || !run.placeId || !td || td.tj!==1 ||
      !Number.isSafeInteger(td.pId) || !td.pId || B.rogue_point[td.pId]?.floor!==m.f ||
      td.mId===level.prepare || !Array.isArray(m.md?.[m.f]) ||
      typeof td.itemKey!=='string' || !td.itemKey || td.itemKey!==p.localRogueItemKey) return false;
  const trunk=R.trunk(run);
  if (!trunk?.maps.includes(td.mId)) return false;
  return method==='rgEquipUpgrade' || (trunk.type===4001 && m.f===level.floor && !run.isHide);
}
function validCoins(run,delta) {
  const current=run.role.baseValueAy[35],spent=run.useCoins===undefined?0:run.useCoins;
  return natural(current)&&natural(spent)&&Number.isSafeInteger(delta)&&
    natural(current+delta)&&natural(spent+Math.max(0,-delta));
}
function validInventory(role,id,n) {
  if (!record(role.itemObj)) return false;
  const held=Object.hasOwn(role.itemObj,id)?role.itemObj[id]:0;
  return natural(held)&&natural(held+n);
}
function validTreasures(role) {
  return record(role.treasure) && Object.entries(role.treasure).every(([key,n])=>
    B.rogue_item[key]?.id===Number(key) && natural(n)) &&
    (role.acquiredTreasures===undefined || Array.isArray(role.acquiredTreasures));
}
const {gains} = require('../exploration/treasure-content.cjs');
const {adjustedSilver} = require('../../client/rules/rogue-silver.js');
function adjustedAmount(role, base, type) {
  return adjustedSilver(base, gains(role)[type]);
}
// Only actual expenditure counts towards the score. Opening thefts are
// credited separately at victory and cannot fund a skill in that battle.
function changeCoins(run, delta, spent = Math.max(0, -delta)) {
  const {useCoins = 0} = run;
  const balance = run.role.baseValueAy[35] + delta;
  if (!natural(run.role.baseValueAy[35]) || !Number.isSafeInteger(delta) || ![useCoins, spent, useCoins + spent, balance].every(n => Number.isSafeInteger(n) && n >= 0))
    throw Error('无量银两或消费记录无效');
  run.role.baseValueAy[35] = balance;
  run.useCoins = useCoins + spent;
}
// The native client adjusts both HP (including the injury cap) and MP as
// attributes change. Compute from trusted run state, not the client's cached
// panel. Apply once even when a new treasure also completes a suit.
function adjustVitals(before,role) {
  const changed=key=>Object.keys({...before[key],...role[key]}).some(
    id=>(before[key][id]||0)!==(role[key][id]||0));
  if (before.baseValueAy[20]===role.baseValueAy[20] &&
      !changed('equipments') && !changed('treasure')) return;
  const {player}=require('../battle-runtime.cjs');
  const prior=player(before), next=player(role), b=role.baseValueAy;
  for (const [field,index] of [['hp',27],['mp',29]]) {
    // Native getters cap values against the owning entity's final maximum.
    const attr=next[field], oldMax=prior[field].finalValue, newMax=attr.finalValue;
    if (oldMax===newMax || !(oldMax>0 && newMax>0)) continue;
    if (field==='hp') attr.setLimit(b[28]);
    attr.setRemaining(b[index]);
    attr.adjustCurVal(oldMax,newMax);
    if (field==='hp') b[28]=Math.min(newMax,Math.max(1,attr.limit));
    b[index]=Math.min(field==='hp'?b[28]:newMax,attr.remaining);
  }
}
// RogueSelectCastUI.loadItems consumes real store IDs. The item value
// contributes material points, while castData supplies the target price.
const castRows = Object.values(B.rogue_store).filter(row=>row.type===3);
function castOffer(run) {
  const {role,mapData,levelId}=run, exchangeData={};
  const suits=new Set(Object.keys(role.treasure)
    .filter(id=>role.treasure[id]>0).map(id=>B.rogue_item[id].suit));
  for (const row of castRows) {
    if (row.lvunlock>levelId || (row.stage.length && !row.stage.includes(mapData.f))) continue;
    const [kind,id]=row.item;
    if (kind===1) {
      if (!validEquipment(role,id) || Object.hasOwn(role.PlayerEquip,id) ||
          (role.itemObj?.[id]??0)!==0) continue;
    } else if (kind===2) {
      const t=B.rogue_item[id];
      if (!t || t.invisible!==0 || !(t.value>0) || role.treasure[id]>0 ||
          (t.suit && !suits.has(t.suit))) continue;
    } else continue;
    // The official server's price selection isn't in the table. Reuse
    // the stable floor quote used by the other non-merchant exchange.
    exchangeData[row.id]=require('./store.cjs').price(row,mapData.f);
  }
  return exchangeData;
}
function grant(run, type, item, n, response, battleDrop = false, gathering = false) {
  const r = run.role;
  if (type === 1 && item === 4001) {
    // Only direct victory drops receive gain 9,3. Auto-sales below use base prices.
    if (battleDrop) n = adjustedAmount(r, n, 3);
    changeCoins(run, n);
    response.rewardArray ||= {};
    response.rewardArray[4001] = (response.rewardArray[4001] || 0) + n;
    response.note.rogueCh.eco = {coins:r.baseValueAy[35]};
  } else if (type === 1 && B.item[item]?.EquipType > 0) {
    const cf=B.item[item],slot=cf.EquipType,eqch=response.note.rogueCh.eqch||={};
    if (!validEquipment(r,item)) throw Error('装备记录异常，已保留原数据');
    const comparable=Object.keys(r.PlayerEquip).map(Number).filter(id=>r.PlayerEquip[id]?.[1]>0&&B.item[id]?.EquipType===slot&&B.item[id]?.WeaponType===cf.WeaponType&&[1,21].includes(B.item[id]?.Type));
    const better=comparable.some(id=>B.item[id].equiplevel>cf.equiplevel);
    function salvage(id, count) {
      const coins = B.item[id].Price * count;
      // The pickup dialog names the rolled equipment even if it is immediately
      // recycled. eCoins drives the separate native sale notice (6001993).
      changeCoins(run, coins);
      const sold = response.eCoins ||= {};
      sold[id] = (sold[id] || 0) + coins;
      response.note.rogueCh.eco = {coins:r.baseValueAy[35]};
      if (gathering && id === item) {
        const rewards = response.rewardArray ||= {};
        rewards[id] = (rewards[id] || 0) + count;
      }
    }
    if(r.PlayerEquip[item]?.[1]>0||better){salvage(item,n);return;}
    const oldEquipped=r.equipments[slot];
    for(const id of comparable)if(B.item[id].equiplevel<cf.equiplevel){
      const count=r.PlayerEquip[id][1];
      delete r.PlayerEquip[id];eqch[id]=[0];
      if(response.equipObj)delete response.equipObj[id];
      salvage(id,count);
    }
    r.PlayerEquip[item]=[1,1,0];
    (response.equipObj||={})[item]=[1,1,0];eqch[item]=[1,r.PlayerEquip[item]];
    if(n>1)salvage(item,n-1);
    if(slot===2||oldEquipped&&!r.PlayerEquip[oldEquipped]){r.equipments[slot]=item;(response.equipments||={})[slot]=item;}
  } else if (type === 1) {
    if (!B.item[item] || !natural(n) || !validInventory(r,item,n)) throw Error('无量道具库存无效');
    r.itemObj[item] = (r.itemObj[item] || 0) + n;
    response.rewardArray ||= {};
    response.rewardArray[item] = (response.rewardArray[item] || 0) + n;
    (response.note.rogueCh.ivch ||= {})[item] = r.itemObj[item];
  } else if (type === 2) {
    if (!R.acquire(r, item)) return;
    (response.rewardTreasure ||= {})[item] = n;
    response.note.rogueCh.trch = {
      ...(response.note.rogueCh.trch || {}),
      [item]: r.treasure[item],
    };
  } else if(type===3){
    if(!require('./skills.cjs').canLearn(r,B.rogue_book[item]))return;
    const skch=R.learn(run,item);(response.booksObj||={})[item]=r.books[item];
    Object.assign(response.note.rogueCh.skch||={},skch);response.note.rogueCh.skrl=r.skillGrasp.skillGrasp;
  }
}
// Both the forge and 开业大酬宾 consume an owned item and follow equip_up.
// The event has its own fixed cost in the trigger program.
function validEquipment(role,item) {
  const target=B.item[item];
  if (!target || !record(role.PlayerEquip)) return false;
  for (const [key,row] of Object.entries(role.PlayerEquip)) {
    const cf=B.item[key];
    if (!cf || cf.EquipType!==target.EquipType || cf.WeaponType!==target.WeaponType) continue;
    if (!Array.isArray(row) || row[0]!==1 || !Number.isSafeInteger(row[1]) || row[1]<1 ||
        !(row.length===2 || row.length===3 && row[2]===0)) return false;
  }
  return true;
}
function upgradeOffer(role,id,gain=gains(role)) {
  if (!validEquipment(role,id)) return {error:'装备记录异常，已保留原数据'};
  const row=role.PlayerEquip[id],up=upgrades[id];
  if (!row || row[0]!==1 || !Number.isSafeInteger(row[1]) || row[1]<1 ||
      !up || up.type!==2 || up.material1!==4001) return {error:'该装备不能在天机中升级'};
  const next=gain[7]?.[up.item] || up.item, target=B.item[next];
  if (!target || target.EquipType!==B.item[id]?.EquipType ||
      target.WeaponType!==B.item[id]?.WeaponType || target.equiplevel<=B.item[id]?.equiplevel)
    return {error:'升级目标不匹配'};
  if (Object.keys(role.PlayerEquip).some(key=>{
    const held=B.item[key];
    return role.PlayerEquip[key]?.[1]>0 && held?.EquipType===target.EquipType &&
      held.WeaponType===target.WeaponType && held.equiplevel>=target.equiplevel;
  })) return {error:'已持有同级或更高等级的装备'};
  const discount=gain[8];
  let price=up.num1*(100+(gain[2]||0))/100;
  if (discount && Object.keys(role.PlayerEquip).some(
      k=>role.PlayerEquip[k]?.[1]>0 && discount[1].includes(Number(k))) &&
      discount[1].includes(up.item) && (upgrades[up.item] || discount[2]===1))
    price=price*discount[0]/100;
  return {id,next,price:Math.floor(price)};
}
function eventOffer(role) {
  const gain=gains(role), worn=new Set(Object.values(role.equipments).map(Number));
  const options=Object.keys(role.PlayerEquip).map(id=>upgradeOffer(role,Number(id),gain)).filter(x=>!x.error);
  const preferred=options.filter(x=>worn.has(x.id));
  return options.length ? R.pick(preferred.length?preferred:options) : null;
}
function upgrade(run,{id,next},response) {
  const role=run.role,row=role.PlayerEquip[id];
  row[1]--;
  if (!row[1]) delete role.PlayerEquip[id];
  response.note||={rogueCh:{}};
  grant(run,1,next,1,response);
  response.note.rogueCh.eqch[id]=role.PlayerEquip[id] ? [1,row] : [0];
  for (const slot in role.equipments) if (Number(role.equipments[slot])===id) {
    role.equipments[slot]=next;
    (response.equipments||={})[slot]=next;
  }
  return response;
}
function rpc(method, p, run) {
  if (!names.has(method)) return null;
  const role=run.role, fail=message=>({eRet:0,localUnsupported:true,message});
  if (stoneMethods.has(method) && !stoneAvailable(run,method,p))
    return fail('当前地点无法交易或行囊已更新，请重新查看');
  if (!validTreasures(role)) return fail('宝物记录异常，已保留原数据');
  const response={...R.current(run),note:{rogueCh:{}}};
  if (method === "getRogueExchangeGoods") {
    if (integer(p.type) === 1) {
      return {...response,exchangeData:castOffer(run)};
    }
    if (integer(p.type) === 2)
      return {
        ...response,
        exchangeData: Object.fromEntries(
          Object.values(B.rogue_store)
            .filter((r) => r.type === 4 && r.stage.includes(run.mapData.f))
            .map((r) => [
              r.id,
              [require("./store.cjs").price(r, run.mapData.f), 0],
            ]),
        ),
      };
    return fail("请选择熔炼或出售");
  }
  if (method === "rgEquipUpgrade") {
    const offer=upgradeOffer(role,integer(p.id));
    if (offer.error) return fail(offer.error);
    if (!natural(offer.price) || !validCoins(run,-offer.price)) return fail("银两不足或升级价格无效");
    changeCoins(run,-offer.price);
    return upgrade(run,offer,response);
  }
  if (method === "rogueExchangeGoods") {
    const shop=integer(p.shopId), price=castOffer(run)[shop], coins=integer(p.coins);
    if (!natural(price) || !price || !Array.isArray(p.books) || !natural(coins) || !validCoins(run,-coins))
      return fail("熔炼材料或银两不足");
    const books=p.books.map(integer);
    if (new Set(books).size!==books.length || books.some(id=>{
      const t=B.rogue_item[id];
      return !t || t.invisible!==0 || !(role.treasure[id]>0) || !natural(t.value) || !t.value;
    })) return fail("所选宝物不可投入");
    // The native panel auto-casts at the threshold. A single indivisible
    // treasure can go over it. Never charge excess silver or consume an
    // extra item if the remaining material already covers the full price.
    const value=books.reduce((total,id)=>total+B.rogue_item[id].value,0);
    if (coins!==Math.max(0,price-value) ||
        books.some(id=>value-B.rogue_item[id].value>=price))
      return fail("请重新核对投入的宝物和应补银两");
    changeCoins(run,-coins);
    response.note.rogueCh.trch = {};
    for (const id of books) {
      if (--role.treasure[id] <= 0) delete role.treasure[id];
      response.note.rogueCh.trch[id] = role.treasure[id] || 0;
    }
    const [kind,id]=B.rogue_store[shop].item;
    grant(run,kind,id,1,response);
    if ((kind===1 ? response.equipObj?.[id]?.[1] : response.rewardTreasure?.[id])!==1)
      return fail('当前无法获得此物品');
    return {...response,exchangeData:castOffer(run)};
  }
  const shop = integer(p.shopId),
    row = B.rogue_store[shop],
    n = integer(p.num);
  if (
    !row ||
    row.type !== 4 ||
    !row.stage.includes(run.mapData.f) ||
    !Number.isSafeInteger(n) ||
    n < 1
  )
    return fail("不可出售该物品");
  const market = require('./store.cjs');
  const unit = method === "rogueSellStore" ? market.entry(run,row)?.[0] : market.price(row,run.mapData.f);
  if (!natural(unit) || !unit || !validCoins(run,unit*n)) return fail('未找到出售报价');
  const [type, item] = row.item,
    bag = type === 1 ? role.itemObj : role.treasure;
  if (!record(bag) || !Number.isSafeInteger(bag[item]) || bag[item] < n ||
      (type===2 && B.rogue_item[item]?.invisible!==0)) return fail("物品数量不足或不可出售");
  bag[item] -= n;
  if (type === 2 && !bag[item]) delete bag[item];
  const price = unit * n;
  changeCoins(run,price);
  response.rewardArray = { 4001: price };
  response.note.rogueCh[type === 1 ? "ivch" : "trch"] = {
    [item]: bag[item] || 0,
  };
  return response;
}
module.exports = { rpc, names, stoneMethods, validCoins, validInventory, validEquipment, validTreasures, gains, adjustedAmount, castOffer, grant, changeCoins, adjustVitals, eventOffer, upgrade };
