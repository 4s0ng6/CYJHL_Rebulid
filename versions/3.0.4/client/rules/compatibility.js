// Permanent interpretations of gaps in the captured server rules.
// Inputs are validated by the owning feature. No stores, clocks or random state.
(function (root) {
  'use strict';
  const hookAliases = Object.freeze(['GetOnHookInfo','checkOnHook']);
  const woodRule = 'cycle-end-v1';
  const weeklyRogueEntries = 600;
  const legacyWood = 'legacy-start-tier';
  const randomPolicy = 'local-uniform-documented-ranges-v1';

  // Native world balances. Only the server normalizes persisted data.
  const maximum = Object.freeze({experience:10_000_000_000, potentials:1_500_000_000, coins:1_500_000_000});
  const limits = Object.freeze({18:maximum.experience,34:maximum.potentials,35:maximum.coins});
  function capBalances(role) {
    let changed = false;
    for (const key in limits) {
      const value = role.baseValueAy[key];
      if (Number.isFinite(value) && value > limits[key]) {
        role.baseValueAy[key] = limits[key];
        changed = true;
      }
    }
    return changed;
  }
  function psychIcon(coin) {
    return {...coin, ID:9300001, Name:'localResourcePsych'};
  }

  // Native artifact icons have no matching actor sprites. Keep combat fields intact.
  const equipmentLooks = Object.freeze({7761:1514,7762:1101,7763:1001,7764:1201,7765:1301,7766:1401});
  // Older builds saved item 7762 as a skin. Row 6 has the same 1101 appearance.
  const legacyWeaponSkin = 7762, basicWeaponSkin = 6;
  function displayRow(table, id, row) {
    if (table === 'item' && row && Object.hasOwn(equipmentLooks,id))
      return {...row, equip:equipmentLooks[id], equip1:equipmentLooks[id]};
    if (table === 'checkpoint' && !row && [40075,40076,40077,40078].includes(Number(id)))
      return {ID:Number(id), num:0, npc:[], activation:'0', tip1:0, tip2:0};
    return row;
  }

  // The selector awards a sealed item. Its unspecified quality odds cannot
  // be inferred from a fixed-quality box or the unrelated fusion table.
  const crystals = Object.freeze({
    random:10412, select:10509,
    rare:Object.freeze([10317,10318,10319,10320,10321,10322,10323]),
    gifts:Object.freeze([10510,10511,10512,10513,10514,10515,10516]),
    descriptions:Object.freeze({
      2305635:'开启后随机获得一颗珍品魂晶。七种类型等概率，批量开启时逐箱抽取。',
      2305732:'可从锋刃、湮灭、不朽、无相、神农、太虚、兵甲魂晶礼盒中自选一个。礼盒存入背包，品质概率尚未核实，暂不可开启。',
    }),
  });

  // RoleOtherInfo treats zero as the current component. Never combine peaks
  // observed at different times or count foster wisdom and reading twice.
  function wisdomPair(saved, current, refresh) {
    if (!Array.isArray(saved) || saved.length !== 2 || !saved.every(n => Number.isFinite(n) && n >= 0))
      return current;
    const pair = [saved[0] || current[0], saved[1] || current[1]];
    return refresh && current[0] + current[1] > pair[0] + pair[1] ? current : pair;
  }

  function woodRewards(view, seconds) {
    const cycles = Math.floor(Math.max(0, Math.min(view.maxTime, seconds)) / 5);
    // A period ending exactly at expiry already earns the ordinary rate.
    let vip = 0;
    if (view.woodTier === 2) {
      const duration = view.monthCardEndAtStart - view.beginTime;
      vip = view.rule === legacyWood ? cycles : Math.min(cycles, Math.max(0, Math.ceil(duration / 5000) - 1));
    }
    const reward = key => Math.floor(((cycles - vip) * view.normal[key] + vip * view.vip[key]) * view.factor);
    return {exp:reward('exp'), potential:reward('potential')};
  }

  function dailyBooks(sortedIDs, day) {
    const size = sortedIDs.length;
    if (size < 3) throw Error('书阁每日轮换至少需要三门武学');
    return Array.from({length:3}, (_, i) => sortedIDs[((day * 3 + i) % size + size) % size]);
  }
  function startingBooks(rows) {
    const preferred = rows.filter(row => row.ultimate);
    return preferred.length ? preferred : rows;
  }
  const bookWeight = (coefficient, level) => Number(coefficient) * Number(level);

  // The original tables are contiguous. Use the last row above their upper bound.
  function initialScore(rows, level) {
    return (rows.find(row => level < row.level_up) || rows.at(-1)).integral_new;
  }
  function ratingDeltas(rows, score, opponent) {
    const gap = Math.abs(score - opponent);
    const row = rows.find(item => gap < item.level_down[1]) || rows.at(-1);
    return score >= opponent ? {win:row.win1, loss:row.false1} : {win:row.win2, loss:row.false2};
  }

  function drawRange(randomInt, min, max) {
    const n = randomInt(min, max + 1);
    if (!Number.isSafeInteger(n) || n < min || n > max) throw Error('客栈随机策略返回了区间外结果');
    return n;
  }
  function orderDishes(choices, draw) {
    const count = draw(1, Math.min(3, choices.length));
    return Array.from({length:count}, () => choices.splice(draw(0, choices.length - 1), 1)[0]);
  }

  // The dragon fights alongside the couple, but isn't a victory target.
  const completionRequired = (npc, formation, member) =>
    !(npc === 13032 && formation === 1104 && member === 13034);

  const worldOrders = Object.freeze(['buyShopItem','saleItem','exchangeItem','equipResolve','equipBatchResolve','upgradeVein','restVein',
    'BeginRecoverMP','EndRecoverMP','playerCure','ExChangeJetton','BeginRollDice','checkSpecial','rollDice']);
  const tradeKey = (role,revision) => String(role)+'-'+String(revision);
  const rules = Object.freeze({
    worldOrders, tradeKey, maximum, limits, capBalances, psychIcon, displayRow, legacyWeaponSkin, basicWeaponSkin, crystals, wisdomPair,
    hookAliases, weeklyRogueEntries, woodRule, legacyWood, woodRewards, dailyBooks, startingBooks, bookWeight,
    initialScore, ratingDeltas, randomPolicy, drawRange, orderDishes, completionRequired,
  });
  if (typeof module === 'object' && module.exports) module.exports = rules;
  else root.MapleCompatibility = rules;
})(globalThis);
