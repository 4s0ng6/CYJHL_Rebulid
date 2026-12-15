const ownerByNode = new WeakMap();
const wrapped = new WeakSet();
let executing = null;

function ownerOf(node) {
  for (let n = node; n; n = n.parent) {
    const owner = ownerByNode.get(n);
    if (owner) return owner;
  }
  return executing;
}

const pages = ['RoguePropertyUI', 'RogueItemUI', 'RogueSkillUI'];
const nativeClasses = [...pages, 'RogueMenuBg', 'RogueDressUI', 'RogueDegreeUI', 'RogueItemCell',
  'RSkillItem', 'RogueBatchUI', 'SkillGraspUI', 'KnackSelectUI', 'QuickItemsUI', 'QuickUseItemUI',
  'QuickItemRender', 'QuickUseRender', 'IllustrationUI', 'BooksRender', 'ShowSkillUI1'];

// Native components import singleton namespaces. Select a private instance for
// one synchronous component callback, including the children it creates. An
// ordinary UI or a network notification outside that callback sees its own role.
function scopeNativeComponents(req) {
  for (const name of nativeClasses) {
    const module = req(name), proto = (module[name] || module.default)?.prototype;
    if (!proto || wrapped.has(proto)) continue;
    wrapped.add(proto);
    const methods = {};
    for (const method of Object.getOwnPropertyNames(proto)) {
      const descriptor = Object.getOwnPropertyDescriptor(proto,method);
      const original = descriptor.value;
      if (typeof original !== 'function' || method === 'constructor' || method.startsWith('_')) continue;
      methods[method] = function(...args) {
        const owner = ownerByNode.get(this.node);
        if (!owner.alive && !['onDestroy','onDisable','removeEventListeners','callOnClose'].includes(method)) return;
        const adapt = owner.overrides[name]?.[method];
        return owner.call(() => adapt ? adapt.call(this,original,...args) : original.apply(this,args));
      };
    }
    const load = proto.onLoad;
    proto.onLoad = function(...args) {
      const owner=ownerOf(this.node);
      if (!owner) return load.apply(this,args);
      ownerByNode.set(this.node,owner);
      // Install the bindings on this prefab instance before it registers any
      // event handlers. Ordinary components keep their original listeners.
      Object.assign(this,methods);
      return methods.onLoad ? this.onLoad(...args) : owner.call(() => load?.apply(this,args));
    };
  }
}

const nestedPrefabs = new Set(['comUI/tanchuang/ChooseItemUI','rogue/home/RogueDegreeUI',
  'itemsUI/QuickItemsUI','itemsUI/QuickUseItemUI','prefabs/SkillGraspUI','prefabs/KnackSelectUI',
  'network/settingUI/IllustrationUI','prefabs/ShowSkillUI1','Alert','EasyAlert']);

function ownNativeDialogs(req) {
  const bundle = Object.getPrototypeOf(req('BundleMgr').default.prefabs);
  if (wrapped.has(bundle)) return;
  wrapped.add(bundle);
  const load = bundle.load;
  bundle.load = function(path,...args) {
    const owner = executing, callback = args.at(-1);
    if (owner && nestedPrefabs.has(path) && typeof callback === 'function') {
      args[args.length-1] = (...result) => {
        if (owner.alive) return owner.call(() => callback(...result));
      };
    }
    return load.call(this,path,...args);
  };
  const popups = req('PopUpMgr').PopUpMgr, add = popups.addPopUp;
  popups.addPopUp = function(node,...args) {
    if (executing?.alive) {
      ownerByNode.set(node,executing);
      executing.dialogs.add(node);
    }
    return add.call(this,node,...args);
  };
}

