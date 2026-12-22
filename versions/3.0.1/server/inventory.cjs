const {item:items} = require('./config/tables.json');
const {tables} = require('./config/battle-config.json');
const {text} = require('./config/skills-extra.json');
const {worldItems} = require('../client/rules/compatibility.js');
const {maximum} = require('../client/rules/player-resource-limits.js');
const {extras} = require('./edition.cjs');

const extra = worldItems(items, tables.rogue_item, extras);
Object.assign(items, extra);
Object.assign(tables.item, extra);
const externalTreasures = role => extras?.ownedTreasures(items, role.itemObj) ?? {};
const manageable = item => [1,2,21].includes(item?.Type);
const resources = {
  gold:{name:'金条', itemID:1, field:'curGold'},
  yuanbao:{name:'真元', itemID:9300001, psych:true},
  experience:{name:'江湖经验', itemID:4002, index:18},
  coins:{name:'银两', itemID:4001, index:35},
  potentials:{name:'潜能', itemID:4003, index:34},
};

function catalog() {
  const balances = Object.entries(resources).map(([id, row]) =>
    ({key:'resource:' + id, name:row.name, type:'资源', itemID:row.itemID}));
  const goods = Object.values(items).filter(manageable).map(item => ({
    key:'item:' + item.ID, id:item.ID, name:text[item.Name] || String(item.Name),
    type:item.rogueTreasureID ? '无量宝物' : item.EquipType ? '装备' : '物品',
  }));
  return [...balances, ...goods];
}

function validate(rows) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 500) throw Error('请选择 1 至 500 项');
  return rows.map(row => {
    if (!Number.isSafeInteger(row?.quantity) || row.quantity < 1 || row.quantity > 1_000_000_000)
      throw Error('数量须为 1 至 1000000000 的整数');
    const [kind, id] = typeof row.key === 'string' ? row.key.split(':') : [];
    if (row.key !== kind + ':' + id) throw Error('无效的物品编号');
    if (kind === 'resource' && Object.hasOwn(resources, id))
      return {...row, kind, id, itemID:resources[id].itemID};
    if (kind === 'item' && manageable(items[id]))
      return {...row, kind, id:Number(id), itemID:Number(id)};
    throw Error('物品不存在或不可管理');
  });
}

class GrantError extends Error {}
// Check the running balance in the transaction draft. Repeated attachments
// must all fit before a receipt can be committed, even across multiple rows.
function grant(role, row, fallbackLimit = Number.MAX_SAFE_INTEGER) {
  const {kind, id, itemID, quantity} = row || {};
  const resource = kind === 'resource' && Object.hasOwn(resources,id) && resources[id];
  const item = kind === 'item' && items[id];
  if (!Number.isSafeInteger(quantity) || quantity < 1 ||
      !(resource ? resource.itemID === itemID : manageable(item) && item.ID === itemID))
    throw new GrantError('奖励记录异常，已保留原数据');
  const limit = (resource && maximum[id]) || fallbackLimit;
  function credit(balance = 0) {
    if (!Number.isSafeInteger(balance) || balance < 0 || balance > limit - quantity)
      throw new GrantError('奖励超过持有上限或余额异常，请整理后再试');
    return balance + quantity;
  }
  if (resource) {
    const {psych, field, index} = resource;
    if (psych) {
      if (role.veinObj === undefined) role.veinObj = [0,{}];
      if (!Array.isArray(role.veinObj)) throw new GrantError('真元记录异常，已保留原数据');
      role.veinObj[0] = credit(role.veinObj[0]);
    } else if (field) role[field] = credit(role[field]);
    else role.baseValueAy[index] = credit(role.baseValueAy[index]);
  } else if (item.EquipType > 0) {
    const equipment = Object.hasOwn(role.PlayerEquip,id) ? role.PlayerEquip[id] : [1,0,0];
    if (!Array.isArray(equipment) || equipment[0] !== 1 || equipment[1] === undefined)
      throw new GrantError('装备 ID 冲突');
    equipment[1] = credit(equipment[1]);
    role.PlayerEquip[id] = equipment;
  } else role.itemObj[id] = credit(role.itemObj[id]);
}

module.exports = {catalog, validate, grant, GrantError, externalTreasures, resources};
