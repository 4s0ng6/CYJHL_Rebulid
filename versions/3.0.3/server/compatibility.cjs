const S = require("./config/social.json").tables,
  C = require("./config/constants.json");
// ShowWifeRoleUI and PartnerSkillChooseUI read wifeobj.lv. Type-one
// partners have no Friend_attribute row and use the native rebirth caps.
function spouseLimit(role) {
  return C[role.marryObj?.cycleObj?.[0] > 0 ? 147 : 146];
}
function migrateSpouse(role) {
  const m=role.marryObj;
  if (!m?.marryNpc) return false;
  const friend=Object.values(S.Friend).find(f=>f.type===1&&f.content===m.marryNpc);
  const p=friend&&role.friendPartners?.[friend.id],w=m.wifeobj;
  if (!p || p.type!==1 || (w!==undefined&&(!w||typeof w!=='object'||Array.isArray(w)))) return false;
  const cap=spouseLimit(role);
  // Older admin selections stored a fallback level of 500 only on the
  // partner. A recorded cultivation level takes priority, including on import.
  if (w?.lv===undefined && (!Number.isSafeInteger(p.lv)||p.lv<1||p.lv>cap&&p.lv!==500)) return false;
  const lv=w?.lv??Math.min(cap,p.lv);
  if (!Number.isSafeInteger(lv)||lv<1||lv>cap) return false;
  if (w?.lv===lv&&p.lv===lv&&p.currentLvLimit===cap) return false;
  if (w?.lv===undefined) m.wifeobj={eid:0,exp:0,fasion:{},...w,lv};
  p.lv=lv;
  p.currentLvLimit=cap;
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
  if (r.partnerSeparationVersion !== undefined) return false;
  // Only an absent slot needs the captured first skill. Empty selections,
  // deployment, follow status and affinity all belong to the saved character.
  for (const [id, f] of Object.entries(r.friendPartners || {})) {
    const first = S.Friend[id]?.skill_single?.[0];
    if (!first || !f || typeof f !== 'object' || Array.isArray(f)) continue;
    if (f.ws === undefined) f.ws = {};
    if (f.ws && typeof f.ws === 'object' && f.ws[0] === undefined) f.ws[0] = [first];
  }
  r.partnerSeparationVersion = 1;
  return true;
}
module.exports = { migratePartners, migrateSpouse, spouseLimit, partnerData };
