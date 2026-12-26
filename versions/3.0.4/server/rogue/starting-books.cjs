const {startingBooks, bookWeight} = require('../../client/rules/compatibility.js');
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
  const weight=bookWeight(skill.Coefficient, entity.getSkillLv(id));
  if(Number.isFinite(weight)&&weight>0)rows.push({book,weight,ultimate});
 }
 return startingBooks(rows);
}
module.exports={candidates};
