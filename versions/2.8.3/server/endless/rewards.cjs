const { randomInt } = require('node:crypto');
const { tables: B } = require('../config/battle-config.json');
const { skillsExtra: { text } } = require('../effective-config.cjs');
const { integer } = require('../consumable-quantity.cjs');
const arts = require('./skills.cjs');
const { bookPrices, silverPerYuanbao, applyTreasures, applyEquipment, growthCaps, fullForgeCount } = require('../../client/rules/endless-cycle.js');
const equipment = require('./equipment.cjs');
const { equip_up: equipmentUpgrades } = require('../config/systems.json');
const suits = require('./treasure-suits.cjs');
const paths = require('./paths.cjs');
const forgeID = 9600001;
const forge = {
  kind: 'treasure', id: forgeID, star: 3, name: suits.treasureName('分解的玄铁刀'),
  description: '前'+fullForgeCount+'件每件最终伤害+4%，生命+500，内力+200，四维各+5。之后每件分别+1%、+125、+50、+1。',
};
const randomUnit = () => randomInt(1e9) / 1e9;
const success = (message, data) => ({ eRet: 1, message, ...data });
const failure = message => ({ eRet: 0, message });
const countOK = n => Number.isSafeInteger(n) && n >= 0;

function firstFloor(field) {
  return Number(field.split('|').find(line => line.startsWith('1,'))?.split(',')[1] || 0);
}

const originalBooks = Object.values(B.rogue_book);
const originalTierWeights = [1, 2, 3].map(tier => originalBooks
  .filter(row => row.rare === tier)
  .reduce((sum, row) => sum + firstFloor(row.weight), 0));
const totalBookWeight = originalTierWeights.reduce((sum, weight) => sum + weight, 0);
const fourStarWeight = originalTierWeights[1] * 0.8;
const fiveStarWeight = originalTierWeights[2] * 0.6;
// Preserve the original denominator while reducing the middle and high
// tiers' actual draw rates. Split the remaining probability evenly.
const lowerStarWeight = (totalBookWeight - fourStarWeight - fiveStarWeight) / 3;
const bookWeights = [0, lowerStarWeight, lowerStarWeight, lowerStarWeight, fourStarWeight, fiveStarWeight];
const nativeBookTiers = [0, 1, 1, 1, 2, 3];
const bookSources = new Map(originalBooks.map(row => [row.skill[0], firstFloor(row.weight)]));
const bookPools = bookWeights.map((weight, star) => {
  const entries = Object.values(arts.catalogue).filter(row => row.star === star);
  const evidenced = entries.map(row => bookSources.get(row.id)).filter(n => n > 0);
  const fallback = evidenced.length ? evidenced.reduce((sum, n) => sum + n, 0) / evidenced.length : 1;
  return entries.map(row => ({ reward: arts.book(row.id), weight: bookSources.get(row.id) || fallback }));
});

function completeTreasure(row, visiting = new Set()) {
  if (!row || visiting.has(row.id) || !text[row.name] || !text[row.description] ||
      typeof row.buff !== 'string' || !row.buff) return false;
  // A depleted item may have a configured inert successor. It can result
  // from using a treasure, but is never offered as a new prize.
  if (row.buff === '0') return visiting.size > 0;
  const chain = new Set([...visiting, row.id]);
  return row.buff.split('|').every(line => {
    const cells = line.split(',');
    if (!cells.every(cell => /^-?\d+$/.test(cell))) return false;
    const [op, target, value, next] = cells.map(Number);
    switch (op) {
      case 1: return cells.length === 2 && Boolean(B.skill[target]);
      case 2:
      case 20: return cells.length === 3 && Number.isSafeInteger(value) && target > 0 &&
        (Boolean(B.setattributes[target]) || target === 51 || target === 55);
      case 3:
      case 6: return cells.length === 2 && Boolean(B.buff[target]);
      case 11:
      case 14: return cells.length === 4 && Boolean(B.buff[target]) && Number.isSafeInteger(value) &&
        value > 0 && completeTreasure(B.rogue_item[next], chain);
      case 12: return cells.length === 1;
      case 16: return cells.length === 3 && Boolean(B.buff[target]) && Number.isSafeInteger(value) && value > 0;
      default: return false;
    }
  });
}

