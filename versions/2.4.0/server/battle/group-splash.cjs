// Original Effect 283: a successful ordinary hit splashes random other foes.
const B = require("../config/battle-config.json").tables;
module.exports = function splash(g, actor, primary, skill, hits) {
  if (skill.dSkill.get("Type1") >= 3) return;
  const hit = hits.find(
    (h) => !h.dodged && !h.parry && !h.resolved && !h.transfer && h.dmg > 0,
  );
  if (!hit) return;
  const bs = skill.battleSys;
  for (const effect of actor.multiHitTrigEffects) {
    if (
      B.buff[effect.id]?.Effect !== 283 ||
      !effect.dataN.includes(skill._skillID)
    )
      continue;
    const pool =
      actor.team === 2
        ? Object.entries(g.players)
            .filter(([id]) => !g.escaped.has(id))
            .map(([key, entity]) => ({ key, entity }))
        : Object.values(g.enemies);
    const candidates = pool.filter(
      (n) =>
        n.entity !== primary && !n.entity.isDead && n.entity.hp.remaining > 0,
    );
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(bs.getRand() * (i + 1));
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }
    for (const n of candidates.slice(0, effect.dataM[0])) {
      const damage = Math.floor((hit.dmg * effect.dataM[1]) / 100);
      actor.dealDamage(damage, n.entity);
      (hit.splashes ||= []).push({
        key: n.key,
        damage,
        status: [
          Math.max(0, n.entity.hp.remaining),
          n.entity.hp.limit,
          n.entity.mp.remaining,
          n.entity.sd.remaining,
        ],
      });
    }
  }
};
