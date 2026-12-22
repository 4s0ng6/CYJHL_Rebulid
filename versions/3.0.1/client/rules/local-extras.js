// Optional conveniences. The base build omits this file and its installers.
(function (root) {
  'use strict';
  const expandedCapacity = () => 999;
  const permanentInn = '38:permanent';

  function addTreasures(extra, items, treasures) {
    if (items[4008]) for (const [key, row] of Object.entries(treasures)) {
      const id = 9100000 + Number(key);
      if (!items[id]) extra[id] = {...items[4008], ID:id, Name:row.name, Description:row.description,
        Type:2, Effect:0, save:0, remain:1, quality:row.rare, icon_item:items[4001].icon_item,
        BuyPrice:0, Price:0, rogueTreasureID:Number(key)};
    }
  }

  function ownedTreasures(items, bag, count = n => n) {
    const result = {};
    for (const [id, item] of Object.entries(bag || {})) {
      const treasure = items?.[id]?.rogueTreasureID;
      if (!treasure) continue;
      const n = count(item);
      if (n > 0) result[treasure] = n;
    }
    return result;
  }

  // Skipping a lock never skips the original walker encounter.
  const skippedLockEvent = killed => killed.some(id => id === 13020 || id === 13064) ? 0 : 4;

  const extras = Object.freeze({expandedCapacity, permanentInn, addTreasures, ownedTreasures, skippedLockEvent});
  if (typeof module === 'object' && module.exports) module.exports = extras;
  else root.MapleLocalExtras = extras;
})(globalThis);
