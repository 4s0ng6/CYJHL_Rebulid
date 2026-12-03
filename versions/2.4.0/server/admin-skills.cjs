const T = require("./config/tables.json").skill;
const castable = (id) =>
  T[id]?.Type1 === 3 ||
  (T[id]?.Type === 0 && T[id]?.Type1 === 2 && T[id]?.ID1 > 0);
// An explicit editor selection is separate from the normal equipped-school list.
function ids(role) {
  // Earlier local saves did not record explicit editor selections. Type 0
  // active skills cannot be learned by normal play and came from that editor.
  const legacy = Object.keys(role.skillMap || {})
    .filter((id) => T[id]?.Type === 0 && castable(id))
    .map(Number);
  return [...new Set([...(role.adminSkillIDs || []), ...legacy])].filter(
    (id) => castable(id) && role.skillMap[id]?.[0] > 0,
  );
}
function attach(player, data) {
  player.localAdminSkills = ids(data);
}
module.exports = { ids, attach, castable };
