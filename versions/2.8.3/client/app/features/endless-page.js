import {interactionSheet} from './endless-interactions.js';
import {setupEndlessOutwit} from './endless-battle.js';
import {createEndlessAssets} from './endless-assets.js';
import {fitRoute,linkRoute,connectRoute} from './endless-route-layout.js';
import {createEndlessShop} from './endless-shop.js';
import {setupEndlessLoot} from './endless-loot.js';
import {createPack} from './endless-pack.js';
import {createEndlessForge} from './endless-forge.js';
import {renderOpening, renderRanks, renderEvaluation} from './endless-opening.js';

const find = (node, path) => cc.find(path, node);
const base = req => req('UIComponent').UIComponent.prototype;
const valid = node => node && cc.isValid(node, true);

function element(parent, name, w, h, x = 0, y = 0) {
  const node = new cc.Node(name);
  node.setContentSize(w, h);
  node.setPosition(x, y);
  parent.addChild(node);
  return node;
}

function label(parent, name, value, w, h, x, y, size = 26, left = false) {
  const node = element(parent, name, w, h, x, y);
  const text = node.addComponent(cc.Label);
  text.fontSize = size;
  text.lineHeight = Math.ceil(size * 1.25);
  text.horizontalAlign = left ? cc.Label.HorizontalAlign.LEFT : cc.Label.HorizontalAlign.CENTER;
  text.verticalAlign = cc.Label.VerticalAlign.CENTER;
  text.overflow = cc.Label.Overflow.SHRINK;
  text.string = value;
  node.color = cc.Color.BLACK;
  node.setContentSize(w, h);
  return text;
}

function bind(node, action, enabled = true) {
  const button = node.getComponent(cc.Button) || node.addComponent(cc.Button);
  button.clickEvents = [];
  button.interactable = enabled;
  node.on('click', () => { if (button.interactable) action(); });
}

function originalSprite(target, source) {
  const original = source.getComponent(cc.Sprite);
  const sprite = target.addComponent(cc.Sprite);
  sprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;
  sprite.type = original.type;
  sprite.spriteFrame = original.spriteFrame;
}

function button(parent, template, name, title, w, x, y, action, enabled = true) {
  const node = element(parent, name, w, 58, x, y);
  originalSprite(node, template);
  label(node, 'Label', title, w - 14, 50, 0, 0, 24);
  bind(node, action, enabled);
  if (!enabled) node.opacity = 145;
  return node;
}

function topCorner(node, right) {
  const widget = node.getComponent(cc.Widget) || node.addComponent(cc.Widget);
  widget.target = null;
  widget.isAlignBottom = widget.isAlignVerticalCenter = widget.isAlignHorizontalCenter = false;
  widget.isAlignLeft = !right;
  widget.isAlignRight = right;
  widget.isAlignTop = true;
  widget.top = 22;
  if (right) { widget.isAlignRight = true; widget.right = 20; }
  else { widget.isAlignLeft = true; widget.left = 20; }
  widget.alignMode = cc.Widget.AlignMode.ON_WINDOW_RESIZE;
  widget.updateAlignment();
}

