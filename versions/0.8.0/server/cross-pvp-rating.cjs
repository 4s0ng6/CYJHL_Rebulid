'use strict';

// ChatPk rating is independent of local challenges and chat sparring. The
// original tables supply the values; missing server-side selection semantics
// follow the explicitly approved local compatibility rules.
const raw = require('./config/battle-config.json').tables;
const constants = require('./config/constants.json');
const text = require('./config/skills-extra.json').text;
const initialRows = [
  [1, 1, 200, 100], [2, 200, 300, 200], [3, 300, 400, 300],
  [4, 400, 500, 400], [5, 500, 10000, 500],
];
const differenceRows = [
  [1, [0, 30], 10, 6, 11, 6], [2, [30, 60], 8, 7, 13, 5],
  [3, [60, 90], 6, 8, 15, 4], [4, [90, 120], 4, 9, 17, 3],
  [5, [120, 150], 2, 10, 19, 2], [6, [150, 300], 1, 11, 20, 1],
  [7, [300, 10000], 0, 12, 21, 0],
];
const tierRows = [
  [1, 0, 100, 4528, 0, 0], [2, 100, 300, 4529, 0, 0],
  [3, 300, 500, 4530, 25, 3], [4, 500, 700, 4531, 50, 15],
  [5, 700, 900, 4532, 56, 17], [6, 900, 1200, 4533, 63, 19],
  [7, 1200, 1800, 4534, 84, 25], [8, 1800, 1000000, 7023, 99, 30],
];

function object(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function integer(value, min = 0, max = Number.MAX_SAFE_INTEGER) {
  return Number.isSafeInteger(value) && value >= min && value <= max;
}
function invalid(detail) {
  throw Error('跨服计分' + detail + '，原数据已保留');
}
function validateRows(table, name, fields, expected) {
  if (!object(table) || Object.keys(table).length !== expected.length)
    invalid('配置需重新核对：' + name);
  for (const row of expected) {
    const actual = table[row[0]];
    if (!object(actual) || fields.some((key, i) => JSON.stringify(actual[key]) !== JSON.stringify(row[i])))
      invalid('配置需重新核对：' + name + '/' + row[0]);
  }
}
function validate(configs) {
  const tables = configs === undefined ? raw : configs?.['battle-config.json']?.tables;
  const values = configs === undefined ? constants : configs?.['constants.json'];
  const texts = configs === undefined ? text : configs?.['skills-extra.json']?.text;
  if (!object(tables) || !object(values) || !object(texts)) invalid('配置不完整');
  validateRows(tables.fight_initial, 'fight_initial', ['id', 'level_down', 'level_up', 'integral_new'], initialRows);
  validateRows(tables.fight_win, 'fight_win', ['id', 'level_down', 'win1', 'false1', 'win2', 'false2'], differenceRows);
  validateRows(tables.fight_part, 'fight_part', ['id', 'integral_down', 'integral_up', 'name', 'win', 'loss'], tierRows);
  if (tables.constant?.[218]?.Date !== 3500 || values[218] !== 3500)
    invalid('竞技点上限配置需重新核对');
  for (const row of tierRows) if (typeof texts[row[3]] !== 'string' || !texts[row[3]].trim())
    invalid('段位名称配置不完整');
  return true;
}
validate();
// Capture validated configuration without retaining mutable table aliases.
const initials = initialRows.map(row => Object.freeze({...raw.fight_initial[row[0]]}));
const differences = differenceRows.map(row => Object.freeze({...raw.fight_win[row[0]], level_down: Object.freeze([...raw.fight_win[row[0]].level_down])}));
const tiers = tierRows.map(row => Object.freeze({...raw.fight_part[row[0]]}));
const scoreMax = tiers.at(-1).integral_up - 1;
const sportsMax = constants[218];

function initial(level, sportsPoint = 0) {
  if (!integer(level)) invalid('武学评价无效');
  if (!integer(sportsPoint, 0, sportsMax)) invalid('旧竞技点数据无效');
  // A role with no effective martial level still uses the first initial tier.
  const bounded = Math.max(initials[0].level_down, Math.min(level, initials.at(-1).level_up - 1));
  const row = initials.find(item => bounded >= item.level_down && bounded < item.level_up);
  return {version: 1, score: row.integral_new, sportsPoint, wins: 0, losses: 0, draws: 0, streak: 0};
}
function checked(value) {
  if (!object(value) || value.version !== 1 || !integer(value.score, 0, scoreMax) ||
      !integer(value.sportsPoint, 0, sportsMax) ||
      ['wins', 'losses', 'draws', 'streak'].some(key => !integer(value[key])) || value.streak > value.wins)
    invalid('状态无效');
  return structuredClone(value);
}
function state(role) {
  if (!object(role)) invalid('角色无效');
  if (Object.hasOwn(role, 'crossPvp')) return checked(role.crossPvp);
  const oldPoints = Object.hasOwn(role, 'pvpSportsPoint') ? role.pvpSportsPoint : 0;
  if (!integer(oldPoints, 0, sportsMax)) invalid('旧竞技点数据无效');
  return initial(require('./martial-evaluation.cjs').level(role), oldPoints);
}
function tier(score) {
  if (!integer(score, 0, scoreMax)) invalid('积分无效');
  return {...tiers.find(row => score >= row.integral_down && score < row.integral_up)};
}
function calculate(before, opponent, options) {
  const next = checked(before), other = checked(opponent);
  if (!object(options) || ![1, -1, 0].includes(options.result) ||
      (options.offline !== undefined && typeof options.offline !== 'boolean') ||
      !integer(options.at) || !Number.isFinite(new Date(options.at + 8 * 60 * 60 * 1000).getTime()))
    invalid('结算参数无效');
  const {result, offline = false, at} = options;
  const difference = Math.abs(next.score - other.score);
  const row = differences.find(item => difference >= item.level_down[0] && difference < item.level_down[1]) || differences.at(-1);
  const column = next.score >= other.score ? '1' : '2';
  const ownTier = tier(next.score);
  if (result === 1) {
    next.score = Math.min(scoreMax, next.score + row['win' + column]);
    next.wins++;
    if (!offline) {
      next.streak++;
      const weekday = new Date(at + 8 * 60 * 60 * 1000).getUTCDay();
      next.sportsPoint = Math.min(sportsMax, next.sportsPoint + ownTier.win * ([0, 6].includes(weekday) ? 2 : 1));
    }
  } else if (result === -1) {
    next.score = Math.max(0, next.score - row['false' + column]);
    next.losses++;
    if (!offline) {
      next.streak = 0;
      if (other.sportsPoint < sportsMax)
        next.sportsPoint = Math.max(Math.floor(next.sportsPoint / 100) * 100, next.sportsPoint - ownTier.loss);
    }
  } else {
    next.draws++;
    if (!offline) next.streak = 0;
  }
  // Includes counter overflow checks; never repair a corrupt state by resetting it.
  checked(next);
  return {state: next, change: {
    oldScore: before.score, newScore: next.score, score: next.score - before.score,
    oldTournamentPoint: before.sportsPoint, newTournamentPoint: next.sportsPoint,
    tournamentPoint: next.sportsPoint - before.sportsPoint,
  }};
}

module.exports = {validate, initial, state, tier, calculate};
