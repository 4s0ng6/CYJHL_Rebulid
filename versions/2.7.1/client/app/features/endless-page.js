import {interactionSheet} from './endless-interactions.js';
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
    this.setSpriteFrame(bg, 'ui/rogue/entrance1');
    textAt(bg, 'title', '无尽轮回');
    const heading = find(bg, 'title').getComponent(cc.Label);
    heading.fontSize = 52;
    heading.lineHeight = 64;
    for (const control of [this.btnBack, this.btnDifficulty, this.btnEnter]) control.active = true;
    const ranks = this.btnDifficulty;
    ranks.name = 'LocalEndlessRank';
    // The painted entrance background extends beyond the safe area.
    ranks.parent = node;
    ranks.setContentSize(158,70);
    const corner = ranks.addComponent(cc.Widget);
    corner.isAlignTop = corner.isAlignRight = true;
    corner.top = corner.right = 20;
    corner.alignMode = cc.Widget.AlignMode.ON_WINDOW_RESIZE;
    corner.updateAlignment();
    find(ranks,'arrow').active = false;
    const caption = find(ranks,'difficulty');
    const align = caption.getComponent(cc.Widget);
    if (align) align.enabled = false;
    caption.setPosition(0,0);
    textAt(ranks,'difficulty','英雄榜');
    textAt(this.btnEnter, 'Label', p.state?.run ? '继续探索' : '开始探索');
    textAt(bg, 'difficultyDes', '最高抵达  第 ' + (p.state?.bestFloor || 0) + ' 层');
    const last = p.state?.lastResult;
    textAt(bg, 'remainTime', p.message || (last ? '上次止步第 ' + last.floor + ' 层' : '三选一四星外功 · 自选职业'));
    bind(this.btnBack, p.leave);
    bind(this.btnDifficulty, p.rank, !!p.state && !p.busy);
    bind(this.btnEnter, p.start, !!p.state && !p.busy);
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

function routeChain(view,root,from,to) {
  const dx=to.x-from.x,dy=to.y-from.y;
  // Original chain1 curves from bottom right to top left. Chain3 is a
  // longer, bowed horizontal link used by the original wide branches.
  const wide=Math.abs(dx)>180;
  const w=wide?240:75, h=wide?65:116;
  const chain=element(root,'Chain',w,h,(to.x+from.x)/2,(to.y+from.y)/2);
  const sprite=chain.addComponent(cc.Sprite);
  sprite.trim=true;
  sprite.sizeMode=cc.Sprite.SizeMode.CUSTOM;
  const localX=wide?w:-w;
  const mirror=(dx>=0)===(localX>0)?1:-1;
  const scale=Math.hypot(dx,dy)/Math.hypot(w,h);
  chain.scaleX=mirror*scale;
  chain.scaleY=scale;
  chain.angle=(Math.atan2(dy,dx)-Math.atan2(h,mirror*localX))*180/Math.PI;
  view.setSpriteFrame(chain,'ui/rogue/chain'+(wide?3:1));
}

