const store = require('./store.cjs');
function rpc(method,p) {
  if (!['changeAutomaticFight','ChangeName'].includes(method)) return null;
  const role = store.get();
  if (method === 'changeAutomaticFight') {
    if (![0,1].includes(p.state)) return {eRet:2};
    store.update(r => {r.fightState = p.state;});
    return {eRet:1,state:p.state};
  }
  if (method !== 'ChangeName') return null;
  const name = p.newName;
  if (typeof name !== 'string' || !/^[\u4e00-\u9fa50-9a-zA-Z]{1,6}$/.test(name)) return {eRet:99};
  if (Date.now() - (role.lastRenameTime || 0) < 7*86400000) return {eRet:3};
  if (store.list().some(r => r.name === name)) return {eRet:2};
  if (!(role.itemObj[4647] > 0)) return {eRet:0,localUnsupported:true,message:'需要改名卡'};
  store.update(r => {r.baseValueAy[1] = name;r.lastRenameTime = Date.now();if (!--r.itemObj[4647]) delete r.itemObj[4647];});
  return {eRet:1};
}
module.exports = {rpc};