function layoutPropertyPage(view,silver) {
  const stats=silver.parent, page=stats.parent, gear=view.weaponLabel.parent;
  const arts=page.getChildByName('InfoBg');
  const firstDivider=.48, secondDivider=.62, gutter=.01;
  // The prefab already anchors its sections by percentage. Retain its fixed
  // top inset and bottom navigation clearance when moving the two dividers.
  for (const [node,offsets] of [
    [stats,{bottom:1-firstDivider+gutter}],
    [page.getChildByName('SplitLine1'),{top:firstDivider}],
    [gear,{top:firstDivider+gutter,bottom:1-secondDivider+gutter}],
    [page.getChildByName('SplitLine2'),{bottom:1-secondDivider}],
    [arts,{top:secondDivider+gutter}],
    [view.weaponLabel,{verticalCenter:.19}], [view.armorLabel,{verticalCenter:-.19}],
  ]) {
    const widget=node.getComponent(cc.Widget);
    Object.assign(widget,offsets);
    widget.updateAlignment();
  }

  const rows=[[silver.name],[view.HPLabel.name],['box'],['Strength','Attack'],['Shenfa','Defense'],
    ['Gengu','HitChance'],['Perception','Doge'],['Pierce'],['Coef']];
  for (const [index,names] of rows.entries()) {
    for (const name of names) {
      const widget=stats.getChildByName(name).getComponent(cc.Widget);
      widget.isAlignTop=widget.isAlignBottom=false;
      widget.isAlignVerticalCenter=true;
      widget.isAbsoluteVerticalCenter=false;
      widget.verticalCenter=.5-(index+.5)/rows.length;
      widget.updateAlignment();
    }
  }

  const portrait=arts.getChildByName('role'), pin=portrait.getComponent(cc.Widget);
  pin.isAlignVerticalCenter=false;
  pin.isAlignBottom=pin.isAbsoluteBottom=true;
  pin.bottom=8;
  function fitPortrait() {
    const availableHeight=Math.max(0,arts.height-2*pin.bottom);
    portrait.setScale(Math.min(1,availableHeight/portrait.height));
    pin.updateAlignment();
  }
  arts.on(cc.Node.EventType.SIZE_CHANGED,fitPortrait);
  fitPortrait();
}

