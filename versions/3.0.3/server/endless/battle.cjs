const {createHash, randomInt, randomUUID} = require('node:crypto');
const rt = require('../battle-runtime.cjs');
const O = require('../original.cjs');
const replay = require('../solo-replay.cjs');
const revisions = require('../battle/role-revisions.cjs');
const skillActions = require('../battle/skill-actions.cjs');
const {tables:B} = require('../config/battle-config.json');
const text = require('../effective-config.cjs').skillsExtra.text;
const rules = require('../../client/rules/endless-cycle.js');
const rewards = require('./rewards.cjs');
const contentID = require('../content.cjs').contentID;
const calcVersion = replay.calculationVersion + '/' + rules.calculationVersion;
const cache = new Map();
// Native Wuliang floors 2–5 supply the difficulty templates after the tutorial.
const guardSteps = [16090,16095,16101,16107];

function guardStage(baseNpcID, bosses) {
  const {endlessNpcData:npcData} = require('../exploration/config.cjs');
  const levelId = rules.difficulty(bosses);
  const teaching = npcData(baseNpcID,{levelId});
  const guardID = guardSteps[Math.min(bosses,guardSteps.length)-1];
  const stage = guardID ? npcData(guardID,{levelId}) : teaching;
  // The sixth native difficulty temporarily drops evasion below the fifth.
  if (levelId === 6) stage.Miss = Math.max(stage.Miss,npcData(guardID,{levelId:5}).Miss);
  return {...stage,HP:teaching.HP,MP:teaching.MP,HardModel:teaching.HardModel,AttributeType:teaching.AttributeType};
}

function enemyData(run, id, kind = 'fight') {
  const data = structuredClone(B.npc[id]);
  const stage = guardStage(run.baseNpcID,run.bosses);
  // Even the shortest route has six floors. Ramp during the last six
  // using the next boss destination already saved in every route.
  const remaining = (run.bossFloor ?? run.floor) - run.floor;
  const progress = 1 - Math.min(1,Math.max(0,remaining) / rules.bossGap[0]);
  const previous = run.bosses > 0 && progress < 1 ? guardStage(run.baseNpcID,run.bosses-1) : stage;
  Object.assign(data,rules.enemyStats(stage,run.floor,kind,previous,progress));
  // At 600 skill, native 易筋经 and 金鳞功 add roughly 23% and 15%
  // defense. Keep their advantage without forcing damage down to chip hits.
  const discount = {1034:0.11,1916:0.06}[data.neigong[0]];
  if (discount) data.Defense -= Math.floor(data.Defense*discount*Math.min(1,(run.floor-1)/120));
  data.HardModel = stage.HardModel;
  data.AttributeType = stage.AttributeType;
  // Learn the template's complete move set independently of the floor's
  // main skill levels. The original engine still controls AI, MP and cooldowns.
  const level = rules.enemySkillLevel(run.floor);
  for (const key of ['jineng','neigong','qinggong']) data[key][1] = level;
  data.fistSkill = B.skill[data.jineng[0]].Type === 4 ? [...data.jineng] : [1, level];
  const pairs = [data.jineng, data.neigong, data.qinggong, data.fistSkill];
  if (data.excess && data.excess !== '0') {
    data.excess = data.excess.split('|').map(row => {
      const [slot, skill] = row.split(',').map(Number);
      pairs.push([skill, level]);
      return [slot, skill, level].join(',');
    }).join('|');
  }
  data.skillID2Level = require('../npc-skills.cjs')(data);
  for (const [skill] of pairs) {
    for (const ultimate of B.skill[skill]?.BigSkill || []) data.skillID2Level[ultimate] = 1;
  }
  return data;
}

