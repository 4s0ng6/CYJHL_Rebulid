const B = require('../config/battle-config.json').tables;
const {integer, quantity} = require('../consumable-quantity.cjs');
const healing = new Set([2, 3, 6, 23, 25]);
const coinBags = {9607: 1000, 9608: 3000};

function plan(role, p) {
  const id = integer(p.itemID), n = quantity(p.itemNum), item = B.item[id];
  const owned = role?.itemObj?.[id];
  if (!item || item.Type !== 2 || !Number.isSafeInteger(n) ||
      !Number.isSafeInteger(owned) || owned < n) return null;
  const b = role.baseValueAy, values = {}, rewardArray = {};
  if (item.Effect === 13 && Object.hasOwn(coinBags, id)) {
    const reward = coinBags[id] * n;
    if (!Number.isSafeInteger(b[35]) || b[35] < 0 || !Number.isSafeInteger(reward) ||
        !Number.isSafeInteger(b[35] + reward)) return null;
    values[35] = b[35] + reward;
    rewardArray[4001] = reward;
  } else {
    if (!healing.has(item.Effect)) return null;
    const entity = require('../battle-runtime.cjs').player(role);
    const add = (index, amount, limit) => {
      if (!Number.isFinite(b[index]) || b[index] < 0 || !Number.isFinite(amount) || amount < 0 ||
          !Number.isFinite(amount * n) || !Number.isFinite(limit) || limit < 0) return false;
      values[index] = Math.min(limit, b[index] + amount * n);
      return Number.isFinite(values[index]);
    };
    if (item.Effect === 2 && !add(27, Number(item.Data1), entity.hp.limit)) return null;
    if (item.Effect === 3 && !add(29, Number(item.Data1), entity.mp.limit)) return null;
    if (item.Effect === 6 && !add(28, Number(item.Data1), entity.hp.finalValue)) return null;
    if (item.Effect === 25 && (!add(27, Number(item.Data1), entity.hp.limit) ||
        !add(29, Number(item.Data2), entity.mp.limit))) return null;
    if (item.Effect === 23) {
      if (![entity.hp.finalValue, entity.mp.finalValue].every(v => Number.isFinite(v) && v >= 0)) return null;
      values[27] = values[28] = entity.hp.finalValue;
      values[29] = entity.mp.finalValue;
    }
  }
  return {id, n, values, rewardArray};
}

function rpc(method, p = {}) {
  if (method !== 'rgUseItem') return null;
  const store = require('../store.cjs'), R = require('./state.cjs');
  const invalid = Error('道具、数量或当前库存无效');
  let applied;
  try {
    store.update(role => {
      const target = role.rogueRun?.role;
      // Validate the transaction draft and construct the native entity once.
      // Refusal exits before revision changes or any durable write.
      applied = plan(target, p);
      if (!applied) throw invalid;
      target.itemObj[applied.id] -= applied.n;
      Object.assign(target.baseValueAy, applied.values);
    });
  } catch (error) {
    if (error !== invalid) throw error;
    return {eRet: 0, message: invalid.message};
  }
  const run = store.get().rogueRun;
  return {...R.current(run), ...(Object.keys(applied.rewardArray).length ? {rewardArray: applied.rewardArray} : {}),
    note: {rogueCh: R.delta(run)}};
}
module.exports = {rpc};
