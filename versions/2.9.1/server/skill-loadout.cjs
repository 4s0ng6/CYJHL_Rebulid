const skills = require("./config/tables.json").skill;
const basics = { 1: 9, 2: 7, 3: 8, 4: 1, 5: 2, 6: 3, 7: 4, 8: 5, 9: 6 };
function normalize(role) {
  const before = JSON.stringify(role.WeapToSkill);
  role.WeapToSkill ||= {};
  for (const [type, basic] of Object.entries(basics)) {
    // Reading (9) is learned in the world. Creation grants only skills 1–8.
    if (role.creationVersion === 1 && basic === 9 && !role.skillMap[9]) continue;
    const selected = role.WeapToSkill[type],
      config = skills[selected];
    if (
      role.skillMap[selected]?.[0] > 0 &&
      config?.Type === Number(type) &&
      [1, 2].includes(config.Type1)
    )
      continue;
    const available = Object.keys(role.skillMap)
      .map(Number)
      .find(
        (id) =>
          role.skillMap[id][0] > 0 &&
          skills[id]?.Type === Number(type) &&
          [1, 2].includes(skills[id].Type1),
      );
    if (!available) role.skillMap[basic] = [1, 0, 1];
    role.WeapToSkill[type] = available || basic;
  }
  return JSON.stringify(role.WeapToSkill) !== before;
}
module.exports = { normalize };
