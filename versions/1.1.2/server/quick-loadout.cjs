'use strict';
const washing = require('./washing.cjs');
const {isDeepStrictEqual} = require('node:util');

// WeaponType -> star-pattern base, wash coefficient, paired crystal coefficient.
// setattributes 24..29 are fist, sword, blade, staff, whip and projectile.
const weapons = {
  1:[1042,13,2425], 2:[1142,14,2627], 3:[1242,15,2627],
  4:[1342,16,2829], 5:[1442,17,2829], 6:[1542,12,2425],
};
const bases = [null,null,2042,2142,2242,2342,2442,2542];
const stats = [1,2,3,4];
const priorities = [
  {id:'preset',name:'离线预设'},
  {id:'hit',name:'命中优先'},
  {id:'dodge',name:'闪避优先'},
];
const templateKey = (suit,stat,priority,attack) => [suit,stat,priority,attack].join('/');
const suitIDs = [21,16,17,18,19,20,14,9,12,11,10,13,8,3,4,5,6,7];
const pairs = str => str.split('|').map(pair => pair.split(',').map(Number));
function check(ok) {
  if (!ok) throw Error('快捷配装与原表不匹配，请复核装备和魂晶配置');
}

// All suits use the same crystal family and refinement pool for a given slot.
function refinements(B,text,gemID,defaultID) {
  const gen = B.gemgenerate[B.item[gemID].Data1];
  const choices = pairs(gen.attribute4).filter(([,weight])=>weight>0).map(([id])=>{
    const rule = Object.values(B.gemrefineattribute).find(r=>r.classification===4 && r.attribute===id);
    const value = rule?.levelup[1], attr = B.setattributes[id], name = text[attr.name];
    check(name && Number.isSafeInteger(value) && value>0);
    return {id,value,name:name+' +'+value+(attr.percentage===1?'%':'')};
  });
  check(B.gemrefine[3].attribute.includes(4) && choices.some(r=>r.id===defaultID));
  return {defaultID,choices};
}

// Match the offline presets by generation column. HP can occur in either
// column 1 or 3 and has a different refinement increment in each.
function crystal(B, shell, stat, coefficient, priority, attack, text, slots) {
  const slot = shell.EquipType;
  const [id,first,defaultThird,final] = slot === 1 || slot === 7 ? [10323,coefficient,7,4003]
    : slot <= 3 ? [10320,12,5,4004] : slot <= 5 ? [10319,5,9,4004] : [10317,22,9,4003];
  // Keep attack on eligible crystals when requested. All four crystal
  // families accept hit and dodge in their third column.
  const preferred = priority === 'dodge' ? 8 : 7;
  const third = defaultThird === 9 ? (attack ? 9 : preferred)
    : priority === 'preset' ? defaultThird : preferred;
  const gem = B.item[id], gen = B.gemgenerate[gem.Data1], socket = B.equip_punch[shell.ID].gem;
  check(gem.Type === 25 && gem.quality === 3 && gen.type.some(t => socket.split(',').map(Number).includes(t)));
  const slotRules = slots[slot-1] ??= refinements(B,text,id,final);
  const attrs = {L:3};
  for (const [index,key] of [first,stat,third].entries()) {
    const column = index + 1;
    check(pairs(gen['attribute'+column]).some(([k,w]) => k === key && w > 0));
    const rule = Object.values(B.gemrefineattribute).find(r => r.classification === column && r.attribute === key);
    check(rule && B.gemrefine[[2,1,1][index]].attribute.includes(column));
    const cfg = Object.values(B.gemattribute).find(r => r.attribute === key);
    const atQuality = str => pairs(str).find(([q]) => q === gem.quality)[1];
    attrs[key] = Math.max(atQuality(cfg.value), atQuality(cfg.value2)) + rule.levelup[0];
  }
  attrs['j_'+final] = slotRules.choices.find(r=>r.id===final).value;
  check(Object.values(attrs).every(Number.isSafeInteger));
  return {gem:{id,attrs},third};
}

function washKeys(base,stat,coef,random,priority,attack) {
  const pool = washing.pool(base,5,random).map(r => Number(r.key));
  const preferred = priority === 'hit' ? [5] : priority === 'dodge' ? [6] : [];
  // Wear requirement stays last. Reserve one of the five lines for a
  // requested skill without dropping the chosen priority or attack.
  const order = [stat+7,coef,3,...preferred,...(attack ? [1] : []),4,2,18,5,6,7];
  const keys = [...new Set(order)].filter(key => pool.includes(key)).slice(0,5);
  check(keys.length === 5 && keys[0] === stat+7 && new Set(keys.map(washing.family)).size === 5);
  check(pool.includes(19));
  // With hit and attack both selected on the weapon, drop penetration.
  const replace = keys[4] === 1 ? 3 : keys[4];
  const withSkill = keys.filter(k=>k!==replace);
  check(withSkill.length === 4 && !withSkill.includes(7));
  return {keys,withSkill};
}

