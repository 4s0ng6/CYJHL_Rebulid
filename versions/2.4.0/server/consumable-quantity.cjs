// Native InventoryModel/RogueRoleModel default itemNum to numeric zero.
// Preserve that legacy single-use sentinel without coercing malformed JSON.
function integer(value) {
  if (typeof value !== 'number' && !(typeof value === 'string' && /^[0-9]+$/.test(value))) return NaN;
  const n = Number(value);
  return Number.isSafeInteger(n) ? n : NaN;
}
function quantity(value, maximum = Number.MAX_SAFE_INTEGER) {
  const n = value === undefined || value === 0 ? 1 : integer(value);
  return n > 0 && n <= maximum ? n : NaN;
}
module.exports = {integer, quantity};
