'use strict';
const B = require('./config/battle-config.json').tables;
const C = require('./config/constants.json');
const maximum = Math.min(C[41],Object.keys(B.level).length);

// SkillModel.isSkillReplaced follows the whole chain, including missing tiers.
function replaced(skill, skills, learned) {
  const seen = new Set();
  while (skill.Replace) {
    const id = skill.Replace;
    if (seen.has(id) || !skills[id]) throw Error('武学替代关系无效');
    if (learned[id]?.[0] > 0) return true;
    seen.add(id);
    skill = skills[id];
  }
  return false;
}

// The original ConsultUI exempts literacy. SkillUpgradeModel excludes
// ultimate skills and literacy from the list of selectable breakthroughs.
function required(id,lv,broken) {
  const skill = B.skill[id];
  return !!skill && skill.Type !== 1 && skill.Type1 !== 3 &&
    (B.level[lv]?.NeedBreak === 1 && broken < lv || lv >= 99 && lv > broken + 10);
}

function crosses(id,current,target) {
  if (target <= current[0]) return false;
  if (target > maximum) return true;
  for (let lv = Math.max(1,current[0]);lv < target;lv++)
    if (required(id,lv,current[2])) return true;
  return false;
}

function limit(role,id,entity) {
  const skill = B.skill[id];
  if (!skill) return 0;
  if (skill.Type1 === 1 || skill.Type === 1) return maximum;
  const base = {2:7,3:8,4:1,5:2,6:3,7:4,8:5,9:6}[skill.Type];
  const perception = (entity || require('./battle-runtime.cjs').player(role)).perception.getRawValue();
  return Math.min(maximum,Math.floor((role.skillMap[base]?.[0] || 0) + perception/C[34]));
}

module.exports = {maximum,replaced,required,crosses,limit};
