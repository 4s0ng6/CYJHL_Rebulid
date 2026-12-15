const {randomInt} = require('node:crypto');
const {tables:B,skillsExtra:{text}} = require('../effective-config.cjs');
const {allocator} = require('../equipment-id.cjs');
const {enhanceCost} = require('../../client/rules/endless-cycle.js');
const upgrades = require('../config/systems.json').equip_up;
const mithril = [9562,9563,9564,9565,9566,9567,9568];
const wujin = mithril.map(id => upgrades[id].item);
const star = wujin.map(id => upgrades[id].item);
const tiers = [mithril,wujin,star];
const materials = new Map(tiers.flatMap((tier,i) => tier.map((id,j) =>
  [id,i ? {from:tiers[i-1][j],to:id} : null])));
// The original armory treasure supplies stronger variants of the same tier.
// Instances retain those native stats and use the ordinary material step.
for (const line of B.rogue_item[341].buff.split('|')) {
  const [effect,base,variant] = line.split(',').map(Number);
  if (effect === 7) materials.set(variant,materials.get(base));
}
const starterTypes = {4:6,5:2,6:3,7:1,8:4,9:5};
function armedSkill(role) {
  const weapon = role.PlayerEquip[role.equipments[1]]?.[1];
  const type = Object.keys(starterTypes).find(key => starterTypes[key] === B.item[weapon]?.WeaponType);
  return role.WeapToSkill[type];
}
const record = value => !!value && typeof value === 'object' && !Array.isArray(value);
const damaged = () => Error('无尽装备记录异常，已保留原数据');
const ok = (message,data) => ({eRet:1,message,...data});
const fail = message => ({eRet:0,message});