function outwitSkills(actor) {
  return Object.keys(actor.skills).map(Number).filter(id => B.skill[id]?.Type1 === 4);
}
function snapshot(run, node, outwitSkill) {
  const playerData = rt.snapshot(rewards.project(run.role), {omitPartners:true});
  if (outwitSkill !== undefined) {
    if (!outwitSkills(rewards.player(run.role,{omitPartners:true})).includes(outwitSkill)) throw Error('尚未获得该智取招式');
    playerData.outwitSkill = outwitSkill;
  }
  playerData.gemData = Object.fromEntries(Object.entries(playerData.gemData || {}).filter(([id]) => /^\d+$/.test(id)));
  const exp = playerData.baseValueAy[18];
  if (!Number.isSafeInteger(exp) || exp < 0) throw Error('无尽角色的开战经验无效');
  const opponent = id => ({...enemyData(run,id,node.kind),exp});
  return JSON.parse(JSON.stringify({
    seed:randomInt(1,0x7fffffff), floor:run.floor, npcID:node.npcID, isBoss:Number(node.kind === 'boss'),
    playerData, enemyData:opponent(node.npcID),
    ...(node.emotions?.length && {emotions:require('../exploration/emotions.cjs').buffs(node.emotions)}),
    growth:run.role.endlessGrowth,
    forms:(B.npc[node.npcID].exchange_npc || []).map(opponent),
    equipmentBonuses:require('./equipment.cjs').bonuses(run.role),
    forgeCount:run.role.treasure[rewards.forgeID] || 0,
    paths:require('./paths.cjs').active(run.role),
  }));
}
const digest = input => createHash('sha256').update(JSON.stringify(input)).digest('hex');
function validRecord(run) {
  const battle = run.battle;
  const roleID = String(run.role.roleID);
  if (!battle || typeof battle.id !== 'string' || battle.view?.id !== battle.id ||
      typeof battle.stamp !== 'string' || !battle.binding?.[roleID] || typeof battle.calcVersion !== 'string' ||
      typeof battle.contentID !== 'string' || !Array.isArray(battle.journal) ||
      battle.journal.length > 10000 || battle.npcID !== run.nodes.find(node => node.id === run.selectedID)?.npcID)
    return false;
  if (!battle.journal.every(cmd => cmd?.id === roleID &&
    (cmd.t === replay.ACTIONS.SKILL ? Number.isSafeInteger(cmd.skillID) && [undefined,true,false,0,1].includes(cmd.useMp) :
     cmd.t === replay.ACTIONS.ITEM ? Number.isSafeInteger(cmd.itemID) :
     [replay.ACTIONS.CONCEDE,replay.ACTIONS.ESC,replay.ACTIONS.BREATHE].includes(cmd.t)))) return false;
  // A recognized pre-native battle had an explicit top-level seed. A damaged
  // current snapshot must never be mistaken for such a version transition.
  if (!Object.hasOwn(battle,'format')) return !Object.hasOwn(battle,'input') && battle.contentID !== contentID &&
    Number.isSafeInteger(battle.seed) && battle.seed > 0;
  const input = battle.input;
  return battle.format === 2 && Number.isSafeInteger(input?.seed) && input.seed > 0 &&
    (Object.hasOwn(input,'floor') ? input.floor === run.floor : battle.calcVersion !== calcVersion) &&
    String(input.playerData?.roleID) === roleID && Array.isArray(input.playerData.baseValueAy) &&
    input.npcID === battle.npcID && input.enemyData?.NpcID === battle.npcID &&
    Array.isArray(input.forms) && digest(input) === battle.inputHash;
}
function makeSystem(battle) {
  rt.init();
  const bs = rules.createBattle(O.originalRequire, battle.input);
  bs.localSolo = {player:bs.entityA, npc:bs.entityB, usedItems:[], steps:0, initialCoins:bs.entityA.coins || 0};
  const nativeEndTurn = bs.turnEnds;
  let turns = 0;
  bs.turnEnds = function (...args) {
    if (++turns > 20000) throw Error('无尽战斗回合超过原引擎上限');
    return nativeEndTurn.apply(this, args);
  };
  bs.start();
  bs.flush();
  return bs;
}

