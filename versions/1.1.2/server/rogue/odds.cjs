'use strict';
const crypto = require('node:crypto');

// 6003730 and 6003733 are the two help buttons on the native reward and
// merchant panels. A row's weight ranks it within the displayed category.
function readOdds(text) {
  // Only the within-category star tables apply. The headline is generic;
  // category weights come from the encounter, not the help screen.
  function floors(key, labels, start) {
    const lines = text[key].split(/\r?\n/).filter(line=>line.includes('层地图'));
    return Array.from('一二三四五', (number,i) => {
      const line = lines[start+i];
      if (!line?.startsWith(number+'层地图：')) throw Error('无量概率楼层已变化 '+key);
      const result = labels.map(label=>{
        const match = line.match(new RegExp(label+'(\\d+(?:\\.\\d{1,2})?)%'));
        return match ? Math.round(Number(match[1])*100) : 0;
      });
      if (result.reduce((a,b)=>a+b,0)!==10000)
        throw Error('无量概率分类已变化 '+key+' '+number);
      return result;
    });
  }
  const books = ['3星武学','4星武学','5星武学'];
  return {
    books:floors(6003730,books,0),
    treasures:floors(6003730,['3星宝物','4星宝物','5星宝物'],5),
    merchant:floors(6003733,[...books,'道具','装备'],0)
  };
}
const published = readOdds(require('../config/skills-extra.json').text);

// rogue_item.adjust lists linked treasure IDs after its leading value. The
// client does not supply the server formula. Use that value as a single
// target weight within the existing pool, never as an extra roll.
function treasureWeights(items, suits) {
  const rules = new Map();
  for (const row of Object.values(items)) {
    if (row.adjust==='0' && !row.suit) continue;
    const [value,...links]=String(row.adjust).split('|');
    const target=Number(value);
    if (!Number.isSafeInteger(target) || target<=0 || !links.length || (row.suit && !suits[row.suit]))
      throw Error('需复核无量宝物套装权重 '+row.id);
    const peers=new Set();
    for (const link of links) {
      const [,id]=/^1,([1-9]\d*)$/.exec(link)||[];
      const peer=items[id];
      if (!peer) throw Error('需复核无量宝物关联 '+row.id);
      // 252..257 also name non-set items. Only an actual same-set member counts.
      if (row.suit && row.suit===peer.suit && row.id!==peer.id) peers.add(peer.id);
    }
    if (row.suit) rules.set(row.id,{target,peers});
  }
  // 278 and 358 refer to themselves in place of one reverse link. Require
  // evidence in at least one direction for every pair, keeping the input intact.
  for (const [id,{peers}] of rules) {
    for (const [other,rule] of rules) {
      if (id===other || items[id].suit!==items[other].suit) continue;
      if (!peers.has(other) && !rule.peers.has(id)) throw Error('缺少无量同套宝物关联 '+id+' '+other);
      peers.add(other);
    }
  }
  return (bag,row,base)=>{
    if (!(base>0)) return 0;
    const rule=rules.get(row.id);
    if (rule) for (const id of rule.peers) {
      if (Number.isSafeInteger(bag?.[id]) && bag[id]>0) return Math.max(base,rule.target);
    }
    return base;
  };
}

// A single uniform draw selects the pool, then its position in that pool.
// Rebuild after reservations or a sale. Empty pools carry no probability.
function draw(entries, shares, category, uniform = crypto.randomInt(1e9)/1e9) {
  if (!entries.length) return null;
  const groups = (shares || [1]).map(share=>({rows:[],total:0,share}));
  for (const entry of entries) {
    const [row,weight] = entry;
    if (!(weight>0)) continue;
    const group = groups[shares ? category(row) : 0];
    if (!group) throw Error('未知无量候选类别');
    group.rows.push(entry);
    group.total += weight;
  }
  const active = groups.filter(g=>g.total>0 && g.share>0);
  let position = uniform * active.reduce((n,g)=>n+g.share,0);
  for (const group of active) {
    if (position >= group.share) {
      position -= group.share;
      continue;
    }
    let inside = position * group.total / group.share;
    for (const [row,weight] of group.rows) if ((inside-=weight)<0) return row;
    return group.rows.at(-1)[0];
  }
  return null;
}
module.exports = {readOdds,published,treasureWeights,draw};

