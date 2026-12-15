'use strict';

const tables = require('./config/battle-config.json').tables;
const constants = require('./config/constants.json');
const limit = constants[45];
const clamp = value => Math.max(-limit, Math.min(limit, value));

function points(map, id) {
  if (map === undefined) return 0;
  if (!map || typeof map !== 'object' || Array.isArray(map)) return NaN;
  const value = Object.hasOwn(map, id) ? map[id] : 0;
  return Number.isSafeInteger(value) && Math.abs(value) <= limit ? value : NaN;
}

// TaskModel.finishTaskAddLikeness sends group changes to setSchoolIntimacy
// with NPC -1. Excess group points never spill over to a particular NPC.
function plan(role, text) {
  if (text === '0') return [];
  if (typeof text !== 'string' || !Number.isSafeInteger(limit) || limit <= 0) return null;
  const updates = [];
  for (const entry of text.split('|')) {
    if (!/^(?:0,[1-9]\d*|[1-9]\d*,0),-?[1-9]\d*$/.test(entry)) return null;
    const [group, npc, delta] = entry.split(',').map(Number);
    const field = group ? 'schoolIntimacyMap' : 'intimacyMap';
    const id = group || npc;
    if (!Number.isSafeInteger(id) || !Number.isSafeInteger(delta) || (npc && !tables.npc[npc])) return null;
    if (!Number.isFinite(points(role[field], id))) return null;
    updates.push({field, id, delta});
  }
  return updates;
}

function apply(role, updates) {
  for (const {field, id, delta} of updates) {
    const current = points(role[field], id);
    if (!Number.isFinite(current)) throw Error('任务好感度记录异常，已保留原数据');
    (role[field] ??= {})[id] = clamp(current + delta);
  }
}

// Match IntimacyModel.getIntimacy without putting a role into the browser's
// UserModel singleton. Only the two underlying point maps are persisted.
function effective(role, id) {
  const npc = tables.npc[id], evil = role.baseValueAy[22];
  if (!npc || !Number.isFinite(evil)) return NaN;
  require('./battle-runtime.cjs').init();
  const morality = require('./original.cjs').originalRequire('CFMgr').getItmcData(evil);
  let value = points(role.intimacyMap, id) + morality?.[npc.Camp];
  for (const group of npc.group) if (group > 0) value += points(role.schoolIntimacyMap, group);
  if (Number(role.schoolLevelFlag) === 1 && npc.menpai === role.baseValueAy[23]) value += constants[54];
  return clamp(value);
}

module.exports = {plan, apply, effective};
