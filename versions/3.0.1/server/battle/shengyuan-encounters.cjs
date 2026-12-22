'use strict';
const {flags} = require('../../client/rules/shengyuan-hell.js');
const B = require('../config/battle-config.json').tables;
const {protector} = require('./group-protection.cjs');
const living = e => e && !e.isDead && e.hp.remaining > 0;
const present = (g,id) => Object.values(g.enemies).some(n =>
  !n.friendly && (n.id || n.entity.npcID) === id && living(n.entity));
const flag = g => flags.find(id=>present(g,id));
const members = g => Object.entries(g.players).filter(([id,p])=>!g.escaped.has(id) && living(p));
// The native mark lasts five turns. Its icon alone must not keep the
// dragon's link alive after a disable, kill or change of stance.
function dragonActive(g) {
  const n = g.enemies.npc13034;
  return !n?.friendly && living(n?.entity) && !n.entity.isFrozen && !n.entity.forbidden;
}
const resting = g => g.round % 4 === 0;
const venom = g => !resting(g) && dragonActive(g);
const poisoned = g => venom(g) && members(g).some(([,p])=>p.getStNumLayers(1519) > 0);
function ward(g) {
  if (!resting(g) || !dragonActive(g)) return;
  return Object.values(g.enemies).filter(({entity:e,friendly,decoy})=>
    !friendly && !decoy && e.shengyuanRoundHeal && living(e) && e.hp.remaining < e.hp.limit)
    .sort((a,b)=>a.entity.hp.remaining/a.entity.hp.limit-b.entity.hp.remaining/b.entity.hp.limit)[0];
}

const cycle = g => (g.round - 1) % 5 + 1;
const turns = (actor,g) => g.round - (actor.shengyuanEntryRound ?? g.entryRound);
const threshold = e => Math.ceil(e.hp.finalValue * .08);

// The party can break the formation by disabling either walker. A surviving
// walker can still spend a turn on the original 狂暴.
function walkerPartner(id) {
  if (id === 13020 || id === 13064) return id + 1;
  if (id === 13021 || id === 13065) return id - 1;
}

// Only a successful damaging hit can spend a charge. Count the actual
// recipient, including when a player protects multiple allies. A replacement
// or a second hit of the same skill must not restart the round.
function linkedDamage(g,actor,target,damage) {
  if (!g.shengyuanHell || !actor.shengyuanGuard || !(damage > 1) ||
      target !== g.players[target.battleID] || !living(target) ||
      g.escaped.has(String(target.battleID))) return damage;
  const id = actor.npcID;
  const partner = walkerPartner(id);
  if (partner) {
    const other = g.enemies['npc'+partner]?.entity;
    if (!living(other) || actor.isFrozen || actor.forbidden || other.isFrozen || other.forbidden) return damage;
    return damage * 160 / 100;
  }
  let percent, maxSources;
  if (id >= 13022 && id <= 13026) {
    if (g.round < 2 || !flag(g)) return damage;
    percent = 16;
    maxSources = 2;
  } else if (id === 13032 || id === 13033) {
    if (!venom(g)) return damage;
    const layers = target.getStNumLayers(1519);
    if (!layers) return damage;
    percent = layers === 1 ? 38 : 43;
    maxSources = 1;
  } else return damage;
  const victim = protector(g,target);
  if (g.shengyuanHits?.round !== g.round)
    g.shengyuanHits = {round:g.round,byTarget:new Map()};
  const hits = g.shengyuanHits.byTarget;
  if (!hits.has(victim)) hits.set(victim,new Set());
  const sources = hits.get(victim);
  if (sources.size >= maxSources || sources.has(id)) return damage;
  sources.add(id);
  // This is part of the existing hit, before shield, damage limits and
  // redirection. It never writes HP, invents a cast or sends a UI message.
  return damage + Math.floor(Math.min(victim.hp.limit,target.hp.limit) * percent / 100);
}

