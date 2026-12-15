const {tables:B, skillsExtra:{text}} = require('../effective-config.cjs');
const {treasureSuits,suitCount} = require('../../client/rules/endless-cycle.js');

// All these items have real effects but zero weight in the original chest.
// Defensive utility arrives first, then special moves and sustained combos.
const additions = [
  {floor:1, weight:135, ids:[128,129]},
  {floor:6, weight:120, ids:[30,131,446,447,460,461,462]},
  {floor:12, weight:90, ids:[256,260,263,264,265,266,267,268,269,270,274,277,280]},
  {floor:12, weight:110, ids:[252,254,257]},
  {floor:24, weight:100, ids:[463,464,465]},
];
const drops = new Map(additions.flatMap(group => group.ids.map(id => [id,group])));
const suits = new Map(Object.values(B.rogue_suit).map(row => [row.id,{
  id:row.id, name:text[row.name], description:text[row.description], members:[],
}]));
for (const row of Object.values(B.rogue_item)) if (row.suit) suits.get(row.suit).members.push(row.id);
const byItem = new Map([...suits.values(), ...treasureSuits].flatMap(suit =>
  suit.members.map(id => [id,suit])));
byItem.delete(25);
for (let id=37;id<=40;id++) byItem.set(id,suits.get(10));

function treasureName(name) {
  return '【宝物】'+name.replace(/^(?:【宝物】)+/,'');
}

function describe(card, owned) {
  // Existing runs can have an unprefixed special card frozen in a chest
  // or on a shelf. Normalize only the projection, never reroll that offer.
  if ((card.kind==='treasure' || card.kind==='path') && card.name)
    card={...card,name:treasureName(card.name)};
  const suit = card.kind === 'treasure' && byItem.get(card.id);
  if (!suit) return card;
  const count = suit.id===10 ? suit.members.filter(id=>require('./paths.cjs').own(owned,id)).length : suitCount(suit,owned);
  const description = !suit.tiers ? suit.description : suit.tiers.length === 1 ? suit.tiers[0].description :
    suit.tiers.map(t => t.count+'件 '+t.description).join('　');
  const progress = {id:suit.id, name:suit.name, description, owned:count, total:suit.members.length};
  if (suit.tiers) {
    progress.missing = suit.members.filter(id => !(owned[id] > 0))
      .map(id => treasureName(text[B.rogue_item[id].name]));
    progress.activates = !(owned[card.id] > 0) && suit.tiers.some(t => t.count === count+1);
  }
  return {...card, suit:progress};
}

function validate(configs) {
  const {tables,properties} = configs['battle-config.json'];
  const texts = configs['skills-extra.json'].text;
  const paths=require('./paths.cjs');
  if (tables.rogue_item[25].buff!=='9,2,-30' || paths.entries.size!==93 || paths.recipes.length!==30)
    throw Error('无尽进阶图鉴或花言巧语配置变化');
  for (const suit of paths.sets) for (const [id,items] of suit.variants) {
    const original=id>9600000 ? treasureSuits.find(s=>s.id===id)?.members :
      Object.values(tables.rogue_item).filter(r=>r.suit===id).map(r=>r.id);
    if (original?.join()!==items.join()) throw Error('无尽进阶路线成员变化 '+id);
  }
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
  const used = new Set(), members = new Set();
  for (const suit of treasureSuits) {
    if (used.has(suit.id) || tables.rogue_suit[suit.id] || suit.tiers.at(-1)?.count !== suit.members.length ||
        !suit.tiers.every((tier,i) => tier.count > (suit.tiers[i-1]?.count ?? 1) &&
          tier.bonuses.every(([id,n]) => tables.setattributes[id] && Number.isSafeInteger(n))))
      throw Error('无尽轮回的组合宝物或属性编号需复核 '+suit.id);
    used.add(suit.id);
    for (const [i,id] of suit.members.entries()) {
      const row = tables.rogue_item[id];
      if (members.has(id) || !row || row.suit !== 0 || row.available !== 0 || row.invisible ||
          !texts[row.name] || !texts[row.description] || (!drops.has(id) &&
          (!row.floor.split('|').includes('1,400') || row.rare !== i+1 ||
            !row.buff.split('|').includes([20,suit.tiers[0].bonuses[0][0],5*(i+1)].join(',')))))
        throw Error('无尽轮回套装的成员来源或系数需复核 '+id);
      members.add(id);
    }
  }
  for (const [id,op,buff,effect] of [[252,3,2504,144],[254,3,2441,144],[257,3,2444,144],
    [463,6,5060,262],[464,6,5061,263],[465,3,5062,48]]) {
    if (tables.rogue_item[id].buff !== op+','+buff || tables.buff[buff]?.Effect !== effect)
      throw Error('无尽轮回吸气和破阵宝物状态需复核 '+id);
  }
}
module.exports = {drops,byItem,describe,validate,treasureName};
