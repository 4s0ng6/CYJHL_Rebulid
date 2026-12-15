// These are the item IDs checked by the original map portal objects.
const passes = [4170, 7016, 9606];
function migrate(role) {
  const finished = role.finishTaskObj || [];
  const restoreGear = finished.some((x) => x.startsWith("216490,")) &&
    !finished.some((x) => x.startsWith("216500,")) && !(role.itemObj?.[10294] >= 1);
  if (restoreGear) {
    role.itemObj ||= {};
    role.itemObj[10294] = 1;
  }
  if (role.creationVersion === 1 || role.navigationVersion === 3) return restoreGear;
  role.itemObj ||= {};
  for (const id of passes)
    role.itemObj[id] = Math.max(1, Number(role.itemObj[id]) || 0);
  // Original task 217210 removes the four blocking NPCs outside the refinery.
  // A completed quest flag alone does not initialize BrushNpcModel's map events.
  if (
    (role.finishTaskObj || []).some((x) => String(x).split(",")[0] === "217210")
  ) {
    role.PlayerTaskTimeObj ||= {};
    role.PlayerTaskTimeObj[217210] ||= [1, 2];
  }
  role.navigationVersion = 3;
  return true;
}
module.exports = { passes, migrate };