function growthDescription(id,role) {
  if (id===60 || id===62 || id===63) {
    const extra=role?.endlessGrowth?.[63] || 0;
    const bonus=id===60 ? 15 : id===62 ? 30 : 45+15*Math.floor(extra/10);
    const wins=id===63 ? extra%10 : role?.treasureGrowthWins?.[id] || 0;
    const target=id===60 ? 2 : id===62 ? 5 : 10;
    return '普攻伤害提高'+bonus+'%。'+(extra>=growthCaps[63] ? '已达上限。' :
      '再胜'+(target-wins)+'场提高至'+(bonus+15)+'%，上限75%。');
  }
  const end=(id===61 || id>=64 && id<=88) ? 88 : id>=198 && id<=225 ? 225 : 0;
  if (!end) return;
  const value=(id===61 ? 0 : 2*(id-(end===88 ? 63 : 198)))+2*(role?.endlessGrowth?.[end] || 0);
  const cap=4*growthCaps[end];
  return '臂力、身法、根骨、悟性各+'+value+'。'+(value===cap ? '已达上限。' : '每胜一场各+2，上限各+'+cap+'。');
}

function treasureCard(id,role) {
  if (id === forgeID) return { ...forge };
  const row = B.rogue_item[id];
  if (!row || !text[row.name] || !text[row.description]) return null;
  const growth=growthDescription(id,role);
  const description=id===25 ? '龙晶石强化乌金、星纹装备只付原价的七成。不能与商人代锻叠加。' : growth || text[row.description];
  return { kind: 'treasure', id: row.id, star: row.rare, name: suits.treasureName(text[row.name]), description,
    ...(growth && {growing:true}) };
}

const treasurePool = Object.values(B.rogue_item)
  .filter(row => row.available === 0 && !row.invisible && completeTreasure(row))
  .map(row => ({ reward: treasureCard(row.id), weight: suits.drops.get(row.id)?.weight ?? firstFloor(row.floor),
    floor:suits.drops.get(row.id)?.floor ?? 1 }))
  .filter(row => row.reward && row.weight > 0);
// 240 is the median positive first-floor weight for original three-star treasures.
treasurePool.push({ reward: forge, weight: 240, floor:1 });

const healingEffects = new Set([2, 3, 6, 23, 25]);
const drugs = Object.values(B.rogue_store).filter(row => row.type === 1 && row.item[0] === 1 &&
  row.stage.length && row.rate > 0 && B.item[row.item[1]]?.Type === 2 && healingEffects.has(B.item[row.item[1]].Effect));
function itemCard(id) {
  const item = B.item[id];
  return item && { kind: 'item', id, name: text[item.Name], description: text[item.Description] };
}
const nativeGearPrices = new Map(Object.values(B.rogue_store)
  .filter(row => row.type === 1 && row.item[0] === 1 && row.rate > 0 && B.item[row.item[1]]?.Type === 21)
  .map(row => [row.item[1],row.price[0]]));
const mithrilItems = new Set(equipment.unlockedItems(0));
const gearOffers = new Map(equipment.unlockedItems(2).map(id => {
  const upgrade = mithrilItems.has(id) && equipmentUpgrades[id];
  // Mithril has no native shop row. Its silver upgrade fee is the local price.
  const price = nativeGearPrices.get(id) ?? (upgrade?.material1 === 4001 && upgrade.num1);
  if (!Number.isSafeInteger(price) || price <= 0) throw Error('无尽商店装备价格无效 '+id);
  return [id,{ ...itemCard(id), kind:'equipment', offerID:`equipment:${id}`, price, remaining:1 }];
}));
const resale = id=>Math.floor((gearOffers.get(id)?.price || 0)/5);
const autoSell = role=>equipment.dismantle(role,resale);

