// Trial sessions are transient and independent of ordinary PvE settlement.
// Keep the edition import free of stores and configuration reads.
const rules = require('../client/rules/training-dummies.js');
const sessions = new Map(), rooms = new Map();
const cancel = roleID => sessions.delete(Number(roleID));

function solo(method, p) {
  const store = require('./store.cjs'), role = store.get(), id = role.roleID;
  const revisions = require('./battle/role-revisions.cjs');
  if (method === 'CheckBattleResult') {
    const battle = sessions.get(id);
    if (!battle || battle.seed !== p.seed || battle.session !== p.localSession ||
        Date.now() > battle.expires || !revisions.matches(battle.roles)) return {eRet:2};
    cancel(id);
    return {eRet:1, win:!!p.win, localDummy:true, rewardArray:{}, equipObj:{}};
  }
  const dummyHP = Number(p.dummyHP ?? rules.defaultHP);
  if (!rules.health.includes(dummyHP) || typeof p.localSession !== 'string' || !p.localSession)
    return {eRet:2};
  const seed = require('node:crypto').randomInt(1, 0x7fffffff);
  const roles = revisions.capture([id]);
  const data = require('./battle-runtime.cjs').snapshot(role, {omitPartners:true});
  // Only a valid start supersedes an ordinary fight. Paid costs stay paid.
  if (role.soloBattle?.status === 'active') store.update(r => { delete r.soloBattle; });
  sessions.set(id, {seed, session:p.localSession, roles, expires:Date.now() + 30 * 60_000});
  return {...require('./solo-battle.cjs').publicRole(store.get()), ...data,
    eRet:1, localDummy:true, npcID:rules.soloID, seed, dummyHP, partnerData:null, happinessNum:0};
}

function resolve(roleID, id, roomID, create = false) {
  if (Number(id) !== rules.groupID && (id != null || Number(roomID) !== -roleID)) return null;
  if (roomID != null && Number(roomID) !== -roleID) return null;
  let room = rooms.get(roleID);
  if (create && !require('./battle/group-rooms.cjs').active(room?.soloBattles[roleID])) {
    room = {id:-roleID, leader:roleID, members:new Set([roleID]), entered:true, copyType:0,
      epoch:Date.now(), killed:[], gears:[], soloBattles:{}, training:true};
    rooms.set(roleID, room);
  }
  return room;
}

module.exports = {rules, solo, cancel, resolve, team:id => rooms.get(id), close:id => rooms.delete(id)};