function textAt(node, path, value) {
  const item = find(node, path);
  item.active = true;
  item.getComponent(cc.Label).string = value;
}
function entrance(req, node, p) {
  const page = node.getComponent('RogueEntranceUI');
  page.prefabName = null;
  page.addEventListeners = page.removeEventListeners = page.update = () => {};
  page.onLoad = function() {
    base(req).onLoad.call(this);
    const bg = this.bg;
    for (const child of bg.children) child.active = false;
    this.setSpriteFrame(bg,'ui/rogue/entrance1');
    const composition = element(node,'EndlessEntranceArt',720,1000);
    const size = cc.view.getVisibleSize();
    composition.scale = Math.min(1,size.width/720,size.height/1220);
    const art = (name,asset,w,h,y) => {
      const surface = element(composition,name,w,h,0,y);
      surface.addComponent(cc.Sprite).sizeMode = cc.Sprite.SizeMode.CUSTOM;
      this.setSpriteFrame(surface,'ui/rogue/'+asset);
    };
    // The stage illustration has an alpha channel: its reeds and ground
    // lead into the clouds on the original entrance painting.
    art('EndlessJourney','stagePic1',708,459,35);
    art('EndlessTitlePaper','title_w',694,84,365);
    const heading = label(composition,'title','无尽轮回',450,89,0,365,56);
    heading.isBold = true;
    heading.node.color = cc.color(56,48,40);
    const run = p.state?.run, best = p.state?.bestFloor, last = p.state?.lastResult;
    const context = p.message || (run ? run.careerName+'　·　第 '+run.floor+' 层' :
      p.state?.opening ? '已保留本次开局候选' : last ? '上次探索止步第 '+last.floor+' 层' : '4星外功三选一　·　自选职业');
    label(composition,'remainTime',context,640,58,0,281,26).node.color = cc.color(51,72,73);
    art('EndlessRecordPaper','BG_title',440,59,-240);
    label(composition,'difficultyDes','最高抵达　'+(best ? '第 '+best+' 层' : '尚未探索'),420,58,0,-240,29)
      .node.color = cc.color(65,51,40);
    this.btnEnter.parent = composition;
    this.btnEnter.active = true;
    this.btnEnter.setContentSize(319,84);
    this.btnEnter.setPosition(0,-377);
    textAt(this.btnEnter,'Label',run ? '继续探索' : p.state?.opening ? '继续开局' : '开始探索');
    for (const [control,right] of [[this.btnBack,false],[this.btnDifficulty,true]]) {
      control.parent = node;
      control.active = true;
      topCorner(control,right);
    }
    const ranks = this.btnDifficulty;
    ranks.name = 'LocalEndlessRank';
    ranks.setContentSize(158,70);
    ranks.getComponent(cc.Widget).updateAlignment();
    find(ranks,'arrow').active = false;
    const caption = find(ranks,'difficulty');
    const align = caption.getComponent(cc.Widget);
    if (align) align.enabled = false;
    caption.setPosition(0,0);
    textAt(ranks,'difficulty','英雄榜');
    bind(this.btnBack,p.leave);
    bind(ranks,p.rank,!!p.state && !p.busy);
    bind(this.btnEnter,p.start,!!p.state && !p.busy);
  };
}

// Keep each layer's original map and island art when it moves from preview to playable.
function routeTheme(run,floor) {
  let seed=0;
  for (const char of run.id) seed=(seed*31+char.charCodeAt(0))>>>0;
  // The original common bundle and Android patch contain these four full
  // map textures. Map 2 has only an import record in this resource set.
  const themes=[1,3,4,5];
  return themes[(seed%themes.length+floor-1)%themes.length];
}
function setRouteArt(view,target,prefix,theme) {
  view.setSpriteFrame(target,prefix+theme,true,frame=>{
    if (!frame && theme!==1 && valid(target)) view.setSpriteFrame(target,prefix+'1');
  });
}

