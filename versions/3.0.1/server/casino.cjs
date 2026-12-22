const {highestSkillLevel}=require('./martial-evaluation.cjs');
const crypto = require("crypto"),
  store = require("./store.cjs");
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
    chips = Number(r.curJetton) || 0;
  if (method === "ExChangeJetton") {
    const type = Number(p.changeType),
      n = Number(p.changeNum);
    if (
      ![1, 2, 3].includes(type) ||
      !Number.isSafeInteger(n) ||
      n < 1 ||
      n > 1e6
    )
      return { eRet: 0 };
    const cost = n * (type === 1 ? 10 : 10000);
    if ((type === 1 ? r.curGold : chips) < cost)
      return { eRet: type === 1 ? 2 : 3 };
    const info=exchangeInfo(r);
    if(type!==1&&info.chipTimes+n>info.chipMaxTimes)return {eRet:4};
    const saved = store.update((r) => {
      if (type === 1) {
        r.curGold -= cost;
        r.curJetton = chips + n*1000;
      } else {
        r.curJetton = chips - cost;
        r.baseValueAy[type === 2 ? 34 : 35] += n * 10000;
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
  const bet = Number(p.number),
    choice = Number(p.buyType);
  if (
    Number(p.numType) !== 3 ||
    !Number.isSafeInteger(bet) ||
    bet < 100 ||
    bet > 90000 ||
    ![1, 2].includes(choice)
  )
    return { eRet: 0 };
  if (chips < bet) return { eRet: 2 };
  const result = roll(bet, choice);
  store.update((r) => {
    r.curJetton = chips - bet + result.awardNum;
  });
  return { eRet: 1, ...result, curJetton: store.get().curJetton };
}
function adventure(method,p){
  const role=store.get(),inventory=require('./gameplay-inventory.cjs'),B=require('./config/battle-config.json').tables;
  if(method==='checkSpecial'){
    const id=Number(p.type);if(![1,9].includes(id))return null;
    if(role.weiAdventure?.id===id&&!role.weiAdventure.done)return {eRet:1,chip:[role.weiAdventure.opponent,role.weiAdventure.player]};
    const config=B.adventure_all[id];
    if(id===1&&(!(role.noticeEvent?.idArr||[]).includes(config.parameter)||!role.PlayerEquip[1108]||!(role.skillMap[7]?.[0]>=300)))return {eRet:0};
    if(id===9&&inventory.count(role,config.parameter)<1)return {eRet:0,itemID:config.parameter};
    store.update(r=>{if(id===9)inventory.change(r,config.parameter,-1);r.weiAdventure={id,player:100000,opponent:100000,done:false};});
    return {eRet:1,chip:[100000,100000]};
  }
  const game=role.weiAdventure;if(!game||game.done)return {eRet:0};
  if(method==='bringSpecialAward')return {eRet:0}; // Dice settlement grants this encounter's reward once.
  const bet=Number(p.number),choice=Number(p.buyType);
  if(!Number.isSafeInteger(bet)||bet<100||bet>10000||bet>game.player||![1,2,3].includes(choice))return {eRet:0};
  const dice=Array.from({length:3},()=>crypto.randomInt(1,7)),triple=dice.every(n=>n===dice[0]);
  const won=triple?choice===3:choice===(dice.reduce((a,b)=>a+b,0)>10?1:2);
  const gain=won?Math.min(game.opponent,bet*(choice===3?10:1)):-Math.min(game.player,bet);
  const rewardArray={};let eRet=1;
  store.update(r=>{
    const g=r.weiAdventure;g.player+=gain;g.opponent-=gain;
    if(!g.player||!g.opponent){g.done=true;eRet=g.player?3:2;if(g.player){for(const pair of B.adventure_all[g.id].winaward.split('|')){const [id,n]=pair.split(',').map(Number);if(id&&n){inventory.change(r,id,n);rewardArray[id]=n;}}}
    }
  });
  const saved=store.get().weiAdventure;
  return {eRet,wType:Number(won),diceNumArr:dice,chip:[saved.opponent,saved.player],rewardArray};
}
module.exports = { rpc, roll, exchangeInfo };
