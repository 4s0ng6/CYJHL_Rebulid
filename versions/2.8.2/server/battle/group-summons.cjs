// Summoned guards and clones disappear with their caster. Real bosses and
// transformed successors retain their own completion obligation.
module.exports = function retireSummons(g) {
  if (g.transition) return [];
  const finished = require("./group-victory.cjs")(g),
    retired = [];
  for (const n of Object.values(g.enemies)) {
    const owner = g.enemies[n.summonedBy];
    if (
      (n.friendly && !n.creature && !n.summonedBy) ||
      n.completionRequired !== false ||
      n.entity.isDead ||
      n.entity.hp.remaining <= 0
    )
      continue;
    if (
      !finished &&
      !(owner && (owner.entity.isDead || owner.entity.hp.remaining <= 0))
    )
      continue;
    n.entity.hp.remaining = 0;
    n.entity.isDead = true;
    retired.push(n.key);
  }
  if (retired.length) require("./group-status.cjs").notifyDeaths(g);
  return retired;
};
