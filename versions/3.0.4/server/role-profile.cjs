// Only old backups and simulated opponents need the legacy attribute layout.
const { ruleFlavor } = require('../client/content-profile.json');
const legacyProfile = 'test-600-v10';

function assertCompatible(role) {
  if (ruleFlavor === 'base' && (role.profile || role.sevenSchoolRulesVersion))
    throw Error('此角色使用本服修改规则，请使用配套版本打开原存档');
  if (role.profile !== undefined && role.profile !== legacyProfile)
    throw Error('无法识别角色模板版本，原数据已保留');
  if (role.creationVersion !== undefined && role.creationVersion !== 1 ||
      role.creationPending !== undefined && (role.creationPending !== true || role.profile || role.creationVersion ||
        role.baseValueAy?.[1] !== '' || role.finishTaskObj?.length || role.acceptTaskArray?.length ||
        role.taskLog?.length || role.completedNoviceIDs?.length) ||
      role.creationVersion === 1 && (role.profile || !Array.isArray(role.completedNoviceIDs)) ||
      [role.roleCreatedAt,role.birthPurchasedAt].some(time => time !== undefined && (!Number.isSafeInteger(time) || time <= 0)) ||
      role.completedNoviceIDs !== undefined && (!Array.isArray(role.completedNoviceIDs) ||
        role.completedNoviceIDs.some(id => !Number.isSafeInteger(id) || id < 1)))
    throw Error('无法识别建角或引导进度，原数据已保留');
}

function initialRole() {
  const base = Array(48).fill(0);
  Object.assign(base, {
    0: "local",
    1: "江湖少侠",
    2: 1,
    3: 0,
    4: 1,
    5: 1,
    6: 1,
    7: 20,
    8: 20,
    9: 20,
    10: 20,
    11: 200,
    12: 100,
    13: 80,
    14: 10,
    15: require('./config/battle-config.json').tables.basic_attribute[9].Data,
    16: 10,
    17: 10,
    18: 0,
    19: 30,
    20: 14,
    21: 50,
    24: 100,
    25: 100,
    26: 0,
    27: 200,
    28: 200,
    29: 100,
    30: 100,
    31: 100,
    32: 0,
    33: 1,
    34: 10000,
    35: 10000,
    36: 0,
    37: 20,
    38: 20,
    39: 20,
    40: 20,
    47: [],
  });
  return {
    roleID: 1,
    revision: 1,
    baseValueAy: base,
    skillMap: Object.fromEntries(
      Array.from({ length: 9 }, (_, i) => [i + 1, [1, 0, 1]]),
    ),
    itemObj: {},
    equipments: {
      1: null,
      2: null,
      3: null,
      4: null,
      5: null,
      6: null,
      7: null,
    },
    PlayerEquip: {},
    finishTaskObj: [],
    acceptTaskArray: [],
    acceptTaskOrder: [],
    taskLog: [],
    titivateObj: {},
    curGold: 1000,
    curYuanbao: 0,
    map: { savedMapID: "1004", spawnX: 0, spawnY: 0 },
  };
}

// Reserve a stable identity in the same transaction as the account-to-realm
// mapping. Only User.Create can turn that identity into a playable character.
function reserve(account, id, serverID) {
  const baseValueAy = Array(48).fill(0);
  Object.assign(baseValueAy, {0:account, 1:'', 47:[]});
  return {
    roleID:id, serverID, revision:1, creationPending:true, baseValueAy,
    curGold:0, curYuanbao:0, skillMap:{}, skillGrasp:{skillGrasp:{}, knackBag:[]},
    itemObj:{}, PlayerEquip:{}, equipments:{}, titivateObj:{},
    finishTaskObj:[], acceptTaskArray:[], acceptTaskOrder:[], taskLog:[],
    map:{savedMapID:'1004', spawnX:0, spawnY:0},
  };
}

module.exports = { initialRole, reserve, assertCompatible, legacyProfile };
