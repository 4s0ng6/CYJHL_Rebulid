// Exploration data belongs to a run; it never overwrites the normal character.
const B = require("../effective-config.cjs").tables;
const crypto = require("crypto");
const pick = (a) => a[crypto.randomInt(a.length)];
function pickTrunk(ids) {
  const rows=ids.map(id=>B.Rogue_trunk[id]).filter(t=>t?.weight>0);
  if(!rows.length) return pick(ids);
  let draw=crypto.randomInt(rows.reduce((sum,t)=>sum+t.weight,0));
  return rows.find(t=>(draw-=t.weight)<0).id;
}
const attributes = {
  1: 7,
  2: 8,
  3: 9,
  4: 10,
  5: 11,
  6: 12,
  7: 13,
  8: 14,
  9: 15,
  10: 16,
  11: 17,
  12: 18,
  13: 19,
  14: 20,
  16: 21,
  17: 22,
  18: 23,
  19: 24,
  20: 25,
  21: 26,
  4001: 35,
};
const startingInnerBook = 105; // 吐纳法, equipped by the native opening card.
const startingWeaponTypes = {1:7, 2:5, 3:6, 4:8, 5:9, 6:4};
function options(original, secretNum = 0, random = () => crypto.randomInt(1e9)/1e9) {
  const books=Object.values(B.rogue_book),initial=books.filter(b=>b.begin===1&&b.type>=4);
  function draw(pool,weight){const total=pool.reduce((sum,b)=>sum+weight(b),0);let n=random()*total;return pool.find(b=>(n-=weight(b))<0)||pool[pool.length-1];}
  const weaponFor=type=>Object.values(B.item).find(i=>i.Type===21&&i.EquipType===1&&startingWeaponTypes[i.WeaponType]===type).ID;
  const pack=book=>[weaponFor(book.type),book.id,startingInnerBook],choices=[],pool=initial.slice();
  for(let i=0;i<3;i++){const book=draw(pool,b=>Number(b.weight.split('|')[0].split(',')[1])||1);choices.push(pack(book));pool.splice(pool.indexOf(book),1);}
  if(original&&secretNum>0){const entity=require('../battle-runtime.cjs').player(original),known=require('./starting-books.cjs').candidates(original,secretNum,entity);
    if(known.length)choices.push(pack(draw(known,row=>row.weight).book));
  }
  return choices;
}
function validStartingOption(row) {
  if (!Array.isArray(row) || row.length !== 3 || !row.every(Number.isInteger)) return false;
  const [weaponID, outerID, innerID] = row;
  const weapon = B.item[weaponID], outer = B.rogue_book[outerID], inner = B.rogue_book[innerID];
  return weapon?.Type === 21 && weapon.EquipType === 1 && outer?.type >= 4 &&
    startingWeaponTypes[weapon.WeaponType] === outer.type && inner?.type === 3 && inner.begin === 1;
}
function validStartingOptions(run) {
  return (run.startingBooksVersion === undefined || [1,2].includes(run.startingBooksVersion)) &&
    Array.isArray(run.initData) && run.initData.length > 0 && run.initData.every(validStartingOption);
}
function migrateStartingBooks(run, original) {
  if (run.initState !== 1) return false;
  if (!validStartingOptions(run)) return null;
  const choices = run.initData;
  const changed = choices.some(row => row[2] !== startingInnerBook);
  if (changed) for (const row of choices) row[2] = startingInnerBook;
  if (run.startingBooksVersion === 2) return changed;
  // The older fourth-book migration can change the external art at the chosen index.
  const next = options(original, run.role.talentMap.secretNum);
  run.initData = [...choices.slice(0,3), ...next.slice(3)];
  run.startingBooksVersion = 2;
  return true;
}
function role(original) {
  const b = Array(52).fill(0);
  b[1] = original.baseValueAy[1];
  b[3] = original.baseValueAy[3];
  b[49] = original.baseValueAy[49] || original.realm || 0;
  for (const [id, index] of Object.entries(attributes))
    b[index] = B.basic_attribute[id]?.Data || 0;
  b[27] = b[28] = b[11];
  b[29] = b[12];
  b[30] = b[25];
  b[31] = b[24];
  b[51] = {};
  return {
    roleID: original.roleID,
    serverID: require('../realms.cjs').roleServer(original),
    isRogueRole: true,
    baseValueAy: b,
    skillMap: Object.fromEntries(
      Array.from({ length: 9 }, (_, i) => [i + 1, [600, 0, 1]]),
    ),
    equipments: {},
    PlayerEquip: {},
    WeapToSkill: { 1: 9, 2: 7, 3: 8, 4: 1, 5: 2, 6: 3, 7: 4, 8: 5, 9: 6 },
    skillGrasp: { skillGrasp: {}, knackBag: structuredClone(original.skillGrasp?.knackBag||[]) },
    books: {},
    itemObj: {},
    treasure: {},
    treasureGrowthWins: {},
    waitTr: {},
    talentMap: { data: {} },
    trEffectNum: {},
    acquiredTreasures: [],
  };
}
function create(original, levelId, select = pick) {
  const level = B.rogue_level[levelId],
    md = { 0: [] };
  const player = role(original);
  player.talentMap = structuredClone(
    original.rogueTalent || { points: 0, data: {} },
  );
  Object.assign(
    player.talentMap,
    require("./progression.cjs").gains(player.talentMap.data),
  );
  for (const entry of String(level.buff).split("|")) {
    const [type, id, amount] = entry.split(",").map(Number);
    if (type === 1 && id === 4001) player.baseValueAy[35] += amount;
    else if (type === 1 && B.item[id])
      player.itemObj[id] = (player.itemObj[id] || 0) + amount;
    else if (type === 2 && B.rogue_item[id])
      acquire(player, id);
  }
  for (let floor = 1; floor <= level.floor; floor++) {
    // A layout group may omit a floor (group 4 has no first floor). Choose
    // each floor from the configured layouts that actually provide it.
    const groups = level.map.filter((g) =>
      Object.values(B.rogue_point).some(
        (p) => p.group === g && p.floor === floor,
      ),
    );
    const group = select(groups);
    for (const point of Object.values(B.rogue_point).filter(
      (p) => p.group === group && p.floor === floor,
    )) {
      const eligible = point.trunk.filter((id) =>
        B.Rogue_trunk[id]?.levelunlock.includes(levelId),
      );
      (md[point.floor] ||= []).push({
        [point.id]: pickTrunk(eligible.length ? eligible : point.trunk),
      });
    }
  }
  const run = {
    levelId,
    initState: 1,
    startingBooksVersion: 2,
    initData: options(original, player.talentMap.secretNum),
    placeId: 0,
    isHide: 0,
    started: Date.now(),
    returnMap: structuredClone(original.map || {savedMapID:"1004",spawnX:0,spawnY:0}),
    mapData: {
      md,
      td: trunkData(0, level.prepare, 0),
      f: 0,
      fbs: [],
      fbz: [],
      mded: {},
      ps: [],
      s: 0,
      ir: 0,
    },
    mapData2: { md: {}, ps: [] },
    role: player,
    fightCount: 0,
    useCoins: 0,
    startBookNum: player.talentMap.startBookNum,
    freeRefreshNum: player.talentMap.freeRefreshNum,
    lootRefreshes: 0,
  };
  prepare(run);
  return run;
}
function prepare(run,original){let changed=restoreSkills(run);if(original){const serverID=require('../realms.cjs').roleServer(original);if(run.role.serverID!==serverID){run.role.serverID=serverID;changed=true;}}for(const [id,n]of Object.entries(run.role.itemObj)){if(n>0&&B.item[id]?.EquipType>0){const row=run.role.PlayerEquip[id]||[1,0,0];row[1]+=n;run.role.PlayerEquip[id]=row;delete run.role.itemObj[id];changed=true;}}run.mapData.mded||={};for(const floor of Object.values(run.mapData.md))for(const node of floor){const [point,trunk]=Object.entries(node)[0];if(B.Rogue_trunk[trunk]&&!Object.hasOwn(run.mapData.mded,point)){require('./effects.cjs').elites(run,Number(point),B.Rogue_trunk[trunk]);changed=true;}}
 const reserved=[],names=treasureNames(run.role),source=require('./loot.cjs').policy(run),pages=run.mapData.td.zd;
 const {canLearn}=require('./skills.cjs');
 for(const [pageIndex,page] of pages.entries()){for(let i=0;i<page.length;i++){
   let value=page[i],treasure=String(value).startsWith('b_'),id=treasure?Number(String(value).slice(2)):Number(value),name=B.rogue_item[id]?.name;
   const exhausted=!treasure&&B.rogue_book[id]&&!canLearn(run.role,B.rogue_book[id]);
   if(source&&(exhausted||reserved.some(held=>String(held)===String(value))||(treasure&&names.has(name)))){
     const remaining=page.slice(i+1).concat(...pages.slice(pageIndex+1));
     value=require('./loot.cjs').draw(run,source,[...reserved,...remaining],1)[0]??null;
     changed=true;
     if(value===null){page.splice(i--,1);continue;}
     page[i]=value;
   }
   reserved.push(value);if(String(value).startsWith('b_'))names.add(B.rogue_item[String(value).slice(2)]?.name);
 }}
 if(run.mapData.td.zd.some(page=>!page.length)){run.mapData.td.zd=run.mapData.td.zd.filter(page=>page.length);changed=true;}
 return changed;
}
function trunkData(pId, mId, n) {
  return {
    pId,
    hpId: 0,
    mId,
    n,
    ct: 0,
    zd: [],
    adv: [],
    fs: 0,
    ed: {},
    tIds: [],
    sc: 0,
    gb: {},
    gbn: 0,
    eI: 0,
    gt: 0,
  };
}
function learn(run, id) {
  const book = B.rogue_book[id];
  const r = run.role;
  if (!require('./skills.cjs').canLearn(r,book)) return {};
  r.books[id] = (r.books[id] || 0) + 1;
  return learnSkills(r,book,r.books[id]===2);
}
function learnSkills(r,book,again=false) {
  const delta={};
  const {canGrasp,grantBookKnacks}=require('./skills.cjs'),grasp=canGrasp(book);
  const children = new Set(book.skill);
  for (const sk of children)
    for (const child of [...(B.skill[sk]?.BigSkill||[]),...(B.skill[sk]?.Type1===2?B.skill_quality[sk]?.[3]?.BigSkill||[]:[])])
      if (B.skill[child]) children.add(child);
  for (const sk of children) {
    const skill=B.skill[sk],level=skill.Type1<3?600:1;
    r.skillMap[sk] = delta[sk] = [
      Math.max(level, r.skillMap[sk]?.[0] || 0),
      r.skillMap[sk]?.[1] || 0,
      r.skillMap[sk]?.[2] || 1,
    ];
    if(skill.Type1!==2||!B.skill_quality[sk]?.[3])continue;
    if(!grasp){delete r.skillGrasp.skillGrasp[sk];continue;}
    grantBookKnacks(r,sk,again);
  }
  return delta;
}
function restoreSkills(run) {
  if(run.skillVersion===3)return require('./skills.cjs').normalize(run.role);
  const r=run.role;
  for(let id=1;id<=9;id++)r.skillMap[id]=[600,0,1];
  for(const [id,count]of Object.entries(r.books))
    if(count>0&&B.rogue_book[id])learnSkills(r,B.rogue_book[id],count===2);
  require('./skills.cjs').normalize(r);
  run.skillVersion=3;
  return true;
}
function career(run, id) {
  const c = B.rogue_career[id],
    r = run.role,
    b = r.baseValueAy;
  for (const entry of c.ability.split("|")) {
    const [key, value] = entry.split(",").map(Number);
    if (attributes[key] !== undefined) {
      if (key === 4001) b[35] += value;
      else b[attributes[key]] = value;
    }
  }
  b[50] = id;
  for (const line of B.rogue_level[run.levelId].level_buff.split("|")) {
    const [type, value] = line.split(",").map(Number), index = {6:11,7:12,8:13,9:14}[type];
    if (index) b[index] *= 1 + value;
  }
  b[37] = b[7];
  b[38] = b[8];
  b[39] = b[9];
  b[40] = b[10];
  r.PlayerEquip[9568] = [1, 1, 0];
  r.equipments[2] = 9568;
  for (const line of c.item.split("|")) {
    const [type, item, n] = line.split(",").map(Number);
    if (type === 1 && B.item[item]) {
      if (B.item[item].EquipType) r.PlayerEquip[item] = [1, n || 1, 0];
      else r.itemObj[item] = (r.itemObj[item] || 0) + (n || 1);
    } else if (type === 2) acquire(r, item);
  }
  // skin contains a wig and a costume, not one costume for each gender.
  for (const skin of c.skin) if (B.item[skin]) {
    r.PlayerEquip[skin] = [1, 1, 0];
    r.equipments[B.item[skin].EquipType] = skin;
  }
  acquire(r, {1:299,2:300,3:301,4:303,5:302,6:304,7:299,8:300,9:301,10:303,11:302,12:304,13:305,14:306}[id]);
  const e = require("../battle-runtime.cjs").player(r);
  b[27] = b[28] = e.hp.finalValue;
  b[29] = e.mp.finalValue;
}
function payload(run) {
  run.role.baseValueAy[51] = require("./commerce.cjs").gains(run.role);
  const r = run.role;
  return {
    eRet: 1,
    levelId: run.levelId,
    rogueTaskState: run.quests || {accepted:[],finished:{},won:[]},
    returnMap: run.returnMap,
    placeId: run.placeId,
    helperId: 0,
    isHide: run.isHide,
    mapData: run.mapData,
    mapData2: run.mapData2,
    playerData: {
      ...require('../realms.cjs').roleInfo(r),
      info: { baseValueAy: r.baseValueAy },
      skillMap: r.skillMap,
      skillGraspData: r.skillGrasp,
      WeapToSkill: r.WeapToSkill,
      equipments: r.equipments,
      equips: r.PlayerEquip,
      itemObj: r.itemObj,
      books: r.books,
      treasure: r.treasure,
      waitTr: r.waitTr,
      talentMap: r.talentMap,
      trEffectNum: r.trEffectNum,
    },
    initState: run.initState,
    initData: run.initData,
    refreshCZPrice:
      run.freeRefreshNum > 0 ? 0 : require("../config/constants.json")[513],
    refreshLimitNum: 5 + (r.talentMap.storeRefreshNum || 0),
    rgTXId: 0,
    startBookNum: run.startBookNum,
  };
}
function current(run) {
  return {
    eRet: 1,
    currentMapData: run.mapData,
    mapData2: run.mapData2,
    isHide: run.isHide,
  };
}
function available(run, pointID) {
  const dest = B.rogue_point[pointID],
    m = run.mapData,
    now = B.rogue_point[m.td.pId];
  if (!dest || !(m.md[dest.floor] || []).some((o) => Object.hasOwn(o, pointID)))
    return false;
  if (!run.placeId || m.td.zd.length || (now && !m.ps.includes(now.id)))
    return false;
  if (
    !now ||
    (m.ps.includes(now.id) &&
      !(m.md[now.floor] || []).some((o) =>
        B.rogue_point[Object.keys(o)[0]].unlock.includes(now.id),
      ))
  )
    return !dest.unlock.length && dest.floor === (now ? now.floor + 1 : 1);
  return dest.floor === now.floor && dest.unlock.includes(now.id);
}
function enter(run, id) {
  const m = run.mapData,
    point = B.rogue_point[id],
    trunkID = m.md[point.floor].find((o) => Object.hasOwn(o, id))[id],
    t = B.Rogue_trunk[trunkID];
  run.quests={accepted:[],finished:{},won:[],seen:run.quests?.seen||[],npcs:[]};
  require("./effects.cjs").floor(run, point.floor);
  m.f = point.floor;
  m.ir=0;
  delete run.pvpOpponent;
  delete run.pvpLoot;
  m.isPvP = t.type === 6001;
  m.td = trunkData(id, pick(t.maps), pick(t.npc));
  m.td.fs = [1001, 4001, 6001].includes(t.type) ? 1 : 0;
  if(t.type===6001)require('./node-players.cjs').record(run.role.roleID,run);
  const gather = Object.values(B.rogue_gather).filter((g) => g.floor.includes(point.floor));
  if (gather.length) {
    m.td.gt = 2;
    m.td.gatherTable = pick(gather).id;
  }
  if (!Object.hasOwn(m.mded, id))
    require("./effects.cjs").elites(run, id, t);
  if (t.type === 5001) require("./store.cjs").refresh(run);
  require("./store.cjs").refresh(run, true);
  require("./hidden.cjs").attach(run);
  return t;
}
function endData(run, win = false, npcID = 0, turn = 0) {
  const score = require("./records.cjs").score(run);
  const [low, high] = B.rogue_level[run.levelId].judge;
  return {
    levelId: run.levelId,
    win,
    finalBoosId: npcID,
    bossTurn: turn,
    fightCount: run.fightCount,
    skillCount: Object.keys(run.role.books).length,
    treasureCount: Object.values(run.role.treasure).reduce((a, b) => a + b, 0),
    useCoins: run.useCoins,
    score,
    evaluateLevel: win ? (score >= high ? 1 : score >= low ? 2 : 3) : 5,
  };
}
function trunk(run) {
  const m = run.mapData;
  const id = m.md[m.f]?.find((o) => Object.hasOwn(o, m.td.pId))?.[m.td.pId];
  return B.Rogue_trunk[id];
}
function delta(run) {
  const r = run.role,
    b = r.baseValueAy;
  return {
    trch: r.treasure,
    trGainBuff: require("./commerce.cjs").gains(r),
    eco: { coins: b[35] },
    ivch: r.itemObj,
    attrch: { curhp: b[27], hplmt: b[28], curmp: b[29] },
  };
}
function weighted(rows, field, floor, rarities) {
  const values = rows
    .map((row) => [
      row,
      Number(
        String(row[field])
          .split("|")
          .find((x) => Number(x.split(",")[0]) === Math.min(5, floor))
          ?.split(",")[1],
      ) || 0,
    ])
    .filter(
      ([row, w]) => w > 0 && (!rarities.length || rarities.includes(row.rare)),
    );
  if (!values.length) return null;
  let draw =
    (crypto.randomInt(1e9) / 1e9) * values.reduce((n, [row, w]) => n + w, 0);
  for (const [row, w] of values) {
    draw -= w;
    if (draw < 0) return row;
  }
}
function acquire(role, id) {
  id = Number(id);
  if (!B.rogue_item[id] || role.treasure[id] > 0) return false;
  if(!(role.acquiredTreasures ||= []).includes(id))role.acquiredTreasures.push(id);
  role.treasure[id] = 1;
  return true;
}
function treasureNames(role,exclude=[]){
  const ids=[...Object.keys(role.treasure).filter(id=>role.treasure[id]>0),...(role.acquiredTreasures||[]),
    ...exclude.filter(value=>String(value).startsWith('b_')).map(value=>String(value).slice(2))];
  return new Set(ids.map(id=>B.rogue_item[id]?.name).filter(Boolean));
}
function loot(run, kind, rarities = [], exclude = [], preferred = null) {
  const names=kind===1?treasureNames(run.role,exclude):null;
  const reserved=new Set(exclude.map(String)),{canLearn}=require('./skills.cjs');
  const rows =
    kind === 1
      ? Object.values(B.rogue_item).filter(
          (x) => (!preferred||preferred.has('b_'+x.id)) && require('./eligibility.cjs').trialTreasure(run,x) && !names.has(x.name),
        )
      : Object.values(B.rogue_book).filter(
          (x) =>
            (!preferred||preferred.has(x.id)) && x.lvunlock <= run.levelId &&
            canLearn(run.role,x) && !reserved.has(String(x.id)),
        );
  const row = weighted(
    rows,
    kind === 1 ? "floor" : "weight",
    run.mapData.f,
    rarities,
  );
  return row ? (kind === 1 ? "b_" + row.id : row.id) : null;
}
function chestLoot(run) {
  return require('./loot.cjs').chest(run);
}
function refreshLoot(run){return require('./loot.cjs').refresh(run);}
function repeatChest(run) {
  const td=run.mapData.td;
  if(!td.chestRepeat||crypto.randomInt(100)>=50)return false;
  const choices=chestLoot(run);if(!choices.length)return false;
  td.zd.push(choices);td.zdc=(td.zdc||0)+1;return true;
}
function complete(run, battleStats, response={note:{rogueCh:{}}}) {
  response.note||={};response.note.rogueCh||={};
  const m = run.mapData;
  if (m.ps.includes(m.td.pId)) return {};
  m.ps.push(m.td.pId);
  const id = m.md[m.f].find((o) => Object.hasOwn(o, m.td.pId))[m.td.pId],
    t = B.Rogue_trunk[id],
    rewards = {};
  m.s += t.score;
  if(t.type===4001&&Number.isFinite(battleStats?.turn)){
    const turn=battleStats.turn;
    let bonus=require('./records.cjs').bossBaseScore(turn);
    if(t.extra_score?.length===4){
      const [minimum,maximum,fullUntil,zeroAfter]=t.extra_score;
      const factor=zeroAfter>fullUntil?Math.max(0,Math.min(1,(zeroAfter-turn)/(zeroAfter-fullUntil))):Number(turn<=fullUntil);
      bonus+=Math.floor(minimum+(maximum-minimum)*factor);
    }
    m.s+=bonus;run.bossScore=(run.bossScore||0)+bonus;
  }
  m.s += (m.mded[m.td.pId]?.[0] || []).reduce(
    (n, id) => n + (B.rogue_elite[id]?.score || 0),
    0,
  );
  if (t.valuables !== "0") {
    if(t.type===6001&&battleStats&&Object.hasOwn(battleStats,'enemyRole'))
      require('./loot.cjs').freezeOpponent(run,battleStats.enemyRole);
    // Original zd is a queue of three-choice loot sets. A b_ prefix denotes a
    // treasure; numeric choices denote a book, as consumed by RogueRewardUI.
    const loot=chestLoot(run);
    if(loot.length){m.td.zd.push(loot);m.td.zdc=m.td.zd.length;m.td.chestRepeat=[1001,4001,6001].includes(t.type);}
  }
  m.td.adv=require('./adventures.cjs').draw(run,t);
  for (const line of t.reward.split("|")) {
    const [item, n, prob] = line.split(",").map(Number);
    if (B.item[item] && crypto.randomInt(100) < prob) {
      rewards[item] = (rewards[item] || 0) + n;
      require('./commerce.cjs').grant(run,1,item,n,response);
    }
  }
  return response.rewardArray||{};
}
module.exports = {
  B,
  pick,
  options,
  validStartingOptions,
  migrateStartingBooks,
  create,
  prepare,
  learn,
  career,
  payload,
  current,
  available,
  enter,
  endData,
  complete,
  chestLoot,
  refreshLoot,
  repeatChest,
  trunk,
  delta,
  loot,
  acquire,
  attributes,
};
