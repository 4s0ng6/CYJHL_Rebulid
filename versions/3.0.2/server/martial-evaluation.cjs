// SkillTable.getMySkEvalLv: average the effective highest attack, inner and
// movement levels, each capped by getMyRoleArtLv. This is not the single
// highest learned skill or the separately stored artLevel display field.
const B=require('./config/battle-config.json').tables;
const T=require('./config/tables.json');
function artLevel(role){
  const ids=[...new Set([1,2,3,4,5,6,7,8,...Object.keys(role.skillMap).map(Number).filter(id=>T.skill[id]?.Type1===2&&role.skillMap[id][0]>0)])];
  const base=require('./skill-knack-rules.cjs').baseSkill;
  // Partner levels themselves depend on this pure owner rating. Do not build
  // another partner snapshot while computing it.
  const extra=require('./battle-runtime.cjs').player(role,{omitPartners:true}).perception.baseValue/10+(role.skillMap[9]?.[0]||0)/100;
  return Math.min(Math.max(...ids.map(id=>role.skillMap[id]?.[0]||0)),Math.max(0,...ids.map(id=>Math.trunc((role.skillMap[base(id)]?.[0]||0)+extra))));
}
function replaced(role,id){
  const seen=new Set();let row=B.skill[id];
  while(row?.Replace){
    if(seen.has(row.Replace))throw Error('武学替代配置形成循环');
    seen.add(row.Replace);
    if((role.skillMap[row.Replace]?.[0]||0)>0)return true;
    row=B.skill[row.Replace];
  }
  return false;
}
function comprehensiveLevel(role,cap){
  let attack=0,inner=0,movement=0;
  for(const [id,data]of Object.entries(role.skillMap||{})){
    const cfg=B.skill[id],value=data?.[0]||0;
    if(!cfg||value<=0||replaced(role,id))continue;
    if(cfg.Type===3)inner=Math.max(inner,value);
    else if(cfg.Type===2)movement=Math.max(movement,value);
    else if(cfg.Type!==1)attack=Math.max(attack,value);
  }
  if(!Number.isFinite(cap))throw Error('角色武学评价数据不完整');
  return Math.floor((Math.min(cap,attack)+Math.min(cap,inner)+Math.min(cap,movement))/3);
}
function level(role){return comprehensiveLevel(role,artLevel(role));}
function ratings(role){
  const effectiveLevel=artLevel(role);
  return {effectiveLevel,comprehensiveLevel:comprehensiveLevel(role,effectiveLevel)};
}
// Character lists and legacy shop gates use the highest learned level, not
// the combined art rating used by breakthroughs and partners.
function highestSkillLevel(role,minimum=0){
  return Math.max(minimum,...Object.values(role.skillMap).map(row=>row[0]));
}
module.exports={level,artLevel,ratings,highestSkillLevel};
