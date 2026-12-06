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

  function compose(view, version) {
    if (version !== artifacts.VERSION) throw Error('旧计算版本不受支持');
    // The browser exposes the first projection through LangMgr.getText.
    const nativeView = native.createOverlay(view.tables, {...shared.texts, ...view.texts});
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

  // Artifacts install their native damage hooks before both callers reach here.
  // Grasp wraps the same native operations in the same order in Cocos and Node.
  const combat = [
    [load('five-school-combat', client.installFiveSchoolCombat), shared],
    [load('five-school-advanced', client.installFiveSchoolAdvanced), shared],
    [load('seven-school-extra', client.installSevenSchoolExtra), shared],
    [load('native-school-combat', client.installNativeSchoolCombat), native],
    [load('four-school-combat', client.installFourSchoolCombat), four],
    [load('final-grasp-combat', client.installFinalGraspCombat), final],
    [load('final-grasp-poison', client.installFinalGraspPoison), final]
  ];
  compose.installCombat = function (req) {
    for (const [install, data] of combat) install(req, data);
    shadow.installCombat(req);
    overlord.installCombat(req);
    fire.installCombat(req);
  };
  if (commonJS) module.exports = compose;
  else root.MapleRuleComposition = compose;
})(globalThis);
