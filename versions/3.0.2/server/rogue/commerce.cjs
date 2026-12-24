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
  if (![useCoins, spent, useCoins + spent, balance].every(n => Number.isSafeInteger(n) && n >= 0))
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
function recipes(run) {
  const out = {};
  for (const t of Object.values(B.rogue_item)) {
    if (!require('./eligibility.cjs').trialTreasure(run,t) || !t.value || run.role.treasure[t.id] > 0) continue;
    if (
      !t.suit ||
      !Object.keys(run.role.treasure).some(
        (id) => run.role.treasure[id] > 0 && B.rogue_item[id].suit === t.suit,
      )
    )
      continue;
    // Recipe IDs are local catalogue keys; item values remain original data.
    const id = 700000 + t.id;
    out[id] = {
      id,
      type: 2,
      item: [2, t.id],
      price: t.value,
      num: 1,
    };
  }
  return out;
}
function grant(run, type, item, n, response, wonBattle = false, gathering = false) {
  const r = run.role;
  if (type === 1 && item === 4001) {
    // Only direct victory drops receive gain 9,3. Auto-sales below use base prices.
    if (wonBattle) n = adjustedAmount(r, n, 3);
    changeCoins(run, n);
    response.rewardArray ||= {};
    response.rewardArray[4001] = (response.rewardArray[4001] || 0) + n;
    response.note.rogueCh.eco = {coins:r.baseValueAy[35]};
  } else if (type === 1 && B.item[item]?.EquipType > 0) {
    const cf=B.item[item],slot=cf.EquipType,eqch=response.note.rogueCh.eqch||={};
    const comparable=Object.keys(r.PlayerEquip).map(Number).filter(id=>r.PlayerEquip[id][1]>0&&B.item[id]?.EquipType===slot&&B.item[id]?.WeaponType===cf.WeaponType&&[1,21].includes(B.item[id]?.Type));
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
function upgradeOffer(role,id,gain=gains(role)) {
  const row=role.PlayerEquip[id],up=upgrades[id];
  if (!row || row[0]!==1 || !Number.isSafeInteger(row[1]) || row[1]<1 ||
      !up || up.type!==2 || up.material1!==4001) return {error:'该装备不能在天机中升级'};
  const next=gain[7]?.[up.item] || up.item, target=B.item[next];
  if (!target || target.EquipType!==B.item[id]?.EquipType ||
      target.WeaponType!==B.item[id]?.WeaponType || target.equiplevel<=B.item[id]?.equiplevel)
    return {error:'升级目标不匹配'};
  if (Object.keys(role.PlayerEquip).some(key=>{
    const held=B.item[key];
    return role.PlayerEquip[key][1]>0 && held?.EquipType===target.EquipType &&
      held.WeaponType===target.WeaponType && held.equiplevel>=target.equiplevel;
  })) return {error:'已持有同级或更高等级的装备'};
  const discount=gain[8];
  let price=up.num1*(100+(gain[2]||0))/100;
  if (discount && Object.keys(role.PlayerEquip).some(
      k=>role.PlayerEquip[k][1]>0 && discount[1].includes(Number(k))) &&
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
  const role = run.role,
    b = role.baseValueAy,
    fail = (message) => ({ eRet: 0, message }),
    response = { ...R.current(run), note: { rogueCh: {} } };
  if (method === "getRogueExchangeGoods") {
    if (Number(p.type) === 1) {
      const rows = recipes(run);
      return {
        ...response,
        recipeRows: rows,
        exchangeData: Object.fromEntries(
          Object.entries(rows).map(([id, row]) => [id, row.price]),
        ),
      };
    }
    if (Number(p.type) === 2)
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
    const offer=upgradeOffer(role,require('../consumable-quantity.cjs').integer(p.id));
    if (offer.error) return fail(offer.error);
    if (!Number.isSafeInteger(offer.price) || offer.price<0 || b[35]<offer.price) return fail("银两不足或升级价格无效");
    changeCoins(run,-offer.price);
    return upgrade(run,offer,response);
  }
  if (method === "rogueExchangeGoods") {
    const recipe = recipes(run)[Number(p.shopId)],
      books = p.books,
      coins = Number(p.coins);
    if (
      !recipe ||
      !Array.isArray(books) ||
      new Set(books.map(Number)).size !== books.length ||
      !Number.isSafeInteger(coins) ||
      coins < 0 ||
      coins > b[35]
    )
      return fail("熔炼材料或银两不足");
    if (
      books.some((id) => !(role.treasure[id] > 0) || !B.rogue_item[id]?.value)
    )
      return fail("所选宝物不可投入");
    const value = books.reduce(
      (sum, id) => sum + B.rogue_item[id].value,
      coins,
    );
    if (value < recipe.price) return fail("投入不足");
    changeCoins(run, -coins);
    response.note.rogueCh.trch = {};
    for (const id of books) {
      if (--role.treasure[id] <= 0) delete role.treasure[id];
      response.note.rogueCh.trch[id] = role.treasure[id] || 0;
    }
    grant(run, ...recipe.item, 1, response);
    return response;
  }
  const {integer}=require('../consumable-quantity.cjs');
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
  if (!Number.isSafeInteger(unit) || !Number.isSafeInteger(unit*n)) return fail('未找到出售报价');
  const [type, item] = row.item,
    bag = type === 1 ? role.itemObj : role.treasure;
  if (!Number.isSafeInteger(bag[item]) || bag[item] < n ||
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
module.exports = { rpc, names, gains, adjustedAmount, recipes, grant, changeCoins, adjustVitals, eventOffer, upgrade };
