'use strict';
const crypto = require('node:crypto');
const B = require('../config/battle-config.json').tables;
const C = require('../config/constants.json');
const sky = require('./sky.cjs');
const odds = require('./odds.cjs');
const {integer}=require('../consumable-quantity.cjs');
const methods = new Set(['rogueBuyStore','rogueSellStore','rogueStoreRefresh',
  'rogueStoreTrunkEnd','rogueRobStore','rogueGoldStoreRefresh','rogueBuyGoldStore']);
const rows = Object.values(B.rogue_store);
const take = list => list.splice(crypto.randomInt(list.length),1)[0];
const fail = message => ({eRet:0,message});

// Retain the old deterministic price for non-merchant exchanges and for
// recognizing pre-migration saves. Merchant rows have lists of possible quotes.
function price(row, floor) {
  return row.price[Math.min(Math.max(0, floor - 1), row.price.length - 1)];
}
function stockPrice(row) {
  return row.price[crypto.randomInt(row.price.length)];
}
function category(row) {
  const [kind,id] = row.item;
  if (kind === 3) return B.rogue_book[id].rare - 1;
  if (kind === 1) return B.item[id].EquipType ? 4 : 3;
  throw Error('未知商人货品分类 '+row.id);
}
function eligible(run, row) {
  if (row.lvunlock && row.lvunlock>run.levelId) return false;
  const [kind,id] = row.item;
  if (kind === 2) return require('./eligibility.cjs').trialTreasure(run,B.rogue_item[id]) &&
    !(run.role.treasure[id]>0) && !(run.role.acquiredTreasures||[]).includes(id);
  if (kind === 3) return require('./skills.cjs').canLearn(run.role,B.rogue_book[id]);
  return true;
}
function pool(run) {
  return rows.filter(r=>r.type===1 && r.rate>0 && r.stage.includes(run.mapData.f) && eligible(run,r) &&
      (r.item[0]!==3 || require('./seasonal.cjs').book(B.rogue_book[r.item[1]])))
    .map(r=>[r,r.item[0]===3 ? sky.bookWeight(run.rgTXId,B.rogue_book[r.item[1]],r.rate) : r.rate]);
}
function refresh(run,gold=false) {
  const {td,f} = run.mapData;
  if (gold) {
    const candidates = rows.filter(r=>r.type===3 && eligible(run,r)), seen = new Set();
    td.gb = {};
    while (candidates.length && seen.size<6) {
      const r = take(candidates);
      if (seen.has(r.item.join(','))) continue;
      seen.add(r.item.join(','));
      td.gb[r.id] = 0;
    }
    return;
  }
  const candidates = pool(run), stock = {}, shares = odds.published.merchant[f-1];
  for (let i=0; i<10 && candidates.length; i++) {
    const row = odds.draw(candidates,shares,category);
    if (!row) break;
    // ed is [original unit price, quantity already bought]. The native
    // RogueExBuyItem shows this original quote and discounts it exactly once.
    stock[row.id] = [stockPrice(row),0];
    for (let j=candidates.length-1;j>=0;j--) {
      const other = candidates[j][0];
      if (other.item[0]===row.item[0] && other.item[1]===row.item[1]) candidates.splice(j,1);
    }
  }
  for (const row of rows) if ([4,5].includes(row.type) && row.stage.includes(f))
    stock[row.id] = [stockPrice(row),td.ed?.[row.id]?.[1] ?? 0];
  td.ed = stock;
}

