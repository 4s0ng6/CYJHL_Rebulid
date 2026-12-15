// Version-specific original filenames live in one manifest, shared by packagers.
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const profile = require('../client/content-profile.json');
const contract = require('../client/systems/content-contract.js');
function relative(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_./-]+$/.test(value) ||
      value.startsWith('/') || value.split('/').some(part => !part || part === '.' || part === '..'))
    throw Error('Invalid original content path: ' + value);
  return value;
}
function validate(value) {
  if (value.schemaVersion !== 1 || value.engine !== 'cocos2d-js') throw Error('Unsupported content profile');
  for(const name of ['five-school-data','five-school-combat','five-school-advanced','seven-school-extra','cycle-data','shengyuan-artifacts','native-school-data','native-school-combat'])
    if(!value.localRules?.['rules/'+name+'.js'])throw Error('Missing installed local rules in content profile: '+name);
  const bases = {battle:'runtime',browserScripts:'assets',uiScripts:'assets',protocol:'assets',engine:'runtime',settings:'bootstrap',main:'bootstrap',style:'bootstrap',install:'assets',installMain:'assets'};
  if (Object.keys(value.files || {}).length !== Object.keys(bases).length) throw Error('Invalid content entries');
  for (const [key, base] of Object.entries(bases)) {
    const entry = value.files?.[key];
    relative(entry?.path);
    if (entry.base !== base || !/^[a-f0-9]{64}$/.test(entry.sha256))
      throw Error('Invalid content entry: ' + key);
  }
  for(const [name,digest] of Object.entries(value.configs || {}))
    if(!/^[a-z][a-z0-9-]*\.json$/.test(name) || !/^[a-f0-9]{64}$/.test(digest))
      throw Error('Invalid content config entry: ' + name);
  return value;
}
validate(profile);
// Fail before any role/session can use a config from a different release.
// Packaging also checks these hashes; this covers direct source deployments.
const installedConfigs=fs.readdirSync(path.join(__dirname,'config')).filter(name=>name.endsWith('.json')).sort();
if(JSON.stringify(Object.keys(profile.configs || {}).sort())!==JSON.stringify(installedConfigs))
  throw Error('Installed config list does not match content profile');
for(const [name,digest] of Object.entries(profile.configs)) {
  if(crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,'config',name))).digest('hex')!==digest)
    throw Error('Installed config does not match content profile: '+name);
}
const contentID = crypto.createHash('sha256').update(contract.canonical(profile)).digest('hex');
const installedRules=fs.readdirSync(path.join(__dirname,'../client/rules')).filter(name=>name.endsWith('.js')).map(name=>'rules/'+name).sort();
if(JSON.stringify(Object.keys(profile.localRules).sort())!==JSON.stringify(installedRules))
  throw Error('Installed local rule list does not match content profile');
for(const [name,digest] of Object.entries(profile.localRules||{})){
  const file=path.join(__dirname,'../client',relative(name));
  if(crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')!==digest)
    throw Error('Installed local rules do not match content profile: '+name);
}
function checkSource(key,bytes) {
  if(crypto.createHash('sha256').update(bytes).digest('hex')!==profile.files[key]?.sha256)
    throw Error('Installed original runtime does not match content profile: '+key);
}
function descriptor() {
  return {kind:'maplebz-content', protocolVersion:contract.protocolVersion, contentID,
    capabilities:[...contract.requiredCapabilities], version:require('../package.json').version,
    clientReleaseID:require('./client-release.cjs').identity().clientReleaseID};
}
function publicPath(key) {
  const entry = profile.files[key];
  return (entry.base === 'assets' ? 'assets/' : '') + entry.path;
}
function resolve(key, roots) {
  const entry = profile.files[key];
  return path.join(roots[entry.base], entry.path);
}
module.exports = { profile, validate, relative, publicPath, resolve, descriptor, contentID, checkSource };
