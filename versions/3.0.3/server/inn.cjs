const {drawRange} = require('../client/rules/compatibility.js');
const crypto=require('node:crypto');
const store=require('./store.cjs'),inventory=require('./gameplay-inventory.cjs');
const rules=require('./inn-rules.cjs'),{B}=rules;
const dining=require('./inn-dining.cjs');
const methods=new Set(['getInn','getInnDining','getInnProductList','getInnCookList','getInnBag','getInnCook',
  'productUnlock','productStart','productReceive','productAccelerate','dishUnlock',
  'cookUnlock','cookStart','cookReceive','cookAccelerate','tableUnlock','startEatByTable','endEatByTable','tableReceive',
  'getInnShop','innBuyShop','getInnRank','createOrderByHotVal','completeOrderByHotVal','redeemTable','startAndCloseInn']);
const unsupported=new Set(['createOrderByHotVal','completeOrderByHotVal','redeemTable','startAndCloseInn']);
const failure=(message,eRet=0)=>({eRet,localUnsupported:true,message});
const integer=value=>(typeof value==='number'||typeof value==='string')&&/^\d+$/.test(String(value))&&Number.isSafeInteger(Number(value))&&Number(value)>0;
const add=(a,b)=>{const next=(a||0)+b;if(!Number.isSafeInteger(next)||next<0)throw Error('客栈数量超出安全范围');return next;};
const eligible=role=>(role.finishTaskObj||[]).some(row=>String(row).split(',')[0]==='L1000');
function createService({now=()=>Date.now(),randomInt=(min,max)=>crypto.randomInt(min,max)}={}){
  const draw = (min,max) => drawRange(randomInt,min,max);
  function rpc(method,p={}){
    if(!methods.has(method))return null;
    const at=now(),current=rules.campaign(at);
    if(!current)return failure('当前不在客栈活动期间');
    const role=store.get();
    if(!eligible(role))return failure('需先离开平安镇才能经营客栈',4);
    if(unsupported.has(method))return failure('该客栈功能暂未开放，其他经营功能可正常使用');
    if(role.inn&&(role.inn.schemaVersion!==1||!rules.compatibleCampaign(role.inn.campaign,current)))return failure('客栈存档属于其他活动或旧结构，已保留原数据，需先适配');
    const inn=role.inn?structuredClone(role.inn):rules.initial(current,at);
    inn.campaign=current.id;
    dining.advance(inn,at,draw);
    const seconds=Math.floor(at/1000),costs=[],rewards=[];
    function charge(id,n){
      if(!Number.isSafeInteger(n)||n<0)throw Error('客栈费用配置无效');
      if(inventory.count(role,id)<n)return false;
      if(n)costs.push([id,n]);return true;
    }
    function finish(result){
      if(costs.length||rewards.length||JSON.stringify(role.inn)!==JSON.stringify(inn))store.update(r=>{
        if(!inventory.pay(r,costs))throw Error('客栈交易余额不足');
        for(const [id,n]of rewards){add(inventory.count(r,id),n);inventory.change(r,id,n);}
        r.inn=structuredClone(inn);
      });
      return structuredClone({eRet:1,...result});
    }
    const productData=id=>({[id]:rules.publicProduct(inn.productList[id])});
    const cookData=id=>({[id]:inn.cookList[id]});
    const tableData=id=>({[id]:inn.tableList[id]});
    const shopRows=()=>Object.values(B.sim_shopconfig).map(row=>[Number(row.id),row.type,row.price,row.sell_limit,inn.shopPurchased[row.id]||0,Number(row.cookbook>0&&inn.cookBook.includes(row.cookbook))]);
    if(method==='getInn'){
      const view=rules.publicState(inn);inn.newbieId=1;
      return finish({innData:view,...dining.consumeSummary(inn),...rules.business(at),localPermanent:!!current.permanent,localInnCapabilities:{orders:false,autoDining:true},localCompatibilityRules:rules.compatibilityRules()});
    }
    if(method==='getInnDining'){
      dining.consumeSummary(inn); // Foreground updates have already displayed these sales.
      return finish({tableList:inn.tableList,dishBag:inn.dishBag,gn:inn.gn,hotVal:inn.hotVal,mhv:inn.mhv,...rules.business(at)});
    }
    if(method==='getInnProductList')return finish({productList:rules.publicState(inn).productList});
    if(method==='getInnCookList')return finish({cookList:inn.cookList});
    if(method==='getInnBag')return finish({foodBag:inn.foodBag,dishBag:inn.dishBag});
    if(method==='getInnCook')return finish({unlockDish:inn.unlockDish,cookBook:inn.cookBook});
    if(method==='getInnShop')return finish({innSimShopDatas:shopRows()});
    if(method==='getInnRank'){
      const players=require('./online-social.cjs').players().filter(r=>r.inn?.schemaVersion===1&&rules.compatibleCampaign(r.inn.campaign,current));
      players.sort((a,b)=>b.inn.hotVal-a.inn.hotVal||a.roleID-b.roleID);
      return {eRet:1,innRankList:players.map(r=>[r.baseValueAy[1],r.inn.unlockDish.length,r.inn.hotVal])};
    }
    if(method==='innBuyShop'){
      if(!integer(p.shopId)||!integer(p.shopCount))return failure('商品编号或购买数量无效');
      const id=Number(p.shopId),n=Number(p.shopCount),row=B.sim_shopconfig[id],bought=inn.shopPurchased[id]||0;
      if(!row||![1,2].includes(row.type)||n>row.sell_limit-bought)return failure('商品不存在或超过本期购买上限');
      if(row.cookbook&&(inn.cookBook.includes(row.cookbook)||n!==1))return failure('已持有此食谱或购买数量无效');
      if(!charge(row.type===1?8114:1,row.price*n))return failure('购买客栈商品所需货币不足',6);
      const foodBag={};
      for(const [food,amount]of rules.pairs(row.food_bag))foodBag[food]=inn.foodBag[food]=add(inn.foodBag[food],amount*n);
      if(row.cookbook)inn.cookBook.push(row.cookbook);
      inn.shopPurchased[id]=add(bought,n);
      return finish({foodBag,cookBook:inn.cookBook,innSimShopData:{[id]:inn.shopPurchased[id]}});
    }
    if(method==='dishUnlock'){
      if(!integer(p.dishId)||!B.dishconfig[p.dishId])return failure('菜品编号无效');
      const id=Number(p.dishId),row=B.dishconfig[id];
      if(inn.unlockDish.includes(id))return finish({unlockDish:inn.unlockDish});
      if(inn.hotVal<row.unlock_pop||row.unlock_cookbook&&!inn.cookBook.includes(row.unlock_cookbook))return failure('人气或食谱条件不足');
      if(!charge(8114,row.cost))return failure('铜币不足');
      inn.unlockDish.push(id);inn.unlockDish.sort((a,b)=>a-b);
      return finish({unlockDish:inn.unlockDish});
    }
    if(method.startsWith('product')){
      if(!integer(p.productId)||!B.productconfig[p.productId])return failure('食材生产地编号无效');
      const id=Number(p.productId),cfg=B.productconfig[id];let row=inn.productList[id];
      if(method==='productUnlock'){
        if(row)return finish({productData:productData(id)});
        if(inn.hotVal<cfg.unlock_pop)return failure('人气不足，无法解锁生产地');
        const [currency,price]=cfg.unlock_price;
        if(!currency||!charge(currency,price))return failure('解锁生产地所需货币不足');
        inn.productList[id]={state:0,st:0,productTaskInfo:{}};
        return finish({productData:productData(id)});
      }
      if(!row)return failure('食材生产地尚未解锁');
      if(method==='productStart'){
        if(!integer(p.foodsNumsId)||![2,4,10].includes(Number(p.foodsNumsId)))return failure('采集时长须为2、4或10小时');
        if(row.state!==0)return failure('请先领取本次生产的食材');
        const hours=Number(p.foodsNumsId),yieldFood={};
        for(const [food,min,max]of rules.production(id,hours))yieldFood[food]=draw(min,max);
        row.state=1;row.productTaskInfo={beginTime:seconds,foodsNumsId:hours,endTime:seconds+3600*hours,yieldFood};
        return finish({productData:productData(id)});
      }
      if(method==='productAccelerate'){
        if(row.state!==1)return failure('当前没有需要加速的采集');
        if(row.st>=Number(B.constant[344].Date))return failure('今日此生产地加速次数已用完');
        if(!charge(1,cfg.speed_price))return failure('金条不足');
        row.st++;row.state=2;row.productTaskInfo.endTime=seconds;
        return finish({productData:productData(id)});
      }
      if(row.state!==2)return failure('生产尚未完成或已经领取');
      const foodBag={},showRewardFood=row.productTaskInfo.yieldFood;
      if(!showRewardFood)return failure('采集记录缺少已提交的产出，原记录已保留');
      for(const [food,amount]of Object.entries(showRewardFood))foodBag[food]=inn.foodBag[food]=add(inn.foodBag[food],amount);
      row.state=0;row.productTaskInfo={};
      return finish({productData:productData(id),foodBag,showRewardFood});
    }
    if(method.startsWith('cook')){
      if(!integer(p.cookNum)||!rules.cookBase(Number(p.cookNum)))return failure('灶台编号无效');
      const id=Number(p.cookNum),base=rules.cookBase(id);let row=inn.cookList[id];
      if(method==='cookUnlock'){
        if(row)return finish({cookData:cookData(id),foodBag:{},dishBag:{}});
        if(inn.hotVal<base.unlock_pop)return failure('人气不足，无法解锁灶台');
        if(!charge(8114,base.cost))return failure('铜币不足');
        inn.cookList[id]={state:0,exp:0,cookTaskInfo:{}};
        return finish({cookData:cookData(id),foodBag:{},dishBag:{}});
      }
      if(!row)return failure('灶台尚未解锁');
      if(method==='cookStart'){
        if(!integer(p.dishId)||!integer(p.dishNum))return failure('菜品或烹饪数量无效');
        const dish=Number(p.dishId),n=Number(p.dishNum),cfg=B.dishconfig[dish];
        if(!cfg||!inn.unlockDish.includes(dish))return failure('尚未解锁此菜品');
        if(row.state!==0)return failure('灶台正忙，请先收取已完成的菜品');
        if(n>rules.cook(id,row.exp).limit)return failure('超过当前灶台单次烹饪数量');
        const ingredients=rules.pairs(cfg.food_require),foodBag={};
        if(ingredients.some(([food,amount])=>(inn.foodBag[food]||0)<amount*n))return failure('烹饪食材不足');
        for(const [food,amount]of ingredients)foodBag[food]=inn.foodBag[food]-=amount*n;
        // Native InnKitchen.checkWorking uses cooktime * dishNum. Its displayed
        // duration does not apply the unused table time_reduce column.
        row.state=1;row.cookTaskInfo={dishId:dish,dishNum:n,beginTime:seconds,endTime:seconds+cfg.cooktime*n};
        return finish({cookData:cookData(id),foodBag,dishBag:{}});
      }
      if(method==='cookAccelerate'){
        if(row.state!==1)return failure('当前没有需要加速的烹饪');
        if(!charge(1,Number(B.constant[320].Date)))return failure('金条不足');
        row.state=2;row.cookTaskInfo.endTime=seconds;
        return finish({cookData:cookData(id),foodBag:{},dishBag:{}});
      }
      if(row.state!==2)return failure('烹饪尚未完成或已经领取');
      const task=row.cookTaskInfo,cfg=B.dishconfig[task.dishId];
      if(!cfg)return failure('原菜品配置缺失，烹饪记录已保留');
      inn.dishBag[task.dishId]=add(inn.dishBag[task.dishId],task.dishNum);
      row.exp=add(row.exp,cfg.add_exp*task.dishNum);row.state=0;row.cookTaskInfo={};
      return finish({cookData:cookData(id),foodBag:{},dishBag:{[task.dishId]:inn.dishBag[task.dishId]}});
    }
    if(method==='endEatByTable'){
      if(!Array.isArray(p.tableIds)||!p.tableIds.length||p.tableIds.length>Object.keys(B.tableconfig).length||p.tableIds.some(id=>!integer(id)))return failure('餐桌列表无效');
      const ids=p.tableIds.map(Number);if(new Set(ids).size!==ids.length)return failure('餐桌列表重复');
      if(ids.some(id=>!inn.tableList[id]))return failure('餐桌尚未解锁');
      // Completion is owned by the clock. A delayed old client/animation must
      // not settle whichever new customer happens to occupy the same table.
      return finish({tableList:inn.tableList,hotVal:inn.hotVal,mhv:inn.mhv,showPopMap:{}});
    }
    if(!integer(p.tableId)||!B.tableconfig[p.tableId])return failure('餐桌编号无效',4);
    const id=Number(p.tableId),cfg=B.tableconfig[id];let table=inn.tableList[id];
    if(method==='tableUnlock'){
      if(table)return finish({tableData:tableData(id)});
      if(inn.hotVal<cfg.unlock_pop)return failure('人气不足，无法解锁餐桌');
      if(!charge(8114,cfg.cost))return failure('铜币不足');
      inn.tableList[id]={state:0,tableTaskInfo:{},reward:{}};
      return finish({tableData:tableData(id)});
    }
    if(!table)return failure('餐桌尚未解锁',5);
    if(method==='startEatByTable'){
      const hours=rules.business(at);
      if(at<hours.tableStartTime||at>=hours.tableEndTime)return failure('客栈每日10点至22点接待客人',10);
      if(table.state!==0)return failure('此桌客人仍在用餐',6);
      if(inn.gn>=rules.level(inn.mhv).guest)return failure('今日接待人数已达当前人气等级上限',11);
      if(!dining.start(inn,id,at,draw))return failure('仓库没有可供客人点餐的食物',7);
      return finish({tableData:tableData(id),dishBag:inn.dishBag,gn:inn.gn});
    }
    if(method==='tableReceive'){
      const amount=table.reward[8114]||0;table.reward={};
      if(amount)rewards.push([8114,amount]);
      return finish({tableData:tableData(id),rewardArray:amount?{8114:amount}:{}});
    }
    return failure('客栈操作尚未实现');
  }
  return {rpc};
}
module.exports={...createService(),createService,methods,randomPolicy:rules.RANDOM_POLICY};
