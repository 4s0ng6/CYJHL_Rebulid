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
module.exports = { crystals };
