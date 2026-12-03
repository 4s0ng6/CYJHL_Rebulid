const T = require("./config/tables.json"),
  L = require("./config/skills-extra.json").text;
const text = (i) => String(L[i] || "").trim();
function excluded(item) {
  if (!item || item.Type !== 1) return false;
  const words = text(item.Name) + " " + text(item.Description);
  return (
    item.ID >= 900000 ||
    !text(item.Name) ||
    !text(item.Description) ||
    /福地专属|琅嬛福地|测试|废案|暂未开放|未开放|占位|test|debug/i.test(words)
  );
}
const catalog = Object.values(T.item).filter(
  (i) => i.Type === 1 && i.equiplevel >= 300 && !excluded(i),
);
function migrate(r) {
  if (!r.profile || r.equipmentRosterVersion === 1) return false;
  r.PlayerEquip ||= {};
  for (const [uid, row] of Object.entries(r.PlayerEquip)) {
    const item = T.item[row[0] === 2 ? row[1] : Number(uid)];
    if (!excluded(item)) continue;
    delete r.PlayerEquip[uid];
    delete r.inheritObj?.[uid];
    delete r.washEquip?.[uid];
    for (const slot of Object.keys(r.equipments || {}))
      if (String(r.equipments[slot]) === uid) r.equipments[slot] = null;
  }
  const owned = new Set(
    Object.entries(r.PlayerEquip).map(([uid, row]) =>
      row[0] === 2 ? row[1] : Number(uid),
    ),
  );
  for (const item of catalog)
    if (!owned.has(item.ID)) r.PlayerEquip[item.ID] = [1, 1, 0];
  // Remove inherited appearances that reference removed dungeon-only weapons.
  for (const [uid, pair] of Object.entries(r.inheritObj || {}))
    if (excluded(T.item[pair[0]])) delete r.inheritObj[uid];
  r.equipmentRosterVersion = 1;
  return true;
}
module.exports = { catalog, excluded, migrate };
