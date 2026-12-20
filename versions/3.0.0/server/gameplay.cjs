const routes = new Map();
for (const [file,methods] of [
  ['birth-purchase',['getCreateRoleActivity','resetRole']],
  ['consumables',['useItem']],
  ['wardrobe',['BeginTitivate','setPlayerCardWingId']],
  ['crafting',['beginMake','beginMakeMedicine','endMake','endMakeMedicine']],
  ['exchanges',['getChangeShop','getItemData','exchangeItem']],
  ['schools',['joinSchool','exitSchool','CheckOutSchool','OutSchool']],
  ['skill-grasp',['skillGrasp','changeSkillKnack']],
  ['skill-pills',['ChooseFixDan']],
  ['age-consumables',['recoverYoung']],
  ['partner-break',['partnerBreak','friendPartnerBreak']],
  ['player-settings',['ChangeName','changeAutomaticFight']],
  ['equipment-disposal',['saleItem','equipResolve','equipBatchResolve','getPlayerAutoConfig','setPlayerAutoConfig']],
]) for (const method of methods) routes.set(method,file);
function rpc(method,p) {
  const shop=require('./local-shop.cjs').rpc(method,p);if(shop)return shop;
  const rebirth=require('./rebirth.cjs').rpc(method,p);if(rebirth)return rebirth;
  const tournament=require('./tournament.cjs').rpc(method,p);if(tournament)return tournament;
  const books=require('./bookshop.cjs').rpc(method,p);if(books)return books;
  const file = routes.get(method);
  if (file) return require('./'+file+'.cjs').rpc(method,p);
  if (method !== 'upgradeBed') return null;
  const store = require('./store.cjs'), role = store.get();
  const beds = require('./config/battle-config.json').tables.bedlevel;
  const saved=role.marryObj?.bedLevel,level=saved===undefined?0:Number(saved);
  if (!Number.isSafeInteger(level)||level<0||saved!==undefined&&
      (typeof saved!=='number'&&typeof saved!=='string'||String(level)!==String(saved))||level&&!beds[level])
    return {eRet:0,message:'床铺等级记录异常，已保留原存档'};
  if (p?.localBedLevel!==undefined&&p.localBedLevel!==level)
    return {eRet:0,message:'床铺等级已改变，请重新查看'};
  // IceBedNpc buys level 1. SpecialNpcUI checks the current level's house
  // requirement, then quotes the *next* bed's price and capacity.
  const next=beds[level+1];
  if (!next) return {eRet:3};
  const conditions=level?beds[level].conditions:3;
  if (!require('./storage.cjs').canUpgrade(role,{conditions}))
    return {eRet:0,message:'需要符合条件的房屋才能购买或升级床铺'};
  if (!Number.isSafeInteger(role.curGold)||role.curGold<next.price) return {eRet:2};
  store.update(r => {r.marryObj.bedLevel=level+1;r.curGold-=next.price;});
  return {eRet:1,bedLevel:level+1};
}
module.exports = {rpc};