function route(req, node, p, run, reference, readOnly=false) {
  const advancing=p.sheet==='nextMap';
  const view = node.getComponent('RogueMapUI') || node.addComponent(req('RogueMapUI').default);
  view.prefabName = null;
  view.onDestroy = base(req).onDestroy;
  view.onLoad = function() {
    base(req).onLoad.call(this);
    this.container = find(node, 'Bg/scrollview/view/content');
    const background=find(node,'MapTable');
    setRouteArt(this,background,'ui/rogue/RogueMap',routeTheme(run,run.floor));
    find(node, 'anim').active = find(node, 'Bg/cover').active = false;
    find(node, 'itemBox').active = false;
    const bottom=find(node,'Bg/bottomBox'), box=find(bottom,'box');
    const dock=bottom.getComponent(cc.Widget);
    if (dock) dock.enabled=false;
    bottom.setAnchorPoint(.5,0);
    bottom.active=false;
    textAt(node, 'Bg/title', readOnly ? '当前地图' : advancing ? '前往第 '+(run.floor+1)+' 层' : '无尽轮回');
    find(node, 'Bg/MapCross').active = false;
    const root = this.container;
    const chains=element(root,'EndlessRouteChains',0,0);
    let chosen;
    const enter=find(box,'btn');
    enter.name='EndlessEnterNode';
    textAt(enter,'btnTitle','进入');
    for (const path of ['tip','des_0','des_1','layout/eliteLayout']) find(box,path).active=false;
    find(bottom,'spWalkTip').active=false;
    box.active=true;
    const detail=label(box,'EndlessRouteDetail','',302,104,-157,83,25,true);
    detail.enableWrapText=true;
    const hide=()=>{ chosen=null; bottom.active=false; layout(); };
    bind(enter,()=>{ if (chosen && valid(node)) p.enterNode(run,chosen.id); });
    bind(root,()=>{if (chosen) hide();});
    function select(data) {
      if (chosen===data) return hide();
      chosen=data;
      bottom.active=true;
      textAt(box,'layout/name',data.routeName);
      find(box,'point/icon').getComponent(cc.Sprite).spriteFrame=find(view.mapNodes[data.id].parent,'icon').getComponent(cc.Sprite).spriteFrame;
      detail.string=({boss:data.npcName+' · 双宝箱',elite:data.npcName+' · 宝箱',fight:data.npcName,
        chest:'宝箱',shop:'商人',event:data.name})[data.kind];
      layout();
    }
    const layers=globalThis.MapleEndlessRules.routeRows.map((key,layer)=>run[key].map(entry=>({
      entry,theme:routeTheme(run,run.floor+layer)
    })));
    for (const point of [...layers].reverse().flat()) {
      const data = point.entry;
      const pin = cc.instantiate(find(node, 'itemBox/node'));
      point.pin=pin;
      root.addChild(pin);
      const icon = find(pin, 'icon');
      const stage = find(pin, 'stageIcon1');
      stage.setPosition(0,0);
      stage.name = 'EndlessNode_' + data.id;
      this.mapNodes[data.id] = stage;
      setRouteArt(this,stage,'ui/rogue/RoguePoint',point.theme);
      this.setSpriteFrame(icon, 'ui/rogue/stageIcon' + data.icon);
      const light=find(pin,'light');
      Object.assign(point,{stage,icon,arrow:light,arrowY:light.y});
      const reachable=advancing ? run.selected.next.includes(data.id) : data.reachable;
      light.active = reachable;
      if (reachable) cc.tween(light).by(.8,{y:10}).by(.8,{y:-10}).union().repeatForever().start();
      const current=run.selected?.id===data.id;
      const smoke=find(pin,'eliteSmokeNode');
      const ids=data.emotionIDs || [];
      smoke.active=!!ids.length;
      if (ids.length) {
        // Use the map's own emotion sprites. On a short route the arrow
        // sits just above the type icon, so put the row on the island lip.
        const sample=find(smoke,'pic');
        smoke.getComponent(cc.Layout).enabled=false;
        smoke.setAnchorPoint(.5,.5);
        smoke.setPosition(0,8);
        const step=Math.min(46,156/ids.length);
        for (const [i,id] of ids.entries()) {
          const effect=req('CFMgr').getItem(id,'rogue_elite');
          const pic=cc.instantiate(sample);
          pic.setAnchorPoint(.5,.5);
          pic.setPosition((i-(ids.length-1)/2)*step,0);
          pic.getComponent(cc.Sprite).sizeMode=cc.Sprite.SizeMode.CUSTOM;
          pic.setContentSize(50,50);
          pic.scale=step/50;
          this.setSpriteFrame(pic,'ui/rogue/'+effect.icon);
          smoke.addChild(pic);
          // Basic and enhanced emotions share a texture in the original.
          if (data.emotions[i].endsWith('+')) {
            const plus=label(pic,'Enhanced','+',26,28,17,14,24);
            plus.isBold=true;
            plus.node.color=cc.Color.WHITE;
            plus.node.addComponent(cc.LabelOutline).color=cc.Color.BLACK;
          }
        }
        sample.active=false;
      }
      pin.opacity = reachable || current ? 255 : 198;
      if (advancing && current) bind(stage,hide);
      else if (!readOnly && reachable) bind(stage, () => select(data));
      else if (stage.getComponent(cc.Button)) stage.getComponent(cc.Button).interactable=false;
    }
    const links=linkRoute(layers);
    const layout=() => {
      const size=cc.view.getVisibleSize(), overlay=node.parent;
      const origin=bottom.parent.convertToNodeSpaceAR(overlay.convertToWorldSpaceAR(cc.v2(0,-size.height/2)));
      bottom.setPosition(origin.x,origin.y);
      bottom.scale=Math.min(1,(size.width-4)/720);
      if (background.width && background.height)
        background.scale=Math.max(size.width/background.width,size.height/background.height);
      const title=find(node,'Bg/title');
      const bottomY=-size.height/2+(chosen ? box.height*bottom.scale : 0);
      const titleBottom=overlay.convertToNodeSpaceAR(title.convertToWorldSpaceAR(cc.v2(0,-title.height*title.anchorY))).y;
      const topY=Math.min(size.height/2,titleBottom);
      const scale=fitRoute(layers,reference,root,overlay,size.width,bottomY,topY);
      for (const link of links) connectRoute(this,chains,link,scale);
    };
    const overlay=node.parent, resize=()=>{ this.unschedule(layout); this.scheduleOnce(layout,0); };
    overlay.on(cc.Node.EventType.SIZE_CHANGED,resize,this);
    background.on(cc.Node.EventType.SIZE_CHANGED,resize,this);
    for (const {stage,icon} of layers.flat()) {
      stage.on(cc.Node.EventType.SIZE_CHANGED,resize,this);
      icon.on(cc.Node.EventType.SIZE_CHANGED,resize,this);
    }
    this.onDestroy=function() { overlay.off(cc.Node.EventType.SIZE_CHANGED,resize,this); base(req).onDestroy.call(this); };
    layout();
    resize();
  };
  view.start = () => {};
}