function route(req, node, p, run) {
  const view = node.getComponent('RogueMapUI') || node.addComponent(req('RogueMapUI').default);
  view.prefabName = null;
  view.onDestroy = base(req).onDestroy;
  view.onLoad = function() {
    base(req).onLoad.call(this);
    this.container = find(node, 'Bg/scrollview/view/content');
    setRouteArt(this,find(node,'MapTable'),'ui/rogue/RogueMap',routeTheme(run,run.floor));
    find(node, 'anim').active = find(node, 'Bg/cover').active = false;
    find(node, 'itemBox').active = find(node,'Bg/bottomBox').active = false;
    textAt(node, 'Bg/title', '无尽轮回  ·  第 ' + run.floor + ' 层');
    find(node, 'Bg/MapCross').active = false;
    const root = this.container;
    const size=cc.view.getVisibleSize(), gap=Math.min(268,size.height*.23), step=Math.min(222,size.width*.30);
    const layers=[run.nodes,run.preview,run.afterPreview].map((row,layer)=>row.map((entry,i)=>({
      entry, x:(i-(row.length-1)/2)*step, y:(layer-1)*gap, theme:routeTheme(run,run.floor+layer)
    })));
    for (let i=0;i+1<layers.length;i++) for (const from of layers[i]) for (const to of layers[i+1])
      if (from.entry.next.includes(to.entry.id)) routeChain(this,root,from,to);
    for (const point of layers.reverse().flat()) {
      const data = point.entry;
      const pin = cc.instantiate(find(node, 'itemBox/node'));
      pin.setPosition(point.x, point.y - 65);
      pin.scale = Math.min(1.1,size.width/650);
      root.addChild(pin);
      const icon = find(pin, 'icon');
      const stage = find(pin, 'stageIcon1');
      stage.name = 'EndlessNode_' + data.id;
      this.mapNodes[data.id] = stage;
      setRouteArt(this,stage,'ui/rogue/RoguePoint',point.theme);
      this.setSpriteFrame(icon, 'ui/rogue/stageIcon' + data.icon);
      const light=find(pin,'light');
      light.active = data.reachable;
      if (data.reachable) cc.tween(light).by(.8,{y:10}).by(.8,{y:-10}).union().repeatForever().start();
      find(pin, 'eliteSmokeNode').active = false;
      pin.opacity = data.reachable ? 255 : 198;
      const title = label(pin, 'EncounterName', data.name, 202, 44, 0, 29, 24);
      const outline = title.node.addComponent(cc.LabelOutline);
      outline.width = 2;
      outline.color = cc.Color.WHITE;
      if (data.reachable) bind(stage, () => p.act('enter',{nodeID:data.id}));
    }
  };
  view.start = () => {};
}

function tray(root, p, ui, run) {
  const data = interactionSheet(p,run);
  if (!data) return;
  const w = Math.min(root.width, 720), h = Math.min(root.height * .68, 800);
  const panel = element(root, 'EndlessInteraction', w, h, 0, (h - root.height)/2);
  originalSprite(panel, ui.paper);
  panel.addComponent(cc.BlockInputEvents);
  label(panel, 'Heading', data.title, w - 180, 60, 0, h/2 - 45, 29);
  button(panel, ui.button, 'EndlessCloseSheet', '返回', 108, w/2 - 74, h/2 - 45, p.back);
  const top = h/2 - 90;
  const bottom = -h/2 + (data.footer ? 88 : 24);
  const scroll = element(panel, 'Scroll', w-44, top-bottom, 0, (top+bottom)/2);
  const mask = element(scroll, 'View', scroll.width,scroll.height);
  mask.addComponent(cc.Mask);
  const content = element(mask, 'Content', mask.width,mask.height);
  content.anchorY = 1;
  content.y = mask.height/2;
  let offset = 0;
  if (data.description) {
    const prose = label(content, 'Description', data.description, w-82, 60,0,0,24,true);
    prose.overflow = cc.Label.Overflow.RESIZE_HEIGHT;
    prose.enableWrapText = true;
    prose._forceUpdateRenderData();
    prose.node.y = -prose.node.height/2;
    offset += prose.node.height + 14;
  }
  for (const line of data.rows) {
    const text = label(content, line.id || 'Row', line.text, w-84, 60, 0,0,24,true);
    text.overflow = cc.Label.Overflow.RESIZE_HEIGHT;
    text.enableWrapText = true;
    text._forceUpdateRenderData();
    const height = Math.max(text.node.height + 22,65);
    text.node.y = -offset-height/2;
    if (line.action) {
      const hit = element(content, line.id, content.width, height - 4,0,text.node.y);
      originalSprite(hit, ui.button);
      text.node.parent = hit;
      text.node.name = 'Label';
      text.node.setPosition(0,0);
      bind(hit,line.action,line.enabled && !p.busy);
      if (!line.enabled) hit.opacity = 145;
    }
    offset += height;
  }
  content.height = Math.max(mask.height, offset);
  const list = scroll.addComponent(cc.ScrollView);
  list.horizontal = false;
  list.elastic = false;
  list.content = content;
  if (data.footer) button(panel,ui.button,data.footer.id,data.footer.text,220,0,-h/2+47,data.footer.action,!p.busy);
}