export function createPack(req,p,root,assets) {
  scopeNativeComponents(req);
  ownNativeDialogs(req);
  const run = p.state.run, data = run.playerData, cfg = req('CFMgr'), lang = req('LangMgr');
  const infoModule = req('RogueRoleInfo'), roleModule = req('RogueRoleModel'), rogueModule = req('RogueModel');
  const info = new infoModule.RogueRoleInfo.constructor();
  const role = new roleModule.RogueRoleModel.constructor();
  // Ordinary RogueRoleInfo annotates global skill and trick tables here.
  // Levels, learned names and the selected trick belong to this private role.
  info.initSnackData = function(grasp) {
    this.QualitySkillMap=grasp.skillGrasp;
    this.KnackObjs=grasp.knackBag;
  };
  info.getSkillHasKnacks = function(skillID) {
    const stage=this.getSkillQuality(skillID), slots=this.getSkillKnack(skillID);
    const base=req('SkillTable').SkillTable.getBaseSkillID(skillID);
    return this.KnackObjs.map(id=>cfg.getItem(id,'skill_Trick')).filter(row=> {
      const skills=row.Trick_use_skill;
      return (skills[0]===0 || skills.includes(Number(skillID)) || skills[0]===base) && !this.checkDownKnack(row);
    }).map(row=>({...row,isEquip:slots.includes(row.ID),canEquip:row.Trick_use_quality<=stage,isHas:true}))
      .sort((a,b)=>Number(b.canEquip)-Number(a.canEquip) || Number(b.isEquip)-Number(a.isEquip));
  };
  const rogue = Object.assign(new rogueModule.RogueModel.constructor(), {season:run.season,
    difficulty:run.difficulty,bookData:data.books || {},playerData:data});
  const messageModule = req('MessageCenter'), messages = new messageModule.MessageCenter.constructor();
  // These original view helpers use SkillModel only to test whether this
  // particular character has learned a replacement art.
  const skillModule = req('SkillModel');
  const skillModel = {isSkillReplaced(id) {
    for (let skill=cfg.getItem(id,'skill'); skill?.Replace; skill=cfg.getItem(skill.Replace,'skill'))
      if (info.isSkillLearned(skill.Replace)) return true;
    return false;
  }};
  const utilsModule = req('RogueUtils'), utils = Object.create(utilsModule.RogueUtils);
  const limit=id=>run.skills.find(row=>row.id===Number(id))?.knackLimit || 0;
  utils.isOpenKnack=id=>limit(id)>0;
  const eq = id => run.equipment?.find(e => e.equipmentID === Number(id));
  const popups = req('PopUpMgr').PopUpMgr;
  const nav = p.packNav;
  const ctx = {
    alive:true, dialogs:new Set(), overrides:{},
    call(work) {
      if (executing === ctx) return work();
      const before = [infoModule.RogueRoleInfo,roleModule.RogueRoleModel,rogueModule.RogueModel,utilsModule.RogueUtils,
        messageModule.MessageCenter,skillModule.SkillModel,executing];
      infoModule.RogueRoleInfo=info; roleModule.RogueRoleModel=role; rogueModule.RogueModel=rogue;
      utilsModule.RogueUtils=utils; messageModule.MessageCenter=messages; skillModule.SkillModel=skillModel; executing=ctx;
      try { return work(); }
      finally {
        [infoModule.RogueRoleInfo,roleModule.RogueRoleModel,rogueModule.RogueModel,utilsModule.RogueUtils,
          messageModule.MessageCenter,skillModule.SkillModel,executing]=before;
      }
    },
    closeDialog() {
      const open = Array.from(ctx.dialogs).reverse().find(n => cc.isValid(n,true) && n.activeInHierarchy);
      if (!open) return false;
      popups.removePopUp(open);
      return true;
    },
    destroy() {
      ctx.alive = false;
      for (const n of Array.from(ctx.dialogs).reverse()) if (cc.isValid(n,true) && n.parent) popups.removePopUp(n);
      ctx.dialogs.clear();
    }
  };
  Object.assign(role,{
    reqSyncWaitData() {},
    initTipData() {},
    setBtnChecked() {},
    setItemChecked() {},
    reqPutOnEquipment(slot,equipmentID) { return p.act('wear',{slot,equipmentID:Number(equipmentID)}); },
    equipSkill(skillID,skillType) { return p.act('equip',{skillID:Number(skillID),skillType}); },
    useItemFunc(itemID,effect,quantity = 1) { return p.act('useItem',{itemID:Number(itemID),quantity}); },
    doKnackChange(skillID,knackIDs) { return p.act('changeKnacks',{skillID:Number(skillID),knackIDs:[...knackIDs]}); }
  });
  // Quick selections are local preferences per exploration. Native tabs keep
  // reading and sorting the actual run inventory through RogueRoleModel.
  const quick = p.quickItems || (p.quickItems = []);
  const events = req('EvName').EvName;
  role.getCurQuickUseItems = () => quick.filter(id => info.getItemNum(id));
  role.getSetQuickItems = () => role.getCurQuickUseItems().map((id,i) => ({id,rank:i+1,on:false}));
  role.addQuickUseItem = rawID => {
    const id=Number(rawID);
    if (!Number.isSafeInteger(id) || !info.getItemNum(id)) return;
    if (!quick.includes(id)) quick.push(id);
    p.saveQuickItems();
    messages.dispatch(events.REMOVE_QUICK_USE_ITEM_EVENT,{});
    messages.dispatch(events.UPDATE_QUICK_USE_ITEM_EVENT,{});
  };
  role.removeQuickUseItem = index => {
    const id = role.getCurQuickUseItems()[index];
    if (id !== undefined) quick.splice(quick.indexOf(id),1);
    p.saveQuickItems();
    messages.dispatch(events.UPDATE_QUICK_USE_ITEM_EVENT,{});
  };
  // Every mutation is authorized by the endless ledger. In particular a box
  // from the world inventory cannot be opened by the ordinary inventory model.
  utils.useItem = function(item,...args) {
    if (item.Effect === 79) { role.useItemFunc(item.ID,item.Effect,1); return true; }
    return utilsModuleOriginal.useItem.call(this,item,...args);
  };
  const utilsModuleOriginal = Object.getPrototypeOf(utils);
  ctx.call(() => {
    role.updatePlayerData(JSON.parse(JSON.stringify(data)),run.difficulty);
    const rules = globalThis.MapleEndlessRules;
    rules.applyEquipment(info.entity,data.equipmentBonuses,data.info.baseValueAy);
    rules.applyTreasures(req,info.entity,data.forgeCount || 0,data.treasure,data.info.baseValueAy,data.paths,data.growth);
  });

  ctx.overrides.RogueMenuBg = {
    changeToPage(original,index) {
      if (index === 3) return p.closePack();
      if (index===2 && nav.main!==2) { nav.skill=0; nav.skillAll=false; }
      this.curSc?.callOnClose();
      this.curIdx = nav.main = index;
      const tab = this.btns[index];
      tab.getChildByName('TipIcon').active = false;
      this.checkMark.x = tab.x;
      const panel = cc.instantiate(assets[pages[index]]);
      ownerByNode.set(panel,ctx);
      const view = panel.addComponent(pages[index]);
      // The endless view retains its tab prefabs until leaving exploration.
      // Ordinary UIComponent teardown would unload the shared bundle entry.
      view.prefabName = '';
      view.setData({page:index === 1 ? nav.item : index === 2 ? nav.skill : 0});
      for (const child of [...this.container.children]) { child.removeFromParent(); child.destroy(); }
      this.container.addChild(panel);
      this.curSc = view;
    }
  };
  ctx.overrides.RoguePropertyUI = {
    setBaseInfo(original,...args) {
      original.apply(this,args);
      const base=this.HPLabel.parent;
      let silver=base.getChildByName('EndlessPackSilver');
      if (!silver) {
        silver=cc.instantiate(this.HPLabel);
        silver.name='EndlessPackSilver';
        base.addChild(silver);
        layoutPropertyPage(this,silver);
      }
      const text=silver.getComponent(cc.Label);
      text.string=lang.getText(35)+' :  '+run.silver;
      text.overflow=cc.Label.Overflow.SHRINK;
      text.enableWrapText=false;
      text.horizontalAlign=cc.Label.HorizontalAlign.LEFT;
      silver.width=base.width*.88;
      for (const [slot,label] of [[1,this.weaponLabel],[2,this.armorLabel]]) {
        const gear = run.equipment?.find(e => e.equipped && e.slot === slot);
        if (gear) {
          const text = label.getComponent(cc.Label);
          text.string = text.string.replace(lang.getText(cfg.getItem(gear.itemID,'item').Name),gear.name);
        }
      }
    }
  };
  ctx.overrides.SkillGraspUI = {
    setData(original,skill,type) {
      original.call(this,skill,type);
      const capacity=limit(skill.skillid);
      while (this.knackList.length<capacity) {
        const node=cc.instantiate(this.itemTemplate1);
        node.active=true;
        this.content1.addChild(node);
        this.knackList.push(node);
        this.list.push(false);
      }
      this.updateKnacks(false);
      const used=info.getSkillKnack(skill.skillid).length;
      for (const [i,item] of this.knackList.entries()) {
        item.active=i<capacity;
        if (i>=used) cc.find('richtext',item).getComponent(cc.RichText).string='点击选择词条';
      }
    }
  };
  ctx.overrides.KnackSelectUI = {
    setData(original,skill,type) {
      original.call(this,skill,type);
      this.maxNum=limit(skill.skillid);
      this.changeBtn.active=this.maxNum>0;
      this.upDateSlot();
    },
    onChangeCallBack() {
      if (!ctx.alive || p.busy || !this.maxNum || this.slotKnacks.length>this.maxNum) return;
      return role.doKnackChange(this.skillData.skillid,this.slotKnacks);
    }
  };
  ctx.overrides.RogueSkillUI = {
    onLoad(original) {
      original.call(this);
      const button = this.getPathByNode('RightNode/ilurstaBtn');
      button.getComponentInChildren(cc.Label).string = '可用武学';
    },
    changePage(original,index) {
      const showAll = !this.endlessOpened && nav.skillAll === true;
      this.endlessOpened = true;
      if (showAll) return this.onOpenSkillShowUI();
      nav.skill = index;
      nav.skillAll = false;
      this.btnBg.active = true;
      return original.call(this,index);
    },
    divisionItem(original,type) {
      original.call(this,type);
      this._itemDataList = this._itemDataList.filter(visibleSkill);
    },
    onOpenSkillShowUI() {
      nav.skillAll = true;
      this.currentIndex = -1;
      this.btnBg.active = false;
      this.showItemUI();
      this.selectedType = 'all';
      this._itemDataList = [4,5,7,6,8,9,2,3].flatMap(type=>this.skillHelper.getDataByType(String(type)))
        .filter(visibleSkill).sort((a,b)=>Number(b.on)-Number(a.on) || b.lv-a.lv || a.id-b.id);
      this.load_recode();
    },
    clickItemEvent(original,event,selection) {
      if (this.selectedType !== 'all' || !selection.isToggle) return original.call(this,event,selection);
      const type = cfg.getItem(selection.id,'skill').Type;
      if (data.WeapToSkill[type] !== selection.id) return role.equipSkill(selection.id,type);
    }
  };
  function visibleSkill(row) { return cfg.getItem(row.id,'skill').Type1 !== 1; }
  function skillColumn(node,left,right) {
    const label = node.getComponent(cc.Label);
    label.fontSize=24;
    label.lineHeight=28;
    label.isBold=false;
    label.overflow = cc.Label.Overflow.SHRINK;
    label.enableWrapText = false;
    label.horizontalAlign = cc.Label.HorizontalAlign.CENTER;
    label.verticalAlign = cc.Label.VerticalAlign.CENTER;
    node.height = 40;
    const widget = node.getComponent(cc.Widget) || node.addComponent(cc.Widget);
    widget.isAlignHorizontalCenter = false;
    widget.isAlignLeft = widget.isAlignRight = true;
    widget.isAbsoluteLeft = widget.isAbsoluteRight = false;
    widget.left = left;
    widget.right = right;
    widget.isAlignTop = widget.isAlignBottom = false;
    widget.isAlignVerticalCenter = true;
    widget.verticalCenter = 0;
    widget.updateAlignment();
  }
  ctx.overrides.RSkillItem = {
    onLoad(original) {
      original.call(this);
      // The original button extends above its 53-unit row and into the
      // neighbouring virtual list item. Keep its hit area inside this row.
      this.knackBtn.height = Math.min(this.knackBtn.height,this.node.height);
      const alignment = this.knackBtn.getComponent(cc.Widget);
      alignment.isAlignLeft=alignment.isAlignHorizontalCenter=false;
      alignment.isAlignRight=true;
      alignment.isAbsoluteRight=false;
      alignment.right=.37;
      this.knackBtn.width=92;
      alignment.isAlignBottom = false;
      alignment.isAlignTop = false;
      alignment.isAlignVerticalCenter = true;
      alignment.verticalCenter = 0;
      alignment.updateAlignment();
      // Keep the toggle pinned to the same edge on every recycled row.
      const toggle=this.btn.getComponent(cc.Widget) || this.btn.addComponent(cc.Widget);
      toggle.isAlignLeft=toggle.isAlignHorizontalCenter=false;
      toggle.isAlignRight=true;
      toggle.isAbsoluteRight=false;
      toggle.isAlignTop=toggle.isAlignBottom=false;
      toggle.isAlignVerticalCenter=true;
      toggle.verticalCenter=0;
      toggle.right=.025;
      toggle.updateAlignment();
      const level = cc.instantiate(this.titleLabel);
      level.name = 'EndlessSkillLevel';
      // The native title's parent ends before the original toggle gutter.
      // Anchor the level in the same full-width row as the toggle.
      this.btn.parent.addChild(level);
      const levelWidget=level.getComponent(cc.Widget);
      if (levelWidget) levelWidget.target=toggle.target;
      this.endlessLevel = level.getComponent(cc.Label);
      skillColumn(this.titleLabel,.015,.575);
      skillColumn(level,.64,.16);
      this.endlessLevel.horizontalAlign=cc.Label.HorizontalAlign.RIGHT;
    },
    updateData(original) {
      original.call(this);
      const id = this.data.id;
      const skill = cfg.getItem(id,'skill');
      this.endlessLevel.node.active = skill.Type1 === 2 && this.selectTableIndex !== 8 && this.selectTableIndex !== 9;
      const title = this.titleLabel.getComponent(cc.Widget);
      title.right = this.endlessLevel.node.active ? .575 : .17;
      title.updateAlignment();
      if (!this.endlessLevel.node.active) return;
      const level = info.getSkillLevel(id) || info.entity.getSkillLv(id);
      this.endlessLevel.string = level > 0 ? level + '级' : '';
    }
  };
  ctx.overrides.RogueItemUI = {
    changePage(original,index) { nav.item = index; return original.call(this,index); },
    initEquipData(original) {
      original.call(this);
      this._itemDataList = run.equipment.map(gear => {
        const value = utils.equipChangeNormalEq(gear.equipmentID,info.getEquipmentInfo(gear.equipmentID));
        return {...value,numbers:1};
      });
      const weapon = run.equipment.find(e => e.equipped && e.slot === 1);
      if (weapon) this.equipLabel.getComponent(cc.Label).string = '【' + weapon.name + '】';
    },
    putOnEquipFunc(original,event,index) {
      const gear = eq(this._itemDataList[index]?.uID);
      if (gear && !gear.equipped) role.reqPutOnEquipment(gear.slot,gear.equipmentID);
    },
    initPreciousData(original) {
      original.call(this);
      for (const card of run.treasures) if (card.id===25 || !cfg.getItem(card.id,'rogue_item'))
        this._itemDataList.push({itemId:card.id,numbers:card.count});
    },
    selectedItemEvent(original,selection) {
      const item = this._itemDataList[selection.index];
      const extra = this.currentIndex === 2 && run.treasures.find(c => c.id === item.itemId && (c.id===25 || !cfg.getItem(c.id,'rogue_item')));
      if (extra) {
        this._currentSelectItem?.selectEvent(false);
        this.currentScrollIndex = selection.index;
        this._currentSelectItem = selection.target;
        selection.target.selectEvent(true);
        this.setItemEquipDes(extra.description);
        return;
      }
      original.call(this,selection);
      if (this.currentIndex === 2) {
        const card = run.treasures.find(c => c.id === item.itemId);
        const native = cfg.getItem(item.itemId,'rogue_item');
        if (card?.growing || card?.progress) this.setItemEquipDes([card.description,card.progress].filter(Boolean).join('\n'));
        else if (card?.suit && !native?.suit) {
          const suit = card.suit;
          this.setItemEquipDes(utils.getPreciousDes(item.itemId) + '\n' + suit.name + ' ' + suit.owned + '/' + suit.total +
            (suit.description ? '\n' + suit.description : '') +
            (suit.missing?.length ? '\n尚缺　'+suit.missing.join('、') : '　已集齐'));
        }
      }
      if (this.currentIndex === 1) {
        const gear = eq(item.uID);
        this.setItemEquipDes(gearText(gear));
      }
    },
    onClickPane(original,event) {
      original.call(this,event);
      const gear=eq(event.node.eqid);
      if (gear) this.setItemEquipDes(gearText(gear));
    }
  };
  function gearText(gear) {
    return [gear.name,...gear.attributes.map(a => a.name + '　' + a.value)].join('\n');
  }
  ctx.overrides.RogueItemCell = {
    updateData(original) {
      const card = this.selectIndex === 2 && run.treasures.find(c => c.id === this.data.itemId);
      if (card) {
        const native=cfg.getItem(card.id,'rogue_item');
        if (native && card.id!==25) original.call(this);
        else {
          this.setItemNum(card.count);
          this.redMark.active = false;
        }
        const title = this.titleLabel.getComponent(cc.Label);
        title.overflow = cc.Label.Overflow.SHRINK;
        title.enableWrapText=false;
        title.string=card.name;
        this.titleLabel.color=req('RogueUtil').RogueUtil.getColor(native?.rare ?? card.star);
        return;
      }
      original.call(this);
      if (this.selectIndex === 1) {
        const gear = eq(this.data.uID);
        this.titleLabel.getComponent(cc.Label).string = gear.name;
        this.btn.getComponentInChildren(cc.Label).string = gear.equipped ? '已装备' : '装备';
      }
    },
    updateEvent(original,selected) {
      original.call(this,selected);
      this.btn.getComponent(cc.Button).interactable = true;
      if (this.selectIndex !== 1) return;
      const gear=eq(this.data.uID);
      this.btn1.active = false;
      this.btn2.active = false;
      this.btn.getComponent(cc.Button).interactable = !gear.equipped;
    }
  };
  ctx.overrides.QuickItemsUI = {
    divisionItem() {
      this._itemDataList=role.getSetQuickItems(); this.addItem(this._itemDataList);
      this.sv.height=this.view.height=Math.min(480,60*this._itemDataList.length);
      this.btnAdd.y=this.sv.y-this.sv.height-20;
    }
  };
  ctx.overrides.QuickUseItemUI = {
    divisionItem(original,type) {
      this._itemDataList=role.getQuickUseItem(type);
      if (req('LoginMgr').LoginMgr.judgeLangEn()) this.content.getComponent('UISuperLayout').total(this._itemDataList.length);
      else this.addItem(this._itemDataList);
    },
    selectItemEvent(original,event,data) { role.addQuickUseItem(this._itemDataList[data.tag].id); },
    onUpdateItemListEvent() { this.divisionItem(this.itemTypeValue); }
  };
  ctx.overrides.QuickItemRender = {
    updateData() {
      this.numLabel.getComponent(cc.Label).string=String(info.getItemNum(this.data.id));
      this.tagLabel.getComponent(cc.Label).string=this.data.rank;
      this.tagLabel.active=true;
      this.titleLabel.getComponent(cc.Label).string=lang.getText(cfg.getItem(this.data.id,'item').Name);
      this.btn.getComponentInChildren(cc.Label).string=lang.getText(3949);
      this.btn.active=!!this.data.no;
    },
    selectUseEvent() { role.removeQuickUseItem(this.tag); }
  };
  ctx.overrides.QuickUseRender = {
    updateData() {
      const item=this.data, rank=role.getCurQuickUseItems().indexOf(item.id)+1;
      this.titleLabel.getComponent(cc.Label).string=lang.getText(cfg.getItem(item.id,'item').Name);
      this.numLabel.getComponent(cc.Label).string='x'+item.num;
      this.order.active=rank>0;
      this.order.getComponent(cc.Label).string=String(rank);
      this.node.getComponent(cc.Button).interactable=!rank;
    }
  };
  const menu=cc.instantiate(assets.RogueMenuBg);
  ownerByNode.set(menu,ctx);
  const page=menu.getComponent('RogueMenuBg') || menu.addComponent('RogueMenuBg');
  page.setData({main:nav.main});
  menu.addComponent(cc.BlockInputEvents);
  root.addChild(menu);
  menu.setPosition(0,0);
  return ctx;
}
