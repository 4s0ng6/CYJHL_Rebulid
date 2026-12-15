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
function adjustedAmount(role, base, type) {
  return Math.max(
    0,
    Math.floor((base * (100 + (gains(role)[type] || 0))) / 100),
  );
}
// A duel can earn silver from 探云手 and spend it on 乾坤一掷 in separate turns.
// Only the actual expense counts towards the score.
function changeCoins(run, delta, spent = Math.max(0, -delta)) {
  const {useCoins = 0} = run;
  const balance = run.role.baseValueAy[35] + delta;
  if (![useCoins, spent, useCoins + spent, balance].every(n => Number.isSafeInteger(n) && n >= 0))
    throw Error('无量银两或消费记录无效');
  run.role.baseValueAy[35] = balance;
  run.useCoins = useCoins + spent;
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
      // Map pickups use the two equipment tiers of rogue_gather. Keep normal
      // shop, event and combat resale prices outside this transaction.
      if (gathering) {
        const large = B.item[id].equiplevel >= B.item[9569].equiplevel;
        grant(run, 1, large ? 9608 : 9607, count, response);
      } else grant(run, 1, 4001, (B.item[id].Price || 0) * count, response);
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
    const id = Number(p.id),
      row = role.PlayerEquip[id],
      up = upgrades[id];
    if (!row || row[0] !== 1 || row[1] < 1 || !up || up.type !== 2)
      return fail("该装备不能在天机中升级");
    const gain = gains(role);
    let price = adjustedAmount(role, up.num1, 2),
      next = up.item;
    const discount = gain[8];
    if (
      discount &&
      Object.keys(role.PlayerEquip).some(
        (k) => role.PlayerEquip[k][1] > 0 && discount[1].includes(Number(k)),
      ) &&
      discount[1].includes(up.item)
    )
      price = Math.floor((price * discount[0]) / 100);
    next = gain[7]?.[next] || next;
    if (!B.item[next] || b[35] < price) return fail("银两不足或升级目标不存在");
    changeCoins(run, -price);
    row[1]--;
    if (!row[1]) delete role.PlayerEquip[id];
    grant(run, 1, next, 1, response);
    response.note.rogueCh.eqch[id] = row[1] > 0 ? [1, row] : [0];
    for (const slot in role.equipments)
      if (Number(role.equipments[slot]) === id) {
        role.equipments[slot] = next;
        (response.equipments ||= {})[slot] = next;
      }
    return response;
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
  const shop = Number(p.shopId),
    row = B.rogue_store[shop],
    n = Number(p.num);
  if (
    !row ||
    row.type !== 4 ||
    !row.stage.includes(run.mapData.f) ||
    !Number.isSafeInteger(n) ||
    n < 1
  )
    return fail("不可出售该物品");
  if (method === "rogueSellStore" && R.trunk(run)?.type !== 5001)
    return fail("请在商人处出售");
  const [type, item] = row.item,
    bag = type === 1 ? role.itemObj : role.treasure;
  if ((bag[item] || 0) < n) return fail("物品数量不足");
  bag[item] -= n;
  if (type === 2 && !bag[item]) delete bag[item];
  const price = require("./store.cjs").price(row, run.mapData.f) * n;
  b[35] += price;
  response.rewardArray = { 4001: price };
  response.note.rogueCh[type === 1 ? "ivch" : "trch"] = {
    [item]: bag[item] || 0,
  };
  return response;
}
module.exports = { rpc, names, gains, adjustedAmount, recipes, grant, changeCoins };
