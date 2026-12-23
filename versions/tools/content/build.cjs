// Offline, deterministic content staging. Does not replace source, assets or saves.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');
const {isDeepStrictEqual} = require('node:util');
const schema = require('./schema.cjs');
const features = require('./features.cjs');
const {normalize} = require('./semantic.cjs');
const workspace = path.resolve(__dirname, '../../..');
const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const configNames = ['battle-config.json','client-extra.json','constants.json','equipment-extra.json','extended.json','http.json','skills-extra.json','social.json','systems.json','tables.json'];
function unique(folder, pattern) {
  const names = fs.readdirSync(folder).filter(name => pattern.test(name));
  if (names.length !== 1) throw Error(`Expected one ${pattern} in ${folder}; found ${names.length}`);
  return names[0];
}
function discover(ori) {
  const settings = 'src/' + unique(path.join(ori, 'bootstrap/src'), /^settings(?:\.[a-f0-9]+)?\.js$/);
  const context = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(ori, 'bootstrap', settings), 'utf8'), context,
    { timeout: 1000, contextCodeGeneration: { strings: false, wasm: false } });
  const versions = context.window._CCSettings?.bundleVers;
  if (!versions) throw Error('Original Cocos bundleVers missing');
  function bundle(name) {
    const hash = versions[name];
    if (typeof hash !== 'string' || !/^[a-f0-9]+$/.test(hash)) throw Error('Invalid bundle version: ' + name);
    return `${name}/index.${hash}.js`;
  }
  const entries = {
    battle: ['runtime', path.basename(bundle('scripts'))],
    browserScripts: ['assets', bundle('scripts')],
    uiScripts: ['assets', bundle('scripts2')],
    protocol: ['assets', bundle('proto')],
    engine: ['runtime', unique(path.join(ori, 'runtime'), /^cocos2d-js-min(?:\.[a-f0-9]+)?\.js$/)],
    settings: ['bootstrap', settings],
    main: ['bootstrap', unique(path.join(ori, 'bootstrap'), /^main(?:\.[a-f0-9]+)?\.js$/)],
    style: ['bootstrap', unique(path.join(ori, 'bootstrap'), /^style-mobile(?:\.[a-f0-9]+)?\.css$/)],
    install: ['assets', bundle('scripts3')],
    installMain: ['assets', bundle('main')],
  };
  const files = Object.fromEntries(Object.entries(entries).map(([key, [base, name]]) => {
    const bytes = fs.readFileSync(path.join(ori, base, name));
    return [key, { base, path: name, sha256: sha256(bytes), bytes: bytes.length }];
  }));
  return { schemaVersion: 1, engine: 'cocos2d-js', files };
}
function object(value, name) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Missing config object: ' + name);
}
function tableShape(value, before, name) {
  if (before === null) {
    if (value !== null) object(value,name);
    return;
  }
  if (Array.isArray(before)) {
    if (!Array.isArray(value)) throw Error('Expected config array: ' + name);
  } else object(value,name);
  if (Object.keys(before).length && !Object.keys(value).length) throw Error('Unexpected empty table: ' + name);
}
function validateConfigs(configs, baseline) {
  for (const name of configNames) {
    object(configs[name], name);
    // Top-level consumer contracts may grow, but cannot silently disappear.
    for (const key of Object.keys(baseline[name])) {
      if (!(key in configs[name])) throw Error(`Missing config field: ${name}.${key}`);
    }
    for (const group of name === 'battle-config.json' || name === 'social.json' || name === 'extended.json' ? ['tables'] : []) {
      object(configs[name][group], name + '.' + group);
      for (const [key, table] of Object.entries(baseline[name][group])) {
        tableShape(configs[name][group][key], table, name + '.' + group + '.' + key);
      }
    }
    for (const key of schema[name] || []) {
      tableShape(configs[name][key], baseline[name][key], name + '.' + key);
    }
  }
  // DropItVO.quantity is a prototype getter backed by an obfuscated number.
  // JSON of the raw instance loses it, silently turning every reward into zero.
  for (const [id, row] of Object.entries(configs['tables.json'].drop)) {
    for (const [key, item] of Object.entries(row)) if (/^Item\d+$/.test(key) && item !== null) {
      if (!item || !Number.isSafeInteger(item.id) || !Number.isSafeInteger(item.quantity))
        throw Error(`Invalid decoded drop quantity: ${id}.${key}`);
    }
  }
}
function loadConfigs(folder) {
  return Object.fromEntries(configNames.map(name => [name, read(path.join(folder, name))]));
}
function fingerprint(folder) {
  return Object.fromEntries(configNames.map(name => [name, sha256(fs.readFileSync(path.join(folder, name)))]));
}
function delta(before, after) {
  function views(configs) {
    const result={};
    for(const name of configNames) {
      const data=configs[name];
      const tables=['battle-config.json','social.json','extended.json'].includes(name)?data.tables:data;
      // Flat constants/protocol maps are rows themselves, not nested tables.
      if(['constants.json','http.json'].includes(name))result[name]=tables;
      else for(const [table,value]of Object.entries(tables))result[name+':'+table]=value;
      // Protocol 3 and original global/property views are not under tables.
      // Their additions must remain visible even without a registered consumer.
      if(['battle-config.json','social.json','extended.json'].includes(name))
        for(const [key,value]of Object.entries(data))if(key!=='tables')result[name+':'+key]=value;
    }
    return result;
  }
  const a=views(before), b=views(after);
  return Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].sort().flatMap(name => {
    const rows=value=>value===undefined?{}:value!==null&&typeof value==='object'?value:{$value:value};
    const old = rows(a[name]), next = rows(b[name]);
    const added = Object.keys(next).filter(id => !Object.hasOwn(old,id));
    const removed = Object.keys(old).filter(id => !Object.hasOwn(next,id));
    // Most rows are byte-equivalent JSON. Normalize only a changed row, using
    // its own raw values rather than replacing it with a different export.
    const changed = Object.keys(next).filter(id => Object.hasOwn(old,id) &&
      !isDeepStrictEqual(old[id],next[id])&&!isDeepStrictEqual(normalize(old[id]),normalize(next[id])));
    return added.length || removed.length || changed.length ? [[name, {added, removed, changed}]] : [];
  }));
}
function localRuleBytes(root, profile) {
  if(!profile.localRules)return [];
  const declared=Object.keys(profile.localRules).sort();
  const installed=fs.readdirSync(path.join(root,'client/rules')).filter(name=>name.endsWith('.js')).map(name=>'rules/'+name).sort();
  if(JSON.stringify(declared)!==JSON.stringify(installed))throw Error('Local rule file list mismatch');
  return declared.map(name=>{
    const digest=profile.localRules[name];
    if(!/^rules\/[a-z0-9-]+\.js$/.test(name)||!/^[a-f0-9]{64}$/.test(digest))throw Error('Invalid local rule manifest: '+name);
    const bytes=fs.readFileSync(path.join(root,'client',name));
    if(sha256(bytes)!==digest)throw Error('Local rule checksum mismatch: '+name);
    return [name,bytes];
  });
}
// Server releases run without the APK assets. Check the full version-owned
// inventory in the source tree before staging or packaging.
function verifyHotfix(root, profile) {
  const h=profile.hotfix, folder=path.join(root,'resources');
  const manifest=path.join(folder,'hotfix.json');
  if (!h && !fs.existsSync(manifest)) return;
  const bytes=fs.readFileSync(manifest), inventory=JSON.parse(bytes);
  if (sha256(bytes)!==h?.resourcesSha256 || inventory.schemaVersion!==1 ||
      ['channel','date','version','projectSha256'].some(key=>h[key]!==inventory[key]) ||
      !Object.keys(inventory.files||{}).length) throw Error('Original hotfix manifest mismatch');
  for (const [name,entry] of Object.entries(inventory.files)) {
    if (!/^assets\/[\w-]+\/(?:config\.[a-f0-9]{5}\.json|(?:import|native)\/[0-9a-z]{2}\/[\w-]+\.[a-f0-9]{5}\.(?:json|png|atlas|mbin))$/.test(name))
      throw Error('Invalid hotfix resource path: '+name);
    const data=fs.readFileSync(path.join(folder,name));
    if(data.length!==entry.bytes || sha256(data)!==entry.sha256)throw Error('Original hotfix resource mismatch: '+name);
  }
}
function verify(root, ori, profile) {
  require(path.join(root, 'server/content.cjs')).validate(profile);
  verifyHotfix(root,profile);
  localRuleBytes(root,profile);
  for (const [key, entry] of Object.entries(profile.files)) {
    if (sha256(fs.readFileSync(path.join(ori, entry.base, entry.path))) !== entry.sha256)
      throw Error('Original content checksum mismatch: ' + key);
  }
  for (const name of configNames) {
    if (sha256(fs.readFileSync(path.join(root, 'server/config', name))) !== profile.configs?.[name])
      throw Error('Config checksum mismatch: ' + name);
  }
  const configs=loadConfigs(path.join(root,'server/config'));
  features.validate(require(path.join(root,'server/content-features.cjs')),configs,configs,root);
  return true;
}
function renderHTML(html, oldProfile, nextProfile) {
  for (const key of ['settings','main','style','engine']) {
    const old = '/' + oldProfile.files[key].path, next = '/' + nextProfile.files[key].path;
    if (!html.includes('"' + old + '"')) throw Error('Client bootstrap reference missing: ' + old);
    html = html.replaceAll('"' + old + '"', '"' + next + '"');
  }
  return html;
}
function captureExpression() {
  return `(() => {
    const s=${JSON.stringify(schema)}, c=__require('CFMgr');
    if(window.LocalGame||window.MapleBZHost||c.localRules050||c.localExternalTreasureRules)
      throw Error('Export requires an unmodified original client, not a local companion client');
    const pick=names=>Object.fromEntries(names.map(name=>[name,c.getTable(name)]));
    const result=Object.fromEntries(Object.entries(s).filter(([k])=>k.endsWith('.json')).map(([k,names])=>[k,pick(names)]));
    result['tables.json'].drop=Object.fromEntries(Object.entries(c.getTable('drop')).map(([id,row])=>
      [id,Object.fromEntries(Object.entries(row).map(([key,value])=>
        [key,/^Item\\d+$/.test(key)&&value?{id:value.id,quantity:value.quantity}:value]))]));
    result['battle-config.json']={tables:c.dic,emojis:c.getTable('emojimanagement‌'),global:__require('GlobalData'),properties:Object.fromEntries(Object.entries(c).filter(([k,v])=>typeof v!=='function'&&k!=='dic'))};
    result['constants.json']=Object.fromEntries(Object.keys(c.dic.constant).map(k=>[k,c.getConstByID(k)]));
    result['http.json']=__require('HttpConst').HttpConst;
    result['social.json']={tables:pick(s.social),http:__require('HttpConst3').HttpConst3};
    result['extended.json']={tables:pick(s.extended)};
    result['skills-extra.json']={text:__require('LangMgr').dic,...Object.fromEntries(Object.entries(s.skills).map(([k,v])=>[k,c.getTable(v)]))};
    return {configs:result,bundleVers:window._CCSettings?.bundleVers||cc.assetManager.downloader.bundleVers};
  })()`;
}
async function capture(output, root, ori) {
  const profile = discover(ori);
  const browserSources = Object.entries(profile.files).filter(([key])=>key!=='battle').map(([key,entry])=>
    [key, (entry.base==='assets'?'assets/':'') + entry.path]);
  const expression = `(async()=>{
    const snapshot=${captureExpression()};
    snapshot.sources=Object.fromEntries(await Promise.all(${JSON.stringify(browserSources)}.map(async([key,url])=>{
      const response=await fetch(new URL(url,document.baseURI),{cache:'no-store'});
      if(!response.ok)throw Error('Cannot verify original client source: '+url);
      const digest=await crypto.subtle.digest('SHA-256',await response.arrayBuffer());
      return [key,Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('')];
    })));
    return snapshot;
  })()`;
  const snapshot = await require('../original-page.cjs').evaluate(expression, { originalOnly: true });
  // Refuse exports from a stale/different open client before writing anything.
  for (const [key, bundle] of [['battle','scripts'],['uiScripts','scripts2'],['protocol','proto'],['install','scripts3'],['installMain','main']]) {
    if (path.basename(profile.files[key].path) !== `index.${snapshot.bundleVers?.[bundle]}.js`)
      throw Error('Open client does not match original resources: ' + bundle);
  }
  for (const [key] of browserSources) {
    if (snapshot.sources[key] !== profile.files[key].sha256) throw Error('Client source bytes do not match local resources: ' + key);
  }
  const baseline=loadConfigs(path.join(root,'server/config'));
  validateConfigs(snapshot.configs, baseline);
  features.validate(require(path.join(root,'server/content-features.cjs')),snapshot.configs,baseline,root);
  fs.mkdirSync(output, { recursive: false });
  for (const name of configNames) fs.writeFileSync(path.join(output, name), JSON.stringify(snapshot.configs[name]));
  fs.writeFileSync(path.join(output, 'snapshot.json'), JSON.stringify({schemaVersion:1,files:profile.files,configs:fingerprint(output)}, null, 2)+'\n');
}
function stage(root, ori, snapshot, output) {
  const profile = discover(ori), prior = read(path.join(root, 'client/content-profile.json'));
  const rules=localRuleBytes(root,prior);
  require(path.join(root,'server/content.cjs')).validate(prior);
  verifyHotfix(root,prior);
  if(prior.hotfix)profile.hotfix=structuredClone(prior.hotfix);
  if (profile.files.engine.sha256 !== prior.files.engine.sha256) throw Error('Engine change rejected: keep the current Cocos engine');
  const candidate = loadConfigs(snapshot), baseline = loadConfigs(path.join(root, 'server/config'));
  validateConfigs(candidate, baseline);
  const featureRegistry=require(path.join(root,'server/content-features.cjs'));
  features.validate(featureRegistry,candidate,baseline,root);
  // A supplied capture must be bound to these exact original input bytes.
  const metadata = read(path.join(snapshot, 'snapshot.json'));
  if(metadata.schemaVersion!==1)throw Error('Unsupported content snapshot schema');
  if (JSON.stringify(metadata.files) !== JSON.stringify(profile.files)) throw Error('Snapshot source does not match original resources');
  profile.configs = fingerprint(snapshot);
  // Local modules belong to the selected source line, never to an original
  // capture. Preserve them while validating their dependencies on new tables.
  if(prior.localRules)profile.localRules=structuredClone(prior.localRules);
  if(prior.ruleFlavor)profile.ruleFlavor=prior.ruleFlavor;
  if (JSON.stringify(profile.configs) !== JSON.stringify(metadata.configs)) throw Error('Snapshot config checksum mismatch');
  const html = renderHTML(fs.readFileSync(path.join(root,'client/index.html'),'utf8'), prior, profile);
  const changes = delta(baseline,candidate);
  const affected=features.impact(featureRegistry,changes,prior,profile,baseline);
  const changedFiles=configNames.filter(name=>prior.configs?.[name]!==profile.configs[name]);
  const target=path.resolve(output),parent=path.dirname(target);
  const inside=(base,value)=>{const relative=path.relative(base,value);return relative&&!path.isAbsolute(relative)&&relative!=='..'&&!relative.startsWith('..'+path.sep);};
  if(!inside(workspace,target))throw Error('Content candidate must stay in the workspace');
  if(fs.existsSync(target))throw Error('Output already exists: '+target);
  const realWorkspace=fs.realpathSync(workspace);
  let ancestor=parent;while(!fs.existsSync(ancestor))ancestor=path.dirname(ancestor);
  const realAncestor=fs.realpathSync(ancestor);
  if(realAncestor!==realWorkspace&&!inside(realWorkspace,realAncestor))throw Error('Content output resolves outside workspace');
  fs.mkdirSync(parent,{recursive:true});
  const realParent=fs.realpathSync(parent);
  if(realParent!==realWorkspace&&!inside(realWorkspace,realParent))throw Error('Content output resolves outside workspace');
  const temporary=fs.mkdtempSync(path.join(parent,'.content-stage-'));
  try {
    fs.mkdirSync(path.join(temporary,'server/config'), {recursive:true});
    fs.mkdirSync(path.join(temporary,'client'));
    const ruleSet = path.join(root,'server/rule-set.json');
    if (fs.existsSync(ruleSet)) fs.copyFileSync(ruleSet,path.join(temporary,'server/rule-set.json'));
    if(rules.length)fs.mkdirSync(path.join(temporary,'client/rules'));
    for(const [name,bytes] of rules)fs.writeFileSync(path.join(temporary,'client',name),bytes);
    for (const name of configNames) fs.copyFileSync(path.join(snapshot,name),path.join(temporary,'server/config',name));
    fs.writeFileSync(path.join(temporary,'client/content-profile.json'), JSON.stringify(profile,null,2)+'\n');
    fs.writeFileSync(path.join(temporary,'client/index.html'), html);
    fs.writeFileSync(path.join(temporary,'changes.json'),JSON.stringify({engineChanged:false,changedFiles,tables:changes},null,2)+'\n');
    fs.writeFileSync(path.join(temporary,'feature-impact.json'),JSON.stringify(affected,null,2)+'\n');
    if(fs.existsSync(target))throw Error('Output already exists: '+target);
    // Same-parent rename exposes the complete candidate only after both audit
    // reports and every deployable file were successfully written.
    fs.renameSync(temporary,target);
  } finally {
    if(fs.existsSync(temporary)){
      const resolved=fs.realpathSync(temporary);
      if(!inside(realWorkspace,resolved)||path.dirname(resolved)!==realParent||!path.basename(resolved).startsWith('.content-stage-'))throw Error('Unsafe staging cleanup path');
      fs.rmSync(resolved,{recursive:true,force:true});
    }
  }
  return { output, changedTables:Object.keys(changes).length, affectedFeatures:Object.keys(affected.features), requiresCompatibilityTests:true };
}
function outputPath(root, value) {
  const base = path.join(root,'android/build');
  const output = path.resolve(value);
  if (!output.startsWith(base + path.sep)) throw Error('Content output must stay under this version android/build/');
  fs.mkdirSync(path.dirname(output),{recursive:true});
  if (fs.existsSync(output)) throw Error('Output already exists: ' + output);
  return output;
}
async function main() {
  const args = process.argv.slice(2), command = args.shift();
  const opts = {};
  while (args.length) {
    const key=args.shift(), value=args.shift();
    if (!['--version','--original-root','--snapshot','--out'].includes(key) || !value || value.startsWith('--')) throw Error('Invalid option: '+key);
    opts[key]=value;
  }
  const version=opts['--version'];
  const entry=read(path.join(workspace,'versions/manifest.json')).versions.find(v=>v.version===version);
  if (!entry) throw Error('Specify --version explicitly');
  const root=path.join(workspace,'versions',entry.directory), ori=path.resolve(opts['--original-root']||path.join(workspace,'ori'));
  if (entry.sourceLayout === 'framework' && fs.existsSync(path.join(root, 'framework.json'))) require('../offline-framework.cjs')(version);
  if(command==='check') return console.log(JSON.stringify({passed:verify(root,ori,read(path.join(root,'client/content-profile.json')))}));
  if (!opts['--out']) throw Error('Specify --out under this version android/build/');
  const output=outputPath(root,opts['--out']);
  if(command==='capture') { await capture(output,root,ori); console.log(JSON.stringify({output,captured:true})); }
  else if(command==='stage' && opts['--snapshot']) console.log(JSON.stringify(stage(root,ori,path.resolve(opts['--snapshot']),output)));
  else throw Error('Usage: build.cjs check|capture|stage --version VERSION [--original-root DIR] [--snapshot DIR] [--out DIR]');
}
module.exports={discover,validateConfigs,loadConfigs,fingerprint,delta,verify,renderHTML,stage,configNames,captureExpression,capture};
if(require.main===module)main().catch(error=>{console.error(error.message);process.exitCode=1;});