function properties(itemID,level) {
  const base = B.item[itemID], stepMaterial = materials.get(itemID);
  const from = B.item[stepMaterial?.from], to = B.item[stepMaterial?.to];
  const rows = [];
  for (let i=1; i<=5; i++) {
    const id = base['Property'+i];
    if (!id) continue;
    if (stepMaterial && (id !== from['Property'+i] || id !== to['Property'+i])) throw Error('无量装备升星属性已变化');
    const initial = base['Data'+i], step = stepMaterial ? to['Data'+i] - from['Data'+i] : 0;
    const value = initial + step * level;
    rows.push({id,name:text[B.setattributes[id].name],value,next:stepMaterial ? value+step : null,bonus:step*level});
  }
  return rows;
}
function valid(role) {
  if (!record(role.PlayerEquip) || !record(role.equipments)) return false;
  const migrated = Object.hasOwn(role,'endlessEquipment');
  const data = role.endlessEquipment;
  if (migrated && (data?.version !== 1 || !record(data.levels))) return false;
  for (const [key,row] of Object.entries(role.PlayerEquip)) {
    const uid = Number(key);
    if (!Number.isSafeInteger(uid) || uid <= 0 || String(uid) !== key || !Array.isArray(row)) return false;
    const itemID = row[0] === 1 ? uid : row[1];
    const item = B.item[itemID];
    if (!item) return false;
    // Career wigs and costumes keep their native appearance slots and rows.
    if ([8,9].includes(item.EquipType)) {
      if (row[0] !== 1 || row[1] !== 1) return false;
      continue;
    }
    if (!migrated) {
      if (row[0] !== 1 || row[1] !== 1 || !materials.has(itemID)) return false;
      continue;
    }
    const level = data.levels[key];
    if (row[0] !== 2 || !materials.has(itemID) || uid <= 10000000 || !record(row[2]) ||
        Object.keys(row[2]).length || row[3] !== 0 || !Number.isSafeInteger(level) || level < 0 ||
        (level > 0 && (!materials.get(itemID) || enhanceCost(level-1) === null))) return false;
  }
  if (migrated && Object.keys(data.levels).some(uid => role.PlayerEquip[uid]?.[0] !== 2)) return false;
  return Object.entries(role.equipments).every(([slot,uid]) => {
    if (!uid) return true;
    const row = role.PlayerEquip[uid];
    return row && Number(slot) === B.item[row[0] === 1 ? uid : row[1]]?.EquipType;
  });
}
function add(role,itemID) {
  const uid = allocator(role)();
  role.PlayerEquip[uid] = [2,itemID,{},0];
  role.endlessEquipment.levels[uid] = 0;
  return uid;
}
function prepare(role) {
  if (!valid(role)) throw damaged();
  if (role.endlessEquipment) return false;
  role.endlessEquipment = {version:1,levels:{}};
  for (const [key,row] of Object.entries(role.PlayerEquip)) {
    const itemID = Number(key);
    if (!materials.has(itemID)) continue;
    const uid = add(role,itemID);
    if (row[2]) role.PlayerEquip[uid][4] = row[2];
    const slot = B.item[itemID].EquipType;
    if (Number(role.equipments[slot]) === itemID) role.equipments[slot] = uid;
    delete role.PlayerEquip[key];
  }
  return true;
}
function equipStarter(role,skillType) {
  prepare(role);
  const weaponType = starterTypes[skillType];
  const itemID = mithril.find(id => B.item[id].WeaponType === weaponType);
  if (!itemID) return;
  const found = Object.entries(role.PlayerEquip).find(([,row]) =>
    row[0] === 2 && B.item[row[1]].EquipType === 1 && B.item[row[1]].WeaponType === weaponType);
  role.equipments[1] = found ? Number(found[0]) : add(role,itemID);
}
function crystalCost(role,price) {
  return price && role.treasure?.[25] ? Number(BigInt(price)*7n/10n) : price;
}
function describe(role, uid) {
  const itemID = role.PlayerEquip[uid][1], item = B.item[itemID], level = role.endlessEquipment.levels[uid];
  const upgradeable = Boolean(materials.get(itemID));
  const originalCost=upgradeable ? enhanceCost(level) : null;
  return {kind:'equipment',id:itemID,itemID,equipmentID:Number(uid),slot:item.EquipType,level,
    name:text[item.Name] + (level ? '+' + level : ''),upgradeable,originalCost,cost:crystalCost(role,originalCost),count:1,
    attributes:properties(itemID,level),equipped:Number(role.equipments[item.EquipType]) === Number(uid)};
}
function inventory(role) {
  if (!valid(role)) throw damaged();
  return Object.keys(role.endlessEquipment?.levels || {}).map(uid => describe(role,uid));
}
function spares(role) {
  return inventory(role).filter(gear => !gear.equipped && !gear.level && !role.PlayerEquip[gear.equipmentID][4]);
}
// A sword must never cause a player's only blade or robe to be sold.
// Keep one instance per item ID, even when identical gear arrives together.
// A protected copy takes priority over the oldest disposable one. Never
// deduplicate by display name: the armory has stronger namesakes.
function redundant(role) {
  const key=item=>item.EquipType+'/'+(item.EquipType===1 ? item.WeaponType : 0);
  const best=new Map(), kept=new Map();
  for (const [uid,row] of Object.entries(role.PlayerEquip)) {
    if (row[0]!==2 || !materials.has(row[1])) continue;
    const item=B.item[row[1]], k=key(item);
    best.set(k,Math.max(best.get(k)||0,item.equiplevel));
    if (!kept.has(row[1]) || Number(role.equipments[item.EquipType])===Number(uid) ||
        role.endlessEquipment.levels[uid] || row[4]) kept.set(row[1],Number(uid));
  }
  return (id,uid)=>B.item[id].equiplevel < best.get(key(B.item[id])) ||
    (kept.has(id) && kept.get(id)!==uid);
}
function removeSpare(role,uid) {
  delete role.PlayerEquip[uid];
  delete role.endlessEquipment.levels[uid];
}
function dismantle(role,quote) {
  const extra=redundant(role);
  const sold=spares(role).filter(g=>extra(g.itemID,g.equipmentID) && quote(g.itemID)>0);
  if (!sold.length) return;
  const silver=sold.reduce((sum,g)=>sum+quote(g.itemID),0);
  if (!Number.isSafeInteger(silver) || !Number.isSafeInteger(role.baseValueAy[35]+silver))
    throw Error('分解收益超出银两上限');
  for (const row of sold) removeSpare(role,row.equipmentID);
  role.baseValueAy[35]+=silver;
  return {silver,count:sold.length};
}
function sellSpare(role,itemID,count) {
  const rows = spares(role).filter(gear => gear.itemID === itemID);
  if (!Number.isSafeInteger(count) || count < 1 || count > rows.length) throw Error('可售的闲置装备不足');
  for (const {equipmentID} of rows.slice(0,count)) {
    removeSpare(role,equipmentID);
  }
}
function bonuses(role) {
  return Object.entries(role.equipments).flatMap(([slot,uid]) => {
    const level = role.endlessEquipment?.levels[uid];
    if (!level) return [];
    const itemID = role.PlayerEquip[uid][1];
    return [{slot:Number(slot),itemID,bonuses:properties(itemID,level).map(p => [p.id,p.bonus])}];
  });
}
function wear(role,equipmentID,slot) {
  prepare(role);
  const row = role.PlayerEquip[equipmentID];
  if (!Number.isSafeInteger(equipmentID) || row?.[0] !== 2 || B.item[row[1]]?.EquipType !== slot) return fail('装备或穿戴位置无效');
  role.equipments[slot] = equipmentID;
  return ok('已穿戴'+describe(role,equipmentID).name);
}
function merchantCost(cost) { return Math.floor(cost*0.8); }
function smithCost(cost) { return Number(BigInt(cost)*6n/10n); }
function enhance(role,equipmentID,merchantOffer,atSmith=false) {
  prepare(role);
  if (!Number.isSafeInteger(equipmentID) || !Object.hasOwn(role.endlessEquipment.levels,equipmentID)) return fail('未持有该装备');
  if (!materials.get(role.PlayerEquip[equipmentID][1])) return fail('秘银装备不可强化');
  const level = role.endlessEquipment.levels[equipmentID];
  let cost = enhanceCost(level);
  const silver = role.baseValueAy[35];
  if (cost === null) return fail('装备已达强化上限');
  if (atSmith) {
    if (!Object.values(role.equipments).includes(equipmentID)) return fail('请先穿戴该装备');
    cost=smithCost(cost);
  } else if (merchantOffer) {
    if (merchantOffer.level !== level || merchantOffer.itemID !== role.PlayerEquip[equipmentID][1] ||
        merchantOffer.price !== merchantCost(cost)) return fail('装备已变化，本次代锻报价失效');
    cost = merchantOffer.price;
  } else cost=crystalCost(role,cost);
  if (!Number.isSafeInteger(silver) || silver < cost) return fail('局内银两不足');
  role.baseValueAy[35] -= cost;
  role.endlessEquipment.levels[equipmentID]++;
  return ok('已强化为'+describe(role,equipmentID).name,{cost});
}
function grant(role,itemID) {
  if (!materials.has(itemID)) throw Error('无量装备配置无效');
  prepare(role);
  return describe(role,add(role,itemID));
}
function unlockedItems(bosses) {
  return tiers.slice(0,Math.min(bosses+1,tiers.length)).flat();
}
function drop(role,random=()=>randomInt(1e9)/1e9,bosses=0) {
  const items = unlockedItems(bosses);
  return grant(role,items[Math.floor(random()*items.length)]);
}
module.exports = {valid,prepare,inventory,spares,sellSpare,redundant,dismantle,bonuses,wear,enhance,merchantCost,smithCost,grant,drop,equipStarter,armedSkill,unlockedItems};
