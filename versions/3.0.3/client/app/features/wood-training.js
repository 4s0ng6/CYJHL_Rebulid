// Preserve native wood animation, fatigue and result handling. Only the preview
// follows the paired server's explicit five-second compatibility timeline.
import {registerBattleEnvelope} from '../core/battle-envelopes.js';
const {woodRewards, woodRule, legacyWood} = globalThis.MapleCompatibility;

export function installWoodTraining({req,S}){
  if(S.woodTrainingInstalled)return;
  S.woodTrainingInstalled=true;
  const model=req('MuzhuangModel').MuzhuangModel,messages=req('MessageCenter').MessageCenter,H=req('HttpConst').HttpConst;
  // Some captured boot paths omit this model registration.
  if (messages.dict && !messages.dict.has(H.BEGIN_WOOD_TRAINING)) model.init();
  installWoodMenu(req,S);
  registerBattleEnvelope({req,S},'wood',meta=>typeof S.localWoodID==='string'&&S.localWoodID===meta.id);
  function apply(data,reset=false){
    if(!data||!Object.hasOwn(data,'localWoodState'))return;
    const revision=data.localRevision??data.revision;
    if(!reset&&Number.isFinite(revision)&&revision<(S.woodRevision||0))return false;
    if(reset||Number.isFinite(revision))S.woodRevision=revision||0;
    const value=data.localWoodState;
    S.localWoodState=value?.version===1&&[woodRule,legacyWood].includes(value.rule)&&[1,2].includes(value.woodTier)?value:null;
    S.localWoodID=typeof data.localWoodID==='string'?data.localWoodID:S.localWoodState?.sessionID||null;
    return true;
  }
  function withTier(fn,owner,args){
    const state=S.localWoodState,cf=req('CFMgr'),get=cf.getItem;
    if(!state)return fn.apply(owner,args);
    cf.getItem=function(id,table,...rest){return get.call(this,table==='wood'?state.woodTier:id,table,...rest);};
    try{return fn.apply(owner,args);}finally{cf.getItem=get;}
  }
  const begin=model.onReqWoodTr;
  model.onReqWoodTr=function(event,data){if(data?.eRet!==0&&apply(data)===false)return;return withTier(begin,this,arguments);};
  messages.off(H.BEGIN_WOOD_TRAINING,begin,model);messages.on(H.BEGIN_WOOD_TRAINING,model.onReqWoodTr,model);
  for(const[name,key]of [['onEndWoodTr',H.END_WOOD_TRAINING],['onPauseWoodTr',H.PAUSE_WOOD_TRAINING]]){
    const original=model[name];model[name]=function(event,data){
      if(typeof S.localWoodID!=='string'||data?.localWoodID!==S.localWoodID)return;
      if(data.eRet===1&&apply({...data,localWoodID:null})===false)return;
      return original.apply(this,arguments);
    };
    messages.off(key,original,model);messages.on(key,model[name],model);
  }
  for(const[name,key]of [['reqEndWoodTr',H.END_WOOD_TRAINING],['reqPauseWoodTr',H.PAUSE_WOOD_TRAINING]]){
    const original=model[name];model[name]=function(){
      const localWoodID=S.localWoodID;
      if(typeof localWoodID!=='string'){req('Alert').default.show('请先重新读取当前打桩状态');return;}
      const http=req('NetMgr').NetMgr.http,send=http.sendRequest;
      http.sendRequest=function(method,p,...rest){return send.call(this,method,method===key?{...p,localWoodID}:p,...rest);};
      try{return original.apply(this,arguments);}finally{http.sendRequest=send;}
    };
  }
  const hang=req('HangUpModel').HangUpModel,resume=hang.onCheckIdle;
  hang.onCheckIdle=function(data){if(apply(data)===false)return;if(data?.localWoodState===null&&data.operate!==6)model.isPracticing=false;return withTier(resume,this,arguments);};
  const login=req('LoginModel').loginModel,load=login.loadGame;
  login.loadGame=function(data){apply({localWoodID:data.OnhookObj?.localWoodID||null,localWoodState:data.OnhookObj?.localWoodState||null,localRevision:data.localRevision??data.revision},true);return load.apply(this,arguments);};
  const page=req('MuzhuangIngUI').MuzhuangIngUI.prototype,start=page.start,preview=page.updatePotExp;
  page.start=function(){return withTier(start,this,arguments);};
  page.updatePotExp=function(){
    const result=preview.apply(this,arguments),state=S.localWoodState;
    if(!state||state.beginTime!==model.beginTime)return result;
    const values=woodRewards(state,(model.serverTime-model.beginTime)/1000+this.totalTime);
    this.label4.getComponent(cc.Label).string=String(values.potential);this.label5.getComponent(cc.Label).string=String(values.exp);
    const bonus=req('PartnerModel').PartnerModel.getPartnerAddrate();
    if(bonus.potN>0){
      this.label4.getComponent(cc.Label)._forceUpdateRenderData();this.label5.getComponent(cc.Label)._forceUpdateRenderData();
      this.addpotLabel.getComponent(cc.Label).string='+('+Math.floor(values.potential*bonus.potN*.01)+')';
      this.addexpLabel.getComponent(cc.Label).string='+('+Math.floor(values.exp*bonus.expN*.01)+')';
      this.addpotLabel.x=this.label4.width+10;this.addexpLabel.x=this.label5.width+10;
      this.addpotLabel.getComponent(cc.Label)._forceUpdateRenderData();this.addexpLabel.getComponent(cc.Label)._forceUpdateRenderData();
      this.pNodeAy[0].x=this.addpotLabel.x+this.addpotLabel.width+10;this.pNodeAy[1].x=this.addexpLabel.x+this.addexpLabel.width+10;
    }
    return result;
  };
  const ruleText='本服兼容规则：每满5秒，按该周期结束时月卡是否仍有效选择收益档位；到期瞬间按普通档计算。各周期累计后统一取整，木桩耐久保持开局档位。本次期限在开局记录，途中补卡不追溯改变本次收益。';
  for(const name of ['MuzhuangBeginUI','MuzhuangIngUI'])req(name)[name].prototype.onClickTisp=function(){
    const legacy=S.localWoodState?.rule===legacyWood?'\n本次为旧记录兼容结算：沿用已保存木桩档位与耐久，不推测过去的月卡期限；重新开始后使用以上规则。':'';
    req('Alert').default.show(req('LangMgr').getText(629)+'\n\n'+ruleText+legacy);
  };
}

