const {item:items, drop:drops} = require('./config/tables.json');
const rawDrops = require('./config/battle-config.json').tables.drop;
const texts = require('./config/skills-extra.json').text;
const inventory = require('./gameplay-inventory.cjs');

// These four original descriptions each name one fixed garment. Their drop
// rows are absent, so this is an explicit text-derived contract, not a generic
// interpretation of Effect 13 or of an unknown drop table.
const contracts = Object.freeze([
  {id:8895, name:2104118, description:2304118, target:2674, targetName:2097897, title:'初入暮', slot:8, kind:'头饰'},
  {id:8896, name:2104119, description:2304119, target:2774, targetName:2097997, title:'霜华清白', slot:9, kind:'衣服'},
  {id:8897, name:2104120, description:2304120, target:2675, targetName:2097898, title:'白露生', slot:8, kind:'头饰'},
  {id:8898, name:2104121, description:2304121, target:2775, targetName:2097998, title:'仙风宗逸', slot:9, kind:'衣服'},
].map(Object.freeze));
const byID = new Map(contracts.map(row => [row.id, row]));
const {integer} = require('./consumable-quantity.cjs');

function contract(id, source = {items, texts, drops, rawDrops}) {
  const row = byID.get(id);
  if (!row) return null;
  const box = source.items[row.id], target = source.items[row.target];
  const description = `打开后可获得：【${row.title}】（${row.kind}）`;
  if (Object.hasOwn(source.drops || {}, row.id) || Object.hasOwn(source.rawDrops || {}, row.id) ||
      !box || box.ID !== row.id || box.Type !== 2 || box.Effect !== 13 || box.EquipType !== 0 ||
      box.Data1 !== row.id || box.Name !== row.name || box.Description !== row.description ||
      source.texts[box.Name] !== row.title + row.kind + '包裹' || source.texts[box.Description] !== description ||
      !target || target.ID !== row.target || target.Type !== 1 || target.Effect !== 0 ||
      target.EquipType !== row.slot || target.Name !== row.targetName || source.texts[target.Name] !== row.title ||
      Object.values(source.items).filter(item => source.texts[item.Name] === row.title).length !== 1)
    throw Error('该服装包的原版内容与固定奖励契约不一致');
  return row;
}

function available(role, row, quantity) {
  if (!role.PlayerEquip || typeof role.PlayerEquip !== "object" || Array.isArray(role.PlayerEquip)) return false;
  const owned = inventory.count(role, row.id), equipment = role.PlayerEquip[row.target];
  return Number.isSafeInteger(quantity) && quantity > 0 && Number.isSafeInteger(owned) && owned >= quantity &&
    (!Object.hasOwn(role.PlayerEquip, row.target) || Array.isArray(equipment) && equipment[0] === 1 && Number.isSafeInteger(equipment[1]) &&
      equipment[1] >= 0 && Number.isSafeInteger(equipment[1] + quantity));
}

function rpc(method, p = {}) {
  if (method !== 'useItem') return null;
  const id = integer(p.itemID);
  if (!byID.has(id)) return null;
  let row;
  try { row = contract(id); }
  catch (error) { return {eRet:0, localUnsupported:true, message:error.message}; }
  const quantity = p.itemNum === undefined ? 1 : integer(p.itemNum);
  const store = require('./store.cjs');
  if (!available(store.get(), row, quantity)) return {eRet:2, message:'服装包数量或装备数据无效'};
  try {
    store.update(role => {
      row = contract(id);
      if (!available(role, row, quantity)) throw Error('服装包数量或装备数据已改变');
      inventory.change(role, row.id, -quantity);
      inventory.change(role, row.target, quantity);
    });
  } catch (error) { return {eRet:0, message:error.message}; }
  // RewardUI only displays this delta. main.cjs emits absolute inventory and
  // equipment notes from the committed role; the client must not grant again.
  return {eRet:1, itemID:id, itemNum:quantity, rewardArray:{}, equipObj:{[row.target]:[1,quantity,0]}};
}

module.exports = {rpc, contract, contracts};
