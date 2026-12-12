const tables = require("./config/battle-config.json").tables;
const CHILD_YEAR_SECONDS = 96 * 3600;
function migrate(role) {
  if (!role.profile || role.homeVersion === 1) return false;
  const marry = role.marryObj;
  // The original house table uses the legacy exterior ID in saves; the
  // client maps 1008 to Ping'an New Village (1147). Type 1 is the mansion.
  marry.houseObj ||= {};
  marry.houseObj[1008] = 1;
  marry.bedLevel = Math.max(...Object.keys(tables.bedlevel).map(Number));
  role.storageObj ||= { equip: {}, item: {} };
  role.storageObj.level = Math.max(
    ...Object.keys(tables.warehouse).map(Number),
  );
  role.storageObj.equip ||= {};
  role.storageObj.item ||= {};
  const gameTime = Number(role.baseValueAy[36]) || 0;
  marry.childObj = {
    childName: "小凌",
    sex: 1,
    fatherLv: 600,
    baseArr: [20, 20, 20, 20],
    addArr: [0, 0, 0, 0],
    playArr: [0, 0, 0, 0, 0],
    bornTime: Date.now(),
    ...marry.childObj,
    age: gameTime - 8 * CHILD_YEAR_SECONDS,
    foster_point: 0,
  };
  if (!marry.cycleObj?.length)
    marry.cycleObj = [0, [], 0, 0, 0, 0, 0, [0, 0, 0, 0], [0, 0, 0, 0]];
  role.itemObj[4426] = Math.max(1, role.itemObj[4426] || 0);
  role.homeVersion = 1;
  return true;
}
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
module.exports = { migrate, rpc, CHILD_YEAR_SECONDS };
