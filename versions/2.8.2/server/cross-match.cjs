'use strict';

const robots=require('./cross-robot.cjs');
const runtime=require('./battle-runtime.cjs');
const evaluation=require('./martial-evaluation.cjs');
const realms=require('./realms.cjs');
const displayLevel=role=>robots.level(role)??Math.min(999,Math.max(1,evaluation.level(role)));

// MatchRole.lookFace feeds both CheckOtherDressUI and ReadyPkUI.showEnemyDes.
function appearance(role,entity){
  const equipped=slot=>{
    const uid=role.equipments[slot],inherited=role.inheritObj?.[uid],row=role.PlayerEquip[uid];
    return (Array.isArray(inherited)?inherited[0]:inherited)||(row?.[0]===2?row[1]:Number(uid))||0;
  };
  return {age:Math.floor(entity.getDisplayAge()),school:entity.school,sex:role.baseValueAy[3],
    bValue:entity.getBodyType(),fValue:entity.getAppearance(),roleHeadValue:equipped(3),
    roleCoatId:equipped(2),roleEquipId:equipped(1),roleWig:equipped(8),roleFashion:equipped(9),makeInfo:role.titivateObj||{}};
}
function opponent(role,rating,offline,attempt){
  const entity=runtime.player(role,{omitPartners:true});
  return {serverId:realms.roleServer(role),roleUniqueId:role.roleID,roleName:realms.roleLabel(role),
    roleSex:role.baseValueAy[3],Score:rating.score,Offline:offline,
    lookFace:JSON.stringify({...appearance(role,entity),localMatchAttempt:attempt,exp:entity.exp,level:displayLevel(role),
      qingID:entity.getEquippedSkill(2)||7,neiID:entity.getEquippedSkill(3)||8,fistID:entity.attackSkillEquipped||1})};
}
module.exports={appearance,opponent,robot:robots.create,robotSnapshot:robots.snapshot};
