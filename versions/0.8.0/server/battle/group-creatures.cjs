// Native Ef229 starts creatures in the caster's row. The paired runtime cannot
// instantiate MultiNpcBEB; the group engine supplies those persistent entities.
const B=require('../config/battle-config.json').tables,rt=require('../battle-runtime.cjs');
function initial(g){
 const added=[],roster=Object.values(g.enemies);
 for(const source of roster){
  const effect=source.entity.getStateByEffectType(229);if(!effect)continue;
  const [count,id,row,rows]=effect.dataN;
  const friendly=B.npc[id].sex===8;
  for(let i=0;i<count;i++){
   const occupied=friendly?[...Object.values(g.positions).map(([x,y])=>({x,y})),...added.filter(n=>n.friendly)]:roster.concat(added.filter(n=>!n.friendly));
   const slots=Array.from({length:16},(_,slot)=>[slot%4,Math.floor(slot/4)]).filter(([x,y])=>y>=row&&y<row+rows&&!occupied.some(n=>n.x===x&&n.y===y));
   if(!slots.length)break;
   const entity=rt.npc(id),[x,y]=slots[0],key='npc'+id+'#creature'+i;
   entity.battleID=key;entity.isCreature=true;entity.npcID=id;
   entity.fdmgBonus.baseValue=-100+effect.dataM[0];entity.finalDmgRd2.baseValue=effect.dataM[1];
   added.push({key,id,x,y,entity,initialized:true,completionRequired:false,creature:true,friendly:B.npc[id].sex===8});
  }
 }
 return added;
}
module.exports={initial};
