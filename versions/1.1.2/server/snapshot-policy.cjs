// Only currencies whose production/consumption have been audited belong here.
// This boundary covers client snapshots, not authorized server transactions.
const currencyOwnership = Object.freeze({
  8114: Object.freeze({ owner: 'inn', name: '客栈铜币', storage: 'itemObj' }),
  10784: Object.freeze({ owner: 'springSword', name: '水弹珠', storage: 'itemObj' }),
  10917: Object.freeze({ owner: 'lunarPalace', name: '星砂', storage: 'itemObj' }),
  10918: Object.freeze({ owner: 'lunarPalace', name: '普通骰子', storage: 'itemObj' }),
  10919: Object.freeze({ owner: 'lunarPalace', name: '蟾宫玉骰', storage: 'itemObj' }),
  10920: Object.freeze({ owner: 'lunarPalace', name: '神秘翻倍卡', storage: 'itemObj' }),
  10923: Object.freeze({ owner: 'koiActivity', name: '秋波鱼饵', storage: 'itemObj' }),
  10932: Object.freeze({ owner: 'activitySchedule', name: '南瓜火柴', storage: 'itemObj' }),
  10980: Object.freeze({ owner: 'activitySchedule', name: '摇铃绳', storage: 'itemObj' }),
  10981: Object.freeze({ owner: 'activitySchedule', name: '迎岁雪铃', storage: 'itemObj' }),
  10982: Object.freeze({ owner: 'activitySchedule', name: '摇铃槌', storage: 'itemObj' }),
});

const tasks = require('./config/tables.json').tasknew;
const taskID = value => Number.isSafeInteger(Number(value)) && Object.hasOwn(tasks, Number(value));
const finishedTask = value => taskID(value.split(',')[0]);
const taskLog = value => {
  const [kind, id] = value.split(',');
  return Number(kind) === 1 && taskID(id);
};

// Keep the server-owned entries in their existing order/multiplicity, while
// retaining local narrative entries between their incoming positions. A late
// TaskModel callback is normalized rather than rejected as a save conflict.
function retainOwned(current, incoming, owned) {
  const authoritative = current.filter(owned), result = [];
  let index = 0;
  for (const value of incoming) {
    if (!owned(value)) result.push(value);
    else if (index < authoritative.length) result.push(authoritative[index++]);
  }
  return result.concat(authoritative.slice(index));
}

function projectTasks(currentRole, snapshot) {
  // Do not let projection turn malformed request arrays into valid snapshots.
  // Other role fields are still checked by /local/save before this is called.
  for (const key of ['finishTaskObj', 'acceptTaskArray', 'acceptTaskOrder', 'taskLog']) {
    const values = snapshot[key];
    if (!Array.isArray(values) || values.length > 20000) throw Error('Invalid ' + key);
    const records = key === 'finishTaskObj' || key === 'taskLog';
    if (values.some(value => records
      ? typeof value !== 'string' || value.length > 256 || value.split(',').length !== 2 || value.split(',').some(part => !part.length)
      : !['number', 'string'].includes(typeof value) || !/^\d+$/.test(String(value)) || !Number.isSafeInteger(Number(value))))
      throw Error('Invalid ' + key);
  }
  // Native ordinary acceptance/completion is applied only after successful
  // RPC callbacks (TaskModel). L... and other non-tasknew story markers remain
  // local. Authorized school/clear_task/rebirth transactions bypass this
  // snapshot projection and can legitimately reset a task in the same life.
  const finishTaskObj = retainOwned(currentRole.finishTaskObj, snapshot.finishTaskObj, finishedTask);
  const acceptTaskArray = retainOwned(currentRole.acceptTaskArray, snapshot.acceptTaskArray, taskID);
  const logs = retainOwned(currentRole.taskLog, snapshot.taskLog, taskLog);
  // TaskModel.taskOrder is recent completed history too, not just acceptance.
  // Keep cosmetic reordering/hiding, but do not insert future known tasks.
  const ordered = new Set([
    ...currentRole.acceptTaskOrder, ...currentRole.acceptTaskArray,
    ...currentRole.finishTaskObj.map(value => value.split(',')[0]),
  ].map(Number));
  const acceptTaskOrder = snapshot.acceptTaskOrder.filter(value => !taskID(value) || ordered.has(Number(value)));
  return {finishTaskObj, acceptTaskArray, acceptTaskOrder, taskLog: logs};
}

function conflict(currentRole, snapshot) {
  if(require('./onhook.cjs').owner(currentRole))return {
    reload:true,revision:currentRole.revision,error:'当前挂机由服务端结算，请结束挂机后重新保存',
  };
  // atkBase is set by Create or an explicit admin edit, including a deliberate
  // zero. A world save must never replace it with an old or derived value.
  if (currentRole.baseValueAy && snapshot.baseValueAy?.[15] !== currentRole.baseValueAy[15])
    return {reload:true, revision:currentRole.revision, error:'基础攻击与角色存档不一致，请重新读档'};
  const growth=require('./skill-growth.cjs');
  for (const [id,row] of Object.entries(snapshot.skillMap || {})) {
    const current=currentRole.skillMap?.[id] || [0,0,1];
    // SkillTable.init maps a missing or zero brlv to one on login.
    if (row[2]!==current[2] && !(current[2]===0 && row[2]===1) ||
        growth.crosses(id,current,row[0]))
      return {reload:true,revision:currentRole.revision,error:'武学突破进度由服务端结算，请重新读档'};
  }
  for (const [id, policy] of Object.entries(currencyOwnership)) {
    const current = currentRole[policy.storage] || {};
    const incoming = snapshot[policy.storage] || {};
    // Native InventoryModel removes zero balances; absence and numeric zero
    // therefore represent the same balance. Do not coerce strings to numbers.
    const before = current[id] ?? 0, after = incoming[id] ?? 0;
    // Native inventory notifications parse integer IDs. A positive alternate
    // spelling must not become a second snapshot source for the same currency.
    const alias = Object.keys(incoming).some(key => key !== id && Number(key) === Number(id) && incoming[key] !== 0);
    if (before !== after || alias) return {
      reload: true,
      revision: currentRole.revision,
      error: policy.name + '余额已由服务端结算，请重新读档',
    };
  }
  return null;
}

module.exports = { currencyOwnership, conflict, projectTasks };
