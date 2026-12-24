// Battle and inspection protocols accept crystal rows, not inventory counters.
function crystals(role) {
  return structuredClone(
    Object.fromEntries(
      Object.entries(role.gemData || {}).filter(
        ([id, row]) =>
          /^\d+$/.test(id) &&
          Array.isArray(row) &&
          row[1] &&
          typeof row[1] === "object",
      ),
    ),
  );
}
// InventoryModel.parseCrystalItem also reads a single equipment ID or zero.
function bindings(row) {
  return Array.isArray(row[3]) ? row[3] : row[3] === 0 ? [] : [row[3]];
}
// Only the legacy five-field layout implies a single crystal. In a six-field
// row zero, null or a nonnumeric count is corrupt, not a free extra crystal.
function stackSize(row) {
  if (!Array.isArray(row) || (row.length !== 5 && row.length !== 6) ||
      !row[1] || typeof row[1] !== 'object' || Array.isArray(row[1]) ||
      !Number.isSafeInteger(row[0]) || row[0] < 1 ||
      !Number.isSafeInteger(row[2]) || row[2] < 0 || ![0,1].includes(row[4])) return 0;
  const equipped = bindings(row);
  if (!equipped.every(id => Number.isSafeInteger(id) && id > 0)) return 0;
  const count = row.length === 5 ? 1 : row[5];
  return Number.isSafeInteger(count) && count >= 1 && count >= equipped.length ? count : 0;
}
// Bound crystals need their own IDs, including when an old socket references
// a crystal missing from the bag.
function allocator(...roles) {
  let last = 20000000;
  function reserve(id) {
    if (Number.isSafeInteger(Number(id))) last = Math.max(last, Number(id));
  }
  for (const role of roles) {
    for (const key of ['gemData', 'gemPending']) Object.keys(role[key] || {}).forEach(reserve);
    for (const bag of [role.PlayerEquip, role.storageObj?.equip])
      for (const row of Object.values(bag || {}))
        if (row?.[0] === 2 && Array.isArray(row[3])) row[3].forEach(reserve);
  }
  return () => {
    if (!Number.isSafeInteger(++last)) throw Error('魂晶编号已超出安全范围');
    return last;
  };
}
module.exports = { crystals, stackSize, bindings, allocator };
