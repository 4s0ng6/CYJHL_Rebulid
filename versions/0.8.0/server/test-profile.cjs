const tables = require("./config/tables.json");
const systems = require("./config/systems.json");
const social = require("./config/social.json").tables;
const VERSION = "test-600-v10";
function configure(role) {
  role.profile = VERSION;
  require("./rogue/progression.cjs").configure(role);
  Object.assign(role, require("./skill-catalog.cjs").profile());
  role.skillGrasp = { skillGrasp: role.skillGrasp, knackBag: role.knackBag };
  delete role.knackBag;
  role.baseValueAy[3] = 1;
  role.baseValueAy[21] = 100;
  role.baseValueAy[41] = 0;
  role.realm = 5;
  role.equipmentCapacity = 999;
  delete role.equipmentLevelCap;
  role.baseValueAy[49] = 5;
  role.baseValueAy[32] = Math.min(600, role.baseValueAy[32]);
  require("./collections.cjs").configure(role);
  role.mountsObj = {
    ...Object.fromEntries(Object.keys(social.mount).map((id) => [id, 0])),
    ...(role.mountsObj || {}),
    e: role.mountsObj?.e || 0,
  };
  const favor = Math.max(
    100,
    ...Object.values(social.friend_affection).map(
      (x) => Number(x.affection) || 0,
    ),
  );
  role.friendPartners = Object.fromEntries(
    Object.values(social.Friend)
      .filter((f) => f.type === 2 || f.id === 35)
      .map((f) => {
        const caps = String(
            social.Friend_attribute[f.content]?.levellimit || "500",
          )
            .split("|")
            .map(Number)
            .filter((n) => n > 0),
          max = Math.max(...caps);
        return [
          f.id,
          {
            id: f.id,
            type: f.type,
            s: 0,
            ln: caps.lastIndexOf(max),
            fs: 0,
            ws: {},
            lv: max,
            currentLvLimit: max,
            nextLvLimit: 0,
            isBreak: 0,
            dType: 0,
            dData: {},
            gt: 0,
            favor,
            ts: [],
          },
        ];
      }),
  );
  role.monthCardEnd ||= Date.now() + 365 * 86400000;
  role.itemObj[4745] = Math.max(role.itemObj[4745] || 0, 999);
  role.itemObj[10412] = Math.max(role.itemObj[10412] || 0, 10000);
  role.gemData ||= { bd: [0, 0], jc: 0 };
  for (const id of [4252, 4253, 4254, 6229, 7011, 9985])
    role.itemObj[id] = Math.max(role.itemObj[id] || 0, 10000);
  for (const cfg of Object.values(systems.copyconstant))
    if (cfg.type !== 99 && tables.item[cfg.item?.[0]])
      role.itemObj[cfg.item[0]] = Math.max(
        role.itemObj[cfg.item[0]] || 0,
        10000,
      );
  role.marryObj = {
    maxWuxin: [role.baseValueAy[10], 0],
    proposeNpc: [15362],
    rentGroup: 0,
    weddType: 0,
    houseObj: {},
    receiveNpc: 0,
    marryNpc: 15362,
    happinessNum: favor,
    leaveNpc: [],
    dropNpcID: [],
    bodyState: 0,
    cycleObj: [],
    wifeobj: { eid: 0, exp: 0, lv: 500, fasion: {} },
  };
  const defaults = {
    1: 9,
    2: 1110,
    3: 1034,
    4: 1000,
    5: 1100,
    6: 1105,
    7: 1097,
    8: 1107,
    9: 1270,
  };
  role.WeapToSkill ||= {};
  for (const [type, id] of Object.entries(defaults))
    if (!role.WeapToSkill[type] || role.WeapToSkill[type] < 10)
      role.WeapToSkill[type] = id;
  role.partnerAffinity = Object.fromEntries(
    Object.values(social.Friend).map((f) => [f.content, favor]),
  );
  role.setting = [0, 0, 0];
  meridians(role);
  appearance(role);
  return role;
}
function appearance(role) {
  if(!role.profile || role.appearanceProfileVersion===1)return false;
  const b=role.baseValueAy,C=require('./config/constants.json');
  b[21]=Math.ceil(Math.max(100+b[41],100-(b[39]??b[9])*C[17]+b[41]*C[18]));
  role.appearanceProfileVersion=1;
  return true;
}
function meridians(role) {
  if (role.meridianProfileVersion === "0.4.0") return false;
  role.veinObj = [role.profile ? 20000000 : (Number(role.veinObj?.[0]) || 0), {}];
  role.meridianProfileVersion = "0.4.0";
  return true;
}
function baseDefaults(role) {
  if (!role.profile || role.baseDefaultsVersion === '0.5.1') return false;
  const b=role.baseValueAy;
  for(let i=0;i<4;i++)b[7+i]=b[37+i]=10;
  b[11]=b[12]=b[15]=b[16]=0;b[17]=100;b[20]=23;b[22]=1000;b[32]=6000;
  role.breakthroughStats={level:600,hp:6880,mp:1600};
  // Current reserves are distinct from base attributes: start at the computed
  // full capacity, including the original skill and age bonuses.
  const player=require('./battle-runtime.cjs').player(role);
  b[27]=b[28]=player.hp.finalValue;b[29]=player.mp.finalValue;
  role.baseDefaultsVersion='0.5.1';
  return true;
}
function create(account, id, role) {
  role.roleID = id;
  role.baseValueAy[0] = account;
  role.baseValueAy[1] = ("测试侠客" + (account.slice(4) || "一")).slice(0, 16);
  configure(role);
  role.veinObj = [20000000, {}];
  role.finishTaskObj = Object.values(tables.tasknew)
    .filter((t) => !Number(t.Repeat))
    .map((t) => t.TaskID + ",0");
  role.taskLog = Object.values(tables.tasknew)
    .filter((t) => !Number(t.Repeat) && t.Record)
    .map((t) => "1," + t.TaskID);
  role.baseValueAy[18] = 1e9;
  role.baseValueAy[34] = 1e8;
  role.baseValueAy[35] = 1e8;
  role.baseValueAy[32] = 600;
  role.curGold = 100000;
  role.masters = [1003];
  // Supply original food, medicine and system materials for repeatable testing.
  for (const id of [
    3547, 4254, 6229, 7011, 6490, 6491, 6492, 6493, 6494, 6495, 6496,
  ])
    if (tables.item[id]) role.itemObj[id] = 10000;
  for (const item of Object.values(tables.item))
    if (item.Type !== 1 && [1, 2, 3, 4].includes(item.Effect) && item.ID < 4000)
      role.itemObj[item.ID] = 99;
  role.map = { savedMapID: "1003", spawnX: 0, spawnY: 0 };
  role.vigor = 10000;
  require("./test-equipment.cjs").migrate(role);
  baseDefaults(role);
  return role;
}
module.exports = { create, configure, meridians, appearance, baseDefaults, VERSION };
