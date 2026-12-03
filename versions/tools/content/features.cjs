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
function validate(registry, candidate, baseline) {
  if(registry?.schemaVersion!==1||!registry.features||Array.isArray(registry.features))throw Error('Unsupported feature registry');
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
      if(!/^[a-z][a-zA-Z0-9]*$/.test(method)||definition.methods.includes(method))throw Error(`Invalid local feature protocol: ${feature}: ${method}`);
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
module.exports={validate,impact};
