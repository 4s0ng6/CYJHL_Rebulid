// Exploration data belongs to a run; it never overwrites the normal character.
const B = require("../effective-config.cjs").tables;
const crypto = require("crypto");
const sky = require('./sky.cjs');
const odds = require('./odds.cjs');
const treasureWeight=odds.treasureWeights(B.rogue_item,B.rogue_suit);
const seasonal = require('./seasonal.cjs');
const {pick,pickTrunk:selectTrunk,current:activeSkill} = require('../exploration/config.cjs');
const {attributes, role, career:applyCareer, acquire, playerData} = require('../exploration/role-template.cjs');
function career(run,id) {
  // Apply ordinary equipment rules before initializing HP and MP. The
  // constable's robe replaces the opening robe. Endless has its own loadout.
  const items={note:{rogueCh:{}}};
  applyCareer(run,id,{
    nativeAge:true,
    careerItem:require('./scout.cjs').careerItem,
    giveEquipment:(item,n)=>require('./commerce.cjs').grant(run,1,item,n,items),
  });
  return items.note.rogueCh.eqch;
}
function restoreCareerAge(player) {
  const b=player.baseValueAy, career=B.rogue_career[b[50]], initial=B.basic_attribute[14].Data;
  if (!career || b[20]===initial) return false;
  // Only convert the exact value the former career assignment wrote.
  const legacy=career.ability.split('|').find(entry=>entry.startsWith('14,'));
  if (!legacy || b[20]!==Number(legacy.split(',')[1]) ||
      ![b[27],b[28],b[29]].every(value=>Number.isSafeInteger(value) && value>=0) ||
      !b[28] || b[27]>b[28]) return false;
  const before={...player,baseValueAy:b.slice()};
  b[20]=initial;
  require('./commerce.cjs').adjustVitals(before,player);
  return true;
}
const startingInnerBook = 105; // 吐纳法, equipped by the native opening card.
const startingWeaponTypes = {1:7, 2:5, 3:6, 4:8, 5:9, 6:4};
function options(original, secretNum = 0, random = () => crypto.randomInt(1e9)/1e9, rgTXId = 0) {
  const books=Object.values(B.rogue_book),initial=books.filter(b=>b.begin===1&&b.type>=4);
  function draw(pool,weight) {
    const selected=odds.draw(pool.map(row=>[row,weight(row)]),null,null,random());
    if(!selected)throw Error('无量初始武学缺少可选权重');
    return selected;
  }
  const weaponFor=type=>Object.values(B.item).find(i=>i.Type===21&&i.EquipType===1&&startingWeaponTypes[i.WeaponType]===type).ID;
  const pack=book=>[weaponFor(book.type),book.id,startingInnerBook],choices=[],pool=initial.slice();
  for(let i=0;i<3;i++){
    const book=draw(pool,b=>sky.bookWeight(rgTXId,b,floorWeight(b.weight,0)));
    choices.push(pack(book));pool.splice(pool.indexOf(book),1);
  }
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
  const next = options(original, run.role.talentMap.secretNum, undefined, run.rgTXId);
  run.initData = [...choices.slice(0,3), ...next.slice(3)];
  run.startingBooksVersion = 2;
  return true;
}
function pickTrunk(ids) {
  const pool=ids.filter(id=>B.Rogue_trunk[id]?.weight>0);
  if(!pool.length)throw Error('无量地图缺少当前难度的有效关卡');
  return selectTrunk(pool);
}
function create(original, levelId, select = pick) {
  const level = B.rogue_level[levelId],
    md = { 0: [] };
  const player = role(original), started = Date.now(), rgTXId = sky.current(started);
  const passive = sky.treasure(rgTXId);
  if (passive) acquire(player,passive);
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
      acquire(player, seasonal.startingTreasure(id));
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
        [point.id]: seasonal.trunk(pickTrunk(eligible),levelId),
      });
    }
  }
  const run = {
    levelId,
    initState: 1,
    startingBooksVersion: 2,
    initData: options(original, player.talentMap.secretNum, undefined, rgTXId),
    placeId: 0,
    isHide: 0,
    started, rgTXId,
    returnMap: structuredClone(original.map),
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
    fightCountVersion: 1,
    useCoins: 0,
    startBookNum: player.talentMap.startBookNum,
    freeRefreshNum: player.talentMap.freeRefreshNum,
    lootRefreshes: 0,
  };
  prepare(run);
  return run;
}
function prepare(run,original) {
  let changed=restoreSkills(run);
  if(original) {
    const serverID=require('../realms.cjs').roleServer(original);
    if(run.role.serverID!==serverID){run.role.serverID=serverID;changed=true;}
  }
  if(restoreCareerAge(run.role))changed=true;
  if(require('./records.cjs').restoreFights(run))changed=true;

  // Earlier runs stored unequipped gear in the consumable inventory.
  for(const [id,n] of Object.entries(run.role.itemObj)) {
    if(!Number.isSafeInteger(n) || n<1 || !(B.item[id]?.EquipType>0))continue;
    // Leave unknown stack formats and unsafe sums exactly where they were.
    // A legacy bag entry is removed only when its full quantity can move.
    if(!require('./commerce.cjs').validEquipment(run.role,id))continue;
    const row=run.role.PlayerEquip[id]??[1,0,0];
    if(!Number.isSafeInteger(row[1]+n))continue;
    row[1]+=n;
    run.role.PlayerEquip[id]=row;
    delete run.role.itemObj[id];
    changed=true;
  }
  const map=run.mapData;
  if(map.mded===undefined){map.mded={};changed=true;}
  for(const floor of Object.values(map.md))for(const node of floor) {
    const [point,trunk]=Object.entries(node)[0];
    if(!B.Rogue_trunk[trunk] || Object.hasOwn(map.mded,point))continue;
    require('./effects.cjs').elites(run,Number(point),B.Rogue_trunk[trunk]);
    changed=true;
  }
  for(const current of [map,run.parentMapData,run.hiddenMapData]) {
    const node=current?.td;
    if(!node)continue;
    // Drop only the discontinued shelf, never the character's purchases or currency.
    if (node.gb && typeof node.gb==='object' && !Array.isArray(node.gb) &&
        Object.entries(node.gb).every(([id,n])=>B.rogue_store[id]?.type===3 && (n===0 || n===1))) {
      delete node.gb;
      changed=true;
    }
    if (Number.isSafeInteger(node.gbn) && node.gbn>=0) {
      delete node.gbn;
      changed=true;
    }
    if(require('./store.cjs').prepare(run,current))changed=true;
    if(node.tj===undefined){node.tj=Number(node.pId>0);changed=true;}
    if(node.itemKey===undefined){node.itemKey=crypto.randomUUID();changed=true;}
    if(node.lootKey===undefined){node.lootKey=crypto.randomUUID();changed=true;}
    if(node.gt>0 && node.gatherKey===undefined){node.gatherKey=crypto.randomUUID();changed=true;}
  }
  if(require('./loot.cjs').restoreChoices(run,treasureNames(run.role)))changed=true;
  if(require('./hidden.cjs').attach(run))changed=true;
  return changed;
}
function trunkData(pId, mId, n) {
  return {
    pId,
    // HumanNpc.onLoad controls the dragon crystal from nowTrunkData.tj.
    tj: Number(pId>0),
    hpId: 0,
    mId,
    n,
    ct: 0,
    zd: [],
    lootKey: crypto.randomUUID(),
    itemKey: crypto.randomUUID(),
    adv: [],
    fs: 0,
    ed: {},
    shopKey: crypto.randomUUID(),
    tIds: [],
    sc: 0,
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
  const B=require('../grasp-policy.cjs').tables();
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
// Unknown old formats remain in storage for recovery. Never project even a
// malformed gold shelf into a resumed native scene.
function visibleMap(map) {
  if (!map?.td || (!Object.hasOwn(map.td,'gb') && !Object.hasOwn(map.td,'gbn'))) return map;
  const {gb,gbn,...td}=map.td;
  return {...map,td};
}
function payload(run) {
  run.role.baseValueAy[51] = require("./commerce.cjs").gains(run.role);
  return {
    eRet: 1,
    levelId: run.levelId,
    rogueTaskState: run.quests || {accepted:[],finished:{},won:[]},
    returnMap: run.returnMap,
    placeId: run.placeId,
    helperId: 0,
    isHide: run.isHide,
    mapData: visibleMap(run.mapData),
    mapData2: require('./hidden.cjs').view(run),
    playerData: playerData(run.role),
    initState: run.initState,
    initData: run.initData,
    refreshCZPrice:
      run.freeRefreshNum > 0 ? 0 : require("../config/constants.json")[513],
    refreshLimitNum: require('./store.cjs').refreshLimit(run),
    rgTXId: run.rgTXId ?? 0,
    startBookNum: run.startBookNum,
  };
}
function current(run) {
  return {
    eRet: 1,
    currentMapData: visibleMap(run.mapData),
    mapData2: require('./hidden.cjs').view(run),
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
function enter(run, id, walk=false) {
  const m = run.mapData,
    previous=m.td,
    point = B.rogue_point[id],
    trunkID = m.md[point.floor].find((o) => Object.hasOwn(o, id))[id],
    t = B.Rogue_trunk[trunkID];
  run.quests={accepted:[],finished:{},won:[],seen:run.quests?.seen||[],npcs:[]};
  require("./effects.cjs").floor(run, point.floor);
  m.f = point.floor;
  delete run.pvpOpponent;
  delete run.pvpLoot;
  m.isPvP = t.type === 6001;
  const npc = pick(t.npc);
  const scene = t.type === 4001 && t.maps.length === t.npc.length
    ? t.maps[t.npc.indexOf(npc)] : pick(t.maps);
  m.td = trunkData(id, scene, npc);
  // ir describes this shelf only. Older saves carried it across the run.
  m.ir = 0;
  if (walk) {
    // The destination is a route junction only. Do not spawn a new fight,
    // shop, adventure or pickup and do not run the reward/score path.
    m.td.n=0;
    m.isPvP=false;
    if (previous.hId && run.hiddenMapData) {
      m.td.hId=previous.hId;
      m.td.hpId=previous.hpId;
    }
    if (!m.ps.includes(id)) {
      (m.walked ||= []).push(id);
      pass(run,{});
    }
    return t;
  }
  m.td.fs = [1001, 4001, 6001].includes(t.type) ? 1 : 0;
  if(t.type===6001)require('./node-players.cjs').record(run.role.roleID,run);
  require('./gather.cjs').place(run,t);
  if (!Object.hasOwn(m.mded, id))
    require("./effects.cjs").elites(run, id, t);
  if (t.type === 5001) require("./store.cjs").refresh(run);
  return t;
}
function endData(run, win = false, npcID = 0, turn = 0) {
  const records = require("./records.cjs");
  const started = Boolean(run.placeId);
  const score = started ? records.score(run,win) : 0;
  const boss = npcID>0 && !run.isHide && trunk(run)?.type===4001;
  return {
    levelId: run.levelId,
    win,
    // The native boss row says "击败了". Never show it for a loss.
    finalBoosId: win && boss ? npcID : 0,
    bossTurn: win && boss ? turn : 0,
    fightCount: started ? records.fightCount(run) : 0,
    // NewSSHelper skips replaced arts. A single book can teach both the
    // original art and its replacement (1007 -> 1402), plus child moves.
    skillCount: started ? Object.keys(run.role.skillMap).filter(id=>{
      const skill=B.skill[id];
      return skill?.Type>1 && [1,2].includes(skill.Type1) &&
        run.role.skillMap[id]?.[0]>0 && activeSkill(run.role,id)===Number(id);
    }).length : 0,
    // RogueItemUI.initPreciousData hides passive effects from careers,
    // difficulty and weekly weather. They are not collectible items.
    treasureCount: started ? Object.entries(run.role.treasure).reduce((n,[id,count]) =>
      n + (B.rogue_item[id]?.invisible===0 && count>0 ? count : 0),0) : 0,
    useCoins: started ? run.useCoins ?? 0 : 0,
    score,
    evaluateLevel: records.evaluation(run.levelId,score,win,boss),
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
function floorWeight(text,floor) {
  for(const pair of text.split('|')){
    const [index,weight]=pair.split(',').map(Number);
    if(index===floor)return weight;
  }
  return 0;
}
function weighted(rows, field, floor, rarities, adjust, shares) {
  const values = rows
    .map(row=>[row,adjust(row,floorWeight(row[field],floor))])
    .filter(
      ([row, w]) => w > 0 && (!rarities.length || rarities.includes(row.rare)),
    );
  return odds.draw(values, shares, row=>row.rare-1);
}
function treasureNames(role,exclude=[]){
  const ids=[...Object.keys(role.treasure).filter(id=>role.treasure[id]>0),...(role.acquiredTreasures||[]),
    ...exclude.filter(value=>String(value).startsWith('b_')).map(value=>String(value).slice(2))];
  return new Set(ids.map(id=>B.rogue_item[id]?.name).filter(Boolean));
}
function loot(run, kind, rarities = [], exclude = [], preferred = null, battleChest = false) {
  const battleBook=kind===2 && trunk(run)?.type===1001;
  const names=kind===1?treasureNames(run.role,exclude):null;
  const reserved=new Set(exclude.map(String)),{canLearn}=require('./skills.cjs');
  const rows =
    kind === 1
      ? Object.values(B.rogue_item).filter(
          (x) => (!preferred||preferred.has('b_'+x.id)) && require('./eligibility.cjs').trialTreasure(run,x) && !names.has(x.name),
        )
      : Object.values(B.rogue_book).filter(
          (x) =>
            (!preferred||preferred.has(x.id)) && x.lvunlock <= run.levelId && seasonal.book(x) &&
            canLearn(run.role,x) && !reserved.has(String(x.id)),
        );
  const row = weighted(
    rows,
    kind === 1 ? "floor" : "weight",
    run.mapData.f,
    rarities,
    (row,base) => kind===1 ? treasureWeight(run.role.treasure,row,base) : sky.bookWeight(run.rgTXId,row,base) ||
      (battleBook ? sky.specialBook(run,row,run.mapData.f) : 0),
    battleChest && !preferred && !rarities.length
      ? odds.published[kind===1?'treasures':'books'][run.mapData.f-1] : null,
  );
  return row ? (kind === 1 ? "b_" + row.id : row.id) : null;
}
function chestLoot(run) {
  return require('./loot.cjs').chest(run);
}
function refreshLoot(run){return require('./loot.cjs').refresh(run);}
function repeatChest(run) {
  const td=run.mapData.td;
  if(!td.chestRepeat)return false;
  // Only the initial victory chest rolls 玄机天降. Old saves may still have
  // the flag set on an already awarded second page. Keep that page playable.
  td.chestRepeat=false;
  if(td.zdc!==1 || td.zd.length || crypto.randomInt(100)>=50)return false;
  const choices=require('./loot.cjs').chest(run,true);if(!choices.length)return false;
  td.zd.push(choices);td.zdc=2;return true;
}
function pass(run, response) {
  const m = run.mapData;
  if (m.ps.includes(m.td.pId)) return false;
  m.ps.push(m.td.pId);
  const hidden = require('./hidden.cjs');
  hidden.attach(run);
  // Native reward and event callbacks read mapData2 at the response root.
  response.mapData2 = run.mapData2 = hidden.view(run);
  return true;
}
function complete(run, battleStats, response={note:{rogueCh:{}}}) {
  response.note||={};response.note.rogueCh||={};
  const m = run.mapData;
  if (!pass(run,response)) return {};
  const id = m.md[m.f].find((o) => Object.hasOwn(o, m.td.pId))[m.td.pId],
    t = B.Rogue_trunk[id];
  m.s += t.score + sky.bonus(run,2,t.type);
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
      require('./commerce.cjs').grant(run,1,item,n,response,Boolean(battleStats));
    }
  }
  return response.rewardArray||{};
}
module.exports = {
  B,
  pickTrunk,
  role,
  pick,
  options,
  validStartingOptions,
  migrateStartingBooks,
  create,
  prepare,
  learn,
  career,
  payload,
  playerData,
  current,
  available,
  enter,
  pass,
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
