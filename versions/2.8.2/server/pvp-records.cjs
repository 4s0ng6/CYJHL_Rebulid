const fs = require('node:fs');
const path = require('node:path');
const store = require('./store.cjs');
const O = require('./original.cjs');
const file = path.join(store.dir, 'pvp-records.json');
const kinds = new Set(['cross-ranked', 'local-ranked', 'local-duel', 'tournament']);
let records = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
const archive = require('./pvp-record-archive.cjs')(store.dir, new Set(records.map(row => row.id)));

function flush(next) {
  const staged = [];
  if (next.length > 2000) {
    for (const row of next.slice(0, -2000)) {
      if (recordKind(row) !== 'cross-ranked') continue;
      const summary = {
        version:1, id:row.id, kind:'cross-ranked', source:row.source ?? (offlineDefense(row) ? 'offline' : 'live'),
        battleID:row.battleID, ids:row.ids, winner:row.winner, time:row.time, names:names(row), changes:row.changes,
        attackerAuto:row.data?.AttckData?.auto === 1, roundCount:roundCount(row),
        actionCount:row.actions.length, commentCount:row.comments.length
      };
      archive.stage(row, summary);
      staged.push(summary);
    }
    next = next.slice(-2000);
  }
  require('./backup-files.cjs').write(file, next);
  records = next;
  for (const summary of staged) archive.register(summary);
}

function recordKind(row) {
  if (kinds.has(row.kind)) return row.kind;
  // Older local ChallengePVP also used battle type 4. Only an explicit shared
  // origin is evidence that such a legacy record belonged to cross-server PVP.
  if (row.global === true && [4, 6, 7].includes(Number(row.type))) return 'cross-ranked';
  if (row.global === true && [9, 10, 11, 12].includes(Number(row.type))) return 'tournament';
  return Number(row.type) === 4 ? 'local-ranked' : 'local-duel';
}

function visible(row, scope) {
  const kind = recordKind(row);
  if (scope === 'cross') return kind === 'cross-ranked';
  if (scope === 'tournament') return kind === 'tournament';
  return scope === 'local' && kind.startsWith('local-') && Number(row.serverID || 1) === store.serverID();
}

// Legacy offline recordings already freeze EnemyData.auto. Their old rows must
// stay private even when they predate the explicit source field.
const offlineDefense = row => row.source === 'offline' || row.source === undefined && row.data?.EnemyData?.auto === 1;
const privateRecord = row => row.source === 'robot' || offlineDefense(row);
const participant = (row, id) => row.ids.some(value => Number(value) === Number(id));
const readable = (row, scope) => visible(row, scope) && (!privateRecord(row) || participant(row, store.roleID()));
const newestFirst = (a, b) => b.time - a.time || b.id - a.id;

function sharedName(data, fallback) {
  const name = String(data?.baseValueAy?.[1] ?? fallback ?? '');
  let shortName = data?.serverShortName;
  if (!shortName && Number(data?.serverID) > 0) {
    try { shortName = require('./realms.cjs').describe(Number(data.serverID)).shortName; } catch {}
  }
  if (!shortName) return name; // Unknown historical provenance must not invent a realm.
  if (name.startsWith(shortName + '_')) return name;
  const legacyPrefix = '【' + shortName + '】';
  return shortName + '_' + (name.startsWith(legacyPrefix) ? name.slice(legacyPrefix.length) : name);
}

function names(row) {
  if (!row.data) return row.names; // Archive indexes already contain the frozen display names.
  if (!['cross-ranked', 'tournament'].includes(recordKind(row))) return row.names;
  return [row.data?.AttckData, row.data?.EnemyData].map((data, i) => sharedName(data, row.names[i]));
}