function weighted(rows, random) {
  if (!rows.length) return null;
  let roll = random() * rows.reduce((sum, row) => sum + row.weight, 0);
  return rows.find(row => (roll -= row.weight) < 0) || rows.at(-1);
}

const allowsRarity = (rarities, rarity) => !rarities.length || rarities.includes(rarity);

function drawBook(excluded, random, nativeRarities = [], type) {
  const tiers = bookPools.map((pool, star) => ({
    weight: bookWeights[star], pool: pool.filter(row => !excluded.has(row.reward.id) && (!type || row.reward.type===type)),
  })).filter((tier, star) => tier.weight > 0 && tier.pool.length &&
    allowsRarity(nativeRarities, nativeBookTiers[star]));
  const tier = weighted(tiers, random);
  return tier && weighted(tier.pool, random).reward;
}

function treasureChoices(role, floor, nativeRarities) {
  const owned = Object.keys(role.treasure || {}).filter(id => role.treasure[id] > 0);
  const names = new Set([...owned, ...(role.acquiredTreasures || [])]
    .map(id => B.rogue_item[id]?.name).filter(Boolean));
  const startedSuits = new Set(owned.map(Number).filter(id=>id!==25).map(id => suits.byItem.get(id)).filter(Boolean));
  const suitNames = new Set([...startedSuits].map(suit => suit.name));
  const pool = treasurePool.filter(row => {
    const {id,star} = row.reward, suit = suits.byItem.get(id);
    // Original seasons reuse suit and piece names with distinct IDs. Keep
    // offering the edition the player started so its native bonus can fire.
    return row.floor <= floor && allowsRarity(nativeRarities,star) && !names.has(B.rogue_item[id]?.name) &&
      !(suit?.id===10 && paths.own(role.treasure,id)) &&
      canGrantTreasure(role,id) &&
      (!suit || !suitNames.has(suit.name) || startedSuits.has(suit));
  });
  return {pool,matching:pool.filter(row => startedSuits.has(suits.byItem.get(row.reward.id)))};
}

// Draw only from the same eligible pool as the original choice, including
// its rarity filters, previously seen editions and reserved second chest.
function hasSuitChoice(role,floor,rarities = [],id) {
  return treasureChoices(role,floor,rarities).matching.some(row=>id===undefined || row.reward.id===id);
}
function suitChoices(role, floor, limit, random = randomUnit) {
  const {matching} = treasureChoices(role,floor,[]);
  const result = [];
  while (matching.length && result.length < limit) {
    const final = matching.filter(row => {
      const suit = suits.byItem.get(row.reward.id);
      return suit.members.every(id => id === row.reward.id || role.treasure[id] > 0);
    });
    const pick = weighted(final.length ? final : matching,random);
    result.push({...pick.reward});
    matching.splice(matching.indexOf(pick),1);
  }
  return result;
}

