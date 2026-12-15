const routes = new Map();
for (const [file,methods] of [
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
  const level = Number(role.marryObj?.bedLevel || 1), cfg = beds[level];
  if (!beds[level+1]) return {eRet:3};
  if (role.curGold < cfg.price) return {eRet:2};
  store.update(r => {r.marryObj ||= {};r.marryObj.bedLevel = level+1;r.curGold -= cfg.price;});
  return {eRet:1,bedLevel:level+1};
}
module.exports = {rpc};
