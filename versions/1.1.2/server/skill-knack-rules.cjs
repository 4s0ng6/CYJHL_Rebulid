const policy = require('./grasp-policy.cjs');
const basicTypes = {2:7,3:8,4:1,5:2,6:3,7:4,8:5,9:6};
const baseSkill = id => basicTypes[policy.tables().skill[id]?.Type] || 0;

function validateSlots(role, id, slots, {partial = false, capacity} = {}) {
  id = Number(id);
  const B = policy.tables();
  const owned = role.skillGrasp?.skillGrasp?.[id], bag = role.skillGrasp?.knackBag;
  if (!B.skill[id] || !(role.skillMap?.[id]?.[0] > 0) || !owned || !Array.isArray(owned.slot) || !Array.isArray(bag) ||
      !B.skill_quality[id]?.[owned.rare] || !Number.isSafeInteger(owned.rare) || owned.rare < B.skill[id].op_quality || owned.rare > B.skill[id].ed_quality ||
      !Array.isArray(slots) || slots.length > (capacity ?? owned.rare) ||
      (!partial && slots.length !== owned.slot.length)) return false;
  const groups = new Set(), ids = new Set();
  for (const idOfKnack of slots) {
    if (!Number.isSafeInteger(idOfKnack) || ids.has(idOfKnack) || !bag.includes(idOfKnack)) return false;
    const knack = B.skill_Trick[idOfKnack], uses = knack?.Trick_use_skill;
    if (!knack || !Array.isArray(uses) || knack.Trick_use_quality > owned.rare ||
        !(uses.includes(0) || uses.includes(id) || uses[0] === baseSkill(id))) return false;
    const group = knack.Trick_des_group || idOfKnack;
    if (groups.has(group)) return false;
    groups.add(group);ids.add(idOfKnack);
  }
  return true;
}

module.exports = {baseSkill, validateSlots};