// Both modes reuse the native wood panel. Add at most one button per installer.
function installWoodMenu(req,S) {
  const panel = req('MuzhuangBeginUI').MuzhuangBeginUI.prototype, start = panel.start;
  panel.start = function (...args) {
    const result = start.apply(this,args), original = this.btn, buttons = [original];
    function add(name, label, action) {
      const button = cc.instantiate(original);
      button.name = name;
      original.parent.addChild(button);
      button.getComponent(cc.Button).clickEvents = [];
      button.getComponentInChildren(cc.Label).string = label;
      button.off('click');
      button.on('click', action);
      buttons.push(button);
    }
    if (S.showDummyTestMenu)
      add('LocalDummyTest', '木桩测试', () => S.showDummyTestMenu(() => this.onClose()));
    const endless = S.endlessEntry?.();
    if (endless) add('LocalEndlessEntry', '无尽轮回', () => endless(this));
    if (buttons.length === 1) return result;
    const gap = 20;
    const menuWidth = original.parent.width || cc.view.getVisibleSize().width;
    const width = Math.min(original.width, Math.floor((menuWidth-2*gap)/buttons.length)-gap);
    for (const [index,node] of buttons.entries()) {
      node.width = width;
      const bg = node.getChildByName('Background');
      if (bg) bg.width = width;
      const text = node.getComponentInChildren(cc.Label);
      text.overflow = cc.Label.Overflow.SHRINK;
      text.node.width = width-16;
      const widget = node.getComponent(cc.Widget);
      widget.horizontalCenter = (index-(buttons.length-1)/2)*(width+gap);
      widget.updateAlignment();
    }
    return result;
  };
}