export async function createEndlessPage(req) {
  const bundle = req('BundleMgr').default.prefabs;
  const load = path => new Promise((resolve,reject) => bundle.load(path,cc.Prefab,(error,asset) =>
    error || !asset ? reject(error || Error('无量天机场景资源缺失')) : resolve(asset)));
  const packNames = ['RogueMenuBg','RoguePropertyUI','RogueItemUI','RogueSkillUI'];
  const assets = await Promise.all([
    load('rogue/RogueSelectInitUI'),load('rogue/glory/RogueGloryList'),load('rogue/RogueEvaluationUI'),
    load('rogue/entrance/RogueEntranceUI'), load('rogue/stage/RogueMapUI'), load('rogue/reward/RogueRewardUI'),
    load('rogue/exchange/RogueExchangeUI'),load('rogue/shop/RogueBuyUI'),
    load('rogue/upgrade/RogueUpgradeUI'),load('rogue/upgrade/RogueSelectUI'),
    load('home/HomeMainUI'), ...packNames.map(name => load('rogue/home/'+name))]);
  for (const asset of assets) asset.addRef();
  const [openingPrefab,ranksPrefab,evaluationPrefab,entryPrefab,mapPrefab,lootPrefab,shopPrefab,quantityPrefab,upgradePrefab,selectPrefab,homePrefab,...packAssets] = assets;
  const packPrefabs = Object.fromEntries(packNames.map((name,i) => [name,packAssets[i]]));
  // Keep the original widget hierarchy so the two controls follow the same
  // safe area, offsets and sprite sizing as the ordinary rogue HUD.
  const hudTemplate = cc.instantiate(homePrefab);
  const originalSlot=find(hudTemplate,'UINode/downContainer/RoleButton');
  const bag=find(hudTemplate,'UINode/downContainer/btnRogueBag');
  const bagWidget=bag.getComponent(cc.Widget), slotWidget=originalSlot.getComponent(cc.Widget);
  bagWidget.left=slotWidget.left;
  bagWidget.bottom=slotWidget.bottom;
  bag.setPosition(originalSlot.position);
  for (const text of bag.getComponentsInChildren(cc.Label))
    if (text.string==='#6001910' || text.string==='6001910') text.string=req('LangMgr').getText(6001910);
  const buttons = {
    'UINode/upperContainer/leftRogue/button':'LocalEndlessExit',
    'UINode/downContainer/btnRogueBag':'LocalEndlessPack',
    'UINode/downContainer/RuningButton':'EndlessSprint',
    'UINode/downContainer/ChatButton':'EndlessChat',
    'UINode/downContainer/NetworkButton':'EndlessNetwork'
  };
  const paths = Object.keys(buttons);
  function retain(parent, prefix='') {
    for (const child of [...parent.children]) {
      const path=prefix+child.name;
      if (buttons[path]) {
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
  const template = cc.instantiate(mapPrefab);
  const ui = {button:find(template,'Bg/bottomBox/box/btn'),paper:find(template,'Bg/bottomBox/box')};
  let root, key, pack, shop, forge;
  function reset() {
    pack?.destroy();
    forge?.closeDialog();
    pack=null;
    shop=null;
    forge=null;
    if (valid(root)) { root.removeFromParent(); root.destroy(); }
    root = null;
  }
  return {
    render(p) {
      const run = p.state?.run;
      const id = [p.screen, p.sheet, p.bookID, p.state?.revision, p.message, p.busy, p.loading, p.ranks?.length].join('/');
      if (id === key) return;
      key = id;
      reset();
      if (p.loading || (p.screen === 'run' && run?.phase === 'battle' && !p.needsRefresh)) return;
      const size = cc.view.getVisibleSize();
      root = new cc.Node('EndlessSceneControls');
      root.setContentSize(size.width,size.height);
      const showingRoute = p.screen === 'run' && run?.phase === 'map';
      if (p.screen === 'opening') renderOpening(req,root,p,openingPrefab);
      else if (p.screen === 'evaluation') renderEvaluation(req,root,p,evaluationPrefab);
      else if ((p.screen === 'entry' && !p.sheet) || showingRoute) {
        root.addComponent(cc.BlockInputEvents);
        const panel = cc.instantiate(showingRoute ? mapPrefab : entryPrefab);
        if (showingRoute) route(req,panel,p,run);
        else entrance(req,panel,p);
        root.addChild(panel);
        panel.setPosition(0,0);
        if (p.sheet) panel.active = false;
      } else if (run && !p.sheet) {
        const floor=label(root,'Floor','第 ' + run.floor + ' 层 · ' + run.selected.name,Math.min(390,root.width-290),
          64,0,size.height/2-62,27);
        const outline=floor.node.addComponent(cc.LabelOutline);
        outline.color=cc.Color.WHITE;
        outline.width=2;
      }
      if (p.screen === 'run' && !p.sheet) {
        const hud=cc.instantiate(hudTemplate);
        for (const [path,name] of Object.entries(buttons)) {
          const control=find(hud,path);
          control.name=name;
          if (showingRoute && name!=='LocalEndlessExit') { control.active=false; continue; }
          if (name==='LocalEndlessExit') bind(control,p.leave);
          if (name==='LocalEndlessPack') bind(control,p.pack);
          if (name==='EndlessSprint') {
            const toggle=control.getComponent(cc.Toggle);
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
              network.showRogue();
              req('PopUpMgr').PopUpMgr.addPopUp(panel,req('LayerMgr').LayerMgr.popUpLayer);
            } finally { p.openingNetwork=false; }
          });
        }
        root.addChild(hud);
        hud.setPosition(0,0);
      }
      if (p.sheet === 'rank') renderRanks(req,root,p,ranksPrefab);
      else if (p.sheet === 'pack') {
        pack=createPack(req,p,root,packPrefabs);
      } else if (p.sheet === 'forge') {
        forge=createEndlessForge(req,p,root,upgradePrefab,selectPrefab);
      } else if (p.sheet === 'shop') {
        shop=createEndlessShop(req,p,root,shopPrefab,quantityPrefab);
      } else if (p.sheet === 'reward') {
        const reward = cc.instantiate(lootPrefab);
        setupEndlessLoot(req,reward,p,run);
        root.addChild(reward);
        reward.setPosition(0,0);
      } else if (p.sheet) tray(root,p,ui,run);
      if (p.message && (p.screen === 'run' || p.screen === 'opening')) {
        const info = label(root,'Feedback',p.message,size.width-40,70,0,size.height/2-116,23);
        const outline = info.node.addComponent(cc.LabelOutline);
        outline.width = 2;
        outline.color = cc.Color.WHITE;
      }
      if (p.needsRefresh) button(root,ui.button,'EndlessRefresh','重新读取',210,0,0,p.refresh);
      req('LayerMgr').LayerMgr.popUpLayer.addChild(root);
    },
    closePackDialog() { return !!pack?.closeDialog(); },
    closeShopDialog() { return !!shop?.closeDialog(); },
    closeForgeDialog() { return !!forge?.closeDialog(); },
    destroy() { reset(); template.destroy(); hudTemplate.destroy(); for (const asset of assets) asset.decRef(); }
  };
}
