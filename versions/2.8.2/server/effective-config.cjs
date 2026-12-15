// Version-owned additions are projected over immutable original configuration.
// Raw JSON remains the source-contract input; consumers use this shared view.
const original = require('./config/battle-config.json');
const extra = require('./config/skills-extra.json');
const definitions = require('../client/rules/five-school-data.js');
const grasp = definitions.createOverlay(original.tables, extra.text);
const artifacts = require('../client/rules/shengyuan-artifacts.js');
const overlay = artifacts.createOverlay(grasp.tables, grasp.texts, artifacts.VERSION, require('../client/rules/rule-composition.js'));
const tables = overlay.tables;
const native = artifacts.createOverlay(original.tables, extra.text);
const quality = {...extra.quality};
for (const [id, stages] of Object.entries(tables.skill_quality)) {
  if (stages !== original.tables.skill_quality[id]) quality[id] = stages;
}
module.exports = {
  definitions, tables,
  battleConfig: {...original, tables},
  nativeBattleConfig: {...original, tables:native.tables}, nativeTexts:native.texts,
  skillsExtra: {...extra, quality, tricks: tables.skill_Trick, text: overlay.texts},
};
