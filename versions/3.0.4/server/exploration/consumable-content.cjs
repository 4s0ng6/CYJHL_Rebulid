const B = require('../config/battle-config.json').tables;
const {integer, quantity} = require('../consumable-quantity.cjs');
const medicine = require('../medicine.cjs');

function inspect(role, p, createPlayer, coinBags) {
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
    if (![2,3,6,23,25,33].includes(item.Effect)) return null;
    const heal = medicine.plan(item, n, b, createPlayer(role));
    if (!heal?.values) return heal;
    Object.assign(values, heal.values);
  }
  return {id, n, values, rewardArray};
}
// Callers that only apply a successful plan must never debit a full role.
function plan(...args) {
  const result = inspect(...args);
  return result?.values ? result : null;
}
module.exports = {inspect, plan};
