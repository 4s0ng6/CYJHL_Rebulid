const {arts, traits, legacyIds, sumPoints, multiplyPoints} = require('./inner-fusion-catalog.cjs');
const tables = require('./config/battle-config.json').tables;

const owned = (role, id) => Number.isSafeInteger(role.skillMap?.[id]?.[0]) && role.skillMap[id][0] > 0;
const defaults = art => art.traits.map(trait => trait.id);
const enabled = () => require('./module-settings.cjs').get().innerFusion === true;
const fusionRules = () => require('./module-settings.cjs').fusionRules();
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const same = (left, right) => left.length === right.length && left.every((id, index) => id === right[index]);

function capacity(art, ids) {
  const removed = defaults(art).filter(id => !ids.includes(id));
  const foreignCount = ids.filter(id => traits.get(id).skillId !== art.skillId).length;
  return {removed, foreignCount, foreignCapacity: 2 + removed.length};
}
function selectionError(art, ids) {
  if (!Array.isArray(ids) || new Set(ids).size !== ids.length || !ids.every(id => traits.has(id)))
    return '词条不存在或已重复承装';
  if (art.traits.some(t => t.locked && !ids.includes(t.id))) return '道天诀的折价本底不可舍弃';
  if (ids.some(id => traits.get(id).locked && traits.get(id).skillId !== art.skillId)) return '道天诀的折价本底不可偷学';
  const {removed, foreignCount, foreignCapacity} = capacity(art, ids);
  if (removed.length > 2) return '每门内功最多拆卸两个自带词条';
  if (foreignCount > foreignCapacity) return '当前最多可承装 ' + foreignCapacity + ' 个外来词条，请先调整承装';
  return null;
}

// Validate using the catalog which wrote the save before translating any IDs.
// Only an explicit edit commits the projected loadouts and their new schema.
function upgradeSelection(art, ids) {
  if (!Array.isArray(ids) || ids.some(id => !legacyIds.has(id)) || new Set(ids).size !== ids.length) return null;
  const removed = art.legacy.filter(id => !ids.includes(id)).length;
  if (removed > 2 || ids.filter(id => !art.legacy.includes(id)).length > 2 + removed) return null;
  const merged = new Set(ids.map(id => id === '1029:2' ? '1029:1' : id === '1031:2' ? '1031:1' : id));
  const kept = [...merged];
  const added = art.traits.filter(t => !legacyIds.has(t.id)).map(t => t.id);
  const expanded = [...kept, ...added];
  // Merging two native slots can reclaim one donor slot. In this case leave
  // the new optional enhancement unequipped to preserve every distinct donor.
  if (!selectionError(art, expanded)) return expanded;
  return selectionError(art, kept) ? null : kept;
}
function ledger(role) {
  const value = role.innerFusion;
  if (value === undefined) return {version: 2, revision: 0, loadouts: {}};
  if (!object(value) || ![1,2].includes(value.version) || !Number.isSafeInteger(value.revision) ||
      value.revision < 0 || !object(value.loadouts)) return null;
  const loadouts = {};
  for (const [key, ids] of Object.entries(value.loadouts)) {
    const art = arts.get(Number(key));
    if (!art || String(art.skillId) !== key) return null;
    const selected = value.version === 1 ? upgradeSelection(art, ids) : ids;
    if (!selected || selectionError(art, selected)) return null;
    loadouts[key] = selected;
  }
  return {...value, version: 2, loadouts};
}