function tray(req,root,p,ui,run,prefab) {
  const data=interactionSheet(p,run);
  const node=cc.instantiate(prefab), view=node.getComponent('RogueCrossStartUI');
  view.prefabName=null;
  view.addEventListeners=view.removeEventListeners=()=>{};
  view.onDestroy=base(req).onDestroy;
  view.onLoad=function() {
    base(req).onLoad.call(this);
    const panel=find(node,'bg'), size=cc.view.getVisibleSize();
    const w=Math.min(600,size.width-48), h=size.height;
    textAt(panel,'title',data.title);
    bind(this.btnBack,p.back);
    const npc=req('CFMgr').getItem(run.selected.npcID,'npc');
    // The event illustration is the selected NPC over the dimmed scene.
    find(node,'black').opacity=236;
    this.setSpriteFrame(this.npcPic,'npcs/'+npc.ModelID,true,null,req('BundleMgr').default.colorBd);
    // Keep the original back control and two-part Tianji buttons.
    const artHeight=Math.min(400,h*(data.rows.length>3 ? .19 : .25));
    this.pic.getComponent(cc.Widget).enabled=false;
    this.pic.scale=artHeight/467;
    this.npcPic.scale=1.34;
    this.pic.setPosition(0,h/2-106-artHeight/2);
    const top=h/2-114-artHeight, bottom=-h/2+108;
    // Scroll the full story independently. Even a long dialogue must
    // leave the first choices visible without any extra button press.
    this.layout.active=false;
    const storyBox=element(panel,'EndlessStoryText',w,0,0,top);
    storyBox.anchorY=1;
    const story=label(storyBox,'Description',data.description,w-16,40,0,0,24,true);
    story.overflow=cc.Label.Overflow.RESIZE_HEIGHT;
    story.enableWrapText=true;
    story._forceUpdateRenderData();
    story.node.color=cc.color(252,245,227);
    story.node.anchorY=1;
    const lines=Math.max(1,Math.floor((top-bottom)*.22/story.lineHeight));
    storyBox.height=Math.min(story.node.height,lines*story.lineHeight+4);
    if (story.node.height>storyBox.height) {
      storyBox.addComponent(cc.Mask);
      const scroll=storyBox.addComponent(cc.ScrollView);
      scroll.horizontal=false;
      scroll.content=story.node;
    }
    const listTop=top-storyBox.height-20;
    const viewport=element(panel,'EndlessChoices',w,listTop-bottom,0,listTop);
    viewport.anchorY=1;
    viewport.addComponent(cc.Mask);
    const content=element(viewport,'Content',w,viewport.height);
    content.anchorY=1;
    const list=viewport.addComponent(cc.ScrollView);
    list.horizontal=false;
    list.elastic=false;
    list.content=content;
    const actions=[];
    for (const line of data.rows) {
      const hit=cc.instantiate(this.item);
      hit.name=line.id;
      hit.active=true;
      content.addChild(hit);
      // Native rich text assumes a short fixed description. Grow the
      // sliced frame for longer effects and disabled-choice reasons.
      const frame=find(hit,'Sprite'), ribbon=find(hit,'New Sprite');
      const title=find(hit,'title'), body=find(hit,'content');
      title.active=body.active=false;
      const name=label(hit,'Label',line.text,ribbon.width-36,46,ribbon.x,0,29);
      name.node.color=title.color;
      name.enableWrapText=false;
      const detail=label(hit,'Detail',[line.detail,line.reason].filter(Boolean).join('\n'),frame.width-56,40,frame.x,0,23,true);
      detail.overflow=cc.Label.Overflow.RESIZE_HEIGHT;
      detail.enableWrapText=true;
      detail._forceUpdateRenderData();
      if (!line.enabled) detail.node.color=cc.color(126,45,27);
      frame.height=Math.max(95,detail.node.height+46);
      hit.height=frame.height+34;
      frame.y=-17;
      ribbon.y=name.node.y=hit.height/2-25;
      detail.node.y=frame.y-7;
      hit.scale=Math.min(1,w/hit.width);
      bind(hit,()=>{
        if (valid(node) && p.state.run===run && !p.busy) line.action();
      },line.enabled && !p.busy);
      if (!line.enabled) hit.opacity=172;
      actions.push(hit);
    }
    let offset=4;
    for (const hit of actions) {
      const height=hit.height*hit.scaleY;
      hit.y=-offset-height/2;
      offset+=height+14;
    }
    content.height=Math.max(viewport.height,offset);
    const footer=data.footer;
    button(panel,ui.button,footer.id,footer.text,192,0,-h/2+61,footer.action,!p.busy);
  };
  node.addComponent(cc.BlockInputEvents);
  root.addChild(node);
  node.setPosition(0,0);
}

