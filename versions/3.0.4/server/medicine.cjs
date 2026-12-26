'use strict';

// BattleSystem.usePotion reads (PropertyN, DataN) pairs for effect 33.
// Only the immediate recovery belongs to the map. The second pair casts
// a combat skill. Its ID is never a healing amount.
function mapEffect(item) {
  if (item.Effect !== 33) return item.Effect;
  if (item.Property2 !== 5 || !Number.isSafeInteger(item.Data2) || item.Data2 <= 0 ||
      [3,4,5].some(i => item['Property'+i] !== 0 || item['Data'+i] !== 0)) return null;
  if (item.Property1 === 4 && item.Data1 === 0) return 23;
  if (!Number.isSafeInteger(item.Data1) || item.Data1 <= 0) return null;
  return item.Property1 === 1 ? 2 : item.Property1 === 2 ? 3 : null;
}
// Both normal and exploration inventories use the same live Cocos limits.
// A valid medicine with no room to heal is distinct from a malformed
// request. Neither changes the inventory or the underlying role.
function plan(item, n, b, entity) {
  const effect = mapEffect(item), values = {};
  if (!Number.isSafeInteger(n) || n < 1 || !b) return null;
  const add = (index, amount, limit) => {
    if (!Number.isFinite(b[index]) || b[index] < 0 || !Number.isFinite(amount) || amount < 0 ||
        !Number.isFinite(amount * n) || !Number.isFinite(limit) || limit < 0) return false;
    values[index] = Math.min(limit, b[index] + amount * n);
    return Number.isFinite(values[index]);
  };
  if (effect === 23) {
    if (n !== 1 || ![b[27], b[28], b[29], entity.hp.finalValue, entity.mp.finalValue]
        .every(v => Number.isFinite(v) && v >= 0)) return null;
    values[27] = values[28] = entity.hp.finalValue;
    values[29] = entity.mp.finalValue;
  } else {
    if ((effect === 2 || effect === 25) && !add(27, item.Data1, entity.hp.limit)) return null;
    if (effect === 3 && !add(29, item.Data1, entity.mp.limit)) return null;
    if (effect === 6 && !add(28, item.Data1, entity.hp.finalValue)) return null;
    if (effect === 25 && !add(29, item.Data2, entity.mp.limit)) return null;
  }
  if (!Object.keys(values).length) return null;
  if ((item.Effect === 33 || effect === 23) && !Object.keys(values).some(i => values[i] > b[i])) {
    const reason = effect === 2 ? '气血已达当前上限' : effect === 3 ? '内力已满' : '气血、气血上限和内力已满';
    return {effect, values:null, message:reason + '，未消耗药品'};
  }
  return {effect, values};
}
module.exports = {mapEffect, plan};
