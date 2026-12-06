const {current} = require('../exploration/config.cjs');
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
  const B=require('../grasp-policy.cjs').tables();
  if(book.id===15)return true; // User-authorized opening of true-dragon grasp in exploration.
  return book.skill_open===0?!!B.skill_quality[book.skill[0]]:require('./progression.cjs').season>=book.skill_open;
}
module.exports={current,normalize,canGrasp};
