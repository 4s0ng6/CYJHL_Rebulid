const store=require('./store.cjs'),T=require('./config/tables.json');
function rpc(method,p){
 if(!['setPlayerItemSort','setPlayerSkillSort'].includes(method))return null;
 const skill=method==='setPlayerSkillSort',id=Number(skill?p.skillId:p.itemId),r=store.get(),field=skill?'skillSort':'itemSort';
 if(!Number.isSafeInteger(id)||id<=0||![0,1].includes(Number(p.type||0)))return {eRet:0,message:'置顶参数无效'};
 if(skill?!r.skillMap[id]:!(r.itemObj[id]>0||r.PlayerEquip[id]||r.gemData?.[id]||Object.values(r.gemData||{}).some(row=>Array.isArray(row)&&row[0]===id)))return {eRet:0,message:'物品或武学不存在'};
 store.update(role=>{const list=Array.isArray(role[field])?role[field]:[];const next=list.filter(x=>Number(x)!==id);if(Number(p.type||0)===0)next.unshift(id);role[field]=next;});
 return {eRet:1,[field]:structuredClone(store.get()[field])};
}
module.exports={rpc};
