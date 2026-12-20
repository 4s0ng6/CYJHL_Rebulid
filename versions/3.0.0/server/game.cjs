const crypto = require("crypto");
const store = require("./store.cjs");
const tables = require("./config/tables.json");
const extensions = require('./external-content.cjs');
const endlessMethods = new Set(Object.values(require('../client/rules/endless-cycle.js').methods));
const sessions = new Map();
function reward(role, dropID, random = () => crypto.randomInt(100), fallback) {
  const drop = tables.drop[dropID] || fallback,
    rewardArray = {},
    equipObj = {};
  if (drop)
    for (let i = 1; i <= 30; i++) {
      const item = drop["Item" + i];
      if (
        !item ||
        random() >=
          Math.max(0, Math.min(100, Number(drop["probability" + i] || 0)))
      )
        continue;
      const id = Number(item.id),
        n = Number(item.quantity);
      if (!tables.item[id] || !Number.isSafeInteger(n) || n === 0 || (n < 0 && id !== 2)) continue;
      if (tables.item[id]?.Type === 1) {
        role.PlayerEquip[id] = [1, (role.PlayerEquip[id]?.[1] || 0) + n];
        equipObj[id] = [1, (equipObj[id]?.[1] || 0) + n];
      } else {
        rewardArray[id] = (rewardArray[id] || 0) + n;
        addItem(role, id, n);
      }
    }
  return { rewardArray, equipObj };
}
function npcReward(role, id, dungeon = false, random) {
  // NPC equipment describes the opponent. Only a resolved drop row grants loot.
  const result = reward(role, tables.npc[id].Drop, random);
  // Solo dungeon kills defer their copy items to LeaveCopy. Group encounters
  // settle here and never enter that kill ledger.
  if (dungeon) require('./instances.cjs').grantDrops(role, {[id]:1}, result.rewardArray);
  return result;
}
function addItem(role, id, n) {
  // RoleBaseInfo treats reward 2 as a signed morality change. Keep any old
  // inventory row untouched rather than applying an unknown prior award again.
  if (Number(id) === 2) {
    const limit = require('./config/constants.json')[46];
    const current = role.baseValueAy[22];
    if (!Number.isSafeInteger(current) || !Number.isSafeInteger(n) || !Number.isSafeInteger(limit) || limit <= 0)
      throw Error('善恶值或善恶上限无效');
    role.baseValueAy[22] = Math.max(-limit, Math.min(limit, current + n));
    return;
  }
  const field = { 4001: 35, 4002: 18, 4003: 34 }[id];
  if (field !== undefined)
    role.baseValueAy[field] = Math.max(0, role.baseValueAy[field] + n);
  else role.itemObj[id] = Math.max(0, (role.itemObj[id] || 0) + n);
}
function rpc(method, p) {
  const creation = require('./role-creation.cjs');
  if (creation.handles(method)) return creation.rpc(method, p);
  const extension = extensions.rpc(method,p);
  if (extension) return extension;
  if (endlessMethods.has(method)) return require('./endless/index.cjs').rpc(method, p);
  if(method==='getInnerFusion'||method==='setInnerFusion')return require('./inner-fusion.cjs').rpc(method,p);
  const solo=require('./solo-battle.cjs').rpc(method,p,{npcReward});
  if(solo){if(method==='ReqSelfBattleInfo'&&solo.eRet===1)sessions.delete(Number(store.roleID()));return solo;}
  const activities=require('./activities.cjs').rpc(method,p);if(activities)return activities;
  const signIn=require('./sign-in.cjs').rpc(method,p);if(signIn)return signIn;
  const inn=require('./inn.cjs').rpc(method,p);if(inn)return inn;
  const garden=require('./garden.cjs').rpc(method,p);if(garden)return garden;
  const achievements=require('./achievements.cjs').rpc(method,p);if(achievements)return achievements;
  const skins=require('./skill-skins.cjs').rpc(method,p);if(skins)return skins;
  const tower=require('./tower/index.cjs').rpc(method,p);if(tower)return tower;
  const gameplay=require('./gameplay.cjs').rpc(method,p);if(gameplay)return gameplay;
  const sort=require('./inventory-sort.cjs').rpc(method,p);if(sort)return sort;
  const mail=require('./mail.cjs').rpc(method,p);if(mail)return mail;
  if(method==='GetSecretOrderAward')return require('./secret-orders.cjs').claim(p);
  if(method==='getRemoveRedDot')return {eRet:1,removeNotice:store.get().removeNotice===1?1:0};
  const storage=require('./storage.cjs').rpc(method,p);if(storage)return storage;
  const ai=require('./player-ai.cjs').rpc(method,p);if(ai)return ai;
  const split=require('./equipment-split.cjs').rpc(method,p);if(split)return split;
  const onlineRank=require('./online-ranks.cjs').rpc(method,p);if(onlineRank)return onlineRank;
  const onlineChat=require('./online-chat.cjs').rpc(method,p);if(onlineChat)return onlineChat;
  const online=require('./online-social.cjs').rpc(method,p);
  if(online)return online;
  const progression=require('./progression.cjs').rpc(method,p);
  if(progression)return progression;
  const training = require("./training.cjs").rpc(method,p);
  if (training) return training;
  const rogue = require("./rogue/index.cjs").rpc(method, p);
  if (rogue) return rogue;
  const casino = require("./casino.cjs").rpc(method, p);
  if (casino) return casino;
  const butler = require("./butler.cjs").rpc(method, p);
  if (butler) return butler;
  const home = require("./home.cjs").rpc(method, p);
  if (home) return home;
  const equipment = require("./equipment.cjs").rpc(method, p);
  if (equipment) return equipment;
  const restore = require('./equipment-restore.cjs').rpc(method,p);
  if (restore) return restore;
  const group = require("./group-battle.cjs").rpc(method, p);
  if (group) return group;
  const instance = require("./instances.cjs").rpc(method, p);
  if (instance) return instance;
  const gems = require("./gems.cjs").rpc(method, p);
  if (gems) return gems;
  const forging = require("./forging.cjs").rpc(method, p);
  if (forging) return forging;
  const pvp = require("./pvp.cjs").rpc(method, p);
  if (pvp) return pvp;
  const social = require("./social.cjs").rpc(method, p);
  if (social) return social;
  const extended = require("./systems.cjs").rpc(method, p);
  if (extended) return extended;
  const taskRoute = require('./task-routes.cjs').guard(method, p);
  if (taskRoute) return taskRoute;
  const r = store.get();
  switch (method) {
    case "acceptTask":
      return require('./ordinary-tasks.cjs').rpc(method,p);
    case "sycnTask":
      return {
        eRet: 1,
        PlayerFinishTaskObj: Object.fromEntries(
          r.finishTaskObj.map((x) => x.split(",")),
        ),
        acceptTaskMap: r.acceptTaskArray,
        acceptTaskOrder: r.acceptTaskOrder,
        PlayerTaskLog: r.taskLog,
      };
    case "getFinishTaskAward":
      return require('./ordinary-tasks.cjs').rpc(method,p);
    case "buyShopItem": {
      const id = Number(p.itemID),
        n = Number(p.itemNum),
        item = tables.item[id];
      if (
        !item ||
        !Number.isSafeInteger(n) ||
        n < 1 ||
        n > 1000000 ||
        item.BuyPrice <= 0 ||
        !Object.values(tables.shop).some((shop) => shop.Item?.includes(id))
      )
        return { eRet: 2 };
      const cost = item.BuyPrice * n;
      if (r.baseValueAy[35] < cost) return { eRet: 4 };
      store.update((role) => {
        addItem(role, 4001, -cost);
        if (item.Type === 1)
          role.PlayerEquip[id] = [1, (role.PlayerEquip[id]?.[1] || 0) + n];
        else addItem(role, id, n);
      });
      return { eRet: 1 };
    }
    case "useItem": {
      const input = require('./consumable-quantity.cjs');
      const id = input.integer(p.itemID), n = input.quantity(p.itemNum,999), item = tables.item[id];
      if (!item || item.Type !== 2 || !Number.isSafeInteger(n) || !Number.isSafeInteger(r.itemObj[id]) || r.itemObj[id] < n) return {eRet:2};
      // Consultation books are reusable through upgradeSkill, never consumed here.
      if (item.Effect !== 1) return {eRet:0,localUnsupported:true,message:"此道具的特殊效果尚未实现"};
      const hungerLimit = require('./battle-runtime.cjs').player(r).hunger.finalValue;
      store.update(role => {
        addItem(role,id,-n);
        role.baseValueAy[31] = Math.min(hungerLimit,role.baseValueAy[31]+item.Data1*n);
      });
      return {eRet:1,itemID:id,itemNum:n};
    }
    case "equipWeapon": {
      const slot = Number(p.EquipmentType),
        id = Number(p.itemID);
      if (
        !Number.isInteger(slot) ||
        slot < 1 ||
        slot > 7 ||
        (id !== 0 &&
          (!r.PlayerEquip[id] ||
            require("./systems.cjs").getEquip(r, id)?.item?.EquipType !== slot))
      )
        return { eRet: 2 };
      store.update((role) => {
        role.equipments[slot] = id || null;
      });
      return { eRet: 1, EquipmentType: slot, itemID: id, innerFusion:require('./inner-fusion.cjs').battleProjection(store.get()), localModules:require('./module-settings.cjs').snapshot() };
    }
    case "equipSkill": {
      const id = Number(p.skillID),
        skill = tables.skill[id];
      if (!skill || !r.skillMap[id]) return { eRet: 2 };
      store.update((role) => {
        role.WeapToSkill ||= {
          1: 9,
          2: 7,
          3: 8,
          4: 1,
          5: 2,
          6: 3,
          7: 4,
          8: 5,
          9: 6,
        };
        role.WeapToSkill[skill.Type] = id;
      });
      return { eRet: 1, innerFusion:require('./inner-fusion.cjs').battleProjection(store.get()), localModules:require('./module-settings.cjs').snapshot() };
    }
    case "playerCure": {
      const a = p.attArr;
      if (
        !Array.isArray(a) ||
        a.length !== 5 ||
        a.some((n) => !Number.isFinite(n) || n < 0 || n > 1e9) ||
        a[1] > a[2] ||
        a[0] > a[1] ||
        a[3] > a[4]
      )
        return { eRet: 2 };
      store.update((role) => {
        role.baseValueAy[27] = a[0];
        role.baseValueAy[28] = a[1];
        role.baseValueAy[29] = a[3];
      });
      return { eRet: 1 };
    }
    case "BeginRecoverMP": {
      const now = Date.now();
      store.update((role) => {
        role.recoverStartTS = now;
      });
      return { eRet: 1, serverTime: now };
    }
    case "EndRecoverMP": {
      if (
        !r.recoverStartTS ||
        !Number.isFinite(p.curMp) ||
        !Number.isFinite(p.mplmt) ||
        p.curMp < 0 ||
        p.curMp > p.mplmt ||
        p.mplmt > 1e9
      )
        return { eRet: 2 };
      store.update((role) => {
        role.baseValueAy[29] = p.curMp;
        delete role.recoverStartTS;
      });
      return { eRet: 1, ...require('./training-rules.cjs').remaining(store.get()) };
    }
    case "upgradeSkill": {
      const id = Number(p.skillID),
        skill = tables.skill[id],
        target = p.skillArr,
        current = r.skillMap[id] || [0, 0, 1];
      if (
        !skill ||
        !Array.isArray(target) ||
        target.length !== 3 ||
        target.some((n) => !Number.isFinite(n) || n < 0) ||
        !Number.isInteger(target[0]) ||
        target[0] < Math.max(1, current[0]) ||
        target[0] > 1000 ||
        target[0] - current[0] > 100
      )
        return { eRet: 2 };
      const growth = require('./skill-growth.cjs');
      if (growth.crosses(id,current,target[0]) || target[0] > growth.limit(r,id) ||
          growth.required(id,current[0],current[2]) && target[1] > current[1] ||
          target[0] > current[0] && growth.required(id,target[0],current[2]) && target[1] > 0)
        return {eRet:4,message:'武学达到上限或需要先突破'};
      const book = require('./config/battle-config.json').tables.master_book[p.NPCID];
      const teacher = tables.master[p.NPCID] || book;
      if(book && (!r.itemObj[p.NPCID] || !require('./gameplay-conditions.cjs').book(r,book,current[0]>0)))return {eRet:2};
      if (
        !current[0] &&
        (!teacher ||
          !Array.from({length:10},(_,i)=>teacher['Skill'+(i+1)]).some((v) => v?.[0] === id))
      )
        return { eRet: 2 };
      if (teacher) {
        const taught = Array.from({length:10},(_,i)=>teacher['Skill'+(i+1)]).find(
          (v) => v?.[0] === id,
        );
        if (taught?.length > 1 && target[0] > taught[1]) return { eRet: 4 };
      }
      const rules = require('./training-rules.cjs'),
        coefficient = rules.skillCoefficient(r, id),
        training = rules.coefficient(r);
      let cost = target[1] - current[1],
        money = 0;
      for (let lv = Math.max(1, current[0]); lv < target[0]; lv++) {
        const row = tables.level[lv];
        if (!row) return { eRet: 2 };
        cost += Math.floor(row.SkillPotential * coefficient * training);
        if (id === 9) money += row.SkillMoney;
      }
      if (cost < 0 || r.baseValueAy[34] < cost || r.baseValueAy[35] < money)
        return { eRet: 2 };
      store.update((role) => {
        role.skillMap[id] = [target[0], Math.floor(target[1]), current[2] || 1];
        addItem(role, 4003, -cost);
        addItem(role, 4001, -money);
      });
      return { eRet: 1, skillID: id };
    }
    case "ReqSelfBattleInfo": {
      const npcID = Number(p.npcID);
      const dummyHP = Number(p.dummyHP??1000000);
      if(npcID!==require('./training.cjs').dummyID || !require('./training.cjs').dummyHPs.includes(dummyHP) ||
        typeof p.localSession!=='string' || !p.localSession.length)return {eRet:2};
      // A training dummy has no ordinary reward/vital settlement. Entering it
      // abandons a pending ordinary attempt, while retaining prior paid costs.
      if(r.soloBattle?.status==='active')store.update(role=>{delete role.soloBattle;});
      const role=store.get();
      const seed = crypto.randomInt(1, 0x7fffffff);
      sessions.set(role.roleID, {
        npcID,
        seed,
        localDummy:true,dummyHP,
        sessionID:p.localSession,lifeEpoch:role.lifeEpoch||0,
        at: Date.now(),
      });
      return {
        ...require('./solo-battle.cjs').publicRole(role),
        localDummy:true,dummyHP,
        ...require("./compatibility.cjs").partnerData(role),
        externalTreasures:require('./inventory.cjs').externalTreasures(role),
        cycleObj:require('./progression.cjs').cycle(role),
        eRet: 1,
        npcID,
        seed,
        itemSkill: [],
        equips: role.PlayerEquip,
        gemData: role.gemData || {},
        inherit: role.inheritObj || {},
        veinObj: role.veinObj,
        skillGraspData: require('./grasp-policy.cjs').publicGrasp(role.skillGrasp).skillGrasp,
        localModules:require('./module-settings.cjs').snapshot(),
        innerFusion:require('./inner-fusion.cjs').battleProjection(role),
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
        youngTimes: require('./age-consumables.cjs').value(role),
        equipTitle: role.equipTitle || 0,
      };
    }
    case "CheckBattleResult": {
      const battle = sessions.get(r.roleID);
      if (
        Number(p.npcID)!==require('./training.cjs').dummyID || !battle?.localDummy ||
        battle.npcID !== Number(p.npcID) ||
        battle.seed !== p.seed || battle.sessionID !== p.localSession ||
        battle.lifeEpoch !== (r.lifeEpoch||0) ||
        Date.now() - battle.at > 30 * 60e3
      )
        return { eRet: 2 };
      sessions.delete(r.roleID);
      return {eRet:1,win:!!p.win,localDummy:true,rewardArray:{},equipObj:{}};
    }
    case "GetRoldSaveTime":
      return {
        eRet: 1,
        curGold: r.curGold,
        curYuanbao: r.curYuanbao,
        serverTime: Date.now(),
      };
    case "GetOnHookInfo":
    case "checkOnHook":
      return { eRet: 1, OnhookObj: store.loadGame().OnhookObj };
    case "GetIntimacy":
    case "GetNpcIntimacy":
      return {
        eRet: 1,
        intimacyMap: r.intimacyMap || {},
        intimacy: r.intimacyMap?.[p.npcID] || 0,
      };
    case "SaveGame":
      return { eRet: 1 };
    default:
      return null;
  }
}
module.exports = { rpc, tables, reward, npcReward, addItem };
