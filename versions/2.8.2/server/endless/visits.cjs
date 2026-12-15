// Non-combat branches of the original friend, manual and smith scenes.
// Only the chosen index crosses the wire. Rebuild the quote against the
// checked revision, then draw once inside the player's write transaction.
const {pick} = require('../exploration/config.cjs');
const {bookUpgrade,maxBookStar} = require('../../client/rules/endless-cycle.js');
const rewards = require('./rewards.cjs');
const equipment = require('./equipment.cjs');
const paths = require('./paths.cjs');

function chest(page) {
  if (!page.length) throw Error('本次没有可领取的奖励');
  return {eRet:1,page,message:'请选择一件奖励'};
}
function collect(run) {
  const {role,floor}=run, limit=paths.pageSize(role);
  const upgrades=paths.available(role);
  const forge=rewards.treasureCard(rewards.forgeID);
  return [
    {label:'补齐套装',detail:'从已开放的缺件中选一件，优先可成套的宝物。',
      reason:rewards.hasSuitChoice(role,floor) ? '' : '暂无可补的缺件',
      take:()=>chest(rewards.suitChoices(role,floor,limit))},
    {label:'参悟套装',detail:'从已解锁的专属、终阶和联动中选一件。',
      reason:upgrades.length ? '' : '暂无可选进阶',
      take() {
        const page=[];
        while (upgrades.length && page.length<limit) {
          const next=pick(upgrades);
          upgrades.splice(upgrades.indexOf(next),1);
          page.push(next);
        }
        return chest(page);
      }},
    {label:forge.name,tier:forge.star,detail:'直接获得一件，已持有 '+(role.treasure[forge.id] || 0)+' 件。'+forge.description,
      take:()=>rewards.grantTreasure(role,forge.id)},
  ];
}
function study({role,floor}) {
  const choices=[];
  for (const [title,id] of [['外功',equipment.armedSkill(role)],['内功',role.WeapToSkill[3]],['轻功',role.WeapToSkill[2]]]) {
    const copies=role.endlessBooks[id], book=rewards.book(id);
    if (!copies || !book || copies[maxBookStar]) continue;
    const upgrade=bookUpgrade(copies,book.star);
    if (!upgrade) continue;
    choices.push({label:title+' · '+book.name,detail:upgrade.from+'星 → '+upgrade.to+'星，另赠一本'+upgrade.to+'星秘籍。',
      take:()=>rewards.grantBook(role,id)});
  }
  choices.push({label:'翻阅珍本',detail:'在4星、5星秘籍中任选一本。',
    take:()=>chest(rewards.chest(role,{valuables:'2,1'},undefined,[2,3],floor))});
  return choices;
}
function smith({role}) {
  const worn=equipment.inventory(role).filter(g=>g.equipped && g.originalCost);
  const choices=worn.sort((a,b)=>a.slot-b.slot).map(gear=>{
    const price=equipment.smithCost(gear.originalCost);
    return {label:'淬炼 · '+gear.name,detail:'支付'+price+'两，强化至 +'+(gear.level+1)+'（原价 '+gear.originalCost+' 两）。',
      reason:role.baseValueAy[35]<price ? '银两不足' : '',
      take:()=>equipment.enhance(role,gear.equipmentID,null,true)};
  });
  const forge=rewards.treasureCard(rewards.forgeID);
  choices.push({label:'取走玄铁刀',detail:'获得'+forge.name+'一件，可叠加。',
    take:()=>rewards.grantTreasure(role,forge.id)});
  return choices;
}
const list=[
  {trunks:[6,140],routeName:'访珍',name:'故友赠珍',options:collect,
    description:'故友把藏品一字排开。你可以挑一件缺失的宝物，也可以借已有套装参悟新招。'},
  {trunks:[7,141],routeName:'传功',name:'祖传秘籍',options:study,
    description:'少年愿与你切磋一门正在使用的武学，也可赠你一本珍藏。已到顶的武学无需再练。'},
  {trunks:[14,148],routeName:'淬炼',name:'铁匠开炉',options:smith,
    description:'欧铁匠今日开炉，穿戴中的乌金或星纹装备可按原价六折强化一次，折扣不叠加。'},
];
const byTrunk=id=>list.find(stop=>stop.trunks.includes(id));
function options(run,stop,silver) {
  const rows=stop.options(run);
  const base=run.role.baseValueAy;
  rows.push({label:'收下盘缠',detail:'获得'+silver+'两银子。',take() {
    if (!Number.isSafeInteger(base[35]+silver)) throw Error('局内银两超出上限');
    base[35]+=silver;
    return {eRet:1,message:'获得'+silver+'银两'};
  }});
  return rows.map((row,index)=>({...row,index,available:!row.reason}));
}
function view(run,stop,silver) {
  return {description:stop.description,choices:options(run,stop,silver).map(({take,...row})=>row)};
}
function choose(run,stop,silver,index) {
  const row=Number.isSafeInteger(index) && options(run,stop,silver)[index];
  if (!row) throw Error('请选择本次奇遇中的选项');
  if (!row.available) throw Error(row.reason);
  const result=row.take();
  if (result.eRet!==1) throw Error(result.message);
  run.notice=result.message;
  if (result.page) {
    run.chests=[result.page];
    run.chestBonus={silver:0,yuanbao:0};
    run.phase='reward';
  } else {
    run.claimed++;
    run.phase='cleared';
  }
}
module.exports={list,byTrunk,view,choose};
