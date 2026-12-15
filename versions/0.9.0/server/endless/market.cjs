// A saved shelf belongs to the current merchant. All paid services follow
// the same revision and transaction as ordinary purchases.
const {integer} = require('../consumable-quantity.cjs');
const {randomInt}=require('node:crypto');
const {tables:B}=require('../config/battle-config.json');
const rewards = require('./rewards.cjs');
const equipment = require('./equipment.cjs');
const {describe} = require('./treasure-suits.cjs');
const fail = message => ({eRet:0,message});
const rank = run => Math.min(25,run.bosses);
const restFee = run => 1000 + 500*rank(run);
const treasurePrice = (run,card) => card.id === rewards.forgeID ?
  12000 + 1600*rank(run) : 4000*card.star + 800*rank(run);

const yuanbaoPrice=5000;
function supply(floor) {
  const factor=1/(1+Math.max(0,floor-24)/90);
  return {yuanbao:.08+.52*factor,weapon:.12+.88*factor};
}
function stock(run, refreshes = 0, random=()=>randomInt(1e9)/1e9) {
  const equipped = [1,2].map(slot => run.role.PlayerEquip[run.role.equipments[slot]]?.[1]);
  const active = equipment.armedSkill(run.role);
  const copies = run.role.endlessBooks?.[active];
  const rates=supply(run.floor), lower=equipment.belowBest(run.role);
  const rows = rewards.shop(run.bosses,random,equipped,copies && !copies[6] ? active : undefined,run.floor)
    .filter(row=>row.kind!=='equipment' || !lower(row.id) &&
      (B.item[row.id].EquipType!==1 || random()<rates.weapon));
  const [piece] = rewards.suitChoices(run.role,run.floor,1,random);
  const card = piece || (run.bosses >= 2 && rewards.treasureCard(rewards.forgeID));
  if (card) {
    const offer = describe(card,run.role.treasure);
    rows.unshift({...offer,price:treasurePrice(run,card),remaining:1});
  }
  if (random()<rates.yuanbao) rows.push({kind:'yuanbao',name:'局内元宝',price:yuanbaoPrice,remaining:1,
    description:'可用于商人刷新。仅本局有效，每批限购一枚。'});
  if (run.bosses >= 2) {
    const eligible = equipment.inventory(run.role).filter(row => row.equipped && row.cost);
    const gear = eligible.find(row => row.slot === 1+(run.floor+refreshes)%2) || eligible[0];
    if (gear) {
      const {name,level,equipmentID,itemID,originalCost:cost} = gear;
      rows.push({kind:'smith',name:'八折代锻·'+name,level,equipmentID,itemID,remaining:1,
        price:equipment.merchantCost(cost),description:'将进店时穿戴的'+name+'强化至 +'+(level+1)+'。原价 '+cost+' 银两。'});
    }
  }
  rows.push({kind:'rest',name:'客店休整',description:'恢复全部生命、生命上限和内力。',price:restFee(run),remaining:1});
  if (refreshes < 2) rows.push({kind:'refresh',name:'换一批货',price:refreshes+1,remaining:1,
    description:'整批更换商品并补足库存，本店还可换货 '+(2-refreshes)+' 次。'});
  return rows;
}

function buy(run,offer,quantity) {
  const {role} = run;
  if (!['refresh','rest','treasure','smith','yuanbao'].includes(offer?.kind)) {
    if (offer?.kind==='equipment' && equipment.belowBest(role)(offer.id)) return fail('已有更高品质的同类装备');
    const result=rewards.buy(role,offer,quantity);
    if (result.eRet && offer.kind==='equipment') {
      const sale=rewards.autoSell(role);
      if (sale) result.message+='，'+sale.message;
    }
    return result;
  }
  if (integer(quantity) !== 1 || offer.remaining !== 1) return fail('本次只能购买一份在售商品');
  if (offer.kind === 'refresh') {
    if (![1,2].includes(offer.price) || role.endlessYuanbao < offer.price) return fail('换货元宝不足');
    run.offers = stock(run,offer.price);
    role.endlessYuanbao -= offer.price;
    return {eRet:1,message:'已更换整批商品，花费'+offer.price+'元宝'};
  }
  const base = role.baseValueAy;
  if (!Number.isSafeInteger(offer.price) || offer.price < 1 || base[35] < offer.price) return fail('局内银两不足');
  if (offer.kind === 'smith') {
    const result = equipment.enhance(role,offer.equipmentID,offer);
    if (result.eRet === 1) offer.remaining--;
    return result;
  }
  let result;
  if (offer.kind==='yuanbao') {
    if (offer.price!==yuanbaoPrice || !Number.isSafeInteger(role.endlessYuanbao+1)) return fail('局内元宝报价或余额无效');
    role.endlessYuanbao++;
    result={eRet:1,message:'获得1枚局内元宝'};
  } else if (offer.kind === 'rest') {
    if (offer.price !== restFee(run)) return fail('休整费用无效');
    const player = rewards.player(role);
    const hp = Math.floor(player.hp.finalValue), mp = Math.floor(player.mp.finalValue);
    if (base[27] >= hp && base[28] >= hp && base[29] >= mp) return fail('生命和内力已满');
    base[27] = base[28] = hp;
    base[29] = mp;
    result = {eRet:1,message:'已恢复全部生命和内力'};
  } else {
    const card = rewards.treasureCard(offer.id);
    if (!card || offer.price !== treasurePrice(run,card) ||
        (card.id === rewards.forgeID ? run.bosses < 2 : !offer.suit || !rewards.hasSuitChoice(role,run.floor,[],card.id)))
      return fail('宝物报价无效');
    result = rewards.grantTreasure(role,card.id);
    if (result.eRet !== 1) return result;
  }
  base[35] -= offer.price;
  offer.remaining--;
  return {...result,cost:offer.price};
}

module.exports = {stock,buy,supply};
