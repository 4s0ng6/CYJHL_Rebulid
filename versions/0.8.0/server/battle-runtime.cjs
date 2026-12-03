const O = require("./original.cjs");
let runtime;
function init() {
  if (runtime) return runtime;
  const data = require("./effective-config.cjs").battleConfig,
    cf = O.originalRequire("CFMgr");
  Object.assign(cf, data.properties);
  cf.dic = data.tables;
  Object.assign(O.originalRequire("GlobalData"), data.global);
  O.originalRequire("LangMgr").getText = (id) =>
    require("./effective-config.cjs").skillsExtra.text[id] || String(id);
  const constants = require("./config/constants.json");
  cf.getConstByID = cf.getConst = (id) => constants[id] ?? null;
  const battleEntity = O.originalRequire("BattleEntity").prototype;
  battleEntity.addEventListener = function (name, listener) {
    this.eventBus.addListener(name, listener);
  };
  battleEntity.removeEventListener = function (listener) {
    this.eventBus.removeListener(listener);
  };
  const items = O.originalRequire("ItemUtils"),
    parseEq = items.parseEq;
  items.parseEq = function (id, row) {
    const equipment = parseEq.call(this, Number(id), row);
    if (equipment.crystalIds && !Array.isArray(equipment.crystalIds))
      equipment.crystalIds = null;
    return equipment;
  };
  require('../client/systems/equipment-runtime.js')(O.originalRequire);
  require('../client/rules/gem-reflection.js').install(O.originalRequire);
  require('../client/systems/combat-rules.js')(O.originalRequire);
  require('../client/rules/shengyuan-artifacts.js').installNative(O.originalRequire);
  require('../client/rules/five-school-combat.js')(O.originalRequire,require('./effective-config.cjs').definitions);
  require('../client/rules/five-school-advanced.js')(O.originalRequire,require('./effective-config.cjs').definitions);
  require('../client/rules/seven-school-extra.js')(O.originalRequire,require('./effective-config.cjs').definitions);
  require('../client/rules/native-school-combat.js')(O.originalRequire,require('../client/rules/native-school-data.js'));
  require('../client/rules/four-school-combat.js')(O.originalRequire,require('../client/rules/four-school-data.js'));
  require('../client/rules/final-grasp-combat.js')(O.originalRequire,require('../client/rules/final-grasp-data.js'));
  require('../client/rules/final-grasp-poison.js')(O.originalRequire,require('../client/rules/final-grasp-data.js'));
  require('../client/systems/treasure-runtime.js')(O.originalRequire);
  require('../client/systems/skill-order.js')(O.originalRequire);
  const damage=O.originalRequire('DataSkill').prototype,calculate=damage.dmgAlgorithm;
  damage.dmgAlgorithm=function(...args){return this.owner.localDummy?0:calculate.apply(this,args);};
  for (const name of ["BattleEntity", "PlayerBattleEntity"]) {
    const entity = O.originalRequire(name).prototype,
      skillLevel = entity.getSkillLv;
    entity.getSkillLv = function (id) {
      const direct = skillLevel.call(this, id);
      if (direct) return direct;
      const seen = new Set();
      let next = Number(id);
      while (next && !seen.has(next)) {
        seen.add(next);
        next = data.tables.skill[next]?.Replace;
        if (next) {
          const lv = skillLevel.call(this, next);
          if (lv) return lv;
        }
      }
      return direct;
    };
  }
  runtime = {
    utils: O.originalRequire("MadUtils"),
    BattleSystem: O.originalRequire("BattleSystem"),
  };
  O.registerNativeModule('MultiNpcBEB',O.originalRequire('NpcBattleEntity'));
  O.registerNativeModule('npcData',{
    getNpcSkLvDic:require('./npc-skills.cjs'),
    initRival:(entity,data)=>runtime.utils.initRivalEntity(entity,data,entity.battleID),
    createNpcMpBE:data=>{const entity=new(O.originalRequire('NpcBattleEntity'))();runtime.utils.initRivalEntity(entity,data);return entity;},
  });
  runtime.BattleSystem.prototype.getNextBattleID=function(){const g=this.groupContext;return g.creatureSerial=(g.creatureSerial||1000000)+1;};
  runtime.BattleSystem.prototype.addCreature=function(source,entity){require('./battle/group-squads.cjs').addCreature(this,source,entity);};
  const createPlayer = runtime.utils.createPlayerBattleEntity;
  const currentSkills = battleEntity.getCurrentUltimateSkills;
  battleEntity.getCurrentUltimateSkills = function () {
    return [
      ...new Set([
        ...currentSkills.call(this),
        ...(this.localAdminSkills || []).filter(
          (id) => this.getSkillLv(id) > 0,
        ),
      ]),
    ];
  };
  runtime.utils.createPlayerBattleEntity = function (data) {
    const player = createPlayer.call(this, data);
    player.localAdminSkills = data.adminSkillIDs || [];
    // The original factory always starts at 13; the local editor exposes the
    // stored starting age. Keep elapsed game time as the original age bonus.
    player.age.baseValue = data.ageBase ?? 13;
    player.curAge = player.age.finalValue;
    player.hp.remaining = Math.min(player.hp.remaining, player.hp.finalValue);
    player.hp.limit = Math.min(player.hp.limit, player.hp.finalValue);
    player.mp.remaining = Math.min(player.mp.remaining, player.mp.finalValue);
    return player;
  };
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
  return runtime;
}
function snapshot(role, context = {}) {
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
    baseValueAy: Object.assign(structuredClone(role.baseValueAy),{24:role.isRogueRole?role.baseValueAy[24]:require('../client/rules/cycle-data.js').hungerBase(role.marryObj?.cycleObj),...(context.multiple?{1:require('./realms.cjs').roleLabel(role)}:{})}),
    ...(role.realmUnknown?{}:require('./realms.cjs').roleInfo(role)),
    breakthroughStats: role.isRogueRole ? null : structuredClone(role.breakthroughStats || null),
    cycleObj:require('./progression.cjs').cycle(role),
    degreeLv: Number(role.realm ?? role.baseValueAy[49])||0,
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
    skillGraspData: structuredClone(role.skillGrasp?.skillGrasp || {}),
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
    data = { ...snapshot(role, { multiple: !!extras.fuben||!!extras.multiple,omitPartners:!!omitPartners }), ...entityExtras };
  data.gemData = Object.fromEntries(
    Object.entries(data.gemData || {}).filter(([id]) => /^\d+$/.test(id)),
  );
  utils.parsePlayerData(data);
  return utils.createPlayerBattleEntity(data);
}
function npc(id, extras = {}) {
  const { utils } = init(),
    T = require("./config/tables.json"),
    data = T.npc[id] ? { ...structuredClone(T.npc[id]), ...extras } : null;
  if (!data) throw Error("首领不存在");
  data.fistSkill = [1, data.jineng[1]];
  data.skillID2Level = require("./npc-skills.cjs")(data);
  const e = new (O.originalRequire("NpcBattleEntity"))();
  utils.initRivalEntity(e, data);
  if(Number(id)===require('./training-group.cjs').npcID)require('./training-group.cjs').configure(e);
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
