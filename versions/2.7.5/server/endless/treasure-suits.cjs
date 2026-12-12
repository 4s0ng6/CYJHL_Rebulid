const {tables:B, skillsExtra:{text}} = require('../effective-config.cjs');
const {treasureSuits} = require('../../client/rules/endless-cycle.js');

// All these items have real effects but zero weight in the original chest.
// Defensive utility arrives first, then special moves and sustained combos.
const additions = [
  {floor:1, weight:135, ids:[128,129]},
  {floor:6, weight:120, ids:[30,131,446,447,460,461,462]},
  {floor:12, weight:90, ids:[256,260,263,264,265,266,267,268,269,270,274,277,280]},
];
const drops = new Map(additions.flatMap(group => group.ids.map(id => [id,group])));
const suits = new Map(Object.values(B.rogue_suit).map(row => [row.id,{
  id:row.id, name:text[row.name], description:text[row.description], members:[],
}]));
for (const row of Object.values(B.rogue_item)) if (row.suit) suits.get(row.suit).members.push(row.id);
const byItem = new Map([...suits.values(), ...treasureSuits].flatMap(suit =>
  suit.members.map(id => [id,suit])));

function describe(card, owned) {
  const suit = card.kind === 'treasure' && byItem.get(card.id);
  if (!suit) return card;
  return {...card, suit:{id:suit.id, name:suit.name, description:suit.description,
    owned:suit.members.filter(id => owned[id] > 0).length, total:suit.members.length}};
}

function validate(configs) {
  const {tables,properties} = configs['battle-config.json'];
  const texts = configs['skills-extra.json'].text;
  for (const id of drops.keys()) {
    const row = tables.rogue_item[id];
    if (!row || row.available !== 0 || row.invisible || row.floor !== '0' || row.eff_career !== '0' ||
        !row.buff || row.buff === '0' || !texts[row.name] || !texts[row.description])
      throw Error('无尽轮回新增宝物的原始来源已变化 '+id);
  }
  for (const id of [9,11,12,13,14,15,16]) {
    const native = tables.rogue_suit[id], members = properties.rogueItemSuitTypeMap?.[id];
    const rows = Object.values(tables.rogue_item).filter(row => row.suit === id);
    if (!native?.attribute || !texts[native.description] || !rows.length || !Array.isArray(members) ||
        rows.length !== members.length || !rows.every(row => members.includes(String(row.id)) &&
          (drops.has(row.id) || row.floor !== '0')))
      throw Error('无尽轮回的原版套装或成员索引需复核 '+id);
  }
  for (const suit of treasureSuits) {
    if (tables.rogue_suit[suit.id] || !suit.members.every(id => drops.has(id) && tables.rogue_item[id]?.suit === 0) ||
        !suit.bonuses.every(([id]) => tables.setattributes[id]))
      throw Error('无尽轮回的组合宝物或属性编号需复核 '+suit.id);
  }
}
module.exports = {drops,byItem,describe,validate};
