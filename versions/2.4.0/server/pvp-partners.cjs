// Match MadUtilsTS.getPartner without loading Cocos UI modules on the server.
const O=require('./original.cjs'),B=require('./config/battle-config.json').tables;
function create(owner,options={}){
 const id=Number(owner.partner2Id),friend=B.Friend[id];if(!friend)return null;
 const data=structuredClone(owner.partnerData||B.Friend_attribute[friend.content]);if(!data)return null;
 Object.assign(data,{NpcID:1003,NpcName:'',ModelID:0,partner2lv:owner.partner2lv});
 for(const key of ['jineng','qinggong','neigong'])data[key][1]=owner.partner2lv;
 data.fistSkill=[B.skill[data.jineng[0]].Type===4?data.jineng[0]:1,owner.partner2lv];
 data.skillID2Level=require('./npc-skills.cjs')(data);
 const entity=new (O.originalRequire('PlayerBattleEntity'))(),RawBonus=O.originalRequire('RawBonus');
 if(options.fuben)entity.fuben=options.fuben;
 for(const row of Object.values(B.Friend_tree||{}))if(String(row.Group)===String(data.talentId)&&row.price<=data.partner2lv)
  for(const line of row.buff.split('|')){const [op,attr,n]=line.split(',').map(Number);if(op===1&&entity.id2AttributeDic[attr])entity.id2AttributeDic[attr].addRawBonus(new RawBonus(n));}
 entity.degreeLv=owner.degreeLv;data.exp=owner.exp;entity.exp=owner.exp;
 const key=owner.battleID+'#'+id;
 O.originalRequire('MadUtils').initRivalEntity(entity,data,key);
 Object.assign(entity,{battleID:key,isPartner:true,partner2Id:id,switchCD:data.InitialCD,constSwitchCD:data.CD,parentName:owner.name,partnerId:owner.partnerId,auto:owner.auto,frequency:data.frequency,fight_round:data.fight_round,constFight_round:data.fight_round,friendAIs:friend.ai,friendTags:friend.tag,friendLike:friend.like,customAIs:owner.friendAiSetData,friendDaffectionData:O.originalRequire('MathUtils').calFriendAffectionData(owner.roleRound,owner.happinessNum2),name:O.originalRequire('LangMgr').getText(friend.name)});
 owner.displaySkill.push(2700);
 for(const sk of owner.itemSkills||[])entity.setSkill(sk,1,0,true);
 entity.itemSkills=owner.itemSkills;
 for(const buff of owner.buffArr||[])entity.addStatusAtOnce(O.originalRequire('StatusEffectFactory').createStatusEffect(buff,entity,entity,0));
 if(friend.skill_type.includes(3))for(const row of Object.values(B.Friend_skill))if(row.type===3){entity.setSkill(row.skill,1);entity.friendType3Skills.push(row.skill);}
 if(owner.partnerSkillId){entity.partnerSkillId=owner.partnerSkillId;entity.friendSkillId=owner.friendSkillId;entity.setSkill(owner.partnerSkillId,1);}
 return entity;
}
function attach(bs){const a=create(bs.entityA),b=create(bs.entityB);if(a||b){bs.addEntityAs([bs.entityA,...(a?[a]:[])]);bs.addEntityBs([bs.entityB,...(b?[b]:[])]);}return bs;}
module.exports={create,attach};