function chest(role, trunk, random = randomUnit, nativeRarities = [], floor = 1, focus = false, regular) {
  const choices = [];
  const kinds = String(trunk?.valuables || '0').split('|').map(line => {
    const [id, weight] = line.split(',').map(Number);
    return { id, weight };
  }).filter(row => [1, 2].includes(row.id) && row.weight > 0);
  if (!kinds.length) return choices;
  const {pool,matching} = kinds.some(row => row.id === 1) ? treasureChoices(role,floor,nativeRarities) : {pool:[],matching:[]};
  const special = regular ? paths.plan(role,regular.reserved,random) : [];
  const forced = regular && paths.lastPieces(role,matching);
  const slots = paths.pageSize(role);
  // A second page already on the board must not inherit a newly picked
  // link from the first. Only ordinary chests qualify for the MP bonus.
  const chestLinks=slots===5 ? (paths.active(role)?.linked || []).filter(id=>id===2 || (id===1 && regular)) : [];
  if (regular && floor>=6 && regular.bosses>=1 && canGrantTreasure(role,25))
    pool.push({reward:treasureCard(25),weight:firstFloor(B.rogue_item[25].floor)});
  const books = new Set();
  let triedSuit = false;
  function draw(type) {
    if (type === 2) return drawBook(books, random, nativeRarities);
    const targeted = !triedSuit && matching.length && (focus || random() < 1/3);
    triedSuit = true;
    const pick = (!choices.length && forced && matching.find(row=>row.reward.id===forced)) ||
      weighted(targeted ? matching : pool,random);
    if (!pick) return;
    const name = B.rogue_item[pick.reward.id]?.name;
    for (let i=pool.length-1; i>=0; i--) {
      if (B.rogue_item[pool[i].reward.id]?.name === name) pool.splice(i,1);
    }
    return pick.reward;
  }
  for (let i = 0; i < slots-special.length; i++) {
    const kind = i === 0 && (forced || focus && matching.length) ? 1 : weighted(kinds, random).id;
    const entry = draw(kind) || (kinds.length === 2 && draw(kind === 1 ? 2 : 1));
    if (!entry) break;
    if (entry.kind === 'book') books.add(entry.id);
    choices.push({ ...entry });
  }
  if (chestLinks.includes(1) && !choices.some(c=>c.kind==='book' && c.type===3)) {
    const unseen=new Set([...books,...Object.keys(role.endlessBooks || {}).map(Number)]);
    const book=drawBook(unseen,random,nativeRarities,3) || drawBook(books,random,nativeRarities,3);
    if (book) {
      const index=choices.length===1 && forced ? -1 : choices.length-1;
      if (index>=0) choices[index]={...book};
    }
  }
  if (slots===5) for (const card of choices) if (card.kind==='book') card.chestLinks=chestLinks;
  if (regular) paths.shown(role,choices);
  return [...choices,...special];
}

function shop(bosses, random = randomUnit, equipped = [], manual, floor = 1, redundant = ()=>false) {
  const stage = Math.min(5,1+(bosses ?? (floor>40 ? 4 : 0)));
  const medicines = drugs.filter(row => row.stage.includes(stage));
  // Retire the fixed-value potions as health scales up. At depth keep
  // one dose of the last unlocked remedy, including on paid refreshes.
  const offers = (floor>40 ? medicines.slice(-1) : medicines).map(row => ({
    ...itemCard(row.item[1]), offerID: `item:${row.id}`, price: row.price[0], remaining: floor>40 ? 1 : row.num,
  }));
  const gearStart = offers.length;
  const books = new Set();
  for (let i = 0; i < 6; i++) {
    const row = (i === 0 && bosses >= 1 && arts.book(manual)) || drawBook(books, random);
    if (!row) break;
    books.add(row.id);
    offers.push({ ...row, offerID: `book:${row.id}`, price: bookPrices[row.star], remaining: 1 });
  }
  // A legacy cleared merchant may have lost its original shelf on exit.
  // Reconstruct only the kinds of offers that existed in that build.
  if (bosses !== undefined) {
    const pool = equipment.unlockedItems(bosses);
    const items = pool.filter(id=>!redundant(id));
    const latest = pool.slice(-7).filter(id=>!redundant(id));
    const upgrades = equipped.map(id => B.item[id]).filter(Boolean).map(old =>
      latest.find(id => B.item[id].EquipType === old.EquipType && B.item[id].WeaponType === old.WeaponType &&
        B.item[id].equiplevel > old.equiplevel)).filter(Boolean);
    for (let i = 0; i < 2 && items.length; i++) {
      const first = i === 0 && latest.length ? items.length-latest.length : 0;
      const index = upgrades[i] ? items.indexOf(upgrades[i]) : first+Math.floor(random() * (items.length-first));
      const [id] = items.splice(index,1);
      offers.splice(gearStart+i,0,{ ...gearOffers.get(id) });
    }
  }
  return offers;
}

