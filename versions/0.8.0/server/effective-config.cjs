// Version-owned additions are projected over immutable original configuration.
// Raw JSON remains the source-contract input; consumers use this shared view.
const original = require('./config/battle-config.json');
const extra = require('./config/skills-extra.json');
const definitions = require('../client/rules/five-school-data.js');
const grasp = definitions.createOverlay(original.tables, extra.text);
const artifacts = require('../client/rules/shengyuan-artifacts.js');
const nativeSchools = require('../client/rules/native-school-data.js');
const fourSchools = require('../client/rules/four-school-data.js');
const overlay = artifacts.createOverlay(grasp.tables, grasp.texts, artifacts.VERSION, require('../client/rules/rule-composition.js'));
const tables = overlay.tables;
const quality = {...extra.quality};
for (const school of definitions.schools) quality[school.id] = tables.skill_quality[school.id];
for (const id of [...nativeSchools.schools,...fourSchools.schools]) quality[id] = tables.skill_quality[id];
for (const s of require('../client/rules/final-grasp-data.js').schools) quality[s.id]=tables.skill_quality[s.id];
module.exports = {
  definitions, tables,
  battleConfig: {...original, tables},
  skillsExtra: {...extra, quality, tricks: tables.skill_Trick, text: overlay.texts},
};
