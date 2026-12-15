const {tables:B, skillsExtra:{text}} = require('../effective-config.cjs');
const rewards = require('./rewards.cjs');
const {pageSize} = require('./paths.cjs');
const visits = require('./visits.cjs');

function options(run,trunk) {
  const branches=trunk.trigger.split('|').map(branch => branch.split('&').map(step => step.split(',').map(Number)));
  // Use the same adjusted payment for preview, eligibility and settlement.
  for (const branch of branches) for (const step of branch) {
    if (step[0]===3) step[1]=Math.round(step[1]*(run.floor>200 ? .5 : run.floor>40 ? .75 : 1));
    if (step[0]===4) step[1]=Math.round(step[1]*(run.floor>200 ? .5 : run.floor>40 ? 2/3 : 1));
  }
  return branches;
}

const requiresVictory = steps => steps.some(([op]) => op === 13);
function silverQuote(run,n,paying) {
  const percent=100 + Math.min(25,run.bosses)*(paying ? 8 : 12);
  const base=rewards.victorySilver(n,1,percent);
  if (paying || !(run.floor>40)) return base;
  const value=base+Number(BigInt(n)*BigInt(run.floor-40)/80n);
  if (!Number.isSafeInteger(value)) throw Error('奇遇银两超出上限');
  return value;
}
const isTrial = trunk => [99,104,181,182].includes(trunk.id);
const isChallenge = (trunk,index) => isTrial(trunk) && index === trunk.choose.length;

function challenge(run) {
  if (rewards.hasSuitChoice(run.role,run.floor)) return '战胜后从最多'+pageSize(run.role)+'件套装缺件中选一件';
  if (run.bosses >= 2) return '战胜后获得'+rewards.treasureCard(rewards.forgeID).name+'，可叠加';
}

function unavailable(run, steps) {
  const {role} = run;
  for (const [op,id,n] of steps) {
    if (op === 1 && id === 4001 && role.baseValueAy[35] < silverQuote(run,n,true)) return '银两不足';
    if (op === 1 && id !== 4001 && !(role.itemObj[id] >= n)) return '道具不足';
    if (op === 3 && role.baseValueAy[27] <= 1) return '生命不足';
    if (op === 4 && role.baseValueAy[29] <= 0) return '内力不足';
    if (op === 5 && !(role.treasure[id] > 0)) return '缺少所需宝物';
    if (op === 6 && !rewards.canGrantTreasure(role,id)) return '宝物已领取';
  }
}

function view(run, trunk) {
  const stop=visits.byTrunk(trunk.id);
  if (run.floor>40 && stop) return visits.view(run,stop,silverQuote(run,4500,false));
  const choices = options(run,trunk).map((steps,index) => {
    let detail = text[trunk.choose2[index]].split('（此宝物只能从试炼或天机石获得）')[0].trim();
    for (const step of steps) {
      const [op,id,n]=step;
      if ((op === 1 || op === 2) && id === 4001)
        detail = detail.replace(n+'两',silverQuote(run,n,op === 1)+'两');
      if (op === 3 || op === 4) {
        detail=detail.replace(/-\d+%/,'-'+id+'%');
      }
      if (op === 7 && ![33,167].includes(trunk.id) && steps.some(([type]) => type === 1 || type === 3) &&
          rewards.hasSuitChoice(run.role,run.floor,step.slice(1)))
        detail += '，含套装缺件';
    }
    const reason = unavailable(run,steps);
    const prize=steps.find(([op])=>op===6);
    const card=prize && rewards.treasureCard(prize[1]);
    const trial=card && requiresVictory(steps);
    const label=trial ? '挑战 · '+card.name : text[trunk.choose[index]];
    if (trial && detail.includes(card.name.slice(4))) detail=card.description;
    const leave=steps.length===1 && steps[0][0]===14;
    return {index,label,detail,available:!reason,reason,...(trial && {tier:card.star}),...(leave && {leave})};
  });
  const extra = isTrial(trunk) && challenge(run);
  if (extra) choices.unshift({index:trunk.choose.length,label:'藏珍试炼',detail:extra,available:true});
  return {description:text[trunk.start],choices};
}

// Choosing a fight reserves the branch. Its costs and rewards are committed
// only after the original battle engine reports a win, in the same role write.
function choose(run, trunk, index) {
  const stop=visits.byTrunk(trunk.id);
  if (run.floor>40 && stop) return visits.choose(run,stop,silverQuote(run,4500,false),index);
  const trial = isChallenge(trunk,index);
  const steps = trial && challenge(run) ? [[13]] : options(run,trunk)[index];
  if (!Number.isSafeInteger(index) || index < 0 || !steps) throw Error('请选择本次奇遇中的选项');
  const reason = unavailable(run,steps);
  if (reason) throw Error(reason);
  if (requiresVictory(steps)) {
    run.eventChoice = index;
    run.phase = 'encounter';
    run.notice = '';
  } else resolve(run,trunk,index);
}

function resolve(run, trunk, index, drops) {
  const role = run.role, base = role.baseValueAy;
  const pages = [], messages = [];
  let awarded = false;
  const trial = isChallenge(trunk,index);
  const steps = trial ? [[13]] : options(run,trunk)[index];
  if (!steps) throw Error('奇遇选项不存在');
  delete run.eventChoice;
  run.phase = 'cleared';
  if (trial) {
    const candidates = rewards.suitChoices(role,run.floor,pageSize(role));
    if (candidates.length) pages.push(candidates);
    else if (run.bosses >= 2) {
      const result = rewards.grantTreasure(role,rewards.forgeID);
      if (!result.eRet) throw Error(result.message);
      messages.push(result.message);
      awarded = true;
    } else throw Error('本次试炼缺少可用奖励');
  }
  if (unavailable(run,steps)) {
    run.notice = '所选奖励已不可领取';
    return;
  }
  for (const [op,id,n] of steps) {
    if (op === 2 && id === 4001 && !Number.isSafeInteger(base[35] + silverQuote(run,n,false))) throw Error('局内银两超出上限');
  }
  // Draw before spending. An exhausted rarity pool cannot consume a payment.
  const drawn = new Map();
  for (const step of steps) {
    const [op,...rarities] = step;
    if (![7,9,11].includes(op)) continue;
    const focus = op === 7 && steps.some(([type]) => type === 1 || type === 3);
    const page = rewards.chest(role,{valuables:op === 9 ? '2,1' : '1,1'},undefined,rarities,run.floor,focus);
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
        if (id === 4001) base[35] -= silverQuote(run,n,true);
        else role.itemObj[id] -= n;
        break;
      case 2:
        if (B.item[id]?.Type === 21) {
          for (let i=0; i<n; i++) {
            const gear=require('./equipment.cjs').grant(role,id);
            messages.push('获得'+gear.name);
            drops?.equipment.push(gear);
          }
          const sale=rewards.autoSell(role);
          if (drops && sale) drops.silver+=sale.silver;
        } else {
          if (id === 4001) {
            const silver=silverQuote(run,n,false);
            base[35] += silver;
            if (drops) drops.silver+=silver;
            messages.push('获得'+silver+'银两');
          } else {
            const item = rewards.grantItem(role,id,n);
            if (item.eRet !== 1) throw Error(item.message);
            drops?.items.push(item.reward);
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
