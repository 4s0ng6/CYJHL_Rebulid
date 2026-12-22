'use strict';
// Compile the approved project inputs into a self-contained shared runtime.
// --write updates only the marked data block; default verifies it byte for byte.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../../..'),manifest=require('../../manifest.json');
const version=manifest.versions.find(v=>v.mode==='online')?.version||Object.values(manifest.versions).find(v=>v.mode==='online')?.version;
const arg=process.argv.indexOf('--version'),chosen=arg>=0?process.argv[arg+1]:version;
if(!chosen||!/^[0-9]+\.[0-9]+\.[0-9]+$/.test(chosen))throw Error('Specify --version');
const base=path.join(root,'versions',chosen),project=path.join(root,'projects/wuxue-grasp-design');
if (fs.existsSync(path.join(base,'framework.json'))) require('../offline-framework.cjs')(chosen);
const design=require(path.join(project,'design-data.cjs')),growth=require(path.join(project,'growth-data.cjs')),panel=require(path.join(project,'panel-plan.cjs'));
const raw=require(path.join(base,'server/config/battle-config.json')).tables;
const nativeText=require(path.join(base,'server/config/skills-extra.json')).text;
const shared=require(path.join(base,'client/rules/five-school-data.js'));
const inputs=['design-data.cjs','revised-three.cjs','growth-data.cjs','panel-plan.cjs','multiplayer-data.cjs','module-update.cjs','state-display.cjs','copy/copy-data.cjs','copy/player-state.cjs','copy/当前文案来源.json','copy/当前文案替换表.json'].map(p=>'projects/wuxue-grasp-design/'+p);
const copy=require(path.join(project,'copy/当前文案替换表.json')),update=require(path.join(project,'module-update.cjs'));
// Taiji fist is excluded from the approved copy set. Its five groups and
// stage growth remain in the earlier overlay; never consume the separate draft.
if(copy.entries.length!==455||copy.entries.some(e=>e.schoolID===1000)||Object.keys(copy.texts).length!==455+copy.states.length*2)throw Error('Invalid approved copy scope');
const revisionPath='projects/wuxue-grasp-design/定稿/2026-12-04-六门武学调整/修订参数.json';
const revision=require(path.join(root,revisionPath));
inputs.push(revisionPath);
const crossBladePath='projects/wuxue-grasp-design/cross-blade.cjs';
const crossBlade=require(path.join(root,crossBladePath));
inputs.push(crossBladePath);
const sources=Object.fromEntries(inputs.map(p=>[p,crypto.createHash('sha256').update(fs.readFileSync(path.join(root,p))).digest('hex')]));
const schools=design.schools.map(s=>({id:s.id,key:s.key,firstStage:s.firstStage}));
const groups=design.schools.flatMap(s=>s.groups.map((g,i)=>{const existing=Object.values({...raw.skill_Trick,...shared.tricks}).filter(r=>r.Trick_des_group===g.originalGroup&&r.Trick_quality>0).sort((a,b)=>a.Trick_quality-b.Trick_quality);
 const first=9344000+(s.id===1001?0:100)+(i+1)*10+1;
 return {key:g.key,schoolID:s.id,name:g.name,stage:g.stage,groupID:g.originalGroup||9343000+(s.id===1001?0:10)+i+1,trickIDs:existing.length?existing.map(r=>r.ID):Array.from({length:5},(_,q)=>first+q),params:g.qualities.map(q=>q.params),texts:g.qualities.map(q=>q.text)};}));
