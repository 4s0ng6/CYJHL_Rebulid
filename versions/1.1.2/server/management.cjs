const store = require("./store.cjs"),
  T = require("./config/tables.json"),
  W = require("./washing.cjs");
const social = require("./config/social.json").tables,
  text = require("./config/skills-extra.json").text;
const {appearanceGrade, setAppearanceGrade} = require('./role-appearance.cjs');
const {maximum} = require('../client/rules/compatibility.js');
const spouses = Object.values(social.Friend).filter(
  (f) => f.type === 1 && T.npc[f.content],
);
function catalog() {
  return {
    schools: Array.from({length:10},(_,id)=>({id,name:text[id===0?70:id===9?79:70+id]})),
    seniorSchools: [{id:0,name:'无进阶门派'},{id:10,name:text[50035]},{id:11,name:text[50036]}],
    appearances: Object.values(social.face)
      .sort((a, b) => a.Score - b.Score)
      .map((f) => ({
        id: f.Score,
        name: `${f.Score} · ${text[f.Man]} / ${text[f.Women]}`,
      })),
    spouses: spouses.map((f) => ({ id: f.content, name: text[f.name] })),
  };
}
const fields = {
  name: 1,
  gender: 3,
  strength: 7,
  agility: 8,
  bone: 9,
  perception: 10,
  hpBase: 11,
  mpBase: 12,
  attack: 15,
  defense: 16,
  luck: 17,
  experience: 18,
  age: 20,
  evilness: 22,
  potentials: 34,
  coins: 35,
  school: 23,
};
function editor(role) {
  return {
    roleID:role.roleID,serverID:role.serverID??1,revision:role.revision,adminRevision:role.adminRevision??0,
    baseValueAy:role.baseValueAy,curGold:role.curGold,realm:role.realm,
    veinObj:[role.veinObj?.[0]??0],marryObj:{marryNpc:role.marryObj?.marryNpc??0},
    skillMap:Object.fromEntries(Object.entries(role.skillMap).map(([id,row])=>[id,[row[0]]])),
    progression:require('./progression.cjs').view(role),
    innerDegree:require('./inner-degree.cjs').view(role),
    seniorSchool:role.goodAndEvilData?.type||0,appearanceGrade:appearanceGrade(role),
  };
}
function edit(data) {
  const current = store.get();
  if (current.creationPending) throw Error('请先完成角色创建');
  if (data.adminRevision !== (current.adminRevision || 0))
    throw Error("管理属性已更新，请刷新后重试");
  if (current.skillBreak && Object.keys(data.skills || {}).length) throw Error('请先结束武学突破');
  const changes = data.attributes || {},
    skills = data.skills || {};
  if (data.psych !== undefined && (!Number.isSafeInteger(data.psych) || data.psych < 0 || data.psych > 1e9))
    throw Error('可用真元须为 0 至 1000000000 的整数');
  if (data.resetMeridians !== undefined && typeof data.resetMeridians !== 'boolean')
    throw Error('重置经脉参数无效');
  if(data.progression!==undefined)require('./progression.cjs').validate(data.progression);
  if(data.seniorSchool!==undefined&&![0,10,11].includes(data.seniorSchool))throw Error('进阶门派无效');
  for (const [key, value] of Object.entries(changes)) {
    if (!Object.hasOwn(fields, key) && key !== "gold") throw Error("未知属性");
    if (key === "name") {
      if (typeof value !== "string" || value.length < 1 || value.length > 16)
        throw Error("名字须为1至16字");
    } else {
      const min = key === 'evilness' ? -1e9 : 0;
      // These native balances are capped once, at the store's commit boundary.
      const max = Object.hasOwn(maximum,key) ? Number.MAX_SAFE_INTEGER : 1e9;
      if (!Number.isSafeInteger(value) || value < min || value > max)
        throw Error((key === 'evilness' ? '善恶值' : '属性') + '须为 ' + min + ' 至 ' + max + ' 的整数');
    }
    if (key === "gender" && ![0, 1].includes(value)) throw Error("性别无效");
    if (key === "school" && (value<0||value>9)) throw Error("所属门派无效");
  }
  for (const [id, lv] of Object.entries(skills))
    if (
      !Object.hasOwn(T.skill, id) ||
      !Number.isInteger(lv) ||
      lv < 0 ||
      lv > 999
    )
      throw Error("武学等级须为 0 至 999，0 为未习得");
  if (
    data.realm !== undefined &&
    (!Number.isInteger(data.realm) || data.realm !== 0 && !Object.hasOwn(require('./config/battle-config.json').tables.degree,data.realm))
  )
    throw Error("境界无效");
  if (
    data.appearanceGrade !== undefined &&
    (!Number.isInteger(data.appearanceGrade) ||
      !Object.hasOwn(social.face, data.appearanceGrade))
  )
    throw Error("容貌档位无效");
  const spouse =
    data.spouse !== undefined && spouses.find((f) => f.content === data.spouse);
  if (data.spouse !== undefined && !spouse) throw Error("伴侣无效");
  return require('./solo-battle.cjs').publicRole(store.update((role) => {
    role.veinObj ||= [0, {}];
    // The administrator's full reset includes the normally irreversible Dai meridian.
    if (data.resetMeridians) role.veinObj[1] = {};
    if (data.psych !== undefined) role.veinObj[0] = data.psych;
    if(data.seniorSchool!==undefined)role.goodAndEvilData={prestige:0,contribution:0,...role.goodAndEvilData,type:data.seniorSchool};
    for (const [id, lv] of Object.entries(skills)) {
      role.adminSkillIDs ||= [];
      role.adminSkillIDs = role.adminSkillIDs.filter((n) => n !== Number(id));
      if (lv > 0 && require("./admin-skills.cjs").castable(id))
        role.adminSkillIDs.push(Number(id));
      if (lv === 0) {
        delete role.skillMap[id];
        delete role.skillGrasp?.skillGrasp?.[id];
        continue;
      }
      role.skillMap[id] ||= [lv, 0, 999];
      role.skillMap[id][0] = lv;
      role.skillMap[id][1] = 0;
    }
    require("./skill-catalog.cjs").unlock(role);
    require("./skill-loadout.cjs").normalize(role);
    if (data.realm !== undefined) {
      if (data.realm === 0) delete role.realm;
      else role.realm = data.realm;
      role.baseValueAy[49] = data.realm;
    }
    for (const [key, value] of Object.entries(changes)) {
      if (key === "gold") role.curGold = value;
      else role.baseValueAy[fields[key]] = value;
      if (["strength", "agility", "bone", "perception"].includes(key))
        role.baseValueAy[fields[key] + 30] = value;
    }
    // Apply natural attributes before cultivation: a combined admin edit must
    // observe the final pair, not a transient old-natural/new-blood value.
    if(data.progression!==undefined)require('./progression.cjs').edit(role,data.progression);
    require('./progression.cjs').updateMaxWisdom(role,{refresh:changes.perception!==undefined});
    if (changes.hpBase !== undefined)
      role.baseValueAy[27] = role.baseValueAy[28] = changes.hpBase;
    if (changes.mpBase !== undefined) role.baseValueAy[29] = changes.mpBase;
    if (data.appearanceGrade !== undefined) setAppearanceGrade(role, data.appearanceGrade);
    if (spouse && role.marryObj?.marryNpc===spouse.content && role.friendPartners?.[spouse.id]) {
      require('./compatibility.cjs').migrateSpouse(role);
    } else if (spouse) {
      for (const id of Object.keys(role.friendPartners || {}))
        if (social.Friend[id]?.type === 1) delete role.friendPartners[id];
      role.friendPartners ||= {};
      const max = require('./compatibility.cjs').spouseLimit(role);
      role.friendPartners[spouse.id] = {
        id: spouse.id,
        type: 1,
        s: 0,
        fs: 1,
        ln: 0,
        lv: max,
        currentLvLimit: max,
        nextLvLimit: 0,
        isBreak: 0,
        favor: 100,
        ws: { 0: (spouse.skill_single || []).slice(0, 1) },
        dType: 0,
        dData: {},
        gt: 0,
        ts: [],
      };
      role.marryObj ||= {};
      Object.assign(role.marryObj, {
        marryNpc: spouse.content,
        wifeobj: {eid:0,exp:0,fasion:{},...role.marryObj.wifeobj,lv:max},
        proposeNpc: [spouse.content],
        happinessNum: 100,
      });
      role.intimacyMap ||= {};
      role.intimacyMap[spouse.content] = 100;
      role.partnerAffinity ||= {};
      role.partnerAffinity[spouse.content] = 100;
    }
    role.adminRevision = (role.adminRevision || 0) + 1;
  }));
}
// A player can change or replace an item without an administrator edit.
// Compare only the selected instance so ordinary saves do not block editing.
function equipmentVersion(role,id) {
  return require('node:crypto').createHash('sha256').update(JSON.stringify([
    String(id),role.PlayerEquip[id],role.inheritObj?.[id],
    Object.keys(role.equipments||{}).filter(slot=>String(role.equipments[slot])===String(id)),
  ])).digest('hex');
}
function equipment(id, attrs, revision, version) {
  const r = store.get(),
    row = r.PlayerEquip[id],
    item = row && T.item[row[1]],
    n = Object.keys(attrs || {}).length;
  if (revision !== (r.adminRevision || 0) || version!==undefined && version!==equipmentVersion(r,id))
    throw Object.assign(Error('装备或管理属性已更新，请刷新后重试'),{code:'STALE_EQUIPMENT'});
  if (
    !row ||
    row[0] !== 2 ||
    !item ||
    ![3, 4, 5].includes(n) ||
    n !== Object.keys(row[2]).length
  )
    throw Error("请选择已有随机属性的装备，保持原属性条数");
  if (r.forging?.sourceID == id) throw Error("装备正在重铸，请完成后再调整");
  const allowed = W.pool(item, n).map((x) => x.key),
    families = new Set();
  for (const [key, value] of Object.entries(attrs)) {
    if (!allowed.includes(key) || families.has(W.family(key)))
      throw Error("属性种类无效或重复");
    families.add(W.family(key));
    const actual = key === "19" ? value?.[1] : value;
    if (
      !Number.isSafeInteger(actual) || actual < 1 || actual > 1e9
    )
      throw Error("实际属性须为 1 至 1000000000 的整数（原版随机属性最小为 1）");
    if (
      key === "19" &&
      (!Array.isArray(value) ||
        value.length !== 2 ||
        !W.skills(item).includes(value[0]))
    )
      throw Error("武学属性不符合装备配置");
  }
  return require('./solo-battle.cjs').publicRole(store.update((role) => {
    role.PlayerEquip[id][2] = Object.fromEntries(Object.entries(attrs).map(([key,value])=>[key,key==='19'?[value[0],W.actualOffset(item,n,key,value[1])]:W.actualOffset(item,n,key,value)]));
    const sockets = role.PlayerEquip[id][3];
    if (sockets && !Array.isArray(sockets)) role.PlayerEquip[id][3] = 0;
    delete role.washEquip?.[id];
    role.adminRevision = (role.adminRevision || 0) + 1;
  }));
}
// PackageModel.getEquipOrItemName uses the inherited appearance for the name
// and punch prefix. The material and random attributes stay on the base item.
function equipmentName(role, id, row, item, count) {
  const inherit = role.inheritObj?.[id];
  const shell = T.item[Array.isArray(inherit) ? inherit[0] : inherit];
  const display = item.Type === 1 && shell ? shell : item;
  const punch = Array.isArray(row[3]) && require('./config/equipment-extra.json').equip_punch[display.ID];
  const prefix = punch && text[punch.des] ? text[punch.des] + '·' : '';
  const name = text[display.Name] || String(display.ID);
  const quality = item.Type === 1 ? ({3:'B*', 4:'A*', 5:'S*'})[count] : '';
  const material = shell && item.Type === 1 && item.name_add && text[item.name_add];
  return prefix + name + quality + (material ? '[' + material + ']' : '');
}
function equipmentCatalog(r) {
  const worn = new Set(Object.values(r.equipments || {}).map(String));
  return Object.entries(r.PlayerEquip)
    .filter(
      ([, row]) =>
        row?.[0] === 2 && T.item[row[1]] && [3, 4, 5].includes(Object.keys(row[2] || {}).length),
    )
    .map(([id, row]) => {
      const item = T.item[row[1]],
        n = Object.keys(row[2]).length;
      return {
        id,
        itemID: item.ID,
        name: equipmentName(r, id, row, item, n),
        equipmentVersion: equipmentVersion(r, id),
        equipped: worn.has(id),
        attrs: Object.fromEntries(Object.entries(row[2]).map(([key,value])=>[key,key==='19'?[value[0],W.actualValue(item,n,key,value[1])]:W.actualValue(item,n,key,value)])),
        options: W.pool(item, n).map((x) => ({
          key: x.key,
          name: W.label(x.key),
          max: W.actualValue(item,n,x.key,0),
        })),
        skills: W.skills(item).map((id) => ({
          id,
          name: text[T.skill[id].Name] || String(id),
        })),
      };
    });
}
function copy(sourceID, targetIDs, mode='all') {
  if(!['all','backpack'].includes(mode))throw Error('复制模式无效');
  const source = store.withRole(sourceID, () => store.get());
  if (source.creationPending) throw Error('来源账号尚未完成角色创建');
  if (!Array.isArray(targetIDs) || !targetIDs.length || targetIDs.length > 500)
    throw Error("请选择 1 至 500 个目标账号");
  return [...new Set(targetIDs.map(String))].map((id) => {
    try {
      if (id === String(sourceID)) throw Error("不能复制给来源账号");
      store.withRole(id, () =>
        store.update((role) => {
          if (role.creationPending) throw Error('目标账号尚未完成角色创建');
          if(mode==='backpack'){
            require('./copy-backpack.cjs').copy(source,role);
            role.adminRevision=(role.adminRevision||0)+1;
            return;
          }
          const identity={roleID:role.roleID,serverID:role.serverID||1,revision:role.revision,adminRevision:(role.adminRevision||0)+1};
          const account=role.baseValueAy[0],name=role.baseValueAy[1];
          // Relationships belong to the target identity; session-bound battles
          // cannot be copied into a different player's active team.
          const privateKeys=['social','privateChats','crossPvp','crossPvpPending','localPvp','localRankWins',
            'pvpWins','pvpLosses','pvpStreak','pvpSportsPoint','endless','secretOrderClaims',
            'roleCreatedAt','birthPurchasedAt',
            // Purchases count toward realm totals. A character copy must never
            // count the source role's sales or replace the target's receipts.
            'localShop','shopPass','signIn','templeSigns','plumPile','lotteryRebate','springActivity','torchActivity','bookmarkActivity',
            'koiActivity','lunarPalace','festivalExchange','goldLottery','spreadFirePack','springSword'];
          const privateState=Object.fromEntries(privateKeys.filter(key=>Object.hasOwn(role,key)).map(key=>[key,role[key]]));
          for(const key of Object.keys(role))delete role[key];
          Object.assign(role,structuredClone(source),identity);
          role.baseValueAy[0]=account;role.baseValueAy[1]=name;
          for(const key of privateKeys)delete role[key];
          Object.assign(role,privateState);
          for(const key of ['instanceRun','copyBattleStats','lastPvp','soloBattle'])delete role[key];
          require("./skill-loadout.cjs").normalize(role);
        }),
      );
      return { roleID: id, ok: true };
    } catch (e) {
      return { roleID: id, ok: false, error: e.message };
    }
  });
}
module.exports = {
  editor,
  edit,
  equipment,
  equipmentCatalog,
  copy,
  appearanceGrade,
  catalog,
};