function prepare(run,map) {
  const td = map?.td;
  if (!td) return false;
  const upgrading=td.shopKey===undefined;
  if (!upgrading && td.legacyRobbery!==true) {
    // A previously closed shop stays closed. Never reopen it or reroll an
    // unclaimed free shelf while resuming a run from before this change.
    if (map.ir!==1 || !Array.isArray(map.ps)) return false;
    const node=map.md?.[map.f]?.find(row=>Object.hasOwn(row,td.pId));
    const trunk=B.Rogue_trunk[node?.[td.pId]];
    if (!trunk || (trunk.type===5001 && !map.ps.includes(td.pId))) return false;
    map.ir=0;
    return true;
  }
  // Old shelves used the floor-indexed, already discounted quote. Do not
  // reroll a saved inventory, change its counts, or repair an unknown price.
  const {adjustedAmount} = require('./commerce.cjs');
  if (upgrading) for (const [id,quote] of Object.entries(td.ed||{})) {
    const row = B.rogue_store[id];
    if (row?.type!==1 || !Array.isArray(quote)) continue;
    const base = price(row,map.f);
    if (quote[0]===adjustedAmount(run.role,base,1) || (map.ir===1 && quote[0]===0)) quote[0]=base;
  }
  // 2.9.2 booked the node before the free shelf was closed. Keep that receipt
  // on the run, and restore the same unclosed shop state as a fresh victory.
  if (map.ir===1 && td.n>0 && map.ps?.includes(td.pId) &&
      map.md?.[map.f]?.some(o=>B.Rogue_trunk[o[td.pId]]?.type===5001) &&
      Object.keys(td.ed||{}).some(id=>B.rogue_store[id]?.type===1 && entry({mapData:map},B.rogue_store[id]))) {
    run.settledMerchantPoint=td.pId;
    map.ps=map.ps.filter(point=>point!==td.pId);
    td.fs=0;
    delete td.legacyRobbery;
  } else if (!upgrading) return false;
  td.shopKey = crypto.randomUUID();
  return true;
}
function entry(run,row) {
  const {td,f} = run.mapData;
  const value = td.ed?.[row?.id];
  return row?.stage.includes(f) && Array.isArray(value) && value.length===2 &&
    row.price.includes(value[0]) && Number.isSafeInteger(value[1]) && value[1]>=0 && value[1]<=row.num
    ? value : null;
}
function unsold(run) {
  return rows.filter(row=>row.type===1 && entry(run,row)?.[1]<row.num);
}
function afterRobbery(run) {
  const {td} = run.mapData, candidates = unsold(run), kept = new Set();
  while (candidates.length && kept.size<3) kept.add(take(candidates).id);
  for (const id of Object.keys(td.ed)) {
    const row = B.rogue_store[id];
    if (row?.type!==4 && !kept.has(Number(id))) delete td.ed[id];
  }
  delete run.robbery;
  run.mapData.ir=1;
  td.fs=0;
  td.shopKey=crypto.randomUUID();
}
function refreshLimit(run) {
  return C[514]+(run.role.talentMap.storeRefreshNum||0);
}
function affordable(r,amount) {
  return Number.isSafeInteger(r.curGold) && Number.isSafeInteger(amount) && amount>0 && r.curGold>=amount;
}
function buy(r,run,p,response) {
  const row = B.rogue_store[integer(p.shopId)], n=integer(p.num);
  const quote = entry(run,row);
  if (!quote || ![1,5].includes(row.type) || !Number.isSafeInteger(n) || n<1 ||
      n>row.num-quote[1] || !eligible(run,row)) return fail('商品不可用或库存不足');
  const [kind,id]=row.item, commerce=require('./commerce.cjs');
  if (row.type===5) {
    if (run.mapData.ir || kind!==4001 || !affordable(r,quote[0]*n)) return fail('无法兑换银两');
    r.curGold-=quote[0]*n;
    commerce.grant(run,1,4001,id*n,response);
  } else {
    if (![1,2,3].includes(kind) || (kind!==1 && n!==1)) return fail('无效商品数量');
    // Each order gets one discount on the original subtotal.
    const cost=run.mapData.ir===1 ? 0 : commerce.adjustedAmount(run.role,quote[0]*n,1);
    if (!Number.isSafeInteger(cost) || cost>run.role.baseValueAy[35]) return fail('银两不足');
    commerce.changeCoins(run,-cost);
    commerce.grant(run,kind,id,n,response);
  }
  quote[1]+=n;
  return response;
}
function trade(method,p,r) {
  const R = require('./state.cjs'), run=r.rogueRun, m=run.mapData, td=m.td;
  if (typeof td.shopKey!=='string' || !td.shopKey || td.shopKey!==p.localShopKey)
    return fail('货架已更新，请重新查看');
  const gold=method==='rogueGoldStoreRefresh'||method==='rogueBuyGoldStore';
  const passed=m.ps.includes(td.pId);
  if (!gold) {
    if (R.trunk(run)?.type!==5001 || !td.n || td.fs || run.robbery)
      return fail('当前无法与商人交易');
    const claim=m.ir===1 && ['rogueBuyStore','rogueSellStore'].includes(method);
    if (passed) return fail('商人已离开');
    if (m.ir===1 && !claim && method!=='rogueStoreTrunkEnd') return fail('只能领取剩余货品或离开');
  }
  const response={...R.current(run),note:{rogueCh:{}}};
  switch(method) {
    case 'rogueStoreRefresh':
    case 'rogueGoldStoreRefresh': {
      const counter=gold?'gbn':'sc', limit=gold?C[514]:refreshLimit(run);
      if (!Number.isSafeInteger(td[counter]) || td[counter]<0 || td[counter]>=limit ||
          !affordable(r,C[515])) return {eRet:9,message:'刷新次数已用尽或金条不足'};
      refresh(run,gold);
      r.curGold-=C[515];
      td[counter]++;
      return response;
    }
    case 'rogueBuyGoldStore': {
      const id=integer(p.shopId),row=B.rogue_store[id];
      if (row?.type!==3 || row.item[0]!==2 || td.gb?.[id]!==0 || integer(p.num)!==1 ||
          !eligible(run,row) || !affordable(r,price(row,m.f))) return fail('无法购买该商品');
      r.curGold-=price(row,m.f);
      td.gb[id]++;
      require('./commerce.cjs').grant(run,...row.item,1,response);
      response.rewardArray={};
      return response;
    }
    case 'rogueBuyStore': return buy(r,run,p,response);
    case 'rogueSellStore': return require('./commerce.cjs').rpc(method,p,run);
    case 'rogueRobStore':
      if (!unsold(run).length) return fail('没有可抢劫的商品');
      td.fs=1;
      td.eI=0;
      run.robbery=true;
      return response;
    case 'rogueStoreTrunkEnd':
      if (run.settledMerchantPoint===td.pId) {
        R.pass(run,response);
        delete run.settledMerchantPoint;
      } else response.rewardArray=R.complete(run,undefined,response);
      m.ir=0;
      return response;
    default: return fail('无效商店操作');
  }
}
module.exports={methods,trade,refresh,price,prepare,entry,afterRobbery,refreshLimit,category,pool};
