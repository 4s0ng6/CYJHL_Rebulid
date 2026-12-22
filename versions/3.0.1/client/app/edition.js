// The base kit leaves this entry empty. Import order matches server/rule-set.json.
import {state} from './core/state.js';
import '../rules/local-extras.js';
import '../rules/training-dummies.js';
import '../rules/five-school-data.js';
import '../rules/five-school-combat.js';
import '../rules/five-school-advanced.js';
import '../rules/seven-school-extra.js';
import '../rules/shengyuan-artifacts.js';
import '../rules/native-school-data.js';
import '../rules/native-school-combat.js';
import '../rules/four-school-data.js';
import '../rules/four-school-combat.js';
import '../rules/grasp-additions-data.js';
import '../rules/final-grasp-data.js';
import '../rules/final-grasp-combat.js';
import '../rules/final-grasp-poison.js';
import '../rules/shadow-blades.js';
import '../rules/overlord-blade.js';
import '../rules/fire-blade.js';
import '../rules/rule-composition.js';
import {installFiveSchoolGrasp} from './features/five-school-grasp.js';
import {installAchievements} from './features/achievements.js';
import {installTrainingDummies} from './features/training-dummies.js';

state.extras = globalThis.MapleLocalExtras;
state.installTrainingDummies = installTrainingDummies;
state.installLockShortcut = req => {
  const lock = req('NPC94').NPC94.prototype, open = lock.reaction;
  lock.reaction = function (...args) {
    const gearId = this.origritNpcId;
    if (!req('CFMgr').getItem(gearId,'gear')) return open.apply(this,args);
    req('Alert').default.show('选择天机锁操作', [
      {flag:0,name:'开锁'}, {flag:1,name:'跳过机关'}, {flag:2,name:'取消'},
    ], choice => {
      if (choice === 0) open.apply(this,args);
      if (choice === 1) req('Net').Net.sendMsg('OpenGearReq',{gearId});
    });
  };
};
state.installAchievements = installAchievements;
state.installGraspPatch = (req) => {
  const patch = globalThis.MapleRuleComposition;
  installFiveSchoolGrasp({req, S:state, patch});
  patch.installCombat(req);
  return patch.replay;
};
