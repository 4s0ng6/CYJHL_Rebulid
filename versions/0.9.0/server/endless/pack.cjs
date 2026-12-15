const original = require('../exploration/role-template.cjs');
const consumables = require('../exploration/consumable-content.cjs');
const rewards = require('./rewards.cjs');
const skills = require('./skills.cjs');
const equipment = require('./equipment.cjs');
const nodes = require('./nodes.cjs');
const nativeBooks = Object.values(require('../config/battle-config.json').tables.rogue_book);
const coinBags = {9607: 1000, 9608: 3000};

function playerData(role) {
  const native = rewards.project(role);
  const data = original.playerData(native);
  data.titivateObj = native.titivateObj || {};
  data.wId = native.wId || 0;
  data.info = {baseValueAy:[...data.info.baseValueAy]};
  data.info.baseValueAy[51] = require('../exploration/treasure-content.cjs').gains(native);
  data.equipmentBonuses = equipment.bonuses(role);
  data.forgeCount = role.treasure[rewards.forgeID] || 0;
  data.paths = require('./paths.cjs').active(role);
  if (role.endlessGrowth) data.growth = {...role.endlessGrowth};
  // Original book IDs and endless martial-art IDs are different namespaces.
  data.books = Object.fromEntries(nativeBooks.filter(book => role.endlessBooks[book.skill[0]])
    .map(book => [book.id,1]));
  return data;
}

function useItem(role, id, quantity) {
  const use = consumables.plan(role,{itemID:id,itemNum:quantity},rewards.player,coinBags);
  if (!use) return {eRet:0,message:'道具、数量或当前库存无效'};
  role.itemObj[use.id] -= use.n;
  Object.assign(role.baseValueAy,use.values);
  return {eRet:1,message:'已使用道具'};
}

const actions = {
  useItem:(role,p) => useItem(role,p.itemID,p.quantity),
  equip:(role,p) => skills.equip(role,p.skillID,p.skillType),
  changeKnacks:(role,p) => skills.changeKnacks(role,p.skillID,p.knackIDs),
  wear(role,p) {
    const result=equipment.wear(role,p.equipmentID,p.slot);
    const sale=result.eRet && rewards.autoSell(role);
    if (sale) result.message+='，'+sale.message;
    return result;
  },
};

function enhanceAtCrystal(run,node,request) {
  if (!node || run.phase === 'map' || run.phase === 'battle' || node.id !== request.nodeID ||
      nodes.project(node,true).sceneID !== request.sceneID) {
    return {eRet:0,message:'请在当前节点的龙晶石处强化装备'};
  }
  return equipment.enhance(run.role,request.equipmentID);
}

module.exports = {playerData,actions,enhanceAtCrystal};