// A challenge is a threat from the ascetic. It never takes control of a
// player's equipment or prevents another member from guarding the target.
function challenge(actor,g) {
  const mark = actor.shengyuanChallenge;
  if (!mark || g.escaped.has(mark.id) || !living(g.players[mark.id])) return;
  if (mark.until ? g.round <= mark.until : g.round > mark.round && g.round <= mark.round + 2) return mark;
}
function target(actor,g) {
  if (actor.npcID === 13034 && venom(g)) {
    // Choose a living character, then let native 荼毒 hit their row.
    // Break ties with the encounter RNG, never with wall time or role IDs.
    const party = members(g);
    if (!party.length) return;
    const min = Math.min(...party.map(([,e])=>e.getStNumLayers(1519)));
    const options = party.filter(([,e])=>e.getStNumLayers(1519)===min);
    return options[Math.floor(actor.battleSystem.getRand() * options.length)][0];
  }
  if (actor.npcID === 13050) return challenge(actor,g)?.id;
  if ([13021,13065].includes(actor.npcID) && !actor.getSkillCDLeft(1688))
    return members(g).find(([,e])=>e.getStNumLayers(1326))?.[0];
}
function challengeMove(actor,g,cast) {
  const mark = challenge(actor,g);
  if (mark && !mark.until) {
    if (cast(1466)) {
      mark.until = g.round + 2;
      return true;
    }
    return false;
  }
  // Complete announced challenges, but do not start another preparation
  // sequence in the final quarter. Leave this window for 无枪式.
  if (actor.hp.remaining > actor.hp.finalValue * .60 ||
      (actor.shengyuanChallenge && actor.hp.remaining <= actor.hp.finalValue * .25) ||
      g.round - (actor.shengyuanChallenge?.round ?? -Infinity) < B.ai[219].interval) return false;
  const chosen = members(g).sort((a,b)=>b[1].hp.remaining-a[1].hp.remaining)[0];
  if (!chosen || !cast(1480)) return false;
  actor.shengyuanChallenge = {id:chosen[0],round:g.round};
  return true;
}

// Only completed rounds advance the automaton. Its charge includes damage
// before and after its own turn, regardless of initiative or reconnects.
function finishMechanism(g) {
  const e = g.enemies.npc13066.entity;
  if (cycle(g) === 1) e.shengyuanCharge = {start:e.hp.remaining};
  if (cycle(g) === 2 && e.shengyuanCharge)
    e.shengyuanCharge.broken = e.shengyuanCharge.start - e.hp.remaining >= threshold(e);
  if (cycle(g) === 3) delete e.shengyuanCharge;
}
function mechanism(actor,g,cast,alternate) {
  switch (cycle(g)) {
    case 1: return cast(2084);
    case 2:
      alternate(actor,1489,1491);
      return true;
    case 3: return actor.shengyuanCharge?.broken || alternate(actor,1267);
    case 4: return true; // cool down
    default: return cast(2085);
  }
}

// Scripted actors pass through the native turn boundaries when idle.
// turnStart / turnEnds still tick control effects, damage and cooldowns.
function support(actor,g,cast) {
  const id = actor.npcID;
  if (flags.includes(id)) {
    if (g.round % 2) cast(B.ai[B.npc[id].AI[0]].data2);
    return true;
  }
  switch (id) {
    case 13019: {
      if (!present(g,13018)) return true;
      const age = turns(actor,g);
      if (g.enemies.npc13019?.entity === actor) return age % 5 === 1 && cast(1760);
      return age === 1 ? cast(1745) : age % 5 === 3 && cast(1131);
    }
    case 13034:
      if (venom(g)) cast(1715);
      return true;

    default: return false;
  }
}

module.exports = {present,flag,poisoned,ward,turns,walkerPartner,linkedDamage,
  challenge,target,challengeMove,finishMechanism,mechanism,support};
