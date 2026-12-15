const fs = require("fs");
const path = require("path");
const { root } = require("./original.cjs");
const dir = path.resolve(process.env.BZ_DATA_DIR || path.join(root, "data"));
fs.mkdirSync(dir, { recursive: true });
require("./backup-files.cjs").recover(dir);
const context = new (require("async_hooks").AsyncLocalStorage)();
const realms=require('./realms.cjs');
const resourceLimits = require('../client/rules/player-resource-limits.js');
function roleID() {
  return context.getStore() || "1";
}
function withRole(id, fn) {
  const role=db.roles[String(id)];if(role)realms.assertRole(role);
  return context.run(String(id), fn);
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
    15: 20,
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
// Production starts without an unauthenticated placeholder. Existing files are
// loaded unchanged; only an absent roles.json uses this mode-specific seed.
const storage=require('./role-storage.cjs')(dir,()=>({roles:require('./security.cjs').production?{}:{1:initialRole()}}));
let db=storage.load();
function commit(roles){
  for(const [id,role]of Object.entries(roles)){
    const before=db.roles[id];realms.assertRole(role);
    if(String(role.roleID)!==id||before&&realms.roleServer(before)!==realms.roleServer(role))throw Error('角色身份和服务器归属不可修改');
  }
  for(const [id,role]of Object.entries(roles))require('./solo-state.cjs').reconcile(db.roles[id],role);
  const next={...db,roles:{...db.roles,...roles}};storage.commit(roles,next);db=next;
}
function expireMakeup(role){
  if (role.rogueHonor) require('./rogue/honor.cjs').expireRankTitles(role,Date.now());
  if(role.titivateExpiresAt&&role.titivateExpiresAt<=Date.now()){
    for(const slot of [1,2,3,4])delete role.titivateObj[slot];
    delete role.titivateExpiresAt;
  }
  return role;
}
function get() {
  if (!db.roles[roleID()]) throw Error("角色不存在");
  realms.assertRole(db.roles[roleID()]);
  return expireMakeup(structuredClone(db.roles[roleID()]));
}
function update(fn) {
  const before = db.roles[roleID()];
  if(!before)throw Error("角色不存在");
  realms.assertRole(before);
  const role=expireMakeup(structuredClone(before));
  fn(role);
  resourceLimits.apply(role);
  require('./sign-in.cjs').preserve(role,before);
  require('./activities.cjs').preserve(role,before);
  require('./spring-sword.cjs').preserve(role,before);
  require('./achievements.cjs').observe(role,before);
  require("./equipment.cjs").normalizeSockets(role);
  require("./equipment-capacity.cjs").validate(before, role);
  role.revision++;
  commit({[roleID()]:role});
  return get();
}
function updateMany(ids, fn, {socialOnly=false,mailOnly=false}={}) {
  const unique=[...new Set(ids.map(id=>String(id)))];
  const before=Object.fromEntries(unique.map(id=>[id,withRole(id,()=>get())]));
  const roles=structuredClone(before);
  fn(roles);
  for(const id of unique){
    if (!socialOnly && !mailOnly) resourceLimits.apply(roles[id]);
    if(!socialOnly&&!mailOnly)require('./sign-in.cjs').preserve(roles[id],before[id]);
    if(!socialOnly&&!mailOnly)require('./activities.cjs').preserve(roles[id],before[id]);
    if(!socialOnly&&!mailOnly)require('./spring-sword.cjs').preserve(roles[id],before[id]);
    if(!socialOnly&&!mailOnly)require('./achievements.cjs').observe(roles[id],before[id]);
    require('./equipment.cjs').normalizeSockets(roles[id]);
    require('./equipment-capacity.cjs').validate(before[id],roles[id]);
    if(socialOnly||mailOnly){
      const strip=r=>Object.fromEntries(Object.entries(r).filter(([k])=>!(mailOnly?['adminMail']:['social','privateChats']).includes(k)));
      if(JSON.stringify(strip(before[id]))!==JSON.stringify(strip(roles[id])))throw Error('社交更新不能改写角色属性');
    }
    roles[id].revision=(before[id].revision||0)+(socialOnly||mailOnly?0:1);
  }
  commit(roles);
  return roles;
}
function prepareAccount(account, roles) {
  if (!require("./account-name.cjs")(account))
    throw Error("账号须为 2 至 32 个文字、数字、下划线、点或短横线");
  const serverID=realms.current();
  const saved=Object.values(roles).find(r=>r.baseValueAy[0]===account&&realms.roleServer(r)===serverID);
  const role=saved?structuredClone(saved):require('./test-profile.cjs').create(account,Math.max(0,...Object.keys(roles).map(Number))+1,initialRole());
  if(!saved)role.serverID=serverID;
  let changed=!saved,adminChanged=false;
  // Workshop gear already uses native inventory rows. Only the obsolete
  // dismantling ledger and its client acknowledgement expire on login.
  if (Object.hasOwn(role,'moduleEquipmentOrigins') || Object.hasOwn(role,'moduleEquipmentRevision')) {
    delete role.moduleEquipmentOrigins;
    delete role.moduleEquipmentRevision;
    changed = true;
  }
  if(role.profile&&role.profile!==require('./test-profile.cjs').VERSION){require('./test-profile.cjs').configure(role);changed=adminChanged=true;}
  const migrations=[
    ['./seven-school-migration.cjs','migrate',true],
    ['../client/rules/cycle-data.js','migrate'],
    ['./compatibility.cjs','migrate'],['./test-profile.cjs','meridians',true],['./test-profile.cjs','appearance',true],
    ['./washing.cjs','migrate'],['./navigation.cjs','migrate'],['./equipment.cjs','migrate'],
    ['./compatibility.cjs','migratePartners'],['./gems.cjs','migrate'],['./home.cjs','migrate'],['./butler.cjs','migrate'],
    ['./test-equipment.cjs','migrate'],['./rogue/progression.cjs','migrate'],['./skill-loadout.cjs','normalize'],['./test-profile.cjs','baseDefaults',true],['./training-rules.cjs','migrate'],['./skill-skins.cjs','migrate']
  ];
  for(const [file,method,admin]of migrations)if(require(file)[method](role)){changed=true;adminChanged||=!!admin;}
  if (resourceLimits.apply(role)) changed = true;
  if(require('./achievements.cjs').observe(role,saved))changed=true;
  if(require('./solo-state.cjs').reconcile(saved,role))changed=true;
  if(changed){role.revision=(role.revision||0)+1;if(adminChanged)role.adminRevision=(role.adminRevision||0)+1;}
  return {role,changed};
}
function ensureAccount(account) {
  const {role,changed}=prepareAccount(account,db.roles);
  if(changed)commit({[role.roleID]:role});
  return role.roleID;
}
function accountTransaction() {
  const before=db, next={...db,roles:{...db.roles}};
  return {
    transferRole(id, destinationID) {
      const role=next.roles[String(id)];
      realms.assertRole(role);
      realms.withServer(destinationID,()=>{});
      next.roles[String(id)]=require('./realm-transfer.cjs').move(role,destinationID);
    },
    ensureAccount(account) {
      const {role,changed}=prepareAccount(account,next.roles);
      if(changed)next.roles[role.roleID]=role;
      return role.roleID;
    },
    commit(accounts) {
      if(db!==before)throw Error('角色数据已更新，请重试账号操作');
      const checkpoint=storage.checkpointData(next);
      require('./backup-files.cjs').commit(dir,{roles:checkpoint,accounts});
      storage.adopt(checkpoint);
      db=checkpoint;
    },
  };
}
function restore(snapshot) {
  const next=structuredClone(snapshot);
  storage.adopt(next);
  db=next;
}

function globalList() {
  return Object.values(db.roles).map((r) => ({
    roleID: r.roleID,
    serverID: realms.roleServer(r),
    ...realms.roleInfo(r),
    account: r.baseValueAy[0],
    name: r.baseValueAy[1],
  }));
}
function list(){return globalList().filter(r=>realms.global()||r.serverID===realms.current());}
function loadGame() {
  const role = get();
  const rogueMaps = new Set(Object.values(require("./config/battle-config.json").tables.Rogue_trunk).flatMap(t=>t.maps));
  if (rogueMaps.has(Number(role.map?.savedMapID)) || Object.values(require("./config/battle-config.json").tables.rogue_level).some(l=>l.prepare===Number(role.map?.savedMapID)))
    role.map = role.rogueRun?.returnMap || {savedMapID:"1004",spawnX:0,spawnY:0};
  const now = Date.now();
  if (role.instanceRun)
    role.map = {
      savedMapID: role.instanceRun.id === 1 ? "40001" : "1137",
      spawnX: 0,
      spawnY: 0,
    };
  if (role.profile && role.skillGrasp && !role.skillGrasp.skillGrasp)
    role.skillGrasp = {
      skillGrasp: role.skillGrasp,
      knackBag: role.knackBag || [],
    };
  const publicRole={...role};delete publicRole.soloBattle;delete publicRole.crossPvpPending;delete publicRole.endless;
  delete publicRole.rogueHonor;
  return {
    ...publicRole,
    ...require('./rogue/honor.cjs').loginProjection(role,now),
    localModules:require('./module-settings.cjs').snapshot(),
    innerFusion:require('./inner-fusion.cjs').battleProjection(role),
    skillGrasp:require('./grasp-policy.cjs').publicGrasp(role.skillGrasp),
    eRet: 1,
    marryObj:{...(role.marryObj||{}),cycleObj:require('./progression.cjs').cycle(role),maxWuxin:require('./progression.cjs').maxWisdom(role)},
    washTimes:role.washTimes||0,
    skillSkinData:require('./skill-skins.cjs').state(role),
    achieveRateId:require('./achievements.cjs').rank(role),
    homeID:require('./garden.cjs').homeID(role),
    achievementData:require('./achievements.cjs').clientState(role),
    goodAndEvilData:{prestige:0,contribution:0,...role.goodAndEvilData,type:role.goodAndEvilData?.type||0},
    // SaveDataMgr decodes both relationship maps from this nested protocol field.
    intimacyMap: {
      intimacyMap: role.intimacyMap || {},
      schoolIntimacyMap: role.schoolIntimacyMap || {},
    },
    endMonthCardTime: role.monthCardEnd || 0,
    ...require('./training-rules.cjs').remaining(role,now),
    serverTime: now,
    serverFormatTime: new Date(now).toISOString(),
    OnhookObj: {
      ...require('./onhook.cjs').state(role,now),
      youngTimes:require('./age-consumables.cjs').value(role),
      curGold: role.curGold,
      curYuanbao: role.curYuanbao,
      curJetton: role.curJetton || 0,
      ...require('./casino.cjs').exchangeInfo(role),
      endMonthCardTime: role.monthCardEnd || 0,
    },
    closeGuide: 1,
    branchId: role.branchId || 1,
    originId: role.originId || 1,
    ...require('./activities.cjs').state(role,now),
    SevenDaysArr:require('./sign-in.cjs').view(role,now).SevenDaysArr,
    advertSharingSwitch: [false, false, false, false, false],
    stealState: 0,
    stealFlag: 1,
    setting: role.setting || [0, 0, 0],
  };
}
module.exports = {
  snapshot: () => structuredClone(db),
  reload: () => {
    db = storage.load();
  },
  get,
  update,
  updateMany,
  loadGame,
  dir,
  initialRole,
  withRole,
  withServer:realms.withServer,
  serverID:realms.current,
  withGlobal:realms.withGlobal,
  globalList,
  roleID,
  ensureAccount,
  accountTransaction,
  restore,
  list,
};
