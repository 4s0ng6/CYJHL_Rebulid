// A rejection belongs to the manager that sent the request, even after a new
// battle has opened. Never use a late response to dispose the replacement.
export function rejectGroupRevision(context, group, error) {
  if (error?.localBattleRejected !== true) return false;
  const { S, req } = context;
  if (!group || S.group !== group || group.invalidated) return true;
  group.invalidated = true;
  S.conflict = true;
  S.ready = false;
  clearInterval(group.timer);
  const battle = context.BattleMgr || req('BattleMgr').BattleMgr;
  try {
    if(group.mgr?.valid!==false)group.mgr?.dispose();
  } catch (disposeError) {
    console.warn('退出已失效战斗时清理失败', disposeError);
  } finally {
    if (S.group === group) S.group = null;
    battle.inBattle = false;
  }
  const message = '角色属性或轮次已更新，本场战斗已失效，请重新读档后再发起战斗';
  const status = globalThis.document?.getElementById('status');
  if (status) status.textContent = message;
  req('Alert').default.show(message);
  return true;
}
