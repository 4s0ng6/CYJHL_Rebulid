// Standalone uses one native configuration for exploration, combat and replay.
const battleConfig = require('./config/battle-config.json');
const skillsExtra = require('./config/skills-extra.json');
module.exports = {battleConfig, tables:battleConfig.tables, skillsExtra,
  nativeBattleConfig:battleConfig, nativeTexts:skillsExtra.text};
