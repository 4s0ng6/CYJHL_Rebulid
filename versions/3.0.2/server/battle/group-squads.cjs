const {occupied,emptySlots}=require('./group-positions.cjs');
// Native effects query squad membership and empty grid positions through this view.
function side(g,team){
 const all=()=>[
  ...Object.entries(g.players).filter(([id])=>!g.escaped.has(id)).map(([,e])=>e),
  ...Object.values(g.enemies).map(n=>n.entity),
  ...Object.entries(g.partners||{}).filter(([id,p])=>p?.active&&!g.escaped.has(id)).map(([,p])=>p.entity),
 ].filter(e=>e.team===team);
 const empty=(row,rows)=>{
  const taken=occupied(g,team,undefined,true);
  for(const n of g.transition?.roster||[])if(n.entity?.team===team)taken.push([n.x,n.y]);
  return emptySlots(taken,row,rows).map(([x,y])=>({x,y}));
 };
 const members=all();
 Object.assign(members,{
  getAllFighters:all,
  getAllActiveFighters:()=>all().filter(e=>!e.isDead&&e.hp.remaining>0),
  getAllDeadPlayerFighters:()=>all().filter(e=>e.type===1&&(e.isDead||e.hp.remaining<=0)),
  getPlayer:id=>all().find(e=>String(e.battleID)===String(id)),
  getSqrByPlayer:id=>all().some(e=>String(e.battleID)===String(id))?{
   getEmptySlots4ForPlayerRow:empty,
   getEmptySlots4ForPlayer:()=>empty(),
  }:null,
  annihilate:()=>{for(const e of all()){e.hp.remaining=0;e.processDead();}},
 });
 return members;
}
function addCreature(bs,source,entity){
 const g=bs.groupContext,id=entity.npcID;
 entity.team=require('../config/battle-config.json').tables.npc[id].sex===8?1:source.team;
 require('./group-ai.cjs').install(entity,g);
 g.transition||={formationId:g.formationId,roster:Object.values(g.enemies),requiredNPCs:g.requiredNPCs};
 g.transition.roster.push({key:String(entity.battleID),id,x:entity.x,y:entity.y,entity,initialized:true,creature:true,creatureBaseStarted:true,completionRequired:false,friendly:entity.team===1});
}
module.exports={side,addCreature};
