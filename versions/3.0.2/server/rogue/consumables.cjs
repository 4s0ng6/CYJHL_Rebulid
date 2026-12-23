const consumables = require('../exploration/consumable-content.cjs');
const {coinBags} = require('../../client/rules/rogue-silver.js');
function plan(role,p,createPlayer = require('../battle-runtime.cjs').player) {
  return consumables.plan(role,p,createPlayer,coinBags);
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
      role.rogueRun.mapData.td.itemKey=require('node:crypto').randomUUID();
    });
  } catch (error) {
    if (error !== invalid) throw error;
    return {eRet: 0, message: invalid.message};
  }
  const run = store.get().rogueRun;
  return {...R.current(run), localRogueItemKey:p.localRogueItemKey,
    ...(Object.keys(applied.rewardArray).length ? {rewardArray: applied.rewardArray} : {}),
    note: {rogueCh: R.delta(run)}};
}
module.exports = {rpc, plan};
