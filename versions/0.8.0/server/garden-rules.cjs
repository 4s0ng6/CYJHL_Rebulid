// Original HomePlantModel, PlantSystemMgr, SowingUI and home_plant_* tables.
const B = require('./config/battle-config.json').tables;
const text = require('./config/skills-extra.json').text;
const durations = ['seedtime', 'seedling', 'grow', 'mature', 'ten', 'fifty', 'hundred'];
const products = ['mature', 'ten', 'fifty', 'hundred'];
const integer = (value, minimum = 0) => (typeof value === 'number' || typeof value === 'string') &&
  /^(0|[1-9]\d*)$/.test(String(value)) && Number.isSafeInteger(Number(value)) && Number(value) >= minimum;
const houseIDs = new Set(Object.values(B.house).map(row => row.mapid));
function houseType(role, id) {return houseIDs.has(Number(id)) && Number(role.marryObj?.houseObj?.[id]) || 0;}
function landCount(role, id) {return {1: B.home_plant_details[12].num, 2: B.home_plant_details[11].num, 3: B.home_plant_details[10].num}[houseType(role, id)] || 0;}
// Initial 1/2/3 plots and daily 10 accelerations are described in the 2019-04-26
// garden guide and match current details 24/25/26 and 32 respectively:
// https://www.taptap.cn/moment/15201478268423833
function initialLands(role, id) {return B.home_plant_details[{1: 26, 2: 25, 3: 24}[houseType(role, id)]]?.num || 0;}
function seed(id) {
  if (!integer(id, 1)) throw Error('种子编号无效');
  const row = B.home_plant_crop[id], item = B.item[id];
  if (!row || !item || !B.home_plant_show[id]) throw Error('原版没有该作物配置');
  // Original pumpkin 6757 is explicitly retired in its item description.
  if (/无法种植/.test(text[item.Description] || '')) throw Error('该种子已过期，原版说明标记为无法种植');
  if (!durations.every(key => Number.isSafeInteger(row[key]) && row[key] >= 0) ||
      !Number.isFinite(row.effect) || row.effect < 0 || row.effect >= 1 ||
      !Number.isSafeInteger(row.seednum) || row.seednum < 0) throw Error('作物原版配置不完整');
  for (const key of products) if (row[key + 'num'] > 0 && !B.item[row[key + 'item']]) throw Error('作物产出缺少原版物品配置');
  return row;
}
function factor(row, houseID) {return row.speed.includes(Number(houseID)) ? 1 - row.effect : 1;}
function phase(crop, houseID, now) {
  const row = seed(crop.seed);
  if (crop.dead) return 0;
  if (!Number.isSafeInteger(crop.plantedAt) || crop.plantedAt < 0) throw Error('作物种植时间无效');
  if (!Number.isSafeInteger(crop.boosts || 0) || (crop.boosts || 0) < 0) throw Error('作物催熟次数无效');
  let elapsed = Math.max(0, (now - crop.plantedAt) / 1000) + (crop.boosts || 0) * B.home_plant_details[2].num, stage = 1;
  // No inferred random delays or bonuses are added.
  for (const key of durations) {
    const duration = row[key] * factor(row, houseID);
    if (!duration || elapsed < duration || stage === 7) break;
    elapsed -= duration; stage++;
  }
  return stage;
}
function nativeCrop(crop, houseID, now) {
  return {m: {id: Number(crop.seed), s: phase(crop, houseID, now), t: crop.plantedAt / 1000, c: crop.boosts || 0, pt: 0}};
}
function harvest(crop, houseID, now) {
  const row = seed(crop.seed), stage = phase(crop, houseID, now);
  if (stage < 4) throw Error(stage === 0 ? '作物已死亡，请先清理' : '作物尚未成熟');
  const key = products[stage - 4], result = {[row[key + 'item']]: row[key + 'num']};
  if (!Number.isSafeInteger(row[key + 'num']) || row[key + 'num'] <= 0) throw Error('当前成熟阶段没有有效原版产出');
  // seednum is the seed returned on harvesting, not the sowing cost. Rare seed
  // descriptions explicitly say that no seed is returned (seednum = 0).
  if (row.seednum > 0) result[row.seed] = (result[row.seed] || 0) + row.seednum;
  return result;
}
module.exports = {B, integer, houseType, landCount, initialLands, seed, factor, phase, nativeCrop, harvest};
