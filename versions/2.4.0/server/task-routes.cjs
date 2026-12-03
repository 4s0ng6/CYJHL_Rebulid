// These current tasknew entries finish through TaskModel.reqCircleFinishTaskData,
// not getFinishTaskAward. The first four also require server-generated targets
// before the ordinary acceptTask confirmation. Their settlement is not restored.
const T = require('./config/tables.json');
const circleTypes = Object.freeze({
  1000010: 5, 1000020: 6, 1000030: 7, 1000040: 8,
  1000080: 10, 1000090: 9, 1000100: 11, 1000110: 12, 1000120: 13,
});

function guard(method, p = {}) {
  if (method !== 'acceptTask' && method !== 'getFinishTaskAward') return null;
  const id = Number(p.taskID), task = T.tasknew[id];
  // Match the audited IDs and their original route together. Unrelated story,
  // school and rogue tasks are not rejected just because a number resembles a
  // ring-task type; content-update validation must audit any new route entries.
  if (!Object.hasOwn(circleTypes, id) || task?.Type !== circleTypes[id] || task.TaskType !== 3) return null;
  return {eRet: 0, localUnsupported: true, taskID: id,
    message: '此环任务的原结算规则尚未核实，暂不可接取或领取；已有任务进度保留'};
}

module.exports = {guard, circleTypes};