function save(data, actions, winner, type = 1, scope = {}) {
  if (scope.kind !== undefined && !kinds.has(scope.kind)) throw Error('未知录像所属玩法');
  const pair = [data.AttckData, data.EnemyData];
  const ids = pair.map(role => Number(role.roleID));
  const kind = recordKind({kind: scope.kind, global: scope.global === true, type});
  const battleID = scope.battleID == null ? null : String(scope.battleID);
  if (battleID !== null) {
    if (!battleID.trim()) throw Error('录像战斗标识为空');
    const previous = records.find(row => row.battleID === battleID) || archive.byBattle.get(battleID);
    if (previous) {
      if (recordKind(previous) !== kind || previous.ids.some((id, i) => Number(id) !== ids[i])) throw Error('录像战斗标识冲突');
      return previous.id;
    }
  }
  const changes = {};
  for (const id of ids) {
    const change = scope.changes?.[id];
    if (!change) continue;
    const value = {};
    for (const key of ['score', 'tournamentPoint']) {
      if (change[key] === undefined) continue;
      if (typeof change[key] !== 'number' || !Number.isFinite(change[key])) throw Error('录像积分变化无效');
      value[key] = change[key];
    }
    changes[id] = value;
  }
  const completedAt = scope.completedAt ?? Date.now();
  if (!Number.isSafeInteger(completedAt) || completedAt < 0) throw Error('录像结束时间无效');
  const id = Math.max(Date.now(), (records.at(-1)?.id || 0) + 1, archive.highestID + 1);
  const row = {
    id, time: completedAt, type, winner: Number(winner), kind,
    source: scope.source || (data.EnemyData?.auto === 1 ? 'offline' : 'live'),
    global: kind === 'cross-ranked' || kind === 'tournament',
    serverID: scope.serverID || store.serverID(), ids,
    names: pair.map(role => role.baseValueAy[1]),
    data: structuredClone(data), actions: structuredClone(actions), changes, comments: []
  };
  if (battleID !== null) row.battleID = battleID;
  flush([...records, row]);
  return id;
}

function roundCount(row) {
  if (row.roundCount !== undefined) return row.roundCount;
  // The retained BattleSystem starts _turn at zero; logs freeze that counter.
  const last = row.actions.findLast(action => Number.isFinite(action?.JsonData?.round));
  return Math.max(1, Math.floor(last?.JsonData.round || 0) + 1);
}

function brief(row) {
  return {RecordId: row.id, HotValue: row.commentCount ?? row.comments.length, Brief: {
    PairRoleName: names(row), PairRolePowerLevel: [10, 10], PairRoleId: row.ids,
    Result: Number(Number(row.winner) === Number(row.ids[0])),
    CreateTime: Math.floor(row.time / 1000), TimeLength: Math.max(1, row.actionCount ?? row.actions.length), RoundCount: roundCount(row)
  }};
}

