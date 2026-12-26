function profile() {
  const T = require('./config/tables.json');
  const selected = require('./skill-catalog.cjs').catalog.map(row => T.skill[row.id]);
  const X = require('./config/skills-extra.json');
  const skillMap = {},
    skillGrasp = {},
    bag = new Map();
  for (const s of selected) {
    skillMap[s.ID] = [600, 0, 999];
    if (s.Type1 === 1) continue;
    const q = X.quality[s.ID];
    if (!q) continue;
    const rare = q[3] ? 3 : Math.min(3, Number(q.maxVal) || 1);
    const matching = Object.values(X.tricks).filter(
      (t) =>
        t.Trick_quality > 0 &&
        t.Trick_use_quality <= rare &&
        t.Trick_use_skill?.includes(s.ID),
    );
    const max = new Map();
    for (const t of matching) {
      const prev = max.get(t.Trick_des_group);
      if (
        !prev ||
        t.Trick_quality > prev.Trick_quality ||
        (t.Trick_quality === prev.Trick_quality && t.ID > prev.ID)
      )
        max.set(t.Trick_des_group, t);
    }
    const slot = [...max.values()]
      .sort(
        (a, b) =>
          b.Trick_quality - a.Trick_quality ||
          a.Trick_des_group - b.Trick_des_group,
      )
      .slice(0, rare)
      .map((t) => t.ID);
    for (const t of max.values()) bag.set(t.ID, t);
    skillGrasp[s.ID] = { rare, slot };
  }
  const queue = selected.map((s) => s.ID),
    seen = new Set();
  while (queue.length) {
    const id = queue.shift();
    if (seen.has(id)) continue;
    seen.add(id);
    const s = T.skill[id],
      q = X.quality[id]?.[skillGrasp[id]?.rare];
    for (const child of new Set([
      ...(s?.BigSkill || []),
      ...(q?.BigSkill || []),
    ])) {
      if (!T.skill[child] || child <= 0) continue;
      skillMap[child] = [600, 0, 999];
      queue.push(child);
    }
  }
  return { skillMap, skillGrasp, knackBag: [...bag.keys()] };
}
module.exports = { profile };