if(groups.length!==35||groups.some(g=>g.trickIDs.length!==5))throw Error('Invalid final groups');
const nativeTricks={};function copyTrick(id){if(nativeTricks[id]||!raw.skill_Trick[id])return;const row=raw.skill_Trick[id];nativeTricks[id]=row;for(const n of row.add||[])copyTrick(n);if([58,61,68].includes(row.type))for(const n of row.parameterM||[])copyTrick(n);}
for(const g of groups)for(const id of g.trickIDs)copyTrick(id);
for(const g of groups)for(const [q,id]of g.trickIDs.entries()){
 const entry=copy.entries.find(e=>e.trickID===id);
 if(!entry||entry.key!==g.key||entry.quality!==q+1||JSON.stringify(entry.params)!==JSON.stringify(g.params[q]))throw Error('Stale approved copy: '+g.key+' '+(q+1));
 g.texts[q]=entry.text;
}
const extraParams=Object.fromEntries(update.extraMantras.map(g=>[g.key,g.qualities.map(q=>({grade:q.quality,...q.params}))]));
for(const g of update.extraMantras)for(const q of g.qualities){const entry=copy.entries.find(e=>e.trickID===q.trickID);if(!entry||entry.text!==q.text||JSON.stringify(entry.params)!==JSON.stringify(q.params))throw Error('Stale supplemental copy: '+g.key);}
const current=require(path.join(project,'copy/player-grasp.cjs'));
const texts={...copy.texts}, byTrick=new Map(copy.entries.map(e=>[e.trickID,e])), seen=new Set();
sources['projects/wuxue-grasp-design/copy/player-grasp.cjs']=crypto.createHash('sha256').update(fs.readFileSync(path.join(project,'copy/player-grasp.cjs'))).digest('hex');
for(const school of revision.schools)for(const g of school.groups){
 const group=groups.find(row=>row.key===g.key);
 if(g.qualities.length!==5)throw Error('Incomplete revision: '+g.key);
 const params=g.qualities.map((q,i)=>{
  const old=byTrick.get(q.trickID);
  if(seen.has(q.trickID)||q.quality!==i+1||old?.key!==g.key||old.schoolID!==school.id||
     old.stage!==g.stage||old.quality!==q.quality||old.textID!==q.textID||group&&group.trickIDs[i]!==q.trickID)
   throw Error('Revision changes grasp identity: '+g.key);
  seen.add(q.trickID);
  byTrick.set(q.trickID,{...old,...q});
  return q.params;
 });
 if(group){group.params=params;group.texts=g.qualities.map(q=>q.text);}
 else extraParams[g.key]=params;
}
if(seen.size!==150)throw Error('Incomplete six-school revision');
for(const key of Object.keys(crossBlade.descriptions)){
 const entry=byTrick.get(shared.group(key).trickIDs[4]);
 if(entry?.schoolID!==2083||entry.key!==key||entry.quality!==5)throw Error('Invalid cross-blade mantra: '+key);
}
for(const entry of byTrick.values()){
 const {key,quality,textID}=entry;
 const row=current.mantra(key,entry,nativeText[raw.skill_Trick[entry.trickID]?.Trick_skill_des],raw);
 const group=groups.find(g=>g.key===key);
 texts[textID]=row.text;
 if(group){
  group.params[quality-1]=row.params;
  group.texts[quality-1]=row.text;
 }else if(extraParams[key]||['rongjin','shengsi','changhong'].includes(key)){
  extraParams[key]||=[];
  extraParams[key][quality-1]={...extraParams[key][quality-1],...row.params};
 }
}
const playerState=require(path.join(project,'copy/player-state.cjs'));
for(const rule of revision.states){
 const key=rule.sourceKeys[0];
 const state=copy.states.find(s=>s.id===rule.id);
 const parameters=groups.find(g=>g.key===key)?.params??extraParams[key];
 rule.descriptions=parameters.map(p=>playerState.detail(state.key,p));
 if(key==='shazhen')rule.maxStacks=parameters[4].maxStacks;
}
const stateCopy=copy.states.map(s=>{
 const r=revision.states.find(rule=>rule.id===s.id);
 const state=r?{...s,turns:r.turns,clock:r.turns===null?'infinite':'finite',stackLimit:r.maxStacks}:s;
 const description=playerState.battleText(s.key);
 texts[s.descriptionID]=description;
 return {...state,description,runtimeDescription:playerState.detail(s.key)};
});
const revisionStates=revision.states.map(({id,sourceKeys,descriptions})=>({id,sourceKeys,descriptions}));
const fushen=stateCopy.find(s=>s.key==='fushen');
revisionStates.push({id:fushen.id,sourceKeys:['fumosuo3'],
 descriptions:extraParams.fumosuo3.map(p=>playerState.detail(fushen.key,p))});
const growthPlans=growth.plans.map(p=>p.id===1228?{...p,stages:{...p.stages,3:revision.jinjiaoStageThree}}:p);
const input={sources,schools,groups,growth:growthPlans,conditionalGrowth:growth.conditionalGrowth,panel:panel.snapshot(growthPlans),multiplayer:require(path.join(project,'multiplayer-data.cjs')).attacks,nativeTricks,
 copy:texts,stateCopy,extraParams,sourceScopedStates:update.sourceScopedStates.filter(r=>r.group!=='jinjiao3'),
 revisionFirstStage:Object.fromEntries(revision.schools.map(s=>[s.id,s.firstStage])),
 jinghongStageThree:revision.jinghongStageThree,sharedArmor:revision.sharedArmor,revisionStates,poisonPool:revision.poisonPool};
input.crossBlade=crossBlade.rules;
const file=path.join(base,'client/rules/final-grasp-data.js'),source=fs.readFileSync(file,'utf8'),block='// BEGIN GENERATED\n const spec='+JSON.stringify(input)+';\n // END GENERATED';
const next=source.replace(/\/\/ BEGIN GENERATED[\s\S]*?\/\/ END GENERATED/,block);
if(process.argv.includes('--write'))fs.writeFileSync(file,next);else if(next!==source)throw Error('Final grasp project projection differs; review inputs and compile --write');
console.log(JSON.stringify({version:chosen,schools:schools.length,groups:groups.length,texts:copy.entries.length,excluded:[1000],verified:!process.argv.includes('--write')}));
