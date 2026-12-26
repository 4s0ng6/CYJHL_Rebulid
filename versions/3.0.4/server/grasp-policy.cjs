const settings = require('./module-settings.cjs');
const config = require('./effective-config.cjs');
const native = config.nativeBattleConfig.tables;

const enabled = () => settings.get().graspModification;
const texts = () => enabled() ? config.skillsExtra.text : config.nativeTexts;
const patch = () => enabled() ? config.patch : null;
const tables = () => enabled() ? config.tables : native;
const replay = () => patch()?.replay ?? require('../client/rules/combat-base.js');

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

module.exports = { enabled, patch, tables, texts, replay, publicGrasp };
