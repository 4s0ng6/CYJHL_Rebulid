(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.MapleFiveSchoolData=api;
})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  // Keep existing group IDs stable. These local rules supplement the captured tables without modifying
  // the original resource bytes. IDs 9200000..9299999 are reserved by this module.
  const VERSION='seven-school-v2', QUALITY_NAMES=['初','通','巧','精','极'];
  const V={
    hit15:[2,4,6,10,15],hit20:[4,8,12,16,20],parry20:[2,4,7,10,20],parry30:[3,6,10,15,30],parry40:[4,8,14,20,40],
    pct10:[2,4,6,8,10],pct15:[3,6,9,12,15],pct20:[4,8,12,16,20],pct25:[5,10,15,20,25],pct30:[6,12,18,24,30],pct40:[8,16,24,32,40],pct50:[10,20,30,40,50],chance:[20,40,60,80,100],
    staff:[1.6,3.2,4.8,6.4,8],levelHit:[4,8,12,16,20],mpCost:[570,540,510,480,450],markDamage:[.6,1.2,1.8,2.4,3],markCap:[6,7,8,9,10],healResist:[10,20,30,40,50],recovery600:[.5,1,1.5,2,3],
    penetration:[3,4,5,6,7],souls:[1,1,2,2,3],fullMatch:[.24,.48,.72,.96,1.2],partialMatch:[.1,.2,.3,.4,.5],warVamp:[0,0,0,0,40]
  };
  const schoolRows=[
    [1800,'如意棍法',2,[0,20,1628],5,[1,2,3,3,2]],
    [2083,'灭绝十字刀',1,[20,500,2480],5],
    [1087,'六极指法',1,[20,500,2480],5],
    [2559,'战神戟法',2,[0,20,1628],5],
    [1099,'九天剑诀',2,[0,20,1628],5],
    [1086,'断情殇神掌',2,[0,20,1628],6,[1,2,2,3,3,3]],
    [1092,'惊鸿指法',2,[0,20,1628],5]
  ];
  const schools=schoolRows.map((r,i)=>({id:r[0],name:r[1],startQuality:r[2],costs:r[3],count:r[4],stages:r[5]||[1,2,2,3,3],index:i+1,groupKeys:[]}));
  const spec=[
    ['ruyiAccuracy','灵台照影',{hit:'hit20',parry:'parry30'},p=>'如意棍法及本门绝招命中提高'+p.hit+'点，使用本门时拆招提高'+p.parry+'点。'],
    ['qianjun','千钧藏势',{damage:'pct10',hit:'hit15'},p=>'主动擎天一柱后获得【千钧】，持续2回合。下一次主动普攻首击必定惊天一击，该击伤害提高'+p.damage+'%、命中提高'+p.hit+'点，施展后消耗；连环第二击沿原规则。'],
    ['fanjiang','翻江倒海',{chance:'pct30'},p=>'主动乾坤乱舞后，接下来3次主动普攻的连环概率提高'+p.chance+'个百分点，最高100%。每次完整普攻消耗一次，重获刷新为3次。'],
    ['dinghai','定海镇岳',{reduction:'pct20'},p=>'主动擎天一柱或乾坤乱舞后获得1层【定海】，最多2层，整个状态持续3回合，重获刷新。每层使一次敌方完整主动攻击的直接伤害降低'+p.reduction+'%；有效受击消耗1层。'],
    ['foxin','佛心无碍',{staff:'staff',hitCap:'levelHit'},p=>'装备罗汉涅槃功、易筋经或洗髓经时，免除原佛门伤害惩罚，棍系数提高'+p.staff+'。命中随如意与该内功有效等级提高，取较低等级，500级时最高'+p.hitCap+'点。原反伤防护保留。'],
    ['shiziAccuracy','析隙明锋',{hit:'hit20',parry:'parry30'},p=>'灭绝十字刀、本门绝招及破敌命中提高'+p.hit+'点，使用本门时拆招提高'+p.parry+'点。'],
    ['guanxi','寸隙必争',{chance:'chance',extraChance:'pct10'},p=>'主动普攻首击的原施印概率提高'+p.extraChance+'个百分点。命中后若原概率失败，获得【观隙】；下次主动首击命中且原概率仍失败时，有'+p.chance+'%概率补施印记，随后消耗观隙。'],
    ['huifeng','纵横开阖',{damage:'pct30',hit:'hit20'},p=>'主动灭绝十字斩从任一目标实际消耗至少2层普通印记后获得【回锋】。下一次主动刀风破阵伤害提高'+p.damage+'%、命中提高'+p.hit+'点，施展后消耗，不叠层。'],
    ['xurui','藏锋蓄锐',{reduction:'pct15',cap:'markCap'},p=>'原【蓄锐】期间，受到敌方直接伤害降低'+p.reduction+'%。装备本诀时，原固化印记可累积至'+p.cap+'层，每层原易伤保持；普通印记与破绽仍最多5层。'],
    ['duanxu','印尽归寂',{damagePerMark:'markDamage',healReduction:'healResist'},p=>'灭绝十字斩每实际消耗1层普通印记，本次伤害提高'+p.damagePerMark+'%，最多5层。消耗满5层且命中后附加【断续】：生命与内力回复效果降低'+p.healReduction+'%，持续3回合，可驱散、可抵抗。'],
    ['liujiAccuracy','凝气成锋',{hit:'hit15',parry:'parry20'},p=>'六极指法及本门绝招命中提高'+p.hit+'点，使用本门时拆招提高'+p.parry+'点。'],
    ['zhouliu','周天回流',{mpCost:'mpCost'},p=>'强化普攻基础耗内由600降至'+p.mpCost+'，原强化幅度保持。其他费用修正沿原规则，内力不足时使用原免费普攻，不影响两项绝招费用。'],
    ['guanmai','分脉并行',{damage:'pct20'},p=>'每完成一次主动强化普攻，获得1层【贯脉】，最多3层。满3层时，下一次主动六极冲穴消耗全部贯脉，本次伤害提高'+p.damage+'%；不足3层不消耗。'],
    ['yanghen','纯阳留痕',{vulnerability:'pct15'},p=>'主动纯阳剑气命中后，其原眩晕在附加时被免疫或抵抗，则附加【阳痕】：受到的直接伤害提高'+p.vulnerability+'%，持续3回合，所有攻击者共享。可驱散，不进行概率抵抗，仍受全部负面免疫限制。'],
    ['guiyuan','六极归元',{recovery600:'recovery600'},p=>'主动六极冲穴后获得【归元】，从下一回合开始回复内力，共2次，配玄溟秘术改为3次。基础比例随等级成长，600级每次'+p.recovery600+'%，再按原境界与回复抑制折算；配凌波逍遥步倍率变为200%。'],
    ['zhanshenAccuracy','横戟凌云',{hit:'hit20',parry:'parry30'},p=>'战神戟法、本门绝招及原追击命中提高'+p.hit+'点，使用本门时拆招提高'+p.parry+'点。'],
    ['zhanyi','战意不绝',{chance:'chance'},p=>'普通形态下，主动本门普攻或绝招后，若本次未通过原机制获得战魂且未入无双，有'+p.chance+'%概率补入1层战魂。每次完整主动施展最多补1层，不累计失败次数。'],
    ['cuifeng','摧锋陷阵',{costReduction:'chance'},p=>'无双期间，主动无双乱舞与辕门射戟的本招内力消耗降低'+p.costReduction+'%。每次成功进入无双时，立即驱散自身全部可驱散减益一次。'],
    ['yuwei','百战余威',{hit:'hit20',damage:'pct30',reduction:'pct15',lifesteal:'warVamp'},p=>'无双期间，受到敌方主动攻击的直接伤害降低'+p.reduction+'%。无双自然结束后获得【余威】：本门伤害提高'+p.damage+'%、命中提高'+p.hit+'点，持续3回合；再入无双清除。'],
    ['guishen','鬼神辟易',{duration:'penetration',armor:'pct10',souls:'souls'},p=>'主动辕门射戟攻击判定前对原目标施加原【穿透】，持续'+p.duration+'回合；命中伤害后附加【碎甲】：防御降低'+p.armor+'%，持续3回合，可驱散、可抵抗。无双自然结束后获得'+p.souls+'层战魂，每个无双实例一次。'],
    ['jiutianAccuracy','澄心见微',{hit:'hit20',parry:'parry40'},p=>'九天普攻、四式及原识破反攻命中提高'+p.hit+'点，使用本门时拆招提高'+p.parry+'点。'],
    ['jianqi','剑气纵横',{hit:'hit20',damage:'pct40'},p=>'九天普攻及原识破反攻伤害提高'+p.damage+'%、命中提高'+p.hit+'点；反攻不叠加剑出无滞。'],
    ['jianchu','剑出无滞',{hit:'hit20',damage:'pct40'},p=>'主动破天式、惊雷式、潜龙式、风云式伤害提高'+p.damage+'%、命中提高'+p.hit+'点，无出招顺序要求。技能系数加成只计一次。'],
    ['guanzhao','观招入微',{vulnerability:'pct10'},p=>'主动九天剑式攻击判定前对主目标施加2回合原【穿透】；命中伤害后附加1层【剑隙】，每层公共直接易伤'+p.vulnerability+'%，最多2层，持续3回合，可驱散、可抵抗。触发冷却3个自身回合。'],
    ['jianxin','剑心反照',{damage:'pct30'},p=>'开战获得1层【剑心】，主动普攻或剑式收招加1层，识破成功补满2层，持续3回合，重获刷新。满层后的下次主动剑式消耗全部，使该招伤害提高'+p.damage+'%、不可普通招架或识破、本次冷却减1回合（最低1）；收招再加1层。'],
    ['duanqingAccuracy','断念照心',{hit:'hit20',parry:'parry30'},p=>'断情殇神掌及本门绝招命中提高'+p.hit+'点，使用本门时拆招提高'+p.parry+'点。'],
    ['qiushui','秋水凝眸',{hit:'hit20',costReduction:'pct50'},p=>'主动望穿秋水命中提高'+p.hit+'点、基础内力消耗降低'+p.costReduction+'%。本次成功附加的原1回合呆若木鸡不可驱散，仍可抵抗和免疫。'],
    ['qingshen','情深不寿',{damage:'pct20',sadDamage:'pct25'},p=>'本门主动普攻与主动万念俱灰伤害提高'+p.damage+'%，施展时处于悲痛欲绝则改为'+p.sadDamage+'%，不作用于自动绝杀。装备宝典及其分重，或真阳配我见青山时整条不生效。'],
    ['aier','哀而不伤',{reduction:'pct15'},p=>'非悲痛欲绝时，受到敌方主动攻击的直接伤害降低'+p.reduction+'%；悲痛结束不再生成本门原眩晕副作用。装备宝典及其分重，或真阳配我见青山时整条不生效。'],
    ['qingshan','我见青山',{match:'fullMatch',resist:'pct15',reduction:'pct25'},p=>'装备真阳不灭功且符合原匹配等级时，取得完整宝典的断情联动：匹配项'+p.match+'、免疫原悲痛结束分支与情绪行动限制、负面抵抗提高'+p.resist+'点、原通用减伤提高'+p.reduction+'点；情深不寿与哀而不伤互斥失效。'],
    ['anluo','黯罗玩家',{match:'partialMatch',resist:'pct15',reduction:'pct15'},p=>'装备罗汉涅槃功且符合原匹配等级时，取得宝典四重的断情联动：匹配项'+p.match+'、免疫原悲痛结束分支、负面抵抗提高'+p.resist+'点、原通用减伤提高'+p.reduction+'点；可与情深不寿、哀而不伤搭配。'],
    ['tanzhiAccuracy','穿叶惊弦',{hit:'hit20',parry:'parry30'},p=>'惊鸿指法及本门绝招命中提高'+p.hit+'点，使用本门时拆招提高'+p.parry+'点。'],
    ['shouzhan','收展相应',{damage:'pct40',hit:'hit20',costReduction:'pct50'},p=>'展翼时主动飞雁回环伤害提高'+p.damage+'%；收翼时主动孤鸿巡天命中提高'+p.hit+'点、基础内力消耗降低'+p.costReduction+'%。按施展时形态判定。'],
    ['tanwu','弹无虚发',{damage:'pct30',hit:'hit20'},p=>'本门主动普攻伤害提高'+p.damage+'%、命中提高'+p.hit+'点，覆盖原连环。仍按原规则判断闪避，不赋予必中。'],
    ['yushi','孤鸿余势',{damage:'pct30',costReduction:'chance'},p=>'主动孤鸿巡天后获得【余势】，持续3回合。下一次主动飞雁回环或惊鸿一指伤害提高'+p.damage+'%、基础内力消耗降低'+p.costReduction+'%，施展后清除，落空也消耗。'],
    ['poxiao','惊鸿破霄',{damage:'pct30',ignoreDefense:'pct15'},p=>'主动惊鸿一指伤害提高'+p.damage+'%，本次结算无视目标'+p.ignoreDefense+'%防御。防御修正仅作用于本次目标结算，结束撤销。']
  ];
  const groups=[],tricks={},texts={},decoded={},byKey={},bySchool=Object.fromEntries(schools.map(s=>[s.id,s]));
  spec.forEach((s,n)=>{
    let offset=0;const school=schools.find(row=>{if(n<offset+row.count)return true;offset+=row.count;return false;}),index=n-offset+1,stage=school.stages[index-1];
    const g={key:s[0],name:s[1],schoolID:school.id,index,stage,groupID:9200001+n,trickIDs:[],params:[]};
    groups.push(g);byKey[g.key]=g;school.groupKeys.push(g.key);
    for(let q=1;q<=5;q++){
      const id=9210000+(n+1)*10+q,nameID=9230000+(n+1)*10+q,descriptionID=9240000+(n+1)*10+q;
      const params={};for(const [key,value] of Object.entries(s[2]))params[key]=V[value][q-1];
      g.params.push(params);g.trickIDs.push(id);
      // These descriptions are shared by native RichText and plain Label
      // consumers. Keep the native paragraph format; color and quality icons
      // remain the responsibility of the original panels and trick_color.
      texts[nameID]=g.name+'-'+QUALITY_NAMES[q-1];
      texts[descriptionID]=s[3](params).replace(/([。；])(?=.)/g,'$1\r\n');
      // Unknown spell type falls back to native Spell, whose empty actions are
      // safe. Actual effects belong to the shared battle adapter, not a clone
      // of an unrelated native spell.
      tricks[id]={ID:id,nameID,Trick_quality:q,Trick_use_quality:stage,Trick_skill_id:0,Trick_skill_des:descriptionID,
        Trick_des_group:g.groupID,Trick_use_skill:[school.id],item_quantity:[5,25,50,125,250][q-1]*[1,2,4][stage-1],
        type:0,skill:[],parameterN:[],parameterM:[],add:[]};
      decoded[id]={group:g,grade:q,params};
    }
  });
  const buffSpecs=[
    ['qianjun','千钧','下一次主动普攻首击使出惊天一击并获得口诀加成。',2,0,1,'BF1042',0],
    ['dinghai','定海','抵御一次敌方主动攻击；整个状态共用3回合期限，受击消耗1层。',2,0,2,'BF1006',0],
    ['huifeng','回锋','下一次主动刀风破阵的伤害与命中提高。',2,0,1,'BF1042',0],
    ['fengli','锋厉','下一次本门追击的伤害提高。',2,0,1,'BF1042',0],
    ['yuwei','余威','无双自然结束后，本门伤害与命中暂时提高。',2,0,1,'BF1027',0],
    ['guiyuan','归元','在接下来的自身行动开始时回复内力。',2,0,1,'BF1042',0],
    ['jianxin','剑心','满两层时强化下一次主动九天剑式。',2,0,2,'BF1042',0],
    ['duanxu','断续','生命与内力回复效果降低。',1,1,1,'BF1006',82],
    ['yanghen','阳痕','受到的直接伤害提高，所有攻击者均可受益。',1,0,1,'BF1006',25],
    ['jianxi','剑隙','受到的直接伤害提高，至多两层共享3回合期限。',1,1,2,'BF1006',25],
    ['suijia','碎甲','防御百分比降低，持续3回合。',1,1,1,'BF1006',2],
    ['yushi','余势','下一次主动飞雁或一指获得增伤和基础减耗。',2,0,1,'BF1042',0],
    ['dqImmunity','断情联动','沿原名单免疫情绪状态。',2,0,1,'0',12],
    ['dqResist','断情联动','负面抵抗提高。',2,0,1,'0',20],
    ['dqReduction','断情联动','原通用减伤提高。',2,0,1,'0',20],
    ['zongheng','纵横','本门增伤，命中附加2回合穿透，普攻必定施印。',2,0,1,'BF1042',0],
    ['guanxi','观隙','主动普攻首击命中未施印时，消耗观隙补加破绽与十字印记。',2,0,1,'BF1042',0]
  ];
  const buffIDs={},buffs={};
  buffSpecs.forEach((s,n)=>{
    const id=9290001+n,Name=9250001+n,Description=9260001+n;
    buffIDs[s[0]]=id;texts[Name]=s[1];texts[Description]=s[2];
    buffs[id]={BuffID:id,Name,Type:s[3],Effect:s[7],DataN:[],DataM:[],diejia:s[5],ReplaceLevel:1,withbuff:[],
      interval:1,round:99999,Description,diejiaDescription:Description,IsDebreak:0,IsResist:s[4],SkillLevel:0,TypeTag:[],
      EffectDes:0,actnum:0,act:'0',hit:0,effect:'0',point:'0',ShowEff:0,icon:s[6],settleAct:'0',Nact:'0',Neffect:'0',
      head:'',skin:'',face:'',overlayCol:'',scale:[100,100],Npoint:'0',FullScreen:'',SkinColour:'',animation:'',buffscale:[100,100]};
  });
  for(const key of ['dqImmunity','dqResist','dqReduction']){const b=buffs[buffIDs[key]];b.Name=0;b.Description=0;b.diejiaDescription=0;b.IsDebreak=1;b.ReplaceLevel=0;}
  function group(key){return byKey[key]||null;}
  function school(id){return bySchool[Number(id)]||null;}
  function decodeTrick(id){return decoded[Number(id)]||null;}
  function gradeFromIds(ids,key){const g=group(key);if(!g)return 0;let best=0;for(const id of ids||[]){const d=decodeTrick(id&&typeof id==='object'?id.id:id);if(d?.group===g)best=Math.max(best,d.grade);}return best;}
  function initialKnacks(id,quality){return groups.filter(g=>g.schoolID===Number(id)&&g.stage===Number(quality)).map(g=>g.trickIDs[0]);}
  function defaultKnacks(id,quality){const s=school(id);return s?[0,1,3].slice(0,Math.max(0,Math.min(3,quality))).map(i=>group(s.groupKeys[i]).trickIDs[0]):[];}
  function clone(value){
    if(Array.isArray(value))return value.map(clone);
    if(!value||typeof value!=='object')return value;
    const result=Object.create(Object.getPrototypeOf(value));
    for(const key of Reflect.ownKeys(value)){const d=Object.getOwnPropertyDescriptor(value,key);if('value' in d)d.value=clone(d.value);Object.defineProperty(result,key,d);}
    return result;
  }
  function collision(table,id,kind){if(Object.prototype.hasOwnProperty.call(table||{},id))throw Error('七门领悟配置 ID 冲突: '+kind+' '+id);}
  const nativeSkillFields=['BigSkill','Hit','Hold','Respond','Passivetrigger','Group','Coefficient','SpecialCast'];
  // Native skill ID → [Description text ID, thirteen skill_quality fields].
  // Some translations omit a whole description or list different stats.
  const nativeAttributes = {
    1001: [10042,   '1,1,2,1,0,0,0,0,0,0,0,0,1.5'],
    1086: [10949,   '1.5,3,0,2,0,0,0,6000196,6000193,0,0,0,2'],
    1087: [12939,   '2,6,0,2,0,0,6000193,0,6000195,0,0,0,2'],
    1092: [10955,   '1.5,3,0,0,6000193,0,0,6000195,0,0,0,0,2'],
    1099: [10962,   '1.5,3,0,0,0,0,0,6000196,0,0,0,0,2'],
    1228: [11568,   '1.2,2,1,2,0,6000191,0,0,0,0,0,0,1.4'],
    1800: [12818,   '1.5,6,1.5,0,6000195,6000195,0,0,0,0,0,0,2'],
    1983: [6003417, '1.5,6,1.5,0,6000191,0,0,0,6000193,0,0,0,2'],
    2083: [6008088, '1.5,6,1,0,6000195,6000195,0,0,0,0,0,0,2'],
    2559: [6017898, '1.5,5,1,0,6000195,0,0,0,0,0,0,0,2.0']
  };
  function nativeAttributeSummary(parent){
    const source = nativeAttributes[parent?.ID];
    if (!source || source[0] !== parent.Description) throw Error('七门领悟的原属性来源已改变: '+parent?.ID);
    return source[1].split(',');
  }
  function validateNativeAttributes(tables, text){
    const grades = new Set(['6000191','6000192','6000193','6000194','6000195','6000196','6000288']);
    for (const id of Object.keys(nativeAttributes)) {
      const parent = tables.skill[id];
      const expected = nativeAttributeSummary(parent).flatMap((value, index) =>
        value === '0' ? [] : [text[6000178 + index] + (grades.has(value) ? text[value] : value)]);
      const original = text[parent.Description]?.split('\n')[1];
      if (original?.replace(/\s/g,'') !== expected.join(',').replace(/\s/g,''))
        throw Error('七门领悟无法识别原属性: '+id);
    }
  }
  function nativeMPAttributeLabel(tables){
    const reference=tables.skill_quality?.[1088]?.[3];
    const termMatches=reference&&[1,2,3].some(n=>{
      const term=reference['Attribute'+n+'AddDamege'];
      return Array.isArray(term)&&term.length===2&&term[0]===6&&term[1]===50;
    });
    const label=reference?.skill_quality_LvUP_des?.split(',')[8];
    if(!termMatches||label!=='6000193')throw Error('七门领悟内力显示依据已变更: 通杀拳三阶');
    return label;
  }
  function createOverlay(baseTables,baseTexts={}){
    if(!baseTables||!baseTables.skill)throw Error('七门领悟缺少原武学表');
    const mpAttributeLabel=nativeMPAttributeLabel(baseTables);
    const tables={...baseTables},localTexts={...baseTexts};
    const qualityIDs=new Set(Object.values(baseTables.skill_quality||{}).flatMap(group=>group?.quality?[group]:Object.values(group||{})).filter(row=>row&&typeof row==='object').map(row=>Number(row.id)));
    for(const key of ['skill_quality','skill_Trick','trick_group','buff','skill_Trick_Drop'])tables[key]={...(baseTables[key]||{})};
    for(const [id,value] of Object.entries(texts)){collision(baseTexts,id,'text');localTexts[id]=value;}
    for(const g of groups){
      collision(tables.trick_group,g.groupID,'trick_group');
      tables.trick_group[g.groupID]={group:g.groupID,icon:'Trick_Bamboo'};
      const dropID=9270000+groups.indexOf(g)+1;collision(tables.skill_Trick_Drop,dropID,'skill_Trick_Drop');
      tables.skill_Trick_Drop[dropID]={id:dropID,groupID:1,drop_group:g.groupID,drop_probability:200,skillid:g.schoolID};
    }
    for(const [id,value] of Object.entries(tricks)){collision(tables.skill_Trick,id,'skill_Trick');tables.skill_Trick[id]=clone(value);}
    for(const [id,value] of Object.entries(buffs)){collision(tables.buff,id,'buff');tables.buff[id]=clone(value);}
    for(const s of schools){
      const parent=baseTables.skill[s.id];if(!parent)throw Error('七门领悟缺少母武学: '+s.id);
      if(Number(parent.op_quality)!==s.startQuality||Number(parent.ed_quality)!==3)throw Error('七门领悟原阶数已变更: '+s.id);
      collision(tables.skill_quality,s.id,'skill_quality');
      const quality={maxVal:3};
      const baseSummary=nativeAttributeSummary(parent);
      for(let q=1;q<=3;q++){
        if(qualityIDs.has(9220000+s.index*10+q))throw Error('七门领悟配置 ID 冲突: skill_quality row '+(9220000+s.index*10+q));
        const currentSummary=baseSummary.slice();
        // Same native display grade as 通杀拳三阶's [6,50] MP term.
        // Conditional mantra bonuses belong in the equipped mantra panel;
        // they must not become unconditional mother-skill attributes here.
        if(s.id===1092&&q>=3)currentSummary[8]=mpAttributeLabel;
        const row={id:9220000+s.index*10+q,quality:q,group:s.id,knackid:defaultKnacks(s.id,q).at(-1),item_value:s.costs[q-1],
          skill_change:0,skill_quality_des:baseSummary.join(','),skill_quality_LvUP_des:currentSummary.join(','),
          Invalid:[],Corresponding:'0',name:0,collection_reward:'0',show_reward:'0'};
        // Do not copy another school's growth or the first feat over every feat.
        // Unspecified feat fields fall through to each original feat unchanged.
        for(const key of nativeSkillFields)if(Object.prototype.hasOwnProperty.call(parent,key))row[key]=clone(parent[key]);
        quality[q]=row;
      }
      tables.skill_quality[s.id]=quality;
    }
    return {tables,texts:localTexts,getTable:name=>tables[name],getItem:(id,name)=>tables[name]?.[id],
      getText:id=>Object.prototype.hasOwnProperty.call(localTexts,id)?localTexts[id]:String(id)};
  }
  texts[9260100]='本门普攻及飞雁回环、孤鸿巡天、惊鸿一指获得内力伤害基数项[6,50]，不改变攻击类型，不占口诀槽。';
  const installations=new WeakMap();
  function install(req, project=createOverlay){
    const cf=req('CFMgr'),lang=req('LangMgr'),prior=installations.get(cf);if(prior)return prior;
    const original={init:cf.init,getText:lang.getText};
    let overlay=null,baseTables=cf.dic,baseTexts;
    function apply(){
      if(overlay&&cf.dic===overlay.tables)return overlay;
      if(!cf.dic?.skill)return null;
      baseTexts=lang.dic||{};
      const next=project(cf.dic,baseTexts);
      // Bootstrap loads scripts3 before it parses the configuration. Replace
      // only the finished dictionary; native init and its grouping still run.
      baseTables=cf.dic;overlay=next;cf.dic=next.tables;return next;
    }
    const init=function(){const result=original.init.apply(this,arguments);if(this===cf)apply();return result;};
    function getText(id){
      const active=overlay?.texts||texts;
      // Inherited rows still belong to the current language and feature adapters.
      if (Object.hasOwn(active,id) && active[id] !== baseTexts?.[id]) return active[id];
      return original.getText.apply(this,arguments);
    }
    apply();cf.init=init;lang.getText=getText;
    const token={get tables(){return overlay?.tables||cf.dic;},get texts(){return overlay?.texts||texts;},
      getTable:name=>cf.getTable(name),getItem:(id,name)=>cf.getItem(id,name),getText:id=>lang.getText(id),
      uninstall(){
      if(installations.get(cf)!==token)return;
      if(overlay&&cf.dic===overlay.tables)cf.dic=baseTables;
      if(cf.init===init)cf.init=original.init;
      if(lang.getText===getText)lang.getText=original.getText;
      installations.delete(cf);
    }};
    installations.set(cf,token);return token;
  }
  function freeze(value,seen=new Set()){if(!value||typeof value!=='object'||seen.has(value))return value;seen.add(value);for(const v of Object.values(value))freeze(v,seen);return Object.freeze(value);}
  freeze(schools);freeze(groups);freeze(tricks);freeze(texts);freeze(buffs);freeze(buffIDs);freeze(V);
  return Object.freeze({VERSION,QUALITY_NAMES:Object.freeze(QUALITY_NAMES),schools,groups,tricks,texts,buffs,buffIDs,values:V,
    nativeSkillFields:Object.freeze(nativeSkillFields),nativeAttributeSummary,validateNativeAttributes,school,group,decodeTrick,gradeFromIds,initialKnacks,defaultKnacks,createOverlay,install});
});

