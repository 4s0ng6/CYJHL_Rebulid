const store = require('./store.cjs'), inventory = require('./gameplay-inventory.cjs');
const rules = require('./garden-rules.cjs'), {B, integer} = rules;
const methods = new Set(['buildHomeFarm', 'removalHomeFarm', 'getHomeList', 'seedCrop', 'batchSeedCrop',
  'changeSate', 'reclaimLand', 'obtainCrop', 'cleanDeadCrop', 'onKeyObtainCrop',
  'recommendOHomes', 'findOHomes', 'findOhter', 'getFriendHomeList', 'recommendFindOHomes',
  'expediteCrop', 'getBackShop', 'BuyHomeCrop', 'homeSpeicalAward', 'dispossHomeEvent', 'stealCrop',
  'onKeyDispossHomeEvent', 'lookDogLog', 'FeedDog', 'DogBattleResult']);
const limitations = [
  '当前已开放建园、开垦、播种、分阶段生长、催熟、主作物收获与药园访问。',
  '收获的种植经验数值尚未确认，暂不增加种植经验；新药园按房型开放1、2或3块土地。',
  '随机作物事件、伴生物生成与偷取、收购商规则尚未确认，暂未开放。',
];
const unavailable = {
  getBackShop: '原收购商时段与商品生成规则尚未确认', BuyHomeCrop: '原收购商时段与商品生成规则尚未确认',
  homeSpeicalAward: '药园奇遇的触发周期与概率尚未确认',
  dispossHomeEvent: '随机事件生成与每日养护奖励配额尚未确认', onKeyDispossHomeEvent: '随机事件生成与每日养护奖励配额尚未确认',
  stealCrop: '伴生物生成周期与概率尚未确认；主植株只能由主人收获',
  FeedDog: '看门犬培养与保护规则尚未实现', DogBattleResult: '看门犬战斗尚未接入服务端校验',
  recommendFindOHomes: '旧版合并药园推荐接口的响应规则尚未确认，请使用原药园好友或推荐列表',
};
const fail = message => ({eRet: 0, localUnsupported: true, message});
function homeID(role) {return role.garden && rules.landCount(role, role.garden.houseID) ? Number(role.garden.houseID) : 0;}
function garden(role) {
  if (!homeID(role)) throw Error('请先在拥有的房屋处修建药园');
  const value = role.garden;
  if (value.version !== 1 || !Array.isArray(value.opened) || !value.crops ||
      !Number.isSafeInteger(value.experience) || value.experience < 0) throw Error('药园存档格式不受当前版本支持');
  return value;
}
function own(p) {if (p.fid !== undefined || p.fID !== undefined) throw Error('只能在自己的药园执行该操作');}
function index(value, role) {
  if (!integer(value) || Number(value) >= rules.landCount(role, homeID(role))) throw Error('土地编号无效');
  return Number(value);
}
function grant(role, reward) {
  for (const [id, count] of Object.entries(reward)) {
    if (!B.item[id] || !Number.isSafeInteger(count) || count < 1 || !Number.isSafeInteger(inventory.count(role, id) + count))
      throw Error('收获后的物品数量超出有效范围');
  }
  for (const [id, count] of Object.entries(reward)) inventory.change(role, id, count);
}
function soil(role, now) {
  const data = garden(role);
  return Array.from({length: rules.landCount(role, data.houseID)}, (_, id) => ({s: data.opened.includes(id) ? 1 : 0,
    ...(data.crops[id] ? rules.nativeCrop(data.crops[id], data.houseID, now) : {})}));
}
function view(role, now, extra = {}) {
  const data = garden(role);
  // No id field means there is no dog; the native UI otherwise loads id_dogaction.
  return {eRet: 1, soilArr: soil(role, now), exp: data.experience, dog: {s: 0}, bShop: 0,
    recentSeeds: (data.recentSeeds || []).map(String), localGardenLimitations: limitations,
    gardenCapabilities: {adventures: false}, ...extra};
}
function createService({now = Date.now} = {}) {
  function timestamp() {const value = now(); if (!Number.isSafeInteger(value) || value < 0) throw Error('服务器时间无效'); return value;}
  function target(fid, current) {
    if (!integer(fid, 1) || Number(fid) === current.roleID) throw Error('访问目标无效');
    const role = require('./online-social.cjs').players().find(row => row.roleID === Number(fid));
    if (!role || !homeID(role)) throw Error('该玩家没有可访问的药园');
    return role;
  }
  function entry(role) {
    return [role.roleID, role.baseValueAy[1], role.baseValueAy[23] || 0, role.baseValueAy[33] || 1,
      rules.landCount(role, homeID(role)), 0, homeID(role)];
  }
  function rpc(method, p = {}) {
    if (!methods.has(method)) return null;
    try {
      if (unavailable[method]) return fail(unavailable[method]);
      const current = store.get(), time = timestamp();
      if (method === 'buildHomeFarm' || method === 'removalHomeFarm') {
        own(p);
        if (!integer(p.houseID, 1) || !rules.landCount(current, p.houseID)) throw Error('该地点没有你的房屋');
        const id = Number(p.houseID), previous = homeID(current), moving = method === 'removalHomeFarm';
        if (moving) {
          garden(current);
          if (!previous || previous === id) throw Error('药园迁移目标无效');
          if (rules.houseType(current, id) > rules.houseType(current, previous)) throw Error('目标房屋等级过低，不能迁移药园');
          if (inventory.count(current, 1) < B.home_plant_details[28].num) throw Error('金条不足');
        } else if (current.garden) throw Error('已经保存药园记录，请使用迁移功能或检查原有房屋');
        store.update(role => {
          if (moving) {inventory.change(role, 1, -B.home_plant_details[28].num); role.garden.houseID = id; role.garden.crops = {};}
          else role.garden = {version: 1, houseID: id, opened: Array.from({length: rules.initialLands(role, id)}, (_, idx) => idx), crops: {}, experience: 0, recentSeeds: []};
        });
        return {eRet: 1, homeID: id};
      }
      if (method === 'recommendOHomes' || method === 'findOHomes') {
        const all = require('./online-social.cjs').players().filter(role => role.roleID !== current.roleID && homeID(role));
        const friends = all.filter(role => current.social?.friends?.[role.roleID]), strangers = all.filter(role => !current.social?.friends?.[role.roleID]);
        const friendHome = friends.map(entry), homeArr = strangers.map(entry);
        const homeGeMap = Object.fromEntries(all.filter(role => role.goodAndEvilData?.type).map(role => [role.roleID, role.goodAndEvilData.type]));
        return method === 'findOHomes' ? {eRet: 1, homeArr: friendHome, recommendHomeArr: homeArr, homeGeMap} : {eRet: 1, homeArr, friendHome, homeGeMap};
      }
      if (method === 'findOhter') {
        if (typeof p.fName !== 'string' || !p.fName.trim()) throw Error('请输入玩家名称');
        const found = require('./online-social.cjs').find(p.fName);
        if (!found || found.roleID === current.roleID || !homeID(found)) throw Error('该玩家没有可访问的药园');
        return {eRet: 1, findArr: entry(found)};
      }
      if (method === 'getFriendHomeList') {
        const other = target(p.fid, current);
        return view(other, time, {flag: current.social?.friends?.[other.roleID] ? 1 : 0, friendPartnerId: 0});
      }
      if (method === 'changeSate') {
        const role = p.fid === undefined ? current : target(p.fid, current), data = garden(role), idx = index(p.sIdx, role);
        return {eRet: 1, sIdx: idx, crop: data.crops[idx] ? rules.nativeCrop(data.crops[idx], data.houseID, time) : {}};
      }
      own(p); const data = garden(current);
      if (method === 'getHomeList') return view(current, time);
      if (method === 'lookDogLog') return {eRet: 1, log: []};
      if (method === 'reclaimLand') {
        const idx = index(p.sIdx, current);
        if (data.opened.includes(idx)) throw Error('土地已经开垦');
        if (data.experience < B.home_plant_exp[idx + 1].exp) throw Error('种植经验不足，不能开垦该土地');
        store.update(role => {role.garden.opened.push(idx); role.garden.opened.sort((a, b) => a - b);});
        return {eRet: 1, sIdx: idx};
      }
      if (method === 'seedCrop') return fail('原客户端使用 batchSeedCrop 播种；旧 seedCrop 参数尚未确认');
      if (method === 'expediteCrop') {
        const idx = index(p.sIdx, current), crop = data.crops[idx];
        if (p.num !== 1 && p.num !== '1') throw Error('每次催熟使用一袋金坷垃');
        if (!crop || crop.dead) throw Error('该土地没有可以催熟的作物');
        const stage = rules.phase(crop, data.houseID, time), row = rules.seed(crop.seed);
        if (!row[['seedtime', 'seedling', 'grow', 'mature', 'ten', 'fifty', 'hundred'][stage - 1]] || stage === 7) throw Error('作物已经达到最高品质');
        const day = Math.floor((time + 8 * 3600000) / 86400000), previousDay = crop.boostDay ?? day;
        const used = previousDay >= day ? crop.boostsToday || 0 : 0;
        if (!Number.isSafeInteger(used) || used < 0 || used >= B.home_plant_details[32].num) throw Error('这株作物今天的催熟次数已用完');
        const item = B.home_plant_details[31].num;
        if (inventory.count(current, item) < 1) throw Error('金坷垃不足');
        store.update(role => {
          const active = role.garden.crops[idx]; inventory.change(role, item, -1);
          active.boosts = (active.boosts || 0) + 1; active.boostsToday = used + 1; active.boostDay = Math.max(previousDay, day);
        });
        return {eRet: 1, sIdx: idx, crop: rules.nativeCrop(store.get().garden.crops[idx], data.houseID, time)};
      }
      if (method === 'batchSeedCrop') {
        if (!p.seedCrops || typeof p.seedCrops !== 'object' || Array.isArray(p.seedCrops)) throw Error('播种参数无效');
        const entries = Object.entries(p.seedCrops), costs = {};
        if (!entries.length || entries.length > rules.landCount(current, data.houseID)) throw Error('播种数量无效');
        for (const [key, id] of entries) {
          const idx = index(key, current), row = rules.seed(id);
          if (!data.opened.includes(idx) || data.crops[idx]) throw Error('只能在已开垦的空地播种');
          if (current.baseValueAy[18] < row.exp) throw Error('江湖经验不足，不能种植该作物');
          costs[row.seed] = (costs[row.seed] || 0) + 1;
        }
        if (Object.entries(costs).some(([id, count]) => inventory.count(current, id) < count)) throw Error('种子数量不足');
        const crops = {};
        store.update(role => {
          for (const [id, count] of Object.entries(costs)) inventory.change(role, id, -count);
          for (const [key, id] of entries) {
            const crop = {seed: Number(id), plantedAt: time}; role.garden.crops[key] = crop;
            crops[key] = rules.nativeCrop(crop, data.houseID, time);
            role.garden.recentSeeds = [...(role.garden.recentSeeds || []).filter(seed => String(seed) !== String(id)), String(id)];
          }
        });
        return {eRet: 1, crops, recentSeeds: store.get().garden.recentSeeds};
      }
      if (method === 'cleanDeadCrop') {
        const idx = index(p.sIdx, current), crop = data.crops[idx];
        if (!crop || !crop.dead) throw Error('该土地没有死亡作物');
        store.update(role => {delete role.garden.crops[idx];}); return {eRet: 1, sIdx: idx};
      }
      if (method === 'obtainCrop' || method === 'onKeyObtainCrop') {
        let selected, matureArr;
        if (method === 'onKeyObtainCrop') {
          if (!(current.housekeeper?.dueTime > time)) throw Error('当前不在管家雇用期内');
          if (!Array.isArray(p.matureArr) || !p.matureArr.length || p.matureArr.some(value => !integer(value) || Number(value) < 4 || Number(value) > 7))
            throw Error('请按原成熟阶段选择收获范围');
          matureArr = [...new Set(p.matureArr.map(Number))];
          selected = Object.keys(data.crops).map(Number).filter(idx => matureArr.includes(rules.phase(data.crops[idx], data.houseID, time)));
        } else selected = [index(p.sIdx, current)];
        if (!selected.length) return {eRet: 1, obtainLands: [], matureArr, exp: data.experience, rewardArray: {}};
        const rewardArray = {};
        for (const idx of selected) {
          if (!data.crops[idx]) throw Error('该土地没有可收获的作物');
          for (const [id, count] of Object.entries(rules.harvest(data.crops[idx], data.houseID, time))) rewardArray[id] = (rewardArray[id] || 0) + count;
        }
        store.update(role => {
          grant(role, rewardArray); for (const idx of selected) delete role.garden.crops[idx];
          if (matureArr) role.housekeeper.matureArr = matureArr;
        });
        return {eRet: 1, rewardArray, exp: data.experience, ...(matureArr ? {obtainLands: selected, matureArr} : {sIdx: selected[0]})};
      }
      return fail('该药园操作尚未确认完整原版规则');
    } catch (error) {return fail(error.message);}
  }
  return {rpc};
}
module.exports = {...createService(), createService, homeID, view, limitations};
