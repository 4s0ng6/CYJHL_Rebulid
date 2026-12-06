const native = require('./config/battle-config.json').tables;
const settings = require('./module-settings.cjs');

const enabled = () => settings.get().graspModification;
const tables = () => enabled() ? require('./effective-config.cjs').tables : native;

// Filter a response or a battle snapshot without changing the saved loadout.
// Native arts keep their existing IDs, which select their original effects.
function publicGrasp(saved) {
  if (!saved) return {skillGrasp:{}, knackBag:[]};
  if (enabled()) return saved;
  const skills = {};
  for (const [id, row] of Object.entries(saved.skillGrasp || {})) {
    if (!native.skill_quality[id]?.[row?.rare] || !Array.isArray(row.slot)) continue;
    skills[id] = {...row, slot:row.slot.filter(knack => Object.hasOwn(native.skill_Trick, knack))};
  }
  return {skillGrasp:skills, knackBag:(Array.isArray(saved.knackBag) ? saved.knackBag : []).filter(knack => Object.hasOwn(native.skill_Trick, knack))};
}

module.exports = { enabled, tables, publicGrasp };
