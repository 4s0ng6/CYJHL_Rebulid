// Native effects query squad membership and empty grid positions through this view.
function side(g,team){
 const all=()=>[
  ...Object.entries(g.players).filter(([id])=>!g.escaped.has(id)).map(([,e])=>e),
  ...Object.values(g.enemies).map(n=>n.entity),
  ...Object.entries(g.partners||{}).filter(([id,p])=>p?.active&&!g.escaped.has(id)).map(([,p])=>p.entity),
 ].filter(e=>e.team===team);
 function position(entity){
  const own=g.positions[entity.battleID];if(own)return own;
  if(Object.values(g.partners||{}).some(p=>p?.entity===entity)){
   return Object.values(g.partners).find(p=>p?.entity===entity).position;
  }
  const npc=Object.values(g.enemies).find(n=>n.entity===entity);if(npc)return [npc.x,npc.y];
  return [entity.x,entity.y];
 }
 const empty=(row=0,rows=4)=>{
  const occupied=all().filter(e=>!e.isDead&&e.hp.remaining>0).map(position);
  if(team===1)for(const [id,input]of Object.entries(g.pendingCommands||{}))if(!g.acted.has(id)&&Number(input.action)===10)occupied.push(String(input.position).split('|').map(Number));
  for(const n of g.transition?.roster||[])if(n.entity?.team===team)occupied.push([n.x,n.y]);
  return Array.from({length:16},(_,i)=>({x:i%4,y:Math.floor(i/4)})).filter(p=>p.y>=row&&p.y<row+rows&&!occupied.some(([x,y])=>x===p.x&&y===p.y));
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
