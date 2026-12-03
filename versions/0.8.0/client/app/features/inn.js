// Keep the original Cocos pages and place the local rules in their help buttons.
// Read the disclosure from the server that actually performs these draws.
import {installInnDining} from './inn-dining.js';
const installedMenus=new WeakSet(),installedGuests=new WeakSet();
export function installInn({req,S,rpc}){
  const messages=req('MessageCenter').MessageCenter,event=req('HttpConst').HttpConst.GET_INN;
  if(S.innRulesListener)messages.off(event,S.innRulesListener,S);
  S.innRulesListener=(_,data)=>{
    const rules=data?.localCompatibilityRules;
    S.innCompatibilityRules=data?.eRet===1&&rules?.version===1&&Array.isArray(rules.items)
      ?rules.items.filter(row=>['permanent','limits','production','dining','background'].includes(row?.id)&&typeof row.text==='string').map(row=>({...row}))
      :[];
    S.innCapabilities=data?.eRet===1?data.localInnCapabilities:null;
  };
  messages.on(event,S.innRulesListener,S);
  function help(textID,ids){
    const extra=(S.innCompatibilityRules||[]).filter(row=>ids.includes(row.id)).map(row=>row.text);
    req('Alert').default.show(req('LangMgr').getText(textID)+(extra.length?'\n\n'+extra.join('\n\n'):''));
  }
  req('GetIngredients').GetIngredients.prototype.onTipBtn=function(){help('202201203',['production']);};
  const menu=req('InnMainMenu').InnMainMenu.prototype;
  menu.onTipBtn=function(){help(202201202,['permanent','production','dining','background','limits']);};
  if(!installedMenus.has(menu)){
    installedMenus.add(menu);const update=menu.update;
    menu.update=function(){
      // The native page polls for an order immediately on entering. Only
      // enable that request when the server actually supports order rewards.
      if(S.innCapabilities?.orders===false){this.ordered=true;if(this.orderTime)this.orderTime.node.active=false;}
      return update.apply(this,arguments);
    };
  }
  const shop=req('BuyItemUI26').BuyItemUI26.prototype;
  if(!installedMenus.has(shop)){
    installedMenus.add(shop);
    const start=shop.start,buy=shop.onBuyClick;
    shop.start=function(){
      const result=start.apply(this,arguments);
      if(this.itemNum===0&&this.max>0&&this.total>=this.getPriceValue()){
        this.itemNum=1;
        this.numLabel.getComponent(cc.Label).string='1';
        this.totalLabel.getComponent(cc.Label).string=this.getPriceValue()+'/'+this.total;
      }
      return result;
    };
    shop.onBuyClick=function(){
      if(!Number.isSafeInteger(this.itemNum)||this.itemNum<1||this.itemNum>this.max){
        req('Alert').default.show(this.max<1?'已达商品购买上限':'余额不足，无法购买此商品');return;
      }
      return buy.apply(this,arguments);
    };
  }
  const guest=req('InnGuest').InnGuest.prototype;
  if(!installedGuests.has(guest)){
    installedGuests.add(guest);const initialize=guest.initGuest;
    guest.initGuest=function(){
      const result=initialize.apply(this,arguments);
      // InnGuest skips PlayerAvatar.onLoad, but inherited setPlayer still
      // uses its fashion node. Bind the retained prefab's original node.
      this.fashion=this.node.getChildByName('fashion1');
      return result;
    };
  }
  installInnDining({req,S,rpc});
}