function attackSkill(role) {
  const equipped = role.equipments?.[1];
  const weapon = equipped && role.PlayerEquip && require('./systems.cjs').getEquip(role, equipped)?.item;
  const type = ({1: 7, 2: 5, 3: 6, 4: 8, 5: 9, 6: 4})[weapon?.WeaponType] || 4;
  const id = role.WeapToSkill?.[type] || (type === 4 ? 1 : 0);
  const skill = tables.skill[id];
  return owned(role, id) && skill?.Type === type ? skill : null;
}
function grantsPoison(id, seen = new Set()) {
  const buff = tables.buff[id];
  if (!buff || seen.has(id)) return false;
  if (buff.TypeTag.includes(21)) return true;
  seen.add(id);
  const triggered = buff.Effect === 37 ? buff.DataN : buff.Effect === 50 ? buff.DataM : [];
  return [...buff.withbuff, ...triggered].some(child => grantsPoison(child,seen));
}
function matchContext(role) {
  const skill = attackSkill(role);
  const family = skill ? [skill, ...(skill.BigSkill || []).map(id => tables.skill[id]).filter(Boolean)] : [];
  const poison = family.some(row => row.buffall.some(id => grantsPoison(id)));
  const groups = new Map(skill?.Group.map(pair => pair.split(':').map(Number)) || []);
  // Reuse the original level cap, replacements and equipment bonuses. Omit
  // fusion from this one entity so reading a level cannot re-enter scoring.
  const levels = new Map();
  let actor;
  function level(id) {
    if (!levels.has(id)) {
      actor ||= require('./battle-runtime.cjs').player(role,{innerFusion:null,omitPartners:true,
        WeapToSkill:{1:9,2:7,3:8,4:1,5:2,6:3,7:4,8:5,9:6,...role.WeapToSkill}});
      levels.set(id,actor.getSkillLv(id));
    }
    return levels.get(id);
  }
  const grasp = require('./grasp-policy.cjs');
  const row = skill && grasp.publicGrasp(role.skillGrasp).skillGrasp?.[skill.ID];
  const current = grasp.tables();
  const reverse = new Set(), seen = new Set();
  function equipmentChecks(id) {
    const spell = current.skill_Trick[id];
    if (!spell || seen.has(id)) return;
    seen.add(id);
    // These native spell parameters contain equipment IDs. Other fields can
    // use the same integers for unrelated buff, move or spell IDs.
    const ids = spell.type === 23 ? spell.parameterM :
      [27,53,57,58,61].includes(spell.type) ? spell.parameterN : [];
    for (const inner of ids) if (arts.has(inner)) reverse.add(inner);
    for (const child of spell.add) equipmentChecks(child);
  }
  if (row && Number.isSafeInteger(row.rare) && current.skill_quality[skill.ID]?.[row.rare] && Array.isArray(row.slot)) {
    for (const id of row.slot) {
      const knack = current.skill_Trick[id];
      if (!knack?.Trick_use_skill.includes(skill.ID) || row.rare < knack.Trick_use_quality) continue;
      equipmentChecks(id);
      const native = nativeKnackMatches[knack.Trick_des_group] || [];
      const local = grasp.enabled() && localKnackMatches.get(id);
      for (const inner of [...native, ...(local || [])]) reverse.add(inner);
      if (id === 11426) reverse.add(1125); // 生死咒: 鲸吸手附加阴阳咒。
    }
  }
  return {skill, poison, reverse, groups, level};
}
// Cold and 玄溟 also have equipment checks inside effects rather than Spell parameters.
const nativeKnackMatches = {100089:[1124],100109:[1124]};
const localKnackMatches = new Map();
for (const [file, groups] of [
  ['five-school-data', {foxin:[1119,1034,1117], qingshan:[1116], anluo:[1119], guiyuan:[1125]}],
  ['four-school-data', {fumosuo5:[1034,1117,1119]}],
  ['final-grasp-data', {tangshi2:[1120], tangshi3:[1120], tangshi4:[1120], xiuju3:[1118]}]
]) {
  const data = require('../client/rules/' + file + '.js');
  for (const [key, inners] of Object.entries(groups))
    for (const id of data.group(key).trickIDs) localKnackMatches.set(id, inners);
}
const manualCoefficients = new Set(['1123:1','1353:1','1354:1','1355:1','1356:1']);
function coefficientStrength(trait, art, context) {
  const {skill, groups, level} = context;
  if (manualCoefficients.has(trait.id) || trait.condition === 'group') {
    const strength = groups.get(trait.skillId);
    if (!strength) return 0;
    return (level(trait.skillId) || level(art.skillId)) >= level(skill.ID) - 10 ? strength : 0;
  }
  let buff;
  if (trait.condition === 'sword') {
    if (skill?.Type !== 7) return 0;
    buff = 1046;
  } else if (trait.condition === 'cold') {
    if (!tables.buff[1996].DataN.includes(skill?.ID)) return 0;
    buff = 1996;
  } else return null;
  const grade = level(trait.skillId) || level(art.skillId);
  const bucket = grade === 999 ? 999 : 10 * Math.floor(grade / 10);
  return Number(tables.skill_level[bucket]?.[buff] || 0) / 100;
}
function matches(trait, art, context, poison) {
  const {skill, level} = context;
  switch (trait.condition) {
    case undefined: return true;
    case 'blood': return !!skill?.menpai?.includes(3);
    case 'shadow': return !!skill?.BigSkill?.includes(1338);
    case 'poison': return poison;
    // The native 2688 / 2690 passives are attached by 断情殇神掌 (2086).
    case 'special': return skill?.ID === 1086 && (level(trait.skillId) || level(art.skillId)) >= level(skill.ID) - 10;
    default: return false;
  }
}
function evaluate(art, selected, context, rules) {
  // 天蟾近战中毒 and the unlocked 五蛊 move (毒蛇蛊 → 1026) can supply poison themselves.
  const poison = context.poison || selected.includes('1114:3') || selected.includes('1031:4') &&
    (context.level(1031) || context.level(art.skillId)) >= tables.skill_condition[1178].usecondition[2];
  let best, bestStrength = 0;
  const entries = selected.map(id => {
    const trait = traits.get(id), prices = rules.scores[id] ?? trait;
    const foreign = trait.skillId !== art.skillId, borrowed = trait.native && foreign;
    const multiplier = !foreign ? 1 : art.skillId === 1113 ? (borrowed ? 1.5 : 1) : (borrowed ? 2 : 1.2);
    const overridden = id === '1029:1' && selected.includes('1029:3');
    const strength = coefficientStrength(trait,art,context);
    const matched = strength === null ? !overridden && matches(trait, art, context, poison) : strength > 0;
    const counted = strength === null || matched;
    const score = counted ? multiplyPoints(matched ? prices.matched : prices.base, multiplier) : 0;
    const entry = {id, name:trait.name, native:trait.native, ...(trait.locked ? {locked:true} : {}),
      foreign, borrowed, matched, counted, score, ...(overridden ? {overridden:true} : {})};
    if (strength > 0) {
      if (strength > bestStrength || (strength === bestStrength && (score > best.score || (score === best.score && id < best.id)))) {
        if (best) Object.assign(best, {overridden:true, counted:false, score:0});
        best = entry;
        bestStrength = strength;
      } else Object.assign(entry, {overridden:true, counted:false, score:0});
    }
    return entry;
  });
  const count = entries.filter(entry => entry.counted).length;
  const countBonus = Math.floor((count - 1) ** 2 / 4);
  const reverseBonus = context.reverse.has(art.skillId) ? 4 : 0;
  const total = sumPoints([...entries.map(entry => entry.score), countBonus, reverseBonus]);
  const overLimit = total > rules.limit;
  return {entries, count, countBonus, reverseBonus, total, limit: rules.limit, overLimit,
    ...(overLimit ? {message: '融合总分超过上限，全部词条失效'} : {})};
}

