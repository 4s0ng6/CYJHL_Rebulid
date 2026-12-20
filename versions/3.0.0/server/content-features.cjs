// Version-owned consumer contracts. Keep these beside the implementation; the
// content tool checks them before producing a candidate, without loading stores.
const raw = (table, fields = '', rows) => ({file:'battle-config.json',table,fields:fields.split(' ').filter(Boolean),...(rows?{rows}:{})});
const view = (file, table, fields = '', rows) => ({file,table,fields:fields.split(' ').filter(Boolean),...(rows?{rows}:{})});
const values = (file, rows) => ({file,table:null,fields:[],rows,valueType:'number'});
const endlessArenas=[3,255,263,273,274,275];
const endlessTrials=[252,253,254,266,267,268,270,271,272,276,277,278];
const endlessBosses=require('../client/rules/endless-cycle.js').bosses;
module.exports = {schemaVersion:1, features:{
  roleCreation:{
    tests:['test/role-creation.cjs','test/production-accounts.cjs','test/role-config.cjs','test/role-entry.cjs',
      'test/role-entry-browser.cjs','test/story-opening.cjs','test/save-compatibility.cjs','test/content-pairing.cjs'],
    modules:['server/role-profile.cjs','server/role-creation.cjs','server/accounts.cjs','server/store.cjs','server/backup.cjs',
      'server/main.cjs','server/websocket.cjs','server/management.cjs','server/game.cjs','server/skill-loadout.cjs',
      'server/navigation.cjs','server/equipment.cjs','server/butler.cjs','server/rogue/progression.cjs','server/activities.cjs',
      'server/online-social.cjs','server/tournament.cjs','server/rogue/honor.cjs','server/seven-school-migration.cjs',
      'server/rogue/node-players.cjs','admin/characters.js','admin/accounts.js','admin/role.js','admin/rogue.js',
      'client/app/core/runtime.js','client/app/features/role.js','client/app/features/role-entry.js',
      'client/app/systems.js','client/systems/content-contract.js'],
    tables:[raw('basic_attribute','ID Data',[1,2,3,4,5,6,7,8,9,10,11,12,13,14,16,17,18,19,20,21,4001,4003]),
      raw('creat_role','ID Price Award',[282,286,301,311,318]),raw('newguide','id start way point interval',[101080,100010]),
      raw('master','NPCID Skill4 Skill5',[1003]),raw('tasknew','TaskID',[101080,100010,100060]),
      raw('Attribute_conversion','relation'),raw('age_attr'),raw('skill','ID Type',[1,2,3,4,5,6,7,8]),values('constants.json',[36])],
    methods:['quicklogin','getCRAInfo','CheckName','Create','OpenNovice','LoadGame'],
  },
  secretOrders:{
    tests:['test/secret-orders.cjs','test/secret-orders-browser.cjs','test/admin-ui.cjs','test/admin-operations.cjs','test/content-pairing.cjs'],
    modules:['server/secret-orders.cjs','server/main.cjs','server/game.cjs','server/inventory.cjs','server/management.cjs',
      'server/store.cjs','server/accounts.cjs','server/backup.cjs','server/backup-files.cjs','client/app/features/online.js','client/systems/treasure-runtime.js',
      'client/rules/player-resource-limits.js','admin/items.js','admin/items.html','admin/ui.js','deploy/nginx-admin.conf'],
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
      'test/group-animation-browser.cjs','test/realm-dungeon-http.cjs','test/battle-revisions.cjs'],
    modules:['server/battle/group-speed.cjs','server/battle/group-engine.cjs','server/battle/group-protocol.cjs','server/accounts.cjs','server/teams.cjs',
      'client/app/features/group-battle.js','client/app/features/group-result.js'],
    tables:[values('constants.json',[130,131]),raw('elite_npc','alone roll'),raw('npc','NpcName'),
      raw('settlement','id player1 boss type pox parameter'),raw('item','ID Type')],
    methods:[],localMethods:['localGroupSpeed'],
  },
  npcRewards:{
    tests:['test/npc-rewards.cjs','test/solo-battle.cjs','test/tower-event-rewards.cjs','test/special-battle-revisions.cjs',
      'test/realm-dungeon-http.cjs','test/group-result-browser.cjs'],
    modules:['server/game.cjs','server/instances.cjs','server/solo-battle.cjs','server/tower/battle.cjs',
      'server/tower/sweep.cjs','server/battle/group-engine.cjs','client/app/features/group-result.js'],
    tables:[raw('npc','NpcID Drop'),view('tables.json','npc','NpcID Drop'),raw('drop'),view('tables.json','drop'),
      raw('item','ID Type'),view('tables.json','item','ID Type'),raw('fuben','ID'),raw('fubennpc','ID fubenID'),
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
    modules:['server/skill-break.cjs','server/skill-growth.cjs','server/onhook.cjs','server/systems.cjs','server/game.cjs',
      'server/skill-pills.cjs','server/snapshot-policy.cjs','server/solo-state.cjs','server/rebirth.cjs','server/management.cjs',
      'client/app/core/runtime.js','client/app/core/persistence.js'],
    tables:[raw('level','Level NeedBreak Time Success SkillPotential'),raw('skill','ID Type Type1 Replace Coefficient'),
      raw('acupoint','effect',[4004]),raw('item','ID Effect Data1',[7602]),view('skills-extra.json','text'),
      values('constants.json',[34,39,41,287])],
    methods:['OnHookBreak','OnCheckBreak','useItemAddition','beginHookBreakList','onQueueCheckBreak','getHookBreakList','stopBreaklist',
      'removeBreakQueue','addBreakQueue','goldBreakCurrentSkill','goldBreakAllSkill','onBatchBreakByGold'],
  },
  playerResourceLimits:{
    tests:['test/player-resource-limits.cjs','test/admin-ui.cjs','test/wood-session.cjs'],
    modules:['client/rules/player-resource-limits.js','client/app/entry.js','client/app/core/runtime.js',
      'admin/index.html','admin/model.js','admin/role.js','server/store.cjs','server/main.cjs','server/management.cjs',
      'server/training.cjs','server/casino.cjs','server/equipment-disposal.cjs','server/gameplay-inventory.cjs',
      'server/achievements.cjs','server/fixed-potential-gifts.cjs','server/fixed-gift-transaction.cjs'],
    tables:[],methods:[],
  },
  endlessCycle:{
    tests:['test/endless-cycle.cjs','test/endless-rewards.cjs','test/endless-treasures.cjs','test/endless-equipment.cjs','test/endless-native-battle.cjs','test/endless-usability.cjs','test/endless-ui.cjs','test/endless-pack-ui.cjs','test/endless-scene-ui.cjs','test/endless-sprint-icon.cjs','test/endless-route-geometry.cjs',
      'test/endless-distance.cjs','test/endless-market.cjs','test/endless-paths.cjs','test/endless-visits.cjs','test/content-pairing.cjs'],
    modules:['server/endless/index.cjs','server/endless/opening.cjs','server/endless/appearance.cjs','server/rank-appearance.cjs','server/endless/map.cjs','server/endless/nodes.cjs','server/endless/battle.cjs','server/endless/rewards.cjs','server/endless/treasure-suits.cjs','server/endless/skills.cjs','server/endless/events.cjs','server/endless/equipment.cjs','server/endless/pack.cjs',
      'server/endless/market.cjs','server/endless/visits.cjs','server/endless/paths.cjs','server/endless/path-catalogue.cjs','client/rules/endless-paths.js','server/exploration/emotions.cjs',
      'server/game.cjs','server/store.cjs','server/management.cjs','server/rebirth.cjs','server/realm-transfer.cjs',
      'server/exploration/role-template.cjs','server/exploration/config.cjs','server/exploration/treasure-content.cjs','server/exploration/consumable-content.cjs','server/npc-skills.cjs',
      'server/battle-runtime.cjs','server/original.cjs','server/battle/skill-actions.cjs','server/battle/role-revisions.cjs','server/solo-replay.cjs','server/grasp-policy.cjs',
      'server/consumable-quantity.cjs','server/equipment-id.cjs','server/skill-knack-rules.cjs',
      'client/rules/endless-cycle.js','client/systems/content-contract.js','client/app/systems.js','client/app/core/network.js','client/app/core/runtime.js','client/app/core/persistence.js',
      'client/app/features/online.js','client/app/features/endless.js','client/app/features/endless-assets.js','client/app/features/endless-page.js','client/app/features/endless-route-layout.js','client/app/features/endless-scene.js',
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
              !Array.from({length:26},(_,i)=>i+1).every(level=>row.levelunlock.includes(level)===(key===id ? level<=8 : level>=9)))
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
      if (t[b.rogue_level[1]?.chapter]!=='教学关' || t[b.rogue_level[26]?.chapter]!=='三才心魔劫' ||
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
    tests:['test/local-shop.cjs','test/local-shop-browser.cjs'],
    modules:['server/shop-catalog.cjs','server/local-shop.cjs','server/shop-pass.cjs','server/store.cjs','server/management.cjs','server/instances.cjs','server/tower/index.cjs','server/gameplay.cjs','server/main.cjs','server/rebirth.cjs',
      'server/activity-schedule.cjs','server/spring-activity.cjs','client/app/features/shop.js','client/app/features/services.js','client/systems/content-contract.js'],
    tables:[raw('shop_entrance','shop_ID shop_type shop_name active_id shop_pic sale_ad show_time'),
      raw('mall','ID Type Name Description Price Num icon Data shopbegin shopend'),raw('servergift','id iten price sale gift gift_item'),
      raw('pass_level','id price award'),raw('pass_award','id liveness award1 award2 award3 award4'),raw('pass_liveness','type parameter liveness'),
      raw('recharge','ID TextID Number Price see type up Up_Number Up_Number2 Up_times yuanbao'),
      raw('gift_time','id recharge_id type limit award description Price TextID timedown timeup',[1,2,3,5]),
      raw('gift_permanent','id name1 name2 description limit num award drop picture buy_price server begintime endtime order discount'),
      raw('active_store','id name1 name2 description limit num award buy_price ingots_price picture'),
      raw('anniversary_pass_gift','id name description picture limit num award price'),raw('limitgift','id day name award Price'),
      view('tables.json','item','ID EquipType Data1'),view('skills-extra.json','text','',[4186,4368,4369,4371,4739,52101,52102,52103])],
    methods:['GetShopAllActive','GetMarketList','GetPayShowData','GetIosPayShowData','getNewGiftPermanent','getGiftPermanent',
      'refreshGiftAward','getPaySginData','getCRLActivityData','getSpringGiftPermanent','getAnniversaryPassGift','getServerGiftData','passCardData','canBuyActivityNum'],
    localMethods:['getLocalShopRevision','completeLocalPurchase'],
  },
  externalModules:{
    tests:['test/external-modules.cjs','test/module-admin.cjs','test/admin-ui.cjs','test/module-equipment.cjs','test/module-equipment-browser.cjs'],
    modules:['server/admin-modules.cjs','server/external-modules.cjs','server/module-zip.cjs','server/external-content.cjs',
      'server/game.cjs','server/main.cjs','admin/modules.js','admin/modules.html','admin/ui.js','admin/dashboard.js'],
    tables:[],methods:[],
  },
  martialModules:{
    tests:['test/admin-ui.cjs','test/inner-fusion-admin-browser.cjs','test/grasp-module-settings.cjs','test/inner-fusion-client.cjs','test/inner-fusion-combat.cjs'],
    modules:['server/module-settings.cjs','server/grasp-policy.cjs','server/effective-config.cjs','server/original.cjs','server/skill-grasp.cjs','server/main.cjs','server/store.cjs','server/battle-runtime.cjs','admin/modules.html','admin/modules.js','client/app/features/martial-modules.js'],
    tables:[raw('skill_quality'),raw('skill_Trick'),raw('skill_Trick_Drop')],methods:['getSkillGrasp','skillGrasp','changeSkillKnack']
  },
  innerFusion:{
    tests:['test/inner-fusion.cjs','test/inner-fusion-combat.cjs','test/inner-fusion-effects.cjs','test/inner-fusion-isolation.cjs','test/inner-fusion-matches.cjs','test/inner-fusion-enhancements.cjs','test/inner-fusion-copy.cjs','test/serious-animation.cjs','test/inner-fusion-client.cjs','test/inner-fusion-browser.cjs','test/inner-fusion-admin-browser.cjs','test/artifact-battle-replay.cjs','test/content-pairing.cjs'],
    modules:['server/inner-fusion.cjs','server/inner-fusion-catalog.cjs','server/module-settings.cjs','server/grasp-policy.cjs','server/game.cjs','server/battle-runtime.cjs','server/training-rules.cjs','server/pvp.cjs','server/tower/battle.cjs','server/battle/skill-actions.cjs','client/app/features/training.js','client/app/features/role.js','client/systems/equipment-runtime.js','client/app/features/inner-fusion.js','client/app/features/inner-fusion-page.js','client/app/features/online.js','client/app/features/martial-modules.js','client/systems/content-contract.js','client/rules/shengyuan-artifacts.js','client/rules/inner-fusion-combat.js','client/rules/inner-fusion-matches.js','client/rules/inner-fusion-effects.js','client/rules/inner-fusion-enhancements.js','client/rules/inner-fusion-copy.js','client/rules/five-school-data.js','client/rules/four-school-data.js','client/rules/final-grasp-data.js','admin/modules.html','admin/modules.js'],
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
  resourceRepairs:{tests:['test/resource-repairs.cjs','test/render-resolution-browser.cjs','test/chat-ui-browser.cjs','test/source-fixes-ui.cjs'],modules:['client/app/core/resource-repairs.js','client/app/core/rendering.js','client/app/assets/resource-repairs.js'],tables:[],methods:[]},
  hotUpdate:{tests:['test/hot-update.cjs','test/hot-update-build.cjs','test/hot-update-auth.cjs','test/hot-update-android.ps1','test/content-pairing.cjs','test/content-network.cjs','test/android-java.ps1'],
    modules:['server/update-format.cjs','server/client-release.cjs','server/hot-update.cjs','server/session.cjs','server/accounts.cjs','server/websocket.cjs','client/app/core/compatibility.js','client/app/core/network.js','android/src/com/maple/bzonline/UpdateManifest.java','android/src/com/maple/bzonline/HotUpdateManager.java','android/src/com/maple/bzonline/UpdateTransport.java','android/src/com/maple/bzonline/MainActivity.java','android/src/com/maple/bzonline/GameResources.java'],tables:[],methods:[]},
  finalGrasp:{tests:['test/grasp-update-230.cjs','test/final-grasp.cjs','test/final-grasp-compat.cjs','test/five-school-client.cjs','test/grasp-additions.cjs','test/grasp-entity-context.cjs','test/grasp-armor-immunity.cjs','test/native-schools.cjs','test/five-school-advanced.cjs','test/four-schools.cjs','test/seven-school-extra.cjs','test/release-210-ui.cjs','test/save-compatibility.cjs','test/solo-replay.cjs','test/cross-pvp-client.cjs','test/artifact-battle-replay.cjs','test/serious-animation.cjs'],
    modules:['client/rules/final-grasp-data.js','client/rules/final-grasp-combat.js','client/rules/final-grasp-poison.js','client/rules/rule-composition.js','client/rules/seven-school-extra.js','client/rules/five-school-combat.js','client/rules/five-school-advanced.js','client/rules/native-school-combat.js','client/rules/four-school-combat.js','client/app/features/five-school-grasp.js','client/app/entry.js','client/app/systems.js','server/effective-config.cjs','server/battle-runtime.cjs','server/skill-knack-rules.cjs','server/battle/group-cast.cjs','server/battle/skill-actions.cjs','server/battle/group-actions.cjs','server/battle/group-engine.cjs','server/battle/group-status.cjs'],
    tables:[raw('skill','ID Type Type1 Cost CD BigSkill ID1',[1083,1125,1126,1158,1408,2233,2234,2235,2236,2237]),
      raw('feat','ID Buff1ID',[223301,223401,223501,223601,223701]),
      raw('buff','Effect Type DataN DataM withbuff round interval diejia IsDebreak IsResist',[1076,...Array.from({length:43},(_,i)=>3186+i)]),
      raw('buff','BuffID Effect DataN DataM SkillLevel',Array.from({length:10},(_,i)=>3440+i)),
      raw('skill_Trick','type parameterN parameterM add',[...Array.from({length:45},(_,i)=>11407+i),11568,11569]),
      raw('skill'),raw('feat'),raw('skill_quality'),raw('skill_quality_level'),raw('skill_Trick'),raw('trick_group'),raw('skill_Trick_Drop'),raw('skill_level'),raw('degree'),raw('skill_Trick','type parameterN parameterM add',[10430,10431,10432,10433,10434,10455,10884,10885,10886,10887,10888,10904]),raw('buff'),raw('buff','Effect Type DataN DataM round diejia IsDebreak IsResist',[1007,1008,1026,1051,1053,1066,1067,1150,1610,1612,1630,1909,1910,1962,2010,2018,2119,2120,2121,2122,2123,2184,2185,2190,2195,2196,2263,2422,2831,4262,4265,4334,4819,4820]),values('constants.json',[1,6,47,48,59,73,74]),view('skills-extra.json','text'),view('skills-extra.json','quality'),view('skills-extra.json','tricks')],
    methods:['getSkillGrasp','skillGrasp','changeSkillKnack','getKnackLottery','knackLottery'],validate(configs){
      if(configs['constants.json'][59]!==5)throw Error('剑系数原常量改变');
      const tricks=configs['battle-config.json'].tables.skill_Trick;
      for(const first of [10430,10884])for(let i=0;i<5;i++){
        const row=tricks[first+i];if(row.type!==13||row.parameterN[0]!==1026||row.parameterM[0]!==i+3)throw Error('原领悟中毒上限改变 '+row.ID);
      }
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
  fireBlade:{tests:['test/grasp-update-230.cjs','test/language-login.cjs','test/five-school-client.cjs','test/grasp-module-settings.cjs','test/release-210-ui.cjs','test/artifact-battle-replay.cjs'],
    modules:['client/rules/fire-blade.js','client/rules/rule-composition.js','client/rules/five-school-combat.js','client/rules/final-grasp-data.js','client/app/entry.js','client/app/features/five-school-grasp.js','server/effective-config.cjs','server/battle-runtime.cjs','server/battle/group-status.cjs','server/battle/group-cast.cjs'],
    tables:[raw('skill','ID Type Type1 ID1 BigSkill CD Cost Iscloseatk Ismagicatk op_quality ed_quality',[1233,1250,2175,2244,2245,2246,2247,2248]),
      raw('skill_Trick','ID nameID Trick_quality Trick_use_quality Trick_des_group Trick_use_skill Trick_skill_id Trick_skill_des type skill parameterN parameterM add',
        [...Array.from({length:52},(_,i)=>11457+i),11562,11563,11564,11565,11566]),
      raw('buff','BuffID Name Description diejiaDescription Effect DataN DataM Type withbuff round diejia IsResist IsDebreak ReplaceLevel icon',[1149,...Array.from({length:10},(_,i)=>3382+i)]),
      raw('buff','BuffID Name Type Effect diejia interval',[1205,1314,1326,1407,1501,2489,2893,2894,2895,2896,2897,3551,4836]),
      raw('feat','ID MTargetType Buff1ID Buff1Probability',[123301,123302,123303,125001,217501,224401,224501,224601,224701,224801]),values('constants.json',[6]),view('skills-extra.json','text')],
    methods:['getSkillGrasp','skillGrasp','changeSkillKnack'],validate(configs){
      require('../client/rules/fire-blade.js').createOverlay({tables:configs['battle-config.json'].tables,texts:configs['skills-extra.json'].text});
    }},
  overlordBlade:{tests:['test/overlord-blade.cjs','test/five-school-client.cjs','test/grasp-module-settings.cjs','test/final-grasp.cjs'],
    modules:['client/rules/overlord-blade.js','client/rules/rule-composition.js','client/rules/five-school-combat.js','client/rules/final-grasp-data.js','client/app/entry.js','client/app/features/martial-modules.js','client/app/features/five-school-grasp.js','server/battle/group-cast.cjs','server/battle/group-status.cjs','server/battle-runtime.cjs','server/effective-config.cjs'],
    tables:[raw('skill','ID Type Type1 CD Cost BigSkill InitialCD Passivetrigger',[1267,1271,1272,2553,2541,2542,2543,2544,2545,2546,2552,2590,2591,2718]),
      raw('skill_quality','1 2 3',[1267]),raw('skill_Trick','ID type add skill parameterN parameterM Trick_use_skill Trick_skill_id Trick_quality Trick_skill_des'),
      raw('feat','ID MTargetType SpecialData2 Buff1ID',[126701,126702,126703,126704,126705,126706,127101,127201,255301,254101,254601,255201,259001,259101,271801]),
      raw('buff','Effect Type DataN DataM withbuff round diejia IsDebreak IsResist',
        [1012,2893,2894,2895,2896,2897,4108,4109,4110,4111,4112,4242,4243,4249,4250,4251,4252,4253,4254,4314,4315,4316,4317,4318,4374,4375,4438,4439,4440,4441,4442,4758,4759,4760,4761,4762,5134]),
      raw('buff','Name Description diejiaDescription icon effect act Neffect point Npoint ShowEff',[1012]),view('skills-extra.json','text')],
    methods:['getSkillGrasp','skillGrasp','changeSkillKnack'],validate(configs){
      require('../client/rules/overlord-blade.js').createOverlay({tables:configs['battle-config.json'].tables,texts:configs['skills-extra.json'].text});
    }},
  shadowBlades:{tests:['test/shadow-blades.cjs','test/five-school-client.cjs','test/grasp-module-settings.cjs','test/artifact-battle-replay.cjs','test/content-pairing.cjs','test/release-210-ui.cjs'],
    modules:['client/rules/shadow-blades.js','client/rules/rule-composition.js','client/rules/five-school-combat.js','client/rules/shengyuan-artifacts.js','client/app/entry.js','client/app/features/five-school-grasp.js','client/app/features/martial-modules.js','server/module-settings.cjs','server/effective-config.cjs','server/battle-runtime.cjs'],
    tables:[raw('skill','ID Type Type1 op_quality ed_quality BigSkill ID1 Cost CD Iscloseatk Description',[1424,1427,1428,2129,2130,2131,2132,2133,2134,2135,2136,2137]),
      raw('skill_quality','1 2 3',[1424,1427,1428]),
      raw('trick_group','group icon',[100116,100117,100118,100119,100120]),
      raw('skill_Trick_Drop','groupID drop_group skillid drop_probability',[116,117,118,119,120]),
      raw('skill_Trick','ID Trick_quality Trick_use_quality Trick_des_group Trick_use_skill Trick_skill_id Trick_skill_des type skill parameterN parameterM add',
        [...Array.from({length:47},(_,i)=>11099+i),...Array.from({length:46},(_,i)=>11304+i)]),
      raw('feat','ID MTargetType Attribute1AddDamege Attribute2AddDamege Buff1ID Buff2ID Buff3ID Buff4ID Buff1Probability Buff2Probability Buff3Probability Buff4Probability',
        [142401,142402,142403,142404,142405,142406,142407,142408,142701,142801,212901,213001,213101,213201,213301,213401,213501,213601,213701]),
      raw('buff','BuffID Name Description diejiaDescription Effect DataN DataM withbuff round diejia IsDebreak IsResist',
        [1335,2070,2868,3715,3897,...Array.from({length:40},(_,i)=>2878+i),...Array.from({length:22},(_,i)=>3082+i)]),
      view('skills-extra.json','text'),view('skills-extra.json','quality','1 2 3',[1424,1427,1428]),view('skills-extra.json','tricks')],
    methods:['getSkillGrasp','skillGrasp','changeSkillKnack'],validate(configs){
      require('../client/rules/shadow-blades.js').createOverlay({tables:configs['battle-config.json'].tables,texts:configs['skills-extra.json'].text});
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
      raw('buff','BuffID Effect DataN DataM SkillLevel',Array.from({length:10},(_,i)=>3440+i)),
      raw('skill_Trick'),raw('skill_quality'),raw('skill_Trick_Drop'),raw('trick_group'),raw('skill_level'),raw('degree'),
      view('skills-extra.json','text'),view('skills-extra.json','tricks'),view('skills-extra.json','quality'),values('constants.json',[6,40,61,62,73,74,89,90,148,419,420,438])],
    methods:['skillGrasp','changeSkillKnack','getKnackLottery','knackLottery'],validate(configs){
      require('../client/rules/native-school-data.js').createOverlay(configs['battle-config.json'].tables,configs['skills-extra.json'].text);
    }},
  fiveSchoolGrasp:{tests:['test/five-school-data.cjs','test/language-login.cjs','test/five-school-client.cjs','test/five-school-grasp.cjs','test/five-school-combat.cjs','test/five-school-advanced.cjs','test/seven-school-extra.cjs','test/grasp-entity-context.cjs','test/backup-cocos-load.cjs','test/release-210-ui.cjs'],
    modules:['client/rules/five-school-data.js','client/rules/five-school-combat.js','client/rules/five-school-advanced.js','client/rules/seven-school-extra.js','client/app/features/five-school-grasp.js','server/effective-config.cjs','server/skill-knack-rules.cjs','server/skill-grasp.cjs','server/seven-school-migration.cjs','server/bookshop.cjs'],
    tables:[raw('skill','Description',[1800,2083,1087,2559,1099,1086,1092,1983,1001,1228]),
      raw('skill','ID Type Type1 Replace op_quality ed_quality'),view('tables.json','skill','ID Type Type1 op_quality ed_quality'),
      raw('skill','',[1801,1802,2084,2085,2124,1130,1931,1146,1147,1148,1748,2560,2561,2562,2563,2578,2579,1119,1034,1117]),
      raw('skill','Cost Group Coefficient BigSkill Hit Hold Respond SpecialCast',[1086,1092,1129,2081,2082,1135,1136,2834,1116,1123,1353,1354,1355,1356]),
        raw('buff','Effect DataN DataM round IsDebreak IsResist',[1778,1790,2010,2659,2660,2679,2682,2688,2690,2705,2706,2709,2857,2866,2874,4819,4820]),
      raw('skill_quality'),raw('skill_quality_level','quality basics_level'),raw('skill_Trick'),raw('trick_group'),raw('skill_Trick_Drop'),
      view('skills-extra.json','text','',[6000178,6000179,6000180,6000181,6000182,6000183,6000184,6000185,6000186,6000187,6000188,6000189,6000190,6000191,6000192,6000193,6000194,6000195,6000196,6000288]),
      raw('skill_Trick_Lotterymachine','',[1]),raw('trick_color'),raw('skill_trick_color'),raw('illustartion'),
      raw('feat'),raw('buff'),raw('skill_level','2163 2164 2165 2166 2167'),
      view('skills-extra.json','text'),view('skills-extra.json','quality'),view('skills-extra.json','tricks'),view('skills-extra.json','ill'),
      raw('level'),raw('degree'),raw('item'),view('tables.json','item'),values('constants.json',[59,435]),raw('constant','',[59,435]),
    ],methods:['getSkillGrasp','skillGrasp','changeSkillKnack','rgChangeSkillKnack','wuLinAssemblyApplyReq','uploadPlayerArenaData','getKnackLottery','knackLottery','getKnackLotteryHistory','resolveKnack','batchResolveKnack'],validate(configs){
      const rules = require('../client/rules/five-school-data.js');
      rules.validateNativeAttributes(configs['battle-config.json'].tables,configs['skills-extra.json'].text);
      rules.createOverlay(configs['battle-config.json'].tables,configs['skills-extra.json'].text);
    }},
  rogueNpc:{
    tests:['test/rogue-npc.cjs','test/rogue-exploration-browser.cjs','test/endless-cycle.cjs','test/content-pairing.cjs'],
    modules:['client/rules/rogue-npc.js','client/systems/content-contract.js','client/systems/equipment-runtime.js','server/exploration/config.cjs',
      'server/rogue/index.cjs','server/rogue/battle.cjs','server/rogue/effects.cjs','server/rogue/state.cjs',
      'server/battle/skill-actions.cjs','server/consumable-quantity.cjs','client/app/features/special-battles.js',
      'server/npc-skills.cjs','server/battle-runtime.cjs','server/endless/battle.cjs'],
    tables:[raw('rogue_level','id level_buff',Array.from({length:26},(_,i)=>i+1)),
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
      if(Object.keys(levels).length!==26)throw Error('无量难度档位需要复核');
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
  rogueSky:{tests:['test/rogue-sky.cjs','test/rogue-admin-browser.cjs','test/rogue-exploration-browser.cjs','test/admin-ui.cjs'],
    modules:['server/rogue/sky.cjs','server/rogue/state.cjs','server/rogue/index.cjs','server/rogue/store.cjs',
      'server/rogue/records.cjs','server/rogue/honor.cjs','server/exploration/config.cjs','server/battle-runtime.cjs',
      'server/backup-files.cjs','server/main.cjs','admin/rogue.html','admin/rogue.js','admin/ui.js','client/app/features/rogue-training.js'],
    tables:[raw('rogue_buff','id type effect content season order des'),raw('rogue_level','season'),raw('rogue_talent','unlock'),
      raw('rogue_career','id'),raw('rogue_item','id invisible buff score suit',[33,34,35,36,37,38,39,40,351,352,353]),raw('rogue_suit','id score',[10]),
      raw('rogue_book','id type begin weight lvunlock'),raw('rogue_book','id skill weight',[82]),raw('rogue_store','item rate'),
      raw('Rogue_trunk','type score'),view('skills-extra.json','text')],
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
  rogueRank:{tests:['test/rogue-rank-realms.cjs','test/rogue-honor.cjs','test/rogue-silver.cjs','test/rogue-sky.cjs','test/rogue-evaluation.cjs','test/rogue-exploration-browser.cjs'],
    modules:['server/rogue/records.cjs','server/rogue/honor.cjs','server/rogue/index.cjs','server/rogue/state.cjs','server/rogue/commerce.cjs','server/rogue/events.cjs','server/rogue/battle.cjs','server/rogue/pvp.cjs',
      'server/accounts.cjs','server/store.cjs','server/gameplay-inventory.cjs','server/exploration/config.cjs','client/rules/rogue-silver.js','client/app/entry.js','client/app/features/rogue-training.js'],tables:[
    raw('rogue_level','level_score reward floor judge'),raw('rogue_book','score skill'),raw('rogue_item','id score suit invisible'),raw('rogue_suit','id score'),
    raw('Rogue_trunk','type icon trigger score extra_score'),raw('rogue_elite','score'),raw('skill','ID Type Type1 Replace',[1,2,3,4,5,6,7,8,9,1007,1402]),
    raw('rogue_buff','id type effect'),view('skills-extra.json','text','',[6001963,6003386,6003387,6003388,6003389,6003390,6003398]),
    raw('rogue_rank','id season rank drop pic des'),raw('rogue_reputation','id lv season reputation reward shift reward2 task_reward'),
    raw('item','Type Effect Data1'),raw('player_title','id timeline',[2269,2270,2271]),
    raw('skill'),raw('Friend'),raw('Friend_attribute'),raw('friend_affection'),raw('buff'),raw('acupoint'),
    view('tables.json','item'),view('tables.json','skill'),view('constants.json',null),view('skills-extra.json','text'),
  ],methods:['getRogueData','rgHonorRankData','rgGetHonorData','rgGetHonorRed','rgHonorWeekReward','rgHonorLvReward','rgHonorRankReward','roguePveBattleResult','NewRoguePVPBattleResult','endRogueExplore'],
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
    tests:['test/admin-operations.cjs','test/admin-operations-browser.cjs','test/http.cjs','test/equipment-restore.cjs'],
    modules:['server/management.cjs','server/washing.cjs','server/equipment.cjs','server/main.cjs',
      'client/app/features/inventory.js','admin/index.html','admin/role.js','admin/theme.css'],
    tables:[raw('item','ID Type Name EquipType WeaponType equiplevel name_add'),view('tables.json','item','ID Type Name EquipType WeaponType equiplevel name_add'),
      raw('equip_punch','id des'),view('equipment-extra.json','equip_punch','id des'),view('skills-extra.json','text'),
      view('tables.json','skill','Name Replace'),raw('skill_radom','Name'),raw('random_config','3 4 5 Fluctuate'),
      view('systems.json','equip_random','Atk Def BreakDef HP Hit Dodge Wearable PrimaryAttr WeaponCoe InterDamRes SkillLv'),
      view('systems.json','random_attribute','Atk Def BreakDef HP Hit Dodge Wearable PrimaryAttr WeaponCoe InterDamRes SkillLv')],
    methods:[],
  },
  realmAccounts:{tests:['test/server-selection.cjs','test/content-network.cjs','test/admin-ui.cjs','test/rogue-admin-browser.cjs','test/realm-http.cjs','test/release-201-services.cjs','test/realm-status.cjs','test/release-210-ui.cjs',
      'test/accounts.cjs','test/account-transactions.cjs','test/admin-operations.cjs','test/admin-operations-browser.cjs','test/save-compatibility.cjs'],
    modules:['server/accounts.cjs','server/realms.cjs','server/realm-transfer.cjs','server/store.cjs','server/main.cjs','client/app/core/server-selection.js','admin/manage.html','admin/dashboard.js','admin/ui.js',
      'server/role-profile.cjs','server/role-storage.cjs','server/backup.cjs','server/backup-files.cjs','server/secret-orders.cjs',
      'server/tournament.cjs','server/session.cjs','server/websocket.cjs','server/pvp.cjs','server/teams.cjs','server/online-social.cjs',
      'admin/theme.css','admin/model.js','admin/accounts.html','admin/accounts.js','admin/characters.html','admin/characters.js',
      'admin/items.html','admin/items.js','admin/rogue.html','admin/rogue.js','server/rogue/node-players.cjs'],
    tables:[view('skills-extra.json','text','',[1029,1030,1031,1032,1033])],methods:['GetServerList']},
  // realm-labels also checks SenderId-based self layout through the native chat entry.
  crossChat:{tests:['test/chat-endpoints.cjs','test/chat-ui-browser.cjs','test/cross-chat.cjs','test/realm-labels.cjs','test/content-network.cjs','test/release-201-services.cjs','test/realm-nodes.cjs','test/realm-dungeon-http.cjs'],modules:['server/realms.cjs','server/online-chat.cjs','server/online-social.cjs','server/websocket.cjs','server/teams.cjs','server/battle/group-engine.cjs','server/tianji-locks.cjs','server/dungeon-exchange.cjs','client/app/core/network.js','client/app/features/cross-chat.js','client/app/features/realm-labels.js','client/app/core/runtime.js','client/app/core/connection-dialog.js'],tables:[
    view('tables.json','protoidmap'),view('extended.json','player_title'),view('systems.json','copyconstant','id'),raw('map','type1'),
    raw('Friend','name'),view('skills-extra.json','text','',[401]),
    raw('item'),raw('skill'),raw('Friend'),raw('Friend_attribute'),raw('friend_affection'),raw('buff'),raw('acupoint'),
    view('tables.json','item'),view('tables.json','skill'),view('constants.json',null),
  ],methods:['changeWorldServer','FindFriendByID']},
  globalPvp:{tests:['test/admin-operations.cjs','test/admin-operations-browser.cjs','test/tournament-realms.cjs','test/pvp-revisions.cjs','test/release-201-services.cjs','test/realm-labels.cjs','test/cross-pvp-rating.cjs','test/cross-pvp-records.cjs','test/cross-pvp-client.cjs','test/cross-pvp-services.cjs'],
    modules:['admin/tournament.html','admin/tournament.js','admin/tournament-plan.js','admin/model.js','admin/theme.css','server/accounts.cjs','server/store.cjs',
      'server/pvp.cjs','server/pvp-records.cjs','server/pvp-record-archive.cjs','server/cross-pvp-rating.cjs','server/cross-pvp-settlement.cjs','server/tournament.cjs','server/online-ranks.cjs','server/realms.cjs','server/main.cjs','client/app/features/realm-labels.js','client/app/features/subtitle-transport.js','client/app/features/replay-lifecycle.js','client/app/features/services.js','client/app/features/online.js','client/app/features/role.js','client/app/features/progression.js'],tables:[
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
  crossMatch:{tests:['test/cross-robot.cjs','test/cross-pvp-services.cjs','test/cross-pvp-records.cjs','test/realm-labels.cjs','test/activity-board-browser.cjs'],modules:['server/cross-match.cjs','server/cross-robot.cjs','server/cross-robot-appearance.cjs','server/role-appearance.cjs','server/battle-runtime.cjs','server/npc-skills.cjs','server/pvp.cjs','server/pvp-records.cjs','server/pvp-record-archive.cjs','server/cross-pvp-settlement.cjs','client/app/features/cross-match.js','client/app/features/realm-labels.js','client/app/systems.js','client/systems/combat-rules.js','client/systems/content-contract.js'],
    tables:[raw('robot','id level sex arms waigong qinggong neigong'),raw('level','Level exp SkillEvaluate'),raw('skill','ID Type Name menpai uniqueskill sex'),raw('fight_part','id integral_down integral_up'),
      raw('RandomName','surname man woman'),raw('rogue_career','id skin'),raw('item','EquipType equip equip1'),raw('face','Score LowerLimit TopLimit'),view('social.json','face','Score LowerLimit TopLimit'),values('constants.json',[17,18]),view('skills-extra.json','text'),
      raw('skill_random','Menpai Common Skill1 Skill2 Skill3 Weapon1 Weapon2 Weapon3'),raw('skill_condition'),view('tables.json','skill','BigSkill'),raw('npc_type'),raw('npc','NpcID Type HardModel',[1189]),view('tables.json','npc','NpcID Type HardModel',[1189])],methods:['jionChatPkServer','cancelChatPk']},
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
  consumableUse:{tests:['test/consumables.cjs','test/solo-battle.cjs','test/solo-client.cjs','test/tower-event-rewards.cjs','test/realm-dungeon-http.cjs','test/battle-revisions.cjs'],
    modules:['server/consumables.cjs','server/solo-battle.cjs','server/tower/battle.cjs','server/tower/state.cjs','server/battle/group-engine.cjs','server/battle-runtime.cjs','client/app/features/solo-battle.js','client/app/features/group-battle.js','client/app/features/tower.js'],tables:[
    raw('item','ID Type Effect Data1 Data2 SpecialData'),view('tables.json','item','ID Type Effect Data1 Data2 SpecialData'),
    raw('item','ID Name Description',[9607,9608]),raw('item','ID Type Effect Data1',[4745]),view('tables.json','item','ID Type Effect Data1',[4745]),view('skills-extra.json','text'),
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
  ordinaryTasks:{tests:['test/ordinary-tasks.cjs','test/task-snapshots.cjs','test/task-conditions.cjs','test/story-opening.cjs','test/role-entry-browser.cjs',
      'test/task-matrix.cjs','test/task-battles.cjs','test/story-routes.cjs'],
    modules:['server/ordinary-tasks.cjs','server/game.cjs','server/role-creation.cjs','client/app/features/role-entry.js',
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
  fixedFashionGifts:{tests:['test/fixed-fashion-gifts.cjs'],modules:['server/wardrobe.cjs','server/fixed-fashion-gifts.cjs',
    'server/gameplay-inventory.cjs','server/exchanges.cjs'],tables:[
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
  rogueLoot:{tests:['test/realm-nodes.cjs','test/rogue-loot.cjs','test/rogue-loot-client.cjs','test/rogue-pvp-outwit.cjs','test/rogue-silver.cjs','test/rogue-sky.cjs','test/rogue-exploration-browser.cjs','test/consumables.cjs','test/content-pairing.cjs',
      'test/rogue-hidden.cjs','test/rogue-merchant.cjs','test/rogue-odds.cjs','test/rogue-behavior.cjs','test/rogue-seasonal.cjs','test/rogue-drops.cjs','test/box-inventory.cjs','test/rogue-scout.cjs','test/rogue-evaluation.cjs'],
    modules:['client/app/features/role.js','server/rogue/loot.cjs','server/rogue/index.cjs','server/rogue/eligibility.cjs','server/rogue/state.cjs','server/rogue/battle.cjs','server/rogue/effects.cjs','server/rogue/commerce.cjs','server/rogue/consumables.cjs','server/exploration/role-template.cjs','server/exploration/config.cjs','server/exploration/treasure-content.cjs','server/exploration/consumable-content.cjs',
      'server/main.cjs','server/consumable-quantity.cjs','client/app/core/battle-envelopes.js','client/app/features/rogue-orders.js',
      'server/battle/skill-actions.cjs','client/app/features/special-battles.js','client/rules/rogue-books.js',
      'client/app/entry.js','client/app/systems.js',
      'server/rogue/hidden.cjs','server/rogue/odds.cjs','server/rogue/gather.cjs','server/rogue/seasonal.cjs','server/rogue/adventures.cjs','server/rogue/scout.cjs',
      'server/rogue/sky.cjs','server/rogue/progression.cjs','server/rogue/records.cjs','server/battle-runtime.cjs',
      'server/exploration/emotions.cjs','client/systems/content-contract.js','client/rules/rogue-silver.js','client/app/features/rogue-training.js','server/rogue/pvp.cjs','server/rogue/events.cjs','server/rogue/skills.cjs','server/rogue/store.cjs','server/grasp-policy.cjs','server/skill-knack-rules.cjs'],tables:[
    raw('Rogue_trunk','buff_rate disable'),raw('rogue_elite','ID sect unlock'),
    raw('basic_attribute','ID Data',[14]),raw('rogue_career','id ability item skin'),
    raw('rogue_item','id buff score',[422,423,424,425]),raw('rogue_talent','talent buff',[56,59]),
    view('skills-extra.json','text','',[6015422,6015453,6015497,6015498,6015499,6015500,6015573,6015624,6015630]),
    raw('rogue_gather','id floor drop'),raw('item','ID Type Effect Data1 Description equiplevel',[9569,9607,9608,10340,10341]),
    view('skills-extra.json','text','',[2304830,2304831,6001993,6002706,6002712,6003309,6003640,6003654,6003668,6003690,6003730,6003733,6004661,6004662]),
    raw('rogue_hidden','id trunk level npcid hidden back probability text',[1]),raw('rogue_point','id floor num group trunk unlock'),
    raw('rogue_adventure','id rate new_rate npc replay Ro_require'),raw('tasknew','TaskID TaskType Pre-Require ReceiveNpc Fight Type SpRequire CompletionEvent rogue_drop'),
    raw('Rogue_trunk','id type levelunlock maps npc weight fail choose choose2 valuables trigger reward adventureRate adventureNpc newAdventure replace'),
    raw('rogue_item','id name rare floor unlock invisible available buff value suit replace'),
    raw('rogue_store','id type item num price rate stage lvunlock'),view('systems.json','equip_up','item type num1 material1'),
    raw('item','ID EquipType WeaponType equiplevel Price Type'),raw('item','ID',[4001]),
    raw('rogue_book','id rare weight lvunlock skill skill_open season_unlock'),raw('skill','ID Type1 BigSkill Replace SpecialCast'),
    raw('skill_condition','usecondition'),raw('skill_quality'),raw('rogue_level','id season floor floorbuff map buff'),
    raw('buff','BuffID Effect DataN',[3922,3929,3931,4179,4183,4187]),
    raw('skill_Trick','ID Trick_use_skill Trick_des_group Trick_quality Trick_use_quality'),raw('rogue_item','id buff description',[22,23,24,25,28,59]),
    raw('skill','ID Type1 Cost',[2003]),view('skills-extra.json','text','',[6002913]),
    raw('skill','ID Type1 steal',[1982,1991]),raw('rogue_floorbuff','playerbuff enemybuff'),
    raw('rogue_talent','unlock'),raw('rogue_talent','talent buff',[51]),view('skills-extra.json','text'),values('constants.json',[513,514,515,547]),
  ],methods:['rogueGatherItems','rgUseItem','getUsedItemAward','rgChooseUsedItemAward','rogueRefreshValuables','rogueOutfitting','rogueInitDataOption','rgSycnWaitData','rogueEventOption','enterRoguePVEBattle','beginRoguePVEBattle','roguePveBattleResult','ChallengeRoguePVP','NewRoguePVPBattleResult',
    'startRogueExplore','rogueEnterFloor','rogueLeaveHideFloor','rogueFloorBuff','rogueAcceptTask','rgEquipWeapon','rogueBuyStore','rogueSellStore',
    'rogueStoreRefresh','rogueStoreTrunkEnd','rogueGoldStoreRefresh','rogueBuyGoldStore','rogueTianjieshiSellStore',
    'getRogueExchangeGoods','rogueExchangeGoods','rgEquipUpgrade','getRogueFinishTaskAward','lastTimeRogueExplore'],
  localMethods:['rogueRobStore'],
  validate(configs){
    const b=configs['battle-config.json'].tables;
    require('./rogue/odds.cjs').readOdds(configs['skills-extra.json'].text);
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
    for(const row of Object.values(b.rogue_book)){
      const shown=books.view(row,b.skill,b.rogue_book);
      if(shown!==row && (!b.skill[shown.skill[0]] || !b.skill_quality[shown.skill[0]]))
        throw Error('无量秘籍的替代武学缺少品质配置 '+row.id);
    }
    if (rule.trunk.join(',')!=='6,5,5' || rule.level.join(',')!=='2,12' || rule.probability!==100 ||
        rule.back!==1 || rule.hidden.join(',')!=='1,100' || hidden.length!==3 ||
        hidden.some(p=>p.floor!==1 || p.trunk.some(id=>b.Rogue_trunk[id]?.type!==7001)))
      throw Error('画中无相入口、天象或关卡需要复核');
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
  rogueSceneCrystals:{tests:['test/rogue-crystals.cjs','test/rogue-hidden.cjs','test/rogue-exploration-browser.cjs'],modules:['client/app/features/rogue-training.js','client/app/systems.js','server/rogue/hidden.cjs','server/rogue/state.cjs'],tables:[
    raw('rogue_level','id prepare floor'),raw('Rogue_trunk','id type maps levelunlock'),raw('map','ID Name'),
    raw('rogue_hidden','hidden text',[1]),raw('rogue_point','group trunk'),
    view('skills-extra.json','text','',[332,682,6004386]),
    raw('npc','NpcID NpcName Type',[16073,16316]),view('skills-extra.json','text','',[1206073,1206316,4675,6003684,6003685]),
  ],methods:[]},
  rogueStartingBooks:{tests:['test/release-201-services.cjs','test/rogue-loot.cjs','test/rogue-careers.cjs','test/rogue-starting-inner.cjs'],modules:['server/rogue/index.cjs','server/rogue/starting-books.cjs','server/rogue/state.cjs','server/rogue/progression.cjs','server/exploration/config.cjs','server/exploration/role-template.cjs','server/rogue/skills.cjs'],tables:[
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
  inventoryBoxes:{tests:['test/box-inventory.cjs','test/ice-bed-browser.cjs','test/role-config.cjs','test/verified-gifts.cjs'],
    modules:['server/gems.cjs','server/consumable-quantity.cjs','server/consumables.cjs','server/game.cjs','client/app/features/role.js'],
    tables:[view('tables.json','item','ID Type Effect Data1 quality'),raw('gemgenerate','attribute1 attribute2 attribute3'),raw('gemattribute','attribute value'),raw('npc','Type Dialog',[2022,2023]),
      view('tables.json','drop','Item1 probability1 Item2 probability2 Item3 probability3',[3060,3061,3062]),raw('drop','ID Item1 probability1',[3060,3061,3062])],
    methods:['getUsedItemAward','chooseUsedItemAward','gemChooseUsedItemAward','useItem']},
  iceBed:{tests:['test/ice-bed.cjs','test/ice-bed-browser.cjs','test/onhook.cjs','test/training-consumables.cjs','test/scene-catalog.cjs'],
    modules:['server/gameplay.cjs','server/store.cjs','server/storage.cjs','server/systems.cjs','server/training-rules.cjs','client/app/features/online.js'],
    tables:[raw('bedlevel','level capacity conditions price name description'),raw('house','mapid mapid_real')],
    methods:['upgradeBed','BeginTraining','BeginMeditation','EndTraining','EndMeditation']},
  shengyuanHell:{
    tests:['test/shengyuan-hell.cjs','test/shengyuan-hell-browser.cjs','test/shengyuan-hell-balance.cjs','test/team-through.cjs',
      'test/realms-dungeon.cjs','test/realm-dungeon-http.cjs','test/content-network.cjs','test/content-pairing.cjs',
      'test/ordinary-tasks.cjs','test/task-routes.cjs','test/scene-interactions.cjs','test/dungeon-through.cjs'],
    modules:['client/rules/shengyuan-hell.js','client/rules/cycle-data.js','client/app/entry.js','client/app/systems.js',
      'client/app/core/network.js','client/app/features/shengyuan-hell.js','client/app/features/scenes.js',
      'client/app/features/team.js','client/systems/content-contract.js','server/shengyuan-hell.cjs',
      'server/martial-evaluation.cjs','server/websocket.cjs','server/teams.cjs','server/online-chat.cjs',
      'server/tianji-locks.cjs','server/five-elements.cjs','server/battle/group-protocol.cjs',
      'server/battle/group-engine.cjs','server/battle/group-phases.cjs','server/battle/group-victory.cjs',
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
      raw('item','ID EquipType WeaponType Effect',[1542,2042,2142,2242,2342,2442,2542,8204,8193,8194,8195,8196,8197,8198]),
      raw('item','ID Data1',[10317,10319,10320,10323]),
      raw('skill','ID Type BigSkill',[1083,1087,1402,1110,1117,1124,2418]),
      raw('skill','ID Cost CD',[1126,1130,1337,1408,1887,1931,1992,1993,1994,2420,2744,2746]),
      raw('skill_Trick','ID Trick_quality Trick_use_skill',[11421,11426,11431,12335,12340,12345]),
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
      const ids=new Set([13018,13019,13035,13036,13037,13066]);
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
  dungeonPlay:{tests:['test/dungeon-through.cjs','test/team-through.cjs','test/scene-interactions.cjs','test/scene-catalog.cjs','test/realm-dungeon-http.cjs','test/group-result-browser.cjs'],
    modules:['server/instances.cjs','server/teams.cjs','server/solo-battle.cjs','server/battle/group-engine.cjs',
      'server/battle/group-phases.cjs','server/battle/group-victory.cjs','server/shadow-valley.cjs','server/pillar-gears.cjs',
      'server/tianji-locks.cjs','server/five-elements.cjs','server/bagua.cjs'],
    tables:[raw('fuben','ID ChallengeTimes Spawn Unlock exp'),raw('fubennpc','fubenID Level total'),raw('fubennpcdrop'),
      raw('copyconstant','id type item entrance'),raw('checkpoint','ID npc num'),raw('gear','id type map parameter replace'),
      raw('elite_npc','id fuben npc gear_id appearcondition map'),raw('fightarray','array_a array_b'),raw('npc','NpcID fightarray'),
      raw('statuegear','id npcid random_group'),raw('insbox','locate map reset num drop'),raw('Tianjilock','id gearID Keyhole times'),
      raw('Tianjilockevent'),raw('element_way'),raw('element_map'),raw('eightdiagrams'),raw('copycollection')],
    methods:['getCopyData','EneterCopy','LeaveCopy','sweepCopy','enterMulitiNpcBattle','mulitiNpcBattleResult'],
    localMethods:['localGroupBegin','localGroupAction','localGroupAdvance','localGroupReward']},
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
  battleAnimation:{tests:['test/serious-animation.cjs','test/group-defense.cjs','test/group-animation-browser.cjs','test/group-revisions-client.cjs'],
    modules:['server/battle/group-cast.cjs','server/battle/group-records.cjs','server/battle/group-engine.cjs',
      'client/app/features/animation.js','client/app/features/serious-animation.js','client/app/features/actors.js','client/app/features/group-battle.js',
      'client/app/features/group-dialogue.js','client/systems/content-contract.js'],tables:[
    raw('feat','ID Move ActId AtkAct MoveEffect AtkEffect NoHurt MTargetType'),raw('buff','Effect DataN',[3840]),raw('npc','plotAI'),raw('showai','id type battletype dialogetype condition interval data multidata'),
    raw('ActconfigNew','ID BaseID weaponFightType'),raw('actconfig','s h atk hit'),raw('skill','ID act Type Type1 steal'),raw('buff','withbuff'),raw('item','ID EquipType WeaponType weaponFightType weaponFightSkin'),raw('weaponskin','WeaponType weaponFightSkin'),
  ],methods:[]},
  battleRecovery:{tests:['test/solo-client.cjs','test/solo-battle.cjs','test/fixed-resource-gifts-client.cjs','test/tower-event-rewards.cjs','test/realm-dungeon-http.cjs'],modules:['server/consumables.cjs','client/app/features/battle-vitals.js','client/app/features/item-use.js','client/app/features/solo-battle.js','client/app/features/group-battle.js','client/app/features/tower.js'],tables:[
    raw('item','ID Type Effect Data1',[4745]),view('tables.json','item','ID Type Effect Data1',[4745])
  ],methods:['useItem','CheckBattleResult','TowerBattleResult']},
  soloBattle:{tests:['test/solo-state.cjs','test/solo-replay.cjs','test/solo-client.cjs','test/solo-battle.cjs','test/ordinary-tasks.cjs','test/battle-skill-actions.cjs'],modules:['server/solo-replay.cjs','server/battle/skill-actions.cjs','server/player-ai.cjs'],tables:[
    raw('npc'),raw('skill'),raw('skill_condition'),raw('item','ID Type Effect combat_type fightlimit fightcold'),
    raw('buff'),raw('Friend'),raw('drop'),raw('circle_story'),
    view('tables.json','npc'),view('tables.json','item'),view('tables.json','drop'),
  ],methods:['ReqSelfBattleInfo','CheckBattleResult','useItem']},
  towerGuards:{
    tests:['test/tower-guards.cjs','test/tower-through.cjs','test/tower-group-browser.cjs','test/battle-revisions.cjs','test/group-revisions-client.cjs','test/special-battles-client.cjs','test/tower-event-rewards.cjs','test/progression-rounds.cjs'],
    modules:['server/tower/state.cjs','server/tower/battle.cjs','server/tower/multiplayer.cjs','server/tower/stamina.cjs','server/tower/index.cjs',
      'server/battle-runtime.cjs','server/battle/group-engine.cjs','server/battle/group-rooms.cjs','server/battle/group-round.cjs','server/battle/group-summons.cjs',
      'server/normal-multiplayer.cjs','server/npc-data.cjs','server/progression.cjs','client/rules/cycle-data.js','client/app/features/tower.js',
      'client/app/features/special-battles.js','client/app/features/group-battle.js','client/systems/content-contract.js'],
    tables:[raw('lh_level','floor type bosslevel monster boss dust'),raw('level','Level HP MP exp SkillEvaluate'),raw('constant','Date',[88]),values('constants.json',[88]),
      raw('npc','NpcID Type bili shenfa gengu wuxing AttributeType jineng qinggong neigong HardModel fightarray meridians'),
      raw('npc_type','Type bili shenfa gengu wuxing Hp Mp Attack Hit Miss Defence Hold'),raw('Attribute_conversion','relation',['hp']),
      raw('fightarray','id type array_a array_b'),view('skills-extra.json','text')],
    methods:['chanllengeTower','enterPVEBattle','TowerBattleResult','reviveMulti','getTeamFighterInfo','getTeamSkill'],
    localMethods:['enterTowerGroupBattle','localGroupAction','localGroupState','localTowerGroupResult'],
  },
  towerEventRewards:{tests:['test/tower-event-rewards.cjs'],tables:[
    raw('lh_event','id type parameter reward'),raw('lh_panda','id event'),raw('lh_pavilion','id type reward'),raw('drop'),view('tables.json','drop'),
  ],methods:['getEventAward','choosePandaEvent','chooseSecretEvent','enterPVEBattle','beginPVEBattle','TowerBattleResult']},
  craftingEvidence:{tests:['test/crafting-evidence.cjs'],tables:[
    raw('formula','id type item time price results material1 num1 material2 num2 material3 num3 material4 num4 material5 num5 material6 num6'),raw('drop'),view('tables.json','drop'),
  ],methods:['beginMake','beginMakeMedicine','endMake','endMakeMedicine']},
  activitySchedule:{tests:['test/activity-schedule.cjs','test/activities-client.cjs','test/skill-skins.cjs','test/inner-fusion-admin-browser.cjs','test/activity-calendar-browser.cjs'],modules:[
    'server/activity-schedule.cjs','server/activities.cjs','server/sign-in.cjs','server/spring-activity.cjs','server/skill-skins.cjs',
    'server/exchanges.cjs','server/activity-exchange.cjs','server/torch-activity.cjs','server/bookmark-activity.cjs',
    'server/bookshop.cjs','admin/modules.js','admin/modules.html','client/app/features/activities.js',
    'client/app/features/activity-weather.js','client/app/systems.js','client/app/core/runtime.js','server/main.cjs'],tables:[
    raw('gametime','id begintime endtime weather1 weather2 weather3 weather4 weather5 weather6 weather7 weather8 weather9 weather10 festival1 festival2 festival3 festival4 festival5 festival6 festival7 festival8 festival9 festival10'),raw('weather','id time'),raw('map','ID area weather'),
    raw('active','id name begintime endtime'),raw('active','id name begintime endtime',[72]),raw('active_order','id number active name'),
    raw('active_signup','id reward1'),raw('constant','Date',[436,437]),raw('constant_reward','ID reward',[1,2]),
    raw('challenge_reward','id challenge reward'),raw('firework_exchange','id type limit item cost'),
    raw('torch_task','id type require reward'),raw('torch_altar','id cost type reward'),
    raw('bookmark_task','id condition reward'),raw('bookmark_reward','id type limit item cost'),raw('active','id endtime activeendtime',[82]),
    raw('exchange','id type type1 item num cost limittype limit begintime endtime npc order judgment'),view('tables.json','item'),
    raw('item'),view('skills-extra.json','text')
  ],methods:['getSpringSevenDayData','springSevenDaysAwards','receiveSpringAccReward','getSpringCelebrateData','putSpringSpark',
    'lightSpringSpark','getSpringChallengeData','receiveSpringChallenge','getSpringExchangeShop','exchangeSpringShop',
    'getTorchData','torchTaskComplete','torchAltar','getBookmarkData','getBookmarkTaskAwards','getBookmarkExchangeShop',
    'exchangeBookmarkShop','getChangeShop','getItemData','exchangeItem']},
  lotteryRebate:{tests:['test/lottery-rebate.cjs','test/activity-board-browser.cjs'],modules:['server/lottery-rebate.cjs','server/bookshop.cjs','server/activities.cjs','client/app/features/activities.js','client/app/features/lottery-rebate.js','client/app/features/services.js'],
    tables:[raw('active','id begintime endtime',[65]),raw('lottery_active_reward','id times reward'),raw('item','ID',[9191])],
    methods:['getLotteryActiveRewardData','receiveLotteryActiveReward','getKnackLottery','knackLottery']},
  spreadFirePack:{tests:['test/spread-fire-pack.cjs'],modules:['server/spread-fire-pack.cjs','server/activities.cjs','server/store.cjs','client/app/features/activities.js'],
    tables:[raw('active','id begintime endtime',[80]),raw('active_order','id number active',[18]),
      raw('trans_gift','id page unlock cost item pic'),raw('item'),view('tables.json','item','EquipType')],
    methods:['getTransGift','buyTransGift']},
  springSword:{tests:['test/spring-sword.cjs'],modules:['server/spring-sword.cjs','server/accounts.cjs','server/bookshop.cjs','server/rogue/records.cjs','server/store.cjs','server/activities.cjs','client/app/features/spring-sword.js','client/app/systems.js'],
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
  signIn:{tests:['test/sign-in.cjs','test/activities-client.cjs'],tables:[
    raw('active','type begintime endtime',[19]),raw('SignIn','id icon main vice'),raw('active_order','id number active'),raw('item'),
  ],methods:['GetSevenDaysData','SevenDaysAwards','getAllActivity','getActivityCounts'],
    validate:configs=>require('./sign-in.cjs').definition(configs['battle-config.json'].tables)},
}};
