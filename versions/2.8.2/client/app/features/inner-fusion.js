import {createFusionPage} from './inner-fusion-page.js';

// The server supplies learned hosts, trait sources, scores and the saved revision.
// An edit is previewed against the same role and revision before it can be saved.
export function createFusionEditor({S,rpc,render}) {
  let page=null;
  const identity=()=>[S.sessionGeneration,S.sessionID,S.serverID,S.roleID,S.lifeEpoch].join('/');
  const current=p=>p===page&&p.owner===identity()&&!S.logoutPending&&!S.contentBlocked;
  function close(){page=null;render(null);}
  function show(p){if(current(p))render(p);}
  function select(skillId){
    const p=page;if(!p||p.busy)return;
    p.art=p.saved.arts.find(art=>art.skillId===skillId)||p.saved.arts[0];
    p.sources=p.saved.sources;
    p.dirty=false;p.message='';show(p);
  }
  async function request(kind,ids) {
    const p=page;if(!p||!current(p)||p.busy)return;
    p.busy=true;p.message='';show(p);
    const skillId=p.art?.skillId;
    const args=kind==='read'?{}:{skillId,traitIds:ids};
    if(kind==='save')Object.assign(args,{expectedRevision:p.saved.revision,lifeEpoch:p.saved.lifeEpoch});
    try{
      const reply=await rpc(kind==='save'?'setInnerFusion':'getInnerFusion',args);
      if(!current(p))return;
      const view=reply.innerFusion;
      if(view?.enabled!==true){p.saved=null;p.art=null;p.message='服务器已关闭内功融合';return;}
      if(view.lifeEpoch!==S.lifeEpoch){p.saved=null;p.art=null;throw Error('角色轮回已变化，请重新读档');}
      if(kind==='preview'&&view.revision===p.saved.revision){
        p.art=view.arts.find(art=>art.skillId===skillId);
        p.sources=view.sources;
        if(!p.art)throw Error('内功状态已变化，请刷新');
        p.dirty=JSON.stringify(p.art.selected)!==JSON.stringify(p.saved.arts.find(art=>art.skillId===skillId)?.selected);
      }else{
        // A preview may race another device. Its candidate is not a saved view.
        if(kind==='preview'){p.needsRefresh=true;throw Error('融合配置已在其他操作中改变，请刷新');}
        p.saved=view;p.sources=view.sources;p.art=view.arts.find(art=>art.skillId===skillId)||view.arts[0];p.dirty=false;
        if(kind==='save'){
          p.message='融合方案已保存';
          if(!await S.reloadRole())p.message='融合方案已保存，请重新读档以更新角色';
        }
      }
    }catch(error){
      if(current(p)){
        p.message=error.message||'读取融合配置失败';
        // A lost write response may already have committed. Refresh first.
        if(kind==='save')p.needsRefresh=true;
      }
    }finally{
      p.busy=false;if(kind==='read'&&p.saved&&!p.message)p.needsRefresh=false;show(p);
      if(current(p)&&p.reloadPending){p.reloadPending=false;void request('read');}
    }
  }
  return {
    open(){page={owner:identity(),busy:false,dirty:false,saved:null,art:null,message:''};return request('read');},
    close,select,refresh:()=>request('read'),
    change(ids){if(page?.art&&!page.needsRefresh)return request('preview',ids);},
    save(){if(page?.dirty&&!page.needsRefresh)return request('save',page.art.selected);},
    invalidate(){if(!page)return;if(page.busy)page.reloadPending=true;else void request('read');},
    get active(){return !!page;}
  };
}

export function installInnerFusion({req,S,rpc}) {
  let owner=null, view=null;
  const editor=createFusionEditor({S,rpc,render(p){
    if(p) view?.render(p);
    else {view?.destroy();view=null;}
  }});
  const page=req('SkillSystemUI').SkillSystemUI.prototype,load=page.onLoad,disable=page.onDisable,destroy=page.onDestroy;
  function tabs(){
    if(!owner)return;
    const {btnBgs,localFusionButton:button,localFusionPositions:positions}=owner;
    button.active=S.localModules?.innerFusion===true;
    const step=button.parent.width/4;
    btnBgs.forEach((node,i)=>{node.x=button.active?(i-1.5)*step:positions[i];});
    button.x=1.5*step;
  }
  page.onLoad=function(){
    const result=load.apply(this,arguments),template=this.btnBgs[2],button=cc.instantiate(template);
    if(owner && owner!==this)editor.close();
    this.localFusionPositions=this.btnBgs.map(node=>node.x);
    this.localFusionButton=button;button.name='LocalInnerFusion';template.parent.addChild(button);
    button.getComponent(cc.Button).clickEvents=[];
    for(const name of ['Checkmark','TipIcon']){const child=button.getChildByName(name);if(child)child.active=false;}
    button.getComponentInChildren(cc.Label).string='内功融合';
    button.on('click',()=>{
      if(view || owner!==this || !button.activeInHierarchy || this.clickState || !S.ready ||
        S.logoutPending || S.contentBlocked || !S.localModules?.innerFusion) return;
      view=createFusionPage(this,editor,req('PopUpMgr').PopUpMgr);
      if(view) void editor.open();
    });
    owner=this;
    button.parent.on(cc.Node.EventType.SIZE_CHANGED,tabs,this);
    tabs();return result;
  };
  page.onDisable=function(){
    if(this===owner)editor.close();
    return disable.apply(this,arguments);
  };
  page.onDestroy=function(){
    this.localFusionButton?.parent?.off(cc.Node.EventType.SIZE_CHANGED,tabs,this);
    if(this===owner){owner=null;editor.close();}
    return destroy.apply(this,arguments);
  };
  S.onFusionPolicy=()=>{tabs();if(!S.localModules?.innerFusion)editor.close();else editor.invalidate();};
  S.refreshFusionEditor=()=>editor.invalidate();
  S.closeFusionEditor=()=>editor.close();
  S.backFusionPage=()=>view?.back();
}