function grantItem(role, id, n = 1) {
  const item = itemCard(id);
  const before = role.itemObj[id] ?? 0;
  if (!item || !countOK(n) || n === 0 || !countOK(before) || !countOK(before + n)) {
    return failure('道具或数量无效');
  }
  role.itemObj[id] = before + n;
  return success(`获得${item.name}×${n}`, { reward: { ...item, count: n } });
}

// Original rogue settlement checks each reward row independently.
const guardRates = Object.freeze({equipmentFirstPercent:5,equipmentPercentPerFloor:1});
const guardMedicine = B.Rogue_trunk[1].reward.split('|').map(line => line.split(',').map(Number))
  .filter(([id,amount,percent]) => B.item[id]?.Type === 2 && healingEffects.has(B.item[id].Effect) && amount > 0 && percent > 0);
function victorySilver(base, multiplier = 1, percent = 40) {
  if (![base,multiplier,percent].every(countOK)) throw Error('胜利赏银无效');
  const amount=Number(BigInt(base)*BigInt(multiplier)*BigInt(percent)/100n);
  if (!countOK(amount)) throw Error('胜利赏银超出上限');
  return amount;
}
function guardSilver(floor, kind, silverBase) {
  // Smooth the opening and taper gains above floor 40. Use the tutorial
  // silver amount as the unit and apply the encounter premium just once.
  const percent = floor <= 10 ? 50 + 15*floor : 20*Math.min(floor,40) + 10*Math.max(0,floor-40);
  const base = victorySilver(silverBase,1,percent);
  return victorySilver(base,1,kind === 'boss' ? 200 : kind === 'elite' ? 150 : 100);
}
function guardDrops(run, silverBase, random = randomUnit, kind = 'fight') {
  const floor = run.floor, role = run.role;
  const silver = guardSilver(floor,kind,silverBase);
  if (!countOK(silver) || !countOK(role.baseValueAy[35] + silver)) throw Error('守关奖励超出局内货币上限');
  const items = [];
  let remaining = 2;
  for (const [id,amount,percent] of guardMedicine) {
    if (random() * 100 >= percent) continue;
    const count = Math.min(amount,remaining);
    const potion = grantItem(role,id,count);
    if (potion.eRet !== 1) throw Error(potion.message);
    items.push(potion.reward);
    remaining -= count;
    if (!remaining) break;
  }
  role.baseValueAy[35] += silver;
  const chance = Math.min(100,guardRates.equipmentFirstPercent + (floor-1)*guardRates.equipmentPercentPerFloor);
  const gear = random()*100 < chance ? [equipment.drop(role,random,run.bosses)] : [];
  const sale=gear.length && autoSell(role);
  // The result lists what dropped, even when the new instance has already
  // been dismantled. The run inventory alone determines what is wearable.
  return {silver:silver+(sale?.silver || 0),yuanbao:0,items,equipment:gear,...(sale && {sale})};
}

function canGrantTreasure(role, id) {
  if (!Number.isSafeInteger(id)) return false;
  const old = role.treasure?.[id] ?? 0;
  if (!countOK(old) || !countOK(old + 1)) return false;
  return id === forgeID || (old === 0 && !role.acquiredTreasures?.includes(id) && (id===25 || completeTreasure(B.rogue_item[id])));
}

function grantTreasure(role, id) {
  if (!canGrantTreasure(role, id)) return failure('该宝物不可领取');
  const reward = treasureCard(id);
  const owned = (role.treasure ||= {});
  owned[id] = (owned[id] ?? 0) + 1;
  if (id !== forgeID) (role.acquiredTreasures ||= []).push(id);
  if (suits.byItem.has(id) && id!==25) paths.register(role);
  const card = suits.describe(reward,owned);
  const completed = card.suit && card.suit.owned === card.suit.total;
  const tier = card.suit && suits.byItem.get(id)?.tiers?.find(t => t.count === card.suit.owned);
  const notice = completed ? '，集齐'+card.suit.name : tier ? '，激活'+card.suit.name+tier.count+'件效果' : '';
  return success(`获得${reward.name}` + notice, {reward:card});
}

