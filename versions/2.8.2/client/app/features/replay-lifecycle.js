// Bind the native one-on-one replay load to the request that selected it. The
// original event callback does not return its asynchronous loader, so a local
// event adapter owns that lifecycle while retaining the engine and panel.
const replayInstallations=new WeakMap();
export function installReplayLifecycle({req,S}) {
 const messages=req('MessageCenter').MessageCenter,event=req('HttpConst').HttpConst.RES_SUBTITLE_SEE;
 const world=req('WorldChatModel').WorldChatModel,bindings=new WeakMap();
 if(replayInstallations.has(world))return replayInstallations.get(world);
 const nativeInit=world.init;
 let nativeListeners=[],installed=true;
 const valid=binding=>installed&&binding.current();
 async function open(data,binding,logs) {
  const ui=req('UIMgr').uiMgr;
  let bs,loader,node,opened=false,loading=false;
  try{
   if(!valid(binding))return;
   const first=logs[0]?.JsonData;
   if(!first?.AttckData||!first.EnemyData||logs.length<2)throw Error('录像行动记录不完整，无法播放');
   const version=first.localArtifactRules??'original';
   const run=fn=>globalThis.MapleShengyuanArtifacts.withReplayVersion(req,version,fn);
   let actor,enemy,ap,bp;
   run(()=>{
    const utils=req('MadUtils'),a=first.AttckData,b=first.EnemyData;
    utils.parsePlayerData(a);utils.parsePlayerData(b);a.pvpType=b.pvpType=1;
    actor=utils.createPlayerBattleEntity(a);enemy=utils.createPlayerBattleEntity(b);
    bs=new(req('BattleSystem'))(first.RandSeed,actor,enemy,2);
    const partners=req('MadUtilsTS').MadUtilsTS;ap=partners.getPartner(actor);bp=partners.getPartner(enemy);
    if(ap||bp){bs.addEntityAs([actor,...(ap?[ap]:[])]);bs.addEntityBs([enemy,...(bp?[bp]:[])]);}
   });
   const scene=req('CFMgr').getItem(req('GSceneMgr').GSceneMgr.getCurSceneID(),'map').FightScene;
   const mode=req('GameSettings').default.actionMode;
   const Static=req('StaticFigResLoader').StaticFigResLoader;
   const scopedLoader=value=>{
    // Native animated loaders resume after awaits before querying these sync
    // resource collectors. Bind only this recording's loader, never a class.
    for(const name of ['findRes4Entity','findStateRes','findResForAtkID'])if(typeof value[name]==='function'){
     const original=value[name];value[name]=function(...args){return run(()=>original.apply(this,args));};
    }
    return value;
   };
   const beginLoad=fn=>{let promise;run(()=>{promise=fn();});return promise;};
   loader=scopedLoader(mode===1?new(req('AncBattleResLoader').AncBattleResLoader)():mode===2?new(req('SBattleResLoader').SBattleResLoader)():new Static());
   loading=true;ui.showNetworkUI();
   await beginLoad(()=>loader.checkPartnerRes(actor,enemy,ap,bp));
   if(!valid(binding))return;
   try{await beginLoad(()=>loader.loadBattleRes(actor,enemy,'battle/BattleReplay',scene));}
   catch(error){
    if(!valid(binding))return;
    if(mode!==1&&mode!==2)throw error;
    loader=scopedLoader(new Static());await beginLoad(()=>loader.checkPartnerRes(actor,enemy,ap,bp));
    if(!valid(binding))return;
    await beginLoad(()=>loader.loadBattleRes(actor,enemy,'battle/BattleReplay'));
   }
   // No popup, flag change or mask operation from an obsolete load may reach
   // the newly selected recording/account. The following setup is synchronous.
   if(!valid(binding))return;
   ui.hideNetworkUI();loading=false;
   data.data.logs=logs;world.pvp3DataLog={};world.battle3v3Data={randSeed:0,battleData:[]};
   run(()=>{
    node=cc.instantiate(req('BundleMgr').default.prefabs.get('battle/BattleReplay',cc.Prefab));
    const panel=node.getComponent(req('ReplayPanelMediator').ReplayPanelMediator);panel.battleResLoader=loader;
    panel.localArtifactRules=version;
    for(const name of ['start','processData','flushPlayCache']){
     const original=panel[name];panel[name]=function(...args){return run(()=>original.apply(this,args));};
    }
    req('PopUpMgr').PopUpMgr.addPopUp(node,req('LayerMgr').LayerMgr.popUpLayer);
    panel.setBattleSystem(bs);panel.setReplayData(data,first.battleType);
    panel.setFightSceneID(scene);panel.setFightTime(binding.fightTime);
    panel.battleDisplay.setFightScene(loader.createFightScene());world.btPanel=node;opened=true;
   });
  }catch(error){
   if(node)req('PopUpMgr').PopUpMgr.removePopUp(node);
   if(valid(binding))req('Alert').default.show(error.message||'录像无法播放');
  }finally{
   if(!opened)bs?.end();
   if(loading&&valid(binding))ui.hideNetworkUI();
   // Loaded assets belong to the shared native cache. Disposing an obsolete
   // loader here could release resources now used by the current replay.
  }
 }
 function receive(name,data){
  const binding=data&&bindings.get(data);
  if(!binding){for(const [callback,owner]of nativeListeners)callback.call(owner,name,data);return;}
  if(!valid(binding))return;
  let logs;
  try{logs=JSON.parse(req('lz-string').decompressFromBase64(data.data.logs));if(!Array.isArray(logs))throw Error();}
  catch{req('Alert').default.show('录像数据损坏，无法播放');return;}
  try{globalThis.MapleShengyuanArtifacts.assertReplayVersion(logs[0]?.JsonData?.localArtifactRules);}
  catch(error){req('Alert').default.show(error.message);return;}
  const first=logs[0]?.JsonData;
  if(S.localModules&&[first?.AttckData,first?.EnemyData].some(actor=>actor?.localModules?.graspModification!==S.localModules.graspModification)){
    req('Alert').default.show('录像使用的领悟规则与当前服务器设置不同，无法播放');return;
  }
  if([11,12].includes(logs[0]?.JsonData?.battleType)){
   // Three-on-three retains its original separate consumer; this service's
   // recorded matches use the one-on-one/partner format.
   for(const [callback,owner]of nativeListeners)callback.call(owner,name,data);return;
  }
  void open(data,binding,logs);
 }
 function attach(){
  const rows=[...(messages.dict.get(event)||[])];
  const fresh=rows.filter(([callback,owner])=>owner===world&&callback!==receive);
  if(fresh.length)nativeListeners=fresh.filter(([callback],index)=>fresh.findIndex(row=>row[0]===callback)===index);
  for(const [callback,owner]of rows)if(owner===world)messages.off(event,callback,owner);
  messages.on(event,receive,world);
 }
 function init(){const result=nativeInit.apply(this,arguments);attach();return result;}
 world.init=init;attach();
 const token={bind(data,current){bindings.set(data,{current,fightTime:world.fightTime});},uninstall(){
  if(!installed)return;installed=false;messages.off(event,receive,world);
  for(const [callback,owner]of nativeListeners)messages.on(event,callback,owner);
  if(world.init===init)world.init=nativeInit;
  replayInstallations.delete(world);
 }};
 replayInstallations.set(world,token);return token;
}
