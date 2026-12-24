module.exports = function won(g) {
  if (g.abandoned || Object.keys(g.benchedBosses||{}).length) return false;
  // elite_npc.npc identifies progression/reward NPCs, not the complete battle
  // roster (the two walkers, for example, have only one reward NPC).
  // Track combatants themselves so replacing a boss cannot drop its successor.
  const remaining = Object.values(g.enemies).filter(
    (n) => !n.friendly && n.completionRequired !== false,
  );
  return (
    remaining.length > 0 &&
    remaining.every((n) => n.entity.isDead || n.entity.hp.remaining <= 0)
  );
};
