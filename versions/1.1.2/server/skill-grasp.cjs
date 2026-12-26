const store = require('./store.cjs');
const T = require('./config/tables.json');
const policy = require('./grasp-policy.cjs');
const inventory = require('./gameplay-inventory.cjs');
const {baseSkill, validateSlots} = require('./skill-knack-rules.cjs');
const failed = message => ({eRet:2, message});
function response(id, extra = {}) {
  const role = store.get(), result = policy.publicGrasp(role.skillGrasp);
  return {eRet:1, skillGraspData:{[id]:result.skillGrasp[id]}, knackBag:result.knackBag,
    localModules:require('./module-settings.cjs').snapshot(), ...extra};
}
function validState(role) {
  const data = role.skillGrasp;
  return data === undefined || !!(data && !Array.isArray(data) &&
    data.skillGrasp && typeof data.skillGrasp === 'object' && !Array.isArray(data.skillGrasp) &&
    Array.isArray(data.knackBag) && data.knackBag.every(Number.isSafeInteger));
}
function rpc(method, p) {
  if (!['skillGrasp', 'changeSkillKnack'].includes(method)) return null;
  const B = policy.tables(), role = store.get(), id = Number(p.skillId), skill = T.skill[id];
  const data = role.skillGrasp?.skillGrasp?.[id];
  if (!skill || !role.skillMap[id] || !B.skill_quality[id] || !validState(role)) return {eRet:2};
  if (method === 'skillGrasp') {
    const rare = data?.rare || 0;
    if (p.localGraspID !== undefined || p.expectedQuality !== undefined)
      return failed('领悟规则已更新，请重新读档');
    if (!Number.isSafeInteger(rare) || rare < 0 || data && !validateSlots(role,id,data.slot,{partial:true})) return failed('当前领悟数据无效');
    const next = rare ? rare + 1 : skill.op_quality;
    const cfg = B.skill_quality[id][next], level = B.skill_quality_level[next]?.basics_level;
    if (!cfg || next > skill.ed_quality || !level) return {eRet:2};
    if (role.skillMap[id][0] < level || (role.skillMap[baseSkill(id)]?.[0] || 0) < level) return {eRet:2};
    const balance = inventory.count(role,9901);
    if (!Number.isSafeInteger(balance) || balance < 0 || !Number.isSafeInteger(cfg.item_value) || cfg.item_value < 0) return failed('开悟碎片数据无效');
    if (balance < cfg.item_value) return {eRet:7};
    store.update(r => {
      r.skillGrasp ||= {skillGrasp:{},knackBag:[]};
      inventory.change(r,9901,-cfg.item_value);
      const slot = [...(data?.slot || [])];
      // Some arts begin at quality 2: include the free quality-1 slot too.
      for (let q=rare ? next : 1;q<=next;q++) {
        const knack = B.skill_quality[id][q]?.knackid;
        if (knack && !slot.includes(knack)) {r.skillGrasp.knackBag.push(knack);slot.push(knack);}
      }
      r.skillGrasp.skillGrasp[id] = {rare:next,slot};
      require('./skill-catalog.cjs').unlock(r);
    });
  } else {
    const slots = p.knackIds;
    if (!validateSlots(role,id,slots)) return {eRet:11};
    if (JSON.stringify(slots) === JSON.stringify(data.slot)) return response(id);
    store.update(r => {r.skillGrasp.skillGrasp[id].slot = slots.slice();});
  }
  return response(id);
}
module.exports = {rpc,baseSkill};