function claim(role, offer, pageSize) {
  if (offer?.kind === 'path') return paths.claim(role,offer.id);
  if (offer?.kind === 'book') {
    const linked=pageSize===5 ? (paths.active(role)?.linked || [])
      .filter(id=>offer.chestLinks===undefined || offer.chestLinks.includes(id)) : [];
    const result=arts.grant(role,offer.id,offer.star,undefined,linked.includes(2) && offer.type>=4 && offer.type<=9);
    if (result.eRet && offer.type===3 && linked.includes(1)) {
      const entity=player(role);
      role.baseValueAy[29]=Math.min(Math.floor(entity.mp.finalValue),role.baseValueAy[29]+Math.floor(entity.endlessExtraMP/4));
    }
    return result;
  }
  if (offer?.kind === 'treasure') return grantTreasure(role, offer.id);
  return failure('奖励不存在');
}

function buy(role, offer, quantity = 1) {
  const n = integer(quantity);
  const balance = role.baseValueAy[35];
  if (!offer || !countOK(n) || n === 0 || !countOK(offer.remaining) || n > offer.remaining) {
    return failure('商品不存在或库存不足');
  }
  const cost = offer.price * n;
  if (!countOK(offer.price) || !countOK(cost) || !countOK(balance) || cost > balance) {
    return failure('银两不足');
  }
  let result;
  if (offer.kind === 'book' && n === 1 && offer.price === bookPrices[offer.star]) result = claim(role, offer);
  else if (offer.kind === 'item') {
    const row = drugs.find(entry => `item:${entry.id}` === offer.offerID);
    if (row?.item[1] === offer.id && row.price[0] === offer.price) result = grantItem(role, offer.id, n);
  } else if (offer.kind === 'equipment' && n === 1 && offer.remaining === 1) {
    const row = gearOffers.get(offer.id);
    if (row && row.offerID === offer.offerID && row.price === offer.price) {
      const reward = equipment.grant(role,row.id);
      result = success(`购得${reward.name}`,{reward});
    }
  }
  if (!result || result.eRet === 0) return result || failure('商品配置无效');
  role.baseValueAy[35] -= cost;
  offer.remaining -= n;
  return { ...result, cost };
}

const originalSellRows = new Map(Object.values(B.rogue_store)
  .filter(row => row.type === 4 && row.item[0] === 1).map(row => [row.item[1],row]));
function sellOffers(run, books = arts.inventory(run.role)) {
  const medicines = Object.entries(run.role.itemObj).flatMap(([key,remaining]) => {
    const id = Number(key), item = B.item[id], source = originalSellRows.get(id);
    if (item?.Type !== 2 || !(source || healingEffects.has(item.Effect) || [24,33].includes(item.Effect)) ||
        !countOK(remaining) || !remaining) return [];
    const price = source ? source.price[Math.min(run.floor,source.price.length)-1] : item.Price;
    return countOK(price) && price > 0 ? [{...itemCard(id),price,remaining}] : [];
  });
  const manuals = books.flatMap(({id,star,name,invested,equipped}) => {
    const unit = bookPrices[arts.catalogue[id].star];
    const price = unit * 0.75 * invested;
    return invested > 0 && countOK(price)
      ? [{kind:'book',id,star,name,price,unit,invested,equipped,remaining:1}] : [];
  });
  const spare = new Map();
  for (const gear of equipment.spares(run.role)) {
    const offer = gearOffers.get(gear.itemID);
    if (!offer) continue;
    const row = spare.get(gear.itemID) || {kind:'equipment',id:gear.itemID,name:gear.name,
      price:resale(gear.itemID),remaining:0};
    row.remaining++;
    spare.set(gear.itemID,row);
  }
  return [...medicines,...spare.values(),...manuals];
}

