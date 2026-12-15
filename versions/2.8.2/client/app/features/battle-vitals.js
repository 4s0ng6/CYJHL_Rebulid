// Both the world actor and native role panels cache vitals. Set the wound
// limit first because the original HP setter clamps against the current limit.
export function applyBattleVitals(req, data) {
  const entity = req('UserModel').UserModel.entity;
  if (!entity || !data || ![data.hplimit, data.hp, data.mp].every(Number.isFinite)) return;
  entity.hp.limit = data.hplimit;
  entity.hp.remaining = data.hp;
  entity.mp.remaining = data.mp;
  req('RoleOtherInfo').RoleOtherInfo.setAllHpAndMp2();
  const messages = req('MessageCenter').MessageCenter, events = req('EvName').EvName;
  messages.dispatch(events.CHANGE_ROLE_INFO);
  messages.dispatch(events.UPDATE_PLAYER_EVENT);
}
