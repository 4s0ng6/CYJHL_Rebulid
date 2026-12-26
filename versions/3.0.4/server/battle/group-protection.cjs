// Multiplayer 脱胎换骨 has an ally recipient, separate from the paired rival.
// Selecting an enemy (the normal attack selection) means self-cast.
const original = require('../original.cjs');
const skillID = 1993;
function member(g, id) {
  if (typeof id !== 'string' && typeof id !== 'number') return null;
  const actor = Object.hasOwn(g.players, id) && g.players[id];
  return actor && !actor.isDead && actor.hp.remaining > 0 && !g.escaped.has(String(id)) ? actor : null;
}
function cast(g, bs, actor, targetID, invoke) {
  const recipient = member(g, targetID) || actor;
  const before = bs.actions.length;
  bs.protectionTarget = recipient;
  try {
    const result = invoke();
    const record = bs.actions.slice(before).find(r => r.btInfo?.skillID === skillID &&
      String(r.btInfo.performer) === String(actor.battleID));
    if (record && recipient !== actor) {
      recipient.statusTakeEffect();
      record.btInfo.allyStatus = original.originalRequire('BattleInfoRecorder').getStatus(actor, recipient);
    }
    return result;
  } finally {
    delete bs.protectionTarget;
  }
}
function trigger(skill, feat, triggerBuff, args) {
  const actor = skill.owner, target = actor.battleSystem.protectionTarget || actor;
  // Before its first action an ally need not have a paired enemy yet. The
  // original triggerBuff tests defaultTarget to distinguish multi from solo.
  const previous = target.defaultTarget;
  try {
    target.defaultTarget ||= actor.defaultTarget;
    return triggerBuff.call(skill, feat, target, ...args);
  } finally {
    target.defaultTarget = previous;
  }
}
function protector(g, target) {
  if (member(g, target.battleID) !== target) return target;
  const link = target.getStateByEffectID(2286), source = link?.caster;
  if (!source || source === target || member(g, source.battleID) !== source ||
      !target.subHpOther[link.id]?.some(id => source.hasEffectID(id)) ||
      !source.subHpSelf.includes(link.id)) return target;
  return source;
}
// The native damage routine asks for a substitute only when damage is
// actually applied. A miss, a counter or a later hit after the guard falls
// must not inherit the previous hit's recipient or shield.
function calculate(skill, original, args) {
  const bs = skill.battleSys, target = skill._rival;
  if (!target.hasEffectID(2286)) return original.apply(skill, args);
  const resolve = bs.searchOtherTarget;
  let hit, guard;
  function snapshot() {
    if (hit) hit.guardStatus = [guard.hp.remaining, guard.hp.limit, guard.mp.remaining,
      guard.sd.remaining, String(guard.battleID)];
  }
  bs.searchOtherTarget = function (victim) {
    const actual = resolve.call(this, victim);
    if (victim === target && actual !== victim && skill.curHit) {
      snapshot();
      hit = skill.curHit;
      guard = actual;
    }
    return actual;
  };
  try {
    return original.apply(skill, args);
  } finally {
    bs.searchOtherTarget = resolve;
    snapshot();
  }
}
module.exports = {skillID, cast, trigger, protector, calculate};
