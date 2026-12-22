// Consumer-facing checks supplement raw export shape/hash validation. They are
// not a proof that new original gameplay or changed reward formulas are ported.
const nested = new Set(['battle-config.json','social.json','extended.json']);
function table(configs, dependency) {
  const source=configs[dependency.file];
  if(dependency.table===null)return source;
  return (nested.has(dependency.file)?source?.tables:source)?.[dependency.table];
}
const kind = value => value===null?'null':Array.isArray(value)?'array':typeof value;
function protocols(configs) {
  return {...configs['http.json'],...configs['social.json']?.http};
}
// Discover sources independently of the admin list. A file can have multiple
// consumers. Missing implementations and unowned scripts must both fail.
function checkCoverage(root,features,configRoot=root){
  const fs=require('node:fs'), path=require('node:path');
  const rows=Object.values(features);
  const sources=fs.globSync(['server/**/*.cjs','client/**/*.js','admin/**/*.js'],{
    cwd:root,exclude:['**/node_modules/**','**/config/**','**/data/**','**/private/**']
  }).map(file=>file.split(path.sep).join('/'));
  const registered=rows.flatMap(f=>f.modules).filter(file=>
    /^(server\/.+\.cjs|(?:client|admin)\/.+\.js)$/.test(file));
  const installed=new Set(sources), declared=new Set(registered);
  for (const file of installed) if (!declared.has(file)) throw Error('Unregistered implementation: '+file);
  for (const file of declared) if (!installed.has(file)) throw Error('Missing implementation: '+file);
  const extensions=[...new Set(rows.flatMap(f=>f.localMethods || []))].sort();
  const native=new Set(rows.flatMap(f=>f.methods));
  const config=file=>require(path.join(configRoot,'server/config',file));
  const captured=new Set([...Object.values(config('http.json')),...Object.values(config('social.json').http)]
    .filter(value=>typeof value==='string'&&value.startsWith('User.')).map(value=>value.slice(5)));
  const literals=new Set(),handlers=new Set(),ruleImports=new Set();
  // Dynamic routes are checked by their owning feature tests.
  for(const file of sources){
    // The registry imports tables for validation only. Runtime consumers and
    // the shared rules they import must be listed together in a feature.
    if (file==='server/content-features.cjs') continue;
    const source=fs.readFileSync(path.join(root,file),'utf8');
    for (const [,ref] of source.matchAll(/\b(?:from\s*|import\s*|require\(\s*)['"](\.[^'"]+\.js)['"]/g)){
      const rule=path.posix.join(path.posix.dirname(file),ref);
      if (!rule.startsWith('client/rules/')) continue;
      if (!rows.some(row=>row.modules.includes(file)&&row.modules.includes(rule)))
        throw Error('Unregistered rule dependency: '+file+' -> '+rule);
      ruleImports.add(file+' -> '+rule);
    }
    for(const [,method] of source.matchAll(/(?:\b(?:rpc|groupRPC)\(\s*['"]|['"]User\.)(\w+)['"]/g)){
      if (!native.has(method) && !extensions.includes(method)) throw Error(file+' uses an unregistered method '+method);
      literals.add(method);
    }
    if (!file.startsWith('server/')) continue;
    // Only compare captured HTTP names. Protocol buffers and non-RPC switch
    // values share these dispatch forms. A rejection guard is a dependency too.
    const register=method=>{
      if (!captured.has(method)) return;
      if (!native.has(method)) throw Error(file+' handles an unregistered original method '+method);
      handlers.add(method);
    };
    for (const [,name] of source.matchAll(/\bmethod\s*[!=]==?\s*['"](\w+)['"]/g)) register(name);
    if (/\bswitch\s*\(\s*method\s*\)/.test(source))
      for (const [,name] of source.matchAll(/\bcase\s+['"](\w+)['"]/g)) register(name);
    for (const [,list,set] of source.matchAll(/\[([^\[\]]*)\]\s*\.includes\(\s*method\s*\)|\bnew Set\(\s*\[([^\]]*)\]/g))
      for (const [,name] of (list??set).matchAll(/['"](\w+)['"]/g)) register(name);
  }
  return {scripts:sources.length,ruleImports:ruleImports.size,native:native.size,literals:literals.size,handlers:handlers.size,extensions};
}

function validate(registry, candidate, baseline, root) {
  if(registry?.schemaVersion!==1||!registry.features||Array.isArray(registry.features))throw Error('Unsupported feature registry');
  if (root && registry.checkImplementation) checkCoverage(root,registry.features);
  const beforeRPC=protocols(baseline),afterRPC=protocols(candidate);
  for(const [feature,definition]of Object.entries(registry.features)){
    for(const dependency of definition.tables){
      const current=table(candidate,dependency),prior=table(baseline,dependency),label=`${feature}: ${dependency.file}:${dependency.table}`;
      if(!current||typeof current!=='object'||!Object.keys(current).length)throw Error('Missing feature table: '+label);
      for(const id of dependency.rows||[])if(!Object.hasOwn(current,id))throw Error(`Missing feature row: ${label}[${id}]`);
      const entries=dependency.rows?dependency.rows.map(id=>[String(id),current[id]]):Object.entries(current);
      for(const [id,row]of entries){
        if(dependency.valueType&&kind(row)!==dependency.valueType)throw Error(`Changed feature value type: ${label}[${id}]`);
        for(const field of dependency.fields){
        if(!row||typeof row!=='object'||!Object.hasOwn(row,field))throw Error(`Missing feature field: ${label}[${id}].${field}`);
        const exemplar=prior?.[id]&&Object.hasOwn(prior[id],field)?prior[id]:Object.values(prior||{}).find(value=>value&&Object.hasOwn(value,field));
        if(!exemplar)throw Error(`Unverified feature field: ${label}.${field}`);
        if(kind(row[field])!==kind(exemplar[field]))throw Error(`Changed feature field type: ${label}[${id}].${field}`);
        }
      }
    }
    for(const method of definition.methods){
      const value='User.'+method,keys=Object.keys(beforeRPC).filter(key=>beforeRPC[key]===value);
      if(!keys.length)throw Error(`Unverified feature protocol: ${feature}: ${value}`);
      for(const key of keys)if(afterRPC[key]!==value)throw Error(`Changed feature protocol: ${feature}: ${key} must remain ${value}`);
    }
    for(const method of definition.localMethods||[]){
      if(!/^[a-zA-Z][a-zA-Z0-9]*$/.test(method)||definition.methods.includes(method))throw Error(`Invalid local feature protocol: ${feature}: ${method}`);
      if(Object.values(beforeRPC).includes('User.'+method)||Object.values(afterRPC).includes('User.'+method))throw Error(`Local protocol collides with original protocol: ${feature}: ${method}`);
    }
    if(definition.validate)try{definition.validate(candidate);}catch(error){throw Error(`Invalid feature rules: ${feature}: ${error.message}`);}
  }
  return true;
}
function impact(registry, changes, priorProfile, nextProfile, baseline) {
  const originalChanges=Object.keys(nextProfile.files).filter(key=>['base','path','sha256'].some(field=>priorProfile.files[key]?.[field]!==nextProfile.files[key][field]));
  const nativeReplay=originalChanges.some(key=>['battle','browserScripts','uiScripts','protocol','install','installMain','settings'].includes(key));
  const mapped=new Map(),features={},rpc=protocols(baseline);
  for(const [feature,definition]of Object.entries(registry.features)){
    const changedTables=[];
    for(const dependency of definition.tables){
      const key=dependency.table===null?dependency.file:dependency.file+':'+dependency.table,delta=changes[key];
      if(!delta)continue;
      // Only constants with explicitly consumed IDs belong to this feature.
      const ids=[...delta.added,...delta.removed,...delta.changed];
      if(dependency.rows&&!ids.some(id=>dependency.rows.map(String).includes(String(id))))continue;
      const covered=mapped.get(key)||new Set();
      for(const id of ids)if(!dependency.rows||dependency.rows.map(String).includes(String(id)))covered.add(String(id));
      mapped.set(key,covered);changedTables.push({table:key,...delta});
    }
    const changedProtocols=[];
    for(const file of ['http.json','social.json:http']){
      const delta=changes[file];if(!delta)continue;
      for(const key of [...delta.added,...delta.removed,...delta.changed])if(definition.methods.some(method=>rpc[key]==='User.'+method))changedProtocols.push(key);
      // Protocol additions can introduce new gameplay; always leave the whole
      // map in unassignedChanges for review, even if known methods also changed.
    }
    if(nativeReplay||changedTables.length||changedProtocols.length)features[feature]={status:'requires-review',changedTables,changedProtocols,nativeReplay,tests:definition.tests};
  }
  return {schemaVersion:1,coverage:'registered-features-only',registeredFeatures:Object.keys(registry.features),originalChanges,features,
    unassignedChanges:Object.keys(changes).filter(key=>[...changes[key].added,...changes[key].removed,...changes[key].changed].some(id=>!mapped.get(key)?.has(String(id)))),
    note:'No automatic compatibility approval. Unregistered systems and new gameplay require separate review.'};
}
module.exports={validate,impact,checkCoverage};
