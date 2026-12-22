// Incremental adoption: retain existing levels, ownership and loadout order.
// Never re-run the test profile initializer against a player's whole save.
const {definitions:D,tables:B}=require('./effective-config.cjs');
function migrate(role){
 if(!require('./grasp-policy.cjs').enabled() || role.sevenSchoolRulesVersion===D.VERSION)return false;
 role.skillGrasp||={skillGrasp:{},knackBag:[]};const grasp=role.skillGrasp;
 grasp.skillGrasp||={};grasp.knackBag||=[];
 for(const school of D.schools){
  if(!(role.skillMap?.[school.id]?.[0]>0))continue;
  const previous=grasp.skillGrasp[school.id];
  const templateNew=!previous&&[1086,1092].includes(school.id)&&role.profile===require('./role-profile.cjs').legacyProfile;
  if(!previous&&!templateNew)continue;
  const rare=previous?.rare||(templateNew?3:school.startQuality);
  const eligible=D.groups.filter(g=>g.schoolID===school.id&&g.stage<=rare);
  for(const group of eligible){
   const id=group.trickIDs[templateNew?4:0];
   if(!grasp.knackBag.some(owned=>D.decodeTrick(owned)?.group===group))grasp.knackBag.push(id);
  }
  const seen=new Set(),slot=[];
  for(const id of previous?.slot||[]){const t=B.skill_Trick[id],key=t?.Trick_des_group||id;if(t&&t.Trick_use_quality<=rare&&grasp.knackBag.includes(id)&&!seen.has(key)&&slot.length<Math.min(3,rare)){seen.add(key);slot.push(id);}}
  if(!previous)for(const id of D.defaultKnacks(school.id,rare)){const group=D.decodeTrick(id).group;slot.push(grasp.knackBag.filter(n=>D.decodeTrick(n)?.group===group).sort((a,b)=>D.decodeTrick(b).grade-D.decodeTrick(a).grade)[0]);}
  grasp.skillGrasp[school.id]={...previous,rare,slot};
 }
 role.sevenSchoolRulesVersion=D.VERSION;return true;
}
module.exports={migrate};
