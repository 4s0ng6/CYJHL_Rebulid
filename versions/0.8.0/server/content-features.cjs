// Version-owned consumer contracts. Keep these beside the implementation; the
// content tool checks them before producing a candidate, without loading stores.
const raw = (table, fields = '', rows) => ({file:'battle-config.json',table,fields:fields.split(' ').filter(Boolean),...(rows?{rows}:{})});
const view = (file, table, fields = '', rows) => ({file,table,fields:fields.split(' ').filter(Boolean),...(rows?{rows}:{})});
const values = (file, rows) => ({file,table:null,fields:[],rows,valueType:'number'});
module.exports = {schemaVersion:1, features:{
  resourceRepairs:{tests:['test/resource-repairs.cjs','test/chat-ui-browser.cjs','test/source-fixes-ui.cjs'],modules:['client/app/core/resource-repairs.js','client/app/core/rendering.js','client/app/assets/resource-repairs.js'],tables:[],methods:[]},
  clientIdentity:{tests:['test/offline.cjs','test/content-pairing.cjs','test/content-network.cjs'],modules:['server/client-identity.cjs','server/client-release.cjs','server/session.cjs','server/accounts.cjs','server/websocket.cjs','client/app/core/compatibility.js','client/app/core/network.js'],tables:[],methods:[]},
  finalGrasp:{tests:['test/grasp-update-230.cjs','test/final-grasp.cjs','test/final-grasp-compat.cjs','test/five-school-client.cjs','test/grasp-additions.cjs','test/grasp-entity-context.cjs','test/grasp-armor-immunity.cjs','test/native-schools.cjs','test/five-school-advanced.cjs','test/four-schools.cjs','test/seven-school-extra.cjs','test/release-210-ui.cjs','test/save-compatibility.cjs','test/solo-replay.cjs','test/cross-pvp-client.cjs','test/artifact-battle-replay.cjs','test/serious-animation.cjs'],
    modules:['client/rules/final-grasp-data.js','client/rules/final-grasp-combat.js','client/rules/final-grasp-poison.js','client/rules/rule-composition.js','client/rules/five-school-combat.js','client/rules/five-school-advanced.js','client/rules/native-school-combat.js','client/rules/four-school-combat.js','client/app/features/five-school-grasp.js','client/app/entry.js','client/app/systems.js','server/effective-config.cjs','server/battle-runtime.cjs','server/skill-knack-rules.cjs','server/battle/group-cast.cjs','server/battle/skill-actions.cjs','server/battle/group-actions.cjs','server/battle/group-engine.cjs','server/battle/group-status.cjs'],
    tables:[raw('skill'),raw('feat'),raw('skill_quality'),raw('skill_quality_level'),raw('skill_Trick'),raw('trick_group'),raw('skill_Trick_Drop'),raw('skill_level'),raw('degree'),raw('buff'),raw('buff','Effect Type DataN DataM round diejia IsDebreak IsResist',[1007,1008,1026,1051,1053,1066,1067,1150,1612,1630,1909,1910,1962,2010,2018,2119,2120,2121,2122,2123,2184,2185,2190,2195,2196,2263,2422,2831]),values('constants.json',[1,6,47,48,59,73,74]),view('skills-extra.json','text'),view('skills-extra.json','quality'),view('skills-extra.json','tricks')],
    methods:['getSkillGrasp','skillGrasp','changeSkillKnack','getKnackLottery','knackLottery'],validate(configs){
      if(configs['constants.json'][59]!==5)throw Error('剑系数原常量改变');
      const shared=require('../client/rules/five-school-data.js'),artifacts=require('../client/rules/shengyuan-artifacts.js'),base=shared.createOverlay(configs['battle-config.json'].tables,configs['skills-extra.json'].text);
      artifacts.createOverlay(base.tables,base.texts,artifacts.VERSION,require('../client/rules/rule-composition.js'));
    }},
  gemReflection:{tests:['test/gem-reflection.cjs','test/source-fixes-ui.cjs'],modules:['client/rules/gem-reflection.js','client/app/entry.js','client/app/systems.js','server/battle-runtime.cjs'],tables:[raw('gemattribute','attribute value value2',[42]),raw('gemrefineattribute','attribute classification levelup',[27]),raw('setattributes','id percentage',[60,61,4009]),view('skills-extra.json','text')],methods:[],validate(configs){
    const row=configs['battle-config.json'].tables.gemrefineattribute[27];
    if(row.attribute!==4009||row.classification!==4||JSON.stringify(row.levelup)!=='[1,4]')throw Error('反伤抗性精炼来源改变，须重新核对百分比单位');
  }},
  equipmentRestore:{tests:['test/equipment-restore.cjs','test/source-fixes-ui.cjs'],modules:['server/equipment-restore.cjs','server/gameplay-inventory.cjs','client/app/features/inventory.js'],tables:[raw('equip_punch','id material'),raw('gemsprice','quality remove'),raw('item','ID quality EquipType'),view('tables.json','item')],methods:['equipPunchDisassembly']},
  chatHistory:{tests:['test/chat-history.cjs','test/cross-chat.cjs'],modules:['server/chat-history.cjs','server/online-chat.cjs','server/websocket.cjs'],tables:[],methods:[]},
  graspAdditions:{tests:['test/artifact-battle-replay.cjs','test/grasp-additions.cjs','test/save-compatibility.cjs','test/solo-replay.cjs','test/five-school-advanced.cjs','test/seven-school-extra.cjs','test/native-schools.cjs','test/four-schools.cjs','test/cross-pvp-client.cjs','test/backup-cocos-load.cjs','test/release-210-ui.cjs'],
    modules:['client/rules/grasp-additions-data.js','client/rules/rule-composition.js','client/rules/five-school-advanced.js','client/rules/seven-school-extra.js','client/rules/native-school-combat.js','client/rules/four-school-combat.js','client/rules/five-school-combat.js','client/rules/shengyuan-artifacts.js','server/effective-config.cjs','server/backup.cjs','server/solo-replay.cjs','server/pvp-records.cjs','client/app/features/replay-lifecycle.js'],
    tables:[raw('skill','ID Type Type1 Cost CD InitialCD',[1099,1146,1147,1148,1748,1092,1135,1136,2834,1087,1130,1931,1096,1957,1941,1942,1943,1944,1945,1142,1956,1325,1799,1983,1984,1988,1000,1035,1036,1037,1038]),
      raw('skill_Trick'),raw('skill_quality'),raw('feat'),raw('skill_level'),raw('degree'),
      raw('buff','Effect Type DataN DataM round diejia IsDebreak IsResist',[1051,1149,1968,2010,2084,2173,2174,2175,2176,2177,2185,2195,2263,2422,4819,4820]),values('constants.json',[6]),view('skills-extra.json','text')],
    methods:['getSkillGrasp','changeSkillKnack','AddSubtitleReq'],validate(configs){
      const shared=require('../client/rules/five-school-data.js'),artifacts=require('../client/rules/shengyuan-artifacts.js'),compose=require('../client/rules/rule-composition.js');
      const base=shared.createOverlay(configs['battle-config.json'].tables,configs['skills-extra.json'].text);
      artifacts.createOverlay(base.tables,base.texts,artifacts.VERSION,compose);
      if(configs['constants.json'][6]!==10)throw Error('阳痕引用的原灼烧系数改变，须重新核对');
    }},
  fourSchoolGrasp:{tests:['test/four-schools.cjs','test/four-school-services.cjs','test/grasp-armor-immunity.cjs','test/five-school-client.cjs','test/grasp-entity-context.cjs','test/backup-cocos-load.cjs','test/cross-pvp-client.cjs','test/release-210-ui.cjs'],
    modules:['client/rules/four-school-data.js','client/rules/four-school-combat.js','client/rules/rule-composition.js','client/rules/five-school-combat.js','client/app/features/five-school-grasp.js','server/effective-config.cjs','server/battle-runtime.cjs','server/skill-grasp.cjs','server/skill-knack-rules.cjs','server/bookshop.cjs'],
    tables:[raw('skill'),raw('feat'),raw('skill_Trick'),raw('skill_quality'),raw('skill_quality_level'),raw('trick_group'),raw('skill_Trick_Drop'),raw('skill_level'),raw('degree'),raw('buff'),
      raw('buff','Effect DataN DataM IsDebreak IsResist round diejia',[1051,1611,1707,1908,1909,2010,2018,2019,2154,2155,2156,2157,2158,2163,2167,2172,2173,2177,2185,2195,2263,2422,2830,2831,2833,2836,4265]),
      view('skills-extra.json','text'),view('skills-extra.json','quality'),view('skills-extra.json','tricks'),raw('skill_Trick_Lotterymachine'),raw('trick_color'),raw('skill_trick_color'),values('constants.json',[73,74,148])],
    methods:['getSkillGrasp','skillGrasp','changeSkillKnack','getKnackLottery','knackLottery','resolveKnack','batchResolveKnack'],validate(configs){
      require('../client/rules/four-school-data.js').createOverlay(configs['battle-config.json'].tables,configs['skills-extra.json'].text,require('../client/rules/five-school-data.js'));
    }},
  nativeSchoolGrasp:{tests:['test/native-schools.cjs','test/grasp-entity-context.cjs','test/backup-cocos-load.cjs','test/cross-pvp-client.cjs','test/release-210-ui.cjs'],
    modules:['client/rules/native-school-data.js','client/rules/native-school-combat.js','client/rules/five-school-combat.js','client/app/features/five-school-grasp.js','server/effective-config.cjs','server/battle-runtime.cjs'],
    tables:[raw('skill','ID Type Type1 op_quality ed_quality Cost CD SpecialCast BigSkill',[1102,1151,1958,1959,1000,1035,1036,1037,1038,1085,1128,1259,1792,1268,1273,1274,1083,1126,1408,1402]),
      raw('skill'),raw('feat'),raw('buff','BuffID Type Effect DataN DataM withbuff round diejia IsDebreak IsResist'),
      raw('buff','',[1968,2010,2038,2224,2225,2226,2227,2228,2229,2230,2231,2232,2233,2234,2235,2236,2237,2238,2243,3186,3187,3188,3189,3190,3203,3204,3205,3206,3207]),
      raw('skill_Trick'),raw('skill_quality'),raw('skill_Trick_Drop'),raw('trick_group'),raw('skill_level'),raw('degree'),
      view('skills-extra.json','text'),view('skills-extra.json','tricks'),view('skills-extra.json','quality'),values('constants.json',[6,40,61,62,73,74,89,90,148,419,420,438])],
    methods:['skillGrasp','changeSkillKnack','getKnackLottery','knackLottery'],validate(configs){
      require('../client/rules/native-school-data.js').createOverlay(configs['battle-config.json'].tables,configs['skills-extra.json'].text);
    }},
  fiveSchoolGrasp:{tests:['test/five-school-data.cjs','test/five-school-client.cjs','test/five-school-grasp.cjs','test/five-school-combat.cjs','test/five-school-advanced.cjs','test/seven-school-extra.cjs','test/grasp-entity-context.cjs','test/backup-cocos-load.cjs','test/release-210-ui.cjs'],
    modules:['client/rules/five-school-data.js','client/rules/five-school-combat.js','client/rules/five-school-advanced.js','client/rules/seven-school-extra.js','client/app/features/five-school-grasp.js','server/effective-config.cjs','server/skill-knack-rules.cjs','server/skill-grasp.cjs','server/seven-school-migration.cjs','server/bookshop.cjs'],
    tables:[raw('skill','Description',[1800,2083,1087,2559,1099,1086,1092]),
      raw('skill','ID Type Type1 Replace op_quality ed_quality'),view('tables.json','skill','ID Type Type1 op_quality ed_quality'),
      raw('skill','',[1801,1802,2084,2085,2124,1130,1931,1146,1147,1148,1748,2560,2561,2562,2563,2578,2579,1119,1034,1117]),
      raw('skill','Cost Group Coefficient BigSkill Hit Hold Respond SpecialCast',[1086,1092,1129,2081,2082,1135,1136,2834,1116,1123,1353,1354,1355,1356]),
      raw('buff','Effect DataN DataM round IsDebreak IsResist',[1778,1790,2010,2659,2660,2679,2682,2688,2690,2857,2866,4819,4820]),
      raw('skill_quality'),raw('skill_quality_level','quality basics_level'),raw('skill_Trick'),raw('trick_group'),raw('skill_Trick_Drop'),
      view('skills-extra.json','text','',[6000178,6000179,6000180,6000181,6000182,6000183,6000184,6000185,6000186,6000187,6000188,6000189,6000190,6000191,6000192,6000193,6000194,6000195,6000196,6000288]),
      raw('skill_Trick_Lotterymachine','',[1]),raw('trick_color'),raw('skill_trick_color'),raw('illustartion'),
      raw('feat'),raw('buff'),raw('skill_level','2163 2164 2165 2166 2167'),
      view('skills-extra.json','text'),view('skills-extra.json','quality'),view('skills-extra.json','tricks'),view('skills-extra.json','ill'),
      raw('level'),raw('degree'),raw('item'),view('tables.json','item'),values('constants.json',[59,435]),raw('constant','',[59,435]),
    ],methods:['getSkillGrasp','skillGrasp','changeSkillKnack','rgChangeSkillKnack','wuLinAssemblyApplyReq','uploadPlayerArenaData','getKnackLottery','knackLottery','getKnackLotteryHistory','resolveKnack','batchResolveKnack'],validate(configs){
      require('../client/rules/five-school-data.js').createOverlay(configs['battle-config.json'].tables,configs['skills-extra.json'].text);
    }},
  rogueRank:{tests:['test/rogue-rank-realms.cjs','test/rogue-honor.cjs'],
    modules:['server/rogue/records.cjs','server/rogue/honor.cjs','server/rogue/index.cjs','server/accounts.cjs','server/store.cjs','server/gameplay-inventory.cjs','client/app/features/rogue-training.js'],tables:[
    raw('rogue_level','level_score reward floor'),raw('rogue_book','score'),raw('rogue_item','score suit'),raw('rogue_suit','id score'),
    raw('rogue_rank','id season rank drop pic des'),raw('rogue_reputation','id lv season reputation reward shift reward2 task_reward'),
    raw('item','Type Effect Data1'),raw('player_title','id timeline',[2269,2270,2271]),
    raw('skill'),raw('Friend'),raw('Friend_attribute'),raw('friend_affection'),raw('buff'),raw('acupoint'),
    view('tables.json','item'),view('tables.json','skill'),view('constants.json',null),view('skills-extra.json','text'),
  ],methods:['getRogueData','rgHonorRankData','rgGetHonorData','rgGetHonorRed','rgHonorWeekReward','rgHonorLvReward','rgHonorRankReward','roguePveBattleResult']},
  realmAccounts:{tests:['test/server-selection.cjs','test/content-network.cjs','test/admin-ui.cjs','test/realm-http.cjs','test/release-201-services.cjs','test/realm-status.cjs','test/release-210-ui.cjs'],
    modules:['server/accounts.cjs','server/realms.cjs','server/realm-transfer.cjs','server/store.cjs','server/main.cjs','client/app/core/server-selection.js','admin/manage.html','admin/dashboard.js','admin/ui.js'],
    tables:[view('skills-extra.json','text','',[1029,1030,1031,1032,1033])],methods:['GetServerList']},
  // realm-labels also checks SenderId-based self layout through the native chat entry.
  crossChat:{tests:['test/chat-endpoints.cjs','test/chat-ui-browser.cjs','test/cross-chat.cjs','test/realm-labels.cjs','test/content-network.cjs','test/release-201-services.cjs','test/realm-nodes.cjs','test/realm-dungeon-http.cjs'],modules:['server/realms.cjs','server/online-chat.cjs','server/online-social.cjs','server/websocket.cjs','server/teams.cjs','server/tianji-locks.cjs','server/dungeon-exchange.cjs','client/app/core/network.js','client/app/features/cross-chat.js','client/app/features/realm-labels.js','client/app/core/runtime.js','client/app/core/connection-dialog.js'],tables:[
    view('tables.json','protoidmap'),view('extended.json','player_title'),view('systems.json','copyconstant','id'),raw('map','type1'),
    raw('Friend','name'),view('skills-extra.json','text','',[401]),
    raw('item'),raw('skill'),raw('Friend'),raw('Friend_attribute'),raw('friend_affection'),raw('buff'),raw('acupoint'),
    view('tables.json','item'),view('tables.json','skill'),view('constants.json',null),
  ],methods:['changeWorldServer','FindFriendByID']},
  globalPvp:{tests:['test/tournament-realms.cjs','test/pvp-revisions.cjs','test/release-201-services.cjs','test/realm-labels.cjs','test/cross-pvp-rating.cjs','test/cross-pvp-records.cjs','test/cross-pvp-client.cjs','test/cross-pvp-services.cjs'],modules:['server/pvp.cjs','server/pvp-records.cjs','server/cross-pvp-rating.cjs','server/cross-pvp-settlement.cjs','server/tournament.cjs','server/online-ranks.cjs','server/realms.cjs','server/main.cjs','client/app/features/realm-labels.js','client/app/features/subtitle-transport.js','client/app/features/replay-lifecycle.js','client/app/features/services.js','client/app/features/online.js','client/app/features/role.js','client/app/features/progression.js'],tables:[
    view('tables.json','protoidmap'),view('tables.json','item'),view('tables.json','skill'),view('constants.json',null),
    raw('item'),raw('skill'),raw('skill_level'),raw('skill_quality'),raw('skill_Trick'),raw('buff'),raw('acupoint'),
    raw('Friend'),raw('Friend_attribute'),raw('friend_affection'),raw('equip_punch'),raw('lh_level'),
    view('skills-extra.json','text','',[4506,5064,5193,7054,7055,7056]),
  ],methods:['jionChatPkServer','ChatPkActivity','cancelChatPk','getChatPkAward','receiveChatPkAward','receiveChatPkSportsPointAward','wuLinAssemblyApplyReq','jionWuLinPkServer','cancelWulinPk','getwulinArenaData','uploadPlayerArenaData','rankList','ChallengePVP','NewPVPBattleResult','AddSubtitleReq']},
  crossPvpRating:{tests:['test/cross-pvp-rating.cjs','test/cross-pvp-services.cjs'],
    modules:['server/cross-pvp-rating.cjs','server/cross-pvp-settlement.cjs','server/martial-evaluation.cjs','server/online-ranks.cjs','server/pvp.cjs'],tables:[
      raw('fight_initial','id level_down level_up integral_new',[1,2,3,4,5]),
      raw('fight_win','id level_down win1 false1 win2 false2',[1,2,3,4,5,6,7]),
      raw('fight_part','id integral_down integral_up name win loss',[1,2,3,4,5,6,7,8]),
      raw('constant','Date',[218]),values('constants.json',[218]),
      view('skills-extra.json','text','',[4528,4529,4530,4531,4532,4533,4534,7023]),
      raw('skill','ID Type Type1 Replace'),view('tables.json','skill','Type Type1'),raw('skill_quality'),raw('skill_level'),
    ],methods:['jionChatPkServer','ChatPkActivity'],validate:configs=>require('./cross-pvp-rating.cjs').validate(configs)},
  // v8 sword: two owner turns of shared cooldown, two-turn seal, native fixed defense debuff.
  shengyuanArtifacts:{tests:['test/shengyuan-artifacts.cjs','test/artifact-battle-replay.cjs','test/battle-skill-actions.cjs','test/cross-pvp-client.cjs','test/cross-pvp-services.cjs','test/solo-replay.cjs'],
    modules:['client/rules/shengyuan-artifacts.js','server/effective-config.cjs','server/battle-runtime.cjs','server/pvp.cjs','server/battle/skill-actions.cjs','client/app/entry.js','client/app/systems.js','client/app/features/replay-lifecycle.js','client/app/features/services.js'],tables:[
      raw('item','ID BuffSet EquipType',[7761,7762,7763,7764,7765,7766,7949,10358]),
      view('tables.json','item','ID BuffSet EquipType',[7761,7762,7763,7764,7765,7766,7949]),
      raw('skill','ID1 Probability1 Description buffall',[1768,1774,1775,1776,1777,1778,1779,2483]),
      raw('skill','Passivetrigger Type Name',[1033]),raw('skill','ID1',[1076]),raw('feat','Trigger Target Buff1ID Buff1Probability',[107601]),
      raw('skill','Type Iscloseatk'),raw('skill','Type Group',[1618,1619,1620]),
      raw('feat','Trigger Target Buff1ID Buff1Probability',[176801,177401,177501,177601,177701,177801,177901,248301]),
      raw('buff','',[1026,1036,1066,1572,1576,1577,1578,1579,1580,1581,1582,1583,1584,1585,1586,3853,3865]),
      raw('degree','addition',[1,2,3,4,5]),
      raw('constant','Date',[73,74]),values('constants.json',[73,74]),raw('skill_level','1036'),
      view('skills-extra.json','text','',[12790,12794,12795,12796,12797,12798,12799,2302984,2303172]),
    ],methods:[],validate(configs){
      const base=configs['battle-config.json'].tables;
      require('../client/rules/shengyuan-artifacts.js').validate(base,configs['skills-extra.json'].text);
      if(JSON.stringify(base.item[7949].BuffSet)!=='[1768]'||JSON.stringify(base.feat[176801].Buff1ID)!=='[1572]'||base.buff[1572].Effect!==25||JSON.stringify(base.buff[1572].DataN)!=='[10]')
        throw Error('龙纹袍原独立减伤需重新核对');
    }},
  consumableUse:{tests:['test/consumables.cjs'],tables:[
    raw('item','ID Type Effect Data1 Data2 SpecialData'),view('tables.json','item','ID Type Effect Data1 Data2 SpecialData'),
    raw('item','ID Name Description',[9607,9608]),view('skills-extra.json','text'),
    raw('lh_temporary'),raw('master_book'),raw('formula'),raw('mount'),raw('player_title'),raw('helper'),raw('Cosmetic'),raw('weaponskin'),raw('skill_Trick'),
    raw('skill'),raw('buff'),view('tables.json','skill'),values('constants.json',[33]),
  ],methods:['useItem','rgUseItem']},
  garden:{tests:['test/garden.cjs'],tables:[
    raw('home_plant_crop','seed seednum exp seedtime seedling grow mature ten fifty hundred matureitem maturenum tenitem tennum fiftyitem fiftynum hundreditem hundrednum speed effect'),
    raw('home_plant_show','seed'),raw('house','mapid'),raw('home_plant_exp','exp'),
    raw('home_plant_details','num',[2,10,11,12,24,25,26,28,31,32]),
    raw('item',''),view('skills-extra.json','text'),
  ],methods:['buildHomeFarm','removalHomeFarm','getHomeList','batchSeedCrop','changeSate','reclaimLand','obtainCrop','cleanDeadCrop','onKeyObtainCrop','recommendOHomes','findOHomes','findOhter','getFriendHomeList','expediteCrop']},
  inn:{tests:['test/inn.cjs','test/inn-background.cjs','test/inn-permanent.cjs','test/source-fixes-ui.cjs','test/activities-client.cjs','test/snapshot-policy.cjs'],modules:['server/inn.cjs','server/inn-rules.cjs','server/inn-dining.cjs','server/activities.cjs','client/app/features/inn.js','client/app/features/inn-dining.js','resources/provenance.json','resources/assets/sfx/native/f4/f4a4bc18-f14f-47b4-b593-4b557dd20441.b8121.mp3'],tables:[
    raw('active','begintime endtime',[38]),raw('constant','Date',[320,344]),
    raw('productconfig','id foodbag num2 num4 num10 unlock_pop unlock_price speed_price'),
    raw('foodconfig','id initial_num'),raw('dishconfig','id initial_num unlock_pop unlock_cookbook cost food_require price cooktime eattime add_exp'),
    raw('cookconfig','id num cookexp unlock_pop cost limit'),raw('tableconfig','id unlock_pop cost'),
    raw('hotlevelconfig','id pop_require guest guestcd'),raw('sim_shopconfig','id type price sell_limit cookbook food_bag'),
    view('tables.json','item'),
  ],localMethods:['getInnDining'],methods:['getInn','getInnProductList','getInnCookList','getInnBag','getInnCook','productUnlock','productStart','productReceive','productAccelerate','dishUnlock','cookUnlock','cookStart','cookReceive','cookAccelerate','tableUnlock','startEatByTable','endEatByTable','tableReceive','getInnShop','innBuyShop','getInnRank']},
  skillSkins:{tests:['test/skill-skins.cjs'],tables:[
    raw('skillskin','id type skill unlock'),raw('skillskin_shop','id type item price ontime offtime'),raw('skillskin_shop_sale','number sale'),
    raw('constant','Date',[543]),raw('item','ID Type Effect Data1'),raw('skill','ID Type Type1'),
    raw('skill_Trick','type Trick_use_quality skill parameterM'),view('tables.json','item'),view('client-extra.json','degree'),
  ],methods:['equipSkillSkin','removeSkillSkin','getSkillSkinActiveShop','buySkillSkinActiveShop']},
  achievements:{tests:['test/achievements.cjs','test/achievement-claim-all.cjs','test/source-fixes-ui.cjs','test/achievement-ledger.cjs','test/achievements-combat.cjs','test/achievements-levels.cjs'],modules:['server/achievements.cjs','client/app/features/achievements.js'],tables:[
    raw('achieve_list','id type type1 require pre-require times group reward point time opentime des'),raw('achieve_group','id type type1'),raw('achieve_rate','id group points item'),raw('npc','fightarray'),
    raw('skillskin','id unlock'),raw('lh_level'),raw('skill','ID Type Type1 Replace'),raw('item','ID EquipType'),view('tables.json','item'),view('tables.json','skill','Type Type1'),view('skills-extra.json','text'),
  ],methods:['getAchieveData','receiveAchieveReward','receiveAchieveRateReward','CheckBattleResult']},
  taskRoutes:{tests:['test/task-routes.cjs'],tables:[
    view('tables.json','tasknew','TaskID Type TaskType'),
    raw('tasknew','TaskID Type TaskType'),
  ],methods:['acceptTask','getFinishTaskAward','acceptCircleTask','getCircleTaskAward']},
  ordinaryTasks:{tests:['test/ordinary-tasks.cjs','test/task-snapshots.cjs','test/task-conditions.cjs'],tables:[
    view('tables.json','tasknew','TaskID Type Pre-Require Require SpRequire ReceiveNpc Repeat Record Reward clear_task'),
    raw('tasknew','TaskID Type Pre-Require Require SpRequire ReceiveNpc Repeat Record Reward clear_task Chain'),
    raw('tasktime','begintime endtime'),raw('lh_event','id type parameter over'),
    raw('skill','ID Type Type1 Replace'),view('tables.json','skill','Type Type1'),
    view('tables.json','item','ID Type EquipType'),view('tables.json','drop'),
  ],methods:['acceptTask','getFinishTaskAward','ReqSelfBattleInfo','CheckBattleResult']},
  skillPills:{tests:['test/skill-pills.cjs'],tables:[
    raw('item','ID Type Effect Data1'),raw('skill','ID Type Type1 Replace Coefficient'),
    raw('level','SkillPotential NeedBreak'),raw('skill_quality'),values('constants.json',[34,41]),
    view('tables.json','item','ID Type EquipType'),
    view('tables.json','skill'),view('skills-extra.json','ill'),view('skills-extra.json','quality'),
    view('skills-extra.json','text'),view('systems.json','master_book'),
  ],methods:['ChooseFixDan']},
  ageConsumables:{tests:['test/age-consumables.cjs'],tables:[
    raw('item','ID Type Effect Data1'),view('tables.json','item','ID Type Effect Data1'),
    raw('constant','Date',[72]),values('constants.json',[72]),
  ],methods:['recoverYoung']},
  fixedFashionGifts:{tests:['test/fixed-fashion-gifts.cjs'],tables:[
    raw('item','ID Type Effect EquipType Data1 Name Description'),raw('drop'),
    view('tables.json','item','ID Type Effect EquipType Data1 Name Description'),view('tables.json','drop'),view('skills-extra.json','text'),
  ],methods:['useItem'],validate:configs=>{
    const gifts=require('./fixed-fashion-gifts.cjs');
    for(const row of gifts.contracts)gifts.contract(row.id,{items:configs['tables.json'].item,texts:configs['skills-extra.json'].text,drops:configs['tables.json'].drop,rawDrops:configs['battle-config.json'].tables.drop});
  }},
  fixedPotentialGifts:{tests:['test/fixed-potential-gifts.cjs'],tables:[
    raw('item','ID Type Effect EquipType Data1 Data2 Data3 Data4 Data5 Name Description box_condition DeleteDate SpecialData BuffSet Condition1 Condition2 Condition3 Condition4 Condition5 Property1 Property2 Property3 Property4 Property5'),raw('drop'),
    view('tables.json','item'),view('tables.json','drop'),view('skills-extra.json','text'),
  ],methods:['useItem'],validate:configs=>{
    const gifts=require('./fixed-potential-gifts.cjs');
    for(const row of gifts.contracts)gifts.contract(row.id,{items:configs['tables.json'].item,rawItems:configs['battle-config.json'].tables.item,texts:configs['skills-extra.json'].text,drops:configs['tables.json'].drop,rawDrops:configs['battle-config.json'].tables.drop});
  }},
  storage:{tests:['test/storage.cjs'],tables:[
    raw('warehouse','level conditions price capacity'),raw('house','mapid mapid_real'),
    raw('item','ID Type EquipType Effect save'),view('tables.json','item','ID Type EquipType Effect save'),
  ],methods:['PushEquip','PopEquip','upgradeStorage']},
  fixedResourceGifts:{tests:['test/fixed-resource-gifts.cjs','test/fixed-resource-gifts-client.cjs'],tables:[
    raw('item','ID Type Effect EquipType Data1 Data2 Data3 Data4 Data5 Name Description box_condition DeleteDate SpecialData BuffSet Condition1 Condition2 Condition3 Condition4 Condition5 Property1 Property2 Property3 Property4 Property5'),raw('drop'),
    view('tables.json','item'),view('tables.json','drop'),view('skills-extra.json','text'),
  ],methods:['useItem'],validate:configs=>{
    const gifts=require('./fixed-resource-gifts.cjs');
    for(const row of gifts.contracts)gifts.contract(row.id,{items:configs['tables.json'].item,rawItems:configs['battle-config.json'].tables.item,texts:configs['skills-extra.json'].text,drops:configs['tables.json'].drop,rawDrops:configs['battle-config.json'].tables.drop});
  }},
  verifiedGifts:{tests:['test/verified-gifts.cjs','test/fixed-resource-gifts.cjs','test/fixed-resource-gifts-client.cjs'],tables:[
    raw('item','ID Type Effect EquipType Data1 Data2 Data3 Data4 Data5 Name Description box_condition DeleteDate SpecialData BuffSet Condition1 Condition2 Condition3 Condition4 Condition5 Property1 Property2 Property3 Property4 Property5'),raw('drop'),
    raw('SignIn','id item icon main vice describe name',[3]),view('tables.json','item'),view('tables.json','drop'),view('skills-extra.json','text'),
  ],methods:['useItem'],validate:configs=>{
    const gifts=require('./verified-gifts.cjs');
    for(const row of gifts.contracts)gifts.contract(row.id,{items:configs['tables.json'].item,rawItems:configs['battle-config.json'].tables.item,texts:configs['skills-extra.json'].text,drops:configs['tables.json'].drop,rawDrops:configs['battle-config.json'].tables.drop,signIn:configs['battle-config.json'].tables.SignIn});
  }},
  progression:{tests:['test/progression-rounds.cjs','test/progression-client.cjs','test/rebirth-rounds.cjs','test/partner-levels.cjs','test/release-201-services.cjs'],modules:['client/rules/cycle-data.js','server/progression.cjs','server/rebirth.cjs','server/battle-runtime.cjs'],tables:[
    raw('skill','ID Type Type1 Replace'),view('tables.json','skill','Type Type1'),raw('blood','date price price2'),
    raw('Friend'),raw('Friend_attribute'),raw('friend_affection'),view('social.json','Friend'),view('social.json','Friend_attribute','levellimit'),values('constants.json',[16,85,91,257]),
    raw('circle_story'),view('skills-extra.json','text'),
  ],methods:['WashMedicine','washAdditionalArr','ChangeBlood','AddChangeBlood','cycleLife','friendPartnerBreak']},
  combatRevisions:{tests:['test/realms-dungeon.cjs','test/realm-dungeon-http.cjs','test/battle-revisions.cjs','test/group-revisions-client.cjs','test/battle-envelopes.cjs','test/pvp-revisions.cjs','test/special-battle-revisions.cjs','test/special-battles-client.cjs','test/battle-skill-actions.cjs'],modules:['server/pvp.cjs','server/battle/skill-actions.cjs'],tables:[
    raw('skill','ID Type1 SpecialCast'),raw('skill_condition','usecondition'),raw('buff','Effect DataN DataM',[4265]),
    raw('npc'),raw('fightarray'),raw('lh_level'),raw('rogue_career'),raw('elite_npc'),raw('map'),view('systems.json','copyconstant','type item'),
  ],methods:['enterMulitiNpcBattle','beginMultiPVEBattle','mulitiNpcBattleResult','ChallengePVP','NewPVPBattleResult']},
  rogueLoot:{tests:['test/realm-nodes.cjs','test/rogue-loot.cjs','test/rogue-loot-client.cjs','test/rogue-pvp-outwit.cjs'],
    modules:['client/app/features/role.js','server/rogue/loot.cjs','server/rogue/index.cjs','server/rogue/state.cjs',
      'client/app/features/rogue-training.js','server/rogue/pvp.cjs','server/rogue/skills.cjs','server/rogue/store.cjs','server/grasp-policy.cjs','server/skill-knack-rules.cjs'],tables:[
    raw('Rogue_trunk','id type valuables trigger'),raw('rogue_item','id name rare floor unlock invisible available'),
    raw('rogue_book','id rare weight lvunlock skill skill_open'),raw('skill','ID Type1 BigSkill'),raw('skill_quality'),raw('rogue_level','id season'),
    raw('skill_Trick','ID Trick_use_skill Trick_des_group Trick_quality Trick_use_quality'),raw('rogue_item','id buff',[22,28]),
    raw('skill','ID Type1 steal',[1982,1991]),raw('rogue_floorbuff','playerbuff enemybuff'),
    raw('rogue_talent','unlock'),raw('rogue_talent','talent buff',[51]),view('skills-extra.json','text'),values('constants.json',[513,547]),
  ],methods:['rogueRefreshValuables','rogueOutfitting','rogueInitDataOption','rgSycnWaitData','rogueEventOption','roguePveBattleResult','ChallengeRoguePVP','NewRoguePVPBattleResult','rogueBuyStore','getRogueFinishTaskAward','lastTimeRogueExplore']},
  rogueSceneCrystals:{tests:['test/rogue-crystals.cjs'],modules:['client/app/features/rogue-training.js'],tables:[
    raw('rogue_level','id prepare floor'),raw('Rogue_trunk','id type maps levelunlock'),raw('map','ID Name'),
    raw('rogue_hidden','hidden',[1]),raw('rogue_point','group trunk'),
    raw('npc','NpcID NpcName Type',[16073,16316]),view('skills-extra.json','text','',[1206073,1206316]),
  ],methods:[]},
  rogueStartingBooks:{tests:['test/release-201-services.cjs','test/rogue-loot.cjs','test/rogue-careers.cjs','test/rogue-starting-inner.cjs'],modules:['server/rogue/index.cjs','server/rogue/starting-books.cjs','server/rogue/state.cjs','server/rogue/progression.cjs','server/rogue/skills.cjs'],tables:[
    raw('rogue_career','id name season ability item skin buff unlock'),raw('rogue_level','season level_buff'),raw('rogue_talent','unlock talent'),
    raw('rogue_book','id type skill rare weight begin'),raw('skill','ID Coefficient uniqueskill Type Type1'),
    view('skills-extra.json','ill','skillid rare Sect'),raw('rogue_talent','talent buff description',[5,11,23]),
    raw('rogue_book','id name begin type skill',[105]),raw('skill','ID Type',[1112]),
    view('skills-extra.json','text','',[6002263,6003134,6003135,6003664]),raw('item','ID Type EquipType WeaponType'),
  ],methods:['startRogueExplore','lastTimeRogueExplore','rogueInitDataOption','rogueStartTurnRefresh','rgTalentResetting'],validate(configs){
    const {tables,properties}=configs['battle-config.json'];
    const {rogue_talent:talents,rogue_book,skill}=tables;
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
  onhook:{tests:['test/onhook.cjs','test/snapshot-policy.cjs','test/training-vip.cjs','test/wood-session.cjs'],tables:[
    raw('wood','Hp exp Potential',[1,2]),raw('level','Potential'),view('tables.json','skill'),
    raw('skill','Coefficient'),raw('skill_quality'),raw('skill_level','1062'),
    raw('buff','DataN SkillLevel',[1043,1062]),raw('acupoint','effect',[4005]),raw('bedlevel','capacity'),
    values('constants.json',[12,13,16,200]),
  ],methods:['CheckOnHook','BeginTraining','EndTraining','BeginMeditation','EndMeditation','BeginPlayWooks','EndPlayWooks','changePlayWooksState']},
  trainingConsumables:{tests:['test/training-consumables.cjs','test/onhook.cjs'],tables:[
    raw('item','ID Type Effect Data1'),view('tables.json','item','ID Type Effect Data1 EquipType'),
    raw('skill','Coefficient'),raw('skill_quality'),raw('skill_level','1062'),
    raw('buff','DataN SkillLevel',[1043,1062]),raw('acupoint','effect',[4005]),raw('bedlevel','capacity'),
    view('tables.json','level','SkillPotential'),view('tables.json','skill','Type Type1'),
    values('constants.json',[12,13,16,31,33,200]),
  ],methods:['useItem','BeginTraining','EndTraining','BeginMeditation','EndMeditation']},
  battleAnimation:{tests:['test/serious-animation.cjs'],modules:['client/app/features/animation.js','client/app/features/serious-animation.js'],tables:[
    raw('ActconfigNew','ID weaponFightType'),raw('item','ID EquipType WeaponType weaponFightType weaponFightSkin'),raw('weaponskin','WeaponType weaponFightSkin'),
  ],methods:[]},
  soloBattle:{tests:['test/solo-state.cjs','test/solo-replay.cjs','test/solo-client.cjs','test/solo-battle.cjs','test/ordinary-tasks.cjs','test/battle-skill-actions.cjs'],modules:['server/solo-replay.cjs','server/battle/skill-actions.cjs'],tables:[
    raw('npc'),raw('skill'),raw('skill_condition'),raw('item','ID Type Effect combat_type fightlimit fightcold'),
    raw('buff'),raw('Friend'),raw('drop'),raw('circle_story'),
    view('tables.json','npc'),view('tables.json','item'),view('tables.json','drop'),
  ],methods:['ReqSelfBattleInfo','CheckBattleResult','useItem']},
  towerEventRewards:{tests:['test/tower-event-rewards.cjs'],tables:[
    raw('lh_event','id type parameter reward'),raw('lh_panda','id event'),raw('lh_pavilion','id type reward'),raw('drop'),view('tables.json','drop'),
  ],methods:['getEventAward','choosePandaEvent','chooseSecretEvent','enterPVEBattle','beginPVEBattle','TowerBattleResult']},
  craftingEvidence:{tests:['test/crafting-evidence.cjs'],tables:[
    raw('formula','id type item time price results material1 num1 material2 num2 material3 num3 material4 num4 material5 num5 material6 num6'),raw('drop'),view('tables.json','drop'),
  ],methods:['beginMake','beginMakeMedicine','endMake','endMakeMedicine']},
  signIn:{tests:['test/sign-in.cjs','test/activities-client.cjs'],tables:[
    raw('active','type begintime endtime',[19]),raw('SignIn','id icon main vice'),raw('active_order','id number active'),raw('item'),
  ],methods:['GetSevenDaysData','SevenDaysAwards','getAllActivity','getActivityCounts'],
    validate:configs=>require('./sign-in.cjs').definition(configs['battle-config.json'].tables)},
}};
