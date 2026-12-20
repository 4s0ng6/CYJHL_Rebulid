const B = require('../config/battle-config.json').tables;
const {integer, quantity} = require('../consumable-quantity.cjs');
const healing = new Set([2, 3, 6, 23, 25]);

function plan(role, p, createPlayer, coinBags) {
  const id = integer(p.itemID), n = quantity(p.itemNum), item = B.item[id];
  const owned = role?.itemObj?.[id];
  if (!item || item.Type !== 2 || !Number.isSafeInteger(n) ||
      !Number.isSafeInteger(owned) || owned < n) return null;
  const b = role.baseValueAy, values = {}, rewardArray = {};
  if (item.Effect === 13 && Object.hasOwn(coinBags, id)) {
    const bag = coinBags[id];
    let reward = 0;
    if (Array.isArray(bag)) {
      // One independent roll per bag. Bound work for corrupted legacy counts.
      if (!bag.length || n>10000) return null;
      const crypto = require('node:crypto');
      for (let i=0;i<n;i++) reward+=bag[crypto.randomInt(bag.length)];
    } else reward=bag*n; // Endless retains its own fixed denominations.
    if (!Number.isSafeInteger(b[35]) || b[35] < 0 || !Number.isSafeInteger(reward) ||
        !Number.isSafeInteger(b[35] + reward)) return null;
    values[35] = b[35] + reward;
    rewardArray[4001] = reward;
  } else {
    if (!healing.has(item.Effect)) return null;
    const entity = createPlayer(role);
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
module.exports = {plan};
