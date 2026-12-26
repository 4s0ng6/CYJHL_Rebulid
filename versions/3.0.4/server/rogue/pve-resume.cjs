'use strict';

// Only these fields change before a PVE result is submitted. The world role,
// map, rolled opponents, quests, treasure and skill data are never replayed.
const revisions = require('../battle/role-revisions.cjs');
const B = require('../config/battle-config.json').tables;
const amount = n => Number.isSafeInteger(n) && n >= 0;
function values(run) {
  const b = run.role.baseValueAy;
  return [b[27], b[28], b[29], b[35], run.useCoins ?? 0];
}
function begin(fight) {
  const run = fight.run;
  // A direct retry starts from the current ledger. Only returning through
  // exploration history abandons an unsubmitted attempt.
  delete run.pveResume;
  return {
    version:1, id:fight.localSpecialBattleID, binding:fight.roleRevisions,
    started:run.started, itemKey:run.mapData.td.itemKey,
    before:values(run), items:{},
  };
}
function save(fight, itemID) {
  const run = structuredClone(fight.run);
  const data = fight.resume;
  if (itemID) {
    const remaining = run.role.itemObj[itemID];
    const row = data.items[itemID] ??= [remaining + 1, remaining];
    row[1] = remaining;
  }
  // Make the undo record durable in the very same write as the action.
  // A normal settlement replaces the draft with the clean live run.
  run.pveResume = structuredClone({...data, after:values(run)});
  return run;
}
function pending(run, roleID) {
  const data = run.pveResume;
  if (!data || data.version !== 1 || typeof data.id !== 'string' || !data.id ||
      data.started !== run.started || typeof data.itemKey !== 'string' || !data.itemKey ||
      data.itemKey !== run.mapData.td.itemKey ||
      !data.binding?.[roleID] || !revisions.matches(data.binding)) return;
  const {before, after, items} = data;
  const current = values(run);
  if (![before,after].every(row => Array.isArray(row) && row.length === 5 && row.every(amount)) ||
      !current.every((n,i) => n === after[i]) || !items || typeof items !== 'object' || Array.isArray(items)) return;
  for (const [id,row] of Object.entries(items)) {
    if (B.item[id]?.Type !== 2 || !Array.isArray(row) || row.length !== 2 || !row.every(amount) ||
        row[0] <= row[1] || run.role.itemObj[id] !== row[1]) return;
  }
  return data;
}
function restore(run, roleID, fight) {
  if (fight && (fight.pvp || fight.settled || fight.settlementPending ||
      fight.invalidatedByRoleRevision || fight.localSpecialBattleID !== run.pveResume?.id)) return;
  const data = pending(run, roleID);
  if (!data) return;
  const {before, items} = data, b = run.role.baseValueAy;
  [b[27], b[28], b[29], b[35], run.useCoins] = before;
  for (const [id,[n]] of Object.entries(items)) run.role.itemObj[id] = n;
  delete run.pveResume;
  return data.id;
}
module.exports = {begin, save, pending, restore};

