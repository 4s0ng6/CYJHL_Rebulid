export function installPlumPile({req,S,rpc,initNative}) {
  const model=req('HolidayActiveMoel').HolidayActiveModel;
  const ui=req('MeihuaPileUI').MeihuaPileUI.prototype;
  const nativeBegin=ui.onClickBeginBtn, nativeFood=ui.awardFoodScore;
  const base=req('RoleBaseInfo').RoleBaseInfo, alert=text=>req('Alert').default.show(text);
  let current=null;
  const valid=p=>cc.isValid(p.node) && p.localRole===base.roleID && p.localSession===S.sessionGeneration;
  initNative(model);
  ui.onClickBeginBtn=async function() {
    if (this.localBusy || this._gameStarted) return;
    this.localBusy=true;this.localRole=base.roleID;this.localSession=S.sessionGeneration;
    try {
      const result=await rpc('beginLocalPlumRound',{type:1,roleID:this.localRole,
        localPeriod:this.data.localPeriod,plumRevision:this.data.plumRevision});
      if (!valid(this)) return;
      this.data.plumRevision=result.plumRevision;
      this.localRound=result.roundID;this.localFoods=[0,0,0];current=this;
      nativeBegin.apply(this,arguments);
    } catch(error) {if(valid(this))alert(error.message);}
    finally {this.localBusy=false;}
  };
  ui.awardFoodScore=function(name,food) {
    if (this.localFoods && this._gameStarted && food.id>=1 && food.id<=this.localFoods.length)
      this.localFoods[food.id-1]++;
    return nativeFood.apply(this,arguments);
  };
  model.reqSmallReward=async function(type,score) {
    const page=current;
    if (!page || !valid(page) || !page.localRound || page.localBusy) return;
    page.localBusy=true;
    try {
      const result=await rpc('smallGameAward',{type:1,roleID:page.localRole,localPeriod:page.data.localPeriod,
        roundID:page.localRound,score,foods:page.localFoods.slice()},{accept:[1,2]});
      if (!valid(page)) return;
      page.localRound=null;page.numTimes=result.times;page.maxScoreVal=result.maxScore;
      page.updateNumChancesDisplay();
    } catch(error) {if(valid(page))alert(error.message);}
    finally {page.localBusy=false;}
  };
}
