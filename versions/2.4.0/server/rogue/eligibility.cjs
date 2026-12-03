// Original catalogue unlock programs: all pipe-separated prerequisites apply.
const C=require('../config/battle-config.json'),B=C.tables;
function unlocked(run,row){
 return String(row.unlock||'0').split('|').every(line=>{
  const [type,a,b,...rest]=line.split(',').map(Number);
  switch(type){
   case 0:return true;
   case 1:return run.levelId>=a;
   case 2:return (run.role.talentMap?.data?.[a]||0)>0;
   case 3:return [b,...rest].filter(id=>run.role.skillMap[id]?.[0]>0).length>=a;
   case 4:return a===1?require('./progression.cjs').season>=b:require('./progression.cjs').season<b;
   case 5:return run.levelId<a;
  }
 });
}
function trialTreasure(run,row){return !row.invisible&&row.available===0&&unlocked(run,row);}
module.exports={unlocked,trialTreasure};
