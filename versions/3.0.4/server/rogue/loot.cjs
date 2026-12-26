const crypto=require('node:crypto');
const opponentChoices=opponent=>{
  // A mirror borrows the player's equipment and has no separate loot pool.
  if(!opponent || (opponent.isRogueMirror ?? opponent.realmUnknown))return [];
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
// Rogue_trunk.weight selects the encounter. Its valuables field applies
// to the first chest only. A redraw or 玄机天降 page rolls 50/50 per slot.
const {chestWeights}=require('../../client/rules/rogue-books.js');
const mixedWeights=()=>[[1,1],[2,1]];
function chestPolicy(run,node,mixed){
  const weights=chestWeights(node?.valuables);
  if(!weights)return null;
  const battle=[1001,4001,6001].includes(node.type);
  const preferred=node.type===6001?preferredChoices(run):null;
  return {weights:battle&&mixed?mixedWeights():weights,rarities:[],preferred,battle};
}
function policy(run,mixed=false){
  const R=require('./state.cjs'),node=R.trunk(run),map=run.mapData;
  if(node&&node.valuables!=='0')return chestPolicy(run,node,mixed);
  // 未雨绸缪 grants treasures on the opening page only. Redraws use the
  // two floor-zero pools, without battle rarity quotas or a repeat roll.
  if(map.f===0&&map.td.pId===0&&run.role.talentMap?.initialLoot>0)
    return {weights:mixed?mixedWeights():[[1,1]],rarities:[]};
  if(node?.type!==7001||!Number.isInteger(map.td.eI))return null;
  const branch=String(node.trigger).split('|')[map.td.eI];
  if(branch===undefined)return null;
  const choices=branch.split('&').map(line=>line.split(',').map(Number)).filter(row=>[7,9].includes(row[0]));
  // Pre-3.0 saves can hold an unclaimed event page. A new event pays out
  // directly, but the old page keeps its original kind and rarity on refresh.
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
    // Check both categories in the opponent's inventory before the floor pool.
    const from=preferred=>{
      for(const category of kinds){
        const value=R.loot(run,category,source.rarities,reserved,preferred,source.battle);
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
function chest(run,repeat=false){
  return draw(run,chestPolicy(run,require('./state.cjs').trunk(run),repeat),run.mapData.td.zd.flat());
}
function refresh(run){
  const source=policy(run,true);
  // Other queued rewards remain reserved. The replaced page is not owned, so
  // its individual items may legitimately recur on a fresh independent draw.
  return source?draw(run,source,run.mapData.td.zd.slice(1).flat()):null;
}
// A pending page is a saved draw. Only replace choices that became
// unclaimable, reserving every other slot before sampling from its own pool.
function restoreChoices(run,names) {
  const td=run.mapData.td,pages=td.zd;
  if(!Array.isArray(pages)||!pages.length)return false;
  // When restoring a replaced card, use its page's origin. lootRefreshes
  // is cumulative for the entire run and cannot identify the current box.
  const source=policy(run,td.lootRefreshed===true || td.zdc>pages.length);
  if(!source)return false;
  const {B}=require('./state.cjs'),{canLearn}=require('./skills.cjs');
  const known=value=>typeof value==='string' && /^b_\d+$/.test(value)
    ? B.rogue_item[value.slice(2)] : Number.isSafeInteger(value)&&B.rogue_book[value];
  if(!pages.every(page=>Array.isArray(page)&&page.every(known)))return false;
  const reserved=[],choices=[];
  let changed=false;
  for(const [index,page] of pages.entries()) {
    const kept=[],origin=index>0?policy(run,true):source;
    for(let i=0;i<page.length;i++) {
      let value=page[i];
      const unavailable=typeof value==='string'
        ? names.has(B.rogue_item[value.slice(2)].name)
        : !canLearn(run.role,B.rogue_book[value]);
      if(unavailable || reserved.includes(value)) {
        const pending=page.slice(i+1).concat(...pages.slice(index+1));
        [value]=draw(run,origin,[...reserved,...pending],1);
        changed=true;
        if(value===undefined)continue;
      }
      kept.push(value);
      reserved.push(value);
      if(typeof value==='string')names.add(B.rogue_item[value.slice(2)].name);
    }
    if(kept.length)choices.push(kept);
    else changed=true;
  }
  if(changed){td.zd=choices;td.lootKey=crypto.randomUUID();}
  return changed;
}
module.exports={policy,draw,chest,refresh,freezeOpponent,restoreChoices};
