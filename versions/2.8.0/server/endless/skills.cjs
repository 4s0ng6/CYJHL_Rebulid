const { randomInt } = require('node:crypto');
const config = require('../effective-config.cjs');
const policy = require('../grasp-policy.cjs');
const {openingStar,maxBookStar} = require('../../client/rules/endless-cycle.js');

const gradeNames = ['', '江湖武学', '门派武学', '紫皮江湖武学', '绝学', '羊皮绝学', '六星武学'];
const nativeBookMoves = new Map(Object.values(config.tables.rogue_book)
  .filter(row => row.skill.slice(1).every(id => config.tables.skill[id]?.Type1 !== 2))
  .map(row => [row.skill[0], row.skill.slice(1)]));
const catalogue = Object.fromEntries(Object.values(config.skillsExtra.ill)
  .filter(illustration => illustration.available === 1 && gradeNames[illustration.rare] &&
    config.tables.skill[illustration.skillid]?.Type1 === 2)
  .map(illustration => {
    const { skillid: id, rare: star, picture } = illustration;
    const { Name, Type: type } = config.tables.skill[id];
    return [id, { kind: 'book', id, star, type, picture, name: config.skillsExtra.text[Name] }];
  }));

function book(id, star = catalogue[id]?.star) {
  const entry = catalogue[id];
  if (!entry || !Number.isInteger(star) || star < entry.star || star > maxBookStar) return null;
  return { ...entry, star, grade: gradeNames[star], level: star * 100 };
}

function investedCopies(role,id) {
  const recorded = role.endlessBookInputs?.[id];
  if (recorded !== undefined) return Number.isSafeInteger(recorded) && recorded > 0 ? recorded : 0;
  // Legacy ledgers store only the fused stack. Original shops and chests
  // awarded books at their catalogue tier and each fusion raised one tier.
  const base = catalogue[id]?.star;
  let total = 0;
  for (const [star,count] of Object.entries(role.endlessBooks?.[id] || {})) {
    if (!book(id,Number(star)) || !Number.isSafeInteger(count) || count < 0) return 0;
    total += (Number(star) - base + 1) * count;
  }
  return Number.isSafeInteger(total) ? total : 0;
}

function inventory(role) {
  const B = policy.tables();
  return Object.entries(role.endlessBooks || {}).map(([id, copies]) => {
    const quantities = Object.fromEntries(Object.entries(copies).filter(([, n]) => n > 0));
    const high = Math.max(...Object.keys(quantities).map(Number));
    const entry = book(id, high);
    if (!entry) return null;
    const stage = stageFor(B, id, high);
    return {
      ...entry, counts: quantities, invested:investedCopies(role,id), stage, equipped: role.WeapToSkill[entry.type] === entry.id,
      knacks: knacks(B, entry.id, high).map(row => ({
        id: row.ID, name: config.skillsExtra.text[row.nameID], grade: row.Trick_quality,
        stage: row.Trick_use_quality, active: role.endlessKnackChoices?.[id]
          ? role.endlessKnackChoices[id].includes(row.ID) : usable(B, entry.id, row, stage),
      })),
    };
  }).filter(Boolean);
}

function stageFor(B, id, star) {
  return Math.min(star, B.skill_quality[id]?.maxVal || 0);
}

function usable(B, id, row, stage) {
  const firstStage = B.localGraspFirstStage?.[id] ?? B.skill[id].op_quality;
  return Boolean(B.skill_quality[id]?.[stage] && stage >= firstStage && stage >= row.Trick_use_quality);
}

function knacks(tables, id, star) {
  const groups = new Map();
  const grade = Math.min(star,5);
  for (const row of Object.values(tables.skill_Trick)) {
    if (row.Trick_quality === grade && row.Trick_des_group && row.Trick_use_skill.includes(id)) {
      groups.set(row.Trick_des_group, row);
      if (groups.size === 5) break;
    }
  }
  return [...groups.values()];
}

