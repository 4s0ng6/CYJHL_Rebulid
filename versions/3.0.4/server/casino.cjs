const {highestSkillLevel}=require('./martial-evaluation.cjs');
const crypto = require("crypto"),
  store = require("./store.cjs");
const inventory=require('./gameplay-inventory.cjs');
const {integer}=require('./consumable-quantity.cjs');
const fail=message=>({eRet:0,localUnsupported:true,message});
const natural=n=>Number.isSafeInteger(n)&&n>=0;
// BettingUI offers one chip denomination, multiplied by one through nine.
const validBet=n=>[100,1000,10000].some(unit=>n%unit===0 && n>=unit && n<=9*unit);
const day=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10);
function exchangeInfo(role){return {chipTimes:role.chipDay===day()?role.chipTimes||0:0,chipMaxTimes:Math.max(10,10*Math.floor(highestSkillLevel(role,100)/100))};}
// The original casino rules: three dice, big 11–18, small 3–10;
// equal dice pay ten times the bet when the chosen size wins.
function roll(
  bet,
  choice,
  dice = Array.from({ length: 3 }, () => crypto.randomInt(1, 7)),
) {
  const won = (dice.reduce((a, b) => a + b, 0) > 10 ? 1 : 2) === choice,
    triple = dice.every((n) => n === dice[0]),
    award = won ? bet * (triple ? 11 : 2) : 0;
  return { diceNumArr: dice, awardType: won ? 1 : 0, awardNum: award };
}
function rpc(method, p) {
  if(method==='checkSpecial'||method==='rollDice'||method==='bringSpecialAward')return adventure(method,p);
  if (!["ExChangeJetton", "BeginRollDice"].includes(method)) return null;
  const r = store.get(),
    chips = Object.hasOwn(r,'curJetton') ? r.curJetton : 0;
  if (!natural(chips)) return fail('筹码余额异常，已保留原数据');
  if (method === "ExChangeJetton") {
    const type = integer(p.changeType),
      n = integer(p.changeNum);
    if (
      ![1, 2, 3].includes(type) ||
      !Number.isSafeInteger(n) ||
      n < 1 ||
      n > 1e6
    )
      return { eRet: 0 };
    const cost = n * (type === 1 ? 10 : 10000);
    if (type===1 && !natural(chips+n*1000)) return fail('兑换后筹码超过上限');
    if (type===1 ? !inventory.canPay(r,{1:cost}) : chips<cost)
      return { eRet: type === 1 ? 2 : 3 };
    const info=exchangeInfo(r);
    if (Object.hasOwn(r,'chipTimes') && !natural(r.chipTimes)) return fail('筹码兑换记录异常，已保留原数据');
    if(type!==1&&info.chipTimes+n>info.chipMaxTimes)return {eRet:4};
    const reward=type===2?4003:4001;
    if (type!==1 && !inventory.canCredit(r,reward,n*10000))
      return fail((type===2?'潜能':'银两')+'剩余空间不足，未扣除筹码');
    const saved = store.update((r) => {
      if (type === 1) {
        inventory.change(r,1,-cost);
        r.curJetton = chips + n*1000;
      } else {
        r.curJetton = chips - cost;
        inventory.change(r,reward,n*10000);
        r.chipTimes = info.chipTimes+n;
        r.chipDay=day();
      }
    });
    return {
      eRet: 1,
      curGold: saved.curGold,
      curJetton: saved.curJetton,
      ...exchangeInfo(saved),
      ...(type === 2
        ? { getPotency: saved.baseValueAy[34] - r.baseValueAy[34] }
        : type === 3
          ? { getCoins: saved.baseValueAy[35] - r.baseValueAy[35] }
          : {}),
    };
  }
  const bet = integer(p.number),
    choice = integer(p.buyType);
  if (
    integer(p.numType) !== 3 ||
    !validBet(bet) ||
    ![1, 2].includes(choice)
  )
    return { eRet: 0 };
  if (chips < bet) return { eRet: 2 };
  if (!natural(chips+bet*10)) return fail('筹码不足以容纳最高奖励，未扣除筹码');
  const result = roll(bet, choice);
  store.update((r) => {
    r.curJetton = chips - bet + result.awardNum;
  });
  return { eRet: 1, ...result, curJetton: store.get().curJetton };
}
function validEncounter(row) {
  return row && [1,9].includes(row.id) && natural(row.player) && natural(row.opponent) &&
    row.player+row.opponent===200000 && row.done===(row.player===0||row.opponent===0);
}
function adventure(method,p){
  const role=store.get(),B=require('./config/battle-config.json').tables;
  if(method==='checkSpecial'){
    const id=integer(p.type);if(![1,9].includes(id))return {eRet:0};
    if (role.weiAdventure!==undefined && !validEncounter(role.weiAdventure)) return fail('奇遇记录异常，已保留原数据');
    if (role.weiAdventure && !role.weiAdventure.done && role.weiAdventure.id!==id)
      return fail('请先结束当前奇遇');
    if(role.weiAdventure?.id===id&&!role.weiAdventure.done)return {eRet:1,chip:[role.weiAdventure.opponent,role.weiAdventure.player]};
    const config=B.adventure_all[id];
    if(id===1&&(!(role.noticeEvent?.idArr||[]).includes(config.parameter)||!(inventory.balance(role,1108)>0)||!(role.skillMap[7]?.[0]>=300)))return {eRet:0};
    if(id===9&&!inventory.canPay(role,{[config.parameter]:1}))return {eRet:0,itemID:config.parameter};
    store.update(r=>{if(id===9)inventory.change(r,config.parameter,-1);r.weiAdventure={id,player:100000,opponent:100000,done:false};});
    return {eRet:1,chip:[100000,100000]};
  }
  const game=role.weiAdventure;if(!validEncounter(game)||game.done)return {eRet:0};
  if(method==='bringSpecialAward')return {eRet:0}; // Dice settlement grants this encounter's reward once.
  const bet=integer(p.number),choice=integer(p.buyType);
  if(!validBet(bet)||bet>10000||bet>game.player||![1,2,3].includes(choice))return {eRet:0};
  const dice=Array.from({length:3},()=>crypto.randomInt(1,7)),triple=dice.every(n=>n===dice[0]);
  const won=triple?choice===3:choice===(dice.reduce((a,b)=>a+b,0)>10?1:2);
  const gain=won?Math.min(game.opponent,bet*(choice===3?10:1)):-Math.min(game.player,bet);
  const rewardArray={};let eRet=1;
  if (game.opponent===gain) {
    const rewards=inventory.costs(inventory.parse(B.adventure_all[game.id].winaward));
    if (!Object.keys(rewards).length || Object.entries(rewards).some(([id,n])=>!inventory.canCredit(role,id,n)))
      return fail('奇遇奖励无法完整入账，已保留当前进度');
    Object.assign(rewardArray,rewards);
  }
  store.update(r=>{
    const g=r.weiAdventure;g.player+=gain;g.opponent-=gain;
    if(!g.player||!g.opponent){
      g.done=true;eRet=g.player?3:2;
      for (const [id,n] of Object.entries(rewardArray)) inventory.change(r,id,n);
    }
  });
  const saved=store.get().weiAdventure;
  return {eRet,wType:Number(won),diceNumArr:dice,chip:[saved.opponent,saved.player],rewardArray};
}
module.exports = { rpc, roll, exchangeInfo };
