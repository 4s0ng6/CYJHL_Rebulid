// Native contracts: SkinModel, SkinActiveShopItem/UI, SkinItem and
// InventoryModel in the original scripts/scripts3 bundles. No payment SDK.
const store = require('./store.cjs');
const B = require('./config/battle-config.json').tables;
const inventory = require('./gameplay-inventory.cjs');
const methods = new Set([
  'getSkillSkinShop', 'refreshSkillSkinShop', 'buySkillSkinShop',
  'getSkillSkinActiveShop', 'buySkillSkinActiveShop',
  'equipSkillSkin', 'removeSkillSkin',
]);
const fail = message => ({eRet: 0, localUnsupported: true, message});
const validID = value => (typeof value === 'number' || typeof value === 'string') &&
  /^\d+$/.test(String(value)) && Number.isSafeInteger(Number(value)) && Number(value) > 0;

function state(role) {
  const saved = role.skillSkinData || {}, skinData = {};
  for (const [id, value] of Object.entries(saved.skinData || {}))
    if (validID(id) && Number.isFinite(Number(value)) && Number(value) > 0)
      skinData[id] = Number(value);
  // The native skin table links old appearances to newly introduced variants.
  // Keep unknown ownership IDs so a content update never destroys possessions.
  const queue = Object.keys(skinData), seen = new Set();
  for (const id of queue) {
    if (seen.has(String(id))) continue;
    seen.add(String(id));
    for (const linked of B.skillskin[id]?.unlock || []) if (B.skillskin[linked]) {
      skinData[linked] ||= 1;
      queue.push(String(linked));
    }
  }
  const weapToSkinData = {};
  for (const [skill, id] of Object.entries(saved.weapToSkinData || {}))
    if (validID(skill) && validID(id) && skinData[id] && B.skillskin[id]?.skill === Number(skill))
      weapToSkinData[skill] = Number(id);
  return {skinData, weapToSkinData};
}
function migrate(role) {
  const data = state(role);
  if (JSON.stringify(role.skillSkinData) === JSON.stringify(data)) return false;
  role.skillSkinData = data;
  return true;
}
function grant(role, id) {
  const before = state(role).skinData;
  role.skillSkinData = state(role);
  role.skillSkinData.skinData[id] = 1;
  role.skillSkinData = state(role);
  return Object.fromEntries(Object.entries(role.skillSkinData.skinData).filter(([key]) => !before[key]));
}
function activeRows() {
  const original = B.active[72];
  return Object.values(B.skillskin_shop).filter(row => row.type === 2 &&
    B.skillskin[row.item] && row.ontime === original.begintime[0] && row.offtime === original.endtime[0] &&
    Number.isSafeInteger(row.price) && row.price >= 0);
}
const campaign = rows => rows.map(row => `${row.id}:${row.ontime}:${row.offtime}`).sort().join('|');
function discountAvailable(role, rows) {
  return !role.skillSkinShop?.activeDiscounts?.[campaign(rows)];
}
function canBuy(role) {
  // Match SkinModel.isActiveCanBuy, including its strict > 100 and > 1 checks.
  if (require('./progression.cjs').cycle(role)[0] > 1) return true;
  return require('./martial-evaluation.cjs').artLevel(role) > Number(B.constant[543].Date);
}
function canEquip(role, skill) {
  if (role.skillMap?.[skill]?.[0] > 0) return true;
  // Knacks can replace an ultimate without adding an entry to skillMap.
  const grasps = role.skillGrasp?.skillGrasp || {};
  for (const [parent, owned] of Object.entries(grasps)) {
    if (!(role.skillMap?.[parent]?.[0] > 0)) continue;
    for (const id of owned.slot || []) {
      const knack = B.skill_Trick[id];
      if (knack?.type === 9 && knack.Trick_use_quality <= owned.rare &&
          knack.skill.includes(Number(parent)) && knack.parameterM.includes(skill)) return true;
    }
  }
  return false;
}
function createService({now = Date.now} = {}) {
  function rpc(method, p = {}) {
    const item = method === 'useItem' && B.item[Number(p.itemID)];
    if (!methods.has(method) && !(item?.Type === 2 && item.Effect === 67)) return null;
    if (['getSkillSkinShop', 'refreshSkillSkinShop', 'buySkillSkinShop'].includes(method))
      return fail('外观随机商店缺少原版刷新价格与货架生成规则，暂未开放；已有外观仍可在武学界面装备');
    const role = store.get(), data = state(role);
    if (method === 'useItem') {
      const id = Number(item.Data1), n = Number(p.itemNum ?? 1);
      if (!B.skillskin[id] || n !== 1 || inventory.count(role, item.ID) < 1)
        return fail('外观礼盒数量或配置无效');
      if (data.skinData[id]) return fail('已经拥有该武学外观，礼盒未消耗');
      let rewardSkillSkin;
      store.update(r => {inventory.change(r, item.ID, -1); rewardSkillSkin = grant(r, id);});
      return {eRet: 1, itemID: item.ID, itemNum: 1, rewardSkillSkin};
    }
    if (method === 'equipSkillSkin') {
      const id = Number(p.id), skill = Number(p.skillId);
      if (!validID(p.id) || !validID(p.skillId) || !data.skinData[id] || B.skillskin[id]?.skill !== skill)
        return fail('未拥有此武学外观或外观与武学不匹配');
      if (!canEquip(role, skill)) return fail('尚未学会此外观对应的武学');
      if (data.weapToSkinData[skill] !== id)
        store.update(r => {r.skillSkinData = state(r); r.skillSkinData.weapToSkinData[skill] = id;});
      return {eRet: 1, skillSkinWeap: {[skill]: id}};
    }
    if (method === 'removeSkillSkin') {
      if (!validID(p.skillId) || !B.skill[Number(p.skillId)]) return fail('武学编号无效');
      const skill = Number(p.skillId);
      if (data.weapToSkinData[skill])
        store.update(r => {r.skillSkinData = state(r); delete r.skillSkinData.weapToSkinData[skill];});
      return {eRet: 1, skillSkinWeap: {[skill]: 0}};
    }
    const window = require('./activity-schedule.cjs').windowFor(72,now());
    const rows = window.open ? activeRows() : [];
    if (!rows.length) return fail('当前没有开放中的武学外观活动');
    if (method === 'getSkillSkinActiveShop')
      return {eRet: 1, endTime: window.end,
        shopDatas: rows.map(row => Number(row.id)), isSelect: Number(discountAvailable(role, rows))};
    const ids = p.ids;
    if (!Array.isArray(ids) || !ids.length || ids.some(id => !validID(id)) || new Set(ids.map(Number)).size !== ids.length)
      return fail('请选择有效且不重复的外观商品');
    const selected = ids.map(id => rows.find(row => Number(row.id) === Number(id)));
    if (selected.some(row => !row)) return fail('商品已下架或活动尚未开放');
    if (selected.some(row => data.skinData[row.item])) return fail('已经拥有所选外观，未重复扣款');
    const sale = B.skillskin_shop_sale[1], batch = ids.length > 1;
    if (batch && (ids.length !== sale.number || selected.some(row => row.price <= 0) || !discountAvailable(role, rows)))
      return fail('本期批量优惠不可用或选择数量不符');
    if (!canBuy(role)) return fail('当前角色尚未满足原版外观活动购买条件');
    const total = selected.reduce((sum, row) => sum + row.price, 0), price = batch ? total * sale.sale / 100 : total;
    if (!Number.isSafeInteger(price) || price < 0) return fail('商品价格配置无效');
    if (inventory.count(role, 1) < price) return fail('金条不足');
    let rewardSkillSkin = {};
    store.update(r => {
      inventory.change(r, 1, -price);
      for (const row of selected) Object.assign(rewardSkillSkin, grant(r, row.item));
      if (batch) {
        r.skillSkinShop ||= {};
        r.skillSkinShop.activeDiscounts ||= {};
        r.skillSkinShop.activeDiscounts[campaign(rows)] = true;
      }
    });
    return {eRet: 1, rewardSkillSkin, isSelect: Number(discountAvailable(store.get(), rows))};
  }
  return {rpc};
}
module.exports = {state, migrate, canEquip, createService, ...createService()};
