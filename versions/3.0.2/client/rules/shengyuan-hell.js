// Keep native copy 4 and its scene IDs. Difficulty belongs to the team, never
// to the NPC table shared by ordinary Shengyuan, story battles and replays.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./cycle-data.js'));
  else root.MapleShengyuanHell = factory(root.MapleCycleData);
})(globalThis, function (cycle) {
  'use strict';
  const {basicSkillAttribute} = cycle;
  const calculationVersion = 'shengyuan-hell-v11';
  const maxPenetration = 140;
  const copyType = 4, lobby = 40037, entranceNpc = 10494, level = 600, evaluation = 60061;
  const title = '圣渊·地狱';
  // Suggested build per player, independent of the martial entry check.
  const recommended = Object.freeze({psych:10378560, penetration:9, defense:9, degree:4});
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
  // Add the five entries to each NPC's level-600 projection in this order:
  // 臂力、身法、根骨、悟性、破防. Adjust base hit separately from agility.
  function build(hit, bili, shenfa, gengu, wuxing, BreakDef) {
    return {hit, bonus:{bili,shenfa,gengu,wuxing,BreakDef}};
  }
  const support = build(46,24,5,12,12,36);
  const purple = build(39,25,71,44,60,16);
  const claw = build(40,35,58,55,67,16);
  const dragon = build(40,76,67,81,60,24);
  const tiger = build(41,78,48,98,58,24);
  const automaton = build(42,50,44,77,42,22);
  const gold = build(41,82,50,91,73,50);
  const fire = build(38,68,82,69,90,50);
  const earth = build(42,82,43,101,70,50);
  const wood = build(37,61,91,63,98,50);
  const water = build(39,56,76,80,97,50);
  const chief = build(40,131,89,137,115,60);
  const wife = build(38,121,100,110,135,58);
  const ascetic = build(40,107,70,114,107,60);
  // Every slot belongs to its native parent. An art with no original
  // skill_quality row (including 六极指法) fights without any tricks.
  const reserve = (school, moves, tricks = [], weapon) => ({school,moves,tricks,weapon});
  const prairie = [10334,10344,10339]; // 抅掤枪、丹凤朝阳、烈火焚心, no +30 penetration
  const snow = [10203,10208,10213];
  const loadouts = new Map();
  for (const [ids, school, tricks, ai, ...arts] of [
    [[13017],1239,[11973,11978,11988],[276,404],reserve(1322,[1324],[10394,10399,10414])], // 游龙、天女
    [[13018],1091,[11888,11898,11903],[682,420],reserve(1086,[2081,1129])], // 太阴、断情
    [[13020,13064],2559,[],[291],reserve(1412,[1414,1413],prairie)], // 战神、燎原
    [[13021,13065],1800,[],[304,301,503,499],reserve(1104,[1153],[11150,11155,11165])], // 如意、八卦
    [[13022],1105,[10299,10304,10294],[305,310,515],reserve(1236,[1253],[12137,12142,12147])], // 霸王、夜叉
    [[13023],1618,[11265,11275,11280],[691],reserve(1983,[1984,1985])], // 龙骨、梵音
    [[13024],1489,[11792,11802,11807],[330,533],reserve(2083,[2084,2085])], // 血魔、十字刀
    [[13025],1270,[10495,10500,10510],[334,337,342,343],reserve(1092,[1136,1135])], // 小李、惊鸿
    [[13026],1097,[11513,11523,11528],[344,348,352,353],reserve(1099,[1147,1748])], // 真武、九天
    [[13032],1402,[12325,12340,12345],[369],reserve(1087,[1931,1130])], // 真龙、六极
    [[13033],1269,[12237,12242,12247],[414,416],reserve(1492,[1493,2039],[10878,10888,10898])],
    // The ascetic's original challenge schools, with weapons from the
    // same set as his 金刚月牙铲. Keep 明王 for ordinary fist turns.
    [[13050],1412,prairie,[177,103,510,491,493],
      reserve(1423,[1416,1426],[12075,12080,12085]),reserve(1085,[1128]),
      reserve(1017,[1068,1886],[10278,10283,10288]),
      reserve(1100,[1149],snow,6583),reserve(1265,[1399,1266],[10659,10664,10669],6582),
      reserve(1239,[1256],[11968,11973,11983],6585),reserve(1268,[1273,1274],[],6586)],
    // Only these two 霸刀 groups are unchanged in both editions.
    [[13066],2083,[],[],reserve(1489,[1491],[11792,11802,11807]),reserve(1267,[1272,1271],[11837,11847])],
  ]) for (const id of ids) loadouts.set(id,{school,tricks,ai,arts});
  const bossIDs = Object.freeze([...loadouts.keys()]);
  const flags = Object.freeze([13027,13028,13029,13030,13031]);
  const helpers = Object.freeze([13019,...flags,13034]);
  // HP and damage are percentages. Defense is a flat increase.
  const adjustments = new Map();
  for (const [ids, hp, damage, defense = 0, build] of [
    [[13017],1600,270,24,purple],
    [[13018],1600,270,24,claw],
    // A full-party volley can land on the arrival round before the
    // summons enter initiative. Give them enough HP for that first volley.
    [[13019],850,140,8,support],
    [[13020],1700,290,19,dragon],
    [[13021],1700,290,19,tiger],
    [[13064],1800,360,19,dragon],
    [[13065],1800,360,19,tiger],
    [[13066],1870,315,19,automaton],
    [[13022],1100,195,21,gold],
    [[13023],1100,195,21,fire],
    [[13024],1100,195,21,earth],
    [[13025],1100,195,21,wood],
    [[13026],1100,195,21,water],
    [flags,965,100,12,support],
    [[13032],2550,220,19,chief],
    [[13033],2550,220,19,wife],
    [[13034],1460,100,12,support],
    [[13050],7550,450,44,ascetic],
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
    // Make the two original invulnerable supports destructible.
    if ([13019,13034].includes(npc.NpcID)) result.Defense = target.Defense;
    const growth = basicSkillAttribute(level) - basicSkillAttribute(base.Level);
    for (const field of ['bili', 'shenfa', 'gengu', 'wuxing']) result[field] = npc[field] + growth;
    for (const field of skills) result[field] = [npc[field][0], level];
    if (npc.NpcID === 13034) {
      result.neigong = [8,level];
      result.gengu = npc.bili + growth; // replace the 99999 sentinel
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
        result.HP = Math.floor(target.HP * 120 / 100);
        const kit = loadouts.get(npc.NpcID);
        if (kit) {
          result.jineng = [kit.school, level];
          result.jineng_trick = kit.tricks.slice();
          result.excess_trick = kit.arts.flatMap(art => art.tricks);
          result.AI = kit.ai.slice();
          result.shengyuanGuard = {reduction:10, previousSchool:npc.jineng[0],
            arts:kit.arts.map(({school,moves,weapon})=>({school,moves:moves.slice(),...(weapon?{weapon}:{})}))};
          if (adjustment.build === claw || adjustment.build === wife) result.qinggong = [1110,level];
          if (npc.NpcID === 13022) result.shengyuanGuard.returnSpear = {power:85, hpCap:60};
          if (npc.NpcID === 13032 || npc.NpcID === 13033) result.shengyuanGuard.roundHealBps = 190;
          // Preserve the original disarmed stance. The other schools
          // must not be auto-equipped on entry.
          if (npc.NpcID === 13050) {
            result.excess = '4,1085,' + level;
            result.shengyuanGuard.studied = [1034]; // 易筋经 is a prerequisite for 千斤坠
          }
        } else {
          // Scripted supports get no extra reduction, tricks or random skills.
          result.AI = [];
          result.shengyuanGuard = {reduction:0,previousSchool:npc.jineng[0],arts:[]};
        }
        const {hit, bonus} = adjustment.build;
        result.Hit = Math.floor(result.Hit * hit / 100);
        result.Defense += adjustment.defense;
        for (const [key, points] of Object.entries(bonus)) result[key] += points;
        result.BreakDef = Math.min(result.BreakDef, maxPenetration);
      }
    }
    return result;
  }
  return Object.freeze({calculationVersion, copyType, lobby, entranceNpc, level, evaluation,
    title, recommended, bossIDs, flags, helpers, maxPenetration, sea, landing, island, shoreTrigger, encounters, progress, eligible, baseLevels, npcData});
});
