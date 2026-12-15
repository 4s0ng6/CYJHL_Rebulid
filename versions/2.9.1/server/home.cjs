const CHILD_YEAR_SECONDS = 96 * 3600;
function rpc(method) {
  if (!["isCycleLife", "houseSpecial"].includes(method)) return null;
  const role = require("./store.cjs").get();
  if (method === "houseSpecial") return { eRet: 1, type: 0, eventID: 0 };
  const child = role.marryObj?.childObj;
  const age = Math.floor(
    ((Number(role.baseValueAy[36]) || 0) - child?.age) / CHILD_YEAR_SECONDS,
  );
  return { eRet: child && age >= 8 && !child.foster_point ? 1 : 2 };
}
module.exports = { rpc, CHILD_YEAR_SECONDS };
