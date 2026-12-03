// Preserve the native partner attributes, skill tree and full AI.
const B=require('../config/battle-config.json').tables;
function create(owner){
 const id=Number(owner.partner2Id),friend=B.Friend[id];if(friend?.type!==2)return null;
 const entity=require('../pvp-partners.cjs').create(owner,{fuben:owner.fuben});if(!entity)return null;
 entity.auto=0;
 return {partnerId:id,key:entity.battleID,entity,active:false};
}
module.exports={create};
