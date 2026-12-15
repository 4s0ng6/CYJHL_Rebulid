const {tables: B, definitions} = require('./effective-config.cjs');
const policy = require('./grasp-policy.cjs');
const four = require('../client/rules/four-school-data.js');
const basicTypes = {2:7,3:8,4:1,5:2,6:3,7:4,8:5,9:6};
const baseSkill = id => basicTypes[B.skill[id]?.Type] || 0;
const final = require('../client/rules/final-grasp-data.js');
const school = id => policy.enabled() && (definitions.school(id) || four.school(id) || final.school(id));

function validateSlots(role, id, slots, {partial = false, capacity} = {}) {
  id = Number(id);
  const B = policy.tables();
  const owned = role.skillGrasp?.skillGrasp?.[id], bag = role.skillGrasp?.knackBag;
  if (!B.skill[id] || !(role.skillMap?.[id]?.[0] > 0) || !owned || !Array.isArray(owned.slot) || !Array.isArray(bag) ||
      !B.skill_quality[id]?.[owned.rare] || !Number.isSafeInteger(owned.rare) || owned.rare < B.skill[id].op_quality || owned.rare > B.skill[id].ed_quality ||
      !Array.isArray(slots) || slots.length > (capacity ?? owned.rare) ||
      (!school(id) && !partial && slots.length !== owned.slot.length)) return false;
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

// Free initial grades are permanent ownership; a later rebirth does not grant
// duplicate copies. Selection keeps any existing valid choices in their order.
function grantInitial(role, id, previousQuality, nextQuality) {
  role.skillGrasp ||= {skillGrasp:{}, knackBag:[]};
  const data = role.skillGrasp, old = data.skillGrasp[id];
  for (let quality = previousQuality + 1; quality <= nextQuality; quality++)
    for (const knack of (final.school(id)?final:four.school(id)?four:definitions).initialKnacks(Number(id), quality))
      if (!data.knackBag.includes(knack)) data.knackBag.push(knack);
  const slot = [...(old?.slot || [])];
  const selectedGroups=new Set(slot.map(id=>B.skill_Trick[id].Trick_des_group||id));
  for (let quality = 1; quality <= nextQuality && slot.length < nextQuality; quality++) {
    const knack = B.skill_quality[id][quality]?.knackid;
    const row=B.skill_Trick[knack],group=row?.Trick_des_group||knack;
    if (row&&data.knackBag.includes(knack)&&row.Trick_use_quality<=nextQuality&&!selectedGroups.has(group)) {slot.push(knack);selectedGroups.add(group);}
  }
  return {rare:nextQuality, slot};
}

module.exports = {baseSkill, school, validateSlots, grantInitial};
