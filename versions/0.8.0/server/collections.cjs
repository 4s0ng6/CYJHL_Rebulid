const T = require("./config/tables.json"),
  X = require("./config/extended.json").tables,
  L = require("./config/skills-extra.json").text;
const rejected = /测试|废案|未开放|暂未|占位|test|debug/i;
function text(id) {
  return String(L[id] || "").trim();
}
const titles = Object.values(X.player_title).filter(
  (t) =>
    [1, 2, 3].includes(t.page) &&
    text(t.name) &&
    text(t.description) &&
    !rejected.test(text(t.name) + " " + text(t.description)),
);
const titleIDs = new Set(titles.map((t) => t.id));
function special(item) {
  if (
    !item ||
    Object.hasOwn(require("./compatibility.cjs").mithril, item.ID) ||
    item.Type !== 1 ||
    item.ID >= 900000 ||
    rejected.test(text(item.Name) + " " + text(item.Description))
  )
    return false;
  if ([8, 9].includes(item.EquipType)) return true;
  if (item.BuffSet?.some(Number) || item.SpecialData?.some(Number)) return true;
  const suit = X.suit[item.Effect];
  return (
    !!suit &&
    Object.entries(suit).some(
      ([k, v]) =>
        /^attribute\d+$/.test(k) && v.length && (v[0] === 0 || v[0] >= 12),
    )
  );
}
const starWeapons = [1042, 1142, 1242, 1342, 1442, 1542],
  starArmor = [2042, 2142, 2242, 2342, 2442, 2542],
  stars = new Set([...starWeapons, ...starArmor]);
function configure(role) {
  require('./equipment-id.cjs').assertUnambiguous(role);
  const nextID=require('./equipment-id.cjs').allocator(role);
  role.titleObj = Object.fromEntries(titles.map((t) => [t.id, 0]));
  role.titleObj.e = titleIDs.has(role.equipTitle) ? role.equipTitle : 0;
  role.equipTitle = role.titleObj.e;
  role.PlayerEquip ||= {};
  for (const [uid, row] of Object.entries(role.PlayerEquip)) {
    const id = row[0] === 2 ? row[1] : Number(uid);
    if (!special(T.item[id]) || stars.has(id)) delete role.PlayerEquip[uid];
  }
  for (const item of Object.values(T.item))
    if (special(item)) role.PlayerEquip[item.ID] ||= [1, 1, 0];
  // Six complete seven-piece sets, one for each original weapon family.
  for (const weapon of starWeapons)
    for (const id of [weapon, ...starArmor])
      role.PlayerEquip[nextID()] = [
        2,
        id,
        T.item[id].EquipType === 1
          ? { 1: 0, 4: 0, 5: 0 }
          : { 2: 0, 4: 0, 6: 0 },
        0,
        0,
      ];
  for (const [slot, id] of Object.entries(role.equipments || {}))
    if (id && !role.PlayerEquip[id]) role.equipments[slot] = null;
  return role;
}
module.exports = { titles, titleIDs, special, stars, configure };
