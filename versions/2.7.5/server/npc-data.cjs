const {tables:B,global:limits}=require('./config/battle-config.json'),C=require('./config/constants.json');
const {npcSkillLevel,basicSkillAttribute}=require('../client/rules/cycle-data.js');
// Static NPC attributes already include their template basic-skill contribution
// (for example 30-level NPC 1014 has 23). Apply only the level increment.
function normal(role,id){
  const data=structuredClone(B.npc[id]),cycle=require('./progression.cjs').cycle(role);
  const scaled=base=>npcSkillLevel(base,cycle,C[88],limits.topSkillLevel);
  if(cycle[0]){
    const old=data.jineng[1],gain=basicSkillAttribute(scaled(old))-basicSkillAttribute(old);
    for(const key of ['bili','shenfa','gengu','wuxing'])data[key]+=gain;
    for(const key of ['jineng','qinggong','neigong'])data[key][1]=scaled(data[key][1]);
    if(data.excess&&data.excess!=='0')data.excess=data.excess.split('|').map(line=>{
      const row=line.split(',');if([1,2].includes(B.skill[row[1]]?.Type1))row[2]=scaled(row[2]);return row.join(',');
    }).join('|');
  }
  data.fistSkill=B.skill[data.jineng[0]].Type===4?[...data.jineng]:[1,data.jineng[1]];
  data.skillID2Level=require('./npc-skills.cjs')(data);
  return data;
}
module.exports={normal};
