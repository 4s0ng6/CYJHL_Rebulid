export function installShore({req}) {
  const rule = globalThis.MapleShore, lang = req('LangMgr');
  const fight = req('CopyFightModel').CopyFightModel;
  // Returning from the island must not require the retired ship's gear 13832.
  const canEnter = fight.getIsOrEnterCopyMap;
  fight.getIsOrEnterCopyMap=function (map) {
    if (this.copyType === rule.copyType && Number(map) === rule.landing.map) return true;
    return canEnter.call(this,map);
  };
  const getText=lang.getText;
  lang.getText=function (id,...args) {
    if (Number(id)===722354 || Number(id)===722355) return '前往圣渊海岸码头，寻找元宝大人。';
    return getText.call(this,id,...args);
  };
  // A teammate can activate the puzzle while the plaza is still loading.
  // NPC96.loadSpriteFrame renders the current status when its frame arrives.
  const gear = req('NPC96').NPC96.prototype;
  const renderGear = gear.changeRprsntn;
  gear.changeRprsntn = function (...args) {
    if (fight.copyType===rule.copyType && !this.spriteFrames?.[this.status]) return;
    return renderGear.apply(this,args);
  };
  const panel = req('CopyElitStart').CopyElitStart.prototype;
  const show = panel.start;
  panel.start = function (...args) {
    const value = show.apply(this, args);
    if (fight.copyType === rule.copyType) {
      this.titleDes.string = '圣渊·精英\n由队长带队直达圣渊海岸。可从海岸码头前往天胡岛。';
      this.progressText.string = '首领  ' + rule.progress(fight.killMasterNpc || []) + ' / ' + rule.encounters.length;
    }
    return value;
  };
  for (const parser of [req('ObjParseHelper').ObjParseHelper, req('MiniMapMgr').MiniMapMgr.prototype]) {
    const parse = parser.parseObj;
    parser.parseObj = function (scene, object, ...args) {
      if (object.type === 'trigger') {
        object = rule.shoreTrigger(Number(scene.id),object);
        if (!object) return;
      }
      return parse.call(this,scene,object,...args);
    };
  }
}