function compile(B, systems, text, skills) {
  const eligible = id => washing.skills(B.item[id],B.skill_radom,skills);
  const skillOption = id => {
    const name = text[skills[id].Name], type = skills[id].Type;
    check(name && type >= 2 && type <= 9);
    return {id,name,type};
  };
  const allBases = [...bases.slice(2),...Object.values(weapons).map(([id])=>id)];
  const sharedSkills = allBases.map(eligible).reduce((a,b)=>a.filter(id=>b.includes(id))).map(skillOption);
  check(sharedSkills.length && sharedSkills.every(s=>s.type===2 || s.type===3));
  const level = id => washing.actualValue(B.item[id],5,19,0,B.random_config,systems.random_attribute);
  const skillLevel = level(bases[2]);
  check(Number.isSafeInteger(skillLevel) && allBases.every(id=>level(id)===skillLevel));
  const options = {stats:stats.map(id => ({id,name:text[B.setattributes[id].name]})), priorities, suits:[],sharedSkills,skillLevel,refinements:[]};
  const templates = new Map();
  const shells = Object.values(B.item).filter(i => i.Type === 1 && i.fuse === 1 && B.suit[i.Effect]?.num === 7);
  for (const id of suitIDs) {
    // Use the weapon with its set skill (the plain duplicate 无影针 has no BuffSet).
    const rows = shells.filter(i => i.Effect === id && (i.EquipType !== 1 || i.BuffSet.length))
      .sort((a,b) => a.EquipType - b.EquipType);
    check(rows.length === 7 && rows.every((row,i) => row.EquipType === i+1));
    const [weapon,coef,pair] = weapons[rows[0].WeaponType];
    const name = text[B.suit[id].name];
    const weaponSkills = eligible(weapon).map(skillOption).filter(s=>s.type>=4);
    check(weaponSkills.length);
    const preview = {id,name:name+' · '+text[B.item[weapon].Name],pieces:[],weaponSkills};
    options.suits.push(preview);
    for (const {id:priority} of priorities) for (const attack of [true,false]) for (const stat of stats) {
      const skillWashes = [];
      const pieces = rows.map(shell => {
        const slot = shell.EquipType, base = B.item[slot === 1 ? weapon : bases[slot]];
        check(base.Type === 1 && base.fuse === 2 && base.EquipType === slot &&
          base.WeaponType === shell.WeaponType && base.equiplevel === 480 && base.canwash);
        const {keys,withSkill} = washKeys(base,stat,coef,systems.equip_random,priority,attack);
        skillWashes.push(Object.fromEntries(withSkill.map(k=>[k,0])));
        const {gem,third} = crystal(B,shell,stat,pair,priority,attack,text,options.refinements);
        if (stat === stats[0]) {
          const piece = preview.pieces[slot-1] ??= {name:text[shell.Name],gem:text[B.item[gem.id].Name],choices:[]};
          piece.choices.push({priority,attack,attrs:keys.slice(1).map(washing.label),skillAttrs:withSkill.slice(1).map(washing.label),
            gemAttr:text[B.setattributes[third].name]+' +'+gem.attrs[third]});
        }
        return {base:base.ID,shell:shell.ID,wash:Object.fromEntries(keys.map(k => [k,0])),gem};
      });
      // Earlier preset mail omitted the default priority and attack fields.
      const settings = priority === 'preset' && attack ? {} : {priority,attack};
      templates.set(templateKey(id,stat,priority,attack),{base:{suit:id,stat,...settings,pieces},skillWashes});
    }
  }
  return {options,templates};
}
let compiled;
function catalog() {
  return compiled ??= compile(require('./config/battle-config.json').tables,
    require('./config/systems.json'),require('./config/skills-extra.json').text,require('./config/tables.json').skill);
}
function attachment({suit,stat,priority='preset',attack=true,skillMode='off',weaponSkill,sharedSkill,refinements}) {
  if (!suitIDs.includes(suit) || !stats.includes(stat)) throw Error('请选择有效的四维和七件套');
  const choice = priorities.find(p => p.id === priority);
  if (!choice || typeof attack !== 'boolean') throw Error('请选择有效的配装偏好和攻击词条设置');
  const {options,templates} = catalog(), template = templates.get(templateKey(suit,stat,priority,attack));
  const selected = options.suits.find(s => s.id === suit);
  const loadout = structuredClone(template.base);
  if (refinements!==undefined) {
    if (!Array.isArray(refinements) || refinements.length!==loadout.pieces.length)
      throw Error('请为七个部位各选择一条魂晶精炼词条');
    for (const [i,{defaultID,choices}] of options.refinements.entries()) {
      const row = choices.find(r=>r.id===refinements[i]);
      if (!row) throw Error('所选魂晶不支持该精炼词条');
      if (row.id===defaultID) continue;
      const attrs = loadout.pieces[i].gem.attrs;
      delete attrs['j_'+defaultID];
      attrs['j_'+row.id] = row.value;
      loadout.refinements ??= [...refinements];
    }
  }
  const split = skillMode === '1+6';
  if (!['off','1+6','0+7'].includes(skillMode) || (!split && weaponSkill!==undefined) ||
      (skillMode==='off' && sharedSkill!==undefined)) throw Error('武学等级模式与所选武学不匹配');
  loadout.skillMode = skillMode;
  let bonus = '';
  if (skillMode !== 'off') {
    const shared = options.sharedSkills.find(s=>s.id===sharedSkill);
    const weapon = split ? selected.weaponSkills.find(s=>s.id===weaponSkill) : shared;
    if (!shared || !weapon) throw Error('请选择符合套装和生成方式的武学');
    loadout.sharedSkill = sharedSkill;
    if (split) loadout.weaponSkill = weaponSkill;
    for (const [i,piece] of loadout.pieces.entries()) {
      piece.wash = {...template.skillWashes[i],19:[i===0 ? weapon.id : shared.id,0]};
    }
    bonus = (split ? weapon.name+' ×1、'+shared.name+' ×6' : shared.name+' ×7')+'，每件 +'+options.skillLevel+' 级。';
  }
  const title = options.stats.find(s => s.id === stat).name+' · '+selected.name;
  const content = choice.name+'，'+(attack?'生成':'不生成')+'攻击词条。'+bonus+'星纹 S 级七件套，已传承、锻魂并镶嵌三级精炼珍品魂晶。请预留 7 格装备背包。';
  return {title,content,loadout,Item:Object.fromEntries(loadout.pieces.map(p => [p.shell,1]))};
}

