// Interpret the event's original choice program. Validate all costs first so
// declining an unaffordable choice never consumes another resource.
const R = require("./state.cjs"),
  { B } = R;
function choose(run, t, index) {
  const r = run.role,
    b = r.baseValueAy;
  const steps =
    String(t.trigger)
      .split("|")
      [index]?.split("&")
      .map((x) => x.split(",").map(Number)) || [];
  const paid = steps.some(([op]) => [1,3,4,5].includes(op));
  const commerce=require('./commerce.cjs');
  if (paid && steps.some(([op])=>[5,6,7,11].includes(op)) && !commerce.validTreasures(r))
    return {eRet:0,message:'宝物记录异常，已保留原数据'};
  for (const [op, id, n] of steps) {
    // Paid fixed exchanges must deliver the named item. Repeated free and
    // post-battle encounters can still finish with an already owned reward.
    if (paid && op===6 && (!B.rogue_item[id] || r.treasure[id]>0))
      return {eRet:0,message:'已持有该宝物，请选择其他选项'};
    if (op === 1 && !(id === 4001 ? commerce.validCoins(run,-n) : commerce.validInventory(r,id,-n)))
      return { eRet: 0, message: "当前资源不足" };
    if (op === 5 && !(r.treasure[id] > 0))
      return { eRet: 0, message: "尚未取得所需宝物" };
  }
  const forge=steps.some(([op])=>op===10);
  const offer=forge && commerce.eventOffer(r);
  if (forge && !offer) return {eRet:0,message:'没有可以强化的装备'};
  // Combat-linked rewards execute only after a server-confirmed victory.
  if (steps.some((x) => x[0] === 13)) {
    run.mapData.td.fs = 1;
    run.pendingEvent = steps.filter((x) => x[0] !== 13);
    return { eRet: 1, index };
  }
  // 女人花 grants one item directly in the event response. The numbers
  // after 7/9 constrain rarity, not the number of cards. Draw before costs
  // so an empty pool never charges silver, HP or MP. Combat draws wait for
  // afterWin and must still allow a cleared node to finish if exhausted.
  const rewards = new Map(), reserved = run.mapData.td.zd.flat();
  for (const step of steps) {
    const [op,...rarities] = step;
    if (op !== 7 && op !== 9 && op !== 11) continue;
    const value = R.loot(run,op === 9 ? 2 : 1,rarities,reserved);
    if (value === null) {
      if (paid) return {eRet:0,message:'没有满足条件的奖励'};
      continue;
    }
    reserved.push(value);
    rewards.set(step,value);
  }
  const response = {
    eRet: 1,
    index,
    rewardArray: {},
    rewardTreasure: {},
    booksObj: {},
  };
  const addTreasure = (id) => {
    if (!R.acquire(r, id)) return;
    response.rewardTreasure[id] = (response.rewardTreasure[id] || 0) + 1;
    // A trch removal overrides the default full-bag delta. Include the
    // replacement in the same notification, including 9998 → 9999.
    if (response.note?.rogueCh.trch) response.note.rogueCh.trch[id]=r.treasure[id];
  };
  for (const step of steps) {
    const [op, id, n] = step;
    switch (op) {
      case 1:
        if (id === 4001) {
          commerce.changeCoins(run, -n);
        } else r.itemObj[id] -= n;
        break;
      case 2:
        if (!B.item[id]) break;
        response.note||={rogueCh:{}};
        // A fight gates the fixed option payout. Only the separate node drop gets the bonus.
        commerce.grant(run,1,id,n,response);
        break;
      case 3:
        b[27] = Math.max(1, Math.floor(b[27] * (1 - id / 100)));
        break;
      case 4:
        b[29] = Math.max(0, Math.floor(b[29] * (1 - id / 100)));
        break;
      case 5:
        if (--r.treasure[id] <= 0) delete r.treasure[id];
        (response.note ||= { rogueCh: {} }).rogueCh.trch = {
          ...(response.note.rogueCh.trch || {}),
          [id]: r.treasure[id] || 0,
        };
        break;
      case 6:
        addTreasure(id);
        break;
      case 7:
      case 11:
        if (rewards.has(step)) addTreasure(Number(rewards.get(step).slice(2)));
        break;
      case 9: {
        if (rewards.has(step)) {
          response.note ||= {rogueCh:{}};
          commerce.grant(run,3,rewards.get(step),1,response);
        }
        break;
      }
      case 10:
        commerce.upgrade(run,offer,response);
        break;
      case 12: {
        const e = require("../battle-runtime.cjs").player(r);
        b[27] = b[28] = e.hp.finalValue;
        b[29] = e.mp.finalValue;
        break;
      }
    }
  }
  // The native reward queue checks for the field itself. An empty object
  // would enqueue a treasure or book panel even on a rest/decline branch.
  for (const key of ['rewardTreasure','booksObj'])
    if (!Object.keys(response[key]).length) delete response[key];
  return response;
}
function afterWin(run) {
  if (run.robbery) {
    require('./store.cjs').afterRobbery(run);
    return {rewardArray:{},note:{rogueCh:{}}};
  }
  if (!run.pendingEvent) return {};
  const trigger = run.pendingEvent.map((x) => x.join(",")).join("&");
  delete run.pendingEvent;
  return choose(run, { trigger }, 0);
}
module.exports = { choose, afterWin };
