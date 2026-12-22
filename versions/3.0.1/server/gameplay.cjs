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
  ['partner-break',['friendPartnerBreak']],
  ['inventory-sort',['setPlayerItemSort','setPlayerSkillSort']],
  ['mail',['getGMGiveItemList','GetGMGiveItem','GetEmailState']],
  ['equipment-split',['equipInheritSplit']],
  ['forging',['checkLive','beginCast','endCast']],
  ['home',['isCycleLife','houseSpecial','upgradeBed']],
  ['player-settings',['ChangeName','changeAutomaticFight']],
  ['equipment-disposal',['saleItem','equipResolve','equipBatchResolve','getPlayerAutoConfig','setPlayerAutoConfig']],
]) for (const method of methods) routes.set(method,file);
function rpc(method,p) {
  const file = routes.get(method);
  return require('./local-shop.cjs').rpc(method,p) ||
    require('./rebirth.cjs').rpc(method,p) ||
    require('./tournament.cjs').rpc(method,p) ||
    require('./bookshop.cjs').rpc(method,p) ||
    (file ? require('./'+file+'.cjs').rpc(method,p) : null);
}
module.exports = {rpc};
