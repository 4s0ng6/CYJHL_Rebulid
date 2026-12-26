// Never mutate the raw configuration. Only the local build includes the patch.
const original = require('./config/battle-config.json');
const extra = require('./config/skills-extra.json');
const {patch} = require('./edition.cjs');
const overlay = patch?.createOverlay(original.tables, extra.text);
const tables = overlay?.tables ?? original.tables;
const quality = {...extra.quality};
for (const [id, stages] of Object.entries(tables.skill_quality)) {
  if (stages !== original.tables.skill_quality[id]) quality[id] = stages;
}
module.exports = {
  patch, definitions:patch?.definitions, tables,
  battleConfig:overlay ? {...original, tables} : original,
  nativeBattleConfig:original, nativeTexts:extra.text,
  skillsExtra:overlay ? {...extra, quality, tricks:tables.skill_Trick, text:overlay.texts} : extra,
};