const mapButtonPath = 'UINode/upperContainer/HomeButton';
const buttons = {
  'UINode/upperContainer/leftRogue/button':'LocalEndlessExit',
  'UINode/downContainer/btnRogueBag':'LocalEndlessPack',
  'UINode/downContainer/RuningButton':'EndlessSprint',
  'UINode/downContainer/ChatButton':'EndlessChat',
  'UINode/downContainer/NetworkButton':'EndlessNetwork'
};

function createHudTemplate(req,homePrefab) {
  // Keep the native safe area and widget parents when pruning the scene HUD.
  const hudTemplate = cc.instantiate(homePrefab);
  const originalSlot=find(hudTemplate,'UINode/downContainer/RoleButton');
  const bag=find(hudTemplate,'UINode/downContainer/btnRogueBag');
  const bagWidget=bag.getComponent(cc.Widget), slotWidget=originalSlot.getComponent(cc.Widget);
  bagWidget.left=slotWidget.left;
  bagWidget.bottom=slotWidget.bottom;
  bag.setPosition(originalSlot.position);
  for (const text of bag.getComponentsInChildren(cc.Label))
    if (text.string==='#6001910' || text.string==='6001910') text.string=req('LangMgr').getText(6001910);
  const paths = [...Object.keys(buttons),mapButtonPath];
  function retain(parent, prefix='') {
    for (const child of [...parent.children]) {
      const path=prefix+child.name;
      if (buttons[path] || path === mapButtonPath) {
        child.active=true;
        for (const text of child.getComponentsInChildren(cc.Label))
          if (/^#\d+$/.test(text.string)) text.string=req('LangMgr').getText(text.string.slice(1));
        const tip=child.getChildByName('TipIcon');
        if (tip) tip.active=false;
      } else if (paths.some(p => p.startsWith(path+'/'))) {
        child.active=true;
        retain(child,path+'/');
      } else { child.removeFromParent(); child.destroy(); }
    }
  }
  retain(hudTemplate);
  return hudTemplate;
}

export function createEndlessPage(req) {
  const assets = createEndlessAssets(req('BundleMgr').default.prefabs);
  const prefabs = assets.prefabs;
  let root, key, pack, shop, forge, exitDialog, hudTemplate, template, ui, inputCover;
  let generation = 0;
  function clearInputCover() {
    if (valid(inputCover)) { inputCover.removeFromParent(); inputCover.destroy(); }
    inputCover = null;
  }
  function closeExitDialog() {
    if (!valid(exitDialog)) return false;
    req('PopUpMgr').PopUpMgr.removePopUp(exitDialog);
    exitDialog = null;
    return true;
  }
  function openExitDialog(p, confirmEnd = false) {
    if (valid(exitDialog)) return;
    const node = exitDialog = cc.instantiate(prefabs.Alert);
    node.name = confirmEnd ? 'EndlessEndConfirm' : 'EndlessExitMenu';
    const {PopUpMgr,Modal} = req('PopUpMgr');
    PopUpMgr.addPopUp(node,req('LayerMgr').LayerMgr.topLayer,Modal.Translucent,true,false,() => {
      if (exitDialog === node) exitDialog = null;
    });
    const alert = node.addComponent('AlertScript');
    alert.setTitle('退出无尽轮回');
    alert.setContent(confirmEnd ? '结束后将结算本次探索，无法继续本局。' : '暂时退出可从住宅木桩继续本次探索。');
    const choices = confirmEnd ? ['返回','确认结束'] : ['暂时退出','结束探索'];
    alert.setBtns(choices.map((name,flag) => ({name,flag})),flag => {
      if (exitDialog !== node) return;
      exitDialog = null;
      if (confirmEnd) {
        if (flag === 1) p.act('end');
        else openExitDialog(p);
      } else if (flag === 0) p.leave();
      else openExitDialog(p,true);
    });
    for (const widget of node.getComponentsInChildren(cc.Widget)) {
      if (widget.enabledInHierarchy) widget.updateAlignment();
    }
  }
  function reset() {
    clearInputCover();
    closeExitDialog();
    pack?.destroy();
    forge?.closeDialog();
    pack=null;
    shop=null;
    forge=null;
    if (valid(root)) { root.removeFromParent(); root.destroy(); }
    root = null;
  }
  return {
    async render(p) {
      const run = p.state?.run;
      const id = [p.screen, p.sheet, p.bookID, p.state?.revision, p.message, p.busy, p.loading, p.ranks?.length,p.showTravel].join('/');
      const stamp = ++generation;
      if (id === key) { clearInputCover(); return; }
      if (p.loading || (p.screen === 'run' && run?.phase === 'battle' && !p.needsRefresh)) {
        key = id;
        reset();
        return;
      }
      try {
        const loading = assets.prepare(p);
        if (loading) {
          if (!valid(inputCover)) {
            const size = cc.view.getVisibleSize();
            inputCover = element(req('LayerMgr').LayerMgr.popUpLayer,'EndlessLoading',size.width,size.height);
            inputCover.addComponent(cc.BlockInputEvents);
          }
          await loading;
        }
      } catch (error) {
        if (stamp === generation) { clearInputCover(); throw error; }
      }
      if (stamp !== generation) return;
      key = id;
      reset();
      if (prefabs.RogueMapUI && !template) {
        template = cc.instantiate(prefabs.RogueMapUI);
        ui = {button:find(template,'Bg/bottomBox/box/btn')};
      }
      const size = cc.view.getVisibleSize();
      root = new cc.Node('EndlessSceneControls');
      root.setContentSize(size.width,size.height);
      const bounds = root.addComponent(cc.Widget);
      bounds.isAlignLeft = bounds.isAlignRight = bounds.isAlignTop = bounds.isAlignBottom = true;
      bounds.left = bounds.right = bounds.top = bounds.bottom = 0;
      bounds.alignMode = cc.Widget.AlignMode.ON_WINDOW_RESIZE;
      const viewingRoute = p.sheet === 'mapPreview' || p.sheet==='nextMap';
      const showingRoute = p.screen === 'run' && (run?.phase === 'map' || viewingRoute);
      if (p.screen === 'opening') renderOpening(req,root,p,prefabs.RogueSelectInitUI);
      else if (p.screen === 'evaluation') renderEvaluation(req,root,p,prefabs.RogueEvaluationUI);
      else if ((p.screen === 'entry' && !p.sheet) || showingRoute) {
        root.addComponent(cc.BlockInputEvents);
        const panel = cc.instantiate(showingRoute ? prefabs.RogueMapUI : prefabs.RogueEntranceUI);
        if (showingRoute) route(req,panel,p,run,prefabs.floor1_1.data,p.sheet==='mapPreview');
        else entrance(req,panel,p);
        root.addChild(panel);
        panel.setPosition(0,0);
        if (p.sheet && !viewingRoute) panel.active = false;
      } else if (run && !p.sheet) {
        if (p.showTravel && run.phase !== 'battle') {
          const target=run.phase==='cleared' ? '出口' : run.phase==='reward' ? '奖励' :
            ['fight','elite','boss'].includes(run.selected.kind) ? run.selected.npcName : run.selected.routeName;
          button(root,ui.button,'EndlessFindEncounter','前往'+target,220,0,-size.height/2+100,p.findEncounter,!p.busy);
        }
      }
      if (p.screen === 'run' && run && (!p.sheet || viewingRoute)) {
        if (!hudTemplate) hudTemplate = createHudTemplate(req,prefabs.HomeMainUI);
        const hud=cc.instantiate(hudTemplate);
        const floor=find(hud,mapButtonPath);
        floor.name='EndlessFloorMap';
        find(floor,'Background/Label').getComponent(cc.Label).string='第 '+run.floor+' 层';
        bind(floor,viewingRoute ? p.back : p.showMap,!p.busy);
        for (const [path,name] of Object.entries(buttons)) {
          const control=find(hud,path);
          control.name=name;
          if (viewingRoute) { control.active=false; continue; }
          if (showingRoute && name!=='LocalEndlessExit') { control.active=false; continue; }
          if (name==='LocalEndlessExit') bind(control,p.exit);
          if (name==='LocalEndlessPack') bind(control,p.pack);
          if (name==='EndlessSprint') {
            const toggle=control.getComponent(cc.Toggle);
            const gray=find(control,'Mask/gray').getComponent(cc.Sprite);
            const mana=Number(run.movement?.mp ?? run.playerData?.info?.baseValueAy?.[29]);
            const maximum=Number(run.movement?.maxMp);
            // HomeMainUI normally updates this radial mask every frame. Its
            // private HUD clone has no HomeMainUI component to do that work.
            gray.fillRange=Number.isFinite(mana) && Number.isFinite(maximum) && maximum>0
              ? Math.max(0,Math.min(1,1-mana/maximum)) : mana<=0 ? 1 : 0;
            const skill=Number(run.playerData?.WeapToSkill?.[2]);
            const learned=skill && skill!==7 && Number(run.playerData?.skillMap?.[skill]?.[0])>0;
            let hintText=mana<=0 ? '内力不足' : '';
            if (!learned) {
              const hasLearned=Object.entries(run.playerData?.skillMap || {}).some(([id,entry]) => {
                if (Number(id)===7 || !(entry?.[0]>0)) return false;
                const art=req('CFMgr').getItem(id,'skill');
                return art?.Type===2 && art.Type1===2;
              });
              hintText=hasLearned ? '未装备轻功' : '未学轻功';
            }
            if (hintText) {
              const hint=new cc.Node('EndlessSprintHint');
              const text=hint.addComponent(cc.Label);
              text.string=hintText;
              text.fontSize=24;
              text.lineHeight=27;
              hint.color=cc.Color.WHITE;
              const outline=hint.addComponent(cc.LabelOutline);
              outline.color=cc.Color.BLACK;
              outline.width=2;
              hint.setPosition(0,76);
              control.addChild(hint);
            }
            toggle.isChecked=!!p.endlessSprint;
            toggle.clickEvents=[];
            toggle.checkEvents=[];
            control.on('toggle',()=>{ p.toggleSprint(); toggle.isChecked=!!p.endlessSprint; });
          }
          if (name==='EndlessChat') bind(control,() => {
            req('MessageCenter').MessageCenter.dispatch(req('EvName').EvName.STOP_PLAYER);
            req('WorldChatModel').WorldChatModel.openChatUI();
          });
          if (name==='EndlessNetwork') bind(control,async () => {
            if (req('CrossServiceModel').CrossServiceModel.isEnterCrossServer() || p.openingNetwork) return;
            req('MessageCenter').MessageCenter.dispatch(req('EvName').EvName.STOP_PLAYER);
            p.openingNetwork=true;
            try {
              const bundles=req('BundleMgr').default;
              const asset=await bundles.loadFrom(bundles.prefabs,'comUI/ComBgUI',cc.Prefab);
              if (!valid(control) || !control.activeInHierarchy) return;
              const panel=cc.instantiate(asset), network=panel.addComponent('NetworkUI');
              panel.endlessTravelSettings=p;
              p.networkPanel=panel;
              const destroy=network.onDestroy;
              network.onDestroy=function() {
                destroy.call(this);
                if (p.networkPanel===panel) p.networkPanel=null;
                p.redrawTravel();
              };
              network.showRogue();
              req('PopUpMgr').PopUpMgr.addPopUp(panel,req('LayerMgr').LayerMgr.popUpLayer);
            } finally { p.openingNetwork=false; }
          });
        }
        root.addChild(hud);
        hud.setPosition(0,0);
      }
      if (viewingRoute) {
        topCorner(button(root,ui.button,'EndlessCloseMap','返回',116,0,0,p.back),false);
      } else if (p.sheet === 'rank') renderRanks(req,root,p,prefabs.RogueGloryList);
      else if (p.sheet === 'pack') {
        pack=createPack(req,p,root,prefabs);
      } else if (p.sheet === 'forge') {
        forge=createEndlessForge(req,p,root,prefabs.RogueUpgradeUI,prefabs.RogueSelectUI);
      } else if (p.sheet === 'shop') {
        shop=createEndlessShop(req,p,root,prefabs.RogueExchangeUI,prefabs.RogueBuyUI);
      } else if (p.sheet === 'outwit') {
        const panel=cc.instantiate(prefabs.RogueOutwitUI);
        setupEndlessOutwit(req,panel,p,run);
        root.addChild(panel);
      } else if (p.sheet === 'reward') {
        const reward = cc.instantiate(prefabs.RogueRewardUI);
        setupEndlessLoot(req,reward,p,run);
        root.addChild(reward);
        reward.setPosition(0,0);
      } else if (p.sheet==='event') tray(req,root,p,ui,run,prefabs.RogueCrossStartUI);
      if (p.message && p.screen === 'opening') {
        const info = label(root,'Feedback',p.message,size.width-40,70,0,size.height/2-116,23);
        const outline = info.node.addComponent(cc.LabelOutline);
        outline.width = 2;
        outline.color = cc.Color.WHITE;
      }
      if (p.needsRefresh) button(root,ui.button,'EndlessRefresh','重新读取',210,0,0,p.refresh);
      req('LayerMgr').LayerMgr.popUpLayer.addChild(root);
    },
    openExitDialog, closeExitDialog,
    closePackDialog() { return !!pack?.closeDialog(); },
    closeShopDialog() { return !!shop?.closeDialog(); },
    closeForgeDialog() { return !!forge?.closeDialog(); },
    destroy() { generation++; reset(); template?.destroy(); hudTemplate?.destroy(); assets.destroy(); }
  };
}
