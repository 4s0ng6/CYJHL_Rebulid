const store = require('./store.cjs');
const T = require('./config/tables.json');
const policy = require('./grasp-policy.cjs');
const inventory = require('./gameplay-inventory.cjs');
const {baseSkill, school, validateSlots, grantInitial} = require('./skill-knack-rules.cjs');
const failed = message => ({eRet:2, message});
function response(id, extra = {}) {
  const role = store.get(), result = policy.publicGrasp(role.skillGrasp);
  return {eRet:1, skillGraspData:{[id]:result.skillGrasp[id]}, knackBag:result.knackBag,
    innerFusion:require('./inner-fusion.cjs').battleProjection(role), localModules:require('./module-settings.cjs').snapshot(), ...extra};
}
function validState(role) {
  const data = role.skillGrasp;
  return data === undefined || !!(data && !Array.isArray(data) &&
    data.skillGrasp && typeof data.skillGrasp === 'object' && !Array.isArray(data.skillGrasp) &&
    Array.isArray(data.knackBag) && data.knackBag.every(Number.isSafeInteger));
}
function receipts(role) {
  const saved = role.fiveSchoolGraspReceipts;
  if (saved === undefined) return {version:1, entries:[]};
  if (!saved || saved.version !== 1 || !Array.isArray(saved.entries) || saved.entries.length > 128 ||
      saved.entries.some(row => !row || typeof row.id !== 'string' ||
        !Number.isSafeInteger(row.skillID) || !Number.isSafeInteger(row.lifeEpoch) ||
        !Number.isSafeInteger(row.from) || !Number.isSafeInteger(row.to)))
    throw Error('开悟操作记录格式不支持，原记录已保留');
  return saved;
}

function rpc(method, p) {
  if (!['skillGrasp', 'changeSkillKnack'].includes(method)) return null;
  const B = policy.tables(), role = store.get(), id = Number(p.skillId), skill = T.skill[id];
  const data = role.skillGrasp?.skillGrasp?.[id];
  if (!skill || !role.skillMap[id] || !B.skill_quality[id] || !validState(role)) return {eRet:2};
  if (method === 'skillGrasp') {
    const rare = data?.rare || 0;
    const custom = school(id), epoch = role.lifeEpoch || 0;
    // A retry sent under the modified rules must never turn into a second
    // purchase through the native handler after the administrator toggles it.
    if (!policy.enabled() && (p.localGraspID !== undefined || p.expectedQuality !== undefined))
      return failed('领悟规则已更新，请重新读档');
    if (!Number.isSafeInteger(rare) || rare < 0 || data && !validateSlots(role,id,data.slot,{partial:true})) return failed('当前领悟数据无效');
    if (custom) {
      if (!Number.isSafeInteger(p.expectedQuality) || p.expectedQuality < 0 ||
          typeof p.localGraspID !== 'string' || !/^[A-Za-z0-9_-]{8,128}$/.test(p.localGraspID))
        return failed('请使用配套客户端开悟');
      const saved = receipts(role), previous = saved.entries.find(row => row.id === p.localGraspID);
      if (previous) {
        if (previous.skillID !== id || previous.lifeEpoch !== epoch || previous.from !== p.expectedQuality || rare < previous.to)
          return failed('开悟请求已失效，请重新读档');
        return response(id,{localGraspID:p.localGraspID,already:true});
      }
      if (p.expectedQuality !== rare) return failed('领悟阶数已变化，请重新读档');
    }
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
      if (custom) {
        r.skillGrasp.skillGrasp[id] = grantInitial(r,id,rare,next);
        const ledger = receipts(r);
        ledger.entries.push({id:p.localGraspID,skillID:id,lifeEpoch:epoch,from:rare,to:next});
        if (ledger.entries.length > 128) ledger.entries.splice(0,ledger.entries.length-128);
        r.fiveSchoolGraspReceipts = ledger;
      } else {
        const slot = [...(data?.slot || [])];
        // Some arts begin at quality 2: include the free quality-1 slot too.
        for (let q=rare ? next : 1;q<=next;q++) {
          const knack = B.skill_quality[id][q]?.knackid;
          if (knack && !slot.includes(knack)) {r.skillGrasp.knackBag.push(knack);slot.push(knack);}
        }
        r.skillGrasp.skillGrasp[id] = {rare:next,slot};
      }
      require('./skill-catalog.cjs').unlock(r);
    });
  } else {
    const slots = p.knackIds;
    if (!validateSlots(role,id,slots)) return {eRet:11};
    if (JSON.stringify(slots) === JSON.stringify(data.slot)) return response(id);
    store.update(r => {r.skillGrasp.skillGrasp[id].slot = slots.slice();});
  }
  return response(id,school(id)&&method==='skillGrasp'?{localGraspID:p.localGraspID}:{});
}
module.exports = {rpc,baseSkill};