function apply(bs, cmd) {
  const paid = bs.localSolo.usedItems;
  const outwit = bs.outwit && bs.entityA.outwitSkill;
  if (outwit && (cmd.t !== replay.ACTIONS.SKILL || cmd.skillID !== outwit || cmd.useMp))
    throw Error('请先施展本场选定的智取招式');
  replay.step(bs, cmd, {paidItems:cmd.t === replay.ACTIONS.ITEM ? [...paid, cmd.itemID] : paid, outwit});
}
// A durable seed and action journal own the fight. A cache hit saves replay
// time. A failed transaction can only leave a cache entry with a different stamp.
function take(battle) {
  const cached = cache.get(battle.id);
  cache.delete(battle.id);
  if (cached?.stamp === battle.stamp) return cached.bs;
  cached?.bs.end();
  const bs = makeSystem(battle);
  for (const command of battle.journal) apply(bs, command);
  return bs;
}
function remember(battle, bs) {
  if (cache.size >= 16) {
    const oldest = cache.keys().next().value;
    cache.get(oldest).bs.end();
    cache.delete(oldest);
  }
  cache.set(battle.id, {stamp:battle.stamp, bs});
}
function current(battle) {
  return Boolean(battle.input) && battle.contentID === contentID && battle.calcVersion === calcVersion && revisions.matches(battle.binding);
}
function nativeBattle(run, battleID) {
  const battle = run?.battle;
  if (!battle || battle.id !== battleID || !current(battle)) throw Error('该场战斗已更新，请重新进入');
  return {...battle.input, id:battle.id, journal:battle.journal, itemCounts:run.role.itemObj};
}
function inspect(battle, bs) {
  const a = bs.entityA, b = bs.entityB;
  const hp = Math.max(0, a.hp.remaining), enemyHp = Math.max(0, b.hp.remaining);
  const outwit=bs.outwit && a.outwitSkill;
  const candidates = new Set(outwit ? [outwit] : [...a.getCurrentAllSkills(), ...(a.copiedSkillCandidates || []), ...(a.copiedSkills || [])]);
  const skills = bs.over ? [] : [...candidates].map(Number).filter(id => id !== Number(a.attackSkillEquipped) && B.skill[id] && a.getSkill(id))
    .map(id => ({id, name:text[B.skill[id].Name], usable:!skillActions.validate(a, id,outwit)}));
  return {id:battle.id, turn:bs.turn + 1, attackSkill:Number(a.attackSkillEquipped), npcName:battle.npcName, hp, maxHp:a.hp.finalValue,
    mp:Math.max(0,a.mp.remaining), maxMp:a.mp.finalValue, enemyHp, enemyMaxHp:b.hp.finalValue,
    enemyMp:Math.max(0,b.mp.remaining), enemyMaxMp:b.mp.finalValue, skills};
}
function outcome(run, battle, bs) {
  battle.stamp = randomUUID();
  battle.view = inspect(battle, bs);
  if (!bs.over) {
    remember(battle, bs);
    return null;
  }
  try {
    const win = !bs.esced && String(bs.finTarget) === String(bs.entityA.battleID);
    const base = run.role.baseValueAy;
    base[27] = battle.view.hp;
    base[28] = bs.entityA.hp.limit;
    base[29] = battle.view.mp;
    base[35] = Math.max(0, Math.floor(bs.entityA.coins));
    let upgrades;
    if (win) {
      if (bs.endlessCarry) run.role.endlessPaths.carry=bs.endlessCarry();
      upgrades=rewards.growTreasures(run.role, bs).upgrades
        .filter(({from})=>B.rogue_item[from].buff.split('|').some(line=>line.startsWith('14,')))
        .map(({to})=>rewards.treasureCard(to,run.role).name);
    }
    const turn=battle.view.turn;
    return {id:battle.id, npcName:battle.npcName, turn, win, quickWin:rules.isQuickWin(win,turn),
      hp:base[27], enemyHp:battle.view.enemyHp, floor:run.floor,...(upgrades?.length && {upgrades})};
  } finally { bs.end(); }
}
function recoverInjury(run,result) {
  // The original engine stores current HP in 27 and the injury-limited cap
  // in 28. Rebuild the out-of-combat maximum after permanent victory rewards.
  const base = run.role.baseValueAy;
  result.hpLimit = base[28] = Math.floor(rewards.player(run.role).hp.finalValue);
  result.hp = base[27] = Math.min(base[27],base[28]);
}
function begin(run, node, outwitSkill) {
  const input = snapshot(run,node,outwitSkill);
  const battle = run.battle = {format:2, id:randomUUID(), input,inputHash:digest(input), npcID:node.npcID,
    npcName:node.npcName, journal:[], binding:revisions.capture([run.role.roleID]), contentID, calcVersion};
  const bs = makeSystem(battle);
  battle.stamp = randomUUID();
  battle.view = inspect(battle, bs);
  remember(battle, bs);
  return null;
}
function act(run, p) {
  const battle = run.battle;
  if (p.battleID !== battle.id || !current(battle)) throw Error('该场战斗已更新，请重新进入');
  // An opening sequence alone can end a battle. Let the native panel play it
  // on first entry or resume before acknowledging that authoritative result.
  if (p.action === 'battleResult') {
    const bs = take(battle);
    if (bs.over) return outcome(run, battle, bs);
    remember(battle, bs);
    throw Error('当前战斗尚未结束');
  }
  const input = p.command;
  if (p.action !== 'battleAction' || !input || String(input.id) !== String(run.role.roleID))
    throw Error('战斗行动或角色无效');
  const command = {t:input.t, id:String(input.id)};
  switch (command.t) {
    case replay.ACTIONS.SKILL:
      command.skillID = input.skillID;
      command.useMp = input.useMp ?? false;
      break;
    case replay.ACTIONS.ITEM:
      if (!Number.isSafeInteger(input.itemID) || !(run.role.itemObj[input.itemID] > 0)) throw Error('局内药品不足');
      command.itemID = input.itemID;
      break;
    case replay.ACTIONS.BREATHE:
    case replay.ACTIONS.ESC:
    case replay.ACTIONS.CONCEDE: break;
    default: throw Error('战斗行动无效');
  }
  const bs = take(battle);
  try {
    apply(bs, command);
    if (command.t === replay.ACTIONS.ITEM) run.role.itemObj[command.itemID]--;
    battle.journal.push(command);
  } catch (error) { bs.end(); throw error; }
  return outcome(run, battle, bs);
}
module.exports = {begin, act, current, enemyData, nativeBattle, validRecord, recoverInjury, outwitSkills};
