// Original career, appearance and exploration-role wire templates. The caller owns the role.
const B = require('../effective-config.cjs').tables;
const attributes = {
  1: 7,
  2: 8,
  3: 9,
  4: 10,
  5: 11,
  6: 12,
  7: 13,
  8: 14,
  9: 15, // Independent exploration role, same innate attack (20) as Create.
  10: 16,
  11: 17,
  12: 18,
  13: 19,
  14: 20,
  16: 21,
  17: 22,
  18: 23,
  19: 24,
  20: 25,
  21: 26,
  4001: 35,
};
function role(original) {
  const b = Array(52).fill(0);
  b[1] = original.baseValueAy[1];
  b[3] = original.baseValueAy[3];
  b[49] = require('../inner-degree.cjs').level(original);
  for (const [id, index] of Object.entries(attributes))
    b[index] = B.basic_attribute[id]?.Data || 0;
  b[27] = b[28] = b[11];
  b[29] = b[12];
  b[30] = b[25];
  b[31] = b[24];
  b[51] = {};
  return {
    roleID: original.roleID,
    serverID: require('../realms.cjs').roleServer(original),
    isRogueRole: true,
    baseValueAy: b,
    skillMap: Object.fromEntries(
      Array.from({ length: 9 }, (_, i) => [i + 1, [600, 0, 1]]),
    ),
    equipments: {},
    PlayerEquip: {},
    WeapToSkill: { 1: 9, 2: 7, 3: 8, 4: 1, 5: 2, 6: 3, 7: 4, 8: 5, 9: 6 },
    skillGrasp: { skillGrasp: {}, knackBag: structuredClone(original.skillGrasp?.knackBag||[]) },
    books: {},
    itemObj: {},
    treasure: {},
    treasureGrowthWins: {},
    waitTr: {},
    talentMap: { data: {} },
    trEffectNum: {},
    acquiredTreasures: [],
  };
}
function career(run, id, {nativeAge = false, giveEquipment, careerItem} = {}) {
  const c = B.rogue_career[id],
    r = run.role,
    b = r.baseValueAy;
  for (const entry of c.ability.split("|")) {
    const [key, value] = entry.split(",").map(Number);
    // RogueRoleInfo.setupEntity uses the constructor's starting age. The
    // age on the career card never goes into the native combat attributes.
    if (nativeAge && key === 14) {
      b[attributes[key]] = B.basic_attribute[key].Data;
      continue;
    }
    if (attributes[key] !== undefined) {
      if (key === 4001) b[35] += value;
      else b[attributes[key]] = value;
    }
  }
  b[50] = id;
  for (const line of B.rogue_level[run.levelId].level_buff.split("|")) {
    const [type, value] = line.split(",").map(Number), index = {6:11,7:12,8:13,9:14}[type];
    if (index) b[index] *= 1 + value;
  }
  b[37] = b[7];
  b[38] = b[8];
  b[39] = b[9];
  b[40] = b[10];
  r.PlayerEquip[9568] = [1, 1, 0];
  r.equipments[2] = 9568;
  for (const line of c.item.split("|")) {
    const [type, item, n] = line.split(",").map(Number);
    if (type === 1 && B.item[item]) {
      if (B.item[item].EquipType) {
        if (giveEquipment) giveEquipment(item,n||1);
        else r.PlayerEquip[item] = [1, n || 1, 0];
      } else r.itemObj[item] = (r.itemObj[item] || 0) + (n || 1);
    } else if (type === 2) acquire(r, careerItem ? careerItem(r,item) : item);
  }
  // skin contains a wig and a costume, not one costume for each gender.
  for (const skin of c.skin) if (B.item[skin]) {
    r.PlayerEquip[skin] = [1, 1, 0];
    r.equipments[B.item[skin].EquipType] = skin;
  }
  const e = require("../battle-runtime.cjs").player(r);
  b[27] = b[28] = e.hp.finalValue;
  b[29] = e.mp.finalValue;
}
function playerData(r) {
  return {
    ...require('../realms.cjs').roleInfo(r),
    info: { baseValueAy: r.baseValueAy },
    skillMap: r.skillMap,
    skillGraspData: require('../grasp-policy.cjs').publicGrasp(r.skillGrasp),
    WeapToSkill: r.WeapToSkill,
    equipments: r.equipments,
    equips: r.PlayerEquip,
    itemObj: r.itemObj,
    books: r.books,
    treasure: r.treasure,
    waitTr: r.waitTr,
    talentMap: r.talentMap,
    trEffectNum: r.trEffectNum,
  };
}
function acquire(role, id) {
  id = Number(id);
  if (!B.rogue_item[id] || role.treasure[id] > 0) return false;
  if(!(role.acquiredTreasures ||= []).includes(id))role.acquiredTreasures.push(id);
  role.treasure[id] = 1;
  return true;
}
module.exports = {attributes, role, career, acquire, playerData};
