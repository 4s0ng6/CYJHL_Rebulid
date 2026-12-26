'use strict';
// A role document (checkpoint, journal entry or backup.data.roles) has its
// own schema. Never dispatch on the APK number, game mode or backup envelope.
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const own = (v,key) => Object.hasOwn(v,key);
const core = ['skillMap','itemObj','PlayerEquip','equipments'];
function assertIdentity(key,role) {
  if (!/^[1-9]\d{0,9}$/.test(key) || !object(role) || String(role.roleID)!==key ||
      !Array.isArray(role.baseValueAy) || typeof role.baseValueAy[0]!=='string')
    throw Error('角色存档缺少身份信息，原档已保留');
}
function createSchema(steps) {
  const plan = steps.map(({to,name,upgrade},i) => {
    if (to!==i+2 || typeof name!=='string' || !name.trim() ||
        typeof upgrade!=='function' || Object.prototype.toString.call(upgrade)!=='[object Function]')
      throw Error('角色存档迁移必须从格式 1 开始，按顺序登记同步步骤');
    return Object.freeze({to,name,upgrade});
  });
  const current=1+plan.length;
  function version(record) {
    if (!object(record) || !object(record.roles)) throw Error('角色存档结构无效，原档已保留');
    if (own(record,'roleJournalSequence') &&
        (!Number.isSafeInteger(record.roleJournalSequence) || record.roleJournalSequence<0))
      throw Error('角色存档日志序号无效，原档已保留');
    // The existing unnumbered layout is format 1. A missing marker alone
    // never triggers a rewrite of every role.
    if (!own(record,'roleSchema')) return 1;
    const n=record.roleSchema;
    if (!Number.isSafeInteger(n) || n<1) throw Error('角色存档格式编号无效，原档已保留');
    if (n>current) throw Error('角色存档格式 '+n+' 高于本程序支持的格式 '+current+'，请更新程序，原档已保留');
    return n;
  }
  function describe(record) {
    const from=version(record);
    return {from,to:current,marked:own(record,'roleSchema'),steps:plan.slice(from-1).map(x=>x.name)};
  }
  function adapt(record) {
    const from=version(record);
    if (from===current) return own(record,'roleSchema') ? record : {...record,roleSchema:current};
    const roles=structuredClone(record.roles);
    for (const [key,role] of Object.entries(roles)) {
      assertIdentity(key,role);
      const initial=record.roles[key];
      for(let i=from-1;i<plan.length;i++) {
        const step=plan[i];
        let result;
        try { result=step.upgrade(role); }
        catch { throw Error('角色 #'+key+' 迁移到格式 '+step.to+' 失败，原档已保留'); }
        assertIdentity(key,role);
        if (result!==undefined || role.roleID!==initial.roleID || role.serverID!==initial.serverID ||
            role.baseValueAy[0]!==initial.baseValueAy[0] || role.revision!==initial.revision ||
            role.adminRevision!==initial.adminRevision || core.some(k=>own(initial,k)&&!object(role[k])))
          throw Error('角色 #'+key+' 迁移结果无效，原档已保留');
      }
    }
    return {...record,roles,roleSchema:current};
  }
  return Object.freeze({current,version,describe,adapt});
}

// Append immutable transitions here, one per actual storage layout change.
// Each {to:2, name:'...', upgrade(role){...}} edits a private draft in place.
const schema=createSchema([]);
module.exports=Object.freeze({...schema,createSchema});
