'use strict';
// LoginModel.roleAttributeInit sends 44 entries. Only the choices are inputs.
// Rebuild the remaining attributes with RoleBaseInfo's tables and native math.
const {basic_attribute: base, creat_role: choices, newguide} = require('./config/battle-config.json').tables;
const store = require('./store.cjs');
const methods = new Set(['getCRAInfo', 'CheckName', 'Create', 'OpenNovice']);
const fail = message => ({eRet:0, message});

function checkName(name, role) {
  if (typeof name !== 'string' || !/^[\u4E00-\u9FA50-9a-zA-Z]{1,12}$/.test(name) ||
      (name.length > 6 && /[\u4E00-\u9FA5]/.test(name))) return {eRet:3, message:'角色名称无效'};
  if (store.list().some(other => other.roleID !== role.roleID && other.name === name))
    return {eRet:2, message:'角色名称已被使用'};
  return {eRet:1};
}

function validPoints(points) {
  return points.length === 4 && points.every(value => Number.isInteger(value) && value >= 10) &&
    points.reduce((sum,value) => sum + value, 0) === 80;
}

function attributes(input) {
  const b = Array(48).fill(0);
  for (let i = 0; i <= 6; i++) b[i] = input[i];
  for (let i = 0; i < 4; i++) b[37+i] = b[7+i] = base[1+i].Data + input[7+i];
  // basic_attribute[9] supplies the player's entire atkBase (20) at slot 15.
  // Native UserModel and MadUtils consume it once, before other attack modifiers.
  for (let i = 5; i <= 14; i++) b[6+i] = base[i].Data;
  for (let i = 16; i <= 21; i++) b[5+i] = base[i].Data;
  const {utils} = require('./battle-runtime.cjs').init();
  const cf = require('./original.cjs').originalRequire('CFMgr');
  function derived(index, conversion, age = conversion) {
    const value = utils.AttrLv2Calculate(b[7], b[8], b[9], b[10], b[index], b[20],
      cf.getAgeStat(age), cf.getAttrlv1Conversion(conversion));
    if (!Number.isFinite(value)) throw Error('初始属性配置无效');
    return value;
  }
  b[27] = b[28] = derived(11, 'hp');
  b[29] = derived(12, 'mp');
  b[30] = derived(25, 'thirsty', 'thirst');
  b[31] = derived(24, 'hungry', 'hunger');
  b[34] = base[4003].Data;
  b[35] = base[4001].Data;
  b[47] = [];
  return b;
}

function create(role, input) {
  if (!Array.isArray(input) || input.length !== 44 || input[0] !== role.baseValueAy[0])
    return fail('建角账号或参数不匹配');
  const [,name,place,sex,birth,face,talent] = input;
  if (!role.creationPending) return fail('角色已经创建，请重新登录');
  const checked = checkName(name,role);
  if (checked.eRet !== 1) return checked;
  // The no-event branch in ChangeBirthModel and SelectAppearanceUI. No
  // purchases, premium backgrounds or bonus talents are provisioned here.
  if (place !== 0 || ![0,1].includes(sex) || birth !== [282,286][sex] ||
      face !== [301,311][sex] || talent !== 318 ||
      ![birth,face,talent].every(id => choices[id]?.Price === 0) || !validPoints(input.slice(7,11)))
    return fail('初始出身、外观或属性点无效');
  const values = attributes(input);
  store.update(next => {
    if (!next.creationPending) throw Error('角色已经创建');
    next.baseValueAy = values;
    next.skillMap = Object.fromEntries(Array.from({length:8}, (_,i) => [i+1,[1,0,1]]));
    next.WeapToSkill = {4:1,5:2,6:3,7:4,8:5,9:6,2:7,3:8};
    next.equipments = {1:null,2:null,3:null,4:null,5:null,6:null,7:null};
    next.veinObj = [0,{}];
    next.completedNoviceIDs = [];
    next.creationVersion = 1;
    next.roleCreatedAt = Date.now();
    // No historic school inventory to migrate. A first relogin must not
    // invalidate an in-progress battle by incrementing adminRevision.
    if (require('./grasp-policy.cjs').enabled())
      next.sevenSchoolRulesVersion=require('./effective-config.cjs').definitions.VERSION;
    delete next.creationPending;
  });
  require('./activities.cjs').login();
  return store.loadGame();
}

function openNovice(role, id) {
  if (role.creationVersion !== 1 || !Number.isSafeInteger(id) || !Object.hasOwn(newguide,id))
    return fail('引导编号无效');
  if (!role.completedNoviceIDs.includes(id)) {
    if (!role.finishTaskObj.some(entry => String(entry).split(',')[0] === String(id)))
      return fail('请先完成对应剧情');
    store.update(next => next.completedNoviceIDs.push(id));
  }
  return {eRet:1, noviceID:id};
}

function rpc(method, p = {}) {
  const role = store.get();
  if (p.roleID !== undefined && Number(p.roleID) !== role.roleID) return fail('角色身份不匹配');
  switch (method) {
    case 'getCRAInfo': return {eRet:2}; // Native no-event response.
    case 'CheckName':
      if (!role.creationPending) return fail('角色已经创建');
      if (p._attributeValue !== undefined && (!Array.isArray(p._attributeValue) ||
          p._attributeValue[0] !== 0 || !validPoints(p._attributeValue.slice(1))))
        return fail('请分配完初始属性点');
      return checkName(p.userName, role);
    case 'Create': return create(role,p.baseValueAy);
    case 'OpenNovice': return openNovice(role,p.noviceID);
    default: return null;
  }
}
module.exports = {handles:method => methods.has(method), rpc};
