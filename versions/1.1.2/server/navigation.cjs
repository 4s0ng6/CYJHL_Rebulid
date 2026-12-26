const entrance = require('./config/constants.json')[504];
const done = (rows, id) => rows.some(entry => String(entry).startsWith(id + ','));

// A legacy run needs the entrance in the client's task view. The saved quest
// ledger stays authoritative when that view comes back in a client snapshot.
function visibleTasks(role) {
  const rows = role.finishTaskObj || [];
  if (role.creationVersion || !(role.profile || role.rogueRun || role.rogueUnlockedLevels?.length)
      || done(rows, entrance)) return rows;
  return [...rows, entrance + ',0'];
}

function migrate(role) {
  let changed = false;
  const old = role.finishTaskObj;
  if (old && !Array.isArray(old)) {
    if (typeof old !== 'object' || Object.values(old).some(choice => !Number.isSafeInteger(Number(choice))))
      throw Error('无法识别旧任务记录，已保留原数据');
    role.finishTaskObj = Object.entries(old).map(([id, choice]) => id + ',' + Number(choice));
    changed = true;
  }
  // A missing navigation marker alone does not establish ownership of map passes.
  const rows = role.finishTaskObj || [];
  if (done(rows, 216490) && !done(rows, 216500) && !(role.itemObj?.[10294] >= 1)) {
    role.itemObj ||= {};
    role.itemObj[10294] = 1;
    changed = true;
  }
  // BrushNpcModel also needs the event that removed the four refinery guards.
  if (!role.creationVersion && done(rows, 217210) && !role.PlayerTaskTimeObj?.[217210]) {
    role.PlayerTaskTimeObj ||= {};
    role.PlayerTaskTimeObj[217210] = [1, 2];
    changed = true;
  }
  return changed;
}

module.exports = {migrate, visibleTasks};
