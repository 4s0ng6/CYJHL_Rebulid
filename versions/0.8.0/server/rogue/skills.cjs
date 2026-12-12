const B=require('../effective-config.cjs').tables;
const graspTables=()=>B;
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

const knackCatalogues=new WeakMap();
function knackGroups(B,id){
  let catalogue=knackCatalogues.get(B);
  if(!catalogue){
    catalogue=new Map();
    // RogueGetBookUI and TrickLotteryModel match the same single-skill groups.
    for(const row of Object.values(B.skill_Trick)){
      if(!row.Trick_des_group||row.Trick_use_skill?.length!==1)continue;
      const skill=row.Trick_use_skill[0],groups=catalogue.get(skill)||new Map();
      const variants=groups.get(row.Trick_des_group)||new Map();
      variants.set(row.Trick_quality,row);
      groups.set(row.Trick_des_group,variants);
      catalogue.set(skill,groups);
    }
    knackCatalogues.set(B,catalogue);
  }
  return catalogue.get(id)||new Map();
}

function canLearn(role,book){
  const B=graspTables();
  if(!book||!book.skill.every(id=>B.skill[id]))return false;
  const count=role.books[book.id]??0;
  if(count===0)return true;
  if(count!==1||!canGrasp(book))return false;
  const owned=new Set(role.skillGrasp.knackBag);
  return book.skill.some(id=>B.skill[id].Type1===2&&B.skill_quality[id]?.[3]&&
    [...knackGroups(B,id).values()].some(variants=>variants.has(5)&&!owned.has(variants.get(5).ID)));
}

function grantBookKnacks(role,id,again){
  const B=graspTables(),data=role.skillGrasp,rules=require('../skill-knack-rules.cjs');
  const owned=new Set(data.knackBag);
  let grasp=data.skillGrasp[id];
  if(!again||!grasp){
    if(rules.school(id))grasp=rules.grantInitial(role,id,0,3);
    else{
      const slot=[...(grasp?.slot||[])].filter(knack=>B.skill_Trick[knack]?.Trick_use_quality<=3).slice(0,3);
      for(let stage=1;stage<=3;stage++){
        const knack=B.skill_quality[id][stage]?.knackid;
        if(!knack)continue;
        if(!data.knackBag.includes(knack))data.knackBag.push(knack);
        if(slot.length<3&&!slot.includes(knack))slot.push(knack);
      }
      grasp={rare:3,slot};
    }
  }

  const bag=new Set(data.knackBag),selected=new Map();
  for(const [group,variants] of knackGroups(B,id)){
    const previous=[5,4,3,2,1].map(grade=>variants.get(grade)).find(row=>row&&owned.has(row.ID))||variants.get(1);
    const best=again?variants.get(5)||previous:previous;
    if(!best)continue;
    for(const row of variants.values())bag.delete(row.ID);
    // The original second-book animation compares the previous and extreme grades.
    if(again&&previous)bag.add(previous.ID);
    bag.add(best.ID);
    if(best.Trick_use_quality<=grasp.rare)selected.set(group,best.ID);
  }
  data.knackBag=[...bag];
  data.skillGrasp[id]={...grasp,slot:grasp.slot.map(knack=>selected.get(B.skill_Trick[knack]?.Trick_des_group)??knack)};
}

module.exports={current,normalize,canGrasp,canLearn,grantBookKnacks};
