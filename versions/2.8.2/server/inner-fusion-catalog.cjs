// V0.3「内功拆分」。表列分已含本门折价。null 是已并入同门 :1 的旧 :2。
// 数组分值依次为未匹配、匹配。补强追加独立编号，视为本底。
const rows = [
  [1027, '冰心诀', [['技能-冰心护体', 3]], [['匹配流星6系数', [0, 3], 'group']]],
  [1028, '太极神功', [['提升内力', 4]]],
  [1029, '嗜血经', [['技能-嗜血（本门吸血）+残血加攻', [5, 8], 'blood']], [null]],
  [1030, '四海经', [['提升血量', 3]]],
  [1031, '百毒秘术', [['毒抗+毒吸血', [2.2, 6], 'poison'], null], [['技能-天绝地灭', [0, 4.5], 'poison'], ['技能-五蛊', 3]]],
  [1032, '扶桑忍术', [['近战吸内', 2]], [['影分身（滚木匹配）', [1, 2], 'shadow']]],
  [1033, '月华空灵诀', [['对男性增伤', 4]], [['匹配流星6系数', [0, 3], 'group']]],
  [1034, '易筋经', [['提升防御', 6]], [['技能-大狮吼功', 2]]],
  [1112, '吐纳法', []],
  [1113, '道天诀', [['提升修炼速度', 0]], [['匹配全真20系数', [0, 10], 'group']]],
  [1175, '混元功', [['匹配七伤20系数', [0, 7], 'group']], [['提升拳系数', 3]]],
  [1907, '玄天神功', [['提升毒驱散抗性', [0, 4], 'poison']], [['提升毒系数', [0, 2.5], 'poison']]],
  [1916, '金鳞功', [['提升防御', 4]], [['提升异常抵抗', 0.2]]],
  [1090, '炼神分心术', [['匹配武学20系数', [0, 7], 'group']], [['免疫手忙脚乱', 1], ['技能-分神诀', 2]]],
  [1114, '天蟾功', [['技能-天蟾真气', 7.5]], [['技能-天蟾冲撞', 3], ['近战中毒', 3]]],
  [1116, '真阳不灭功', [['回复内力', 4]], [['毒抗', 3], ['真阳护体', 3], ['匹配六阳系数', [0, 2.5], 'group']]],
  [1117, '洗髓经', [['穿透抗性+提升防御', 5], ['技能-脱胎换骨', 4]], [['技能-大号狮吼功+', 3], ['经脉提升', 3], ['匹配佛门系数', [0, 3], 'group']]],
  [1429, '暇玉真经', [], [], '文档未定义词条'],
  [1118, '宝玉真经', [['匹配武学20系数', [0, 7], 'group'], ['先手', 1.5]], [['技能-唯快不破+', 4]]],
  [1120, '太白经', [['提升剑系数', [0, 4.5], 'sword'], ['匹配唐诗20系数', [0, 7], 'group']], [['五随机buff', 5]]],
  [2418, '夺天经', [['二命', 5], ['神眷（含天罚）', 2.5]], [['缓伤', 2.5], ['技能-逆天改命', 2.5]]],
  [1122, '大乘无量功', [['十象之力', 9]]],
  [1124, '寒玉功', [['技能-移花接玉', 5], ['移除', 2.5]], [['减耗、驻颜', 1.5], ['受击重伤', 3.5], ['寒系数', [0, 6], 'cold']]],
  [1302, '无相神功', [['偷取技能', 8]], [['技能-无相截指', 2.5]]],
  [1119, '罗汉涅槃功', [['免控', 3], ['梵音减伤（开局及受击）、梵行', 4.5]], [['梵音穿透（开局及受击）', 3], ['技能-罗汉金身（仅获得罗汉金身buff）', 3]]],
  [1123, '玄渊宝典', [['匹配20系数', 7], ['特殊匹配额外效果', [0, 5], 'special']]],
  [1125, '玄溟秘术', [['近战受击抽内/封穴', 3.5], ['技能-鲸吸手', 2.5]], [['技能-摄灵大法', 4], ['匹配六阳系数', [0, 10], 'group']]],
  [1353, '玄渊宝典一重', [['匹配2系数', 0.8]]],
  [1354, '玄渊宝典二重', [['匹配4系数', 1.6]]],
  [1355, '玄渊宝典三重', [['匹配6系数', 2.4]]],
  [1356, '玄渊宝典四重', [['匹配8系数', 3.2], ['特殊匹配额外效果', [0, 4], 'special']]],
];

const enhancements = {
  1027: ['冰心护体持续10回合，抵消倍率+1，抵消比例+10%', 4],
  1028: ['最终直伤额外减内力/10，最终真伤额外减内力/25', 6],
  1029: ['开局获得不可驱散的嗜血，所有武学直伤均可吸血。嗜血时按残血加攻比例增加破甲', 5],
  1030: ['每次攻击附带血量/100的固定真伤', 4],
  1031: ['提升毒驱散抗性60%', [0, 4], 'poison'],
  1033: ['对男性额外破甲33', 5],
  1034: ['每回合额外减少穿透类状态2回合持续时间', 4],
  1113: ['不可偷学、不可舍弃。外来本底按1.5倍、普通词条按原分计分', -4],
  1175: ['提升20拳系数', 7],
  1907: ['毒吸血+50%，对方毒抗-30%', [0, 6.8], 'poison'],
  1916: ['提升40%异常抵抗', 4],
  1302: ['所有武学技能可偷学，偷学时四维均按自身最高值，偷学领悟视为精通全极', 4],
};
const arts = new Map(), traits = new Map(), legacyIds = new Set();
for (const [skillId, name, innate, optional = [], note] of rows) {
  const original = [...innate, ...optional];
  const legacy = original.map((_, i) => skillId + ':' + (i + 1));
  for (const id of legacy) legacyIds.add(id);
  const additions = enhancements[skillId] ? [enhancements[skillId]] :
    skillId === 1119 ? [['匹配佛门系数', [0, 3], 'group']] : [];
  const entries = [...original, ...additions].flatMap((definition, index) => {
    if (!definition) return [];
    const [label, points, condition] = definition;
    const [base, matched] = Array.isArray(points) ? points : [points, points];
    const added = index >= original.length;
    const trait = {id: skillId + ':' + (index + 1), name: label, skillId,
      native: index < innate.length || (added && !!enhancements[skillId]), base, matched, condition,
      locked: added && skillId === 1113};
    traits.set(trait.id, trait);
    return [trait];
  });
  arts.set(skillId, {skillId, name, traits: entries, note, legacy});
}
// Admin scores are decimal inputs. Sum their written decimal values before
// comparing to the cap, including values that JS serializes in scientific notation.
function decimal(value) {
  const [coefficient, exponent = '0'] = String(value).split('e');
  const [integer, fraction = ''] = coefficient.split('.');
  return {digits: BigInt(integer + fraction), scale: fraction.length - Number(exponent)};
}
function multiplyPoints(value, multiplier) {
  if (multiplier === 1) return value;
  const a = decimal(value), b = decimal(multiplier);
  return Number((a.digits * b.digits) + 'e' + -(a.scale + b.scale));
}
function sumPoints(values) {
  const parts = values.map(decimal);
  const scale = Math.max(0, ...parts.map(part => part.scale));
  const total = parts.reduce((sum, part) => sum + part.digits * 10n ** BigInt(scale - part.scale), 0n);
  return Number(total + 'e-' + scale);
}
module.exports = {arts, traits, legacyIds, sumPoints, multiplyPoints};
