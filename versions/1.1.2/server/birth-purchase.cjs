'use strict';
// NPC 13080, ChangeBirthModel and BetterIdConfirmUI. This is a one-time
// upgrade of the free Create choices, independent of reincarnation (cycle).
const store = require('./store.cjs');
const inventory = require('./gameplay-inventory.cjs');
const {creat_role: choices, constant} = require('./config/battle-config.json').tables;
const {drop,item} = require('./config/tables.json');
// SelectAppearanceUI.setAppearArr(type=1) also retains the current free face.
const faces = [[292,294,297,300],[293,296,298,300],[295,297,299,301],[296,298,299,301]];
const reject = message => ({eRet:0,message});

function rewards(birth) {
  if (!birth.Award.length) return {};
  const [type,id] = birth.Award, row = drop[id];
  if (type !== 1 || row?.DropType !== 1) return null;
  const result = {};
  for (const key of Object.keys(row).filter(k => /^Item\d+$/.test(k))) {
    if (row[key] === null && row['probability'+key.slice(4)] === 0) continue;
    const {id,quantity} = row[key];
    if (!item[id] || row['probability'+key.slice(4)] !== 100 || !Number.isSafeInteger(quantity) || quantity <= 0)
      return null;
    result[id] = (result[id] || 0) + quantity;
  }
  return Object.keys(result).length ? result : null;
}

function rpc(method,p = {},now = Date.now()) {
  const role = store.get(), b = role.baseValueAy, created = role.roleCreatedAt;
  if (Number(p.roleID) !== role.roleID) return reject('角色身份不匹配');
  // A login timestamp or an account registration date cannot establish the
  // creation date of an old character. Never renew the window on login.
  const sex = b[3] === 1 ? 1 : 0;
  if (role.creationVersion !== 1 || role.creationPending || !Number.isSafeInteger(created) ||
      created <= 0 || created > now || !(now-created < constant[269].Date*86400000) ||
      role.birthPurchasedAt || b[4] !== 282+4*sex || b[5] !== 301+10*sex || b[6] !== 318)
    return {eRet:2,message:'自助投胎机会已用完或已过期'};
  // The wire protocol deliberately uses different spellings on send/receive.
  if (method === 'getCreateRoleActivity')
    return {eRet:1,createTime:created,birthId:b[4],faceId:b[5],talnetId:b[6]};
  if (method !== 'resetRole') return null;
  const {birthId,faceId,talenId} = p;
  if (![birthId,faceId,talenId].every(Number.isSafeInteger)) return reject('投胎选项无效');
  const allowed = faces[birthId-279-4*sex];
  if (!allowed || (faceId !== b[5] && !allowed.includes(faceId-10*sex)) || talenId < 314 || talenId > 318)
    return reject('出身、外貌或天赋不匹配');
  const ids = [birthId,faceId,talenId];
  const cost = ids.reduce((sum,id,i) => sum + choices[id].Price - choices[b[4+i]].Price,0);
  if (!Number.isSafeInteger(cost) || cost <= 0) return reject('请选择要购买的项目');
  if (!inventory.canPay(role,{1:cost})) return reject('金条不足');
  const grants = rewards(choices[birthId]);
  if (!grants) return reject('出身奖励配置无效');
  for (const [id,n] of Object.entries(grants)) {
    const equipment = role.PlayerEquip[id];
    if ((item[id].EquipType && equipment && equipment[0] !== 1) ||
        !inventory.canHold(id,inventory.count(role,id)+n)) return reject('出身奖励超出可持有上限');
  }
  const [faceType,score] = choices[faceId].Award;
  const [type,index,points] = choices[talenId].Award;
  if ((faceId !== b[5] && (faceType !== 2 || !Number.isSafeInteger(score))) ||
      (talenId !== b[6] && (type !== 3 || ![1,2,3,4].includes(index) || !Number.isSafeInteger(points))))
    return reject('投胎属性配置无效');
  const result = store.update(next => {
    inventory.change(next,1,-cost);
    for (const [id,n] of Object.entries(grants)) inventory.change(next,id,n);
    const values = next.baseValueAy;
    values.splice(4,3,...ids);
    if (faceType === 2) values[21] += score;
    // roleAttr is a client preview. Keep earned increases and add only the
    // native talent bonus to both persisted copies of the selected attribute.
    if (type === 3) {
      values[6+index] += points;
      values[36+index] += points;
      require('./progression.cjs').updateMaxWisdom(next,{refresh:true});
    }
    next.birthPurchasedAt = now;
  });
  return {eRet:1,birthId,faceId,talnetId:talenId,maxWuxin:result.marryObj?.maxWuxin,
    ...(Object.keys(grants).length ? {rewardArray:grants} : {})};
}
module.exports = {rpc};
