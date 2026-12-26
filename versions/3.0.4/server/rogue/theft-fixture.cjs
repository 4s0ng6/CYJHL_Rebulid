'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {validTheftRates} = require('../../client/rules/rogue-silver.js');
const file = path.join(require('../paths.cjs').dataDir, 'rogue-theft-fixture.json');
const feat = require('../config/battle-config.json').tables.feat[199101];
const rolls = [feat.Buff1Probability, feat.Buff2Probability, feat.Buff3Probability];
const [, a, b] = rolls;
// The first roll pays 2,000. Either or both of the other two can add 1,000.
const defaults = {rolls, tiers:[(100-a)*(100-b)/100, (a*(100-b)+b*(100-a))/100, a*b/100]};
const exact = (value, keys) => value && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value,key));
const units = rate => Math.round(rate * 100);
const revisionOK = n => Number.isSafeInteger(n) && n >= 0;
function valid({mode,rates}) {
  return validTheftRates(rates) &&
    (mode === 'rolls' || (mode === 'tiers' && rates.reduce((sum,n) => sum + units(n),0) === 10000));
}
let cached;
function settings() {
  if (cached) return cached;
  let saved;
  try {
    saved = JSON.parse(fs.readFileSync(file,'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return cached = {version:1,revision:0,enabled:false,mode:'tiers',rates:defaults.tiers};
  }
  if (!exact(saved,['version','revision','enabled','mode','rates']) || saved.version !== 1 ||
      !revisionOK(saved.revision) || typeof saved.enabled !== 'boolean' || !valid(saved))
    throw Object.assign(Error('探云手测试设置无法读取，已保留原文件并沿用原版概率'),{code:'THEFT_FILE'});
  return cached = saved;
}
function editor() {
  const {revision,enabled,mode,rates} = settings();
  return structuredClone({revision,enabled,mode,rates,defaults});
}
function configure(input) {
  const toggle = exact(input,['revision','enabled']);
  if ((!toggle && !exact(input,['revision','enabled','mode','rates'])) ||
      !revisionOK(input.revision) || typeof input.enabled !== 'boolean')
    throw Error('探云手测试开关或修订号无效，请重新读取。');
  if (!toggle && !valid(input))
    throw Error('请填写三项 0 至 100 的百分比，最多两位小数。金额三档合计须为 100%。');
  const old = settings();
  if (old.revision !== input.revision)
    throw Object.assign(Error('探云手设置已更新，请重新读取后再保存'),{code:'STALE_THEFT'});
  const {mode,rates} = toggle ? old : input;
  if (old.enabled === input.enabled && old.mode === mode && rates.every((n,i) => n === old.rates[i]))
    return editor();
  const saved = {version:1,revision:old.revision+1,enabled:input.enabled,mode,rates:rates.slice()};
  if (!revisionOK(saved.revision)) throw Error('探云手修订号无效');
  fs.mkdirSync(path.dirname(file),{recursive:true});
  require('../backup-files.cjs').write(file,saved);
  cached = saved;
  return editor();
}

// Draw a mutually exclusive amount just once at opening. Force the corresponding
// native effects without taking any extra draws from the seeded battle stream.
function tierRates(rates, draw) {
  const first = units(rates[0]);
  return [100, draw < first ? 0 : 100, draw < first + units(rates[1]) ? 0 : 100];
}
function opening(skill) {
  if (skill !== 1991) return;
  let config;
  try { config = settings(); }
  catch (error) {
    if (error.code === 'THEFT_FILE') return;
    throw error;
  }
  if (!config.enabled) return;
  return config.mode === 'rolls' ? config.rates.slice() : tierRates(config.rates,crypto.randomInt(10000));
}
module.exports = {editor,configure,opening,tierRates};
