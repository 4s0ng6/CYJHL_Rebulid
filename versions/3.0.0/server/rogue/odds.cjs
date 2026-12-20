'use strict';
const crypto = require('node:crypto');

// 6003730 and 6003733 are the two help buttons on the native reward and
// merchant panels. A row's weight ranks it within the displayed category.
function readOdds(text) {
  if (!text[6003730]?.includes('武学和秘宝随出概率各50%'))
    throw Error('无量宝箱武学和秘宝分类比例需要核实');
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
module.exports = {readOdds,published,draw};

