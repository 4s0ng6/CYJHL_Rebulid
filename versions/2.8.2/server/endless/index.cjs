const {randomUUID} = require('node:crypto');
const store = require('../store.cjs');
const original = require('../exploration/role-template.cjs');
const {tables:B} = require('../config/battle-config.json');
const text = require('../effective-config.cjs').skillsExtra.text;
const rules = require('../../client/rules/endless-cycle.js');
const map = require('./map.cjs');
const nodes = require('./nodes.cjs');
const events = require('./events.cjs');
const rewards = require('./rewards.cjs');
const treasureSuits = require('./treasure-suits.cjs');
const battle = require('./battle.cjs');
const equipment = require('./equipment.cjs');
const appearance = require('./appearance.cjs');
const pack = require('./pack.cjs');
const opening = require('./opening.cjs');
const methods = new Set(Object.values(rules.methods));
const phases = new Set(['map','encounter','battle','reward','shop','event','cleared']);
const count = n => Number.isSafeInteger(n) && n >= 0;
const record = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const damagedMessage = '无尽轮回记录格式异常，已保留原记录';

function validRun(run, ownerID) {
  if (!record(run) || typeof run.id !== 'string' || !phases.has(run.phase) || !B.rogue_career[run.careerID] ||
      !map.teachingNPCs.includes(run.baseNpcID) || !count(run.floor) || !run.floor || !count(run.bosses) || !count(run.claimed))
    return false;
  const player = run.role;
  if (player?.roleID !== ownerID || !Array.isArray(player.baseValueAy) || !count(player.baseValueAy[35]) ||
      !count(player.endlessYuanbao) || ![player.endlessBooks,player.skillMap,player.WeapToSkill,player.itemObj,player.treasure].every(record) ||
      !equipment.valid(player) || !require('./paths.cjs').valid(player.endlessPaths))
    return false;
  if (Object.hasOwn(player,'endlessBookInputs') && (!record(player.endlessBookInputs) ||
      Object.entries(player.endlessBookInputs).some(([id,n]) => !count(n) || !n || !record(player.endlessBooks[id]) ||
        n < Object.values(player.endlessBooks[id]).reduce((sum,copies) => sum+copies,0)))) return false;
  if (Object.hasOwn(player,'endlessGrowth') && (!record(player.endlessGrowth) ||
      Object.entries(player.endlessGrowth).some(([id,n])=>!Object.hasOwn(rules.growthCaps,id) ||
        !(player.treasure[id]>0) || !count(n) || n>rules.growthCaps[id]))) return false;
  if (!map.valid(run) ||
      !Array.isArray(run.chests) || !Array.isArray(run.offers) || (run.phase !== 'map' && !selected(run))) return false;
  if (run.phase === 'reward' && (!run.chests.length || !count(run.chestBonus?.silver) || !count(run.chestBonus?.yuanbao))) return false;
  return run.phase === 'battle' ? battle.validRecord(run) : run.battle === null;
}