function subtitle(action, p = {}, scope = 'local') {
  const proto = {new: 'subtitle_new', hot: 'subtitle_hot', see: 'subtitle_see', add: 'subtitle_add'}[action];
  if (!proto) return null;
  if (action === 'new' || action === 'hot') {
    const rows = scope === 'cross' ? [...records, ...archive.byID.values()].filter(row => readable(row, scope))
      : records.filter(row => visible(row, scope) && !privateRecord(row));
    rows.sort(action === 'hot' ? (a, b) => (b.commentCount ?? b.comments.length) - (a.commentCount ?? a.comments.length) || newestFirst(a, b) : newestFirst);
    return {proto, data: {brief_list: rows.slice(0, 100).map(brief)}};
  }
  const id = Number(p.battle_id), cold = archive.byID.get(id);
  const entry = cold || records.find(row => row.id === id);
  if (!entry || String(entry.id) !== String(p.battle_id) || !readable(entry, scope))
    return {eRet: 0, proto: 'subtitle_error', message: '录像不存在或无权访问'};
  if (action === 'add') {
    const role = store.get(), content = String(p.insert_content || '');
    if (!content.trim()) return {proto, count: 0};
    const offset = Math.max(0, Math.min(100000, Number(p.insert_offset) || 0));
    const shared = recordKind(entry) === 'cross-ranked' || recordKind(entry) === 'tournament';
    const sharedName = require('./realms.cjs').roleLabel(role);
    const item = {offset, user_name: role.baseValueAy[1], unique_user_name: sharedName,
      insert_content: content, SenderId: role.roleID, SenderName: shared ? sharedName : role.baseValueAy[1], SendContext: content, SenderTitle: 0};
    if (cold) return {proto, count: archive.comment(cold, item), insert_content: content};
    const row = {...entry, comments: [...entry.comments, item]};
    flush(records.map(value => value === entry ? row : value));
    return {proto, count: row.comments.length, insert_content: content};
  }
  let record = entry;
  if (cold) {
    try { record = archive.detail(cold); }
    catch (error) {
      console.error('读取跨服归档录像失败', id, error.message);
      return {eRet:0, proto:'subtitle_error', message:'归档录像数据不完整，无法播放'};
    }
  }
  // Original ReplayPanel.start reads the final action's round. An incomplete
  // historical log must produce a normal error, never a crashing replay page.
  if (!record.actions.length || record.actions.some(action => !action?.JsonData?.battleData || !Number.isFinite(action.JsonData.round))) {
    return {eRet: 0, proto: 'subtitle_error', message: '录像行动记录不完整，无法播放'};
  }
  try { require('../client/rules/shengyuan-artifacts.js').assertReplayVersion(record.data?.localArtifactRules); }
  catch (error) { return {eRet: 0, proto: 'subtitle_error', message: error.message}; }
  const frozenMode=record.data?.AttckData?.localModules?.graspModification;
  if(typeof frozenMode==='boolean' && frozenMode!==require('./module-settings.cjs').get().graspModification)
    return {eRet:0,proto:'subtitle_error',message:'该录像的领悟规则与服务器当前规则不同，无法播放'};
  const items = {};
  for (const comment of record.comments) (items[comment.offset] ||= []).push(comment);
  const data = structuredClone(record.data), pairNames = names(entry);
  data.AttckData.baseValueAy[1] = pairNames[0];
  data.EnemyData.baseValueAy[1] = pairNames[1];
  // Local stat adapters must consume the frozen participant snapshots rather
  // than falling back to the currently logged-in player's newer attributes.
  data.AttckData.localReplaySnapshot = true;
  data.EnemyData.localReplaySnapshot = true;
  const logs = [{ActionType: 0, JsonData: {...data, battleType: record.type}}, ...record.actions];
  return {proto, data: {logs: O.lz.compressToBase64(JSON.stringify(logs)), chats: {ItemsMap: items}}};
}

// Kept for the ordinary, per-realm PVP history. This shape is the native public
// Brief protocol and is intentionally different from the cross offline list.
function offline(id) {
  if (Number(id) !== Number(store.roleID())) return [];
  return records.filter(row => visible(row, 'local') && privateRecord(row) && participant(row, id)).slice(-100).reverse().map(brief);
}

function crossOffline(id) {
  if (Number(id) !== Number(store.roleID())) return [];
  // The matcher freezes the connected challenger in AttckData and the
  // offline player in EnemyData. A robot match has its own source.
  return [...records, ...archive.byID.values()].filter(row => visible(row, 'cross') && offlineDefense(row) &&
    Number(row.ids[1]) === Number(id) && !row.attackerAuto && row.data?.AttckData?.auto !== 1).sort(newestFirst).slice(0, 100).map(row => {
    const change = row.changes?.[id] || {};
    const scoreKnown = typeof change.score === 'number' && Number.isFinite(change.score);
    const tournamentPointKnown = typeof change.tournamentPoint === 'number' && Number.isFinite(change.tournamentPoint);
    return {
      create_time: Math.floor(row.time / 1000), target_name: names(row)[0],
      battle_result: Number(row.winner) === 0 ? 0 : Number(row.winner) === Number(id) ? 1 : -1,
      score_changed: scoreKnown ? change.score : 0,
      tournament_point_changed: tournamentPointKnown ? change.tournamentPoint : 0,
      score_known: scoreKnown, tournament_point_known: tournamentPointKnown,
      record_id: row.id, round_count: roundCount(row)
    };
  });
}

if (records.length > 2000) flush(records); // Migrate an older, oversized mixed file on first open.
module.exports = {save, subtitle, brief, offline, crossOffline,
  idForBattle: battleID => (records.find(row => row.battleID === battleID) || archive.byBattle.get(battleID))?.id ?? null,
  // Explicit diagnostics only. Gameplay requests read metadata or one detail.
  list: () => [...archive.byID.values()].sort((a,b) => a.id-b.id).map(archive.detail).concat(structuredClone(records))};
