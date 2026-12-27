const store = require("../store.cjs"),
  R = require("./state.cjs"),
  battle = require("./battle.cjs"),
  pveResume = require("./pve-resume.cjs"),
  { B } = R;
const {careerOptions} = require('../exploration/config.cjs');
const market=require('./store.cjs');
const seasonal=require('./seasonal.cjs');
const {integer}=require('../consumable-quantity.cjs');
const pageChoices=new Set(['rogueOutfitting','rogueRefreshValuables','rogueEventOption','rogueFloorBuff',
  'rogueEnterFloor','rogueLeaveHideFloor']);
const names = new Set([
  ...market.methods,
  'getUsedItemAward','rgChooseUsedItemAward',
  ...require("./commerce.cjs").names,
  "getRogueData",
  "startRogueExplore",
  "lastTimeRogueExplore",
  "endRogueExplore",
  "temporarilyRogue",
  "rogueInitDataOption",
  "rogueStartTurnRefresh",
  "rgSycnWaitData",
  "rogueEnterFloor",
  "rogueLeaveHideFloor",
  "enterRoguePVEBattle",
  "beginRoguePVEBattle",
  "roguePveBattleResult",
  "rogueEventOption",
  "rgEquipWeapon",
  "rgEquipSkill",
  "rgUseItem",
  "rgChangeSkillKnack",
  "rogueFloorBuff",
  "rogueOutfitting",
  "rogueRefreshValuables",
  "rogueGatherItems",
  "rogueAcceptTask",
  "getRogueFinishTaskAward",
  "ChallengeRoguePVP",
  "NewRoguePVPBattleResult",
  "rgLookOther",
  "rogueFindFriendByID",
]);
function eligibleCareers(run, candidates) {
  const talents = run.role.talentMap?.data;
  return careerOptions(candidates).filter(id => {
    const unlock = B.rogue_career[id].unlock;
    return unlock.length === 0 || (unlock[0] === 2 && talents?.[unlock[1]] > 0);
  });
}
function restoreCareerOptions(run) {
  if (run.initState !== 2 || !Array.isArray(run.initData) ||
      !run.initData.every(id => Number.isInteger(id) && B.rogue_career[id]) ||
      !run.role?.talentMap?.data || typeof run.role.talentMap.data !== 'object' || Array.isArray(run.role.talentMap.data)) return null;
  let choices = eligibleCareers(run, run.initData);
  if (run.initData.length && !choices.length)
    choices = careerOptions().filter(id => B.rogue_career[id].unlock.length === 0);
  if (choices.length === run.initData.length && choices.every((id,index) => id === run.initData[index])) return false;
  run.initData = choices;
  return true;
}
// The native history screen immediately starts any unpassed event with fs=1.
// Return interrupted trials to the same NPC, with no victory or loss transaction.
function resetTrial(td) {
  td.fs = 0;
  td.eI = -1;
  td.lootKey = require('node:crypto').randomUUID();
}
function reopenTrial(run, records) {
  const {td,ps} = run.mapData;
  if (run.isHide || run.pveResume || td.fs !== 1 || !Number.isInteger(td.eI) ||
      ps.includes(td.pId) || !Array.isArray(run.pendingEvent) || run.pendingEvent.length !== 1) return false;
  const node = R.trunk(run), reward = run.pendingEvent[0];
  // Only discard a known, unclaimed 13&6,n choice. Other events, broken
  // ledgers and unknown versions of the choice program stay untouched.
  if (!records.isTrial(node) || !node.npc.includes(td.n) || !Array.isArray(reward) ||
      reward.length !== 2 || reward[0] !== 6 || !Number.isSafeInteger(reward[1]) ||
      node.trigger.split('|')[td.eI] !== '13&6,' + reward[1]) return false;
  delete run.pendingEvent;
  resetTrial(td);
  return true;
}
function rpc(method, p = {}) {
  const marked=data=>({localSpecialBattleID:p.localSpecialBattleID,localSpecialBattleRequestID:p.localSpecialBattleRequestID,...data});
  const records = require("./records.cjs");
  const recordResponse = records.rpc(method,p);
  if (recordResponse) return recordResponse;
  const progression = require("./progression.cjs").rpc(method, p);
  if (progression) return progression;
  if (!names.has(method)) return null;
  if (method==='getUsedItemAward' && !seasonal.isBox(p.itemID)) return null;
  const r = store.get(),
    run = r.rogueRun,
    id = store.roleID();
  if (method === "getRogueData")
    return {
      eRet: 1,
      ...require('./honor.cjs').restoreTutorial(store,r),
      levelId: run?.levelId || 1,
      floor: run?.mapData.f || 0,
      pointId: run?.mapData.td.pId || 0,
      enterCount: records.quota(r),
      unlockLevelIds: Object.values(B.rogue_level).filter(row=>row.locked===0).map(row=>row.id),
      isRecord: run ? 1 : 0,
      buyAwardsCount: 0,
      isTalentUpLv: require('./progression.cjs').canUpgrade(store.get()),
      rgSeason: require("./progression.cjs").season,
      rgTXId: run ? run.rgTXId ?? 0 : require('./sky.cjs').current(),
      endTime: require('./honor.cjs').calendar(Date.now()).quarterEnd,
    };
  if (method === "startRogueExplore") {
    const level = Number(p.levelId), now = Date.now();
    const levelConfig = B.rogue_level[level];
    if (levelConfig?.locked !== 0) return { eRet: 0 };
    if (run) return { eRet: 0, message: "请先继续或结束当前探索" };
    const freeEntry = Number(levelConfig.times) === 0;
    if (!freeEntry && !records.quota(r,now))
      return { eRet: 0, message: "本周挑战次数已用尽" };
    store.update((r) => {
      if (!freeEntry) records.consume(r,now);
      r.rogueRun = R.create(r, level);
    });
    battle.battles.delete(id);
    return R.payload(store.get().rogueRun);
  }
  if (!run) return ['beginRoguePVEBattle','roguePveBattleResult','NewRoguePVPBattleResult'].includes(method)
    ? battle.rejected(p) : marked({ eRet: 0, message: "请先开始无量天机探索" });
  const use=method==='rgUseItem'||method==='getUsedItemAward'||method==='rgChooseUsedItemAward';
  // A process restart may leave a provisional turn without a live manager.
  // Keep late map writes off that draft until history has restored it.
  const cached = battle.battles.get(id);
  const fight = cached?.failedTurnID ? undefined : cached;
  const locked = () => fight ? battle.isCurrent(fight) && !fight.settled : !!pveResume.pending(run,id);
  if (use || method === 'rogueGatherItems') {
    if (locked()) return {eRet:0,message:fight?'请先完成战斗结算':'请先重新进入无量天机'};
    if (use && (!p.localRogueItemKey || p.localRogueItemKey!==run.mapData.td.itemKey))
      return {eRet:0,message:'行囊已更新，请重新查看'};
    if (method==='getUsedItemAward') return {...seasonal.box(method,p,run),localRogueItemKey:p.localRogueItemKey};
    if (method === 'rgUseItem') return require('./consumables.cjs').rpc(method,p);
    // Reject stale clicks before opening a write transaction. A replay must
    // not advance the role revision, even when this was the last pickup.
    if (!use && !require('./gather.cjs').valid(run,p)) return {eRet:0,message:"散落物已更新"};
  }
  if (
    (require("./commerce.cjs").names.has(method) ||
      market.methods.has(method) ||
      ["rogueEnterFloor", "rogueLeaveHideFloor",
       "rogueEventOption", "rogueFloorBuff", "rogueOutfitting", "rogueRefreshValuables",
       "rogueAcceptTask", "getRogueFinishTaskAward",
       "rgEquipWeapon", "rgEquipSkill", "rgChangeSkillKnack"].includes(method)) &&
    locked()
  )
    return { eRet: 0, message: "请先结束当前战斗" };
  const stone=require('./commerce.cjs').stoneMethods.has(method);
  if (method==='getRogueExchangeGoods') {
    const offer=require('./commerce.cjs').rpc(method,p,run);
    return offer.eRet===1 ? {...offer,localRogueItemKey:run.mapData.td.itemKey,localStoneType:integer(p.type)} : offer;
  }
  if (method === "lastTimeRogueExplore") {
    // Reconnection returns to the map. A fatal turn can precede the result
    // by a whole animation. Roll back an unsubmitted fight even in that gap.
    // Keep verified results retryable if their settlement write failed.
    const restored = pveResume.restore(run,id,fight);
    const interrupted = restored || (fight && !fight.settled && !fight.settlementPending &&
      !fight.replayed && battle.isCurrent(fight));
    const changed = R.prepare(run,r), books = R.migrateStartingBooks(run,r), careers = restoreCareerOptions(run);
    // A restart (or switching after selecting a reward but before the
    // opening reply) can leave the choice without any in-memory fight.
    const trial = (!fight || interrupted || fight.settled) && reopenTrial(run,records);
    if (interrupted || trial) run.mapData.td.itemKey = require('node:crypto').randomUUID();
    // payload projects treasure gains onto the response. Keep the stored
    // role independent of this view, including in memory after a write.
    if (changed || books || careers || interrupted || trial) store.update(r => r.rogueRun = structuredClone(run));
    const response = R.payload(run);
    if (interrupted) {
      battle.battles.delete(id);
      if (fight?.pvp) response.localAbandonedDuelID = fight.localSpecialBattleID;
      else response.localAbandonedPveID = restored || fight.localSpecialBattleID;
    }
    return response;
  }
  // The original client sends this acknowledgement after character creation.
  // Career and equipment vitals already belong to their server transaction.
  if (method==='rgSycnWaitData') return {...R.current(run),note:{rogueCh:R.delta(run)}};
  const starting = method === "ChallengeRoguePVP" || method === "enterRoguePVEBattle";
  if (starting && p.localRogueItemKey !== undefined && p.localRogueItemKey !== run.mapData.td.itemKey)
    return marked({eRet:0,message:'行囊已更新，请重新挑战'});
  // A queued start must not replace an orphaned draft before history can
  // restore it, or discard a verified result that is waiting for a retry.
  if (starting && !fight && locked() && cached?.failedTurnID !== run.pveResume.id)
    return marked({eRet:0,message:'请先重新进入无量天机'});
  if ((starting || method === 'temporarilyRogue') && fight?.settlementPending && locked())
    return marked({eRet:0,message:'请先完成战斗结算'});
  if (method === "ChallengeRoguePVP") return marked(battle.beginPvp(id, run,p));
  if (method === "rgLookOther") {
    if (R.trunk(run)?.type !== 6001) return {eRet:0};
    const opponent = require("./pvp.cjs").opponent(id, run);
    return {eRet:1,...require("../battle-runtime.cjs").snapshot(opponent)};
  }
  if (method === "rogueFindFriendByID") {
    if (R.trunk(run)?.type !== 6001) return {eRet:0};
    const P=require("./pvp.cjs");
    return {eRet:1,roleInfo:P.appearance(P.opponent(id,run))};
  }
  if (method === "temporarilyRogue") {battle.battles.delete(id);return { eRet: 1 };}
  if (method === "endRogueExplore") {
    // The original model skips the result screen for an empty endData.
    // Leaving during setup is a zero, even for levels with starter gifts.
    const endData = R.endData(run);
    let awards;
    store.update((r) => {
      awards = records.save(r, run, endData);
      delete r.rogueRun;
    });
    battle.battles.delete(id);
    return { eRet: 1, endData,...awards,delTaskIds:[...(run.quests?.accepted||[]),...Object.keys(run.quests?.finished||{}).map(Number)] };
  }
  if (method === "enterRoguePVEBattle") {
    const npcID=integer(p.npcID);
    if(!(npcID>0))return marked({eRet:0});
    const quest=require('./adventures.cjs').battleTask(run,npcID);
    if(quest && integer(p.outwitSkill)===1991)
      return marked({eRet:0,message:'奇遇战斗无法使用探云手'});
    if(quest){const result=battle.begin(id,run,npcID,0,p.localSpecialBattleRequestID);if(result.eRet===1)battle.battles.get(id).questTaskID=quest.TaskID;return marked(result);}
    // RogueCrossStartUI can use an NPC fallback on a non-duel map. On a
    // live duel its scene NPC must never replace the matched opponent.
    if (run.mapData.isPvP && R.trunk(run)?.type===6001)
      return marked({eRet:0,message:'请从玩家对决入口挑战当前对手'});
    return npcID === run.mapData.td.n &&
      run.mapData.td.fs &&
      !run.mapData.ps.includes(run.mapData.td.pId)
      ? marked(battle.begin(id, run, npcID, p.outwitSkill,p.localSpecialBattleRequestID))
      : marked({ eRet: 0 });
  }
  if (method === "beginRoguePVEBattle") return marked(battle.action(id, p));
  if (method === "roguePveBattleResult" || method === "NewRoguePVPBattleResult") {
    const f = battle.battles.get(id);
    if(!battle.matches(f,p))return battle.rejected(p);
    const duel=method==="NewRoguePVPBattleResult";
    if (duel!==Boolean(f.pvp) || f.settled) return marked({eRet:0});
    if (duel) {
      const result=battle.replayPvp(id,p);
      if (result.eRet!==1) return marked(result);
    } else if (f.npcID!==integer(p.npcID)) return marked({eRet:0});
    if (!f.bs.over) return marked({eRet:0});
    const liveFight = f;
    liveFight.settlementPending = true;
    const win =
      !f.bs.esced && String(f.bs.finTarget) === String(f.bs.entityA.battleID);
    const turn=f.bs.turn+1, response = { eRet: 1,localSpecialBattleID:f.localSpecialBattleID, npcID: f.npcID, win };
    store.update((r) => {
      // Settle a draft so a failed reward or WAL write leaves this fight retryable.
      const f = {...liveFight,run:structuredClone(liveFight.run)};
      r.rogueRun = f.run;
      Object.assign(response, R.current(f.run));
      if(f.questTaskID){const q=require('./adventures.cjs').state(f.run);if(win)q.won=[...new Set([...q.won,f.npcID])];else f.run.role.baseValueAy.splice(27,3,...f.startVitals);response.note={rogueCh:R.delta(f.run)};return;}
      const node = R.trunk(f.run);
      // A cleared merchant is hidden by RogueNpc.updateBoxState. Keep the
      // free shelf accessible until the native "leave" option completes it.
      const looting = win && node?.type===5001 && f.run.robbery;
      if (win) {
        if(!f.pvp&&f.run.isHide&&node?.type===7001&&node.npc.includes(f.npcID))
          require('../achievements.cjs').recordPaintingWin(r,f.npcID);
        records.restoreFights(f.run);
        if (!f.run.isHide && records.isStrongEnemy(node)) f.run.fightCount++;
        const {rewardTreasure2}=require("./effects.cjs").upgrade(f.run,f.bs);
        if(rewardTreasure2)response.rewardTreasure2=rewardTreasure2;
        Object.assign(response, require("./events.cjs").afterWin(f.run));
        if (!looting) response.rewardArray = {
          ...response.rewardArray,
          ...R.complete(f.run,{turn,enemyRole:f.pvp?f.enemyRole:null},response),
        };
        // Credit the verified theft on victory without adding it to the drop popup.
        const commerce=require('./commerce.cjs');
        const stolen=require('../../client/rules/rogue-silver.js').pendingTheft(f.bs.entityA);
        if (stolen) commerce.changeCoins(f.run,stolen);
        commerce.adjustVitals(liveFight.run.role,f.run.role);
      }
      // Project the final inventory after growth and event rewards. A removed
      // tier needs an explicit zero even when there is no popup.
      const trch={...f.run.role.treasure};
      for(const id of Object.keys(liveFight.run.role.treasure))if(!Object.hasOwn(trch,id))trch[id]=0;
      // A drop can carry an intermediate balance from before the theft was paid.
      const delta=R.delta(f.run);
      response.note = {rogueCh: {...delta, ...response.note?.rogueCh, trch, eco:delta.eco}};
      const last =
        win && !f.run.isHide && node?.type===4001 &&
        !Object.values(f.run.mapData.md)
          .flat()
          .some((o) =>
            B.rogue_point[Object.keys(o)[0]].unlock.includes(
              f.run.mapData.td.pId,
            ),
          ) &&
        f.run.mapData.f === B.rogue_level[f.run.levelId].floor;
      if (!win && f.run.levelId === 1 && [1001,4001].includes(node?.type)) {
        f.run.role.baseValueAy.splice(27,3,...f.startVitals);
        response.tutorialRetry = true;
        response.note.rogueCh = R.delta(f.run);
        return;
      }
      const optionalFailure = !win && (node?.fail > 0 && node.fail < 100 || node?.type === 7001);
      if (optionalFailure) {
        const b = f.run.role.baseValueAy, before = f.startVitals;
        const painting = f.run.isHide && node.type===7001;
        if (painting) {
          // The scroll's fail value is the percentage of starting HP retained.
          b[27] = Math.floor(before[0] * node.fail / 100);
          b[29] = f.bs.entityA.mp.remaining;
        } else {
          b[27] = Math.max(1, Math.floor(before[0] * (1 - (node.fail || 10) / 100)));
          b[29] = before[2];
        }
        b[28] = before[1];
        delete f.run.pendingEvent;
        if (f.run.robbery && node?.type===5001) {
          delete f.run.robbery;
          response.robberyRetry = true;
          f.run.mapData.td.shopKey = require('node:crypto').randomUUID();
        } else if (painting) {
          response.hiddenRetry=true;
        } else if (records.isTrial(node)) {
          // Trial choices remain open until a victory or an explicit refusal.
          // Discard the losing choice and invalidate actions from that fight.
          resetTrial(f.run.mapData.td);
        } else R.pass(f.run,response);
        f.run.mapData.td.fs = 0;
        response.optionalFailure = true;
        response.note.rogueCh = R.delta(f.run);
      }
      if ((!win && !optionalFailure) || last) {
        response.endData = R.endData(f.run, win, f.npcID, turn);
        Object.assign(response,records.save(r, f.run, response.endData));
        delete r.rogueRun;
      }
    });
    liveFight.settled = true;
    delete liveFight.settlementPending;
    return response;
  }
  if(method==='rgChangeSkillKnack'&&!require('../skill-knack-rules.cjs').validateSlots(run.role,Number(p.skillId),p.knackIds,{partial:true}))
    return {eRet:0,message:'尚未取得对应口诀或品质不足'};
  // These native panels send only a zero-based index. A delayed choice must
  // never select the same index on the next floor or pay for a different event.
  const choosing=pageChoices.has(method);
  if (choosing && (typeof p.localLootKey!=='string' || !p.localLootKey ||
      p.localLootKey!==run.mapData.td.lootKey)) return {eRet:0,message:'当前选择已更新，请重新查看'};
  let response;
  const rejectOrder = new Error('invalid exploration request');
  function applyRequest(r) {
    const s = r.rogueRun,
      role = s.role,
      b = role.baseValueAy;
    response = R.current(s);
    if (market.methods.has(method)) {
      response=market.trade(method,p,r);
      if (response.eRet!==1) throw rejectOrder;
      response.localShopKey=s.mapData.td.shopKey;
      s.mapData.td.shopKey=require('node:crypto').randomUUID();
    } else switch (method) {
      case 'rgChooseUsedItemAward':
        response=seasonal.box(method,p,s);
        if (response.eRet!==1) throw rejectOrder;
        response.localRogueItemKey=s.mapData.td.itemKey;
        s.mapData.td.itemKey=require('node:crypto').randomUUID();
        break;
      case "rogueInitDataOption": {
        const previousVersion = s.startingBooksVersion;
        const migrated = R.migrateStartingBooks(s,r);
        if (migrated === null) { response = {eRet:5}; break; }
        if (migrated && previousVersion !== s.startingBooksVersion) {
          response = {eRet:4, message:'初始第四门已按天赋修正，请重新进入无量选择；未消耗刷新次数'};
          break;
        }
        if (Number(p.type) !== s.initState) {
          response = { eRet: 4 };
          break;
        }
        if (s.initState === 1) {
          const option = s.initData[Number(p.optionId)];
          if (!option) {
            response = { eRet: 5 };
            break;
          }
          const skch = {};
          for (const book of option.slice(1))
            Object.assign(skch, R.learn(s, book));
          const weapon = option[0];
          if (weapon) {
            role.PlayerEquip[weapon] = [1, 1, 0];
            role.equipments[1] = weapon;
          }
          for (const book of option.slice(1)) {
            const main = require('./skills.cjs').current(role,B.rogue_book[book].skill[0]),
              type = B.skill[main].Type;
            role.WeapToSkill[type] = main;
          }
          s.initState = 2;
          s.initData = eligibleCareers(s);
          response = {
            ...response,
            equipObj: role.PlayerEquip,
            equipments: role.equipments,
            booksObj: role.books,
            WeapToSkill: role.WeapToSkill,
            note: { rogueCh: { skch, skrl: role.skillGrasp.skillGrasp } },
          };
        } else {
          const career = Number(p.optionId);
          if (restoreCareerOptions(s) === null || !s.initData.includes(career)) {
            response = { eRet: 6 };
            break;
          }
          const careerEquipment=R.career(s, career);
          s.initState = 3;
          s.initData = [];
          s.placeId = career;
          if (role.talentMap.initialLoot > 0) {
            const choices = [];
            for (let i=0;i<3;i++) { const x=R.loot(s,1,[],choices); if (x!==null) choices.push(x); }
            if (choices.length) s.mapData.td.zd.push(choices);
          }
          response.placeId = career;
          response.equipObj = role.PlayerEquip;
          response.equipments = role.equipments;
          response.note = {
            rogueCh: {
              attrch: {
                career: b[50],
                armStrong: b[7],
                shenFa: b[8],
                bone: b[9],
                savvy: b[10],
                hpbase: b[11],
                mpbase: b[12],
                hitChBase: b[13],
                dodgeBase: b[14],
                atkBase: b[15],
                defenseBase: b[16],
                luck: b[17],
                exp: b[18],
                appearBase: b[21],
                school: b[23],
                ageBase: b[20],
                escapeChBase: b[19],
                hungerBase: b[24],
                thirstBase: b[25],
                nsResistBase: b[26],
                curhp: b[27],
                hplmt: b[28],
                curmp: b[29],
              },
              ...(careerEquipment?{eqch:careerEquipment}:{}),
              ivch: role.itemObj,
              trch: role.treasure,
              eco: { coins: b[35] },
            },
          };
        }
        response.initState = s.initState;
        response.initData = s.initData;
        break;
      }
      case "rogueStartTurnRefresh":
        if (s.initState !== 1) {
          response = { eRet: 0 };
          break;
        }
        if (!R.validStartingOptions(s)) {
          response = {eRet:5, message:"无法识别当前初始武学选项"};
          break;
        }
        if (!(s.startBookNum > 0)) {
          response = { eRet: 0, message: "初始武学刷新次数已用尽" };
          break;
        }
        s.startBookNum--;
        s.initData = R.options(r, role.talentMap.secretNum, undefined, s.rgTXId);
        s.startingBooksVersion = 2;
        response.initData = s.initData;
        response.startBookNum = s.startBookNum;
        break;
      case "rogueRefreshValuables": {
        const old = s.mapData.td.zd[0];
        if (!old?.length) {
          response = { eRet: 0, message: "当前没有待选战利品" };
          break;
        }
        const {513:unitCost,547:ticket} = require("../config/constants.json");
        const refreshes=s.lootRefreshes===undefined?0:s.lootRefreshes;
        const tickets=Object.hasOwn(r.itemObj,ticket)?r.itemObj[ticket]:0;
        if (![s.freeRefreshNum,refreshes,tickets].every(n=>Number.isSafeInteger(n)&&n>=0) ||
            !Number.isSafeInteger(refreshes+1) || !Number.isSafeInteger(unitCost) || unitCost<=0) {
          response = { eRet: 0, message: "刷新次数或代金券数量异常，未扣费" };
          break;
        }
        const price = s.freeRefreshNum > 0 ? 0 : unitCost;
        if (price && !tickets && (!Number.isSafeInteger(r.curGold) || r.curGold < price)) {
          response = { eRet: 10, message: "金条不足" };
          break;
        }
        const choices = R.refreshLoot(s);
        if (!choices?.length) {
          response = { eRet: 0, message: choices===null?"当前战利品来源尚未确认，不能刷新":"无可用战利品" };
          break;
        }
        if (!price) s.freeRefreshNum--;
        else if (tickets) r.itemObj[ticket]--;
        else r.curGold -= price;
        s.mapData.td.zd[0] = choices;
        s.mapData.td.lootRefreshed = true;
        s.lootRefreshes=refreshes+1;
        response.refreshCZPrice = s.freeRefreshNum > 0 ? 0 : unitCost;
        break;
      }
      case "rogueOutfitting": {
        const choice = s.mapData.td.zd[0]?.[integer(p.index)];
        if (choice === undefined) {
          response = { eRet: 0 };
          break;
        }
        if (String(choice).startsWith("b_")) {
          const treasure = Number(String(choice).slice(2));
          if (!R.acquire(role, treasure)) {response={eRet:0,message:"该宝物已获得"}; break;}
          response.rewardTreasure = { [treasure]: 1 };
          response.note = {
            rogueCh: { trch: { [treasure]: role.treasure[treasure] } },
          };
        } else {
          if(!require('./skills.cjs').canLearn(role,B.rogue_book[choice])){
            response={eRet:0,message:'该武学已取得所需秘籍，请刷新战利品'};break;
          }
          const skch = R.learn(s, Number(choice));
          response.booksObj = { [choice]: role.books[choice] };
          response.note = {
            rogueCh: { skch, skrl: role.skillGrasp.skillGrasp },
          };
        }
        if (response.eRet === 1) {s.mapData.td.zd.shift();delete s.mapData.td.lootRefreshed;response.repeatChest=R.repeatChest(s);}
        break;
      }
      case "rogueLeaveHideFloor": {
        if(!require('./hidden.cjs').leave(s)){response={eRet:0,message:'当前不在画卷中'};break;}
        // Unlike onEnterMap, native onLeaveHideFloor unconditionally replaces
        // the scout's spent charges with the value on this response.
        response={...R.current(s),mapData:s.mapData,trEffectNum:role.trEffectNum};break;
      }
      case "rogueEnterFloor": {
        const point = integer(p.pointId);
        if(Number(p.isHide)===1){
          if(!require('./hidden.cjs').enter(s,point)){response={eRet:0,message:'画卷关卡尚不可进入'};break;}
          response=R.current(s);break;
        }
        const scout=require('./scout.cjs');
        const walk=scout.plan(s,point);
        if (s.isHide || (!walk && !R.available(s, point))) {
          response = { eRet: 0, message: "当前节点尚未完成或路线不相连" };
          break;
        }
        const delTaskIds=[...(s.quests?.accepted||[]),...Object.keys(s.quests?.finished||{}).map(Number)];
        R.enter(s, point, Boolean(walk));
        response = R.current(s);
        if (walk) scout.spend(role,walk,response);
        response.delTaskIds=delTaskIds;
        break;
      }
      case "rogueGatherItems": {
        const td=s.mapData.td;
        const [type,item,n]=require('./gather.cjs').draw(td.gatherTable);
        if (type===1 && item===4001) throw Error('散落物应配置为钱袋');
        response.localGatherKey=td.gatherKey;
        response.localGatherID=p.localGatherID;
        td.gt--;
        td.gatherKey=require("node:crypto").randomUUID();
        response.note={rogueCh:{}};
        require("./commerce.cjs").grant(s,type,item,n,response,false,true);
        break;
      }
      case "rogueFloorBuff": {
        const index=integer(p.index);
        if (
          !Number.isSafeInteger(index) ||
          s.mapData.fbs.length ||
          (battle.isCurrent(battle.battles.get(id)) && !battle.battles.get(id).bs.over) ||
          index < 0 || index >= s.mapData.fbz.length
        ) {
          response = { eRet: 0 };
          break;
        }
        s.mapData.fbs = [s.mapData.fbz[index]];
        break;
      }
      case "rgEquipWeapon": {
        const item = Number(p.itemID),
          slot = Number(p.EquipmentType);
        if (!role.PlayerEquip[item] || B.item[item]?.EquipType !== slot) {
          response = { eRet: 0 };
          break;
        }
        role.equipments[slot] = item;
        response.equipments = { [slot]: item };
        break;
      }
      case "rgEquipSkill": {
        const requested = Number(p.skillID),
          type = Number(p.skillType);
        if (!role.skillMap[requested] || B.skill[requested]?.Type !== type) {
          response = { eRet: 0 };
          break;
        }
        const skill=require('./skills.cjs').current(role,requested);
        role.WeapToSkill[type] = skill;
        response.note = { rogueCh: { eqskillch: { [type]: skill } } };
        break;
      }
      case "rgChangeSkillKnack": {
        const skill = Number(p.skillId),
          q = role.skillGrasp.skillGrasp[skill],
          list = p.knackIds;
        if (!require('../skill-knack-rules.cjs').validateSlots(role,skill,list,{partial:true})) {
          response = { eRet: 0, message: "尚未取得对应口诀或品质不足" };
          break;
        }
        q.slot = list.slice();
        const visible=require('../grasp-policy.cjs').publicGrasp(role.skillGrasp);
        response.skillGraspData={ [skill]: visible.skillGrasp[skill] };
        response.knackBag=visible.knackBag;
        response.note = { rogueCh: { skrl: { [skill]: q } } };
        break;
      }
      case "rogueEventOption": {
        if (s.isHide && s.mapData.fbz.length && !s.mapData.fbs.length) {
          response={eRet:0,message:'请先选择画中世界的天象'};
          break;
        }
        if (s.pendingEvent || !s.mapData.td.pId || s.mapData.ps.includes(s.mapData.td.pId)) {
          response = { eRet: 0, message: "该节点已经完成" };
          break;
        }
        const point = B.rogue_point[s.mapData.td.pId],
          t =
            B.Rogue_trunk[
              s.mapData.md[point.floor].find((o) => Object.hasOwn(o, point.id))[
                point.id
              ]
            ],
          index = integer(p.index);
        if (t.type === 5001 || !Number.isInteger(index) || index < 0 || index >= t.choose.length) {
          response = { eRet: 0 };
          break;
        }
        s.mapData.td.eI = index;
        if (
          t.type === 1001 ||
          t.type === 4001 ||
          t.type === 6001
        ) {
          s.mapData.td.fs = 1;
        } else {
          Object.assign(
            response,
            require("./events.cjs").choose(s, t, index),
          );
          if (response.eRet !== 0 && !s.mapData.td.fs)
            response.rewardArray = {
              ...response.rewardArray,
              ...R.complete(s,undefined,response),
            };
        }
        break;
      }
      default:
        response = require('./adventures.cjs').rpc(method,p,s) || require("./commerce.cjs").rpc(method, p, s) || {
          eRet: 0,
        };
    }
    // The initial choice may deliberately migrate the former fourth slot
    // and return a fresh-selection notice. Other refusals are read-only.
    if (method!=='rogueInitDataOption' && response.eRet!==1) throw rejectOrder;
    if (stone && response.eRet===1) {
      response.localRogueItemKey=s.mapData.td.itemKey;
      s.mapData.td.itemKey=require('node:crypto').randomUUID();
    }
    if (choosing) {
      // A restored map keeps its weather and rewards, but this visit gets a
      // fresh key. A delayed enter/leave from a previous visit must stay stale.
      response.localLootKey=p.localLootKey;
      s.mapData.td.lootKey=require('node:crypto').randomUUID();
    }
    if (response.eRet === 1) {
      // A saved unknown gold field makes visibleMap a filtered copy.
      // Project after key rotation as well, including visits to a restored map.
      if (response.currentMapData && response.currentMapData!==s.mapData)
        response.currentMapData=R.current(s).currentMapData;
      if (method!=='rogueInitDataOption')
        require('./commerce.cjs').adjustVitals(run.role,role);
      response.note ||= {};
      response.note.rogueCh = {
        ...R.delta(s),
        trGainBuff: require("./commerce.cjs").gains(s.role),
        ...response.note.rogueCh,
      };
      if(response.note.rogueCh.skrl){
        const visible=require('../grasp-policy.cjs').publicGrasp({skillGrasp:response.note.rogueCh.skrl,knackBag:role.skillGrasp.knackBag});
        response.note.rogueCh.skrl=visible.skillGrasp;
        response.note.rogueCh.knbag=visible.knackBag;
      }
      if (response.equipObj)
        response.note.rogueCh.eqch = {
          ...Object.fromEntries(
            Object.entries(response.equipObj).map(([id, v]) => [id, [1, v]]),
          ),
          ...response.note.rogueCh.eqch,
        };

    }
  }
  try {
    store.update(applyRequest);
  } catch (error) {
    // A stale order must not commit a new revision or invalidate a fight.
    if (error!==rejectOrder) throw error;
  }
  return response;
}
module.exports = { rpc };
