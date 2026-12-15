const T = require("./config/tables.json"),
  X = require("./effective-config.cjs").skillsExtra,
  S = require("./config/systems.json");
const policy = require('./grasp-policy.cjs');
const name = (s) => String(X.text[s.Name] || "").trim(),
  description = (s) => String(X.text[s.Description] || "").trim();
const playable = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 1123]);
for (const x of Object.values(X.ill)) playable.add(x.skillid);
for (const x of Object.values(S.master_book))
  for (let i = 1; i <= 10; i++)
    for (const id of x["Skill" + i] || []) playable.add(id);
for (const s of Object.values(T.skill))
  if (playable.has(s.ID)) {
    let id = s.Replace,
      seen = new Set();
    while (id && !seen.has(id)) {
      playable.add(id);
      seen.add(id);
      id = T.skill[id]?.Replace;
    }
  }
function described(s) {
  const d = description(s);
  return (
    name(s) === "玄渊宝典" ||
    !!(
      d &&
      d !== "0" &&
      d !== name(s) &&
      !/^\s*(\d+|无|無|暂无描述|无武学描述|技能说明)\s*$/.test(d) &&
      !/(暂未开放|暫未開放|尚未开放|尚未開放|敬请期待|无武学描述|暂无武学描述|技能说明$)/.test(
        d,
      )
    )
  );
}
function open(s) {
  return (
    playable.has(s.ID) &&
    s.Type >= 1 &&
    s.Type <= 9 &&
    [1, 2].includes(s.Type1) &&
    name(s) &&
    !/^\d+$/.test(name(s)) &&
    described(s)
  );
}
const candidates = Object.values(T.skill).filter(open),
  groups = new Map();
for (const s of candidates) {
  const key = name(s),
    old = groups.get(key);
  const score = (s) =>
    (X.quality[s.ID] ? 100000 : 0) +
    (s.isdelete ? 0 : 10000) +
    (s.Type1 === 2 ? 1000 : 0) -
    s.ID / 100000;
  if (!old || score(s) > score(old)) groups.set(key, s);
}
let selected = [...groups.values()];
const chosen = new Set(selected.map((s) => s.ID));
selected = selected.filter((s) => {
  let next = s.Replace,
    seen = new Set();
  while (next && !seen.has(next)) {
    if (chosen.has(next)) return false;
    seen.add(next);
    next = T.skill[next]?.Replace;
  }
  return true;
});
const publicUltimates = new Set();
function children(parent, rare) {
  return [...(parent.BigSkill || []), ...(policy.tables().skill_quality[parent.ID]?.[rare]?.BigSkill || [])];
}
for (const parent of selected) for (const rare of [1,2,3,4,5]) for (const child of children(parent, rare)) if (T.skill[child]) publicUltimates.add(child);
for (const id of publicUltimates) for (const child of T.skill[id].BigSkill || []) if(T.skill[child])publicUltimates.add(child);
function unlock(role) {
  for (const parent of selected) if(role.skillMap[parent.ID]?.[0]>0) {
    const queue=children(parent, role.skillGrasp?.skillGrasp?.[parent.ID]?.rare || role.skillGrasp?.[parent.ID]?.rare || 0),seen=new Set();
    for(const id of queue) if(T.skill[id]&&!seen.has(id)) {
      seen.add(id);role.skillMap[id]=[role.skillMap[parent.ID][0],0,role.skillMap[parent.ID][2]];
      queue.push(...(T.skill[id].BigSkill||[]));
    }
  }
}
function profile() {
  const X = policy.enabled() ? require('./effective-config.cjs').skillsExtra : require('./config/skills-extra.json');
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
module.exports = {
  profile,
  get catalog() { return selected.map((s) => ({
    id: s.ID,
    name: name(s),
    description: description(s),
    type: s.Type,
    quality: policy.tables().skill_quality[s.ID] ? 3 : 0,
  })); },
  open,
  unlock,
  // Admin-only entries never enter the default profile or normal unlock lists.
  adminCatalog: Object.values(T.skill)
    .filter((s) => name(s) && !/^\d+$/.test(name(s)) && !publicUltimates.has(s.ID))
    .map((s) => ({
      id: s.ID,
      name: name(s),
      description: description(s),
      type: s.Type,
      adminOnly: !selected.some((x) => x.ID === s.ID),
      npc: s.Type === 0,
    })),
};
