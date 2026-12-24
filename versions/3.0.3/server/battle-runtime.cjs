const O = require("./original.cjs");
const runtimes = new WeakMap();
function init() {
  const engine=O.environment(), req=engine.req;
  if (runtimes.has(engine)) return runtimes.get(engine);
  const modified=require('./module-settings.cjs').get().graspModification;
  const config=require("./effective-config.cjs");
  const data = modified ? config.battleConfig : config.nativeBattleConfig,
    cf = req("CFMgr");
  Object.assign(cf, data.properties);
  cf.dic = data.tables;
  Object.assign(req("GlobalData"), data.global);
  req("LangMgr").getText = (id) =>
    (modified ? config.skillsExtra.text : config.nativeTexts)[id] || String(id);
  const constants = require("./config/constants.json");
  cf.getConstByID = cf.getConst = (id) => constants[id] ?? null;
  const battleEntity = req("BattleEntity").prototype;
  battleEntity.addEventListener = function (name, listener) {
    this.eventBus.addListener(name, listener);
  };
  battleEntity.removeEventListener = function (listener) {
    this.eventBus.removeListener(listener);
  };
  const items = req("ItemUtils"),
    parseEq = items.parseEq;
  items.parseEq = function (id, row) {
    const equipment = parseEq.call(this, Number(id), row);
    if (equipment.crystalIds && !Array.isArray(equipment.crystalIds))
      equipment.crystalIds = null;
    return equipment;
  };
  require('../client/systems/equipment-runtime.js')(req);
  require('../client/rules/gem-reflection.js').install(req);
  const {extras, dummies} = require('./edition.cjs');
  require('../client/systems/treasure-runtime.js')(req, extras);
  require('../client/systems/combat-rules.js')(req);
  if (modified) config.patch.installCombat(req);
  require('../client/rules/inner-fusion-combat.js')(req);
  require('../client/systems/skill-order.js')(req);
  dummies?.rules.install(req);
  const runtime = {
    utils: req("MadUtils"),
    BattleSystem: req("BattleSystem"),
  };
  engine.nativeModules.set('MultiNpcBEB',req('NpcBattleEntity'));
  engine.nativeModules.set('npcData',{
    getNpcSkLvDic:require('./npc-skills.cjs'),
    initRival:(entity,data)=>runtime.utils.initRivalEntity(entity,data,entity.battleID),
    createNpcMpBE:data=>{const entity=new(req('NpcBattleEntity'))();runtime.utils.initRivalEntity(entity,data);return entity;},
  });
  runtime.BattleSystem.prototype.getNextBattleID=function(){const g=this.groupContext;return g.creatureSerial=(g.creatureSerial||1000000)+1;};
  runtime.BattleSystem.prototype.addCreature=function(source,entity){require('./battle/group-squads.cjs').addCreature(this,source,entity);};
  // Some original NPC effects use the multiplayer group interface even while
  // the original constructor is initializing a temporary two-fighter pair.
  for (const method of ["getActingGrp", "getOppGrp"]) {
    const original = runtime.BattleSystem.prototype[method];
    runtime.BattleSystem.prototype[method] = function (id) {
      const g = this.groupContext;
      let members;
      if (g) {
        const actor=this.getPlayer(id),team=method==='getActingGrp'?actor.team:3-actor.team;
        return require('./battle/group-squads.cjs').side(g,team);
      } else members = original.call(this, id);
      Object.defineProperty(members, "getAllActiveFighters", {
        value: () => members.filter((e) => !e.isDead && e.hp.remaining > 0),
        configurable: true,
      });
      Object.defineProperty(members, "getAllFighters", {
        value: () => members,
        configurable: true,
      });
      Object.defineProperty(members,"getAllDeadPlayerFighters",{value:()=>members.filter(e=>e.type===1&&(e.isDead||e.hp.remaining<=0)),configurable:true});
      return members;
    };
  }
  runtimes.set(engine,runtime);
  return runtime;
}
function snapshot(role, context = {}) {
  const degreeLv = require('./inner-degree.cjs').level(role);
  return {
    ...(role.isRogueRole
      ? {
          treasure: Object.fromEntries(
            Object.entries(role.treasure || {}).filter(([, n]) => n > 0),
          ),
          talentMap: structuredClone(role.talentMap?.data || {}),
          career: role.baseValueAy[50],
          buffs: require('./config/battle-config.json').tables.rogue_career[role.baseValueAy[50]]?.buff || [],
        }
      : {}),
    ...(context.omitPartners?{partnerSkillMap:{},happinessNum:role.marryObj?.happinessNum||0}:require("./compatibility.cjs").partnerData(role, context)),
    roleID: role.roleID,
    aiSetData: structuredClone(role.playerAI?.data||role.aiSetData||[]),
    externalTreasures:role.isRogueRole?{}:require('./inventory.cjs').externalTreasures(role),
    adminSkillIDs: require("./admin-skills.cjs").ids(role),
    baseValueAy: Object.assign(structuredClone(role.baseValueAy),{49:degreeLv,24:role.isRogueRole?role.baseValueAy[24]:require('../client/rules/cycle-data.js').hungerBase(role.marryObj?.cycleObj),...(context.multiple?{1:require('./realms.cjs').roleLabel(role)}:{})}),
    ...(role.realmUnknown?{}:require('./realms.cjs').roleInfo(role)),
    breakthroughStats: role.isRogueRole ? null : structuredClone(role.breakthroughStats || null),
    cycleObj:require('./progression.cjs').cycle(role),
    degreeLv,
    skillMap: structuredClone(role.skillMap),
    weapToSkinData: require('./skill-skins.cjs').state(role).weapToSkinData,
    equipments: structuredClone(role.equipments),
    equips: structuredClone(role.PlayerEquip),
    WeapToSkill: role.WeapToSkill || {
      1: 9,
      2: 7,
      3: 8,
      4: 1,
      5: 2,
      6: 3,
      7: 4,
      8: 5,
      9: 6,
    },
    localModules:require('./module-settings.cjs').snapshot(),
    innerFusion:Object.hasOwn(context,'innerFusion') ? context.innerFusion : require('./inner-fusion.cjs').battleProjection(role),
    skillGraspData: structuredClone(require('./grasp-policy.cjs').publicGrasp(role.skillGrasp).skillGrasp),
    veinObj: structuredClone(role.veinObj || [0, {}]),
    gemData: require("./role-gems.cjs").crystals(role),
    inherit: role.inheritObj || {},
    youngTimes: require('./age-consumables.cjs').value(role),
    itemSkill: context.multiple ? require('./dungeon-exchange.cjs').skills(role) : [],
    equipTitle: role.equipTitle || 0,
    titivateObj: role.titivateObj || {},
    wId: role.wId || 0,
    pvpType: 1,
  };
}
function create(a, b, seed, options={}) {
  const { utils, BattleSystem } = init(),
    players = [a, b].map((data) => {
      data = structuredClone(data);
      data.gemData = Object.fromEntries(
        Object.entries(data.gemData || {}).filter(([id]) => /^\d+$/.test(id)),
      );
      utils.parsePlayerData(data);
      return utils.createPlayerBattleEntity(data);
    });
  if(options.autoEnemy){players[1].hp.init();players[1].mp.init();players[1].initialHp=players[1].hp.remaining;players[1].initialHpLimit=players[1].hp.limit;players[1].auto=true;}
  const bs=require('./pvp-partners.cjs').attach(new BattleSystem(seed, ...players, 2));
  for(const entity of [...(bs.entityAs.length?bs.entityAs:[bs.entityA]),...(bs.entityBs.length?bs.entityBs:[bs.entityB])])
    if(players.some(p=>p.localFullBattleVitals)){entity.hp.init();entity.mp.init();entity.initialHp=entity.hp.remaining;entity.initialHpLimit=entity.hp.limit;}
  return bs;
}
function action(bs, roleID, data) {
  const id = String(roleID);
  switch (Number(data.Action)) {
    case 1:
      bs.castSkill(id, Number(data.param) || 0, 0, Number(data.param1) || 0);
      break;
    case 3:
      bs.breathe(id);
      break;
    case 4:
      bs.attacker.action();
      break;
    case 13:
      bs.concede(id);
      break;
    case 6:
      bs.switchPlayer(String(data.param),String(data.param1));
      break;
    default:
      bs.escape(id);
  }
}
function limits(role) {
  const { utils } = init(),
    data = snapshot(role);
  data.gemData = Object.fromEntries(
    Object.entries(data.gemData || {}).filter(([id]) => /^\d+$/.test(id)),
  );
  utils.parsePlayerData(data);
  const e = utils.createPlayerBattleEntity(data);
  return { mp: e.mp.finalValue, hp: e.hp.finalValue };
}
function player(role, extras = {}) {
  const {omitPartners,...entityExtras}=extras;
  const { utils } = init(),
    data = { ...snapshot(role, { multiple: !!extras.fuben||!!extras.multiple,omitPartners:!!omitPartners,
      ...(Object.hasOwn(extras,'innerFusion') ? {innerFusion:extras.innerFusion} : {}) }), ...entityExtras };
  data.gemData = Object.fromEntries(
    Object.entries(data.gemData || {}).filter(([id]) => /^\d+$/.test(id)),
  );
  utils.parsePlayerData(data);
  return utils.createPlayerBattleEntity(data);
}
function npc(id, extras = {}) {
  const {npc:rows} = require('./config/tables.json');
  const rules = require('./edition.cjs').dummies?.rules;
  const template = rows[id] || (rules && id === rules.groupID && rules.npc(rows[2038], id));
  if (!template) throw Error("首领不存在");
  const {utils} = init(), data = {...structuredClone(template), ...extras};
  data.fistSkill = [1, data.jineng[1]];
  data.skillID2Level = require("./npc-skills.cjs")(data);
  const e = new (O.originalRequire("NpcBattleEntity"))();
  utils.initRivalEntity(e, data);
  if (extras.shengyuanGuard) require('./battle/shengyuan-guards.cjs').configure(e, data);
  return e;
}
function pve(role, id, seed, extras = {}) {
  const { BattleSystem } = init();
  const { npcData, ...playerData } = extras;
  const a = player(role, playerData), b = npc(id, npcData);
  if (extras.manualGroup) a.auto = b.auto = 0;
  return new BattleSystem(seed, a, b, 0);
}
function pair(template,a,b){
  // Pair views share the initialized roster and random generator. Constructing
  // a full BattleSystem here would restart skills and passives on survivors.
  const bs=Object.assign(Object.create(Object.getPrototypeOf(template)),template);
  bs.entityA=a;bs.entityB=b;bs.attacker=a;bs.defender=b;
  bs.actions=[];bs.stats={};bs.dotInfos=[];bs.eventInfos=[];bs.groupAccountedDamage={};
  bs.over=false;bs.esced=false;return bs;
}
module.exports = { init, snapshot, create, action, limits, player, npc, pve, pair };
