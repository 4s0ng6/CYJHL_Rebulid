// Version-owned consumer contracts. Keep these beside the implementation; the
// content tool checks them before producing a candidate, without loading stores.
const raw = (table, fields = '', rows) => ({file:'battle-config.json',table,fields:fields.split(' ').filter(Boolean),...(rows?{rows}:{})});
const view = (file, table, fields = '', rows) => ({file,table,fields:fields.split(' ').filter(Boolean),...(rows?{rows}:{})});
const values = (file, rows) => ({file,table:null,fields:[],rows,valueType:'number'});
const medicineFields='ID Type Effect Property1 Data1 Property2 Data2 Property3 Data3 Property4 Data4 Property5 Data5';
const mapMedicines=[3316,4934,4984,6019,6020,6021,6022,6023,6024,6025,6026,6027,6028,6034];
const endlessArenas=[3,255,263,273,274,275];
const endlessTrials=[252,253,254,266,267,268,270,271,272,276,277,278];
const endlessBosses=require('../client/rules/endless-cycle.js').bosses;
const rogueSceneTasks=require('./rogue/scene-tasks.cjs');
const {patch, graspFeature, skippedLockEvent, dummies} = require('./edition.cjs');
const {crystals, hookAliases} = require('../client/rules/compatibility.js');
const crystalDrops = require('./crystal-boxes.cjs').drops;
const tradeBridge=['server/game.cjs','server/main.cjs','server/gameplay-inventory.cjs','server/consumable-quantity.cjs',
  'server/equipment-id.cjs','client/app/core/battle-envelopes.js','client/app/features/inventory.js',
  'client/rules/compatibility.js','client/systems/content-contract.js'];
const tradeTests=['test/world-trades.cjs','test/ice-bed-browser.cjs','test/content-pairing.cjs'];
const stoneSkills=[raw('exchange','id type npc item num cost limit',[2101,2102,2103,2104,2105,2106]),
  raw('item','ID Effect Data1',[10352,10353,10354,10355,10356,10357]),
  raw('elite_npc','id fuben map',[16782]),view('skills-extra.json','text','',[216635,2305575,2305576,2305577,2305578,2305579,2305580])];
