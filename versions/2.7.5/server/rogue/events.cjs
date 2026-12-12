// Interpret the event's original choice program. Validate all costs first so
// declining an unaffordable choice never consumes another resource.
const R = require("./state.cjs"),
  { B } = R;
function choose(run, t, index, wonBattle = false) {
  const r = run.role,
    b = r.baseValueAy;
  const steps =
    String(t.trigger)
      .split("|")
      [index]?.split("&")
      .map((x) => x.split(",").map(Number)) || [];
  for (const [op, id, n] of steps) {
    if (op === 1 && (id === 4001 ? b[35] : r.itemObj[id] || 0) < n)
      return { eRet: 0, message: "当前资源不足" };
    if (op === 5 && !(r.treasure[id] > 0))
      return { eRet: 0, message: "尚未取得所需宝物" };
  }
  // Combat-linked rewards execute only after a server-confirmed victory.
  if (steps.some((x) => x[0] === 13)) {
    run.mapData.td.fs = 1;
    run.pendingEvent = steps.filter((x) => x[0] !== 13);
    return { eRet: 1, index };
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
  };
  for (const [op, id, n, ...rest] of steps) {
    switch (op) {
      case 1:
        if (id === 4001) {
          require('./commerce.cjs').changeCoins(run, -n);
        } else r.itemObj[id] -= n;
        break;
      case 2:
        if (!B.item[id]) break;
        response.note||={rogueCh:{}};
        require('./commerce.cjs').grant(run,1,id,n,response,wonBattle);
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
      case 9: {
        const rarities = [id, n, ...rest].filter(Number.isFinite),
          choices = [];
        for (let i = 0; i < 3; i++) {
          const value = R.loot(run, op === 7 ? 1 : 2, rarities, choices);
          if (value !== null) choices.push(value);
        }
        if (choices.length) run.mapData.td.zd.push(choices);
        break;
      }
      case 10: {
        const weapons = Object.values(B.item).filter(
          (x) =>
            [1, 21].includes(x.Type) &&
            x.EquipType === 1 &&
            { 1: 7, 2: 5, 3: 6, 4: 8, 5: 9, 6: 4 }[x.WeaponType] ===
              require("../battle-runtime.cjs").player(r).skillTypeEquipped &&
            x.equiplevel <= 600,
        );
        const item = weapons.length ? R.pick(weapons) : null;
        if (item) {
          response.note||={rogueCh:{}};
          require('./commerce.cjs').grant(run,1,item.ID,1,response);
        }
        break;
      }
      case 11: {
        const rare = id || 1,
          treasure = R.loot(run, 1, [rare]);
        if (treasure) addTreasure(Number(String(treasure).slice(2)));
        break;
      }
      case 12: {
        const e = require("../battle-runtime.cjs").player(r);
        b[27] = b[28] = e.hp.finalValue;
        b[29] = e.mp.finalValue;
        break;
      }
    }
  }
  return response;
}
function afterWin(run) {
  if (run.robbery) {
    delete run.robbery; run.mapData.ir=1;
    const response={rewardArray:{},note:{rogueCh:{}}};
    for (const [id,entry] of Object.entries(run.mapData.td.ed))
      if(B.rogue_store[id]?.type===1)entry[0]=0;
    return response;
  }
  if (!run.pendingEvent) return {};
  const trigger = run.pendingEvent.map((x) => x.join(",")).join("&");
  delete run.pendingEvent;
  return choose(run, { trigger }, 0, true);
}
module.exports = { choose, afterWin };
