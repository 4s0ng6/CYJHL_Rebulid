const crypto=require('node:crypto');
const {tables:B}=require('../config/battle-config.json');

// Original slots roll independently. Each successful slot draws without
// replacement from the enabled effects of the current difficulty.
function draw(level,trunk,roll=()=>crypto.randomInt(100)) {
  const chances=String(trunk.buff_rate).split('|').map(row=>row.split(',').map(Number))
    .find(row=>row[0]===level)?.slice(1);
  if (!chances) return [];
  const pool=Object.values(B.rogue_elite).filter(row=>row.unlock.includes(level) && !trunk.disable.includes(row.ID));
  const ids=[];
  for (const chance of chances) {
    if (roll()>=chance || !pool.length) continue;
    ids.push(pool.splice(crypto.randomInt(pool.length),1)[0].ID);
  }
  return ids;
}

function buffs(ids) {
  const player=[],enemy=[];
  for (const id of ids) for (const line of B.rogue_elite[id].sect.split('|')) {
    const [type,buff,count]=line.split(',').map(Number);
    if (type===1) enemy.push(buff);
    else if (type===2) player.push(buff);
    else if (type===3) enemy.push([buff,count]);
  }
  return {player,enemy};
}
module.exports={draw,buffs};
