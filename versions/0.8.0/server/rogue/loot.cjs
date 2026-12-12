// Loot selection keeps the source's category weights and rarity restrictions.
// Refreshing replaces a whole choice page; its previous slot types are outcomes,
// not permanent restrictions on the next draw.
const crypto=require('node:crypto');
const opponentChoices=opponent=>{
  // The fallback mirror borrows the player's build for combat. It supplies
  // no separate inventory, even though the battle actor has those fields.
  if(!opponent||opponent.realmUnknown&&opponent.baseValueAy?.[1]==='天机试炼者')return [];
  return [
    ...Object.entries(opponent.treasure||{}).filter(([,n])=>n>0).map(([id])=>'b_'+id),
    ...Object.entries(opponent.books||{}).filter(([,n])=>n>0).map(([id])=>Number(id)),
  ];
};
function freezeOpponent(run,opponent){
  run.pvpLoot={point:run.mapData.td.pId,choices:opponentChoices(opponent)};
}
function preferredChoices(run){
  const frozen=run.pvpLoot;
  if(frozen?.point===run.mapData.td.pId&&Array.isArray(frozen.choices))return new Set(frozen.choices);
  // Previously cleared nodes stored the already-frozen opponent, not a live account.
  return new Set(opponentChoices(run.pvpOpponent));
}
function weights(text){
  if(typeof text!=='string'||text==='0')return null;
  const rows=text.split('|').map(line=>line.split(',').map(Number));
  if(rows.some(row=>row.length!==2||![1,2].includes(row[0])||!Number.isSafeInteger(row[1])||row[1]<0))return null;
  const result=rows.filter(([,weight])=>weight>0),total=result.reduce((sum,[,weight])=>sum+weight,0);
  return Number.isSafeInteger(total)&&total>0?result:null;
}
function chestPolicy(run,node){
  const kinds=weights(node?.valuables);
  if(!kinds)return null;
  // Original help 6003730 gives each battle-chest slot equal category odds.
  const battle=[1001,4001,6001].includes(node.type);
  const preferred=node.type===6001?preferredChoices(run):null;
  return {weights:battle?[[1,1],[2,1]]:kinds,rarities:[],preferred};
}
function policy(run){
  const R=require('./state.cjs'),node=R.trunk(run),map=run.mapData;
  if(node&&node.valuables!=='0')return chestPolicy(run,node);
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
    const otherKinds=source.weights.map(([category])=>category).filter(category=>category!==kind);
    const kinds=[kind,...otherKinds];
    // Exhaust both eligible categories of frozen opponent loot before fallback.
    const from=preferred=>{
      for(const category of kinds){
        const value=R.loot(run,category,source.rarities,reserved,preferred);
        if(value!==null)return value;
      }
      return null;
    };
    const value=(source.preferred?.size?from(source.preferred):null)??from(null);
    if(value===null)break;
    result.push(value);
  }
  return result;
}
function chest(run){
  return draw(run,chestPolicy(run,require('./state.cjs').trunk(run)),run.mapData.td.zd.flat());
}
function refresh(run){
  const source=policy(run);
  // Other queued rewards remain reserved. The replaced page is not owned, so
  // its individual items may legitimately recur on a fresh independent draw.
  return source?draw(run,source,run.mapData.td.zd.slice(1).flat()):null;
}
module.exports={policy,draw,chest,refresh,freezeOpponent};
