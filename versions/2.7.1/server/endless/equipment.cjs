const {randomInt} = require('node:crypto');
const {tables:B,skillsExtra:{text}} = require('../effective-config.cjs');
const {allocator} = require('../equipment-id.cjs');
const {enhanceCost} = require('../../client/rules/endless-cycle.js');
const items = [9569,9570,9571,9572,9573,9574,9575];
const upgrades = require('../config/systems.json').equip_up;
const types = new Map(items.map(id => [B.item[id].WeaponType,id]));
const starterTypes = {4:6,5:2,6:3,7:1,8:4,9:5};
const record = value => !!value && typeof value === 'object' && !Array.isArray(value);
const damaged = () => Error('无尽装备记录异常，已保留原数据');
const ok = (message,data) => ({eRet:1,message,...data});
const fail = message => ({eRet:0,message});

function properties(itemID,level) {
  const base = B.item[itemID], upgraded = B.item[upgrades[itemID].item];
  const rows = [];
  for (let i=1; i<=5; i++) {
    const id = base['Property'+i];
    if (!id) continue;
    if (id !== upgraded['Property'+i]) throw Error('无量装备升星属性已变化');
    const initial = base['Data'+i], step = upgraded['Data'+i] - initial;
    const value = initial + step * level;
    rows.push({id,name:text[B.setattributes[id].name],value,next:value+step,bonus:step*level});
  }
  return rows;
}
function source(id) {
  const row = B.item[id];
  if (row?.Type !== 21 || ![1,2].includes(row.EquipType)) return null;
  const itemID = types.get(row.WeaponType);
  if (!itemID || B.item[itemID].EquipType !== row.EquipType) return null;
  return {itemID,level:Number(row.equiplevel === B.item[upgrades[itemID].item].equiplevel)};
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
    // Career wigs and costumes use the native appearance slots and have no
    // Wujin counterpart. Preserve the original rows and attached skin IDs.
    if ([8,9].includes(item.EquipType)) {
      if (row[0] !== 1 || row[1] !== 1) return false;
      continue;
    }
    if (!migrated) {
      if (row[0] !== 1 || row[1] !== 1 || !source(itemID)) return false;
      continue;
    }
    const level = data.levels[key];
    if (row[0] !== 2 || !items.includes(itemID) || uid <= 10000000 || !record(row[2]) ||
        Object.keys(row[2]).length || row[3] !== 0 || !Number.isSafeInteger(level) || level < 0 ||
        (level > 0 && enhanceCost(level-1) === null)) return false;
  }
  if (migrated && Object.keys(data.levels).some(uid => role.PlayerEquip[uid]?.[0] !== 2)) return false;
  return Object.entries(role.equipments).every(([slot,uid]) => {
    if (!uid) return true;
    const row = role.PlayerEquip[uid];
    return row && Number(slot) === B.item[row[0] === 1 ? uid : row[1]]?.EquipType;
  });
}
function add(role,itemID,level=0) {
  const uid = allocator(role)();
  role.PlayerEquip[uid] = [2,itemID,{},0];
  role.endlessEquipment.levels[uid] = level;
  return uid;
}
function prepare(role) {
  if (!valid(role)) throw damaged();
  if (role.endlessEquipment) return false;
  role.endlessEquipment = {version:1,levels:{}};
  for (const [key,row] of Object.entries(role.PlayerEquip)) {
    const origin = source(Number(key));
    if (!origin) continue;
    const uid = add(role,origin.itemID,origin.level);
    if (row[2]) role.PlayerEquip[uid][4] = row[2];
    const slot = B.item[origin.itemID].EquipType;
    if (Number(role.equipments[slot]) === Number(key)) role.equipments[slot] = uid;
    delete role.PlayerEquip[key];
  }
  return true;
}
function equipStarter(role,skillType) {
  prepare(role);
  const itemID = types.get(starterTypes[skillType]);
  if (!itemID) return;
  const found = Object.entries(role.PlayerEquip).find(([,row]) => row[0] === 2 && row[1] === itemID);
  role.equipments[1] = found ? Number(found[0]) : add(role,itemID);
}
function describe(role, uid) {
  const itemID = role.PlayerEquip[uid][1], item = B.item[itemID], level = role.endlessEquipment.levels[uid];
  return {kind:'equipment',id:itemID,itemID,equipmentID:Number(uid),slot:item.EquipType,level,
    name:text[item.Name] + (level ? '+' + level : ''),cost:enhanceCost(level),count:1,
    attributes:properties(itemID,level),equipped:Number(role.equipments[item.EquipType]) === Number(uid)};
}
function inventory(role) {
  if (!valid(role)) throw damaged();
  return Object.keys(role.endlessEquipment?.levels || {}).map(uid => describe(role,uid));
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
function enhance(role,equipmentID) {
  prepare(role);
  if (!Number.isSafeInteger(equipmentID) || !Object.hasOwn(role.endlessEquipment.levels,equipmentID)) return fail('未持有该装备');
  const cost = enhanceCost(role.endlessEquipment.levels[equipmentID]);
  const silver = role.baseValueAy[35];
  if (cost === null || !Number.isSafeInteger(silver) || silver < cost) return fail('局内银两不足');
  role.baseValueAy[35] -= cost;
  role.endlessEquipment.levels[equipmentID]++;
  return ok('已强化为'+describe(role,equipmentID).name,{cost});
}
function grant(role,sourceID) {
  prepare(role);
  const origin = source(sourceID);
  if (!origin) throw Error('无量装备配置无效');
  return describe(role,add(role,origin.itemID));
}
function drop(role,random=()=>randomInt(1e9)/1e9) {
  return grant(role,items[Math.floor(random()*items.length)]);
}
module.exports = {items,valid,prepare,inventory,bonuses,wear,enhance,grant,drop,equipStarter};
