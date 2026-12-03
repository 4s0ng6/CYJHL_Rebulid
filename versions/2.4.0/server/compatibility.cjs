const T = require("./config/tables.json"),
  S = require("./config/social.json").tables,
  C = require("./config/constants.json");
const mithril = {
  6346: 1038,
  6347: 2038,
  6348: 2138,
  6349: 2238,
  6350: 2338,
  6351: 2438,
  6352: 2538,
};
function migrate(r) {
  if (r.compatibilityVersion === 1) return false;
  for (const [id, row] of Object.entries(r.PlayerEquip || {})) {
    const actual = row[0] === 2 ? row[1] : Number(id),
      replacement = mithril[actual];
    if (!replacement) continue;
    if (row[0] === 2) row[1] = replacement;
    else {
      r.PlayerEquip[replacement] = [
        1,
        (r.PlayerEquip[replacement]?.[1] || 0) + row[1],
        0,
      ];
      delete r.PlayerEquip[id];
      for (const slot of Object.keys(r.equipments || {}))
        if (r.equipments[slot] == id) r.equipments[slot] = replacement;
    }
  }
  for (const pair of Object.values(r.inheritObj || {}))
    if (mithril[pair[0]]) pair[0] = mithril[pair[0]];
  for (const [id, f] of Object.entries(r.friendPartners || {})) {
    const cf = S.Friend[id];
    if (!cf) continue;
    f.ws ||= {};
    if (cf.type === 1 && !f.ws[0]?.length)
      f.ws[0] = (cf.skill_single || []).slice(0, 1);
  }
  if (
    r.friendPartners?.[35] &&
    !Object.values(r.friendPartners).some((f) => f.fs)
  )
    r.friendPartners[35].fs = 1;
  if (r.marryObj?.marryNpc) {
    r.intimacyMap ||= {};
    r.intimacyMap[r.marryObj.marryNpc] = Number(C[45]) || 100;
  }
  r.compatibilityVersion = 1;
  return true;
}
function partnerData(r, { multiple = false } = {}) {
  const partnerSkillMap = {};
  let artLevel;
  for (const [id, f] of Object.entries(r.friendPartners || {}))
    if (f.fs && S.Friend[id]) {
      const friend=S.Friend[id];let level=f.lv||500;
      if(friend.type===2){
        const cfg=S.Friend_attribute[friend.content];if(!cfg)throw Error('伙伴等级配置缺失');
        const caps=cfg.levellimit.split('|').map(Number),cap=caps[f.ln]||caps[0];
        // PartnerModel.getPartnerLv uses current effective martial level and
        // the unlocked stage. A saved lv is only an old display snapshot.
        artLevel??=require('./martial-evaluation.cjs').artLevel(r);
        level=Math.min(artLevel,cap);
      }
      partnerSkillMap[id] = [
        f.ws?.[0] || [],
        f.ws?.[1] || [],
        level,
        { as: [Number(!!f.ai?.[multiple ? 'multipleStatus' : 'singleStatus']), Number(!!f.ai?.multipleStatus)], ad: structuredClone(f.ai?.data || []) },
        f.favor || 0,
        require('./progression.cjs').cycle(r)[0],
      ];
    }
  return { partnerSkillMap, happinessNum: r.marryObj?.happinessNum || 0 };
}
function migratePartners(r) {
  if (r.partnerSeparationVersion === 1) return false;
  for (const [id, f] of Object.entries(r.friendPartners || {})) {
    const cf = S.Friend[id];
    if (!cf) continue;
    f.ws ||= {};
    if (!f.ws[0]?.length) f.ws[0] = (cf.skill_single || []).slice(0, 1);
    if (cf.type === 2) f.s = f.fs = Number(id) === 54 ? 1 : 0;
    else {
      f.s = 0;
      f.favor = 100;
    }
  }
  if (r.marryObj?.marryNpc) {
    r.marryObj.happinessNum = 100;
    r.intimacyMap ||= {};
    r.intimacyMap[r.marryObj.marryNpc] = 100;
    r.partnerAffinity ||= {};
    r.partnerAffinity[r.marryObj.marryNpc] = 100;
  }
  r.partnerSeparationVersion = 1;
  return true;
}
module.exports = { migrate, migratePartners, partnerData, mithril };
