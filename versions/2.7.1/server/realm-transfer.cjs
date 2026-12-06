// Validate the complete move before either credentials or the role is committed.
const store = require('./store.cjs'), realms = require('./realms.cjs');
function prepare(user, mappings, targetID) {
  const sourceID = realms.current(), destinationID = realms.id(targetID);
  realms.withServer(destinationID, () => {});
  if (!user || user.removed) throw Error('账号不存在或已移除');
  if (sourceID === destinationID) throw Error('目标区服必须与当前服不同');
  const roleID = mappings[sourceID];
  if (!roleID) throw Error('账号尚未在当前服建立角色');
  if (mappings[destinationID]) throw Error('目标区服已有角色，不能覆盖；原数据保持不变');
  const role = store.withRole(roleID, () => store.get());
  if (role.baseValueAy[0] !== user.account) throw Error('账号与角色映射不匹配');
  if (store.globalList().some(row => row.serverID === destinationID && row.account === user.account))
    throw Error('目标服存在未关联角色，请先核对存档');
  if (require('./teams.cjs').teamOf(roleID) || require('./pvp.cjs').rooms.has(roleID) || role.instanceRun)
    throw Error('请先结束组队、副本或实时对战，再转移角色');
  return {roleID, sourceID, destinationID};
}
function move(role, destinationID) {
  const next = structuredClone(role);
  next.serverID = destinationID;
  next.revision = (next.revision || 0) + 1;
  next.adminRevision = (next.adminRevision || 0) + 1;
  if (next.rogueRun?.role) next.rogueRun.role.serverID = destinationID;
  if (next.endless?.version === 1 && next.endless.ownerID === next.roleID && next.endless.run?.role?.roleID === next.roleID)
    next.endless.run.role.serverID = destinationID;
  require('./solo-state.cjs').reconcile(role, next);
  return next;
}
module.exports = {prepare, move};
