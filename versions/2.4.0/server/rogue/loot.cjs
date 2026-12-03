// Loot selection keeps the source's category weights and rarity restrictions.
// Refreshing replaces a whole choice page; its previous slot types are outcomes,
// not permanent restrictions on the next draw.
const crypto=require('node:crypto');
function weights(text){
  if(typeof text!=='string'||text==='0')return null;
  const rows=text.split('|').map(line=>line.split(',').map(Number));
  if(rows.some(row=>row.length!==2||![1,2].includes(row[0])||!Number.isSafeInteger(row[1])||row[1]<0))return null;
  const result=rows.filter(([,weight])=>weight>0),total=result.reduce((sum,[,weight])=>sum+weight,0);
  return Number.isSafeInteger(total)&&total>0?result:null;
}
function policy(run){
  const R=require('./state.cjs'),node=R.trunk(run),map=run.mapData;
  if(node&&node.valuables!=='0'){
    const kinds=weights(node.valuables);
    return kinds?{weights:kinds,rarities:[]}:null;
  }
  // The starting talent promises treasure choices, not an ordinary mixed chest.
  if(map.f===0&&map.td.pId===0&&run.role.talentMap?.initialLoot>0)
    return {weights:[[1,1]],rarities:[]};
  if(node?.type!==7001||!Number.isInteger(map.td.eI))return null;
  const branch=String(node.trigger).split('|')[map.td.eI];
  if(branch===undefined)return null;
  const choices=branch.split('&').map(line=>line.split(',').map(Number)).filter(row=>[7,9].includes(row[0]));
  // Current events each offer one choice page. A future multi-page program
  // needs explicit per-page provenance, rather than guessing which cost paid it.
  if(choices.length!==1)return null;
  const [op,...rarities]=choices[0];
  // Bare op 7/9 means any rarity in the original event interpreter.
  if(!rarities.every(value=>[1,2,3].includes(value)))return null;
  return {weights:[[op===7?1:2,1]],rarities};
}
function draw(run,source,exclude=[],count=3){
  if(!source)return [];
  const R=require('./state.cjs'),result=[],total=source.weights.reduce((sum,[,weight])=>sum+weight,0);
  for(let i=0;i<count;i++){
    let roll=crypto.randomInt(total);
    const kind=source.weights.find(([,weight])=>(roll-=weight)<0)[0],reserved=[...exclude,...result];
    let value=R.loot(run,kind,source.rarities,reserved);
    // An exhausted category may use another permitted category. A zero-weight
    // category, an event's other type, or a different rarity is never a fallback.
    if(value===null)for(const [other]of source.weights){
      if(other===kind)continue;
      value=R.loot(run,other,source.rarities,reserved);if(value!==null)break;
    }
    if(value===null)break;
    result.push(value);
  }
  return result;
}
function chest(run){
  const node=require('./state.cjs').trunk(run),kinds=weights(node?.valuables);
  return kinds?draw(run,{weights:kinds,rarities:[]},run.mapData.td.zd.flat()):[];
}
function refresh(run){
  const source=policy(run);
  // Other queued rewards remain reserved. The replaced page is not owned, so
  // its individual items may legitimately recur on a fresh independent draw.
  return source?draw(run,source,run.mapData.td.zd.slice(1).flat()):null;
}
module.exports={policy,draw,chest,refresh};
