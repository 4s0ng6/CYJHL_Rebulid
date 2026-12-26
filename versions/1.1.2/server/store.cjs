const fs = require("fs");
const { dataDir: dir } = require("./paths.cjs");
fs.mkdirSync(dir, { recursive: true });
require("./backup-files.cjs").recover(dir);
const context = new (require("async_hooks").AsyncLocalStorage)();
const realms=require('./realms.cjs');
const {capBalances} = require('../client/rules/compatibility.js');
function roleID() {
  return context.getStore() || "1";
}
function withRole(id, fn) {
  const role=db.roles[String(id)];if(role)realms.assertRole(role);
  return context.run(String(id), fn);
}
const profile = require('./role-profile.cjs');
const {initialRole} = profile;
// Production starts without an unauthenticated placeholder. Existing files are
// loaded unchanged; only an absent roles.json uses this mode-specific seed.
const storage=require('./role-storage.cjs')(dir,()=>({
  roles:require('./security.cjs').production ? {} : {1:{...profile.reserve('local',1,1),offlineStarter:true}},
}));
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
function prepareWrite(before,role,restricted=false) {
  if (!restricted) {
    capBalances(role);
    require('./sign-in.cjs').preserve(role,before);
    require('./activities.cjs').preserve(role,before);
    require('./spring-sword.cjs').preserve(role,before);
    require('./achievements.cjs').observe(role,before);
  }
  require('./equipment-capacity.cjs').validate(before,role);
}
function update(fn) {
  const before = db.roles[roleID()];
  if(!before)throw Error("角色不存在");
  realms.assertRole(before);
  const role=expireMakeup(structuredClone(before));
  fn(role);
  prepareWrite(before,role);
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
    prepareWrite(before[id],roles[id],socialOnly||mailOnly);
    if(socialOnly||mailOnly){
      const strip=r=>Object.fromEntries(Object.entries(r).filter(([k])=>!(mailOnly?['adminMail']:['social','privateChats']).includes(k)));
      if(JSON.stringify(strip(before[id]))!==JSON.stringify(strip(roles[id])))throw Error('社交更新不能改写角色属性');
    }
    roles[id].revision=(before[id].revision||0)+(socialOnly||mailOnly?0:1);
  }
  commit(roles);
  return roles;
}
function prepareAccount(account, roles, linkedID) {
  if (!require("./account-name.cjs")(account))
    throw Error("账号须为 2 至 32 个文字、数字、下划线、点或短横线");
  const serverID=realms.current();
  // A login already has the verified account's realm binding. Avoid a
  // full role scan and an extra deep copy. Never create on a broken link.
  const saved=linkedID===undefined
    ?Object.values(roles).find(r=>r.baseValueAy[0]===account&&realms.roleServer(r)===serverID)
    :roles[linkedID];
  if (linkedID!==undefined) {
    if (!saved || saved.roleID!==linkedID || saved.baseValueAy[0]!==account || realms.roleServer(saved)!==serverID)
      throw Error('账号与角色映射不匹配');
    realms.assertRole(saved);
  }
  if (saved) profile.assertCompatible(saved);
  // Old role IDs remain in battle records and delayed requests after deletion.
  const floor = db.maxDeletedRoleID ?? 0;
  if (!Number.isSafeInteger(floor) || floor < 0) throw Error('已删除角色编号记录无效，已保留原数据');
  // Only the placeholder from a brand new local database gets the starter.
  // Imported roles, other realms and recreated characters keep their own progress.
  const starter = saved?.offlineStarter === true && saved.creationPending && saved.roleID === 1 &&
    serverID === 1 && account === 'local' && saved.revision === 1;
  const role = starter ? require('./starter.cjs')(initialRole()) : saved ? structuredClone(saved) :
    profile.reserve(account, Math.max(floor, ...Object.keys(roles).map(Number)) + 1, serverID);
  if (role.creationPending) return {role, changed: !saved};
  let changed=starter||!saved,adminChanged=false;
  // Workshop gear already uses native inventory rows. Only the obsolete
  // dismantling ledger and its client acknowledgement expire on login.
  if (Object.hasOwn(role,'moduleEquipmentOrigins') || Object.hasOwn(role,'moduleEquipmentRevision')) {
    delete role.moduleEquipmentOrigins;
    delete role.moduleEquipmentRevision;
    changed = true;
  }
  if (role.veinObj === undefined) {
    role.veinObj = [0, {}];
    changed = adminChanged = true;
  }
  // Resolve at login because several services also use the role store.
  function apply(migrate, affectsAdmin=false) {
    if (!migrate(role)) return;
    changed=true;
    adminChanged ||= affectsAdmin;
  }
  const partners=require('./compatibility.cjs');
  apply(require('../client/rules/cycle-data.js').migrate);
  apply(require('./navigation.cjs').migrate);
  apply(partners.migratePartners);
  apply(partners.migrateSpouse,true);
  apply(require('./skill-loadout.cjs').normalize);
  apply(require('./training-rules.cjs').migrate);
  apply(require('./skill-skins.cjs').migrate);
  apply(capBalances,true);
  // Preserve pre-108 overflow equipment. Retire only the synthetic world
  // items, keeping their counts outside both inventory and the native run.
  if (Object.hasOwn(role,'equipmentCapacity')) { delete role.equipmentCapacity; changed=true; }
  const {retiredWorldItem}=require('./inventory.cjs');
  for (const [id,n] of Object.entries(role.itemObj || {})) if (retiredWorldItem(id)) {
    (role.retiredWorldTreasures ??= {})[id]=n;
    delete role.itemObj[id];
    changed=true;
  }
  if(require('./achievements.cjs').observe(role,saved))changed=true;
  if(require('./solo-state.cjs').reconcile(saved,role))changed=true;
  if(changed){role.revision=(role.revision||0)+1;if(adminChanged)role.adminRevision=(role.adminRevision||0)+1;}
  return {role,changed};
}
function ensureAccount(account,linkedID) {
  const {role,changed}=prepareAccount(account,db.roles,linkedID);
  if(changed)commit({[role.roleID]:role});
  return role.roleID;
}
function accountTransaction() {
  const before=db, next={...db,roles:{...db.roles}};
  return {
    deleteRole(id) {
      const role=next.roles[id];
      realms.assertRole(role);
      profile.assertCompatible(role);
      if (role.roleID!==id || role.creationPending) throw Error('只能删除已完成建角的角色');
      const floor=next.maxDeletedRoleID ?? 0;
      if (!Number.isSafeInteger(floor) || floor<0) throw Error('已删除角色编号记录无效，已保留原数据');
      next.maxDeletedRoleID=Math.max(floor,id);
      delete next.roles[id];
      // Release friend slots and pending requests in this checkpoint. Like
      // socialOnly updates, this does not invalidate unrelated game saves.
      for (const [key,other] of Object.entries(next.roles)) {
        const social=other.social;
        if (!social?.friends?.[id] && !social?.requests?.[id] && !social?.red?.includes(id)) continue;
        const updated=structuredClone(social);
        delete updated.friends?.[id];
        delete updated.requests?.[id];
        if (updated.red) updated.red=updated.red.filter(value=>value!==id);
        next.roles[key]={...other,social:updated};
      }
    },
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
  const next=require('./save-schema.cjs').adapt(structuredClone(snapshot));
  storage.adopt(next);
  db=next;
}

function identity() {
  const role=db.roles[roleID()];
  if(!role)throw Error('角色不存在');
  realms.assertRole(role);
  return {name:role.baseValueAy[1],revision:role.revision??0,...(role.creationPending?{creationPending:true}:{})};
}
// Only the fields that cannot be reconstructed from the native models.
// Never hand the browser a reference to the authoritative role or its ledgers.
function saveBase(){
  const role=db.roles[roleID()];
  if(!role)throw Error('角色不存在');
  realms.assertRole(role);
  return {roleID:role.roleID,serverID:realms.roleServer(role),revision:role.revision,adminRevision:role.adminRevision??0,
    busy:!!(role.training||role.skillBreak||role.woodTraining||role.gathering),
    baseValueAy:role.baseValueAy.slice(),creationVersion:role.creationVersion,
    readingLearned:!!role.skillMap?.[9]};
}
function globalList({createdOnly=false}={}) {
  return Object.values(db.roles).filter(r=>!createdOnly||!r.creationPending).map((r) => ({
    roleID: r.roleID,
    serverID: realms.roleServer(r),
    ...realms.roleInfo(r),
    account: r.baseValueAy[0],
    name: r.baseValueAy[1],
    ...(r.creationPending?{creationPending:true}:{}),
  }));
}
function list(options){return globalList(options).filter(r=>realms.global()||r.serverID===realms.current());}
// Login only needs the scene and current revision. The native quicklogin
// command will obtain the full character once it has selected the server.
let expeditionMaps;
function loginMap(role){
  if (role.creationPending) return role.map;
  if (role.instanceRun) return {savedMapID:role.instanceRun.id===1?'40001':'1137',spawnX:0,spawnY:0};
  if (!expeditionMaps) {
    const {Rogue_trunk,rogue_level}=require('./config/battle-config.json').tables;
    expeditionMaps=new Set(Object.values(Rogue_trunk).flatMap(row=>row.maps));
    for (const row of Object.values(rogue_level)) expeditionMaps.add(row.prepare);
  }
  return expeditionMaps.has(Number(role.map?.savedMapID))
    ?role.rogueRun?.returnMap||{savedMapID:'1004',spawnX:0,spawnY:0}:role.map;
}
function loginEntry(){
  const role=db.roles[roleID()];
  if(!role)throw Error('角色不存在');
  realms.assertRole(role);
  return {roleID:role.roleID,serverID:realms.roleServer(role),revision:role.revision,
    creationPending:role.creationPending===true,map:structuredClone(loginMap(role)),
    titles:[...require('./collections.cjs').titleIDs]};
}
function loadGame() {
  const role = get();
  if (role.creationPending) return {...role, eRet:1, localModules:require('./module-settings.cjs').snapshot()};
  role.map=loginMap(role);
  const now = Date.now();
  if (role.profile && role.skillGrasp && !role.skillGrasp.skillGrasp)
    role.skillGrasp = {
      skillGrasp: role.skillGrasp,
      knackBag: role.knackBag || [],
    };
  // Adapt malformed legacy socket markers only in the detached login view.
  for (const row of Object.values(role.PlayerEquip || {}))
    if (row?.[0]===2 && row[3] && !Array.isArray(row[3])) row[3]=0;
  if (role.housekeeper && typeof role.housekeeper === 'object' && !Array.isArray(role.housekeeper))
    role.housekeeper=require('./butler.cjs').view(role.housekeeper,now);
  const publicRole={...role};delete publicRole.soloBattle;delete publicRole.crossPvpPending;delete publicRole.endless;delete publicRole.innerFusion;
  delete publicRole.rogueHonor;
  delete publicRole.retiredWorldTreasures;
  return {
    ...publicRole,
    finishTaskObj:require('./navigation.cjs').visibleTasks(role),
    ...require('./inner-degree.cjs').projection(role),
    ...require('./rogue/honor.cjs').loginProjection(role,now),
    localModules:require('./module-settings.cjs').snapshot(),
    skillGrasp:require('./grasp-policy.cjs').publicGrasp(role.skillGrasp),
    eRet: 1,
    // Native MarryModel reads the house and bed only inside its proposeNpc
    // branch. Project empty family lists for homeowners with no spouse.
    marryObj:{...(role.marryObj?.houseObj||role.marryObj?.bedLevel!==undefined||role.marryObj?.proposeNpc?
      {proposeNpc:[],leaveNpc:[],dropNpcID:[],houseObj:{},bedLevel:0,receiveNpc:0,marryNpc:0,happinessNum:0}:{}),
      ...(role.marryObj||{}),cycleObj:require('./progression.cjs').cycle(role),maxWuxin:require('./progression.cjs').maxWisdom(role)},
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
    ...(role.creationVersion === 1 ? {} : {closeGuide:1}),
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
  loginEntry,
  dir,
  initialRole,
  withRole,
  withServer:realms.withServer,
  serverID:realms.current,
  withGlobal:realms.withGlobal,
  globalList,
  identity,
  saveBase,
  roleID,
  ensureAccount,
  accountTransaction,
  restore,
  list,
};
