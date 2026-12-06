'use strict';

const {randomInt} = require('node:crypto');
const tables = require('./config/battle-config.json').tables;
const text = require('./config/skills-extra.json').text;
const {appearanceGrade, setAppearanceGrade} = require('./role-appearance.cjs');
const names = Object.values(tables.RandomName);
// The original career skins specify matching wig and clothing item IDs.
// Some seasons repeat a pair. Give each distinct outfit one entry in the draw.
const outfits = [...new Map(Object.values(tables.rogue_career)
  .map(({skin}) => [skin.join(','), skin])).values()];

function apply(role, challenger) {
  const b = role.baseValueAy;
  const surname = names[randomInt(names.length)].surname;
  const given = names[randomInt(names.length)][b[3] === 0 ? 'man' : 'woman'];
  b[1] = text[surname] + text[given];
  b[20] = 23;
  b[36] = 0;
  role.youngTimes = 0;
  setAppearanceGrade(role, Math.min(appearanceGrade(challenger), 3));
  for (const id of outfits[randomInt(outfits.length)]) {
    role.equipments[tables.item[id].EquipType] = id;
    role.PlayerEquip[id] = [1, 1, 0];
  }
}

module.exports = {apply};
