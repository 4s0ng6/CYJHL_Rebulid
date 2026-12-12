const {tables:B, skillsExtra:{text}} = require('../effective-config.cjs');
const rewards = require('./rewards.cjs');

function options(trunk) {
  return trunk.trigger.split('|').map(branch => branch.split('&').map(step => step.split(',').map(Number)));
}

const requiresVictory = steps => steps.some(([op]) => op === 13);
const silverReward = (steps,n) => requiresVictory(steps) ? rewards.victorySilver(n) : n;

function available(role, steps) {
  return steps.every(([op,id,n]) => {
    if (op === 1) return (id === 4001 ? role.baseValueAy[35] : role.itemObj[id] || 0) >= n;
    if (op === 5) return role.treasure[id] > 0;
    if (op === 6) return rewards.canGrantTreasure(role,id);
    return true;
  });
}

function view(run, trunk) {
  return {
    description:text[trunk.start],
    choices:options(trunk).map((steps,index) => {
      let detail=text[trunk.choose2[index]];
      for (const [op,id,n] of steps) if (op===2 && id===4001 && requiresVictory(steps))
        detail=detail.replace('获得'+n+'两银子','获得'+silverReward(steps,n)+'两银子');
      return {index,label:text[trunk.choose[index]],detail,available:available(run.role,steps)};
    }),
  };
}

// Choosing a fight reserves the branch. Its costs and rewards are committed
// only after the original battle engine reports a win, in the same role write.
function choose(run, trunk, index) {
  const steps = options(trunk)[index];
  if (!Number.isSafeInteger(index) || index < 0 || !steps) throw Error('请选择本次奇遇中的选项');
  if (!available(run.role,steps)) throw Error('未持有所需资源或奖励已取得');
  if (requiresVictory(steps)) {
    run.eventChoice = index;
    run.phase = 'encounter';
    run.notice = '点击角色开始挑战';
  } else resolve(run,trunk,index);
}

function resolve(run, trunk, index) {
  const role = run.role, base = role.baseValueAy;
  const pages = [], messages = [];
  let awarded = false;
  const steps = options(trunk)[index];
  if (!steps) throw Error('奇遇选项不存在');
  delete run.eventChoice;
  run.phase = 'cleared';
  if (!available(role,steps)) {
    run.notice = '所选奖励已不可领取';
    return;
  }
  for (const [op,id,n] of steps) {
    if (op === 2 && id === 4001 && !Number.isSafeInteger(base[35] + silverReward(steps,n))) throw Error('局内银两超出上限');
  }
  // Draw before spending. An exhausted rarity pool cannot consume a payment.
  const drawn = new Map();
  for (const step of steps) {
    const [op,...rarities] = step;
    if (![7,9,11].includes(op)) continue;
    const page = rewards.chest(role,{valuables:op === 9 ? '2,1' : '1,1'},undefined,rarities,run.floor);
    if (!page.length) {
      run.notice = '此档奖励已全部取得';
      return;
    }
    drawn.set(step,page);
  }
  for (const step of steps) {
    const [op,id,n] = step;
    switch (op) {
      case 1:
        if (id === 4001) base[35] -= n;
        else role.itemObj[id] -= n;
        break;
      case 2:
        if (B.item[id]?.Type === 21) {
          for (let i=0; i<n; i++) messages.push('获得'+require('./equipment.cjs').grant(role,id).name);
        } else {
          if (id === 4001) {
            const silver=silverReward(steps,n);
            base[35] += silver;
            messages.push('获得'+silver+'银两');
          } else {
            const item = rewards.grantItem(role,id,n);
            if (item.eRet !== 1) throw Error(item.message);
            messages.push(item.message);
          }
        }
        awarded = true;
        break;
      case 3: base[27] = Math.max(1,Math.floor(base[27] * (1 - id/100))); break;
      case 4: base[29] = Math.max(0,Math.floor(base[29] * (1 - id/100))); break;
      case 5:
        if (--role.treasure[id] === 0) delete role.treasure[id];
        break;
      case 6:
      case 11: {
        const prize = rewards.grantTreasure(role,op === 6 ? id : drawn.get(step)[0].id);
        if (prize.eRet !== 1) throw Error(prize.message);
        messages.push(prize.message);
        awarded = true;
        break;
      }
      case 7:
      case 9:
        pages.push(drawn.get(step));
        break;
      case 12: {
        const player = rewards.player(role);
        base[27] = base[28] = Math.floor(player.hp.finalValue);
        base[29] = Math.floor(player.mp.finalValue);
        messages.push('气血和内力已恢复');
        awarded = true;
        break;
      }
      case 13:
      case 14:
        break;
      default: throw Error('未知奇遇效果');
    }
  }
  if (awarded) run.claimed++;
  run.notice = messages.join('，') || (pages.length ? '请选择奇遇奖励' : '奇遇已结束');
  if (pages.length) {
    run.chests = pages;
    run.chestBonus = {silver:0,yuanbao:0};
    run.phase = 'reward';
  }
}

module.exports = {view, choose, resolve};