const optional = (...files) => skippedLockEvent ? files : [];
module.exports = {schemaVersion:1, checkImplementation:true, features:{
  ...(patch ? {graspModification:graspFeature({raw,view,values,patch})} : {}),
  ...(skippedLockEvent ? {localExtras:{
    tests:['test/online-rules.cjs','test/source-kit-variants.py','test/release-210-ui.cjs','test/group-speed.cjs','test/solo-battle.cjs',
      'test/solo-client.cjs','test/group-animation-browser.cjs','test/inn.cjs','test/achievement-claim-all.cjs',
      'test/shengyuan-hell.cjs','test/battle-revisions.cjs','test/ice-bed-browser.cjs',
      'test/scene-interactions.cjs','test/role-entry-browser.cjs'],
    modules:['client/rules/training-dummies.js','client/app/edition.js',
      'client/app/core/runtime.js','client/app/features/group-dialogue.js','client/rules/compatibility.js',
      'server/battle/group-round.cjs','server/content.cjs','server/admin-modules.cjs','admin/modules.js',
      'client/app/features/training-dummies.js','client/app/features/wood-training.js','client/app/features/group-battle.js',
      'client/app/systems.js','client/app/features/achievements.js',
      'server/edition.cjs','server/training-dummies.cjs','server/battle-runtime.cjs','server/solo-battle.cjs',
      'server/battle/group-engine.cjs','server/battle/group-rooms.cjs','server/inn-rules.cjs','server/tianji-locks.cjs',
      'server/equipment-capacity.cjs','server/inventory.cjs','server/achievements.cjs'],
    tables:[raw('npc','NpcID ModelID NpcName HP',[2038]),view('tables.json','npc','NpcID ModelID',[2038]),
      raw('fightarray','id type array_a afterfight',[1028]),raw('gear','id type map',[13060])],
    methods:['ReqSelfBattleInfo','CheckBattleResult'],localMethods:[dummies.rules.closeMethod],
    validate(configs) {
      const {npc,elite_npc} = configs['battle-config.json'].tables;
      const {soloID,groupID} = dummies.rules;
      if ([soloID,groupID].some(id => npc[id] || elite_npc[id] || configs['tables.json'].npc[id]))
        throw Error('试招木桩编号与原版 NPC 冲突');
    },
  }} : {}),
  roleCreation:{
    tests:['test/role-creation.cjs',...optional('test/official-start.cjs'),'test/production-accounts.cjs','test/role-config.cjs','test/role-entry.cjs',
      'test/role-entry-browser.cjs','test/story-opening.cjs','test/save-compatibility.cjs','test/content-pairing.cjs',
      'test/snapshot-policy.cjs','test/pvp-revisions.cjs','test/rogue-exploration-browser.cjs'],
    modules:['server/role-profile.cjs','server/role-creation.cjs','server/accounts.cjs','server/store.cjs','server/backup.cjs',
      'server/battle-runtime.cjs','server/exploration/role-template.cjs','admin/model.js','client/app/core/persistence.js',
      'server/main.cjs','server/websocket.cjs','server/management.cjs','server/game.cjs','server/skill-loadout.cjs',
      'server/navigation.cjs','server/snapshot-policy.cjs','server/equipment.cjs','server/butler.cjs','server/activities.cjs',
      'server/online-social.cjs','server/tournament.cjs','server/rogue/honor.cjs',...optional('server/seven-school-migration.cjs'),
      'server/rogue/node-players.cjs','admin/characters.js','admin/accounts.js','admin/role.js','admin/rogue.js',
      'client/app/core/runtime.js','client/app/features/role.js','client/app/features/role-entry.js',
      'client/app/systems.js','client/systems/content-contract.js'],
    tables:[raw('basic_attribute','ID Data',[1,2,3,4,5,6,7,8,9,10,11,12,13,14,16,17,18,19,20,21,4001,4003]),
      raw('creat_role','ID Price Award',[282,286,301,311,318]),raw('newguide','id start way point interval',[101080,100010]),
      raw('master','NPCID Skill4 Skill5',[1003]),raw('tasknew','TaskID',[101080,100010,100060]),
      view('tables.json','tasknew','TaskID SpRequire',[216490,216500,217210,20000070]),
      raw('Attribute_conversion','relation'),raw('age_attr'),raw('skill','ID Type',[1,2,3,4,5,6,7,8]),values('constants.json',[36,504])],
    methods:['quicklogin','getCRAInfo','CheckName','Create','OpenNovice','LoadGame'],
    validate(configs) {
      if (configs['constants.json'][504] !== 20000070 || configs['tables.json'].tasknew[216500].SpRequire !== '10294,1')
        throw Error('需复核无量入口和旧任务道具修复条件');
      if (configs['battle-config.json'].tables.basic_attribute[9].Data !== 20)
        throw Error('需复核玩家自带的 20 点基础攻击（basic_attribute 9 → atkBase）');
    },
  },
  secretOrders:{
    tests:['test/secret-orders.cjs','test/secret-orders-browser.cjs','test/admin-ui.cjs','test/admin-operations.cjs','test/content-pairing.cjs'],
    modules:['server/secret-orders.cjs','server/main.cjs','server/game.cjs','server/inventory.cjs','server/management.cjs',
      'server/store.cjs','server/accounts.cjs','server/backup.cjs','server/backup-files.cjs','client/app/features/online.js',
      'client/rules/compatibility.js','admin/items.js','admin/items.html','admin/ui.js','deploy/nginx-admin.conf'],
    tables:[raw('item','ID Type EquipType'),view('tables.json','item','ID Type EquipType'),
      view('skills-extra.json','text','',[534,537,540,600,601])],
    methods:['GetSecretOrderAward','getRemoveRedDot'],
  },
  birthPurchase:{
    tests:['test/birth-purchase.cjs','test/birth-purchase-browser.cjs','test/role-creation.cjs'],
    modules:['server/birth-purchase.cjs','server/role-creation.cjs','server/gameplay.cjs','server/main.cjs',
      'server/gameplay-inventory.cjs','server/progression.cjs','client/app/features/progression.js'],
    tables:[raw('npc','NpcID Type',[13080]),raw('constant','Date',[269]),raw('creat_role','ID Price Award'),
      raw('item','ID Type'),raw('drop','',[1,2,3]),view('tables.json','drop','',[1,2,3]),view('tables.json','item'),
      view('skills-extra.json','text','',[7213,7215,7226])],
    methods:['getCreateRoleActivity','resetRole'],
  },
  groupBattle:{
    tests:['test/group-speed.cjs','test/group-result-browser.cjs','test/group-revisions-client.cjs',
      'test/group-preparation.cjs','test/group-dialogue.cjs','test/group-preparation-browser.cjs',
      'test/realms-dungeon.cjs','test/team-through.cjs','test/shengyuan-hell.cjs','test/shengyuan-hell-browser.cjs',
      'test/group-protection.cjs','test/group-dragon-browser.cjs','test/group-cast-animation.cjs','test/group-defense.cjs','test/content-pairing.cjs',
      'test/group-area.cjs','test/group-scope.cjs','test/group-multihit.cjs','test/group-effect-audit.cjs','test/group-effect-browser.cjs','test/group-cut-browser.cjs',
      'test/group-medicine.cjs','test/group-medicine-browser.cjs','test/group-controls-browser.cjs','test/tower-group-browser.cjs',
      'test/group-animation-browser.cjs','test/realm-dungeon-http.cjs','test/battle-revisions.cjs'],
    modules:['server/dungeon-exchange.cjs','server/consumable-quantity.cjs','server/martial-evaluation.cjs',
      'server/group-actions.cjs','server/group-ai.cjs','server/group-battle.cjs','server/group-engine.cjs',
      'server/group-records.cjs','server/battle/group-creatures.cjs','server/battle/group-damage.cjs',
      'server/battle/group-partners.cjs','server/battle/group-positions.cjs','server/battle/group-splash.cjs',
      'server/battle/group-squads.cjs','client/systems/skill-order.js',
      'client/rules/compatibility.js','server/battle/group-speed.cjs','server/battle/group-engine.cjs','server/battle/group-protocol.cjs','server/accounts.cjs','server/teams.cjs',
      'server/battle/group-queue.cjs','server/battle/group-deadline.cjs','server/battle/group-round.cjs','server/battle/group-phases.cjs','server/battle/group-rooms.cjs',
      'server/battle/group-status.cjs','server/battle/group-victory.cjs','server/websocket.cjs',
      'server/battle/group-actions.cjs','server/battle/group-cast.cjs','server/battle/group-records.cjs',
      'server/battle/group-protection.cjs','client/app/features/group-cast-animation.js','client/app/features/actors.js','client/systems/content-contract.js',
      'client/app/features/group-battle.js','client/app/features/group-ready.js','client/app/features/group-dialogue.js','client/app/features/group-result.js'],
    tables:[...stoneSkills,raw('elite_npc','npc',[13032]),raw('fightarray','array_a',[1104]),values('constants.json',[130,131]),raw('elite_npc','alone roll need_leader fuben map'),raw('npc','NpcName plotAI fightarray'),
      raw('copyconstant','id type item sigh'),view('systems.json','copyconstant','id type item'),
      raw('screenmistake','id tips',[10056,10170,10172,10173,10176,10188,10196]),view('skills-extra.json','text'),
      raw('Friend','id type content'),
      raw('fightarray','id time array_a afterfight item ItemNum'),raw('skill','ID summon Summoned'),
      raw('showai','id type battletype dialogetype condition interval data multidata dead limit bubble shake zhenping'),
      view('tables.json','protoidmap'),
      raw('skill','ID Name Type Type1 ID1 ID2 ID3 ID4 ID5 ID6 ID7 ID8 ID9 ID10',
        [1041,1043,1044,1057,1137,1272,1337,1405,1410,1483,1993,1994,2085,2176,2744,2746]),
      raw('feat','ID NoHurt Target MTargetType Move ActId MoveEffect EffectID AttNum AtkAct AtkEffect MEffectLv Buff1ID',
        [104101,104301,104401,105701,113701,127201,133701,140501,140501001,141001,148301,
         187701,199301,199401,208501,217601,274401,274601,274601001]),
      raw('feat','ID MTargetType NoHurt SpecialLogic Special SpecialData'),
      raw('skill_Trick','ID type skill parameterN parameterM',
        [10491,10492,10493,10494,10495,10792,11181,11185,11211,11215,11417,11421,11534,11721,11722,12086,12090]),
      raw('buff','BuffID Effect DataN',[2286,2287,2392,2412,3392]),
      raw('skillskin','id skill oldact_multi newact_multi',[2,38]),
      raw('settlement','id player1 boss type pox parameter'),raw('lh_temporary','id'),
      ...['battle-config.json','tables.json'].map(file=>view(file,'item',
        'ID Type Effect Property1 Data1 Property2 Data2 Property3 Data3 Property4 Data4 Property5 Data5 fightlimit fightcold cd_public BuffSet combat_type quality',
        [3010,3012,3014,3111,3311,3316,3321,4570,6019,8067,9004,10484]))],
    methods:['getTeamSkill','getTeamFighterInfo'],
    localMethods:['localGroupSkills','localGroupFighterInfo','localGroupSpeed','localGroupAction','localGroupPreparation','localGroupReady','localGroupBegin',
      'localGroupState','localGroupAdvance','localGroupReward'],
    validate(configs) {
      const {skill,feat,buff,skillskin,showai,fightarray,elite_npc}=configs['battle-config.json'].tables;
      if (elite_npc[13032].npc.join(',')!=='13033,13032' || fightarray[1104].array_a.filter(Boolean).join(',')!=='13032,13033,13034')
        throw Error('圣渊夫妇的胜负目标或阵型已改变，请复核');
      if(Object.values(showai).some(row=>row.battletype===2&&
          (row.dialogetype!==2||![1,4].includes(row.type)||typeof row.condition!=='string'||
           !Number.isInteger(row.interval)||row.interval<0))||
         Object.values(fightarray).some(row=>!Number.isFinite(row.time)||row.time<0))
        throw Error('需复核多人对白类型、触发条件、间隔及阵型选招时间');
      const support=feat[199301],skin=skillskin[38];
      if(support.NoHurt!==1 || support.MTargetType!==11 || support.Target!==2 || support.Move!==1 ||
         !support.Buff1ID.includes(2286) || buff[2286].DataN[0]!==2287 || buff[2287].DataN[0]!==2286 ||
         buff[2286].Effect!==152 || buff[2287].Effect!==153 || buff[2392].DataN[0]!==1993)
        throw Error('需复核多人脱胎换骨的保护目标及代承关系');
      const tricks=configs['battle-config.json'].tables.skill_Trick;
      for(const [i,bonus] of [5,10,15,20,30].entries()){
        const trick=tricks[10491+i];
        if(trick.type!==20 || trick.skill[0]!==1270 || trick.parameterN[0]!==20*(i+1) || trick.parameterM[0]!==bonus)
          throw Error('穿透利刃的范围、触发或加算参数需要复核');
      }
      for(const [id,type] of [[189901,2],[190001,1],[208401,13],[208501,14],[230401,14],[230601,16],[294601,5],[295601,5]])
        if(feat[id]?.MTargetType!==type)throw Error('多人目标范围需要复核 '+id);
      if([105701,140501,140501001].some(id=>feat[id].AttNum!==18 || feat[id].MTargetType!==8) ||
         feat[274601].AttNum!==3 || feat[274601].MTargetType!==24 || feat[274601].MoveEffect!=='Qlljt' ||
         feat[274601001].AttNum!==3 || feat[274601001].EffectID!==feat[140501001].EffectID ||
         skin.skill!==2746 || skin.oldact_multi[0]!==274601 || skin.newact_multi[0]!==274601001)
        throw Error('需复核真龙多人绝招的连击与皮肤演出');
      for (const [id,effect,formation,attNum] of [
        [1041,'Qsanhty',1,0],[1043,'Qliuchujianguang',8,6],[1044,'QliuchujianguangS',8,6],
        [1137,'QbaoyuLH',5,0],[1272,'Qsandao',1,0],[1410,'Qsjhb',1,0],[1483,'Qduodaojianqi',8,6],
        [2085,'Qmjszz',14,0],[2176,'Qdzqk',1,0],
      ]) {
        const f=feat[skill[id].ID1];
        if(f?.MoveEffect!==effect || f.MTargetType!==formation || f.AttNum!==attNum)
          throw Error('需复核多人绝招的命中标记与出伤段数 '+id);
      }
      for(const row of Object.values(configs['tables.json'].item)){
        if(row.Type!==2 || ![24,33].includes(row.Effect))continue;
        for(let i=1;i<=5;i++){
          if(row.Effect===24 ? i!==1 : row['Property'+i]!==5)continue;
          if(!feat[skill[row['Data'+i]]?.ID1])throw Error('多人药品缺少对应技能或特效 '+row.ID);
        }
      }
    },
  },
  npcRewards:{
    tests:['test/world-trades.cjs','test/npc-rewards.cjs','test/solo-battle.cjs','test/tower-event-rewards.cjs','test/special-battle-revisions.cjs',
      'test/realm-dungeon-http.cjs','test/group-result-browser.cjs'],
    modules:['server/gameplay-inventory.cjs','server/equipment-id.cjs','server/equipment-capacity.cjs',
      'server/game.cjs','server/instances.cjs','server/solo-battle.cjs','server/tower/battle.cjs',
      'server/tower/sweep.cjs','server/battle/group-engine.cjs','client/app/features/group-result.js'],
    tables:[raw('npc','NpcID Drop'),view('tables.json','npc','NpcID Drop'),raw('drop'),view('tables.json','drop'),
      raw('item','ID Type EquipType'),view('tables.json','item','ID Type EquipType'),raw('fuben','ID'),raw('fubennpc','ID fubenID'),
      raw('fubennpcdrop','ID item num probability begintime endtime item1 num1 probability1'),
      view('systems.json','fubennpcdrop','ID item num probability begintime endtime item1 num1 probability1'),
      raw('lh_level','floor dust'),raw('elite_npc','id drop reward alone roll')],
    methods:['CheckBattleResult'],
  },
  innerDegree:{
    tests:['test/inner-degree.cjs','test/progression-rounds.cjs','test/content-network.cjs','test/admin-ui.cjs'],
    modules:['server/inner-degree.cjs','server/skill-growth.cjs','server/battle-runtime.cjs','server/management.cjs',
      'server/store.cjs','server/main.cjs','server/progression.cjs','server/exploration/role-template.cjs',
      'client/app/core/runtime.js','admin/index.html','admin/model.js','admin/role.js'],
    tables:[raw('skill','ID Type Coefficient Replace'),raw('level_sever','allpotential'),raw('degree','id name exp addition',[1,2,3,4,5]),
      raw('acupoint','effect',[4006]),values('constants.json',[16]),view('client-extra.json','degree'),view('skills-extra.json','text')],
    methods:[],
  },
  skillBreak:{
    tests:['test/skill-break.cjs','test/onhook.cjs','test/skill-pills.cjs','test/content-network.cjs','test/snapshot-policy.cjs'],
    modules:['server/training-rules.cjs',
      'server/skill-break.cjs','server/skill-growth.cjs','server/onhook.cjs','server/systems.cjs','server/game.cjs',
      'server/skill-pills.cjs','server/snapshot-policy.cjs','server/solo-state.cjs','server/rebirth.cjs','server/management.cjs',
      'client/app/core/runtime.js','client/app/core/persistence.js'],
    tables:[raw('level','Level NeedBreak Time Success SkillPotential'),raw('skill','ID Type Type1 Replace Coefficient'),
      raw('acupoint','effect',[4004]),raw('item','ID Effect Data1',[7602]),view('skills-extra.json','text'),
      values('constants.json',[34,39,41,287])],
    methods:['OnHookBreak','OnCheckBreak','useItemAddition','beginHookBreakList','onQueueCheckBreak','getHookBreakList','stopBreaklist',
      'removeBreakQueue','addBreakQueue','goldBreakCurrentSkill','goldBreakAllSkill','onBatchBreakByGold',
      'upgradeSkill'],
  },
  worldRules:{
    tests:['test/world-trades.cjs','test/release.cjs','test/online-rules.cjs','test/source-kit-variants.py','test/player-resource-limits.cjs','test/admin-ui.cjs',
      'test/wood-session.cjs','test/lottery-rebate.cjs','test/achievements.cjs',...optional('test/five-school-grasp.cjs'),
      'test/fixed-fashion-gifts.cjs','test/fixed-resource-gifts-client.cjs',
      'test/fixed-potential-gifts.cjs','test/secret-orders.cjs','test/module-admin.cjs'],
    modules:['client/app/features/inventory.js','client/app/core/battle-envelopes.js','server/game.cjs','server/consumable-quantity.cjs',
      'client/app/features/online.js','server/rogue/records.cjs','server/rogue/index.cjs',
      'server/content-features.cjs','server/content.cjs','server/paths.cjs','client/app/features/role.js',
      'client/app/features/services.js',
      'client/rules/compatibility.js','client/rules/combat-base.js','client/rules/cycle-data.js',
      'server/admin-modules.cjs','admin/modules.html','admin/modules.js','client/app/edition.js',
      'client/systems/combat-rules.js','server/rule-set.json','server/edition.cjs','server/bookshop.cjs','server/equipment-capacity.cjs',
      'server/inventory.cjs','client/app/entry.js','client/app/core/runtime.js',
      'admin/index.html','admin/model.js','admin/role.js','server/store.cjs','server/main.cjs','server/management.cjs',
      'server/training.cjs','server/casino.cjs','server/equipment-disposal.cjs','server/gameplay-inventory.cjs',
      'server/achievements.cjs','server/fixed-potential-gifts.cjs','server/fixed-gift-transaction.cjs'],
    tables:[raw('adventure_all','ID type parameter winaward condition1',[1,9]),raw('item','ID EquipType',[1108,3640,7221]),
      view('skills-extra.json','text','',[739,740,1419]),values('constants.json',[60,435]),raw('checkpoint','ID num npc activation tip1 tip2',[40004]),
      raw('skill_Trick_Lotterymachine','probability trick_probability Floor_time Floors_quality closetime one_shot ten_shot trick_item',[1]),
      raw('skill_Trick_Drop','groupID skillid drop_group drop_probability'),
      raw('skill_Trick','ID Trick_des_group Trick_quality item_quantity'),
      raw('item','ID icon_item',[4001]),raw('item','ID',[9191,9903]),
      raw('item','ID equip equip1',[7761,7762,7763,7764,7765,7766])],
    methods:['ExChangeJetton','BeginRollDice','checkSpecial','rollDice','bringSpecialAward','getKnackLottery','knackLottery','getKnackLotteryHistory','resolveKnack','batchResolveKnack'],
    validate(configs) {
      if (configs['constants.json'][60] !== 100) throw Error('装备背包原始容量需重新核对');
      const tables = configs['battle-config.json'].tables;
      const pool = tables.skill_Trick_Lotterymachine[1].trick_probability;
      const drops = Object.values(tables.skill_Trick_Drop).filter(row => row.groupID === pool);
      if (new Set(drops.map(row => row.skillid)).size < 3) throw Error('书阁每日轮换至少需要三门武学');
    },
  },
  endlessCycle:{
    tests:['test/endless-cycle.cjs','test/endless-rewards.cjs','test/endless-treasures.cjs','test/endless-equipment.cjs','test/endless-native-battle.cjs','test/endless-usability.cjs','test/endless-ui.cjs','test/endless-pack-ui.cjs','test/endless-scene-ui.cjs','test/endless-sprint-icon.cjs','test/endless-route-geometry.cjs',
      'test/endless-distance.cjs','test/endless-market.cjs','test/endless-paths.cjs','test/endless-visits.cjs','test/content-pairing.cjs'],
    modules:['server/endless/index.cjs','server/endless/opening.cjs','server/endless/appearance.cjs','server/rank-appearance.cjs','server/endless/map.cjs','server/endless/nodes.cjs','server/endless/battle.cjs','server/endless/rewards.cjs','server/endless/treasure-suits.cjs','server/endless/skills.cjs','server/endless/events.cjs','server/endless/equipment.cjs','server/endless/pack.cjs',
      'server/endless/market.cjs','server/endless/visits.cjs','server/endless/paths.cjs','server/endless/path-catalogue.cjs','client/rules/endless-paths.js','server/exploration/emotions.cjs',
      'server/game.cjs','server/store.cjs','server/management.cjs','server/rebirth.cjs','server/realm-transfer.cjs',
      'server/exploration/role-template.cjs','server/exploration/config.cjs','server/exploration/treasure-content.cjs','server/exploration/consumable-content.cjs','server/medicine.cjs','server/npc-skills.cjs',
      'server/battle-runtime.cjs','server/original.cjs','server/battle/skill-actions.cjs','server/battle/role-revisions.cjs','server/solo-replay.cjs','server/grasp-policy.cjs',
      'server/consumable-quantity.cjs','server/equipment-id.cjs','server/skill-knack-rules.cjs',
      'client/rules/endless-cycle.js','client/systems/content-contract.js','client/app/systems.js','client/app/core/network.js','client/app/core/runtime.js','client/app/core/persistence.js',
      'client/app/features/endless.js','client/app/features/endless-assets.js','client/app/features/endless-page.js','client/app/features/endless-route-layout.js','client/app/features/endless-scene.js',
      'client/app/features/endless-interactions.js','client/app/features/endless-cards.js','client/app/features/endless-opening.js','client/app/features/endless-shop.js','client/app/features/endless-forge.js','client/app/features/endless-loot.js','client/app/features/endless-battle.js','client/app/features/endless-result.js','client/app/features/endless-pack.js'],
    tables:[raw('rogue_point','id group floor trunk unlock'),raw('rogue_level','id chapter map floor season level_buff pic'),
      raw('Rogue_trunk','id type name npc maps reward trigger valuables weight levelunlock icon start choose choose2 buff_rate disable'),raw('rogue_career','id name season ability item skin buff pic'),
      raw('rogue_elite','ID name icon sect unlock',Array.from({length:16},(_,i)=>i+1)),
      raw('rogue_item','id buff name description',[60,61,62,63,88,198,225,...Array.from({length:32},(_,i)=>390+i)]),
      raw('buff','BuffID Effect DataN',[2303,2327,2328,2330,2409,...Array.from({length:8},(_,i)=>3370+i)]),
      raw('buff','BuffID Effect DataN DataM diejia round',[3269,3271,3272,3291,3293,3294]),
      raw('house','mapid_real'),raw('map','ID Bgm FightScene fly'),raw('map','ID Name outdoor',[1118,1119,1120,1147]),
      raw('basic_attribute','ID Data'),raw('rogue_talent','unlock'),raw('lh_level','floor type monster'),
      raw('npc','NpcID NpcName ModelID Type bili shenfa gengu wuxing exp HP MP Attack Hit Miss Defense BreakDef InterDamRes HardModel AttributeType Weapon Equip jineng qinggong neigong AI excess exchange_npc jineng_trick excess_trick'),
      raw('npc_type'),raw('ai'),raw('rogue_item','id name description rare buff floor available invisible suit eff_career'),
      raw('rogue_suit','id name description attribute'),raw('rogue_book','id rare skill weight'),
      raw('rogue_store','id type item num price rate stage',Array.from({length:14},(_,i)=>120+i)),raw('setattributes','id name'),raw('buff','BuffID'),raw('skill_condition','usecondition'),
      raw('item','ID Type Name Description EquipType Effect WeaponType equip fightlimit combat_type icon_item equiplevel Price Property1 Data1 Property2 Data2 Property3 Data3 Property4 Data4 Property5 Data5'),
      view('systems.json','equip_up','id item material1 num1',Array.from({length:14},(_,i)=>9562+i)),values('constants.json',[56]),
      raw('skill','ID Name Description Type Type1 SpecialCast op_quality ed_quality Replace BigSkill'),
      raw('skill','ID ID1',[1991]),raw('feat','ID Target Trigger Buff1ID Buff1Probability Buff2ID Buff2Probability Buff3ID',[199101]),
      raw('buff','BuffID Effect DataN Description',[2280,2281,2282]),
      raw('buff','BuffID Effect DataN DataM',[2441,2444,2504,5060,5061,5062]),
      raw('buff','BuffID Effect DataN DataM withbuff diejia round',[1084,2084,2311,2312,2314,2322,2324,2383,2384,2385,2387,2445,2448,2456,2457,2459,2463,2467,2471,2487,2492,2509,2510,2511,2512,2513,2514,2738,2754,2755,2756,2757]),
      raw('rogue_item','id name buff floor rare suit',[25,33,34,35,36,37,38,39,40]),
      raw('Rogue_trunk','id name trigger choose choose2',[99,104,181,182]),
      raw('Rogue_trunk','id type trigger levelunlock npc maps icon',[6,7,14,140,141,148]),
      raw('Rogue_trunk','id type npc maps reward',endlessArenas),
      raw('Rogue_trunk','id type npc maps trigger choose2 levelunlock',endlessTrials),
      raw('npc','NpcID NpcName ModelID',endlessBosses),
      raw('buff','BuffID Effect DataN',[2747,2749]),
      raw('rogue_store','id type item num price rate stage',[1,2,3,6,7]),
      raw('skill','ID Name Type',[1034,1916]),
      raw('skill','ID Name Type Type1',[7,1019,1025,1109,1112,2559]),
      raw('skill_quality','maxVal'),raw('skill_Trick','ID nameID Trick_quality Trick_use_quality Trick_use_skill Trick_des_group'),
      view('skills-extra.json','ill','skillid rare available picture'),view('skills-extra.json','text'),
      view('tables.json','skill','ID BigSkill')],
    methods:[],localMethods:['getEndlessState','getEndlessRank','startEndlessRun','actEndlessRun'],
    validate(configs) {
      const b=configs['battle-config.json'].tables, t=configs['skills-extra.json'].text;
      const steps = [16090,16095,16101,16107];
      const points = Object.values(b.rogue_point);
      const arenas=endlessArenas.map(id=>b.Rogue_trunk[id]);
      for (let i=0;i<16;i++) {
        const row=b.rogue_elite[i+1], marker=3370+i%8;
        if (!t[row.name] || row.icon!=='emotion'+(1+i%8) || !row.sect.split('|').includes('2,'+marker) ||
            row.sect.split('|').some(line=>!b.buff[line.split(',')[1]])) throw Error('战斗情绪效果变化 '+row.ID);
        for (let j=0;j<3;j++) {
          const id=390+i%8*4+j;
          if (!b.rogue_item[id].buff.split('|').includes([14,marker,1,id+1].join(',')))
            throw Error('情绪宝物升级条件变化 '+id);
        }
      }
      for (const [i,id] of [2303,2327,2328].entries()) {
        if (b.buff[id].Effect!==36 || b.buff[id].DataN[0]!==15*(i+1)) throw Error('诸葛龙普攻加成变化 '+id);
      }
      for (const [id,value] of [[88,50],[225,54]]) if ([1,2,3,4].some(attr=>
        !b.rogue_item[id].buff.split('|').includes([20,attr,value].join(',')))) throw Error('正向成长宝物上限变化 '+id);
      if (arenas.some(row=>row.type!==4001 || row.npc.length!==row.maps.length) ||
          arenas.flatMap(row=>row.npc).join()!==endlessBosses.join() ||
          endlessBosses.some(id=>!t[b.npc[id]?.NpcName] || b.Rogue_trunk[269].npc.includes(id)))
        throw Error('无尽轮回首领与场景配对需复核');
      for (const id of endlessTrials) {
        const row=b.Rogue_trunk[id], options=row.trigger.split('|');
        if (row.type!==7001 || !row.npc.length || options.length!==row.choose2.length ||
            options.some(s=>!/^13&6,\d+$/.test(s) || !t[b.rogue_item[s.split(',')[1]]?.name]))
          throw Error('无尽轮回试炼分支需复核 '+id);
      }
      if (b.buff[2756].DataM[0]!==2747 || b.buff[2757].DataM[0]!==2749)
        throw Error('无尽轮回浪涛护体的受击触发需复核');
      if (!steps.every((npc,i) => points.some(p => p.floor === i+2 && b.rogue_level[4].map.includes(p.group) &&
          p.trunk.some(id => b.Rogue_trunk[id].type === 1001 && b.Rogue_trunk[id].npc.includes(npc)))) ||
          ![126,127].every(id => b.Rogue_trunk[id].reward === '4001,1000,100') ||
          b.Rogue_trunk[1].reward !== '4001,1000,100|3315,1,5|3209,1,10|3109,1,10' ||
          ![4001,8888].every(id => b.item[id]?.Name))
        throw Error('无量原守关楼层或首层奖励已变动，请复核无尽成长和掉落');
      for (let id=9562; id<=9575; id++) {
        const upgrade=configs['systems.json'].equip_up[id], gear=b.item[id], next=b.item[upgrade.item];
        const stock=b.rogue_store[120+id-9562];
        if (stock?.type!==1 || stock.item[0]!==1 || stock.item[1]!==upgrade.item || !(stock.rate>0) ||
            !Number.isSafeInteger(stock.price[0]) || stock.price[0]<=0 ||
            (id<9569 && (upgrade.material1!==4001 || !Number.isSafeInteger(upgrade.num1) || upgrade.num1<=0)))
          throw Error('无尽商店随机装备的原版银两报价需复核 '+id);
        const names=id < 9569 ? ['秘银','乌金'] : ['乌金','星纹'];
        if (!next || next.ID !== id+7 || !t[gear.Name]?.startsWith(names[0]) || !t[next.Name]?.startsWith(names[1]) ||
            gear.Type !== 21 || next.Type !== 21 || gear.equiplevel >= next.equiplevel ||
            gear.EquipType !== next.EquipType || gear.WeaponType !== next.WeaponType ||
            ![1,2,3,4,5].every(i => gear['Property'+i] === next['Property'+i] && next['Data'+i] >= gear['Data'+i]))
          throw Error('无量装备的品级与强化属性需复核 '+id);
      }
      const variants=b.rogue_item[341].buff.split('|').filter(effect=>effect.startsWith('7,'));
      const variantFields=['Type','EquipType','WeaponType','equiplevel','Property1','Property2','Property3','Property4','Property5'];
      if (variants.length !== 12) throw Error('无量宝物 341 的武器替换数目需复核');
      for (let i=0; i<12; i++) {
        const baseID=(i<6 ? 9569 : 9576) + i%6, variantID=9852+i;
        const base=b.item[baseID], variant=b.item[variantID];
        if (!variants.includes([7,baseID,variantID].join(',')) || !variant || t[variant.Name]!==t[base.Name] ||
            !variantFields.every(field=>variant[field]===base[field]))
          throw Error('无量同品级替换武器需复核 '+variantID);
      }
      require('./endless/treasure-suits.cjs').validate(configs);
      if (t[b.skill[1034].Name] !== '易筋经' || t[b.skill[1916].Name] !== '金鳞功')
        throw Error('无尽守关的防御内功需复核');
      for (const [id,trigger] of [[6,'7'],[7,'9'],[14,'1,4001,3500&10|14']]) {
        for (const key of [id,id+134]) {
          const row=b.Rogue_trunk[key];
          if (row.type!==7001 || row.trigger!==trigger || !row.npc.length || !row.maps.length ||
              !row.npc.every(n=>b.npc[n]) || !row.maps.every(n=>b.map[n]) ||
              !Object.keys(b.rogue_level).map(Number).every(level=>row.levelunlock.includes(level)===(key===id ? level<=8 : level>=9)))
            throw Error('无尽轮回访珍、传功或淬炼来源需复核 '+key);
        }
      }
      for (const [id,item,stages] of [[1,3110,'1,2'],[2,3210,'1,2'],[3,3315,'1,2'],[6,6033,'3,4,5'],[7,3316,'4,5']]) {
        const row=b.rogue_store[id];
        if (row.item[1]!==item || row.stage.join()!==stages) throw Error('无尽商店药品供应阶段需复核 '+id);
      }
      for (const [id,item,stage,effect] of [[6,6033,3,25],[7,3316,4,23]]) {
        const row=b.rogue_store[id];
        if (row.type !== 1 || row.item[0] !== 1 || row.item[1] !== item || b.item[item]?.Effect !== effect ||
            row.stage[0] !== stage || !(row.price[0] > 0) || !(row.num > 0) || !(row.rate > 0))
          throw Error('无尽商店进阶药品配置需复核 '+id);
      }
      for (const id of [99,104,181,182]) {
        const row = b.Rogue_trunk[id];
        if (t[row.name] !== '似是故人来' || !/^(13&6,\d+\|)+14$/.test(row.trigger) ||
            row.trigger.split('|').length !== row.choose.length || row.choose.length !== row.choose2.length)
          throw Error('无尽轮回藏珍试炼的原奇遇分支需复核 '+id);
      }
      for (const [source,id] of [[22,1991],[28,1982]]) {
        if (b.rogue_item[source]?.buff !== '1,'+id || b.skill[id]?.Type1 !== 4 || !t[b.skill[id].Description])
          throw Error('无量智取宝物和绝招的对应关系需复核 '+id);
      }
      const {cloudHand}=require('../client/rules/endless-cycle.js');
      const feat=b.feat[b.skill[cloudHand.skillID].ID1];
      if (feat?.ID!==199101 || feat.Target!==1 || feat.Trigger!==3 || feat.Buff1Probability!==100 || feat.Buff2Probability!==cloudHand.bonusPercent ||
          ![cloudHand.baseStatus,cloudHand.bonusStatus,2282].every((id,i)=>feat['Buff'+(i+1)+'ID']?.length===1 &&
            feat['Buff'+(i+1)+'ID'][0]===id && b.buff[id]?.Effect===142 && b.buff[id].DataN.length===1 && t[b.buff[id].Description]))
        throw Error('无量探云手的原银两效果及触发概率需复核');
      if (t[b.rogue_level[1]?.chapter]!=='教学关' || !['三才心魔劫','四象心魔劫','五行心魔劫','六合心魔劫'].every((name,i)=>t[b.rogue_level[26+i]?.chapter]===name) ||
          t[b.npc[16084]?.NpcName]!=='龙城元帅' || t[b.npc[16085]?.NpcName]!=='冥僧' ||
          ![16084,16085].every(id=>b.Rogue_trunk[3]?.npc.includes(id)) || b.Rogue_trunk[4]?.type!==5001 ||
          !Object.values(b.house).every(h=>b.map[h.mapid_real]?.outdoor===1) || b.npc[2038]?.Type!==17 ||
          b.npc[16073]?.Type!==116 || b.npc[16316]?.Type!==123 ||
          !Object.values(b.Rogue_trunk).every(row=>row.maps?.length && row.maps.every(id=>b.map[id]?.ID===id && b.map[id].fly===0)) ||
          b.Rogue_trunk[8]?.trigger!=='2,4001,6000' || b.Rogue_trunk[39]?.trigger!=='12' || b.rogue_item[9600001])
        throw Error('无尽轮回的教学关、守关、奇遇或本地宝物编号需复核');
    },
  },
  plumPile:{
    tests:['test/plum-pile.cjs','test/activity-board-browser.cjs'],
    modules:['server/plum-pile.cjs','server/activities.cjs','server/activity-schedule.cjs','client/app/features/plum-pile.js','client/app/features/services.js','client/app/features/activities.js','client/systems/content-contract.js'],
    tables:[raw('active','id name pointaward pointlevel pointlimit max',[1]),raw('dodge_item','id score ratio exit blink',[1,2,3]),
      raw('dodge','id location weight speed'),raw('dodgepoint','floor ceiling rate num waite_time'),
      view('skills-extra.json','text','',[1410,1411,1416,1417,1418,1648])],
    methods:['getActivity','getActivityRank','smallGameAward'],localMethods:['beginLocalPlumRound'],
  },
  localShop:{
    tests:[...tradeTests,'test/local-shop.cjs','test/local-shop-browser.cjs'],
    modules:[...tradeBridge,
      'server/shop-campaigns.cjs','server/shop-catalog.cjs','server/activities.cjs','server/local-shop.cjs','server/shop-pass.cjs','server/store.cjs','server/management.cjs','server/instances.cjs','server/tower/index.cjs','server/gameplay.cjs','server/rebirth.cjs',
      'server/activity-schedule.cjs','server/spring-activity.cjs','client/app/features/shop.js','client/app/features/services.js'],
    tables:[view('tables.json','shop','ID Item'),view('tables.json','item','ID BuyPrice EquipType'),
      raw('shop_entrance','shop_ID shop_type shop_name active_id shop_pic sale_ad show_time'),
      raw('mall','ID Type Name Description Price Num icon Data shopbegin shopend'),raw('servergift','id iten price sale gift gift_item'),
      raw('pass_level','id price award'),raw('pass_award','id liveness award1 award2 award3 award4'),raw('pass_liveness','type parameter liveness'),
      raw('recharge','ID TextID Number Price see type up Up_Number Up_Number2 Up_times yuanbao'),
      raw('gift_time','id recharge_id type limit award description Price TextID timedown timeup',[1,2,3,5]),
      raw('gift_permanent','id name1 name2 description limit num award drop picture buy_price server begintime endtime order discount'),
      raw('active','id begintime endtime activeendtime delItem'),
      view('skills-extra.json','text','',[6000491,6000517]),
      raw('active_store','id name1 name2 description limit num award buy_price ingots_price picture'),
      raw('anniversary_pass_gift','id name description picture limit num award price'),raw('limitgift','id day name award Price'),
      view('tables.json','item','ID EquipType Data1'),view('skills-extra.json','text','',[4186,4368,4369,4371,4739,52101,52102,52103])],
    methods:['buyShopItem','GetShopAllActive','GetMarketList','GetPayShowData','GetIosPayShowData','getNewGiftPermanent','getGiftPermanent',
      'refreshGiftAward','getPaySginData','getCRLActivityData','getSpringGiftPermanent','getAnniversaryPassGift','getServerGiftData','passCardData','canBuyActivityNum'],
    localMethods:['getLocalShopRevision','completeLocalPurchase'],
    validate(configs){
      const b=configs['battle-config.json'].tables;
      const links=require('./shop-campaigns.cjs').campaigns(b);
      const expected=[[15,16,74],[25,28,78],[37,42,79],[51,53,83],[54,57,84],[62,65,87],[70,74,90],
        [75,78,91],[83,85,93],[86,91,94],[92,95,95],[96,99,96],[100,104,97],[109,113,98]];
      for (const [first,last,activity] of expected) for(let id=first;id<=last;id++) {
        const offer=links.get(id);
        if(offer?.activity!==activity || offer.playingOnly!==[74,78,83,87,90,91,94,95,98].includes(activity))
          throw Error('礼包 '+id+' 的活动道具或销售时段变化，请核查');
      }
      if(links.size!==59 || b.active[60].endtime[0]-b.active[60].activeendtime[0]!==86400000 ||
          !configs['skills-extra.json'].text[6000517].includes('活动结束后1天内'))
        throw Error('活动礼包排期或焰火贺岁奖励时段需要核查');
    },
  },
  externalModules:{
    tests:['test/external-modules.cjs','test/module-admin.cjs','test/admin-ui.cjs','test/module-equipment.cjs','test/module-equipment-browser.cjs'],
    modules:['server/admin-modules.cjs','server/external-modules.cjs','server/module-zip.cjs','server/external-content.cjs',
      'server/game.cjs','server/main.cjs','admin/modules.js','admin/modules.html','admin/ui.js','admin/dashboard.js'],
    tables:[],methods:[],
  },
  martialModules:{
    tests:['test/admin-ui.cjs','test/inner-fusion-admin-browser.cjs','test/grasp-module-settings.cjs','test/inner-fusion-client.cjs','test/inner-fusion-combat.cjs','test/native-20261223.cjs','test/online-rules.cjs','test/artifact-battle-replay.cjs',
      'test/group-defense.cjs','test/group-multihit.cjs','test/battle-engine-audit.cjs'],
    modules:['server/admin-skills.cjs','client/systems/skill-order.js','client/systems/combat-rules.js','server/bookshop.cjs','server/consumables.cjs',
      'server/battle/group-cast.cjs','server/battle/group-actions.cjs','server/battle/group-status.cjs','server/battle/group-records.cjs',
      'server/skill-catalog.cjs','server/skill-knack-rules.cjs','server/module-settings.cjs','server/grasp-policy.cjs','server/effective-config.cjs','server/original.cjs','server/skill-grasp.cjs','server/main.cjs','server/store.cjs','server/battle-runtime.cjs','admin/modules.html','admin/modules.js','client/app/features/martial-modules.js'],
    tables:[raw('skill_quality'),raw('skill_quality_level','basics_level'),raw('item','ID',[9901]),
      raw('skill_Trick','ID Trick_des_group Trick_use_skill Trick_use_quality'),raw('skill_Trick_Drop'),view('skills-extra.json','text'),
      view('skills-extra.json','ill','skillid'),view('tables.json','skill','ID Type Type1 Replace Name Description BigSkill'),
      raw('trick_group','group icon',[100231,100232,100233,100234,100235]),
      raw('skill','ID Type Type1 Cost CD ID1 Iscloseatk Ismagicatk',[1,6,1087,1137,1931,2946,2956]),
      raw('feat','ID Buff1ID Special NoHurt',[193101,294601,295601]),
      raw('skill_Trick','ID type skill parameterN parameterM add',Array.from({length:30},(_,i)=>12547+i)),
      raw('buff','Effect DataN DataM withbuff round diejia',[...Array.from({length:20},(_,i)=>5238+i),
        ...Array.from({length:5},(_,i)=>[0,1,2,3,4,5].map(j=>5258+7*i+j)).flat(),5370]),
      raw('skill','ID Passivetrigger buffall',[1110]),
      raw('buff','Effect DataN DataM withbuff round',[2102,2103,2638,5285,5292,5293,5354,5369,5370]),view('skills-extra.json','quality'),
      view('skills-extra.json','tricks'),view('systems.json','master_book')],methods:['getSkillGrasp','skillGrasp','changeSkillKnack'],
    validate(configs){
      const b=configs['battle-config.json'].tables, v=configs['skills-extra.json'];
      const same=require('node:util').isDeepStrictEqual;
      for(const id of [1898,1899,1900]){
        const tiers=b.skill_quality[id];
        if(tiers?.maxVal!==3 || !same(tiers,v.quality[id]) || ![1,2,3].every(q=>tiers[q]?.group===id))
          throw Error('岳家枪法领悟阶数或关联绝招需复核 '+id);
      }
      for(let group=0;group<5;group++){
        const drop=b.skill_Trick_Drop[231+group],key=100231+group;
        if(drop?.skillid!==1898 || drop.drop_group!==key || drop.drop_probability!==[400,200,200,100,100][group])
          throw Error('岳家枪法书阁掉落组需复核 '+key);
        for(let rank=0;rank<5;rank++){
          const id=12527+group*5+rank, row=b.skill_Trick[id];
          if(row?.Trick_des_group!==key || row.Trick_quality!==rank+1 || !same(row.Trick_use_skill,[1898]) ||
             !same(row,v.tricks[id]) || !v.text[row.nameID] || !v.text[row.Trick_skill_des] ||
             b.item[10948+rank]?.SpecialData?.[group]!==id || !row.add.every(extra=>b.skill_Trick[extra]))
            throw Error('岳家枪法口诀或礼包引用需复核 '+id);
        }
      }
      const pair=[2946,2956], sword=b.skill[1931], stacks=b.buff[5370];
      if(sword.Iscloseatk!==0 || sword.Ismagicatk!==1 || sword.ID1!==193101 ||
         b.feat[193101].Special!==4 || b.feat[193101].NoHurt!==0 || !b.feat[193101].Buff1ID.includes(2084))
        throw Error('纯阳剑气的远程、招架或状态配置需复核');
      if(stacks.Effect!==20||stacks.diejia!==5||!same(stacks.DataN,[38])||!same(stacks.DataM,[10]))
        throw Error('岳家枪法枪势叠加需复核');
      const dodge=[2102,2638,5285,5292], passive=b.buff[2103];
      if(!b.skill[1110].buffall.includes(2102) || passive.Effect!==127 || !same(passive.DataN,[4]) ||
         !same(passive.DataM,[2102]) || !dodge.every(id=>b.buff[id].Effect===128) ||
         ![5354,5369].every(id=>b.buff[id].Effect===12 && same(b.buff[id].DataN,dodge)))
        throw Error('凌波逍遥步蔽月触发次数或禁闪状态需复核');
      if(b.buff[5293].Effect!==345 || !same(b.buff[5293].DataN,pair) ||
         !pair.every(id=>same(b.feat[b.skill[id].ID1]?.Buff1ID,[5293]) && b.skill[id].CD===4 && b.skill[id].Cost===500))
        throw Error('直捣黄龙绝招与共享冷却需复核');
      for(let i=0;i<5;i++){
        const counter=b.buff[b.skill_Trick[12567+i].parameterN[0]], charge=b.buff[b.skill_Trick[12572+i].parameterN[0]];
        if(!same(b.skill_Trick[12547+i].parameterM,pair) || counter?.Effect!==42 || charge?.Effect!==357 ||
           ![counter,charge].every(row=>row.round===1 && row.withbuff.includes(5369) && row.withbuff.some(id=>b.buff[id]?.Effect===346)) ||
           !charge.DataN.every(id=>b.buff[id]?.round===3))
          throw Error('枪反或蓄势附加状态需复核 '+(i+1));
        const root=5258+7*i, onHit=b.buff[root+1], interrupt=b.buff[root+2], reward=b.buff[root+4];
        if(!b.skill_Trick[12547+i].add.includes(12572+i) || !same(b.skill_Trick[12572+i].skill,[2956]) ||
           charge.BuffID!==root || !same(charge.DataN,[root+4]) || !charge.withbuff.includes(root+1) ||
           onHit?.Effect!==42 || !same(onHit.DataN,[100]) || !same(onHit.DataM,[root+2]) ||
           interrupt?.Effect!==12 || !same(interrupt.DataN,[root,root+4]) ||
           reward?.Effect!==20 || !same(reward.DataN,[10]) || !same(reward.DataM,[[3,5,7,9,12][i]]))
          throw Error('蓄势的受击中断与凝势状态需复核 '+(i+1));
        const [chance,damage]=counter.withbuff.map(id=>b.buff[id]);
        if(!b.skill_Trick[12547+i].add.includes(12567+i) || !same(b.skill_Trick[12567+i].skill,[2946]) ||
           !same(counter.DataN,[[10,20,40,60,100][i]]) || !same(counter.DataM,[5370]) ||
           chance?.Effect!==20 || !same(chance.DataN,[62]) || !same(chance.DataM,[[30,50,70,85,100][i]]) ||
           damage?.Effect!==20 || !same(damage.DataN,[51]) || !same(damage.DataM,[[30,45,60,80,100][i]]))
          throw Error('岳家枪法枪反概率、增伤或枪势触发需复核 '+(i+1));
      }
    }
  },
  innerFusion:{
    tests:['test/inner-fusion.cjs','test/inner-fusion-combat.cjs','test/inner-fusion-effects.cjs','test/inner-fusion-isolation.cjs','test/inner-fusion-matches.cjs','test/inner-fusion-enhancements.cjs','test/inner-fusion-copy.cjs','test/serious-animation.cjs','test/inner-fusion-client.cjs','test/inner-fusion-browser.cjs','test/inner-fusion-admin-browser.cjs','test/artifact-battle-replay.cjs','test/content-pairing.cjs'],
    modules:['client/app/entry.js','server/inner-fusion.cjs','server/inner-fusion-catalog.cjs','server/module-settings.cjs','server/grasp-policy.cjs','server/game.cjs','server/battle-runtime.cjs','server/training-rules.cjs','server/pvp.cjs','server/tower/battle.cjs','server/battle/skill-actions.cjs','client/app/features/training.js','client/app/features/role.js','client/systems/equipment-runtime.js','client/app/features/inner-fusion.js','client/app/features/inner-fusion-page.js','client/app/features/online.js','client/app/features/martial-modules.js','client/systems/content-contract.js','client/rules/combat-base.js','client/rules/inner-fusion-combat.js','client/rules/inner-fusion-matches.js','client/rules/inner-fusion-effects.js','client/rules/inner-fusion-enhancements.js','client/rules/inner-fusion-copy.js','admin/modules.html','admin/modules.js'],
    tables:[raw('skill','ID Type Type1 Group menpai buffall BigSkill Passivetrigger ID1 steal Replace Iscloseatk'),raw('feat','ID Buff1ID Buff2ID Buff3ID Buff4ID Buff5ID SpecialBuff SpecialProbability'),raw('buff','BuffID Type TypeTag Effect withbuff DataN DataM SkillLevel'),raw('buff','Effect TypeTag DataN DataM',[1010,1011,1141,1024,1032,1063,1996,2078,2010]),
      raw('buff','Effect DataN DataM withbuff round IsDebreak SkillLevel',[1010,1011,1141,1035,1046,1090,1275,1026,1996,2068,2575,2285,2391,3392,3641,3642]),
      raw('skill_condition','usecondition',[1178]),raw('skill_level','1046 1996'),raw('skill','buffall',[1178]),
      raw('skill_Trick','type parameterN parameterM add Trick_des_group Trick_use_skill Trick_use_quality',[10670,10946,11426]),
      raw('feat','ID Buff1ID',[104501,106201,117301]),raw('buff','DataN SkillLevel',[1062]),raw('buff','Type Effect DataN round',[1070,1222,1279,1297,1342,1357,1470]),raw('buff','withbuff',[1084]),
      raw('buff','Effect DataN DataM withbuff',[1037,2074,2378,2288,2394,3635,3933,3934,3647,3648,3649,2010,2856,3101,4340]),
      raw('buff','Type Effect',[1467,1499,1500,2325,2527,2724,3511]),raw('buff','DataN DataM',[2688,2689,2690]),raw('buff','Effect DataN DataM',[2691,2692,2693,2694,2695]),raw('level_sever','Level hanyugong'),raw('skill_level'),raw('skill_condition','usecondition'),raw('skill_quality'),raw('skill_Trick','ID Trick_des_group Trick_quality Trick_use_skill Trick_use_quality Trick_skill_id type skill add parameterN parameterM'),view('tables.json','item','ID WeaponType'),view('skills-extra.json','text')],
    methods:['equipSkill','equipWeapon','changeSkillKnack','skillGrasp'],localMethods:['getInnerFusion','setInnerFusion'],
    validate(configs) {
      const native=configs['battle-config.json'].tables, names=configs['skills-extra.json'].text;
      if (native.buff[3641].DataM[0]!==3642 || native.buff[3642].Effect!==238 ||
          ![2285,3392].every(id=>native.buff[id].Effect===151) || native.buff[1035].Effect!==14 ||
          native.skill[1032].Passivetrigger!==1075 || native.skill[1120].Passivetrigger!==1161 ||
          !native.buff[1275].DataM.includes(1026) || !native.buff[1026].TypeTag.includes(21) ||
          !native.skill[1178].buffall.includes(1090) || native.buff[1090].Effect!==37 || !native.buff[1090].DataN.includes(1026))
        throw Error('内功融合 V0.3 的二命、护盾、吸内或中毒来源有变');
      if (![1024,1063,1070].every(id=>native.feat[106201].Buff1ID.includes(id)) ||
          !native.feat[117301].Buff1ID.includes(1084) || !native.buff[1084].withbuff.includes(1470))
        throw Error('嗜血或十象之力的状态关系有变，请核对免控与吸血');
      for(const art of require('./inner-fusion-catalog.cjs').arts.values()){
        const row=native.skill[art.skillId];
        if(row?.Type!==3 || row.Type1!==2 || names[row.Name]!==art.name)throw Error('内功融合来源变更：'+art.name);
      }
    }
  },
  deploymentPrivacy:{tests:['test/endpoint-configuration.cjs','test/source-privacy-plan.py','test/source-assets.cjs','test/online-privacy.py','test/native-endpoints.py','test/chat-endpoints.cjs','test/update-package-inputs.py','test/android-java.ps1'],modules:['server/endpoints.cjs','server/security.cjs','server/assets.cjs','client/app/core/endpoints.js','android/online_inputs.py','android/src/com/maple/bzonline/ServerEndpoint.java','deploy/configure.cjs'],tables:[],methods:[]},
  resourceRepairs:{tests:['test/resource-repairs.cjs','test/render-resolution-browser.cjs','test/system-font-browser.cjs','test/chat-ui-browser.cjs','test/source-fixes-ui.cjs'],modules:['client/app/core/resource-repairs.js','client/app/core/rendering.js','client/app/assets/resource-repairs.js'],tables:[],methods:[]},
  hotUpdate:{tests:['test/hot-update.cjs','test/hot-update-build.cjs','test/hot-update-auth.cjs','test/hot-update-android.ps1','test/content-pairing.cjs','test/content-network.cjs','test/android-java.ps1'],
    modules:['server/content.cjs','server/paths.cjs','server/codec.cjs','client/app/core/rpc.js','client/app/core/state.js',
      'server/update-format.cjs','server/client-release.cjs','server/hot-update.cjs','server/session.cjs','server/accounts.cjs','server/websocket.cjs','client/app/core/compatibility.js','client/app/core/network.js','android/src/com/maple/bzonline/UpdateManifest.java','android/src/com/maple/bzonline/HotUpdateManager.java','android/src/com/maple/bzonline/UpdateTransport.java','android/src/com/maple/bzonline/MainActivity.java','android/src/com/maple/bzonline/GameResources.java'],tables:[],methods:['GetRoldSaveTime','SaveGame']},
  gemReflection:{tests:['test/gem-reflection.cjs','test/source-fixes-ui.cjs'],modules:['client/rules/gem-reflection.js','client/app/entry.js','client/app/systems.js','server/battle-runtime.cjs'],tables:[raw('gemattribute','attribute value value2',[42]),raw('gemrefineattribute','attribute classification levelup',[27]),raw('setattributes','id percentage',[60,61,4009]),view('skills-extra.json','text')],methods:[],validate(configs){
    const row=configs['battle-config.json'].tables.gemrefineattribute[27];
    if(row.attribute!==4009||row.classification!==4||JSON.stringify(row.levelup)!=='[1,4]')throw Error('反伤抗性精炼来源改变，须重新核对百分比单位');
  }},
  equipmentRestore:{tests:[...tradeTests,'test/legacy-entitlements.cjs','test/box-inventory.cjs',
      'test/module-equipment-browser.cjs','test/storage.cjs','test/equipment-restore.cjs','test/source-fixes-ui.cjs'],modules:[...tradeBridge,'server/equipment.cjs','server/equipment-disposal.cjs','server/store.cjs',
      'client/systems/equipment-runtime.js','server/consumables.cjs',
      'server/washing.cjs',
      'server/equipment-split.cjs','server/forging.cjs','server/systems.cjs',
      'server/gameplay.cjs','client/app/features/workshop.js','client/app/features/online.js',
      'server/equipment-restore.cjs','server/role-gems.cjs'],tables:[
      raw('effectcategory','id effect'),view('skills-extra.json','text','',[9154]),
      raw('random_config','AttrType Fluctuate'),raw('lockprice','id price'),raw('skill_radom','ID Name'),
      view('systems.json','equip_up','id item type material1 num1 material2 num2 material3 num3 material4 num4 material5 num5 material6 num6'),
      view('systems.json','equip_pay','level_begin level_end item item1'),
      view('systems.json','washprice','essence_b gold_b essence_a gold_a essence_s gold_s'),
      view('systems.json','random_attribute'),view('systems.json','equip_random'),view('tables.json','skill','ID Replace'),
      view('equipment-extra.json','equip_punch','id material gem'),view('equipment-extra.json','gemgenerate','type'),
      view('equipment-extra.json','gemsprice','quality remove'),view('tables.json','item','Type Data1 quality'),
      raw('weaponskin','id WeaponType unlock cost begintime endtime equip weaponFightSkin'),
      view('equipment-extra.json','weaponskin','id WeaponType unlock cost begintime endtime equip weaponFightSkin'),
      raw('item','ID Effect Data1',[10745,10746,10747,10748,10749,10750]),
      view('skills-extra.json','text','',[6016277,6016279,6016281,6016283]),
      raw('equip_uppay','type gold'),view('systems.json','luckywash','k a b luckyone luckyall',['b','a','s']),values('constants.json',[83,84,409,411,572]),
      view('tables.json','item','ID Type Price Effect EquipType WeaponType BuffSet canwash decomposition decompose equiplevel'),raw('equip_punch','id material'),raw('gemsprice','quality remove'),raw('item','ID quality EquipType'),view('tables.json','item')],methods:['equipInheritSplit','equipInherit','equipWash','changeProperty','equipUpgrade','EquipSuitsUpgrade','checkLive',
      'beginCast','endCast','getWashEquip',
      'equipPunchDisassembly',
      'PutOnEquipment','UnloadingEuipment','addEquipLock','clearEquipWeaponSkin','delEquipLock',
      'equipBatchResolve','equipPunch','equipResolve','equipWeaponSkin','gemInlay','getEquipLock',
      'getPlayerAutoConfig','getWeaponSkinData','saleItem','setPlayerAutoConfig','unlockWeaponSkin'],
    validate(configs){
      const skins=configs['battle-config.json'].tables.weaponskin;
      const price=p=>Array.isArray(p) && (!p.length || p.length===2 && p[0]===2 && Number.isSafeInteger(p[1]) && p[1]>0);
      if (!require('node:util').isDeepStrictEqual(skins,configs['equipment-extra.json'].weaponskin) ||
          skins[6]?.equip!==1101 || skins[7762] || !Object.values(skins).every(w=>price(w.unlock)&&price(w.cost)))
        throw Error('Review weapon skin prices, projection and legacy imprint mapping');
    }
  },
  chatHistory:{tests:['test/chat-history.cjs','test/cross-chat.cjs'],modules:['server/martial-evaluation.cjs',
      'server/chat-history.cjs','server/online-chat.cjs','server/online-social.cjs','server/websocket.cjs','client/app/features/online.js'],tables:[],methods:['FriendList',
      'AnswerFriend','ApplyFriend','FindFriend','FriendDelete','FriendRegister','GetOnHookFriendLis',
      'openChatPacketRed','rogueFindFriendByID','setChatRedData']},
  rogueNpc:{
    tests:['test/rogue-npc.cjs','test/rogue-battle-resume.cjs','test/rogue-exploration-browser.cjs','test/endless-cycle.cjs','test/content-pairing.cjs'],
    modules:['client/rules/rogue-npc.js','client/systems/content-contract.js','client/systems/equipment-runtime.js','server/exploration/config.cjs',
      'server/rogue/index.cjs','server/rogue/battle.cjs','server/rogue/pve-resume.cjs','server/rogue/effects.cjs','server/rogue/state.cjs',
      'server/battle/skill-actions.cjs','server/consumable-quantity.cjs','client/app/features/special-battles.js',
      'server/npc-skills.cjs','server/battle-runtime.cjs','server/endless/battle.cjs'],
    tables:[raw('rogue_level','id level_buff season level_score judge buff',Array.from({length:29},(_,i)=>i+1)),
      raw('rogue_item','id buff',[469,470,471,472,473,474,475,476,477,478]),
      raw('rogue_book','id skill skill_open season_unlock',[49,110,111]),raw('ai','',[706,707]),
      raw('Rogue_trunk','id type npc'),raw('rogue_floorbuff','playerbuff enemybuff'),raw('rogue_elite','ID sect'),
      raw('npc','NpcID Type NpcName ModelID bili shenfa gengu wuxing exp HP MP Attack Hit Miss Defense face sex Weapon Equip jineng qinggong neigong AttributeType AI BreakDef InterDamRes HardModel excess exchange_npc'),
      raw('item','ID EquipType Property1 Data1 Property2 Data2 Property3 Data3 Property4 Data4 Property5 Data5',[1411,1502,1510,1511]),
      raw('npc','NpcID Weapon Equip HardModel',[16079,16093,16119,16380,16406,16382,16386,16974,16975,16976,17330,17331,17332]),
      raw('skill','ID Type Type1 BigSkill SpecialCast'),raw('skill_condition','usecondition'),
      raw('item','ID Type Effect fightlimit combat_type cd_public'),view('tables.json','skill','ID BigSkill'),view('tables.json','npc')],
    methods:['enterRoguePVEBattle','beginRoguePVEBattle','roguePveBattleResult'],
    validate(configs) {
      const {rogue_level:levels,npc,item,Rogue_trunk:trunks}=configs['battle-config.json'].tables;
      const {applyOffhand}=require('../client/rules/rogue-npc.js');
      if(Object.keys(levels).length!==29)throw Error('无量难度档位需要复核');
      for(const id of [27,28,29]){
        const level=levels[id];
        if(level.season!==13 || !level.buff.split('|').includes('2,469') ||
           ![279,280,281,282].every(key=>trunks[key]?.levelunlock.includes(id) &&
             trunks[key].npc[0]===17416+key-279 && trunks[key].maps[0]===(key===279?2315:2316)))
          throw Error('无量心魔难度、守关或卷轴引用需复核 '+id);
      }
      for(const row of Object.values(levels)){
        const seen=new Set();
        for(const line of row.level_buff.split('|')){
          const [type,value]=line.split(',').map(Number);
          if(!/^(?:[1-5]|10|12),-?\d+(?:\.\d+)?$/.test(line)||seen.has(type)||
             (type===4&&!/^-?\d+(?:\.\d{1,2})?$/.test(line.split(',')[1]))||
             (type===10&&!Number.isSafeInteger(value)))throw Error('无量难度参数需要复核 '+row.id);
          seen.add(type);
        }
        if(![1,3,5,10,12].every(k=>seen.has(k))||(!seen.has(4)&&row.id!==3)||(!seen.has(2)&&![2,3].includes(row.id)))
          throw Error('无量难度倍率字段缺失 '+row.id);
      }
      const ids=new Set(Object.values(trunks).flatMap(t=>t.npc));
      for(const id of ids){
        const n=npc[id];
        if(!Number.isSafeInteger(n?.Defense)||!Number.isSafeInteger(n?.HardModel?.[1]))throw Error('无量守关模板需要复核 '+id);
        const projected={...n};
        applyOffhand(projected,item);
        if(![projected.Defense,projected.Attack,projected.Hit].every(Number.isFinite))
          throw Error('无量副武器数值需要复核 '+id);
        for(const next of n.exchange_npc)ids.add(next);
      }
    }
  },
  rogueSky:{tests:['test/rogue-sky.cjs','test/rogue-silver.cjs','test/rogue-scout.cjs','test/rogue-evaluation.cjs','test/rogue-admin-browser.cjs','test/rogue-exploration-browser.cjs','test/admin-ui.cjs','test/content-pairing.cjs'],
    modules:['server/rogue/sky.cjs','server/rogue/state.cjs','server/rogue/index.cjs','server/rogue/store.cjs','client/systems/content-contract.js',
      'server/rogue/records.cjs','server/rogue/honor.cjs','server/exploration/config.cjs','server/battle-runtime.cjs',
      'server/backup-files.cjs','server/main.cjs','admin/rogue.html','admin/rogue.js','admin/ui.js','client/app/features/rogue-training.js'],
    tables:[raw('rogue_buff','id type effect content season order des'),raw('rogue_level','season level_score'),raw('rogue_talent','unlock'),
      raw('rogue_career','id'),raw('rogue_item','id invisible buff score suit',[33,34,35,36,37,38,39,40,351,352,353]),raw('rogue_suit','id score',[10]),
      raw('rogue_book','id type begin weight lvunlock'),raw('rogue_book','id skill weight',[82]),raw('rogue_store','item rate'),
      raw('Rogue_trunk','type score'),view('skills-extra.json','text','',[6001963]),view('skills-extra.json','text')],
    methods:['getRogueData','startRogueExplore','lastTimeRogueExplore','rogueStartTurnRefresh','rogueEnterFloor',
      'rogueRefreshValuables','roguePveBattleResult','NewRoguePVPBattleResult','endRogueExplore'],
    validate(configs){
      const b=configs['battle-config.json'].tables, texts=configs['skills-extra.json'].text;
      const season=Math.max(...Object.values(b.rogue_level).map(r=>r.season||1),...Object.values(b.rogue_talent).map(r=>r.unlock?.[0]||1));
      const rows=Object.values(b.rogue_buff).filter(row=>row.season===season);
      if(!rows.length || new Set(rows.map(row=>row.order)).size!==rows.length || b.rogue_book[82].weight!=='0')
        throw Error('无量天象轮换或特殊武学配置需要核实');
      for(const {id,type,effect,content,des} of rows){
        const valid=type==='0' && (/^1002,60,[4-9]\|1002,60,[4-9]$/.test(effect) ||
          /^1,35[123]$/.test(effect) && b.rogue_item[effect.slice(2)].invisible===1 && b.rogue_item[effect.slice(2)].score===0) ||
          type==='3|12,13,14' && effect==='1003,82' && content==='0,0|1,25|2,75|3,225|4,375|5,450' ||
          type==='4|10' && effect==='1001,20000' ||
          /^1\|\d+(,\d+)*$/.test(type) && type.slice(2).split(',').every(key=>b.rogue_career[key]) && effect==='1000,1.045' ||
          type==='2|6001' && effect==='1001,12000' || type==='2|1001' && effect==='1001,1100';
        if(!valid || !texts[des])throw Error('无量天象条件或效果需要核实 '+id);
      }
    }},
  rogueRank:{tests:['test/rogue-careers.cjs','test/rogue-rank-realms.cjs','test/rogue-honor.cjs','test/rogue-silver.cjs','test/rogue-sky.cjs','test/rogue-evaluation.cjs','test/rogue-exploration-browser.cjs'],
    modules:['server/rogue/progression.cjs','client/rules/compatibility.js',
      'server/rogue/records.cjs','server/rogue/honor.cjs','server/rogue/index.cjs','server/rogue/state.cjs','server/rogue/commerce.cjs','server/rogue/events.cjs','server/rogue/battle.cjs','server/rogue/pvp.cjs',
      'server/accounts.cjs','server/store.cjs','server/gameplay-inventory.cjs','server/exploration/config.cjs','client/rules/rogue-silver.js','client/app/entry.js','client/app/features/rogue-training.js'],tables:[
    raw('rogue_level','id times locked level_score reward floor judge'),raw('rogue_book','score skill'),raw('rogue_item','id score suit invisible'),raw('rogue_suit','id score'),
    raw('Rogue_trunk','type icon trigger score extra_score'),raw('rogue_elite','score'),raw('skill','ID Type Type1 Replace',[1,2,3,4,5,6,7,8,9,1007,1402]),
    raw('rogue_buff','id type effect'),view('skills-extra.json','text','',[6001963,6003386,6003387,6003388,6003389,6003390,6003398]),
    raw('rogue_rank','id season rank drop pic des'),raw('rogue_reputation','id lv season reputation reward shift reward2 task_reward'),
    raw('item','Type Effect Data1'),raw('player_title','id timeline',[2269,2270,2271]),
    raw('skill'),raw('Friend'),raw('Friend_attribute'),raw('friend_affection'),raw('buff'),raw('acupoint'),
    view('tables.json','item'),view('tables.json','skill'),view('constants.json',null),view('skills-extra.json','text'),
  ],methods:['getRogueData','rgHonorRankData','rgGetHonorData','rgGetHonorRed','rgHonorWeekReward','rgHonorLvReward','rgHonorRankReward','roguePveBattleResult','NewRoguePVPBattleResult','endRogueExplore',
      'rgLookOther','rogueFindFriendByID'],
  validate(configs){
    const levels=configs['battle-config.json'].tables.rogue_level;
    if (!Object.values(levels).every(row=>/^\d+(?:\.\d{1,2})?\|\d+(?:\.\d{1,2})?$/.test(row.level_score) &&
        row.judge?.length===2 && row.judge.every(Number.isSafeInteger) && row.judge[0]>=0 && row.judge[1]>row.judge[0]))
      throw Error('Review rogue score multipliers and precision');
    const trials=Object.values(configs['battle-config.json'].tables.Rogue_trunk)
      .filter(t=>t.type===7001 && t.icon==='9');
    if (!trials.length || trials.some(t=>! /^(?:13&6,\d+\|)+14$/.test(t.trigger)))
      throw Error('无量试炼强敌与奖励关联需要复核');
  }},
  adminEquipment:{
    tests:['test/snapshot-policy.cjs','test/quick-loadout.cjs','test/quick-loadout-browser.cjs',
      'test/storage.cjs','test/admin-operations.cjs','test/admin-operations-browser.cjs','test/http.cjs','test/equipment-restore.cjs'],
    modules:['server/copy-backpack.cjs','server/mail.cjs','server/inventory.cjs','server/role-gems.cjs',
      'server/gameplay-inventory.cjs',
      'client/app/features/online.js','server/quick-loadout.cjs','server/equipment-id.cjs',
      'server/equipment-capacity.cjs','server/accounts.cjs','server/store.cjs','admin/items.html','admin/items.js',
      'server/management.cjs','server/washing.cjs','server/equipment.cjs','server/main.cjs',
      'client/app/features/inventory.js','admin/index.html','admin/role.js','admin/theme.css'],
    tables:[raw('item','ID Type Name EquipType WeaponType equiplevel name_add'),view('tables.json','item','ID Type Name EquipType WeaponType equiplevel name_add'),
      raw('item','Effect fuse BuffSet canwash Data1 quality'),raw('suit','num name'),
      raw('setattributes','name',[1,2,3,4,5,7,8,9,24,25,26,27,28,29]),
      raw('setattributes','name percentage',[4001,4002,4003,4004,4005,4007,4008,4009,4013,4014]),
      raw('gemgenerate','type attribute1 attribute2 attribute3 attribute4'),
      raw('gemattribute','attribute value value2'),raw('gemrefine','attribute',[1,2,3]),
      raw('gemrefineattribute','classification attribute levelup'),values('constants.json',[60]),
      raw('equip_punch','id des gem'),view('equipment-extra.json','equip_punch','id des'),view('skills-extra.json','text'),
      view('tables.json','skill','Name Replace Type'),raw('skill_radom','Name',[0,1,2,3,4,5,6]),raw('random_config','3 4 5 Fluctuate'),
      view('systems.json','equip_random','Atk Def BreakDef HP Hit Dodge Wearable PrimaryAttr WeaponCoe InterDamRes SkillLv'),
      view('systems.json','random_attribute','Atk Def BreakDef HP Hit Dodge Wearable PrimaryAttr WeaponCoe InterDamRes SkillLv')],
    methods:['getGMGiveItemList','GetGMGiveItem','GetEmailState'],
    validate(configs) {
      require('./quick-loadout.cjs').compile(configs['battle-config.json'].tables,
        configs['systems.json'],configs['skills-extra.json'].text,configs['tables.json'].skill);
    },
  },
  realmAccounts:{tests:['test/server-selection.cjs','test/content-network.cjs','test/admin-ui.cjs','test/rogue-admin-browser.cjs','test/realm-http.cjs','test/release-201-services.cjs','test/realm-status.cjs','test/release-210-ui.cjs',
      'test/accounts.cjs','test/account-transactions.cjs','test/admin-operations.cjs','test/admin-operations-browser.cjs','test/save-compatibility.cjs'],
    modules:['server/account-name.cjs','server/player-settings.cjs','server/notices.cjs','client/account-login.js',
      'client/app/features/services.js','admin/notices.js',
      'server/accounts.cjs','server/realms.cjs','server/realm-transfer.cjs','server/store.cjs','server/main.cjs','client/app/core/server-selection.js','admin/manage.html','admin/dashboard.js','admin/ui.js',
      'server/role-profile.cjs','server/role-storage.cjs','server/save-schema.cjs','server/backup.cjs','server/backup-files.cjs','server/secret-orders.cjs',
      'server/tournament.cjs','server/session.cjs','server/websocket.cjs','server/pvp.cjs','server/teams.cjs','server/online-social.cjs',
      'admin/theme.css','admin/model.js','admin/accounts.html','admin/accounts.js','admin/characters.html','admin/characters.js',
      'admin/items.html','admin/items.js','admin/rogue.html','admin/rogue.js','server/rogue/node-players.cjs'],
    tables:[view('skills-extra.json','text','',[1029,1030,1031,1032,1033])],methods:['ChangeName','changeAutomaticFight','GetChatAddress','LoginReq','BackToLogin','TellAction','recordAttributes','GetServerList']},
  // realm-labels also checks SenderId-based self layout through the native chat entry.
  crossChat:{tests:['test/chat-endpoints.cjs','test/chat-ui-browser.cjs','test/cross-chat.cjs','test/realm-labels.cjs','test/content-network.cjs','test/release-201-services.cjs','test/realm-nodes.cjs','test/realm-dungeon-http.cjs'],modules:['server/chat-title.cjs','client/app/features/online.js',
      'server/realms.cjs','server/online-chat.cjs','server/online-social.cjs','server/websocket.cjs','server/teams.cjs','server/battle/group-engine.cjs','server/tianji-locks.cjs','server/dungeon-exchange.cjs','client/app/core/network.js','client/app/features/cross-chat.js','client/app/features/realm-labels.js','client/app/core/runtime.js','client/app/core/connection-dialog.js'],tables:[
    view('tables.json','protoidmap'),view('extended.json','player_title'),view('systems.json','copyconstant','id'),raw('map','type1'),
    raw('Friend','name'),view('skills-extra.json','text','',[401]),
    raw('item'),raw('skill'),raw('Friend'),raw('Friend_attribute'),raw('friend_affection'),raw('buff'),raw('acupoint'),
    view('tables.json','item'),view('tables.json','skill'),view('constants.json',null),
  ],methods:['changeWorldServer','FindFriendByID']},
  globalPvp:{tests:['test/pvp-vitals-browser.cjs','test/activity-board-browser.cjs','test/admin-operations.cjs','test/admin-operations-browser.cjs','test/tournament-realms.cjs','test/pvp-revisions.cjs','test/release-201-services.cjs','test/realm-labels.cjs','test/cross-pvp-rating.cjs','test/cross-pvp-records.cjs','test/cross-pvp-client.cjs','test/cross-pvp-services.cjs'],
    modules:['server/player-ai.cjs','server/martial-evaluation.cjs',
      'server/pvp-ladder.cjs','server/pvp-partners.cjs','server/role-gems.cjs','client/app/features/pvp.js','client/app/features/battle-vitals.js',
      'admin/tournament.html','admin/tournament.js','admin/tournament-plan.js','admin/model.js','admin/theme.css','server/accounts.cjs','server/store.cjs',
      'server/pvp.cjs','server/pvp-records.cjs','server/pvp-record-archive.cjs','server/cross-pvp-rating.cjs','server/cross-pvp-settlement.cjs','server/tournament.cjs','server/online-ranks.cjs','server/realms.cjs','server/main.cjs','client/app/features/realm-labels.js','client/app/features/subtitle-transport.js','client/app/features/replay-lifecycle.js','client/app/features/services.js','client/app/features/online.js','client/app/features/role.js','client/app/features/progression.js'],tables:[
    view('tables.json','protoidmap'),view('tables.json','item'),view('tables.json','skill'),view('constants.json',null),
    raw('item'),raw('skill'),raw('skill_level'),raw('skill_quality'),raw('skill_Trick'),raw('buff'),raw('acupoint'),
    raw('Friend'),raw('Friend_attribute'),raw('friend_affection'),raw('equip_punch'),raw('lh_level'),
    view('skills-extra.json','text','',[4506,5064,5193,7054,7055,7056]),
  ],methods:['sycnPlayerItemData','LookOther','jionChatPkServer','ChatPkActivity','cancelChatPk','getChatPkAward','receiveChatPkAward','receiveChatPkSportsPointAward','wuLinAssemblyApplyReq','jionWuLinPkServer','cancelWulinPk','getwulinArenaData','uploadPlayerArenaData','rankList','ChallengePVP','NewPVPBattleResult','AddSubtitleReq',
      'GetSchoolRankList','boosRankList','getChatPkAiSet','getGoodAndEvilRankData','setChatPkAiSet',
      'setChatPkOption','towerRank'],
    localMethods:['localPvpAction','enterWuLinElimination']},
  crossPvpRating:{tests:['test/cross-pvp-rating.cjs','test/cross-pvp-services.cjs'],
    modules:['client/rules/compatibility.js','server/cross-pvp-rating.cjs','server/cross-pvp-settlement.cjs','server/martial-evaluation.cjs','server/online-ranks.cjs','server/pvp.cjs'],tables:[
      raw('fight_initial','id level_down level_up integral_new',[1,2,3,4,5]),
      raw('fight_win','id level_down win1 false1 win2 false2',[1,2,3,4,5,6,7]),
      raw('fight_part','id integral_down integral_up name win loss',[1,2,3,4,5,6,7,8]),
      raw('constant','Date',[218]),values('constants.json',[218]),
      view('skills-extra.json','text','',[4528,4529,4530,4531,4532,4533,4534,7023]),
      raw('skill','ID Type Type1 Replace'),view('tables.json','skill','Type Type1'),raw('skill_quality'),raw('skill_level'),
    ],methods:['jionChatPkServer','ChatPkActivity'],validate:configs=>require('./cross-pvp-rating.cjs').validate(configs)},
  crossMatch:{tests:['test/cross-robot.cjs','test/cross-pvp-services.cjs','test/cross-pvp-records.cjs','test/realm-labels.cjs','test/activity-board-browser.cjs'],modules:['server/cross-match.cjs','server/cross-robot.cjs','server/cross-robot-appearance.cjs','server/role-appearance.cjs','server/battle-runtime.cjs','server/npc-skills.cjs','server/pvp.cjs','server/pvp-records.cjs','server/pvp-record-archive.cjs','server/cross-pvp-settlement.cjs','client/app/features/cross-match.js','client/app/features/realm-labels.js','client/app/systems.js','client/systems/combat-rules.js','client/systems/content-contract.js'],
    tables:[raw('robot','id level sex arms waigong qinggong neigong'),raw('level','Level exp SkillEvaluate'),raw('skill','ID Type Name menpai uniqueskill sex'),raw('fight_part','id integral_down integral_up'),
      raw('RandomName','surname man woman'),raw('rogue_career','id skin'),raw('item','EquipType equip equip1'),raw('face','Score LowerLimit TopLimit'),view('social.json','face','Score LowerLimit TopLimit'),values('constants.json',[17,18]),view('skills-extra.json','text'),
      raw('skill_random','Menpai Common Skill1 Skill2 Skill3 Weapon1 Weapon2 Weapon3'),raw('skill_condition'),view('tables.json','skill','BigSkill'),raw('npc_type'),raw('npc','NpcID Type HardModel',[1189]),view('tables.json','npc','NpcID Type HardModel',[1189])],methods:['jionChatPkServer','cancelChatPk']},
  // v8 sword: two owner turns of shared cooldown, two-turn seal, native fixed defense debuff.
  consumableUse:{tests:['test/consumables.cjs','test/group-vitals-browser.cjs','test/fixed-resource-gifts-client.cjs','test/pvp-vitals-browser.cjs','test/rogue-battle-resume.cjs','test/battle-engine-audit.cjs','test/rogue-duel-bag-browser.cjs','test/solo-battle.cjs','test/solo-client.cjs','test/tower-event-rewards.cjs','test/realm-dungeon-http.cjs','test/battle-revisions.cjs'],
    modules:['server/consumables.cjs','server/medicine.cjs','server/main.cjs','client/systems/content-contract.js','client/app/features/item-use.js','client/app/features/battle-vitals.js','server/solo-battle.cjs','server/tower/battle.cjs','server/tower/state.cjs','server/battle/group-engine.cjs','server/battle-runtime.cjs','client/app/features/solo-battle.js','client/app/features/group-battle.js','client/app/features/tower.js'],tables:[
    raw('item',medicineFields,mapMedicines),view('tables.json','item',medicineFields,mapMedicines),
    raw('item','ID Type Effect Data1 Data2 SpecialData'),view('tables.json','item','ID Type Effect Data1 Data2 SpecialData'),
    raw('item','ID Name Description',[9607,9608]),raw('item','ID Type Effect Data1',[4745]),view('tables.json','item','ID Type Effect Data1',[4745]),view('skills-extra.json','text'),
    raw('lh_temporary'),raw('master_book'),raw('formula'),raw('mount'),raw('player_title'),raw('helper'),raw('Cosmetic'),raw('weaponskin'),raw('skill_Trick'),
    raw('skill'),raw('buff'),view('tables.json','skill'),values('constants.json',[33]),
  ],methods:['useItem','rgUseItem'],
  validate(configs){
    const raw=configs['battle-config.json'].tables,items=configs['tables.json'].item;
    const {mapEffect}=require('./medicine.cjs');
    for(const row of Object.values(raw.item)){
      if(row.Type!==2 || (row.ID!==3316 && row.Effect!==33))continue;
      if(!mapMedicines.includes(row.ID) || medicineFields.split(' ').some(key=>row[key]!==items[row.ID]?.[key]) ||
         !mapEffect(row) || (row.ID===3316 ? row.Effect!==23 : !raw.skill[row.Data2]))
        throw Error('地图药物属性或附带战斗技能需复核 '+row.ID);
    }
    for(const id of mapMedicines){
      if(raw.item[id].Type!==2 || raw.item[id].Effect!==(id===3316?23:33))throw Error('药物类型需复核 '+id);
    }
  }},
  garden:{
    modules:['server/butler.cjs','server/consumables.cjs','server/store.cjs','client/app/features/role.js',
      'server/martial-evaluation.cjs','server/consumable-quantity.cjs',
      'server/garden.cjs','server/garden-rules.cjs'],
    tests:['test/legacy-entitlements.cjs',
      'test/garden.cjs'],tables:[
    raw('helper','id price show reward saveTime',[1,2,3,4,5,6,7,8]),raw('AutoDailyTask','timecost',[1,2,3,4]),
    raw('circle_task','low_limit limit TalkNpc FightNpc _Money _Exp _Potential'),values('constants.json',[420,425,434]),
    raw('item','ID Effect Data1',[9809,10037,10038]),view('skills-extra.json','text','',[6001255]),
    raw('home_plant_crop','seed seednum exp seedtime seedling grow mature ten fifty hundred matureitem maturenum tenitem tennum fiftyitem fiftynum hundreditem hundrednum speed effect'),
    raw('home_plant_show','seed'),raw('house','mapid'),raw('home_plant_exp','exp'),
    raw('home_plant_details','num',[2,10,11,12,24,25,26,28,31,32]),
    raw('item',''),view('skills-extra.json','text'),
  ],methods:['buildHomeFarm','removalHomeFarm','getHomeList','batchSeedCrop','changeSate','reclaimLand','obtainCrop','cleanDeadCrop','onKeyObtainCrop','recommendOHomes','findOHomes','findOhter','getFriendHomeList','expediteCrop',
      'BuyHomeCrop','DogBattleResult','FeedDog','buyHelper','buyMonthlyFee','callHelperId','dispatch',
      'dispatchAward','dispossHomeEvent','getBackShop','getEvaluateData','getHelperCallList',
      'getHousekeeper','homeSpeicalAward','lookDogLog','onKeyDispossHomeEvent','pushEvaluateData',
      'receiveHelperReward','receiveNotice','recommendFindOHomes','seedCrop','setHelper','setTemplateData',
      'stealCrop']},
  inn:{tests:['test/inn.cjs','test/inn-background.cjs',...optional('test/inn-permanent.cjs'),'test/source-fixes-ui.cjs','test/activities-client.cjs','test/snapshot-policy.cjs'],modules:['client/rules/compatibility.js','server/inn.cjs','server/inn-rules.cjs','server/inn-dining.cjs','server/activities.cjs','client/app/features/inn.js','client/app/features/inn-dining.js','resources/provenance.json','resources/assets/sfx/native/f4/f4a4bc18-f14f-47b4-b593-4b557dd20441.b8121.mp3'],tables:[
    raw('active','begintime endtime',[38]),raw('constant','Date',[320,344]),
    raw('productconfig','id foodbag num2 num4 num10 unlock_pop unlock_price speed_price'),
    raw('foodconfig','id initial_num'),raw('dishconfig','id initial_num unlock_pop unlock_cookbook cost food_require price cooktime eattime add_exp'),
    raw('cookconfig','id num cookexp unlock_pop cost limit'),raw('tableconfig','id unlock_pop cost'),
    raw('hotlevelconfig','id pop_require guest guestcd'),raw('sim_shopconfig','id type price sell_limit cookbook food_bag'),
    view('tables.json','item'),
  ],localMethods:['getInnDining'],methods:['getInn','getInnProductList','getInnCookList','getInnBag','getInnCook','productUnlock','productStart','productReceive','productAccelerate','dishUnlock','cookUnlock','cookStart','cookReceive','cookAccelerate','tableUnlock','startEatByTable','endEatByTable','tableReceive','getInnShop','innBuyShop','getInnRank',
      'completeOrderByHotVal','createOrderByHotVal','redeemTable','startAndCloseInn']},
  skillSkins:{
    modules:['server/skill-skins.cjs'],
    tests:['test/skill-skins.cjs'],tables:[
    raw('skillskin','id type skill unlock'),raw('skillskin_shop','id type item price ontime offtime'),raw('skillskin_shop_sale','number sale'),
    raw('constant','Date',[543]),raw('item','ID Type Effect Data1'),raw('skill','ID Type Type1'),
    raw('skill_Trick','type Trick_use_quality skill parameterM'),view('tables.json','item'),view('client-extra.json','degree'),
  ],methods:['equipSkillSkin','removeSkillSkin','getSkillSkinActiveShop','buySkillSkinActiveShop',
      'buySkillSkinShop','getSkillSkinShop','refreshSkillSkinShop']},
  achievements:{tests:['test/achievements.cjs',...optional('test/achievement-claim-all.cjs'),'test/source-fixes-ui.cjs','test/achievement-ledger.cjs','test/achievements-combat.cjs','test/achievements-levels.cjs','test/native-20261223.cjs','test/rogue-hidden.cjs'],modules:['server/collections.cjs','client/app/features/role.js','server/rogue/index.cjs',
      'server/achievements.cjs',...optional('client/app/features/achievements.js','client/app/edition.js')],tables:[
    raw('achieve_list','id type type1 require pre-require times group reward point time opentime des'),raw('achieve_group','id type type1'),raw('achieve_rate','id group points item'),raw('achieve_suit','id reward'),raw('npc','fightarray'),
    raw('achieve_suit','id reward achieve opentime',[2,241,242,243,244,245]),raw('Rogue_trunk','type npc'),
    raw('mount','id',[1074,1075]),raw('fashionall','id',[26049,27049,26050,27050]),raw('skill_Trick','ID'),
    raw('skillskin','id unlock'),raw('lh_level'),raw('skill','ID Type Type1 Replace'),raw('item','ID EquipType'),view('tables.json','item'),view('tables.json','skill','Type Type1'),view('skills-extra.json','text'),
  ],methods:['getAchieveData','receiveAchieveReward','receiveAchieveRateReward','CheckBattleResult',
      'getAchieveMark','receiveAchieveSuitReward','setAchieveMark']},
  taskRoutes:{
    modules:['server/task-routes.cjs'],
    tests:['test/task-routes.cjs'],tables:[
    view('tables.json','tasknew','TaskID Type TaskType'),
    raw('tasknew','TaskID Type TaskType'),
  ],methods:['acceptTask','getFinishTaskAward','acceptCircleTask','getCircleTaskAward']},
  ordinaryTasks:{tests:['test/ordinary-tasks.cjs','test/task-snapshots.cjs','test/task-conditions.cjs','test/story-opening.cjs','test/role-entry-browser.cjs',
      'test/task-matrix.cjs','test/task-battles.cjs','test/story-routes.cjs'],
    modules:['server/equipment-id.cjs','server/gameplay-inventory.cjs','server/schools.cjs','server/gameplay.cjs',
      'server/ordinary-tasks.cjs','server/game.cjs','server/role-creation.cjs','client/app/features/role-entry.js',
      'server/game-calendar.cjs','server/gameplay-conditions.cjs','server/teams.cjs','server/activity-schedule.cjs','server/original.cjs',
      'server/task-intimacy.cjs','server/battle-runtime.cjs','server/store.cjs','server/battle/group-engine.cjs'],tables:[
    raw('face','Score LowerLimit TopLimit'),raw('body','Score LowerLimit TopLimit'),
    raw('gametime','id weather1 weather2 weather3 weather4 weather5 weather6 weather7 weather8 weather9 weather10 festival1 festival2 festival3 festival4 festival5 festival6 festival7 festival8 festival9 festival10'),
    raw('weather','id time'),raw('map','ID area'),raw('active','id begintime endtime',[26]),
    view('tables.json','tasknew','TaskID Type TaskType FinishDialog Pre-Require Require SpRequire ReceiveNpc Repeat Record Reward clear_task likability'),
    raw('tasknew','TaskID Type TaskType FinishDialog Pre-Require Require SpRequire ReceiveNpc Repeat Record Reward clear_task Chain likability'),
    raw('dialog','Choose'),raw('newguide','id start way point interval'),values('constants.json',[45,46,54]),
    raw('npc','NpcID Camp group menpai'),raw('morality','id Morality 0 1 2'),
    raw('tasktime','begintime endtime'),raw('lh_event','id type parameter over'),
    raw('skill','ID Type Type1 Replace'),view('tables.json','skill','Type Type1'),
    view('tables.json','item','ID Type EquipType'),view('tables.json','drop'),
  ],methods:['joinSchool','exitSchool','CheckOutSchool','OutSchool','sycnTask','acceptTask','getFinishTaskAward','ReqSelfBattleInfo','CheckBattleResult']},
  skillPills:{
    modules:['server/skill-pills.cjs'],
    tests:['test/skill-pills.cjs'],tables:[
    raw('item','ID Type Effect Data1'),raw('skill','ID Type Type1 Replace Coefficient'),
    raw('level','SkillPotential NeedBreak'),raw('skill_quality'),values('constants.json',[34,41]),
    view('tables.json','item','ID Type EquipType'),
    view('tables.json','skill'),view('skills-extra.json','ill'),view('skills-extra.json','quality'),
    view('skills-extra.json','text'),view('systems.json','master_book'),
  ],methods:['ChooseFixDan']},
  ageConsumables:{
    modules:['client/app/features/age-consumables.js',
      'server/age-consumables.cjs'],
    tests:['test/age-consumables.cjs'],tables:[
    raw('item','ID Type Effect Data1'),view('tables.json','item','ID Type Effect Data1'),
    raw('constant','Date',[72]),values('constants.json',[72]),
  ],methods:['recoverYoung']},
  fixedFashionGifts:{tests:['test/fixed-fashion-gifts.cjs'],modules:['server/wardrobe.cjs','server/fixed-fashion-gifts.cjs',
    'server/gameplay-inventory.cjs','server/exchanges.cjs'],tables:[
    raw('item','ID Type Effect EquipType Data1 Name Description'),raw('drop'),
    view('tables.json','item','ID Type Effect EquipType Data1 Name Description'),view('tables.json','drop'),view('skills-extra.json','text'),
  ],methods:['useItem'],validate:configs=>{
    const gifts=require('./fixed-fashion-gifts.cjs');
    for(const row of gifts.contracts)gifts.contract(row.id,{items:configs['tables.json'].item,texts:configs['skills-extra.json'].text,drops:configs['tables.json'].drop,rawDrops:configs['battle-config.json'].tables.drop});
  }},
  fixedPotentialGifts:{
    modules:['server/fixed-potential-gifts.cjs','server/fixed-gift-transaction.cjs'],
    tests:['test/fixed-potential-gifts.cjs'],tables:[
    raw('item','ID Type Effect EquipType Data1 Data2 Data3 Data4 Data5 Name Description box_condition DeleteDate SpecialData BuffSet Condition1 Condition2 Condition3 Condition4 Condition5 Property1 Property2 Property3 Property4 Property5'),raw('drop'),
    view('tables.json','item'),view('tables.json','drop'),view('skills-extra.json','text'),
  ],methods:['useItem'],validate:configs=>{
    const gifts=require('./fixed-potential-gifts.cjs');
    for(const row of gifts.contracts)gifts.contract(row.id,{items:configs['tables.json'].item,rawItems:configs['battle-config.json'].tables.item,texts:configs['skills-extra.json'].text,drops:configs['tables.json'].drop,rawDrops:configs['battle-config.json'].tables.drop});
  }},
  storage:{
    modules:['server/storage.cjs'],
    tests:['test/storage.cjs'],tables:[
    raw('warehouse','level conditions price capacity'),raw('house','mapid mapid_real'),
    raw('item','ID Type EquipType Effect save'),view('tables.json','item','ID Type EquipType Effect save'),
  ],methods:['PushEquip','PopEquip','upgradeStorage']},
  fixedResourceGifts:{
    modules:['server/fixed-resource-gifts.cjs','server/fixed-resource-gift-contracts.cjs','server/fixed-gift-transaction.cjs'],
    tests:['test/fixed-resource-gifts.cjs','test/fixed-resource-gifts-client.cjs'],tables:[
    raw('item','ID Type Effect EquipType Data1 Data2 Data3 Data4 Data5 Name Description box_condition DeleteDate SpecialData BuffSet Condition1 Condition2 Condition3 Condition4 Condition5 Property1 Property2 Property3 Property4 Property5'),raw('drop'),
    view('tables.json','item'),view('tables.json','drop'),view('skills-extra.json','text'),
  ],methods:['useItem'],validate:configs=>{
    const gifts=require('./fixed-resource-gifts.cjs');
    for(const row of gifts.contracts)gifts.contract(row.id,{items:configs['tables.json'].item,rawItems:configs['battle-config.json'].tables.item,texts:configs['skills-extra.json'].text,drops:configs['tables.json'].drop,rawDrops:configs['battle-config.json'].tables.drop});
  }},
  verifiedGifts:{
    modules:['server/verified-gifts.cjs','server/verified-gift-contracts.cjs'],
    tests:['test/verified-gifts.cjs','test/fixed-resource-gifts.cjs','test/fixed-resource-gifts-client.cjs'],tables:[
    raw('item','ID Type Effect EquipType Data1 Data2 Data3 Data4 Data5 Name Description box_condition DeleteDate SpecialData BuffSet Condition1 Condition2 Condition3 Condition4 Condition5 Property1 Property2 Property3 Property4 Property5'),raw('drop'),
    raw('SignIn','id item icon main vice describe name',[4]),view('tables.json','item'),view('tables.json','drop'),view('skills-extra.json','text'),
  ],methods:['useItem'],validate:configs=>{
    const gifts=require('./verified-gifts.cjs');
    for(const row of gifts.contracts)gifts.contract(row.id,{items:configs['tables.json'].item,rawItems:configs['battle-config.json'].tables.item,texts:configs['skills-extra.json'].text,drops:configs['tables.json'].drop,rawDrops:configs['battle-config.json'].tables.drop,signIn:configs['battle-config.json'].tables.SignIn});
  }},
  meridians:{
    tests:['test/meridians.cjs',...tradeTests],
    modules:[...tradeBridge,'server/meridians.cjs','server/systems.cjs','server/teams.cjs','server/store.cjs'],
    methods:['upgradeVein','restVein'],
    tables:[
      raw('acupoint','id meridians isorigin maxlevel cost preposition mutex'),
      raw('meridians','id maxlevel acupoint1 acupoint2 acupoint3 acupoint4 acupoint5 acupoint6',[1,2,3,4]),
      view('systems.json','acupoint','id meridians isorigin maxlevel cost preposition mutex'),
      view('systems.json','meridians','id maxlevel acupoint1 acupoint2 acupoint3 acupoint4 acupoint5 acupoint6'),
      raw('copyconstant','type',[90002,90003]),view('tables.json','item','ID Name Description Type Effect',[4424]),
      view('skills-extra.json','text','',[1322,1330,1383,33424,38424,6000628]),
    ],
    validate(configs) {
      const B=configs['battle-config.json'].tables,S=configs['systems.json'],X=configs['skills-extra.json'].text;
      const pill=configs['tables.json'].item[4424],ids=new Set();
      if (X[pill.Name]!=='化元丹' || pill.Effect!==36 || !/消耗一个化元丹/.test(X[1322]) ||
          !/带脉无法重置/.test(X[1322]) || !/团体赛.*免费/.test(X[6000628]) ||
          [90002,90003].some(id=>B.copyconstant[id].type!==99))
        throw Error('需复核重置经脉的道具、带脉和团体赛条件');
      for (const table of ['acupoint','meridians'])
        if (!require('node:util').isDeepStrictEqual(B[table],S[table])) throw Error('经脉派生表不一致 '+table);
      for (const m of Object.values(S.meridians)) {
        if (m.maxlevel!==9 || m.acupoint7) throw Error('需复核经脉层级 '+m.id);
        for (let layer=1;layer<=6;layer++) {
          const options=m['acupoint'+layer],previous=m['acupoint'+(layer===1?6:layer-1)];
          for (const id of options) {
            const p=S.acupoint[id];
            if (!p || p.id!==id || ids.has(id) || p.meridians!==m.id || p.isorigin!==Number(layer===1) ||
                p.maxlevel!==m.maxlevel || p.cost.length!==p.maxlevel || p.cost.some(n=>!Number.isSafeInteger(n)||n<=0) ||
                !require('node:util').isDeepStrictEqual(p.preposition,previous) ||
                options.some(other=>other!==id&&!p.mutex.includes(other)) ||
                p.mutex.some(other=>!S.acupoint[other]?.mutex.includes(id))) throw Error('需复核穴位顺序、消耗和互斥 '+id);
            ids.add(id);
          }
        }
      }
      if (ids.size!==42 || ids.size!==Object.keys(S.acupoint).length) throw Error('需复核经脉穴位范围');
    },
  },
  progression:{tests:['test/progression-rounds.cjs','test/progression-client.cjs','test/rebirth-rounds.cjs','test/partner-levels.cjs','test/release-201-services.cjs','test/native-20261223.cjs'],modules:['server/wardrobe.cjs','server/systems.cjs',
      'client/app/features/role.js','client/app/core/runtime.js','server/gameplay-inventory.cjs','server/fixed-gift-transaction.cjs',
      'server/home.cjs','server/partner-break.cjs','server/gameplay.cjs','client/app/features/gameplay.js',
      'client/rules/cycle-data.js','client/rules/compatibility.js','server/progression.cjs','server/rebirth.cjs','server/battle-runtime.cjs','server/compatibility.cjs','server/management.cjs','server/social.cjs'],tables:[
    raw('skill','ID Type Type1 Replace'),view('tables.json','skill','Type Type1'),raw('blood','date price price2'),
    raw('Friend'),raw('Friend_attribute'),raw('friend_affection'),view('social.json','Friend'),view('social.json','Friend_attribute','levellimit'),values('constants.json',[16,85,91,146,147,257]),
    raw('Friend_skill','id type scene skill friendtype1 unlock'),view('social.json','Friend_skill','id type scene skill friendtype1 unlock'),
    raw('circle_story'),raw('Friend_attribute','levellimit break'),view('skills-extra.json','text'),
    raw('mount','id price upgrade replace bag ontime offtime'),view('social.json','mount','id price upgrade replace bag ontime offtime'),
    raw('fashionall','id type limit ontime offtime'),view('social.json','fashionall','id type limit ontime offtime'),
    raw('item','ID EquipType Name Description',[26049,27049,26050,27050,7298]),
  ],methods:['houseSpecial','isCycleLife','WashMedicine','washAdditionalArr','ChangeBlood','AddChangeBlood','cycleLife','friendPartnerBreak','upFriendPartnerSkill',
      'BeginTitivate','BuyFashion','BuyMount','GetFashionList','GetMountsList','equipTitle',
      'getFriendPartner','getMarryHappinessNum','getPlayerEmojis','setFriendPartnerShow',
      'setPlayerCardMoutsSycn','setPlayerCardType','setPlayerCardWingId','storyExperience',
      'unlockFriendPartner','upFriendPartnerFollow','upFriendPartnerGoFight']},
  combatRevisions:{tests:['test/rogue-battle-resume.cjs','test/pvp-vitals-browser.cjs','test/realms-dungeon.cjs','test/realm-dungeon-http.cjs','test/battle-revisions.cjs','test/group-revisions-client.cjs','test/battle-envelopes.cjs','test/pvp-revisions.cjs','test/special-battle-revisions.cjs','test/special-battles-client.cjs','test/battle-skill-actions.cjs'],modules:['client/app/core/battle-revisions.js','client/app/features/pvp.js',
      'server/pvp.cjs','server/main.cjs','client/app/features/battle-vitals.js','client/app/features/special-battles.js',
      'server/rogue/index.cjs','server/rogue/battle.cjs','server/rogue/pve-resume.cjs','server/battle/role-revisions.cjs','server/battle/skill-actions.cjs'],tables:[
    raw('skill','ID Type1 SpecialCast'),raw('skill_condition','usecondition'),raw('buff','Effect DataN DataM',[4265]),
    raw('npc'),raw('fightarray'),raw('lh_level'),raw('rogue_career'),raw('elite_npc'),raw('map'),view('systems.json','copyconstant','type item'),
  ],methods:['enterMulitiNpcBattle','beginMultiPVEBattle','mulitiNpcBattleResult','ChallengePVP','NewPVPBattleResult']},
  rogueLoot:{tests:['test/rogue-battle-resume.cjs','test/rogue-duel-bag-browser.cjs','test/realm-nodes.cjs','test/rogue-loot.cjs','test/rogue-loot-client.cjs','test/rogue-pvp-outwit.cjs','test/rogue-silver.cjs','test/rogue-sky.cjs','test/rogue-exploration-browser.cjs','test/consumables.cjs','test/content-pairing.cjs',
      'test/special-battle-revisions.cjs','test/special-battles-client.cjs',
      'test/rogue-hidden.cjs','test/rogue-merchant.cjs','test/rogue-odds.cjs','test/rogue-behavior.cjs','test/rogue-seasonal.cjs','test/rogue-drops.cjs','test/box-inventory.cjs','test/rogue-scout.cjs','test/rogue-evaluation.cjs'],
    modules:['client/app/features/role.js','server/rogue/loot.cjs','server/rogue/index.cjs','server/rogue/eligibility.cjs','server/rogue/state.cjs','server/rogue/battle.cjs','server/rogue/pve-resume.cjs','server/rogue/effects.cjs','server/rogue/commerce.cjs','server/rogue/consumables.cjs','server/exploration/role-template.cjs','server/exploration/config.cjs','server/exploration/treasure-content.cjs','server/exploration/consumable-content.cjs','server/medicine.cjs',
      'server/main.cjs','server/consumable-quantity.cjs','client/app/core/battle-envelopes.js','client/app/features/rogue-orders.js',
      'server/battle/skill-actions.cjs','client/app/features/special-battles.js','client/rules/rogue-books.js',
      'client/app/entry.js','client/app/systems.js',
      'server/rogue/hidden.cjs','server/rogue/odds.cjs','server/rogue/gather.cjs','server/rogue/seasonal.cjs','server/rogue/adventures.cjs','server/rogue/scene-tasks.cjs','server/rogue/scout.cjs',
      'server/rogue/sky.cjs','server/rogue/progression.cjs','server/rogue/records.cjs','server/battle-runtime.cjs',
      'server/exploration/emotions.cjs','client/systems/content-contract.js','client/rules/rogue-silver.js','client/app/features/rogue-training.js','server/rogue/pvp.cjs','server/rogue/events.cjs','server/rogue/skills.cjs','server/rogue/store.cjs','server/grasp-policy.cjs','server/skill-knack-rules.cjs'],tables:[
    raw('item',medicineFields,mapMedicines),raw('rogue_store','id item',[7,8,191,192]),
    raw('Rogue_trunk','buff_rate disable'),raw('rogue_elite','ID sect unlock'),
    raw('basic_attribute','ID Data',[14]),raw('rogue_career','id ability item skin'),
    raw('rogue_item','id buff score',[422,423,424,425]),raw('rogue_talent','talent buff',[56,59]),
    view('skills-extra.json','text','',[6015422,6015453,6015497,6015498,6015499,6015500,6015573,6015624,6015630]),
    raw('rogue_gather','id floor drop'),raw('item','ID Type Effect Data1 Description equiplevel',[9569,9607,9608,10340,10341]),
    view('skills-extra.json','text','',[35,118,3589,2304830,2304831,6001993,6002706,6002712,6003309,6003640,6003654,6003668,6003690,6003730,6003733,6004661,6004662]),
    raw('rogue_hidden','id trunk level npcid hidden back probability text',[1]),raw('rogue_point','id floor num group trunk unlock'),
    raw('rogue_adventure','id rate new_rate npc replay Ro_require'),raw('tasknew','TaskID TaskType Pre-Require ReceiveNpc Fight Type SpRequire CompletionEvent rogue_drop'),
    raw('map','ID',Object.keys(rogueSceneTasks).map(Number)),
    raw('tasknew','TaskID TaskType ReceiveNpc',Object.values(rogueSceneTasks).flat()),
    raw('Rogue_trunk','id type icon picture levelunlock maps npc weight fail choose choose2 valuables trigger reward adventureRate adventureNpc newAdventure replace'),
    view('skills-extra.json','text','',[2024129090]),
    raw('rogue_item','id name rare floor unlock invisible available buff value suit replace adjust'),raw('rogue_suit','id'),
    raw('rogue_store','id type item num price rate stage lvunlock'),view('systems.json','equip_up','item type num1 material1'),
    raw('item','ID EquipType WeaponType equiplevel Price Type'),raw('item','ID',[4001]),
    raw('rogue_book','id rare weight lvunlock skill skill_open season_unlock'),raw('skill','ID Type1 BigSkill Replace SpecialCast'),
    raw('skill_condition','usecondition'),raw('skill_quality'),raw('rogue_level','id season floor floorbuff map buff'),
    raw('buff','BuffID Effect DataN',[3922,3929,3931,4179,4183,4187]),
    raw('skill_Trick','ID Trick_use_skill Trick_des_group Trick_quality Trick_use_quality'),raw('rogue_item','id buff description',[22,23,24,25,28,59]),
    raw('skill','ID Type1 Cost',[2003]),view('skills-extra.json','text','',[6002913]),
    raw('skill','ID Type1 steal',[1982,1991]),raw('rogue_floorbuff','playerbuff enemybuff'),
    raw('skill','ID ID1 Description',[1991]),raw('feat','ID Target Trigger Buff1ID Buff1Probability Buff2ID Buff2Probability Buff3ID Buff3Probability',[199101]),
    raw('buff','BuffID Effect DataN Description',[2280,2281,2282]),
    view('skills-extra.json','text','',[6002911,6003282,6003691,6003692,6003693]),
    raw('rogue_talent','unlock'),raw('rogue_talent','talent buff',[51]),view('skills-extra.json','text'),values('constants.json',[513,514,515,547]),
  ],methods:['rogueGatherItems','rgUseItem','getUsedItemAward','rgChooseUsedItemAward','rogueRefreshValuables','rogueOutfitting','rogueInitDataOption','rgSycnWaitData','rogueEventOption','enterRoguePVEBattle','beginRoguePVEBattle','roguePveBattleResult','ChallengeRoguePVP','NewRoguePVPBattleResult',
    'startRogueExplore','rogueEnterFloor','rogueLeaveHideFloor','rogueFloorBuff','rogueAcceptTask','rgEquipWeapon','rogueBuyStore','rogueSellStore',
    'rogueStoreRefresh','rogueStoreTrunkEnd','rogueTianjieshiSellStore',
    'getRogueExchangeGoods','rogueExchangeGoods','rgEquipUpgrade','getRogueFinishTaskAward','lastTimeRogueExplore',
      'rgChangeSkillKnack','rgEquipSkill','rgGetTalentData','rgTalentUpLv','temporarilyRogue'],
  localMethods:['rogueRobStore'],
  validate(configs){
    const b=configs['battle-config.json'].tables;
    const odds=require('./rogue/odds.cjs');
    odds.readOdds(configs['skills-extra.json'].text);
    odds.treasureWeights(b.rogue_item,b.rogue_suit);
    const triggers=new Set(Object.values(rogueSceneTasks).flat());
    const tasks=Object.values(b.tasknew).filter(t=>t.TaskType===3 && t.TaskID>=20000000 && t.TaskID<20100000 && t.ReceiveNpc===0);
    if(tasks.length!==triggers.size || tasks.some(t=>!triggers.has(t.TaskID)))
      throw Error('无量场景触发任务变化，请对照原版地图重新核对');
    if (b.rogue_career[14]?.item!=='2,422' || b.rogue_talent[56]?.buff!=='14,422,423' ||
        b.rogue_talent[59]?.buff!=='14,423,424' || b.rogue_item[425]?.buff!=='0' ||
        [422,423,424].some((id,i)=>b.rogue_item[id]?.buff!=='15,'+(i+1)+',425') ||
        Object.values(b.rogue_point).some(p=>p.unlock.length ?
          p.unlock.some(id=>b.rogue_point[id]?.num!==p.num-1) : p.num!==1))
      throw Error('斥候穿梭天赋、宝物或路线深度需要复核');
    const rule=b.rogue_hidden[1], hidden=Object.values(b.rogue_point).filter(p=>p.group===rule.hidden[1]);
    const markers=new Set(Object.values(b.rogue_elite).flatMap(row=>row.sect.split('|').map(line=>line.split(',').map(Number)))
      .filter(([side])=>side===2).map(([,buff])=>buff));
    for(const item of Object.values(b.rogue_item))for(const line of item.buff.split('|')){
      const [op,buff,required,next]=line.split(',').map(Number);
      if(op===14 && (!markers.has(buff) || !(required>0) || !b.rogue_item[next]))
        throw Error('无量情绪宝物的战斗标记或升级目标需要复核 '+item.id);
    }
    const points=Object.values(b.rogue_point);
    for(const level of Object.values(b.rogue_level))for(const point of points){
      const main=level.map.includes(point.group)&&point.floor<=level.floor;
      if(!main && !(hidden.includes(point)&&level.id>=rule.level[1]))continue;
      if(!point.trunk.some(id=>b.Rogue_trunk[id]?.weight>0 && b.Rogue_trunk[id].levelunlock.includes(level.id)))
        throw Error('无量地图缺少当前难度的有效关卡 '+level.id+'/'+point.id);
    }
    const books=require('../client/rules/rogue-books.js');
    for (const row of Object.values(b.Rogue_trunk))
      if (row.valuables!=='0' && !books.chestWeights(row.valuables))
        throw Error('无量宝箱分类权重需要核查 '+row.id);
    for(const row of Object.values(b.rogue_book)){
      const shown=books.view(row,b.skill,b.rogue_book);
      if(shown!==row && (!b.skill[shown.skill[0]] || !b.skill_quality[shown.skill[0]]))
        throw Error('无量秘籍的替代武学缺少品质配置 '+row.id);
    }
    if (rule.trunk.join(',')!=='6,5,5' || rule.level.join(',')!=='2,12' || rule.probability!==100 ||
        rule.back!==1 || rule.hidden.join(',')!=='1,100' || hidden.length!==3 ||
        hidden.some(p=>p.floor!==1 || p.trunk.some(id=>b.Rogue_trunk[id]?.type!==7001 || b.Rogue_trunk[id].fail!==35)))
      throw Error('画中无相入口、天象、关卡或战败保留比例需要复核');
    for(const row of Object.values(b.rogue_store).filter(r=>r.type===1)){
      const [kind,id]=row.item;
      if(!(kind===1?b.item[id]:kind===3&&b.rogue_book[id]) || !Number.isSafeInteger(row.rate) || row.rate<0 ||
          !Number.isSafeInteger(row.num) || row.num<1 || !row.price.length || row.price.some(n=>!Number.isSafeInteger(n)||n<1))
        throw Error('无量商人报价、库存和权重需要核实 '+row.id);
    }
    for(const id of [10340,10341])if(b.item[id].Effect!==79 || b.item[id].Data1!==id)
      throw Error('无量武器自选箱配置需要核实 '+id);
    for (const table of [b.Rogue_trunk,b.rogue_item]) for(const row of Object.values(table)){
      if(row.replace==='0')continue;
      const match=/^1,(\d+)\|(\d+)$/.exec(row.replace);
      if(!match || !table[match[2]] || table[match[2]].replace!=='0')
        throw Error('无量赛季替换配置需要核实 '+row.id);
    }
    for(const id of [9607,9608]){
      const row=b.item[id];
      if(row.Type!==2||row.Effect!==13||row.Data1!==id||row.Description!==(id===9607?2304830:2304831))throw Error('无量钱袋配置需要核实');
    }
    for(const row of Object.values(b.rogue_gather))for(const entry of row.drop.split('|')){
      const [type,id,n,weight]=entry.split(',').map(Number);
      if(type!==1||!b.item[id]||id===4001||!Number.isSafeInteger(n)||n<1||!Number.isSafeInteger(weight)||weight<=0)
        throw Error('无量散落物配置需要核实 '+row.id);
    }
    const item=configs['battle-config.json'].tables.rogue_item[24];
    if (item.buff!=='9,3,50' || item.description!==6002913 ||
        !configs['skills-extra.json'].text[item.description].includes('战斗后获得的银两提高50%'))
      throw Error('Review rogue treasure 24 battle silver bonus');
  }},
  rogueTheftFixture:{
    tests:['test/rogue-theft-fixture.cjs','test/rogue-silver.cjs','test/rogue-pvp-outwit.cjs','test/rogue-battle-resume.cjs',
      'test/special-battles-client.cjs','test/content-pairing.cjs','test/admin-ui.cjs','test/module-admin.cjs',
      'test/rogue-admin-browser.cjs','test/rogue-exploration-browser.cjs'],
    modules:['server/rogue/theft-fixture.cjs','server/rogue/battle.cjs','server/rogue/pvp.cjs','server/rogue/index.cjs',
      'server/rogue/commerce.cjs','server/backup-files.cjs','server/paths.cjs','server/main.cjs','server/admin-modules.cjs',
      'client/rules/rogue-silver.js','client/app/features/special-battles.js','client/systems/content-contract.js',
      'admin/rogue.html','admin/rogue.js','admin/ui.js','admin/modules.html','admin/modules.js','admin/theme.css','deploy/nginx-admin.conf'],
    tables:[raw('rogue_item','id buff description',[22]),raw('skill','ID ID1 Description',[1991]),
      raw('feat','ID Target Trigger Buff1ID Buff1Probability Buff2ID Buff2Probability Buff3ID Buff3Probability',[199101]),
      raw('buff','BuffID Effect DataN Description',[2280,2281,2282]),raw('Rogue_trunk','id type'),raw('item','ID',[4001])],
    methods:['enterRoguePVEBattle','beginRoguePVEBattle','roguePveBattleResult','ChallengeRoguePVP','NewRoguePVPBattleResult'],
    validate(configs){
      const b=configs['battle-config.json'].tables;
      const theft=b.feat[b.skill[1991].ID1];
      if (b.rogue_item[22].buff!=='1,1991' || b.rogue_item[22].description!==6002911 || b.skill[1991].Description!==6003282 ||
          theft?.ID!==199101 || theft.Target!==1 || theft.Trigger!==3 ||
          ![2280,2281,2282].every((id,i)=>theft['Buff'+(i+1)+'ID']?.length===1 &&
            theft['Buff'+(i+1)+'ID'][0]===id && theft['Buff'+(i+1)+'Probability']===[100,40,5][i] &&
            b.buff[id].Description===6003691+i && b.buff[id].Effect===142 && b.buff[id].DataN.length===1 && b.buff[id].DataN[0]===[2000,1000,1000][i]))
        throw Error('无量探云手结算效果需要核实');
    }
  },
  rogueSceneCrystals:{tests:['test/rogue-silver.cjs','test/rogue-merchant.cjs','test/rogue-crystals.cjs','test/rogue-hidden.cjs','test/rogue-exploration-browser.cjs'],modules:[
    'server/rogue/commerce.cjs','server/rogue/index.cjs','server/rogue/store.cjs','server/rogue/eligibility.cjs',
    'server/consumable-quantity.cjs','client/app/features/role.js','client/app/features/rogue-orders.js','client/app/features/rogue-training.js','client/app/systems.js','server/rogue/hidden.cjs','server/rogue/state.cjs'],tables:[
    raw('rogue_level','id prepare floor'),raw('Rogue_trunk','id type maps levelunlock'),raw('map','ID Name'),
    raw('rogue_hidden','hidden text',[1]),raw('rogue_point','group trunk floor'),
    raw('rogue_item','id suit invisible value'),raw('rogue_store','id type item stage price num lvunlock rate'),raw('item','ID Type EquipType WeaponType equiplevel Price'),
    view('systems.json','equip_up','id item material1 num1 type'),view('skills-extra.json','text','',[6003431,6003432,6003435,6003444]),
    view('skills-extra.json','text','',[332,682,6004386]),
    raw('npc','NpcID NpcName Type',[16073,16155,16316]),view('skills-extra.json','text','',[1206073,1206316,4675,6003683,6003684,6003685]),
  ],methods:[],validate(configs){
    const {npc,rogue_store,rogue_item,item}=configs['battle-config.json'].tables;
    const targets={172:9576,173:9577,174:9578,175:9579,176:9580,177:9581,
      178:26,179:21,180:20,181:10,182:11,217:256,218:260,219:274,220:277,221:280};
    const rows=Object.values(rogue_store).filter(r=>r.type===3);
    if(npc[16073]?.Type!==116 || npc[16316]?.Type!==123 || rows.length!==Object.keys(targets).length ||
       Object.keys(targets).some(id=>rogue_store[id]?.id!==Number(id)||rogue_store[id]?.type!==3) ||
        rows.some(r=>r.num!==1 || r.rate!==0 || r.stage.length || r.lvunlock!==0 ||
          r.item.length!==2 || r.item[1]!==targets[r.id] ||
          (r.id<=177 ? r.item[0]!==1 || !(item[r.item[1]]?.EquipType>0) :
            r.item[0]!==2 || !rogue_item[r.item[1]]?.suit || rogue_item[r.item[1]].invisible!==0 || !(rogue_item[r.item[1]].value>0)) ||
          JSON.stringify(r.price)!=='[17905,17935,17980,18000,18021,18050,18099]'))
      throw Error('龙晶石、天机石或原表第 3 类炼制条目已变化，请复核目标和精炼值');
    if(npc[16155]?.Type!==122 || Object.entries(npc).some(([id,row])=>row.Type===122 && id!=='16155'))
      throw Error('无量奇货商入口变化，需复核地图对象和对话');
  }},
  rogueStartingBooks:{tests:['test/rogue-talent-books.cjs','test/rogue-exploration-browser.cjs','test/content-pairing.cjs','test/release-201-services.cjs','test/rogue-loot.cjs','test/rogue-careers.cjs','test/rogue-starting-inner.cjs'],modules:['server/rogue/index.cjs','server/rogue/starting-books.cjs','client/rules/compatibility.js','server/rogue/state.cjs','server/rogue/progression.cjs','server/exploration/config.cjs','server/exploration/role-template.cjs','server/rogue/skills.cjs',
      'server/rogue/records.cjs','server/main.cjs','server/gameplay-inventory.cjs','server/fixed-gift-transaction.cjs',
      'server/consumable-quantity.cjs','client/app/features/rogue-orders.js','client/app/core/battle-envelopes.js'],tables:[
    raw('item','ID Name Description Type Effect',[9630]),values('constants.json',[540]),
    view('skills-extra.json','text','',[2104853,2304853,6003560,6003644,6003663]),
    raw('rogue_talent','id talent price maxlv unlock'),
    raw('rogue_career','id name season ability item skin buff unlock'),raw('rogue_level','season level_buff'),raw('rogue_talent','unlock talent'),
    raw('rogue_book','id type skill rare weight begin'),raw('skill','ID Coefficient uniqueskill Type Type1'),
    view('skills-extra.json','ill','skillid rare Sect'),raw('rogue_talent','talent buff description',[5,11,23]),
    raw('rogue_book','id name begin type skill',[105]),raw('skill','ID Type',[1112]),
    view('skills-extra.json','text','',[6002263,6003134,6003135,6003664]),raw('item','ID Type EquipType WeaponType'),
  ],methods:['startRogueExplore','lastTimeRogueExplore','rogueInitDataOption','rogueStartTurnRefresh','rgGetTalentData','rgTalentUpLv','rgTalentResetting','rgGetHonorRed'],validate(configs){
    const {tables,properties}=configs['battle-config.json'];
    const {rogue_talent:talents,rogue_book,skill}=tables;
    if (tables.item[9630].Type!==22 || tables.item[9630].Effect!==0 ||
        configs['skills-extra.json'].text[tables.item[9630].Name]!=='无量天赋书' || configs['constants.json'][540]!==100)
      throw Error('无量天赋书或重置金条价格需要重新核实');
    const seen=new Set();
    for (const row of Object.values(talents)) row.talent.forEach((id,index)=>{
      const n=properties.rogueTalentMap2[id];
      if (!n || seen.has(id) || n.id!==id || n.floor!==row.id || n.maxlv!==row.maxlv[index] ||
          n.price!==row.price[index] || n.unlock!==(row.unlock?.[index]||0) || row.unlock.length>1 ||
          ![n.price,n.maxlv].every(v=>Number.isSafeInteger(v) && v>0))
        throw Error('无量天赋树消耗或层级不一致 '+id);
      seen.add(id);
    });
    if (seen.size!==Object.keys(properties.rogueTalentMap2).length) throw Error('无量天赋节点与原表不符');
    for(const row of Object.values(tables.rogue_career)){
      const gate=row.unlock;
      if(!Array.isArray(gate) || (gate.length && (gate.length!==2 || gate[0]!==2 || !properties.rogueTalentMap2[gate[1]])))
        throw Error('无量身份天赋条件需要重新核实: '+row.id);
    }
    const openingInner=rogue_book[105];
    if (openingInner.type!==3 || openingInner.begin!==1 || openingInner.skill.length!==1 ||
        openingInner.skill[0]!==1112 || skill[1112].Type!==3 || configs['skills-extra.json'].text[openingInner.name]!=='【秘籍】吐纳法')
      throw Error('无量开局吐纳法的秘籍与内功映射需要重新核实');
    for(const [id,talent] of [[5,5001],[11,11001],[23,23001]])
      if(JSON.stringify(talents[id].talent)!==JSON.stringify([talent])||talents[id].buff!=='10')
        throw Error('通读道藏天赋与第四门武学映射需要重新核实: '+id);
  }},
  inventoryBoxes:{tests:['test/storage.cjs','test/box-inventory.cjs','test/ice-bed-browser.cjs','test/role-config.cjs','test/verified-gifts.cjs'],
    modules:['server/inventory-sort.cjs','server/gameplay.cjs','client/app/features/inventory.js',
      'client/app/features/workshop.js','client/rules/compatibility.js',
      'server/gems.cjs','server/role-gems.cjs','server/consumable-quantity.cjs','server/consumables.cjs','server/fixed-gift-transaction.cjs','server/game.cjs','client/app/features/role.js',
      'server/crystal-boxes.cjs','server/main.cjs','server/gameplay-inventory.cjs','client/app/core/battle-envelopes.js'],
    tables:[view('tables.json','item','ID Type Effect Data1 quality'),
      raw('item','ID Name Type Effect Data1 Description',[10410,10411,crystals.random,crystals.select,...crystals.gifts,...crystals.rare,...Object.keys(crystalDrops).map(Number)]),
      view('skills-extra.json','text','',[2105633,2105634,2105635,2105733,2105734,2105735,2105736,2105737,2105738,2105739,
        2305733,2305734,2305735,2305736,2305737,2305738,2305739,2305769,2305770,2305771,2305845,2305846]),
      raw('item','ID Type Effect Description Data1 EquipType',[10937,10938,10939,10940,10941,10942,10943,10944,10945,10946,10947,10983,1,4584,6658,4003]),
      view('skills-extra.json','text','',[2306160,2306161,2306162,2306163,2306164,2306165,2306206]),
      view('skills-extra.json','text','',Object.keys(crystals.descriptions)),values('constants.json',[604]),
      raw('gemrefine','attribute cost gold_price',[1,2,3]),raw('gemrefineattribute','classification attribute levelup'),
      raw('gemsprice','quality price power refine'),raw('gemcombine','totalpower drop'),
      raw('gemgenerate','attribute1 attribute2 attribute3 attribute4'),raw('gemattribute','attribute value value2'),raw('npc','Type Dialog',[2022,2023]),
      view('tables.json','drop','Item1 probability1 Item2 probability2 Item3 probability3',[3060,3061,3062]),raw('drop','ID Item1 probability1',[3060,3061,3062])],
    methods:['setPlayerSkillSort','setPlayerItemSort','gemLock','gemRefine','gemRefineReplace','gemcombine','getUsedItemAward','chooseUsedItemAward','gemChooseUsedItemAward','useItem'],
    validate(configs) {
      for (const items of [configs['tables.json'].item,configs['battle-config.json'].tables.item]) {
        for(const id of [10937,10941,10942,10983]){
          const r=items[id];
          if(r?.Type!==2||r.Effect!==(id===10942?18:13)||r.Data1!==id||r.Description!==id+2295223)
            throw Error('糖葫芦或摇铃礼盒的入口、文案需要复核 '+id);
        }
        if (items[crystals.random]?.Effect !== 77 || items[crystals.select]?.Effect !== 18 ||
            ![crystals.random,crystals.select].every(id => Object.hasOwn(crystals.descriptions,items[id].Description)))
          throw Error('魂晶箱入口或文案需要复核');
        const text=configs['skills-extra.json'].text, name=id=>text[items[id].Name];
        const choices=crystals.gifts.map(name);
        if (items[crystals.select].Data1!==crystals.select || choices.length!==7 ||
            text[items[crystals.select].Description]!=='可从“'+choices.join(',')+'”中选择获得其一.')
          throw Error('魂晶自选箱与原文七种礼盒不符');
        for (const id of [10410,10411,10412,...crystals.gifts,...Object.keys(crystalDrops).map(Number)]) {
          const item=items[id];
          if (item?.Type!==2 || item.Effect!==77 || item.Data1!==id || item.EquipType)
            throw Error('魂晶礼盒入口变化 '+id);
        }
        for (const [id,rows] of Object.entries(crystalDrops)) {
          const desc=rows.map(([weight,item,n])=>weight+'%概率开出'+n+'个'+name(item)).join('，');
          if (rows.reduce((n,row)=>n+row[0],0)!==100 ||
              text[items[id].Description].replace('，有','，')!=='宝箱有'+desc)
            throw Error('魂晶宝箱原文与概率或数量不符 '+id);
        }
        crystals.rare.forEach((id,index) => {
          const row = items[id];
          if (row?.Type !== 25 || row.quality !== 3 || row.Data1 !== index+1)
            throw Error('魂晶品级或种类发生变化 '+id);
        });
      }
    }},

  iceBed:{tests:['test/ice-bed.cjs','test/ice-bed-browser.cjs','test/onhook.cjs','test/training-consumables.cjs','test/scene-catalog.cjs'],
    modules:['server/home.cjs','server/gameplay.cjs','server/store.cjs','server/storage.cjs','server/systems.cjs','server/training-rules.cjs','client/app/features/online.js'],
    tables:[raw('bedlevel','level capacity conditions price name description'),raw('house','mapid mapid_real')],
    methods:['upgradeBed','BeginTraining','BeginMeditation','EndTraining','EndMeditation']},
  shengyuanHell:{
    tests:['test/shengyuan-hell.cjs','test/shengyuan-hell-browser.cjs','test/shengyuan-hell-balance.cjs','test/team-through.cjs',
      'test/shengyuan-guards.cjs','test/shengyuan-encounters.cjs','test/shengyuan-hell-series.cjs',
      'test/shengyuan-hell-report.cjs','test/group-dragon-browser.cjs',
      'test/group-protection.cjs','test/group-cast-animation.cjs',
      'test/realms-dungeon.cjs','test/realm-dungeon-http.cjs','test/content-network.cjs','test/content-pairing.cjs',
      'test/ordinary-tasks.cjs','test/task-routes.cjs','test/scene-interactions.cjs','test/dungeon-through.cjs'],
    modules:['client/rules/shengyuan-hell.js','client/rules/cycle-data.js','client/app/entry.js','client/app/systems.js',
      'client/app/core/network.js','client/app/features/shengyuan-hell.js','client/app/features/scenes.js',
      'client/app/features/group-battle.js',
      'client/app/features/team.js','client/systems/content-contract.js','server/shengyuan-hell.cjs',
      'server/martial-evaluation.cjs','server/websocket.cjs','server/teams.cjs','server/online-chat.cjs',
      'server/tianji-locks.cjs','server/five-elements.cjs','server/battle/group-protocol.cjs',
      'server/battle/group-engine.cjs','server/battle/group-phases.cjs','server/battle/group-victory.cjs',
      'server/battle/group-ai.cjs','server/battle/shengyuan-guards.cjs','server/battle/shengyuan-encounters.cjs',
      'server/battle/group-summons.cjs','server/battle/group-round.cjs','server/battle/group-actions.cjs',
      'server/battle/group-positions.cjs','server/battle/group-queue.cjs','server/battle/group-status.cjs',
      'server/battle/group-protection.cjs','server/battle/group-cast.cjs','server/battle/group-records.cjs',
      'server/grasp-policy.cjs','server/effective-config.cjs',...optional('client/rules/rule-composition.js'),
      'server/battle-runtime.cjs','server/npc-skills.cjs','server/game.cjs','server/instances.cjs'],
    tables:[raw('copyconstant','id type entrance item level',[40037]),view('systems.json','copyconstant','id type entrance item level',[40037]),
      raw('level','Level SkillEvaluate HP MP exp Attack Hit Miss Defense BreakDef InterDamRes',[350,400,450,599,600]),
      view('skills-extra.json','text','',[4397,60061,6002315,722354,722355]),raw('item','ID Name',[7871]),
      raw('tasknew','TaskID Pre-Require Require Reward',[722210,722220,722230,722290,722300,722350,722360,722380,722560]),
      // Reference party for the five consecutive fights, not entry costs.
      raw('degree','id addition competition',[4]),values('constants.json',[33,35,55]),
      raw('acupoint','id effect maxlevel cost mutex isorigin preposition',[
        1001,1002,1003,1005,1008,1011,2001,2002,2003,2006,2007,2010,
        3001,3002,3003,3004,3005,3007,4001,4002,4003,4004,4005,4006]),
      raw('item','ID EquipType WeaponType Effect',[1142,1542,2042,2142,2242,2342,2442,2542,
        8200,8163,8164,8165,8166,8167,8168,8204,8193,8194,8195,8196,8197,8198]),
      raw('suit','id num type attribute3 attribute5 attribute6 attribute7',[16,21]),
      raw('item','ID Data1',[10317,10319,10320,10323]),
      raw('skill','ID Type BigSkill',[1,1087,1110,1117,1124,1402,2083]),
      raw('skill','ID Cost CD',[1130,1337,1887,1931,1992,1993,1994,2084,2085,2124,2744,2746]),
      raw('skill_Trick','ID Trick_quality Trick_use_skill',[12335,12340,12345]),
      raw('skill','ID Type Type1 BigSkill',[1239,1091,1412,1800,2559,1105,1618,1489,1270,1097,1402,1269,1267,1457]),
      raw('skill','ID Type Type1 BigSkill',[1017,1034,1085,1086,1087,1092,1099,1100,1104,1236,1265,1268,1322,1423,1492,1983,2083,1662,1640]),
      raw('skill','ID summon Summoned',[1676,1718,1782,1720]),raw('item','ID WeaponType',[6582,6583,6584,6585,6586]),
      raw('fightarray','id ItemNum array_a',[1104]),raw('item','ID Data1 fightlimit',[8067]),
      view('tables.json','item','ID Data1 fightlimit',[8067]),
      raw('feat','ID Target MTargetType NoHurt Buff1ID',[171501,208401,212101]),
      raw('buff','BuffID Effect DataN DataM',[2705,2853,2854]),
      raw('illustartion','id skillid rare getskill bigskill',[121]),
      raw('skill_condition','ID Condition1 usecondition getultimate',[1931,1130]),view('skills-extra.json','text','',[6001315]),
      raw('skill_condition','ID Condition1 Condition2 usecondition',[1068,1801,1802,2560,2561,2562,2563]),
      raw('skill_quality','maxVal',[1017,1239,1091,1412,1105,1618,1489,1270,1097,1402,1269,1267,1322,1104,1236,1492,1423,1100,1265,1268,1085]),
      raw('skill_Trick','ID Trick_quality Trick_use_skill Trick_use_quality Trick_des_group type skill parameterN parameterM',[
        10203,10208,10213,10278,10283,10288,10294,10299,10304,10334,10339,10344,10394,10399,10414,10495,10500,10510,10878,10888,10898,
        10659,10664,10669,11150,11155,11165,11265,11275,11280,11513,11523,11528,11792,11802,11807,11837,11847,11888,11898,11903,
        11968,11973,11978,11983,11988,12075,12080,12085,12137,12142,12147,12237,12242,12247,12325,12340,12345]),
      raw('ai','ID off condition condition2 condition3 event interval data2',[
        103,177,219,276,291,301,304,305,310,330,334,337,342,343,344,348,352,353,369,384,385,386,387,388,404,414,416,420,
        491,493,499,503,510,515,533,682,691]),
      raw('skill','ID Cost CD SpecialCast',[1134,1143,1144,1154,1256,1271,1272,1275,1276,1277,1279,1303,1357,
        1128,1129,1130,1131,1135,1136,1147,1149,1153,1253,1266,1273,1274,1324,1399,1413,1414,1415,1416,1426,1464,1466,1480,1491,1493,1619,
        1676,1688,1689,1693,1694,1695,1696,1697,1698,1699,1715,1745,1748,1760,1761,1784,1795,1798,
        1068,1886,1931,1984,1985,2039,2081,2084,2085,2124,
        1801,1802,2554,2560,2561,2562,2563,2579,2740,2744,2746]),
      raw('feat','ID MTargetType Special',[115401,123901,123902,123903,123904,123905,125601,255401]),
      raw('buff','BuffID Effect DataN round',[1326,1348,1355,1358,1510,1511,1512,1513,1514,1519,1563,1564,2162,2660,4202,4217,4564]),
      raw('npc','NpcID jineng_trick',[13017,13018,13020,13021,13022,13023,13024,13025,13026,13032,13033,13050,13064,13065,13066]),
      raw('skill','ID Type Replace'),view('tables.json','skill','ID Type1'),raw('action','task npc atcion modle',[722380]),
      raw('dynamicmap','id fuben checkpoint'),raw('map','ID type1'),raw('checkpoint','ID num npc',[40041,40042,40043,40044,40049]),
      raw('gear','id type map parameter',[13060,13061,13062,13063,13073,13074,13075,13076,13077,13833,13834,13835,13836,13837]),
      raw('Tianjilock','id gearID Keyhole times'),raw('Tianjilockevent','ID Count type eventopen eventfinish'),
      raw('element_way','id way event1 event2 event3'),raw('element_map','id coordinates'),
      raw('elite_npc','id map fuben copyconstantID alone appearstype gear_id NavalBattle'),raw('fightarray','array_a array_b'),
      raw('npc','NpcID fightarray Type HP MP exp Attack Defense Hit Miss BreakDef InterDamRes bili gengu shenfa wuxing jineng qinggong neigong excess HardModel AI Drop'),
      view('tables.json','npc'),raw('fubennpcdrop'),raw('drop'),raw('protoidmap')],
    methods:['getCopyData'],localMethods:['localGroupBegin','localGroupReady','localGroupAction','localGroupAdvance','localGroupReward'],
    validate(configs) {
      const rule=require('../client/rules/shengyuan-hell.js');
      const B=configs['battle-config.json'].tables, text=configs['skills-extra.json'].text;
      const {penetration,defense,degree}=rule.recommended;
      if(!B.degree[degree] || B.acupoint[2007].effect[0]!==13 || B.acupoint[3002].effect[0]!==12 ||
          B.acupoint[2007].maxlevel<penetration || B.acupoint[3002].maxlevel<defense)
        throw Error('圣渊地狱推荐配置的脑户、商曲或内力境界需要复核');
      if(B.level[rule.level].SkillEvaluate!==rule.evaluation || B.level[rule.level-1].SkillEvaluate===rule.evaluation ||
          text[rule.evaluation]!=='神乎其技1重' || text[4397]!=='地狱')throw Error('圣渊地狱的综合等级档位需要复核');
      for(const copy of [B.copyconstant[rule.lobby],configs['systems.json'].copyconstant[rule.lobby]])
        if(copy.type!==rule.copyType || copy.level!==400 || copy.entrance!==40038 || copy.item.join(',')!=='7871,1')
          throw Error('圣渊地图或门票需要复核');
      const action=B.action[722380];
      if(B.npc[rule.entranceNpc]?.Task[0]!==2 || [13017,13821,13822].some((id,i)=>{
        const index=action.npc.indexOf(13980+i);
        return action.atcion[index]!==2 || action.modle[index]!==id;
      }) || B.gear[13835].parameter.join(',')!=='13020,13064' ||
          B.Tianjilockevent[4].Count!==13020 || B.Tianjilockevent[5].Count!==13064)
        throw Error('圣渊入口、剧情替换或天机锁需要复核');
      if(B.tasknew[722350]['Pre-Require']!=='1,722210,0|0' || B.tasknew[722350].Reward!==0 ||
          B.tasknew[722350].Require!=='0' || B.tasknew[722360]['Pre-Require']!=='1,722350,0|0' ||
          B.dynamicmap[rule.island.map]?.fuben!==rule.copyType ||
          [13011,13814,13815].some(id=>B.elite_npc[id]?.map!==rule.sea || B.elite_npc[id]?.NavalBattle!==1))
        throw Error('圣渊精英海岸或天胡岛剧情需要复核');
      if(rule.landing.map!==40039 || B.dynamicmap[rule.landing.map]?.fuben!==rule.copyType ||
          rule.encounters.length!==5 || rule.encounters[0][0]!==rule.landing.map)
        throw Error('圣渊地狱陆战入口需要复核');
      for(const [gate,key] of [[40049,13833],[40041,13834],[40042,13835],[40043,13836],[40044,13837]])
        if(B.dynamicmap[gate]?.fuben!==rule.copyType || B.checkpoint[gate].num!==1 || B.checkpoint[gate].npc[0]!==key)
          throw Error('圣渊关卡条件需要复核 '+gate);
      for(const level of [...rule.baseLevels,rule.level]){
        const row=B.level[level];
        if(row.Level!==level || ['exp','HP','MP','Attack','Hit','Miss','Defense','BreakDef','InterDamRes']
          .some(key=>!Number.isFinite(row[key]) || row[key]<=0))throw Error('圣渊等级基准需要复核 '+level);
      }
      const ids=new Set(rule.helpers);
      if (rule.maxPenetration!==140 || B.skill_condition[1068].Condition2.join(',')!=='4,1034,50' ||
          rule.npcData(B.npc[13050],B.level).shengyuanGuard.studied.join(',')!=='1034')
        throw Error('圣渊地狱破防或头陀的武学前置需要复核');
      const views = [B];
      if (patch) views.push(patch.createOverlay(B,text).tables);
      const plan = B.illustartion[121];
      if (plan.skillid!==1087 || plan.rare!==5 || plan.getskill!==6001315 ||
          !text[plan.getskill]?.includes('圣龙岛地狱') || plan.bigskill.join(',')!=='1931,1130' ||
          plan.bigskill.some(k=>B.skill_condition[k].getultimate!==plan.getskill))
        throw Error('圣渊地狱原版绝学来源需要复核');
      const formations=B.npc[13022].fightarray;
      if (new Set(formations).size!==10 || formations.some(key=>{
        const rows=B.fightarray[key].array_a.filter(Boolean);
        return rows.length!==4 || new Set(rows).size!==4 ||
          rows.filter(id=>rule.flags.includes(id)).length!==1 ||
          rows.filter(id=>id>=13022&&id<=13026).length!==3;
      }) || rule.flags.some((id,i)=>B.ai[B.npc[id].AI[0]]?.data2!==1695+i))
        throw Error('圣渊地狱五行阵和阵旗需要复核');
      if(B.Tianjilockevent[2].Count!==13066 || B.skill[1676].Summoned!=='2,1|1,13019|1,13018|1,13019')
        throw Error('圣渊地狱机关人或海岸换形需要复核');
      if(B.fightarray[1104].array_a.filter(Boolean).join(',')!=='13032,13033,13034' ||
          B.item[8067].Data1!==1782 || B.feat[171501].Buff1ID[0]!==1519 || B.feat[171501].MTargetType!==4 ||
          [13035,13036,13037].some(id=>ids.has(id)||rule.bossIDs.includes(id)))
        throw Error('圣渊地狱大殿阵容或荼毒需要复核');
      for (const id of rule.bossIDs) {
        ids.add(id);
        const row = B.npc[id];
        const kit = rule.npcData(row, B.level), art = kit.jineng[0];
        const {arts,reduction}=kit.shengyuanGuard;
        if (B.skill[art].Type!==B.skill[row.jineng[0]].Type || !arts.length ||
            reduction!==10 || kit.HP!==Math.floor(B.level[rule.level].HP*120/100) ||
            ([13018,13033].includes(id) && kit.qinggong[0]!==1110) ||
            (id===13033 && kit.AI.some(k=>[1717,1718].includes(B.ai[k]?.data2))) ||
            (id===13066 && (art!==2083 || arts.map(a=>a.school).join(',')!=='1489,1267')) ||
            (id===13032 && !arts.some(a=>a.school===plan.skillid && a.moves.join(',')===plan.bigskill.join(','))) ||
            kit.AI.some(k=>B.ai[k]?.event!==1 || !B.skill[B.ai[k].data2] || [1498,1511,1538,1710].includes(B.ai[k].data2)))
          throw Error('圣渊地狱守关外功或出招条件需要复核 '+id);
        const schools=new Set(arts.map(a=>a.school));
        if (schools.size!==arts.length || schools.has(art) ||
            kit.excess_trick.some(k=>!schools.has(B.skill_Trick[k]?.Trick_use_skill[0])))
          throw Error('圣渊地狱备用外功需要复核 '+id);
        for (const view of views) {
          for (const {school,moves=[],weapon} of [{school:art},...arts]) {
            const keys=school===art?kit.jineng_trick:kit.excess_trick.filter(k=>B.skill_Trick[k].Trick_use_skill.includes(school));
            const slots=keys.map(k=>B.skill_Trick[k]);
            // 如来神掌 and 天龙八音指法 have no unchanged groups. Only two 霸刀 groups
            // survive the optional overlay byte for byte.
            const expected=[1085,1268].includes(school)?0:school===1267?2:(B.skill_quality[school]?.maxVal||0);
            const type=weapon ? {1:7,2:5,4:8,5:9}[B.item[weapon]?.WeaponType] :
              id===13050 && [1085,1423].includes(school) ? 4 : B.skill[art].Type;
            if (B.skill[school].Type!==type || slots.length!==expected || new Set(slots.map(t=>t?.Trick_des_group)).size!==expected ||
                slots.some(t=>t?.Trick_quality!==5 || t.Trick_use_quality>expected ||
                  t.Trick_use_skill.join(',')!==String(school) ||
                  JSON.stringify(t)!==JSON.stringify(view.skill_Trick[t.ID])) ||
                moves.some(k=>!B.skill[k] || !(B.skill[school].BigSkill.includes(k) ||
                  slots.some(t=>t.type===9 && t.parameterM.includes(k)))))
              throw Error('圣渊地狱原版领悟或绝招归属需要复核 '+id+'/'+school);
          }
        }
      }
      if(!B.skill[1239].BigSkill.includes(1256) || !B.skill_Trick[11978].parameterN.includes(4217) ||
          !B.skill_Trick[11988].parameterM.includes(2554) || B.feat[115401].MTargetType!==2)
        throw Error('圣渊地狱游龙鞭法领悟与回马枪范围需要复核');
      if(B.skill[2559].BigSkill.join(',')!=='2560,2561' || B.skill[1800].BigSkill.join(',')!=='1801,1802' ||
          B.ai[499].data2!==1801 || B.ai[503].data2!==1802)
        throw Error('圣渊地狱战神戟法与如意棍法绝招需要复核');
      if(B.ai[219].data2!==1466 || B.ai[219].interval!==15 || B.ai[103].data2!==1303 ||
          B.ai[103].condition2!=='8:3:0' || B.ai[691].data2!==1619 || B.ai[177].condition2!=='1:1:50')
        throw Error('圣渊地狱单挑、穿心指、笔走游龙或狂暴时机需要复核');
      for(const [map,...bosses] of rule.encounters)for(const id of bosses){
        const elite=B.elite_npc[id];
        // The angry walkers use copyconstantID instead of fuben.
        if((elite.fuben || B.copyconstant[elite.copyconstantID]?.type)!==rule.copyType ||
            elite.map!==map || !B.npc[id].fightarray.length)
          throw Error('圣渊首领配置需要复核 '+id);
      }
      for(const e of Object.values(B.elite_npc))if(rule.encounters.some(([map])=>map===e.map))
        for(const f of B.npc[e.id].fightarray)for(const id of B.fightarray[f].array_a)if(id)ids.add(id);
      for(const id of ids){
        const row=B.npc[id], view=configs['tables.json'].npc[id], projected=rule.npcData(row,B.level);
        if(projected.shengyuanGuard && projected.BreakDef>140)
          throw Error('圣渊地狱破防上限需要复核 '+id);
        if(!['Hit','Defense','BreakDef','bili','shenfa','gengu','wuxing'].every(
          key=>Number.isSafeInteger(projected[key])&&projected[key]>0))
          throw Error('圣渊地狱四维、命中、防御或破防需要复核 '+id);
        if(row.HardModel.length!==2 || row.HardModel.some(value=>!Number.isFinite(value)) ||
            projected.HardModel?.some(value=>!Number.isFinite(value)||value<=-100))
          throw Error('圣渊难度加成需要复核 '+id);
        for(const key of new Set([...Object.keys(projected),'HardModel','AI','fightarray','Drop']))
          if(JSON.stringify(row[key])!==JSON.stringify(view[key]))throw Error('圣渊原表与战斗模板不一致 '+id+'.'+key);
      }
    },
  },
  dungeonPlay:{tests:['test/world-trades.cjs','test/dungeon-through.cjs','test/team-through.cjs','test/scene-interactions.cjs','test/scene-catalog.cjs','test/realm-dungeon-http.cjs','test/group-result-browser.cjs'],
    modules:['server/dungeon-exchange.cjs','server/consumable-quantity.cjs','server/battle-runtime.cjs','server/websocket.cjs',
      'server/instances.cjs','server/teams.cjs','server/solo-battle.cjs','server/battle/group-engine.cjs',
      'server/battle/group-phases.cjs','server/battle/group-victory.cjs','server/shadow-valley.cjs','server/pillar-gears.cjs',
      'server/tianji-locks.cjs','server/five-elements.cjs','server/bagua.cjs'],
    tables:[...stoneSkills,view('tables.json','protoidmap'),raw('fuben','ID ChallengeTimes Spawn Unlock exp'),raw('fubennpc','fubenID Level total'),raw('fubennpcdrop'),
      raw('copyconstant','id type item entrance'),raw('checkpoint','ID npc num'),raw('gear','id type map parameter replace'),
      raw('elite_npc','id fuben npc gear_id appearcondition map'),raw('fightarray','array_a array_b'),raw('npc','NpcID fightarray'),
      raw('statuegear','id npcid random_group'),raw('insbox','locate map reset num drop'),raw('Tianjilock','id gearID Keyhole times'),
      raw('Tianjilockevent'),raw('element_way'),raw('element_map'),raw('eightdiagrams'),raw('copycollection')],
    methods:['getCopyData','EneterCopy','LeaveCopy','sweepCopy','enterMulitiNpcBattle','mulitiNpcBattleResult',
      'BuyChallengeCount'],
    localMethods:['localGroupBegin','localGroupAction','localGroupAdvance','localGroupReward'],
    validate(configs){
      const b=configs['battle-config.json'].tables,rows=Object.values(b.exchange).filter(row=>row.type===13);
      const boss=b.elite_npc[16782];
      if(boss?.map!==40079 || boss.fuben!==5 || rows.length!==6 || rows.some((row,i)=>
        row.id!==2101+i || row.npc!==17028+i || row.item!==10352+i || row.limit!==1 ||
        row.num!==1 || row.cost!=='0' || b.item[row.item].Effect!==75 || b.item[row.item].Data1!==2396+i))
        throw Error('魔天宫临时秘籍、兑换条件或首领房间变化，请核对队伍和战斗归属');
    }},
  onhook:{tests:['test/onhook.cjs','test/snapshot-policy.cjs','test/training-vip.cjs','test/wood-session.cjs'],
    modules:['server/training.cjs','server/systems.cjs','server/game.cjs',
      'server/onhook.cjs','server/training-wood-rules.cjs','server/training-vip.cjs','client/app/features/wood-training.js','client/rules/compatibility.js'],tables:[
    raw('wood','Hp exp Potential',[1,2]),raw('level','Potential'),view('tables.json','skill'),
    raw('skill','Coefficient'),raw('skill_quality'),raw('skill_level','1062'),
    raw('buff','DataN SkillLevel',[1043,1062]),raw('acupoint','effect',[4005]),raw('bedlevel','capacity'),
    values('constants.json',[12,13,16,200]),
  ],methods:['getVigor','useVigorMeditation','useVigorUpGradeSkill','CheckOnHook','BeginTraining','EndTraining','BeginMeditation','EndMeditation','BeginPlayWooks','EndPlayWooks','changePlayWooksState'],localMethods:hookAliases},
  trainingConsumables:{
    modules:['server/training-consumables.cjs'],
    tests:['test/training-consumables.cjs','test/onhook.cjs'],tables:[
    raw('item','ID Type Effect Data1'),view('tables.json','item','ID Type Effect Data1 EquipType'),
    raw('skill','Coefficient'),raw('skill_quality'),raw('skill_level','1062'),
    raw('buff','DataN SkillLevel',[1043,1062]),raw('acupoint','effect',[4005]),raw('bedlevel','capacity'),
    view('tables.json','level','SkillPotential'),view('tables.json','skill','Type Type1'),
    values('constants.json',[12,13,16,31,33,200]),
  ],methods:['useItem','BeginTraining','EndTraining','BeginMeditation','EndMeditation']},
  battleAnimation:{tests:['test/serious-animation.cjs','test/group-defense.cjs','test/group-animation-browser.cjs','test/group-revisions-client.cjs',
      'test/group-dialogue.cjs','test/group-preparation-browser.cjs','test/group-dragon-browser.cjs'],
    modules:['server/battle/group-cast.cjs','server/battle/group-records.cjs','server/battle/group-engine.cjs',
      'client/app/features/animation.js','client/app/features/serious-animation.js','client/app/features/actors.js','client/app/features/group-battle.js',
      'client/app/features/group-dialogue.js','client/systems/content-contract.js'],tables:[
    raw('feat','ID Move ActId AtkAct MoveEffect AtkEffect NoHurt MTargetType'),raw('buff','Effect DataN',[3840]),raw('npc','plotAI'),raw('showai','id type battletype dialogetype condition interval data multidata'),
    raw('npc','NpcID head',[17416]),
    raw('ActconfigNew','ID BaseID weaponFightType'),raw('actconfig','s h atk hit'),raw('skill','ID act Type Type1 steal'),raw('buff','withbuff'),raw('item','ID EquipType WeaponType weaponFightType weaponFightSkin'),raw('weaponskin','WeaponType weaponFightSkin'),
  ],methods:[]},
  battleRecovery:{tests:['test/training-consumables.cjs','test/ice-bed-browser.cjs','test/world-trades.cjs','test/content-pairing.cjs','test/group-vitals-browser.cjs','test/activity-board-browser.cjs','test/pvp-revisions.cjs','test/pvp-vitals-browser.cjs','test/consumables.cjs','test/solo-client.cjs','test/solo-battle.cjs','test/fixed-resource-gifts-client.cjs','test/tower-event-rewards.cjs','test/realm-dungeon-http.cjs'],modules:[...tradeBridge,
      'server/world-recovery.cjs','server/session.cjs','server/systems.cjs','server/battle-runtime.cjs','server/onhook.cjs',
      'server/training-rules.cjs','server/training-vip.cjs','client/app/features/training.js',
      'server/consumables.cjs','server/medicine.cjs','server/pvp.cjs','client/app/features/pvp.js','client/app/features/battle-vitals.js','client/app/features/item-use.js','client/app/features/solo-battle.js','client/app/features/group-battle.js','client/app/features/tower.js'],tables:[
    raw('skill','ID Type'),raw('buff','DataN SkillLevel',[1043,1062]),raw('bedlevel','capacity'),raw('acupoint','effect',[4005]),
    values('constants.json',[13,21,22,31,33,200]),
    raw('item','ID Type Effect Data1',[4745]),view('tables.json','item','ID Type Effect Data1',[4745])
  ],methods:['playerCure','BeginRecoverMP','EndRecoverMP','useItem','CheckBattleResult','TowerBattleResult']},
  soloBattle:{tests:['test/solo-state.cjs','test/solo-replay.cjs','test/solo-client.cjs','test/solo-battle.cjs','test/ordinary-tasks.cjs','test/battle-skill-actions.cjs'],modules:['server/solo-battle.cjs','server/solo-state.cjs','server/battle-runtime.cjs',
      'client/app/features/solo-battle.js',
      'server/solo-replay.cjs','server/battle/skill-actions.cjs','server/player-ai.cjs'],tables:[
    raw('npc'),raw('skill'),raw('skill_condition'),raw('item','ID Type Effect combat_type fightlimit fightcold'),
    raw('buff'),raw('Friend'),raw('drop'),raw('circle_story'),
    view('tables.json','npc'),view('tables.json','item'),view('tables.json','drop'),
  ],methods:['ReqSelfBattleInfo','CheckBattleResult','useItem']},
  towerGuards:{
    tests:['test/tower-guards.cjs','test/tower-through.cjs','test/tower-group-browser.cjs','test/battle-revisions.cjs','test/group-revisions-client.cjs','test/special-battles-client.cjs','test/tower-event-rewards.cjs','test/progression-rounds.cjs'],
    modules:['server/tower/sweep.cjs',
      'server/tower/state.cjs','server/tower/battle.cjs','server/tower/multiplayer.cjs','server/tower/stamina.cjs','server/tower/index.cjs',
      'server/battle-runtime.cjs','server/battle/group-engine.cjs','server/battle/group-rooms.cjs','server/battle/group-round.cjs','server/battle/group-summons.cjs',
      'server/normal-multiplayer.cjs','server/npc-data.cjs','server/progression.cjs','client/rules/cycle-data.js','client/app/features/tower.js',
      'client/app/features/special-battles.js','client/app/features/group-battle.js','client/systems/content-contract.js'],
    tables:[raw('lh_level','floor type bosslevel monster boss dust'),raw('level','Level HP MP exp SkillEvaluate'),raw('constant','Date',[88]),values('constants.json',[88]),
      raw('npc','NpcID Type bili shenfa gengu wuxing AttributeType jineng qinggong neigong HardModel fightarray meridians'),
      raw('npc_type','Type bili shenfa gengu wuxing Hp Mp Attack Hit Miss Defence Hold'),raw('Attribute_conversion','relation',['hp']),
      raw('fightarray','id type array_a array_b'),view('skills-extra.json','text')],
    methods:['chanllengeTower','enterPVEBattle','TowerBattleResult','reviveMulti','getTeamFighterInfo','getTeamSkill',
      'GetClimbingTowerData','GetNewSweepTowerData','closeNewSweepTowerByLv','leaveTower','newSweepTower',
      'revive','sweepTower','towerEquip'],
    localMethods:['enterTowerGroupBattle','localGroupAction','localGroupState','localTowerGroupResult'],
  },
  towerEventRewards:{
    modules:['server/tower/events.cjs','server/tower/event-policy.cjs','server/tower/rewards.cjs'],
    tests:['test/tower-event-rewards.cjs'],tables:[
    raw('lh_event','id type parameter reward'),raw('lh_panda','id event'),raw('lh_pavilion','id type reward'),raw('drop'),view('tables.json','drop'),
  ],methods:['getEventAward','choosePandaEvent','chooseSecretEvent','enterPVEBattle','beginPVEBattle','TowerBattleResult',
      'BuyTowerProp','GetTowerSpecialShop','activateTowerEvent','getPandaEvent','lookSecretEvent']},
  craftingEvidence:{
    modules:['server/crafting.cjs'],
    tests:['test/crafting-evidence.cjs'],tables:[
    raw('formula','id type item time price results material1 num1 material2 num2 material3 num3 material4 num4 material5 num5 material6 num6'),raw('drop'),view('tables.json','drop'),
  ],methods:['beginMake','beginMakeMedicine','endMake','endMakeMedicine']},
  activitySchedule:{tests:[...tradeTests,'test/activity-schedule.cjs','test/activities-client.cjs','test/skill-skins.cjs','test/inner-fusion-admin-browser.cjs','test/activity-calendar-browser.cjs','test/lunar-palace.cjs','test/snapshot-policy.cjs'],modules:[
    ...tradeBridge,'server/festival-exchange.cjs','server/mail.cjs','server/snapshot-policy.cjs','server/fixed-gift-transaction.cjs',
    'server/shop-catalog.cjs','server/shop-campaigns.cjs','server/activity-schedule.cjs','server/activities.cjs','server/sign-in.cjs','server/spring-activity.cjs','server/skill-skins.cjs',
    'server/exchanges.cjs','server/activity-exchange.cjs','server/torch-activity.cjs','server/bookmark-activity.cjs',
    'server/bookshop.cjs','admin/modules.js','admin/modules.html','client/app/features/activities.js',
    'client/app/features/activity-weather.js','client/app/systems.js','client/app/core/runtime.js'],tables:[
    raw('gametime','id begintime endtime weather1 weather2 weather3 weather4 weather5 weather6 weather7 weather8 weather9 weather10 festival1 festival2 festival3 festival4 festival5 festival6 festival7 festival8 festival9 festival10'),raw('weather','id time'),raw('map','ID area weather'),
    raw('active','id name begintime endtime activeendtime delItem'),raw('active','id name begintime endtime',[60,72,81,82]),
    raw('gift_permanent','id begintime endtime award'),view('skills-extra.json','text','',[6000491,6000517,6016169]),raw('active_order','id number active name'),
    raw('active','id delItem activeendtime mail mail_name mail_des',[97,98]),
    raw('jacklantern_active','id type weight '+Array.from({length:20},(_,i)=>'reward'+(i+1)).join(' ')),
    raw('jacklantern_active_cycle','id type complete reward name'),raw('jacklantern_active_task','id name condition reward'),
    raw('handbell_active','id name weight reward customize'),raw('handbell_active_task','id name condition reward'),
    raw('hlexchange','id npc item cost num limit limittype judgment begintime endtime'),
    values('constants.json',[607,608]),
    raw('active_signup','id reward1'),raw('constant','Date',[436,437]),raw('constant_reward','ID reward',[1,2]),
    raw('challenge_reward','id challenge reward'),raw('firework_exchange','id type limit item cost'),
    raw('torch_task','id type require reward'),raw('torch_altar','id cost type reward'),
    raw('bookmark_task','id condition reward'),raw('bookmark_reward','id type limit item cost'),raw('active','id endtime activeendtime',[82]),
    raw('exchange','id type type1 item num cost limittype limit begintime endtime npc order judgment'),view('tables.json','item'),
    raw('item'),view('skills-extra.json','text')
  ],methods:['getSpringSevenDayData','springSevenDaysAwards','receiveSpringAccReward','getSpringCelebrateData','putSpringSpark',
    'lightSpringSpark','getSpringChallengeData','receiveSpringChallenge','getSpringExchangeShop','exchangeSpringShop',
    'getTorchData','torchTaskComplete','torchAltar','getBookmarkData','getBookmarkTaskAwards','getBookmarkExchangeShop',
    'exchangeBookmarkShop','getChangeShop','getItemData','exchangeItem'],localMethods:['localFestivalAction'],
    validate(configs){
      const t=configs['battle-config.json'].tables,rows=Object.values(t.exchange);
      if(t.active[81].endtime[0]-t.active[81].activeendtime[0]!==2*86400000)
        throw Error('祭火任务与祭坛关闭时间变化，请对照原版倒计时');
      if(rows.filter(row=>row.num===0).map(row=>row.id).join(',')!=='1275,1276,1277,1278,1279' ||
          rows.some(r=>![0,1,2,3,4].includes(r.limittype) || !Number.isSafeInteger(r.num) || r.num<0 ||
            r.type!==13 && !/^[1-9]\d*,[1-9]\d*(\|[1-9]\d*,[1-9]\d*)*$/.test(r.cost)))
        throw Error('兑换限购、材料或零产出条目变化，请核对原表和兑换页面');
    }},
  lotteryRebate:{tests:['test/world-trades.cjs','test/lottery-rebate.cjs','test/activity-board-browser.cjs'],modules:['server/consumable-quantity.cjs','server/main.cjs','server/gameplay-inventory.cjs','server/lottery-rebate.cjs','server/bookshop.cjs','server/activities.cjs','client/app/features/activities.js','client/app/features/lottery-rebate.js','client/app/features/services.js'],
    tables:[raw('active','id begintime endtime',[65]),raw('lottery_active_reward','id times reward'),raw('item','ID',[9191,9903]),
      raw('skill_Trick_Lotterymachine','probability trick_probability Floor_time Floors_quality one_shot ten_shot free_day',[1]),
      raw('skill_Trick_Drop','groupID skillid drop_group drop_probability'),raw('skill_Trick','ID Trick_des_group Trick_quality item_quantity'),values('constants.json',[435])],
    methods:['getLotteryActiveRewardData','receiveLotteryActiveReward','getKnackLottery','knackLottery']},
  spreadFirePack:{tests:['test/spread-fire-pack.cjs'],modules:['server/spread-fire-pack.cjs','server/activities.cjs','server/store.cjs','client/app/features/activities.js'],
    tables:[raw('active','id begintime endtime',[80]),raw('active_order','id number active',[18]),
      raw('trans_gift','id page unlock cost item pic'),raw('item'),view('tables.json','item','EquipType')],
    methods:['getTransGift','buyTransGift']},
  springSword:{tests:['test/spring-sword.cjs'],modules:['server/spring-sword.cjs','server/mail.cjs','server/gameplay-inventory.cjs','server/accounts.cjs','server/bookshop.cjs','server/rogue/records.cjs','server/store.cjs','server/activities.cjs','client/app/features/spring-sword.js','client/app/systems.js'],
    tables:[raw('active','id begintime endtime activebegintime mail mail_name mail_des',[89]),
      raw('springsword_reward','id type reward cost limit'),raw('springsword_gift','id item cost time'),
      raw('springsword_task','id type condition reward time'),raw('item'),view('tables.json','item','EquipType'),
      view('skills-extra.json','text','',[6018550,6018551])],
    methods:['getSpringswordData','getSpringswordGiftData','getSpringswordTaskData','exchangeSpringswordReward','buySpringswordGift','springswordTaskAwards']},
  goldLottery:{tests:['test/gold-lottery.cjs'],modules:['server/gold-lottery.cjs','server/activities.cjs','client/app/features/gold-lottery.js','client/app/systems.js'],
    tables:[raw('active','id',[85]),raw('goldlottery','id cost reward probability time special'),view('skills-extra.json','text','',[6018297])],
    methods:['getGoldLotteryData','goldLotteryExtract']},
  koiActivity:{tests:['test/koi-activity.cjs'],modules:['server/koi-activity.cjs','server/accounts.cjs','server/activities.cjs',
    'server/snapshot-policy.cjs','client/app/features/koi-activity.js','client/app/systems.js'],
    tables:[raw('active','id delItem',[96]),raw('koicarp_active','id level type weight reward'),
      raw('koicarp_active_box','id reward limit condition'),raw('koicarp_active_task','id condition reward'),raw('item')],
    methods:['getKoicarpData','getKoicarpTaskData','getKoicarpUnlockBox','optionKoicarpAwards','lotteryKoicarp','koicarpTaskAwards']},
  lunarPalace:{tests:['test/lunar-palace.cjs'],modules:['server/lunar-palace.cjs','server/accounts.cjs','server/activities.cjs','server/snapshot-policy.cjs','server/festival-exchange.cjs','client/app/features/lunar-palace.js','client/app/systems.js'],
    tables:[raw('active','id begintime endtime activeendtime delItem',[95]),raw('moonstep_active','id type condition'),
      raw('moonstep_active_task','id condition reward'),raw('moonstep_active_cycle','id complete reward'),raw('hlexchange','id npc num item cost limittype limit judgment begintime endtime'),raw('item'),view('tables.json','item','EquipType')],
    methods:['getMoonstepData','getMoonstepTaskData','flingMoonstep','receiveMoonstepCycleAward','moonstepTaskAwards','getHlexchangeShop','getHlexchangeItemData','exchangeHlexchangeItem']},
  templeSigns:{tests:['test/activity-schedule.cjs','test/activity-calendar-browser.cjs'],modules:['server/temple-signs.cjs','server/activities.cjs',
    'server/management.cjs','server/gameplay-inventory.cjs','client/app/features/activities.js'],tables:[
    raw('active','id begintime endtime',[9,10]),raw('signvow','id award text pic'),raw('draw_result','id weight award pic1 pic2 text'),
    raw('item','ID Effect Data1 Name Description',[7492,6915,6916,6917,6918,6919,6920,6921,6922,6923]),
    view('skills-extra.json','text','',[4045,4061,4192,4193,6001882,2102715,2302715])],
    methods:['getOpenActive','getSignAward','getPraySignActive','getPraySignAward']},
  signIn:{
    modules:['server/sign-in.cjs','server/activities.cjs','client/app/features/activities.js'],
    tests:['test/sign-in.cjs','test/activities-client.cjs'],tables:[
    raw('active','type begintime endtime',[19]),raw('SignIn','id icon main vice'),raw('active_order','id number active'),raw('item'),
  ],methods:['GetSevenDaysData','SevenDaysAwards','getAllActivity','getActivityCounts'],
    validate:configs=>require('./sign-in.cjs').definition(configs['battle-config.json'].tables)},
}};
