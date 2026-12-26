'use strict';
// MTargetType is the resolved formation (including trick overrides). Separate
// singles, repeated cuts and chain jumps from simultaneous target checks.
const areaTypes = new Set([2,3,4,5,6,9,12,13,14,15,17,18,19,20,21,22,23,24]);
const isArea = formation => areaTypes.has(formation);
const alive = n => !n.entity.isDead && n.entity.hp.remaining > 0;
const landed = h => !h.dodged && !h.parry && !h.resolved && !h.transfer;

function opponents(g, actor) {
  const side = Object.values(g.enemies).filter(n => !!n.friendly === (actor.team === 2));
  if (actor.team === 2) for (const [key,entity] of Object.entries(g.players)) {
    if (g.escaped.has(key)) continue;
    const [x,y] = g.positions[key];
    side.push({key,entity,x,y});
  }
  const seen = new Set();
  return side.filter(n => {
    const id = String(n.entity.battleID);
    if (!alive(n) || seen.has(id) || g.escaped.has(id) || g.escaped.has(n.key)) return false;
    seen.add(id);
    return true;
  });
}
function targets(pool, primary, formation) {
  if (!alive(primary)) return [];
  if (!isArea(formation) && formation !== 10) return [primary];
  const selected = [primary];
  for (const n of pool) {
    if (n.entity === primary.entity || !alive(n)) continue;
    if ((formation === 2 || formation === 12) && n.x !== primary.x) continue;
    if ((formation === 3 || formation === 4 || formation === 13) && n.y !== primary.y) continue;
    if (formation === 14 && n.x !== primary.x && n.y !== primary.y) continue;
    selected.push(n);
  }
  return selected;
}
// The four-or-more tier really is higher than the three-target tier.
function areaMultiplier(n) {
  return n >= 4 ? .60 : n === 3 ? .55 : n === 2 ? .70 : n === 1 ? .85 : 1;
}
module.exports = {isArea,alive,landed,opponents,targets,areaMultiplier};
