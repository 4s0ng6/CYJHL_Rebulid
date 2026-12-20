// Native InstEntrUI already owns a fourth difficulty button and its click
// handler. Keep all other entries (including the story-gated elite) intact.
export function installShengyuanHell({req, S}) {
  const rule = globalThis.MapleShengyuanHell;
  const cf = req('CFMgr'), lang = req('LangMgr');
  const fight = req('CopyFightModel').CopyFightModel;
  const team = req('CopyTeamModel').CopyTeamModel;
  const entry = req('InstEntrUI').InstEntrUI.prototype;
  const rank = () => lang.getText(cf.getItem(rule.level, 'level').SkillEvaluate);
  const {psych, penetration, defense, degree} = rule.recommended;
  const build = psych / 10000 + '万真元，' + penetration + '破' + defense + '防，内力境界' + degree;
  const selected = () => S.shengyuanHell && fight.copyType === rule.copyType;
  const isPort = panel => Number(panel.data?.npcID) === rule.entranceNpc;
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
  for (const name of ['start', 'dungeonEntrData']) {
    const native = entry[name];
    entry[name] = function (...args) {
      const value = native.apply(this, args);
      if (isPort(this)) {
        if (name === 'start')
          this.label.getComponent(cc.Label).string += '\n' + rule.title + '需综合' + rank();
        const button = this.btns[3];
        button.active = true;
        button.getComponent(cc.Button).interactable = true;
        button.getComponentInChildren(cc.Label).string = lang.getText(4397);
      }
      return value;
    };
  }
  const start = entry.startAreaCopyFight;
  entry.startAreaCopyFight = function (index) {
    if (!isPort(this) || Number(index) !== 3) return start.call(this,index);
    const value = req('SkillTable').SkillTable.getMySkEvalLv();
    if (!rule.eligible(value)) {
      const row = cf.getItem(value, 'level');
      const current = row ? lang.getText(row.SkillEvaluate) : '未入门';
      req('Alert').default.show(rule.title + '需要综合' + rank() + '\n\n' +
        lang.getText(6002315).replace(/\[1\]/g,current));
      return;
    }
    this.onCloseSelf();
    team.openCopyEnter(rule.copyType,true);
  };

  const panel = req('CopyElitStart').CopyElitStart.prototype;
  const show = panel.start;
  panel.start = function (...args) {
    const value = show.apply(this,args);
    if (selected()) {
      this.titleDes.string = rule.title + '（建议四人组队）\n全员综合达到' + rank() + '。\n推荐' + build + '。\n准备后由队长带队直达圣渊海岸。';
      this.timeText.string = '队伍人数  ' + (team.teamBrief?.TeamLength || 0) + ' / 4';
      this.otherText.string = '每人消耗一枚调遣令';
      this.otherText1.string = '本难度暂不掉落专属奖励';
    } else if (fight.copyType === rule.copyType) {
      this.titleDes.string = '圣渊·精英\n由队长带队直达圣渊海岸。可从海岸码头前往天胡岛。';
    }
    if (fight.copyType === rule.copyType)
      this.progressText.string = '首领  ' + rule.progress(fight.killMasterNpc || []) + ' / ' + rule.encounters.length;
    return value;
  };
  const explain = panel.onTipCallBack;
  panel.onTipCallBack = function (...args) {
    if (!selected()) return explain.apply(this,args);
    req('Alert').default.show(rule.title + '\n登岸后击败紫衣统领。穿过密林，在神机峡谷触发天机锁，迎战龙虎行者。\n闯过五行阵并战胜使者后，进入通天大殿。击败教主夫妇即可进入密室挑战武痴头陀，无需击杀护教圣龙。\n重置后再次登岸需要重新消耗调遣令。');
  };
  const embark = panel.onEnterCopy;
  panel.onEnterCopy = function (...args) {
    if (selected()) {
      const brief = team.teamBrief, role = req('RoleBaseInfo').RoleBaseInfo;
      const alert = req('Alert').default;
      if (!brief?.TeamId) return alert.show('请先创建或加入地狱队伍');
      if (Number(brief.TeamLeaderId) !== Number(role.roleID)) return alert.show('请由队长开启副本');
      if (team.myTeamAy.some(m=>Number(m.RoleId)!==Number(role.roleID) && !Number(m.Ready)))
        return alert.show('请等待所有队员准备');
      const [ticket, count] = this.copyShowData.item;
      if (role.getItemNum(ticket) < count) return alert.show('调遣令不足');
    }
    return embark.apply(this,args);
  };

  // The coast's boss and two disciples are normally swapped in by quest
  // 722380. Project just its elite placements on copies of the map objects.
  for (const parser of [req('ObjParseHelper').ObjParseHelper, req('MiniMapMgr').MiniMapMgr.prototype]) {
    const parse = parser.parseObj;
    parser.parseObj = function (scene, object, ...args) {
      if (object.type === 'trigger') {
        object = rule.shoreTrigger(Number(scene.id),object,selected());
        if (!object) return;
      }
      if (selected() && object.type === 'npc' && Number(scene.id) === rule.landing.map) {
        const action = cf.getItem(722380,'action');
        const at = action.npc.indexOf(Number(object.name));
        const id = action.modle[at];
        if (at >= 0 && action.atcion[at] === 2 && cf.getItem(id,'elite_npc')?.map === 40039)
          object = {...object, name:String(id), properties:{...object.properties,subtype:0}};
      }
      return parse.call(this,scene,object,...args);
    };
  }
}
