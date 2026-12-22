(function (root) {
  'use strict';
  const commonJS = typeof module === 'object' && module.exports;
  const client = root.LocalGame || {};
  const load = (name, browserModule) => commonJS ? require('./' + name + '.js') : browserModule;

  const artifacts = load('shengyuan-artifacts', root.MapleShengyuanArtifacts);
  const shared = load('five-school-data', root.MapleFiveSchoolData);
  const native = load('native-school-data', root.MapleNativeSchoolData);
  const four = load('four-school-data', root.MapleFourSchoolData);
  const additions = load('grasp-additions-data', root.MapleGraspAdditions);
  const final = load('final-grasp-data', root.MapleFinalGrasp);
  const shadow = load('shadow-blades', root.MapleShadowBlades);
  const overlord = load('overlord-blade', root.MapleOverlordBlade);
  const fire = load('fire-blade', root.MapleFireBlade);

  function project(view) {
    const nativeView = native.createOverlay(view.tables, view.texts);
    const fourView = four.createOverlay(nativeView.tables, nativeView.texts, shared);
    const reference = fourView.tables.buff[2018], armorID = shared.buffIDs.suijia;
    if (reference?.Effect !== 20 || reference.DataN?.[0] !== 49 || reference.Type !== 1 ||
        reference.IsDebreak !== 1 || reference.IsResist !== 0) throw Error('猴棍碎甲规则来源改变');
    fourView.tables.buff[armorID] = {...fourView.tables.buff[armorID], IsDebreak:reference.IsDebreak,
      IsResist:reference.IsResist, localImmunityReference:2018};
    const supplemental = additions.createOverlay(fourView, shared, native, four);
    const revised = final.createOverlay(supplemental, shared, native, four);
    return fire.createOverlay(overlord.createOverlay(shadow.createOverlay(revised)));
  }

  // One acquisition catalogue for the UI, the world, Wuliang and inner fusion.
  const schools = [shared, four, final];
  const provider = id => schools.find(data => data.school(id));
  const school = id => provider(id)?.school(id);
  const initialKnacks = (id, stage) => provider(id).initialKnacks(id, stage);
  function createOverlay(tables, texts) {
    const first = shared.createOverlay(tables, texts);
    return artifacts.createOverlay(first.tables, first.texts, project);
  }

  const matches = new Map();
  for (const [data, groups] of [
    [shared, {foxin:[1119,1034,1117], qingshan:[1116], anluo:[1119], guiyuan:[1125]}],
    [four, {fumosuo5:[1034,1117,1119]}],
    [final, {tangshi2:[1120], tangshi3:[1120], tangshi4:[1120], xiuju3:[1118]}]
  ]) {
    for (const [key, inners] of Object.entries(groups))
      for (const id of data.group(key).trickIDs) matches.set(id, inners);
  }
  const matchingInners = id => matches.get(id);

  // Use the native spell for all other grades of 万花鞭法.
  function installWhip(req) {
    const factory = req('SpellFactory'), create = factory.createSpell;
    factory.createSpell = function(id, ...args) {
      if (Number(id) !== 10374) return create.call(this, id, ...args);
      const spell = create.call(this, 10373, ...args);
      spell.id = 10374;
      spell.applyToSkill = function(skill) {
        this.callback = coeff => { coeff.multiplier += .01 * this.get('parameterM')[0]; };
        skill.dmgEnhancements.push(this.callback);
      };
      return spell;
    };
  }

  const combat = [
    [load('five-school-combat', client.installFiveSchoolCombat), shared],
    [load('five-school-advanced', client.installFiveSchoolAdvanced), shared],
    [load('seven-school-extra', client.installSevenSchoolExtra), shared],
    [load('native-school-combat', client.installNativeSchoolCombat), native],
    [load('four-school-combat', client.installFourSchoolCombat), four],
    [load('final-grasp-combat', client.installFinalGraspCombat), final],
    [load('final-grasp-poison', client.installFinalGraspPoison), final]
  ];
  const installed = new WeakSet();
  function installCombat(req) {
    const cf = req('CFMgr');
    if (installed.has(cf)) return;
    installWhip(req);
    artifacts.installNative(req);
    for (const [install, data] of combat) install(req, data);
    shadow.installCombat(req);
    overlord.installCombat(req);
    fire.installCombat(req);
    installed.add(cf);
  }

  const patch = Object.freeze({
    definitions:shared, replay:artifacts, school, initialKnacks, matchingInners,
    createOverlay, installConfig:req => shared.install(req, createOverlay), installCombat
  });
  if (commonJS) module.exports = patch;
  else root.MapleRuleComposition = patch;
})(globalThis);
