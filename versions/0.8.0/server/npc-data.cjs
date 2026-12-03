const B=require('./config/battle-config.json').tables,C=require('./config/constants.json');
// Static NPC attributes already include their template basic-skill contribution
// (for example 30-level NPC 1014 has 23). Apply only the level increment.
function normal(role,id){
  const data=structuredClone(B.npc[id]),rounds=require('./progression.cjs').cycle(role)[0];
  const extra=rounds*C[88],cap=require('./config/battle-config.json').global.topSkillLevel;
  if(extra){
    const old=data.jineng[1],next=Math.min(cap,old+extra),gain=Math.floor(next/10)-Math.floor(old/10);
    for(const key of ['bili','shenfa','gengu','wuxing'])data[key]+=gain;
    for(const key of ['jineng','qinggong','neigong'])data[key][1]=Math.min(cap,data[key][1]+extra);
    if(data.excess&&data.excess!=='0')data.excess=data.excess.split('|').map(line=>{
      const row=line.split(',');if([1,2].includes(B.skill[row[1]]?.Type1))row[2]=Math.min(cap,Number(row[2])+extra);return row.join(',');
    }).join('|');
  }
  data.fistSkill=B.skill[data.jineng[0]].Type===4?[...data.jineng]:[1,data.jineng[1]];
  data.skillID2Level=require('./npc-skills.cjs')(data);
  return data;
}
module.exports={normal};
