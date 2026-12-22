const {highestSkillLevel}=require('./martial-evaluation.cjs');
const B = require('./config/battle-config.json').tables;
module.exports = function rankAppearance(role, shared = false) {
  const b = role.baseValueAy;
  const item = (slot) => {
    const uid = role.equipments[slot],
      r = role.PlayerEquip[uid];
    return (
      role.inheritObj?.[uid]?.[0] || (r?.[0] === 2 ? r[1] : Number(uid)) || 0
    );
  };
  return {
    roleId: role.roleID,
    localDisplayAge:require('./battle-runtime.cjs').player(role).getDisplayAge(),
    roleName: shared ? require('./realms.cjs').roleLabel(role) : b[1],
    ...require('./realms.cjs').roleInfo(role),
    roleSex: b[3],
    roleSchool: b[23],
    roleHead: B.item[item(8)]?.equip || 0,
    roleBody: B.item[item(9)]?.equip || 0,
    roleWeapon: item(1),
    roleSkillLevel: highestSkillLevel(role,1),
    totalGameTime: b[36],
    youngTimes: require('./age-consumables.cjs').value(role),
    numDeaths: b[41] || 0,
    appearBase: b[21],
    baseGengu: b[39],
    numStuffed: (b[42] || 0) + 10000,
    hanYuGongAge: 0,
    titivateObj: role.titivateObj || {},
    roleTitle: role.equipTitle || 0,
  };
}
