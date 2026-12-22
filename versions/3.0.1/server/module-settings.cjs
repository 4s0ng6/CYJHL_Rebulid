const fs = require('node:fs');
const path = require('node:path');
const { write } = require('./backup-files.cjs');

const {localEdition:hasPatch} = require('./content.cjs');
const defaults = Object.freeze({graspModification:hasPatch, innerFusion:true});
const {dataDir: directory} = require('./paths.cjs');
const file = path.join(directory, 'module-settings.json');
let settings;
let revision = 0;
let rulesRevision = 0;
const maxScore = 26;
let fusion = Object.freeze({limit:maxScore, scores:Object.freeze({})});
const catalog = require('./inner-fusion-catalog.cjs');
function score(value, minimum = 0, maximum = maxScore) {
  return typeof value === 'number' && Number.isFinite(value) && value >= minimum && value <= maximum;
}
const combined = new Set(['1029:1','1031:1']);
const bounds = trait => ({min:trait.locked ? -maxScore : 0, max:combined.has(trait.id) ? 2 * maxScore : maxScore});
function readRules(input) {
  if (!input || !score(input.limit) || !input.scores || typeof input.scores !== 'object' || Array.isArray(input.scores))
    throw Error('融合上限和分值必须在 0 至 26 之间');
  const scores = {};
  for (const [id,values] of Object.entries(input.scores)) {
    const trait = catalog.traits.get(id);
    if (!trait) throw Error('词条分值设置无效：' + id);
    const {min, max} = bounds(trait);
    if (!values || !score(values.base,min,max) || !score(values.matched,min,max) ||
        (!trait.condition && values.base !== values.matched) ||
        (trait.condition && trait.base === 0 && values.base !== 0) ||
        Object.keys(values).some(key => !['base','matched'].includes(key))) throw Error('词条分值设置无效：' + id);
    if (values.base !== trait.base || values.matched !== trait.matched)
      scores[id] = Object.freeze({base:values.base, matched:values.matched});
  }
  return Object.freeze({limit:input.limit,scores:Object.freeze(scores)});
}

function storedRules(saved) {
  if (saved?.version === 3) return readRules(saved);
  if (saved?.version === 2) {
    const fixed = saved.scores?.['1120:2'];
    if (fixed === undefined) return readRules(saved);
    if (!fixed || fixed.base !== fixed.matched || Object.keys(fixed).some(k => !['base','matched'].includes(k)))
      throw Error('旧太白匹配分值无效，原文件已保留');
    return readRules({...saved, scores:{...saved.scores, '1120:2':{base:0, matched:fixed.matched}}});
  }
  if (!saved || saved.version !== undefined || !saved.scores || typeof saved.scores !== 'object' || Array.isArray(saved.scores))
    throw Error('融合分值存档格式无效，原文件已保留');
  const scores = {...saved.scores};
  for (const [id, prices] of Object.entries(scores)) {
    if (!catalog.legacyIds.has(id) || !prices || !score(prices.base) || !score(prices.matched) ||
        Object.keys(prices).some(key => !['base','matched'].includes(key)))
      throw Error('旧词条分值设置无效：' + id);
  }
  for (const id of combined) {
    const blood = id === '1029:1', other = blood ? '1029:2' : '1031:2';
    if (!scores[id] && !scores[other]) continue;
    const first = scores[id] || {base:3, matched:blood ? 5 : 3};
    const second = scores[other] || {base:blood ? 2 : 3, matched:blood ? 2 : 3};
    if (second.base !== second.matched || (!blood && first.base !== first.matched)) throw Error('旧合并词条分值无效');
    scores[id] = {base:blood ? catalog.sumPoints([first.base, second.base]) : first.base,
      matched:catalog.sumPoints([first.matched, second.matched])};
    delete scores[other];
  }
  for (const id of ['1123:1','1353:1','1354:1','1355:1','1356:1']) {
    if (scores[id]) {
      if (scores[id].base !== 0) throw Error('旧匹配词条分值无效：' + id);
      scores[id] = {base:scores[id].matched, matched:scores[id].matched};
    }
  }
  return readRules({limit:saved.limit, scores});
}

function validate(data) {
  if (!hasPatch && data?.graspModification === true) throw Error('此构建未包含领悟补丁');
  if (!data || typeof data !== 'object' || Array.isArray(data) || !Object.keys(data).length)
    throw Error('请选择要更改的玩法模块');
  for (const [key, enabled] of Object.entries(data)) {
    if (!Object.hasOwn(defaults, key) || typeof enabled !== 'boolean')
      throw Error('玩法模块或开关值无效');
  }
}

function get() {
  if (settings) return settings;
  let saved;
  try {
    saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return settings = defaults;
  }
  const {revision: storedRevision, rulesRevision: storedRulesRevision = storedRevision, fusion: savedFusion, ...flags} = saved;
  validate(flags);
  if (!Number.isSafeInteger(storedRevision) || storedRevision < 0 || !Object.keys(defaults).every(key => Object.hasOwn(flags, key)))
    throw Error('玩法模块配置缺少开关，原文件已保留');
  if (savedFusion !== undefined) fusion = storedRules(savedFusion);
  if (!Number.isSafeInteger(storedRulesRevision) || storedRulesRevision < 0 || storedRulesRevision > storedRevision)
    throw Error('融合分值修订号无效，原文件已保留');
  revision = storedRevision;
  rulesRevision = storedRulesRevision;
  return settings = Object.freeze(flags);
}

function snapshot() {
  return {...get(), revision};
}

function commit(next, rules) {
  if (revision === Number.MAX_SAFE_INTEGER) throw Error('玩法模块配置修订号超出范围');
  fs.mkdirSync(directory, { recursive: true });
  const nextRulesRevision = rules === fusion ? rulesRevision : revision + 1;
  write(file, {...next, fusion:{version:3, ...rules}, revision:revision + 1, rulesRevision:nextRulesRevision});
  revision++;
  rulesRevision = nextRulesRevision;
  settings = next;
  fusion = rules;
  return next;
}

function configure(changes) {
  validate(changes);
  const current = get();
  if (Object.entries(changes).every(([key, value]) => current[key] === value)) return current;
  return commit(Object.freeze({...current,...changes}),fusion);
}
function fusionRules() { get(); return fusion; }
function fusionEditor() {
  const rules = fusionRules();
  return {revision,limit:rules.limit,arts:[...catalog.arts.values()].map(art=>({skillId:art.skillId,name:art.name,
    traits:art.traits.map(trait=>({id:trait.id,name:trait.name,native:trait.native,conditional:!!trait.condition,...bounds(trait),
      fixedZero:!!trait.condition && trait.base===0, ...(rules.scores[trait.id] || {base:trait.base,matched:trait.matched})}))}))};
}
function configureFusion(changes) {
  const current = get();
  if (!Number.isSafeInteger(changes?.revision) || changes.revision < rulesRevision || changes.revision > revision)
    throw Object.assign(Error('融合分值已更新，请重新读取后再编辑'),{code:'STALE_FUSION_RULES'});
  if (Object.keys(changes).some(key=>!['revision','limit','scores'].includes(key)) ||
      !changes.scores || typeof changes.scores !== 'object' || Array.isArray(changes.scores))
    throw Error('融合配置格式无效');
  const next = readRules({limit:changes.limit,scores:{...fusion.scores,...changes.scores}});
  if (JSON.stringify(next) !== JSON.stringify(fusion)) commit(current,next);
  return fusionEditor();
}
module.exports = { get, snapshot, configure, fusionRules, fusionEditor, configureFusion };
