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
module.exports = { crystals, stackSize, bindings };
