// Multiplayer-only rules shared by skill selection, hit calculation and state UI.
const O = require("../original.cjs");
const INTERNAL_SKILLS = new Set([
  1921, 1922, 1923, 1992, 1988, 2082, 2124, 2165,
]);
const chainSkill = (e) => [1983, 2006].includes(e.attackSkillEquipped);
const living = (e) => e && !e.isDead && e.hp.remaining > 0;
function fighters(g) {
  return [
    ...Object.values(g.players),
    ...Object.values(g.enemies).map((n) => n.entity),
    ...Object.values(g.partners || {})
      .filter(Boolean)
      .map((p) => p.entity),
  ];
}
function chainReady(g, actor) {
  if (
    !chainSkill(actor) ||
    !living(actor) ||
    g.escaped.has(String(actor.battleID))
  )
    return false;
  for (const [target, casts] of g.chainCasts || []) {
    if (!living(g.enemies[target]?.entity)) continue;
    const members = [...casts].filter(([id, round]) => {
      const p = g.players[id];
      return (
        living(p) && chainSkill(p) && !g.escaped.has(id) && g.round - round < 3
      );
    });
    if (
      members.length >= 3 &&
      members.some(([id]) => id === String(actor.battleID))
    )
      return true;
  }
  return false;
}
function skills(g, actor) {
  const current = [...actor.getCurrentUltimateSkills(), ...(actor.itemSkills || [])];
  if (actor.hasEffectType(286)) current.push(...Object.values(actor.ef286Data));
  return [...new Set(current)].filter(
    (id) => !INTERNAL_SKILLS.has(id) && (id !== 1986 || chainReady(g, actor)),
  );
}
function afterHit(g, actor, target, skillID, hits) {
  if (
    [1984, 2007].includes(skillID) &&
    chainSkill(actor) &&
    hits.some((h) => !h.dodged && !h.parry && !h.transfer)
  ) {
    const key = Object.values(g.enemies).find((n) => n.entity === target)?.key;
    if (key) {
      g.chainCasts ||= new Map();
      if (!g.chainCasts.has(key)) g.chainCasts.set(key, new Map());
      g.chainCasts.get(key).set(String(actor.battleID), g.round);
    }
  }
  notifyDeaths(g, actor);
}
function notifyDeaths(g, casting) {
  g.notifiedDeaths ||= new Set();
  const all = fighters(g);
  for (const dead of all) {
    if (living(dead)) {
      g.notifiedDeaths.delete(dead);
      continue;
    }
    if (g.notifiedDeaths.has(dead)) continue;
    // Preserve the original rebirth checks before emitting a real death.
    if (dead.processDead()) continue;
    g.notifiedDeaths.add(dead);
    depart(dead,'death');
    for (const actor of all)
      if (living(actor)) {
        actor.eventBus.dispatch("dead", dead.battleID);
        if(actor!==casting)actor.statusTakeEffect();
      }
  }
}
function depart(actor,reason='leave') {
  if(!actor)return;
  const rules=O.originalRequire('CFMgr').localFiveSchoolCombat;
  rules?.emit('cleanup',{actor,reason,state:rules.state(actor)});
}
function buffs(entity) {
  const positive = [],
    negative = [];
  O.originalRequire("BattleInfoRecorder").findBuffs(positive, negative, entity);
  return [...positive, ...negative];
}
function inspectionBuffs(entity) {
  const all = new Map(buffs(entity).map((s) => [s.id, s]));
  const table = require("../config/battle-config.json").tables.buff;
  // Match the original visible status types and hide zero-round passive effects.
  for (const node = entity.statusEffects.begin(); node.data; node.next()) {
    const s = node.data,
      cf = table[s.id];
    if (
      !cf?.Name ||
      ![1, 2].includes(cf.Type) ||
      s.numOverlap <= 0 ||
      s.markfordeletion() ||
      (s.numRounds <= 0 && !(cf.Effect === 89 && cf.Type === 2))
    )
      continue;
    all.set(s.id, {
      ...all.get(s.id),
      id: s.id,
      rl: s.permanent ? "" : Math.max(0, s.roundLeft),
      ovrlp: s.numOverlap,
      dj: cf.diejia > 0 || !!s.isOverlap,
      dmgHp234x:
        cf.Effect === 270 ? s.target.dmgHp234x[0] : cf.Effect === 247 ? s.S : 0,
    });
  }
  return [...all.values()];
}
function order(g) {
  const keys = [
    ...Object.entries(g.players)
      .filter(([id, e]) => living(e) && !g.escaped.has(id))
      .map(([id]) => id),
    ...Object.entries(g.partners || {})
      .filter(([id, p]) => p?.active && living(p.entity) && !g.escaped.has(id))
      .map(([, p]) => p.key),
    ...Object.values(g.enemies)
      .filter((n) => living(n.entity))
      .map((n) => n.key),
  ];
  const entity = key => g.players[key] || g.enemies[key]?.entity || Object.values(g.partners || {}).find(p => p?.key === key)?.entity;
  return keys.sort((a, b) => entity(b).shenfa.finalValue - entity(a).shenfa.finalValue || String(a).localeCompare(String(b), "en", { numeric: true }));
}
function nextPlayer(g) {
  const queue = g.turnOrder || order(g);
  return queue.find(key => !g.acted.has(key) && g.players[key] && living(g.players[key]) && !g.escaped.has(key));
}
function bind(bs, g) {
  bs.groupContext = g;
  // A fighter can still hold the previous pair when a queued hit kills a
  // newly summoned unit. Native death listeners must see the current roster.
  bs.getPlayer = (id) =>
    fighters(g).find((e) => String(e.battleID) === String(id)) ||
    Object.values(g.enemies).find((n) => n.key === String(id))?.entity;
  for (const [id, actor] of Object.entries(g.players)) actor.team = 1;
  for (const n of Object.values(g.enemies)) n.entity.team = n.friendly ? 1 : 2;
  for (const p of Object.values(g.partners || {})) if (p) p.entity.team = 1;
  bs.sqGroupA=require('./group-squads.cjs').side(g,1);bs.sqGroupB=require('./group-squads.cjs').side(g,2);
}
function attackTarget(g, actor, target, bs) {
  if (!actor.chaosAtk) return target;
  // A confused attack may hit another fighter on either side, never its caster.
  const available = fighters(g).filter(
    (e) =>
      e !== actor && living(e) &&
      !g.escaped.has(String(e.battleID)) &&
      !Object.values(g.partners).some((p) => p?.entity === e && !p.active),
  );
  return available[Math.floor(bs.getRand() * available.length)] || target;
}
module.exports = {
  skills,
  chainReady,
  afterHit,
  notifyDeaths,
  depart,
  buffs,
  inspectionBuffs,
  order,
  nextPlayer,
  bind,
  attackTarget,
};