// Older pending mail could include a skill on just the necklace and ring.
// Validate its frozen rows without consulting the player's current skills.
function legacySnapshot(loadout,saved) {
  delete loadout.skillMode;
  for (const [index,piece] of loadout.pieces.entries()) {
    if (!Object.hasOwn(piece.wash,7)) continue;
    const allowed = washing.skills(require('./config/tables.json').item[piece.base]);
    const skill = saved.pieces?.[index]?.wash?.[19]?.[0];
    if (skill === undefined) continue;
    check(allowed.includes(skill));
    delete piece.wash[7];
    piece.wash[19] = [skill,0];
  }
}

function grant(role, mail) {
  const {loadout,Item} = attachment(mail.loadout);
  if (!Object.hasOwn(mail.loadout,'skillMode')) legacySnapshot(loadout,mail.loadout);
  if (!isDeepStrictEqual(loadout,mail.loadout) || !isDeepStrictEqual(Item,mail.Item))
    throw Error('配装附件异常，已保留原邮件');
  if (role.gemData === undefined) role.gemData = {bd:[0,0],jc:0};
  if (role.inheritObj === undefined) role.inheritObj = {};
  for (const bag of [role.PlayerEquip,role.inheritObj,role.gemData])
    if (!bag || typeof bag !== 'object' || Array.isArray(bag)) throw Error('装备或魂晶记录异常，已保留原数据');
  const {count,capacity} = require('./equipment-capacity.cjs');
  if (count(role)+loadout.pieces.length > capacity) throw Error('装备背包空间不足，请预留 7 格后重新领取');
  const nextEquip = require('./equipment-id.cjs').allocator(role);
  const nextGem = require('./role-gems.cjs').allocator(role);
  const equipObj = {}, inherit = {};
  for (const {base,shell,wash,gem} of loadout.pieces) {
    const uid = nextEquip(), gid = nextGem();
    role.PlayerEquip[uid] = equipObj[uid] = [2,base,wash,[gid],0];
    role.inheritObj[uid] = [shell];
    inherit[uid] = shell;
    role.gemData[gid] = [gem.id,gem.attrs,0,[uid],0,1];
  }
  return {equipObj,inherit};
}
module.exports = {compile,options:()=>catalog().options,attachment,grant};
