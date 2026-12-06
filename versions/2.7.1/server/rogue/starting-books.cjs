const B=require('../config/battle-config.json').tables,X=require('../config/skills-extra.json');
const illustrations=new Map(Object.values(X.ill).map(row=>[Number(row.skillid),row]));
function candidates(role,tier,entity){
 tier=Math.max(0,Math.min(3,Math.floor(Number(tier)||0)));if(!tier)return [];
 const rows=[];
 for(const book of Object.values(B.rogue_book)){
  const id=book.skill[0],skill=B.skill[id],ill=illustrations.get(id);
  if(book.type<4||!skill||!ill||!(role.skillMap?.[id]?.[0]>0))continue;
  const purple=Number(ill.rare)===3;
  const ultimate=Number(ill.rare)>=4&&Number(skill.uniqueskill)===1;
  const sectUltimate=ultimate&&Number(ill.Sect)>=1&&Number(ill.Sect)<=8;
  if(!purple&&!(tier===2&&sectUltimate)&&!(tier===3&&ultimate))continue;
  // 本服兼容规则：原文没有服务端权重公式；按用户确认使用
  // 母武学难度系数 × 当前有效等级，合资格绝学优先。
  const weight=Number(skill.Coefficient)*Number(entity.getSkillLv(id));
  if(Number.isFinite(weight)&&weight>0)rows.push({book,weight,ultimate});
 }
 const preferred=rows.filter(row=>row.ultimate);
 return preferred.length?preferred:rows;
}
module.exports={candidates};
