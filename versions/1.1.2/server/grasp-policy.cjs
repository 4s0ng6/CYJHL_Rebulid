const {tables:native,nativeTexts}=require('./effective-config.cjs');
const enabled = () => false;
const patch = () => null;
const tables = () => native;
const texts = () => nativeTexts;
const replay = () => require('../client/rules/combat-base.js');

// Filter a response or a battle snapshot without changing the saved loadout.
// Native arts keep their existing IDs, which select their original effects.
function publicGrasp(saved) {
  if (!saved) return {skillGrasp:{}, knackBag:[]};
  const skills = {};
  for (const [id, row] of Object.entries(saved.skillGrasp || {})) {
    if (!native.skill_quality[id]?.[row?.rare] || !Array.isArray(row.slot)) continue;
    skills[id] = {...row, slot:row.slot.filter(knack => Object.hasOwn(native.skill_Trick, knack))};
  }
  return {skillGrasp:skills, knackBag:(Array.isArray(saved.knackBag) ? saved.knackBag : []).filter(knack => Object.hasOwn(native.skill_Trick, knack))};
}

module.exports = { enabled, patch, tables, texts, replay, publicGrasp };
