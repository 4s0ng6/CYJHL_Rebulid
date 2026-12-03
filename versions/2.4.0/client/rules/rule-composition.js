(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./shengyuan-artifacts.js'),require('./native-school-data.js'),require('./four-school-data.js'),require('./five-school-data.js'),require('./grasp-additions-data.js'),require('./final-grasp-data.js'));
  else root.MapleRuleComposition=factory(root.MapleShengyuanArtifacts,root.MapleNativeSchoolData,root.MapleFourSchoolData,root.MapleFiveSchoolData,root.MapleGraspAdditions,root.MapleFinalGrasp);
})(globalThis,function(artifacts,native,four,shared,additions,final){
  'use strict';
  // One composition order for browser and server. Public version/build numbers
  // are independent; a frozen replay selects this exact internal rule view.
  return function compose(view,version){
    // Browser installs expose seven-school text through getText; lang.dic
    // remains the captured dictionary. Server views already include it.
    const texts={...shared.texts,...view.texts};
    if(version!==artifacts.VERSION)throw Error('旧计算版本不受支持');
    const enhanced=native.createOverlay(view.tables,texts);
    const result=four.createOverlay(enhanced.tables,enhanced.texts,shared);
    // New grasp armor debuffs use the monkey staff's original immunity route.
    // Keep their percentage defense calculation and shared strongest refresh.
    const source=result.tables.buff[2018],armorID=shared.buffIDs.suijia;
    if(source?.Effect!==20||source.DataN?.[0]!==49||source.Type!==1||source.IsDebreak!==1||source.IsResist!==0)throw Error('猴棍碎甲规则来源改变');
    result.tables.buff[armorID]={...result.tables.buff[armorID],IsDebreak:source.IsDebreak,IsResist:source.IsResist,localImmunityReference:2018};
    result.texts[result.tables.buff[armorID].Description]='防御百分比降低，持续3回合，不可驱散、不可抵抗，可被免疫。';
    for(const trickID of shared.group('guishen').trickIDs){const row=result.tables.skill_Trick[trickID];result.texts[row.Trick_skill_des]=result.texts[row.Trick_skill_des].replace('可驱散、可抵抗','不可驱散、不可抵抗');}
    result.tables.localWarVampVersion=1;
    const g=shared.group('yuwei'),id=g.trickIDs[4],row=result.tables.skill_Trick[id];
    result.texts[row.Trick_skill_des]='无双期间，本门直接攻击获得40%吸血。\r\n'+result.texts[row.Trick_skill_des];
    return final.createOverlay(additions.createOverlay(result,shared,native,four),shared,native,four);
  };
});
