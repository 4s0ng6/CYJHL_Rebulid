const consumables = require('../exploration/consumable-content.cjs');
const {coinBags} = require('../../client/rules/rogue-silver.js');
const {integer} = require('../consumable-quantity.cjs');
const {mapEffect} = require('../medicine.cjs');
function plan(role,p,createPlayer = require('../battle-runtime.cjs').player) {
  return consumables.plan(role,p,createPlayer,coinBags);
}
// A legacy JSON null has no trustworthy numeric value. Only an explicit
// full restore replaces all three slots independently of their old values.
// Keep the raw tuple with this run. Reading history never spends or repairs.
function inspect(run, p, item) {
  const role = run?.role, b = role?.baseValueAy, create = require('../battle-runtime.cjs').player;
  const raw = Array.isArray(b) && b.slice(27,30);
  if (!raw || !raw.includes(null) || !item || mapEffect(item)!==23)
    return consumables.inspect(role,p,create,coinBags);
  if (!role.isRogueRole || run.initState!==3 || run.pveResume || Object.hasOwn(run,'legacyVitalsBeforeMedicine') ||
      ![b[11],b[12]].every(n=>Number.isFinite(n) && n>0) ||
      ![b[27],b[28],b[29]].every(n=>n===null || Number.isSafeInteger(n) && n>=0)) return null;
  const baseValueAy = b.slice();
  for (const i of [27,28,29]) if (b[i]===null) baseValueAy[i]=0;
  const heal = consumables.inspect({...role,baseValueAy},p,create,coinBags);
  if (![27,28,29].every(i=>Number.isSafeInteger(heal?.values?.[i]) && heal.values[i]>0)) return null;
  return {...heal,previousVitals:raw};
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
      applied = inspect(role.rogueRun, p, R.B.item[integer(p.itemID)]);
      if (!applied?.values) throw invalid;
      if (applied.previousVitals) role.rogueRun.legacyVitalsBeforeMedicine = applied.previousVitals;
      target.itemObj[applied.id] -= applied.n;
      Object.assign(target.baseValueAy, applied.values);
      role.rogueRun.mapData.td.itemKey=require('node:crypto').randomUUID();
    });
  } catch (error) {
    if (error !== invalid) throw error;
    if (applied?.message) {
      const {attrch} = R.delta(store.get().rogueRun);
      return {eRet:0, message:applied.message, localUnsupported:true,
        localRogueItemKey:p.localRogueItemKey, note:{rogueCh:{attrch}}};
    }
    return {eRet: 0, message: invalid.message};
  }
  const run = store.get().rogueRun;
  return {...R.current(run), localRogueItemKey:p.localRogueItemKey,
    ...(Object.keys(applied.rewardArray).length ? {rewardArray: applied.rewardArray} : {}),
    note: {rogueCh: R.delta(run)}};
}
module.exports = {rpc, plan};