function ledger(role) {
  if (!Object.hasOwn(role, 'endless')) return {version:1, ownerID:role.roleID, revision:0, bestFloor:0, lastResult:null, run:null};
  const data = role.endless;
  if (data?.version !== 1 || data.ownerID !== role.roleID || !count(data.revision) || !count(data.bestFloor) ||
      (data.run !== null && !validRun(data.run,role.roleID)) ||
      (Object.hasOwn(data,'opening') && (data.run || !opening.valid(data.opening)))) throw Error(damagedMessage);
  return data;
}
function selected(run) { return run.nodes.find(n => n.id === run.selectedID) || null; }
function view(data) {
  const r = data.run;
  const currentLayer = r?.nodes.map(n => nodes.project(n, r.reachable.includes(n.id)));
  const sceneActor = r?.selectedID && r.phase !== 'battle' ? rewards.player(r.role,{omitPartners:true}) : null;
  const run = r && {
    id:r.id, floor:r.floor, phase:r.phase, bosses:r.bosses, claimed:r.claimed,
    careerID:r.careerID, careerName:text[B.rogue_career[r.careerID].name],
    silver:r.role.baseValueAy[35], yuanbao:r.role.endlessYuanbao,
    ...rewards.inventory(r.role), equipment:equipment.inventory(r.role), playerData:pack.playerData(r.role),
    difficulty:rules.difficulty(r.bosses), season:require('../exploration/config.cjs').season,
    nodes:currentLayer, preview:r.preview.map(n => nodes.project(n,false)),
    afterPreview:r.afterPreview.map(n => nodes.project(n,false)),
    thirdPreview:r.thirdPreview.map(n => nodes.project(n,false)),
    selected:currentLayer.find(n => n.id === r.selectedID) || null,
    battle:r.battle?.view || null, lastBattle:r.lastBattle,
    chests:r.chests.map(page => page.map(card => treasureSuits.describe(card,r.role.treasure))), chestBonus:r.chestBonus,
    ...(sceneActor && {movement:{speed:sceneActor.speed.finalValue, mp:sceneActor.mp.remaining, maxMp:sceneActor.mp.limit}}),
    ...(r.phase === 'encounter' && {outwitSkills:battle.outwitSkills(sceneActor)}),
    offers:r.offers.map(offer=>treasureSuits.describe(offer,r.role.treasure)), notice:r.notice,
    event:r.phase === 'event' ? events.view(r,B.Rogue_trunk[selected(r).trunkID]) : null,
  };
  if (r?.phase === 'shop') run.sellOffers = rewards.sellOffers(r,run.skills);
  return {revision:data.revision, bestFloor:data.bestFloor, lastResult:data.lastResult, run,
    ...(data.opening && {opening:opening.view(data.opening)})};
}
function create(role, careerID, bookID) {
  // Only identity and appearance enter the career template. Even mastered
  // world knacks, martial realm and ordinary rogue talents start independently.
  const source = {roleID:role.roleID, serverID:store.serverID(), baseValueAy:{1:role.baseValueAy[1], 3:role.baseValueAy[3]}};
  const player = original.role(source);
  const run = {id:randomUUID(), floor:1, bosses:0, claimed:0, careerID, role:player, phase:'map',
    selectedID:null, battle:null, lastBattle:null, chests:[], chestBonus:null, offers:[], notice:''};
  player.endlessYuanbao = 0;
  // Only endless runs start with an extra career treasure.
  original.acquire(player, {7:299,8:300,9:301,10:303,11:302,12:304,13:305,14:306}[careerID]);
  original.career({role:player,levelId:1}, careerID);
  appearance.apply(player,role);
  const book = rewards.initial(player,bookID);
  const actor = rewards.player(player);
  player.baseValueAy[27] = player.baseValueAy[28] = Math.floor(actor.hp.finalValue);
  player.baseValueAy[29] = Math.floor(actor.mp.finalValue);
  run.notice = book.message;
  map.start(run);
  return run;
}
function clear(run) {
  run.chests = [];
  run.chestBonus = null;
  run.offers = [];
  run.phase = 'cleared';
}
function enter(run, nodeID) {
  const node = run.nodes.find(n => n.id === nodeID);
  if (!node || !run.reachable.includes(nodeID)) throw Error('此节点与上层路线不相连');
  run.selectedID = nodeID;
  nodes.enter(run,node);
}
function endRun(data, run, result) {
  const inventory = rewards.inventory(run.role);
  data.lastResult = {...result, floor:run.floor, careerName:text[B.rogue_career[run.careerID].name],
    bosses:run.bosses, claimed:run.claimed, skills:inventory.skills.length,
    treasures:inventory.treasures.reduce((n,reward) => n + reward.count,0)};
  data.run = null;
}
function finish(data, run, result) {
  if (!result) return;
  run.lastBattle = result;
  run.battle = null;
  if (result.win) {
    const node = selected(run);
    run.notice = (result.quickWin ? '秒杀' : '击败')+node.npcName;
    result.drops = nodes.win(run,node);
  }
  battle.recoverInjury(run,result);
  if (!result.win) endRun(data,run,result);
}
function accept(run, response) {
  if (response.eRet !== 1) throw Error(response.message);
  run.notice = response.message;
}
function takeChest(run, p) {
  if (p.action === 'claim') {
    if (!count(p.index) || !run.chests[0][p.index]) throw Error('请选择当前宝箱中的奖励');
    const {silver,yuanbao} = run.chestBonus;
    if (!count(run.role.baseValueAy[35] + silver) || !count(run.role.endlessYuanbao + yuanbao)) throw Error('局内货币超出上限');
    accept(run, rewards.claim(run.role, run.chests[0][p.index],run.chests[0].length));
    run.role.baseValueAy[35] += silver;
    run.role.endlessYuanbao += yuanbao;
    run.claimed++;
  } else run.notice = '已跳过宝箱';
  run.chests.shift();
  if (!run.chests.length) clear(run);
}
function act(data, p) {
  const run = data.run;
  if (!run || p.runID !== run.id) throw Error('此轮探索已结束或已替换');
  const phase = run.phase;
  run.notice = '';
  if (phase !== 'battle' && p.action === 'end') return endRun(data,run,{reason:'retired'});
  if (p.action === 'enhanceAtCrystal') return accept(run,pack.enhanceAtCrystal(run,selected(run),p));
  if (phase !== 'battle' && Object.hasOwn(pack.actions,p.action)) return accept(run,pack.actions[p.action](run.role,p));
  if (phase === 'map' && p.action === 'enter') return enter(run, p.nodeID);
  if (phase === 'encounter' && p.action === 'fight') {
    run.phase = 'battle';
    return finish(data, run, battle.begin(run, selected(run),p.outwitSkill));
  }
  if (phase === 'battle') return finish(data, run, battle.act(run,p));
  if (phase === 'reward' && ['claim','skip'].includes(p.action)) return takeChest(run,p);
  if (phase === 'shop' && p.action === 'buy') {
    if (!count(p.index)) throw Error('商品编号无效');
    return accept(run, require('./market.cjs').buy(run, run.offers[p.index], p.quantity ?? 1));
  }
  if (phase === 'shop' && p.action === 'exchange') return accept(run, rewards.exchange(run.role,p.amount));
  if (phase === 'shop' && p.action === 'sell') return accept(run, rewards.sell(run,p.kind,p.id,p.quantity ?? 1));
  if (phase === 'event' && p.action === 'event') {
    const trunk = B.Rogue_trunk[selected(run).trunkID];
    const index = p.index === undefined && events.view(run,trunk).choices.length === 1 ? 0 : p.index;
    events.choose(run,trunk,index);
    // Old clients still request a separate fight. A new client can commit the
    // choice and start combat in one write unless an outwit choice remains.
    if (p.engage===true && run.phase==='encounter' && !battle.outwitSkills(rewards.player(run.role,{omitPartners:true})).length) {
      run.phase='battle';
      return finish(data,run,battle.begin(run,selected(run)));
    }
    return;
  }
  // Keep this merchant's original stock until the player takes the room exit.
  if (phase === 'shop' && p.action === 'skip') { run.phase = 'cleared'; return; }
  if (phase === 'cleared' && p.action === 'reopenShop' && selected(run).kind === 'shop') {
    // Build 83 erased the array on exit. Sold-out offers retain their rows
    // with remaining=0, so reopening never replenishes a visited shelf.
    if (!run.offers.length) run.offers=rewards.shop(undefined,undefined,[],undefined,run.floor);
    run.phase = 'shop';
    return;
  }
  if (phase === 'event' && p.action === 'skip') return clear(run);
  if (phase === 'cleared' && p.action === 'next') {
    const previous=selected(run);
    if (p.nodeID!==undefined && !previous.next.includes(p.nodeID)) throw Error('此节点与当前路线不相连');
    run.offers = [];
    map.advance(run,previous);
    if (p.nodeID!==undefined) enter(run,p.nodeID);
    data.bestFloor = Math.max(run.floor, data.bestFloor);
    return;
  }
  throw Error('当前节点不能执行此操作');
}
function rank() {
  const roster = store.withGlobal(() => require('../online-social.cjs').players()
    .filter(r => r.endless?.version === 1 && r.endless.ownerID === r.roleID && count(r.endless.bestFloor) && r.endless.bestFloor > 0)
    .sort((a,b) => b.endless.bestFloor - a.endless.bestFloor || a.roleID - b.roleID));
  const ownIndex = roster.findIndex(role => role.roleID === store.get().roleID);
  return {eRet:1,myRank:ownIndex+1,rows:roster.slice(0,100).map((role,i) => ({
    roleID:role.roleID,name:require('../realms.cjs').roleLabel(role),floor:role.endless.bestFloor,
    ...(i < 3 && {appearance:require('../rank-appearance.cjs')(role,true)})
  }))};
}
function onRebirth(role) {
  if (!role.endless) return;
  let data;
  try { data = ledger(role); } catch { return; }
  data.run = null;
  delete data.opening;
  data.revision++;
}
function rpc(method, p) {
  if (!methods.has(method)) return null;
  let old;
  try {
    if (method === rules.methods.rank) return rank();
    const owner = store.get();
    old = ledger(owner);
    const resetBattle = old.run?.phase === 'battle' &&
      (!battle.current(old.run.battle) || nodes.retiredGuard(selected(old.run)));
    const refreshOutfit = old.run && old.run.phase !== 'battle' && !appearance.matches(old.run.role,owner);
    if (nodes.legacyGuards(old).length || old.run && (resetBattle || refreshOutfit || !old.run.role.endlessEquipment || !old.run.thirdPreview)) {
      const role = store.update(r => {
        const data = ledger(r);
        if (resetBattle) {
          data.run.battle = null;
          data.run.phase = 'encounter';
          data.run.notice = '角色或战斗规则已更新，请重新挑战当前节点';
        }
        for (const row of nodes.legacyGuards(data)) nodes.updateGuard(row);
        if (data.run) {
          if (refreshOutfit || resetBattle) appearance.apply(data.run.role,r);
          if (data.run.notice === '击败龙城飞将') data.run.notice = '击败'+text[B.npc[16084].NpcName];
          equipment.prepare(data.run.role);
          if (!data.run.thirdPreview) {
            map.fillPreviews(data.run);
            if (!map.valid(data.run)) throw Error(damagedMessage);
          }
        }
        data.revision++;
      });
      old = ledger(role);
    }
    if (method === rules.methods.state) {
      if (p.battleID !== undefined && p.runID !== old.run?.id) throw Error('此轮探索已结束或已替换');
      return {eRet:1, state:view(old),
        ...(p.battleID !== undefined && {nativeBattle:battle.nativeBattle(old.run,p.battleID)})};
    }
    if (p.revision !== old.revision) throw Error('探索进度已更新，请按当前状态继续');
    let state;
    store.update(role => {
      const data = ledger(role);
      if (method === rules.methods.start) {
        if (data.run) throw Error('已有进行中的探索');
        if (p.careerID === undefined && p.bookID === undefined) {
          if (data.opening) throw Error('请选择开局武学和职业');
          data.opening = opening.draw();
        } else {
          if (!data.opening?.includes(p.bookID) || !opening.careers.includes(p.careerID))
            throw Error('请选择本次候选中的武学和职业');
          data.run = create(role,p.careerID,p.bookID);
          delete data.opening;
          data.bestFloor = Math.max(1,data.bestFloor);
        }
      } else act(data,p);
      data.revision++;
      role.endless = data;
      state = view(ledger(role));
    });
    return {eRet:1,state};
  } catch (error) {
    const response = {eRet:0, message:error.message};
    if (old && (!old.run || old.run.thirdPreview)) {
      try { response.state = view(old); }
      catch { response.message = damagedMessage; }
    }
    return response;
  }
}
module.exports = {rpc, onRebirth};
