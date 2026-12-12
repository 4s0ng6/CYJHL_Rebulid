// Original formula results tables are absent: no substitute output or costs.
const store = require('./store.cjs');
const formulas = require('./config/battle-config.json').tables.formula;
const inventory = require('./gameplay-inventory.cjs');
const methods = new Set(['beginMake','beginMakeMedicine','endMake','endMakeMedicine']);
function cancelPending() {
  const job = store.get().crafting;
  if (!job) return null;
  const cfg = formulas[job.formulaID], n = job.itemNum;
  if (!cfg || job.itemID !== cfg.id || job.type !== (cfg.type===5?3:2) || !Number.isSafeInteger(n) || n<1 || n>999)
    throw Error('旧制作记录不完整，任务和材料保持原状，请联系管理员');
  const refund = {};
  for (let i=1;i<=6;i++) {
    const id=cfg['material'+i], amount=cfg['num'+i]*n;
    if (id && amount) refund[id]=(refund[id]||0)+amount;
  }
  store.update(role=>{
    for (const [id,amount] of Object.entries(refund)) inventory.change(role,id,amount);
    delete role.crafting;
  });
  return refund;
}
function unavailable(refund) {
  return {
    eRet: 0,
    localUnsupported: true,
    craftingUnavailable: true,
    ...(refund ? {craftingRefund:refund} : {}),
    message: refund
      ? '未完成的制作任务已取消，材料已全额退回；原版结果表补齐前暂不开放制作'
      : '原版制作结果表尚未补齐，制作与炼药暂未开放，不会扣除材料或金条',
  };
}
function rpc(method) {
  return methods.has(method) ? unavailable(cancelPending()) : null;
}
module.exports = {rpc,cancelPending};