function project(role) {
  const learned = inventory(role);
  const B = policy.tables();
  const map = { ...role.skillMap };
  const grasp = {};
  const ownedKnacks = new Set(role.skillGrasp?.knackBag || []);
  for (const entry of learned) {
    const { id, level, stage } = entry;
    const skill = B.skill[id];
    // An original book can supply extra moves for one art. A compound book
    // containing two mother arts (the true-dragon upgrade) cannot confer the
    // other mother's moves when the two illustrations are separate prizes.
    const subskills = [...skill.BigSkill, ...(B.skill_quality[id]?.[stage]?.BigSkill || []),
      ...(nativeBookMoves.get(id) || [])];
    map[id] = [level, 0, 1];
    for (const child of subskills) if (B.skill[child] && !map[child]) map[child] = [1, 0, 1];
    for (const knack of entry.knacks) ownedKnacks.add(knack.id);
    if (stage && B.skill_quality[id]?.[stage]) {
      let choices = role.endlessKnackChoices?.[id];
      if (choices && level > (role.skillMap[id]?.[0] || 0)) {
        const current = new Map(entry.knacks.map(knack => [B.skill_Trick[knack.id].Trick_des_group,knack.id]));
        choices = role.endlessKnackChoices[id] = choices.map(old => current.get(B.skill_Trick[old]?.Trick_des_group) || old);
      }
      grasp[id] = { rare: stage, slot: choices ? choices.slice() : entry.knacks.filter(knack => knack.active).map(knack => knack.id) };
    }
  }
  role.skillMap = map;
  role.skillGrasp = { skillGrasp: grasp, knackBag: [...ownedKnacks] };
}

function equip(role, id, type = config.tables.skill[id]?.Type) {
  const skill = config.tables.skill[id];
  if (!Number.isSafeInteger(id) || !skill || ![1, 2].includes(skill.Type1) ||
      type !== skill.Type || !(role.skillMap[id]?.[0] > 0)) {
    return { eRet: 0, message: '尚未习得该武学' };
  }
  const active = require('../exploration/config.cjs').current(role,id);
  role.WeapToSkill[type] = active;
  return { eRet: 1, message: `已装备${config.skillsExtra.text[config.tables.skill[active].Name]}` };
}

function changeKnacks(role, skillID, ids) {
  if (!Number.isSafeInteger(skillID) || !require('../skill-knack-rules.cjs').validateSlots(role,skillID,ids,{partial:true}))
    return {eRet:0, message:'尚未取得对应口诀或品质不足'};
  role.skillGrasp.skillGrasp[skillID].slot = ids.slice();
  (role.endlessKnackChoices ||= {})[skillID] = ids.slice();
  return {eRet:1, message:'已更换武学词条'};
}

