const {skill} = require('./config/tables.json');
const {ill:illustrations} = require('./config/skills-extra.json');
const {master_book} = require('./config/systems.json');
const policy = require('./grasp-policy.cjs');

const playable = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 1123]);
for (const x of Object.values(illustrations)) playable.add(x.skillid);
for (const x of Object.values(master_book))
  for (let i = 1; i <= 10; i++)
    for (const id of x["Skill" + i] || []) playable.add(id);
for (const s of Object.values(skill))
  if (playable.has(s.ID)) {
    let id = s.Replace,
      seen = new Set();
    while (id && !seen.has(id)) {
      playable.add(id);
      seen.add(id);
      id = skill[id]?.Replace;
    }
  }

// Each rule view owns its descriptions, quality thresholds and unlocked moves.
// Switching views must not reuse the first admin request's catalogue.
const views = new WeakMap();
function current() {
  const tables = policy.tables();
  if (!views.has(tables)) views.set(tables, build(tables.skill_quality, policy.texts()));
  return views.get(tables);
}

function build(quality, text) {
  const name = s => String(text[s.Name] || '').trim();
  const description = s => String(text[s.Description] || '').trim();
  function open(s) {
    if (!playable.has(s.ID) || !(s.Type >= 1 && s.Type <= 9) || ![1,2].includes(s.Type1)) return false;
    const title = name(s), d = description(s);
    if (!title || /^\d+$/.test(title)) return false;
    return title === '玄渊宝典' || !!(d && d !== title &&
      !/^(\d+|无|無|暂无描述|无武学描述|技能说明)$/.test(d) &&
      !/(暂未开放|暫未開放|尚未开放|尚未開放|敬请期待|无武学描述|暂无武学描述|技能说明$)/.test(d));
  }
  const score = s => (quality[s.ID] ? 100000 : 0) + (s.isdelete ? 0 : 10000) +
    (s.Type1 === 2 ? 1000 : 0) - s.ID / 100000;
  const groups = new Map();
  for (const s of Object.values(skill).filter(open)) {
    const key = name(s), old = groups.get(key);
    if (!old || score(s) > score(old)) groups.set(key,s);
  }
  const chosen = new Set([...groups.values()].map(s => s.ID));
  const selected = [...groups.values()].filter(s => {
    const seen = new Set();
    for (let id = s.Replace; id && !seen.has(id); id = skill[id]?.Replace) {
      if (chosen.has(id)) return false;
      seen.add(id);
    }
    return true;
  });
  function children(parent, rare) {
    return [...(parent.BigSkill || []), ...(quality[parent.ID]?.[rare]?.BigSkill || [])];
  }
  const publicUltimates = new Set();
  for (const parent of selected) for (let rare = 1; rare <= 5; rare++)
    for (const id of children(parent, rare)) if (skill[id]) publicUltimates.add(id);
  for (const id of publicUltimates)
    for (const child of skill[id].BigSkill || []) if (skill[child]) publicUltimates.add(child);

  function unlock(role) {
    const grasp = role.skillGrasp?.skillGrasp || role.skillGrasp;
    for (const parent of selected) {
      const learned = role.skillMap[parent.ID];
      if (!(learned?.[0] > 0)) continue;
      const queue = children(parent,grasp?.[parent.ID]?.rare || 0), seen = new Set();
      for (const id of queue) if (skill[id] && !seen.has(id)) {
        seen.add(id);
        role.skillMap[id] = [learned[0],0,learned[2]];
        queue.push(...(skill[id].BigSkill || []));
      }
    }
  }
  const describe = s => ({id:s.ID, name:name(s), description:description(s), type:s.Type});
  const regular = new Set(selected.map(s => s.ID));
  const catalog = selected.map(s => ({...describe(s), quality:quality[s.ID] ? 3 : 0}));
  const adminCatalog = Object.values(skill)
    .filter(s => name(s) && !/^\d+$/.test(name(s)) && !publicUltimates.has(s.ID))
    .map(s => ({...describe(s), adminOnly:!regular.has(s.ID), npc:s.Type === 0}));
  return {open, unlock, catalog, adminCatalog};
}

module.exports = {
  open:s => current().open(s),
  unlock:role => current().unlock(role),
  get catalog() { return current().catalog; },
  get adminCatalog() { return current().adminCatalog; },
};
