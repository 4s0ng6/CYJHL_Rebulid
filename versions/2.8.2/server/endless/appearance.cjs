const {isDeepStrictEqual} = require('node:util');
const {tables:{item}} = require('../config/battle-config.json');

// Slot 8 is the wig, 9 is the costume. Keep only their visual item IDs:
// world equipment instances, upgrade rolls and ownership stay on the owner.
const slots = [8,9];
function worn(role,slot) {
  const uid = role.equipments?.[slot], row = role.PlayerEquip?.[uid];
  const id = Number(role.inheritObj?.[uid]?.[0] || (row?.[0] === 2 ? row[1] : uid));
  return item[id]?.EquipType === slot ? id : 0;
}
function matches(player,owner) {
  return slots.every(slot => (player.equipments[slot] || 0) === worn(owner,slot)) &&
    isDeepStrictEqual(player.titivateObj || {},owner.titivateObj || {}) && (player.wId || 0) === (owner.wId || 0);
}
function apply(player,owner) {
  for (const slot of slots) {
    const before = player.equipments[slot];
    if (before) delete player.PlayerEquip[before];
    delete player.equipments[slot];
    const id = worn(owner,slot);
    if (id) {
      player.equipments[slot] = id;
      player.PlayerEquip[id] = [1,1,0];
    }
  }
  player.titivateObj = structuredClone(owner.titivateObj || {});
  player.wId = owner.wId || 0;
}
module.exports = {matches,apply};
