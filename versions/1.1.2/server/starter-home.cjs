module.exports = function home(role) {
  const tables = require('./config/battle-config.json').tables;
  const { CHILD_YEAR_SECONDS } = require('./home.cjs');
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
};
