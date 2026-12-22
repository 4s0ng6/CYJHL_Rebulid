const {emptySlots}=require('./group-positions.cjs');
// Native Ef229 starts creatures in the caster's row. The paired runtime cannot
// instantiate MultiNpcBEB; the group engine supplies those persistent entities.
const B=require('../config/battle-config.json').tables,rt=require('../battle-runtime.cjs');
function initial(g){
 const added=[],roster=Object.values(g.enemies),serial=new Map();
 const allies=Object.values(g.positions),opponents=roster.map(n=>[n.x,n.y]);
 for(const source of roster){
  const effect=source.entity.getStateByEffectType(229);if(!effect)continue;
  const [count,id,row,rows]=effect.dataN;
  const friendly=B.npc[id].sex===8, taken=friendly?allies:opponents;
  const slots=emptySlots(taken,row,rows);
  for(let i=0;i<count&&i<slots.length;i++){
   const entity=rt.npc(id),[x,y]=slots[i],index=serial.get(id)||0,key='npc'+id+'#creature'+index;
   serial.set(id,index+1);
   taken.push(slots[i]);
   entity.battleID=key;entity.isCreature=true;entity.npcID=id;
   entity.fdmgBonus.baseValue=-100+effect.dataM[0];entity.finalDmgRd2.baseValue=effect.dataM[1];
   added.push({key,id,x,y,entity,initialized:true,completionRequired:false,creature:true,friendly});
  }
 }
 return added;
}
module.exports={initial};
