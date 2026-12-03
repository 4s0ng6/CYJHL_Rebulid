const B=require('../effective-config.cjs').tables;
// Keep legacy skills for prerequisites; equip the learned replacement.
function current(role,id){
  let next;
  while((next=B.skill[id].Replace)&&role.skillMap[next]?.[0]>0)id=next;
  return Number(id);
}
function normalize(role){
  let changed=false;
  for(const [type,id]of Object.entries(role.WeapToSkill)){
    const active=current(role,id);
    if(active!==Number(id)){role.WeapToSkill[type]=active;changed=true;}
  }
  return changed;
}
// Original RogueUtil.isBookHaveGrasp; skill_open gates grasp, not the book pool.
function canGrasp(book){
  if(book.id===15)return true; // User-authorized opening of true-dragon grasp in exploration.
  return book.skill_open===0?!!B.skill_quality[book.skill[0]]:require('./progression.cjs').season>=book.skill_open;
}
module.exports={current,normalize,canGrasp};
