// Capture every consumer-facing config in one original-client evaluation.
// Existing aliases are deliberately explicit: upstream spelling is protocol data.
module.exports = {
  'tables.json': ['tasknew','npc','drop','shop','item','skill','creat_role','basic_attribute','map','protoidmap','constant','level','master','fight_initial','fight_award'],
  'systems.json': ['acupoint','meridians','equip_up','equip_uppay','equip_pay','equip_random','random_attribute','fixed_equ','luckywash','washprice','ex_property','gemattribute','gemcombine','fuben','fubennpc','fubennpcdrop','copyconstant','dynamicmap','gear','copycollection','skill_condition','feat','StoryChapter','StoryEnding','master_book'],
  'equipment-extra.json': ['weaponskin','weaponskin_sp','equip_punch','gemsprice','gemattribute','gemrefineattribute','gemrefine','gemgenerate'],
  'client-extra.json': ['degree','DegreeEffect','ActconfigNew','trick_color','skill_quality_level'],
  social: ['fashionall','mount','Friend','Friend_attribute','Friend_skill','Friend_task','friend_affection','partnerfashion','partnerfashionshop','face','baseface','level_sever','skill_level','alone','likability','userInfo'],
  extended: ['player_title','suit','equip_suit','status'],
  skills: {quality:'skill_quality',tricks:'skill_Trick',ill:'illustartion',qualityLevel:'skill_quality_level'},
};
