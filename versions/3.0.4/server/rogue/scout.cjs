'use strict';
const B=require('../config/battle-config.json').tables;
const {acquire}=require('../exploration/role-template.cjs');

// Career 14 grants 422. Apply the two original type-14 talent substitutions
// in sequence, using the run's frozen talent snapshot, not current account data.
function careerItem(role,item) {
  for (const id of [56,59]) {
    const row=B.rogue_talent[id], [op,from,to]=row.buff.split(',').map(Number);
    if (op===14 && item===from && role.talentMap?.data?.[row.talent[0]]>0) item=to;
  }
  return item;
}

// Route.getNexts(current,true) adds *siblings at the same graph depth*, not
// arbitrary later points on the floor. The original num equals depth + 1.
function plan(run,destID) {
  const m=run.mapData, r=run.role, current=B.rogue_point[m.td.pId], dest=B.rogue_point[destID];
  if (run.isHide || run.placeId!==14 || !dest || !current || dest.id===current.id ||
      m.f!==current.floor || dest.floor!==current.floor || dest.group!==current.group ||
      dest.num!==current.num || m.td.zd.length || !m.ps.includes(current.id) ||
      !m.md[m.f].some(row=>Object.hasOwn(row,dest.id)) ||
      !m.md[m.f].some(row=>B.rogue_point[Object.keys(row)[0]]?.unlock.includes(current.id))) return;
  const doors=[422,423,424].filter(id=>r.treasure[id]>0);
  if (doors.length!==1 || r.treasure[doors[0]]!==1 || r.treasure[425]>0) return;
  const id=doors[0], [op,limit,broken]=B.rogue_item[id].buff.split(',').map(Number);
  const counts=r.trEffectNum;
  if (op!==15 || !B.rogue_item[broken] || !counts || Array.isArray(counts) || typeof counts!=='object') return;
  const used=Object.hasOwn(counts,id)?counts[id]:0;
  if (!Number.isSafeInteger(used) || used<0 || used>=limit) return;
  return {id,used,limit,broken};
}

function spend(role,{id,used,limit,broken},response) {
  if (used+1===limit) {
    delete role.treasure[id];
    delete role.trEffectNum[id];
    acquire(role,broken);
    // Removing the last charge also removes the live +N bonus. Retaining
    // its spent counter would make RogueModel.getSpWalkTimes() negative.
    response.note={rogueCh:{trch:{...role.treasure,[id]:0}}};
  } else role.trEffectNum[id]=used+1;
  response.trEffectNum=role.trEffectNum;
}
module.exports={careerItem,plan,spend};

