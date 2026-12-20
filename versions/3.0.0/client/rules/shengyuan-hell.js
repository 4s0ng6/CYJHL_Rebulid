// Keep native copy 4 and its scene IDs. Difficulty belongs to the team, never
// to the NPC table shared by ordinary Shengyuan, story battles and replays.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./cycle-data.js'));
  else root.MapleShengyuanHell = factory(root.MapleCycleData);
})(globalThis, function (cycle) {
  'use strict';
  const {basicSkillAttribute} = cycle;
  const calculationVersion = 'shengyuan-hell-v5';
  const copyType = 4, lobby = 40037, entranceNpc = 10494, level = 600, evaluation = 60061;
  const title = '圣渊·地狱';
  // Suggested build per player, independent of the martial entry check.
  const recommended = Object.freeze({psych:1930000, penetration:7, defense:8, degree:4});
  // Destination of the native 40039:40038 portal, without the sea encounter.
  const sea = 40038, landing = Object.freeze({map:40039, x:937, y:600});
  const island = Object.freeze({map:40045, x:600, y:600});
  // Keep the elite story's original, non-combat task IDs and conditions.
  // Trigger them at the destination instead of the retired sea map.
  function shoreTrigger(scene,object,hell) {
    if (object.type !== 'trigger') return object;
    if (scene === landing.map && object.name === sea+':'+landing.map) {
      if (hell) return null;
      return portal(object,scene,island);
    }
    if (scene === island.map && object.name === sea+':'+island.map)
      return portal(object,scene,landing);
    if (!hell && scene === landing.map && object.name === '722360')
      return {...object,name:'722350:722360'};
    if (!hell && scene === island.map && object.name === '722230:722300')
      return {...object,name:'722220:722290:722560:722230:722300'};
    return object;
  }
  function portal(object,scene,to) {
    return {...object,name:to.map+':'+scene,properties:{...object.properties,x:String(to.x),y:String(to.y)}};
  }
  // Map followed by its valid boss IDs. The two walker fights share a gate.
  const encounters = Object.freeze([
    [landing.map,13017], [40040,13020,13064],
    [40042,13022], [40043,13032], [40044,13050],
  ].map(Object.freeze));
  const progress = killed => encounters.filter(([, ...ids]) => ids.some(id => killed.includes(id))).length;
  const eligible = value => Number.isSafeInteger(value) && value >= level;
  const baseLevels = Object.freeze([350, 400, 450]);
  const skills = ['jineng', 'qinggong', 'neigong'];
  const stats = ['Attack', 'Hit', 'Miss', 'Defense', 'BreakDef', 'InterDamRes'];
  // Only gatekeepers get these flat attribute increases. Hit scales the
  // level-600 base before agility, equipment and native passives apply.
  const guard = {hit:46, bonus:{bili:24, shenfa:5, gengu:12, wuxing:12, BreakDef:36}};
  const couple = {hit:45, bonus:{bili:24, shenfa:5, gengu:12, wuxing:12, BreakDef:36}};
  const ascetic = {hit:46, bonus:{bili:32, shenfa:8, gengu:18, wuxing:18, BreakDef:50}};
  // HP and damage are percentages. Defense is a flat increase.
  const adjustments = new Map();
  for (const [ids, hp, damage, defense = 0, build] of [
    [[13017,13018],1530,390,24,guard],
    [[13020,13021],1295,390,19,guard],
    [[13064,13065],1690,510,19,guard],   // angry walkers
    [[13066],1750,430,19,guard],
    [[13022,13023,13024,13025,13026,13027,13028,13029,13030,13031],1075,265,21,guard],
    [[13032,13033,13036,13037],2260,295,19,couple],
    [[13050],7450,665,44,ascetic],
    // Optional solo encounters use their native formations of 4, 2 or 1.
    [[13816,13817,13818,13819,13820,13823,13824,13825,13826],140,250],
    [[13821,13822],210,400],
    [[13827,13828],550,920],
  ]) for (const id of ids) adjustments.set(id,{hp,damage,defense,build});

  // The couple have level-450 attributes and level-400 skills. Use exp to
  // identify the row, including lower-level clones.
  function npcData(npc, levels) {
    const base = baseLevels.map(id => levels[id]).find(row => row.exp === npc.exp);
    if (!base) throw Error('圣渊属性基准未登记 ' + npc.NpcID);
    const target = levels[level];
    const result = {exp:target.exp, MP:target.MP, HP:target.HP};
    for (const field of stats) result[field] = Math.floor(npc[field] * target[field] / base[field]);
    // The iron servant and the poison source have scripted durability.
    if (npc.NpcID === 13019 || npc.NpcID === 13034) result.HP = npc.HP;
    if (npc.NpcID === 13019) result.Defense = npc.Defense;
    const growth = basicSkillAttribute(level) - basicSkillAttribute(base.Level);
    for (const field of ['bili', 'shenfa', 'gengu', 'wuxing']) result[field] = npc[field] + growth;
    for (const field of skills) {
      const [id, original] = npc[field];
      result[field] = [id, npc.NpcID === 13036 && field === 'neigong' ? original : level];
    }
    if (npc.excess && npc.excess !== '0') {
      result.excess = npc.excess.split('|').map(part => {
        const [type, id] = part.split(',');
        return [type, id, level].join(',');
      }).join('|');
    }
    const adjustment = adjustments.get(npc.NpcID);
    if (adjustment) {
      result.HardModel = [adjustment.hp - 100, adjustment.damage - 100];
      if (adjustment.build) {
        const {hit, bonus} = adjustment.build;
        result.Hit = Math.floor(result.Hit * hit / 100);
        result.Defense += adjustment.defense;
        for (const [key, points] of Object.entries(bonus)) result[key] += points;
      }
    }
    return result;
  }
  return Object.freeze({calculationVersion, copyType, lobby, entranceNpc, level, evaluation,
    title, recommended, sea, landing, island, shoreTrigger, encounters, progress, eligible, baseLevels, npcData});
});