function sell(run,kind,id,quantity = 1) {
  if (!Number.isSafeInteger(id) || !['book','item','equipment'].includes(kind)) return failure('请选择可出售的物品');
  const offer = sellOffers(run).find(row => row.kind === kind && row.id === id);
  const n = integer(quantity), balance = run.role.baseValueAy[35];
  if (!offer || !countOK(n) || !n || n > offer.remaining) return failure('无法出售此数量');
  const silver = offer.price * n;
  if (!countOK(silver) || !countOK(balance) || !countOK(balance + silver)) return failure('局内银两超出上限');
  if (kind === 'book') {
    if (!arts.removeBook(run.role,id)) return failure('尚未取得该武学');
  } else if (kind === 'equipment') {
    equipment.sellSpare(run.role,id,n);
  } else run.role.itemObj[id] -= n;
  run.role.baseValueAy[35] += silver;
  return success(`已出售${offer.name}，获得${silver}银两`, {silver});
}

function exchange(role, amount) {
  const n = integer(amount);
  const yuanbao = role.endlessYuanbao;
  const silver = role.baseValueAy[35];
  const reward = n * silverPerYuanbao;
  if (!countOK(n) || !n || !countOK(yuanbao) || n > yuanbao || !countOK(silver) ||
      !countOK(reward) || !countOK(silver + reward)) return failure('元宝不足或兑换数量无效');
  role.endlessYuanbao -= n;
  role.baseValueAy[35] += reward;
  return success(`兑换获得${reward}银两`, { silver: reward });
}

function inventory(role) {
  return {
    skills: arts.inventory(role),
    treasures: Object.entries(role.treasure).filter(([, n]) => n > 0).flatMap(([id, count]) => {
      const entry = treasureCard(Number(id),role);
      return entry ? [suits.describe({...entry,count,progress:paths.progress(role,entry.id)},role.treasure)] : [];
    }).concat(paths.inventory(role)),
    items: Object.entries(role.itemObj).filter(([, n]) => n > 0).flatMap(([id, count]) => {
      const entry = itemCard(Number(id));
      return entry ? [{ ...entry, count }] : [];
    }),
  };
}

function project(role) {
  const treasure = { ...role.treasure };
  delete treasure[forgeID];
  delete treasure[25];
  return { ...role, treasure };
}

function player(role, extras = {}) {
  const entity = require('../battle-runtime.cjs').player(project(role), extras);
  applyTreasures(require('../original.cjs').originalRequire, entity, role.treasure[forgeID] || 0, role.treasure, role.baseValueAy,paths.active(role),role.endlessGrowth);
  return applyEquipment(entity,equipment.bonuses(role),role.baseValueAy);
}

function growTreasures(role, battle) {
  // Count only victories started with the last native form already held.
  for (const [id,cap] of Object.entries(growthCaps)) if (role.treasure[id]>0) {
    const wins=role.endlessGrowth ||= {};
    wins[id]=Math.min(cap,(wins[id] || 0)+1);
  }
  const nativeRole = project(role);
  const growth = require('../exploration/treasure-content.cjs').growTreasures(nativeRole,battle);
  role.treasureGrowthWins = nativeRole.treasureGrowthWins;
  role.acquiredTreasures = nativeRole.acquiredTreasures;
  if (Object.hasOwn(role.treasure, forgeID)) nativeRole.treasure[forgeID] = role.treasure[forgeID];
  if (role.treasure[25]) nativeRole.treasure[25] = role.treasure[25];
  role.treasure = nativeRole.treasure;
  return growth;
}

module.exports = {
  book: arts.book, initial: arts.initial, equip: arts.equip, grantBook: arts.grant,
  inventory, chest, shop, claim, buy, sell, sellOffers, exchange, grantItem, canGrantTreasure, grantTreasure, project, player,
  growTreasures, silverPerYuanbao, forgeID, guardDrops, guardSilver, victorySilver, suitChoices, hasSuitChoice, treasureCard, autoSell,
};