function grant(role, id, star = catalogue[id]?.star, random = () => randomInt(1e9) / 1e9, linked = false) {
  const entry = book(id, star);
  const current = role.endlessBooks?.[id] || {};
  if (!entry || !Object.entries(current).every(([grade, count]) =>
    book(id, Number(grade)) && Number.isSafeInteger(count) && count >= 0)) {
    return { eRet: 0, message: '武学奖励无效' };
  }
  const copies = { ...current };
  const upgrades = [];
  let resultStar = star;
  const partner = star < maxBookStar && [5, 4, 3, 2, 1].find(grade => copies[grade] > 0);
  if (partner) {
    const from = Math.max(star, partner);
    resultStar = from + 1;
    if (--copies[partner] === 0) delete copies[partner];
    upgrades.push({ id: entry.id, name: entry.name, from, to: resultStar });
  }
  const total = (copies[resultStar] || 0) + 1;
  const invested = investedCopies(role,id) + 1;
  if (!Number.isSafeInteger(total) || !Number.isSafeInteger(invested)) return { eRet: 0, message: '武学数量超出上限' };
  const gifts=[];
  if (partner) {
    const pool = Object.values(catalogue).filter(row => row.id !== entry.id && row.star === Math.min(resultStar,5));
    if (!pool.length) return {eRet:0,message:'缺少合成奖励武学'};
    const same=linked && pool.filter(row=>row.type===entry.type);
    const first=same?.length ? same : pool;
    gifts.push(book(first[Math.floor(random()*first.length)].id,resultStar));
    const other=linked && pool.filter(row=>row.type!==entry.type && row.id!==gifts[0].id);
    if (other?.length) gifts.push(book(other[Math.floor(random()*other.length)].id,resultStar));
  }
  for (const bonus of gifts) {
    const quantity = (role.endlessBooks?.[bonus.id]?.[resultStar] || 0) + 1;
    const inputs = investedCopies(role,bonus.id) + 1;
    if (!Number.isSafeInteger(quantity) || !Number.isSafeInteger(inputs)) return {eRet:0,message:'武学数量超出上限'};
    // A fusion grants exactly one other art at the resulting tier. Deposit
    // it directly so a duplicated bonus cannot create another chain of gifts.
    ((role.endlessBooks ||= {})[bonus.id] ||= {})[resultStar] = quantity;
    (role.endlessBookInputs ||= {})[bonus.id] = inputs;
  }
  copies[resultStar] = total;
  (role.endlessBookInputs ||= {})[id] = invested;
  (role.endlessBooks ||= {})[id] = copies;
  project(role);
  const message = gifts.length ? `${entry.name}升至${resultStar}星，另获${resultStar}星${gifts.map(g=>g.name).join('、')}` : `获得${star}星武学${entry.name}`;
  return { eRet: 1, message, reward: entry, upgrades, ...(gifts.length && {bonus:gifts[0]}), ...(gifts[1] && {extra:gifts[1]}) };
}

function removeBook(role,id) {
  const entry = catalogue[id], B = policy.tables();
  if (!entry || !role.endlessBooks?.[id]) return false;
  const grades = new Set();
  const moves = new Set([id,...B.skill[id].BigSkill,...(nativeBookMoves.get(id) || [])]);
  for (let star=entry.star; star<=5; star++) {
    for (const row of knacks(B,id,star)) grades.add(row.ID);
    for (const move of B.skill_quality[id]?.[stageFor(B,id,star)]?.BigSkill || []) moves.add(move);
  }
  delete role.endlessBooks[id];
  if (role.endlessBookInputs) delete role.endlessBookInputs[id];
  if (role.endlessKnackChoices) delete role.endlessKnackChoices[id];
  for (const move of moves) if (move > 9) delete role.skillMap[move];
  role.skillGrasp.knackBag = role.skillGrasp.knackBag.filter(knack => !grades.has(knack));
  // Rebuild moves or knacks that another owned martial art also grants.
  project(role);
  for (const [type,active] of Object.entries(role.WeapToSkill)) if (!role.skillMap[active]) {
    const fallback = Object.keys(role.skillMap).map(Number).find(skill => skill<=9 && B.skill[skill].Type===Number(type));
    if (fallback) role.WeapToSkill[type] = fallback;
  }
  return true;
}

function initial(role, bookID) {
  const selected = catalogue[bookID];
  if (selected?.star !== openingStar || selected.type < 4 || selected.type > 9) throw Error('开局武学应为四星外功');
  // The playable illustrations of 草上飞 and 吐纳法 use the standard
  // book grade, skill level and loadout rules, just like the chosen attack.
  const starters = [selected.id,1109,1112].map(id => {
    const earned = grant(role,id);
    if (earned.eRet === 0) throw Error(earned.message);
    const equipped = equip(role,id);
    if (equipped.eRet === 0) throw Error(equipped.message);
    return earned;
  });
  require('./equipment.cjs').equipStarter(role,selected.type);
  return {...starters[0],message:'已习得并装备'+starters.map(entry => entry.reward.name).join('、')};
}

module.exports = { catalogue, book, inventory, equip, changeKnacks, grant, initial, removeBook };
