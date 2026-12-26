import {installRole} from './features/role.js';
import {installRoleEntry} from './features/role-entry.js';
import {installScenes} from './features/scenes.js';
import {installWorkshop} from './features/workshop.js';
import {installTeam} from './features/team.js';
import {installShore} from './features/shore.js';
import {installActors} from './features/actors.js';
import {installInventory} from './features/inventory.js';
import {installPvp} from './features/pvp.js';
import {installCrossMatch} from './features/cross-match.js';
import {installSpringSword} from './features/spring-sword.js';
import {installLunarPalace} from './features/lunar-palace.js';
import {installKoiActivity} from './features/koi-activity.js';
import {installGoldLottery} from './features/gold-lottery.js';
import {installAnimation} from './features/animation.js';
import {installGroupBattle} from './features/group-battle.js';
import {installRogueTraining} from './features/rogue-training.js';
import {installOnline} from './features/online.js';
import {installProgression} from './features/progression.js';
import {installGameplay} from './features/gameplay.js';
import {installTower} from './features/tower.js';
import {installServices} from './features/services.js';
import {installCrossChat} from './features/cross-chat.js';
import {installRealmLabels} from './features/realm-labels.js';
import {installActivities} from './features/activities.js';
import {installActivityWeather} from './features/activity-weather.js';
import {installInn} from './features/inn.js';
import {installSoloBattle} from './features/solo-battle.js';
import {installTraining} from './features/training.js';
import {installAgeConsumables} from './features/age-consumables.js';
import {installSpecialBattles} from './features/special-battles.js';
import {installWoodTraining} from './features/wood-training.js';
import {installItemUse} from './features/item-use.js';
import {createRPC} from './core/rpc.js';
import {installMartialModules} from './features/martial-modules.js';
import {installAchievements} from './features/achievements.js';
function installLockShortcut(req) {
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
}
export function installSystems(){
 const req=window.__require,S=window.LocalGame,rpc=createRPC(req),context={req,S,rpc};
 installRoleEntry(context);
 installActivityWeather(context);
 installLunarPalace(req);
 installGoldLottery(req);
 globalThis.MapleGemReflection.install(req);
 S.installSkillOrder(req);S.installCombatRules(req);installProgression(req);
 installLockShortcut(req);
 installRole(context);installScenes(context);installWorkshop(context);installAnimation(context);installTeam(context);installActors(context);installInventory(context);installPvp(context);installOnline(req);
 installSoloBattle(context);
 installGroupBattle({...context,TeamLvFightModel:req('TeamLvFightModel').TeamLvFightModel,BattleMgr:req('BattleMgr').BattleMgr,CopyFightModel:req('CopyFightModel').CopyFightModel});
 installRogueTraining(context);installGameplay(context);installTower(context);installServices(context);installCrossChat(context);installRealmLabels(context);installActivities(context);installInn(context);installAchievements(context);installTraining(context);installAgeConsumables(context);installSpecialBattles(context);installWoodTraining(context);installItemUse(context);
 installKoiActivity(req);installSpringSword(req);installCrossMatch(context);installMartialModules(context);
 installShore(context);
}
