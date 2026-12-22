const B = require("./config/battle-config.json"),
  T = require("./config/tables.json");
// Mirrors MadUtilsTS.getNpcSkLvDic / SkillUtils.checkNpcUsAvb from the supplied client.
module.exports = function (data) {
  const clamp = (lv) => Math.min(lv, B.global.topSkillLevel),
    map = {};
  const pairs = [
    data.jineng,
    data.qinggong,
    data.fistSkill || [1, data.jineng[1]],
    data.neigong,
  ];
  // Learn these arts through the same level and unlock checks. Placing
  // them in excess would equip each at quality zero in initRivalEntity.
  for (const {school} of data.shengyuanGuard?.arts || [])
    pairs.push([school, data.jineng[1]]);
  for (const [id, lv] of pairs) map[id] = clamp(lv);
  // Prerequisites are learned without equipping a second inner art.
  for (const id of data.shengyuanGuard?.studied || []) map[id] = clamp(data.jineng[1]);
  for (let id = 1; id <= 6; id++) map[id] = clamp(pairs[2][1]);
  const ultimates = (id) => {
    for (const u of T.skill[id]?.BigSkill || []) {
      const c = B.tables.skill_condition[u];
      let valid = true;
      for (let n = 1; c?.["Condition" + n]?.length; n++) {
        const row = c["Condition" + n];
        if (row[0] === 4 && (map[row[1]] || 0) < row[2]) valid = false;
      }
      if (valid) map[u] = 1;
    }
  };
  for (const [id] of pairs) ultimates(id);
  if (data.excess && data.excess !== "0")
    for (const row of data.excess.split("|")) {
      const [, id, lv] = row.split(",").map(Number);
      map[id] = clamp(lv);
      ultimates(id);
    }
  return map;
};