function view(role, state, draft) {
  const context = matchContext(role), rules = fusionRules();
  const sources = [...arts.values()].map(art => ({skillId: art.skillId, name: art.name,
    traits: art.traits.map(trait => {
      const {base, matched} = rules.scores[trait.id] ?? trait;
      return {id:trait.id, name:trait.name, native:trait.native, locked:trait.locked, base, matchedScore:matched};
    })}));
  return {enabled: true, limit: rules.limit, revision: state.revision, lifeEpoch: role.lifeEpoch ?? 0,
    sources: sources.filter(source => source.traits.length),
    arts: sources.filter(source => owned(role, source.skillId)).map(source => {
      const art = arts.get(source.skillId);
      const selected = draft?.skillId === art.skillId ? draft.traitIds : state.loadouts[art.skillId] ?? defaults(art);
      const result = evaluate(art, selected, context, rules), additions = {};
      for (const trait of traits.values()) {
        if (art.note || selected.includes(trait.id) || trait.locked) continue;
        const next = evaluate(art, [...selected, trait.id], context, rules);
        const {score, matched, overridden, counted} = next.entries.at(-1);
        additions[trait.id] = {score, delta:sumPoints([next.total, -result.total]), matched, counted,
          ...(overridden ? {overridden:true} : {})};
      }
      return {...source, ...(art.note ? {note: art.note} : {}), selected, ...result, ...capacity(art, selected), additions};
    })};
}
function battleProjection(role) {
  if (!enabled()) return null;
  const state = ledger(role), art = arts.get(Number(role.WeapToSkill?.[3]));
  if (!state || !art || art.note || !owned(role, art.skillId)) return null;
  const traitIds = state.loadouts[art.skillId] ?? defaults(art);
  const {total, limit, overLimit} = evaluate(art, traitIds, matchContext(role), fusionRules());
  if (overLimit) return {skillId: art.skillId, traitIds: [], extra: [], removed: defaults(art), suppressed: true, total, limit};
  return {skillId: art.skillId, traitIds, extra: traitIds.filter(id => traits.get(id).skillId !== art.skillId),
    removed: defaults(art).filter(id => !traitIds.includes(id))};
}
const failed = message => ({eRet: 2, message});
function rpc(method, p = {}) {
  if (method !== 'getInnerFusion' && method !== 'setInnerFusion') return null;
  const write = method === 'setInnerFusion';
  if (!enabled()) return write ? failed('服务器已关闭内功融合') :
    {eRet: 1, innerFusion: {enabled: false, arts: []}};
  const store = require('./store.cjs'), role = store.get(), state = ledger(role);
  if (!state) return failed('内功融合存档格式不支持，原数据已保留');
  if (!object(p)) return failed('融合请求格式无效');
  if (!write && !Object.hasOwn(p, 'traitIds') && !Object.hasOwn(p, 'skillId'))
    return {eRet: 1, innerFusion: view(role, state)};
  const art = arts.get(p.skillId);
  if (!art || !owned(role, art.skillId)) return failed('尚未习得该内功');
  if (art.note) return failed(art.note);
  const error = selectionError(art, p.traitIds);
  if (error) return failed(error);
  if (!write) return {eRet: 1, innerFusion: view(role, state, p)};
  if (p.lifeEpoch !== (role.lifeEpoch ?? 0) || !Number.isSafeInteger(p.expectedRevision) || p.expectedRevision < 0)
    return failed('融合配置或轮回已变化，请重新读取');
  const unchanged = same(p.traitIds, state.loadouts[art.skillId] ?? defaults(art));
  if (unchanged && (p.expectedRevision === state.revision || p.expectedRevision === state.revision - 1))
    return {eRet: 1, innerFusion: view(role, state)};
  if (p.expectedRevision !== state.revision) return failed('融合配置已变化，请重新读取');
  if (!Number.isSafeInteger(state.revision + 1)) return failed('融合版本号超出范围');
  const nextRole = store.update(candidate => {
    const updated = ledger(candidate);
    if (same(p.traitIds, defaults(art))) delete updated.loadouts[art.skillId];
    else updated.loadouts[art.skillId] = [...p.traitIds];
    updated.revision++;
    candidate.innerFusion = updated;
  });
  return {eRet: 1, innerFusion: view(nextRole, nextRole.innerFusion)};
}
module.exports = {rpc, battleProjection};
