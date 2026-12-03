// Hell Tiger copy type 2 selects four of eight star pillars; only their order is irrelevant.
const B=require('./config/battle-config.json').tables,crypto=require('crypto');
function rows(team){
  if(![1,2].includes(team.copyType))return [];
  team.pillarGears||={};
  if(!team.pillarGears[team.copyType]){
    const map=team.copyType===1?40004:40017,ids=Object.values(B.gear).filter(g=>g.map===map&&g.type===2).map(g=>g.id);
    for(let i=ids.length-1;i>0;i--){const j=crypto.randomInt(i+1);[ids[i],ids[j]]=[ids[j],ids[i]];}
    team.pillarGears[team.copyType]={SrcMap:map-1,DstMap:team.copyType===1?40007:40020,GearList:ids.slice(0,4)};
  }
  return [team.pillarGears[team.copyType]];
}
function open(team,client,gear,broadcast){
  const row=rows(team)[0];if(!row||!team.entered||client.scene!==gear.map)return false;
  const selected=row.GearList.filter(id=>team.gears.includes(id));
  if(team.gears.includes(gear.id))return true;
  // Hell Tiger Mountain's four pillars may be activated in any order. Keep
  // the shuffled list as the per-run membership set, but do not treat it as
  // an activation sequence. Type 1 retains its existing ordered behavior.
  if(team.copyType===2&&row.GearList.includes(gear.id))return true;
  if(row.GearList[selected.length]!==gear.id){
    team.gears=team.gears.filter(id=>!row.GearList.includes(id));
    broadcast(team,'PVEReverseGearListNotify',{GearList:row.GearList});return false;
  }
  return true;
}
module.exports={rows,open};
