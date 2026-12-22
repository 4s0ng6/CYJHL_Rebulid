import {cardArt} from './endless-cards.js';

// These prefab instances display the endless ledger. Their normal-world
// request and notification handlers never subscribe to the ordinary run.
function screen(req, root, prefab, name) {
  const node = cc.instantiate(prefab);
  const view = node.getComponent(name) || node.addComponent(name);
  view.prefabName = null;
  view.addEventListeners = view.removeEventListeners = view.update = () => {};
  root.addComponent(cc.BlockInputEvents);
  return {node,view,base:req('UIComponent').UIComponent.prototype};
}
const at = (root,path) => cc.find(path,root);
const label = (node,text) => { node.getComponent(cc.Label).string = text; };

export function renderOpening(req,root,p,prefab) {
  const {node,view} = screen(req,root,prefab,'RogueSelectInitUI');
  const {books,careers} = p.state.opening;
  const nativeLoad = view.onLoad;
  view.onClickBack = p.back;
  view.onClickOkBtn = () => {
    const career = careers[view.selectIdx];
    if (career) p.chooseCareer(career.id);
  };
  view.onLoad = function () {
    nativeLoad.call(this);
    this.chBtn.active = false;
  };
  view.start = function () {
    const choosingCareer = !!p.bookID;
    this.idx = choosingCareer ? 1 : 0;
    this.selectIdx = -1;
    this.suitPage.active = !choosingCareer;
    this.idPage.active = choosingCareer;
    this._list = careers.map(row => row.id);
    const content = choosingCareer ? this.content_1 : this.content_0;
    const rows = choosingCareer ? careers : books;
    for (const [i,row] of rows.entries()) {
      const cell = cc.instantiate(choosingCareer ? this.newIdItem : this.suitItem);
      cell.name = (choosingCareer ? 'EndlessCareer_' : 'EndlessBook_') + row.id;
      const item = cell.addComponent(choosingCareer ? 'RogueInitIdentity' : 'RogueInitItem');
      if (choosingCareer) {
        item.setData({id:row.id,s:0},index => this.onSelectItem(index,1),i);
      } else {
        item.setData(row,index => p.chooseBook(books[index].id),i);
        item.start = function () {
          const types = {4:'拳脚',5:'刀法',6:'棍法',7:'剑法',8:'鞭法',9:'暗器'};
          cardArt(this,row);
          this.setSpriteFrame(this.getPathByNode('spr'),'ui/rogue/skill'+row.type);
          label(this.nameLabel,row.name);
          label(this.desLabel,types[row.type]+'　'+row.level+'级');
          this.status.active = this.statusBg.active = false;
        };
      }
      content.addChild(cell);
      this._scList.push(item);
    }
    content.getComponent(cc.Layout).updateLayout();
  };
  root.addChild(node);
}

export function renderRanks(req,root,p,prefab) {
  const {node,view,base} = screen(req,root,prefab,'RogueGloryList');
  view.onLoad = function () {
    base.onLoad.call(this);
    const bg = at(node,'bg');
    for (const path of ['refresh','time','reward1','reward2','reward3','name1','name2','name3'])
      at(bg,path).active = false;
    const title = at(bg,'title');
    if (title.getComponent(cc.Label)) label(title,'英雄榜');
    else { title.active=false; const text=at(bg,'time'); text.active=true; label(text,'英雄榜'); }
    label(at(bg,'myDes'),p.myRank ? '我的排名　'+p.myRank : '我的排名　未上榜');
    label(at(bg,'myRe'),'最高抵达　第 '+(p.state.bestFloor || 0)+' 层');
    this.content = at(bg,'scrollview/view/content');
    this.itemTemplate = at(node,'box/item');
    this.rankTemplate = at(node,'box/rItem');
    this.ranks = [1,2,3].map(n => at(bg,'r_'+n));
    this.data = {rankData:p.ranks.map(row => ({...row.appearance,roleName:row.name,reputation:row.floor}))};
    this.initList();
    this.addButtonListen(at(node,'UINode/close'),this,p.back);
  };
  root.addChild(node);
}

export function renderEvaluation(req,root,p,prefab) {
  const {node,view,base} = screen(req,root,prefab,'RogueEvaluationUI');
  const result = p.state.lastResult;
  view.onLoad = function () {
    base.onLoad.call(this);
    this.setSpriteFrame(this.bg,'ui/rogue/entrance1');
    const retired = result.reason === 'retired';
    if (retired) this.title.active = false;
    else this.setSpriteFrame(this.title,'ui/rogue/title_fail');
    this.skeleton.active = this.judge.active = this.experienceNum.active = false;
    this.numItem.removeFromParent(false);
    this.bossLayout.active = false;
    const bg = this.bg;
    const header = bg.children.find(child => child.name==='label' && child.active);
    if (header) label(header,(retired ? '探索结束　' : '本局职业　')+result.careerName);
    label(at(bg,'difficulty'),'无尽轮回 · 第 '+result.floor+' 层');
    const lines = {enemyNum:'击败首领　'+result.bosses,skillNum:'持有武学　'+result.skills,
      collectNum:'持有宝物　'+result.treasures,consumNum:'已领取宝箱　'+result.claimed};
    for (const [path,value] of Object.entries(lines)) at(bg,path).getComponent(cc.RichText).string = '<color=#000000>'+value+'</color>';
    const buttonLabel = this.btnGet.getComponentInChildren(cc.Label);
    if (buttonLabel) buttonLabel.string = '返回';
    this.addButtonListen(this.btnGet,this,p.leave);
  };
  root.addChild(node);
}
