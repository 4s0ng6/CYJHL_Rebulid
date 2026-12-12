const store = require('./store.cjs');
const B = require('./config/battle-config.json').tables;
const inventory = require('./gameplay-inventory.cjs');
const {artLevel}=require('./martial-evaluation.cjs');
function rpc(method,p) {
  if (!['partnerBreak','friendPartnerBreak'].includes(method)) return null;
  const role = store.get(), id = Number(p.pId), partner = role.friendPartners?.[id];
  const friend = B.Friend[id], cfg = B.Friend_attribute[friend?.content];
  if (!partner || friend.type !== 2 || !cfg) return {eRet:3};
  const caps = cfg.levellimit.split('|').map(Number), stage = partner.ln || 0;
  const current = caps[stage], next = caps[stage+1], art = artLevel(role);
  if (!next || next <= current || art < current) return {eRet:3};
  const [kind,costID,cost] = cfg.break.split('|')[stage].split(',').map(Number);
  if (kind === 1 && (role.marryObj?.cycleObj?.[0] || 0) < costID) return {eRet:2,nextLh:costID};
  if (kind === 2 && inventory.count(role,costID) < cost) return {eRet:costID === 1 ? 6 : 7};
  store.update(r => {
    if (kind === 2) inventory.change(r,costID,-cost);
    Object.assign(r.friendPartners[id],{ln:stage+1,lv:Math.min(art,next),currentLvLimit:next,nextLvLimit:caps[stage+2] || next,isBreak:caps[stage+2] > next ? 1 : 0});
  });
  return {eRet:1,friendPartnerData:{pId:id,...store.get().friendPartners[id]}};
}
module.exports = {rpc,artLevel};
