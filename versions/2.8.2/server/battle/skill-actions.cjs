// Read-only selection checks matching the original BtScPanelBase skill menu.
// State-granted replacements (Ef286), gems and copied skills live outside
// getCurrentUltimateSkills(). Never infer ownership from getSkill() alone.
const O=require('../original.cjs');
const INTERNAL_SKILLS=new Set([1921,1922,1923,1993,1986,1988,2082,2124,2165]);
function validate(actor,skillID,outwit=0){
  const cf=O.originalRequire('CFMgr'),cfg=cf.getItem(skillID,'skill');
  if(!Number.isSafeInteger(skillID)||!cfg)return '战斗技能参数无效';
  if(!actor?.getSkill(skillID))return '未持有该战斗技能';
  const normal=Number(actor.attackSkillEquipped)===skillID;
  const available=[...actor.getCurrentAllSkills(),...(actor.copiedSkillCandidates||[]),...(actor.copiedSkills||[])].map(Number);
  const opening=cfg.Type1===4 && outwit===skillID && actor.outwitSkill===skillID && actor.battleSystem?.outwit;
  if(!normal&&!opening&&!available.includes(skillID))return '未持有该战斗技能';
  if(INTERNAL_SKILLS.has(skillID))return '不能直接选择派生战斗技能';
  // Native normal attacks bypass isUltSkillAvail. Sealing and ultimate
  // prerequisites must not turn a legal basic attack into a rejected replay.
  if(normal)return null;
  if(actor.sealing&&!cfg.SpecialCast?.[0]&&!actor.sealedSkillId[skillID])return '该战斗技能被封印';
  const condition=cf.getItem(skillID,'skill_condition')?.usecondition;
  if(!actor.isCopiedSkill(skillID)&&condition?.length&&actor.getSkillLv(condition[1])<condition[2])return '战斗技能前置未满足';
  const rules=cf.localFiveSchoolCombat,mpAvailable=rules?.canUseAtActionStart?rules.canUseAtActionStart(actor,skillID):actor.isMpAvailable(skillID);
  if(actor.getSkillCDLeft(skillID)>0||!actor.isUltimateSkillAvailable(skillID)||!mpAvailable)return '战斗技能尚不可用';
  return null;
}
module.exports={validate};
