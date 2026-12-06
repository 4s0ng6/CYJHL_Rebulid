(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.MapleNativeSchoolData=api;})(globalThis,function(){
  'use strict';
  // Final specifications: research/2026-11-04-{杀猪太极如来领悟强化,天龙八音指法领悟重写};
  // only the still-current Snow Mountain section of the 2026-11-03 second batch.
  // Reuse native ownership IDs: no inventory conversion or duplicate skill grants.
  const VERSION='native-school-v2',PREVIOUS_VERSION='native-school-v1',qualityNames=['初','通','巧','精','极'];
  const schools=[1102,1000,1085,1268,1083];
  const families={1102:[1102,1151,1958,1959],1000:[1000,1035,1036,1037,1038],1085:[1085,1128,1259,1792],1268:[1268,1273,1274],1083:[1083,1126,1408]};
  const specs=[
    ['butcherAccuracy',1102,10811,1,'精湛刀工'],['suigu',1102,10816,2,'碎骨刀'],['jieniu',1102,10821,2,'庖丁解牛'],['daizai',1102,10826,3,'待宰羔羊'],['yuqi',1102,10831,3,'御气斩'],
    ['taijiAccuracy',1000,10001,1,'大象无形'],['dantian',1000,10006,2,'气沉丹田'],['pengjin',1000,10016,2,'太极掤劲'],['resolve',1000,10011,3,'四两千斤'],['yinyang',1000,10021,3,'阴阳化生'],
    ['rulaiAccuracy',1085,10166,1,'神佛不佑'],['fumo',1085,10176,2,'佛法伏魔'],['cibei',1085,10186,2,'我佛慈悲'],['qingjing',1085,10171,3,'清净凡尘'],['wubian',1085,10181,3,'佛法无边'],
    ['bayinAccuracy',1268,10476,1,'清音辨隙'],['qiren',1268,10481,2,'气贯琴弦'],['chuanxin',1268,10486,2,'魔音穿心'],['poshi',1268,10466,3,'知音破势'],['shazhen',1268,10471,3,'十面杀阵'],
    ['snowAccuracy',1083,11407,1,'白日参辰'],['yunxia',1083,11412,2,'云霞出海'],['rongjin',1083,11417,2,'落日熔金'],['shengsi',1083,11422,3,'生不如死'],['changhong',1083,11427,3,'气贯长虹']
  ];
  const ids={pengjin:9311001,poshi:9311002,shazhen:9311003,resolveCD:9311004};
  const groups=specs.map(([key,schoolID,first,stage,name])=>({key,schoolID,first,stage,name,trickIDs:Array.from({length:5},(_,i)=>first+i)}));
  const group=key=>groups.find(g=>g.key===key);
  const V={hit15:[2,4,6,10,15],hit20:[4,8,12,16,20],parry20:[2,4,7,10,20],parry30:[3,6,10,15,30],p20:[4,8,12,16,20],p15:[3,6,9,12,15]};
  function params(key,q,version=VERSION){if(q<1||q>5)return null;const i=q-1,p={grade:q};
    switch(key){
      case 'butcherAccuracy':case 'snowAccuracy':return {...p,hit:V.hit15[i],parry:V.parry20[i]};
      case 'taijiAccuracy':return {...p,hit:V.hit20[i],parry:V.parry30[i]};
      case 'rulaiAccuracy':return {...p,hit:V.hit20[i],parry:V.parry20[i]};
      case 'bayinAccuracy':return {...p,hit:6*q,parry:V.parry30[i]};
      case 'suigu':return {...p,k:4*q,cost:500-20*q};
      case 'jieniu':return {...p,k:4*q,cost:400-20*q};
      case 'yuqi':return {...p,k:3*q,cost:600-20*q,cd:q>=4?5:6};
      case 'daizai':return {...p,base:[5,6,8,10,15][i],slope:[5,6,8,10,10][i]};
      case 'dantian':return {...p,costReduction:4*q};
      case 'pengjin':return {...p,k:4*q};
      case 'resolve':return {...p,chance:10*q,remainingR2:4*q,ineligibleR2:2*q};
      case 'yinyang':return {...p,hit:4*q,ignore:3*q};
      case 'fumo':return {...p,chance:[20,25,30,40,45][i]};
      case 'cibei':return {...p,cost:500-20*q,cd:[8,8,7,6,6][i],reflect:6*q};
      case 'qingjing':return {...p,chance:[15,20,25,30,45][i]};
      case 'wubian':return {...p,cost:600-20*q,k:4*q,cleanse:[15,20,30,50,100][i]};
      case 'qiren':return {...p,k:4*q,cost:100};
      case 'chuanxin':return {...p,divisor:7-q,penetrateTurns:2+q,armor:2*q};
      case 'poshi':return {...p,...(version===PREVIOUS_VERSION?{ultimateIgnore:3*q,normalIgnore:q}:{ignore:2*q}),resist:3*q,f: q};
      case 'shazhen':return {...p,f:[1,1,2,2,3][i],k:q};
      case 'yunxia':return {...p,reflect:5*q};
      case 'rongjin':return {...p,hit:V.hit15[i]};
      case 'shengsi':return {...p,refund:8*q};
      case 'changhong':return {...p,drainBuffID:3439+q,postDrain:12*q/10,k:4*q};
      default:throw Error('未知原门领悟 '+key);
    }
  }
  const clone=value=>JSON.parse(JSON.stringify(value));
  function describe(g,q,original,version=VERSION){const p=params(g.key,q,version),native=original||'',prefix=`本门命中提高${p.hit}点、拆招提高${p.parry}点。`;
    switch(g.key){
      case 'butcherAccuracy':case 'taijiAccuracy':case 'rulaiAccuracy':return prefix+native;
      case 'snowAccuracy':case 'bayinAccuracy':return prefix;
      case 'suigu':case 'jieniu':return native.replace(/内力消耗\s*\d+/g,'内力消耗'+p.cost)+`\r\n本招伤害额外提高${p.k}%，基础内力消耗${p.cost}。`;
      case 'yuqi':return native.replace(/内力消耗\s*\d+/g,'内力消耗'+p.cost).replace(/冷却\s*\d+回合/g,'冷却'+p.cd+'回合')+`\r\n本招伤害额外提高${p.k}%，基础内力消耗${p.cost}，冷却${p.cd}回合。`;
      case 'daizai':return native.split('；')[0]+`；本门无视对方${p.base}%＋体型×${p.slope/100}%防御，与御气斩的无视防御加算。对手体型越小，受到其伤害越低，减伤幅度沿用本品质效果。`;
      case 'dantian':return `挤字诀内力比拼失败后的补判成功率提高${10*q}个百分点；挤、震、乱环、阴阳四诀基础内力消耗降低${p.costReduction}%。`;
      case 'pengjin':return native+`\r\n普通招架成功后获得【掤劲】：下一次主动本门绝招伤害提高${p.k}%，施展时消耗。持续2回合，不可叠加。`;
      case 'resolve':return `${p.chance}%概率化解符合原条件的攻击并返还伤害，冷却1次自身完整行动。成功后同招剩余直接伤害降低${p.remainingR2}%；因远程、必中或原特殊招式而无法化解时，该次主动攻击直接伤害降低${p.ineligibleR2}%。两档不叠加。`;
      case 'yinyang':return native+`\r\n阴阳诀命中提高${p.hit}点，无视${p.ignore}%防御。`;
      case 'fumo':return native.replace(/\d+%([的]?几率|概率)/g,p.chance+'%$1');
      case 'cibei':return native+`\r\n立地成佛基础内力消耗${p.cost}，冷却${p.cd}回合，本招内力反伤降低${p.reflect}%。`;
      case 'qingjing':return `万佛朝宗有${p.chance}%概率回复生命上限的${[3,6,10,15,20][q-1]}%。`+(q===5?'携带罗汉涅槃功时，保留每次失败后触发率提高10个百分点、成功后清零的联动。':'');
      case 'wubian':return native.replace(/内力消耗\s*\d+/g,'内力消耗'+p.cost)+`\r\n本招伤害额外提高${p.k}%，基础内力消耗${p.cost}。合法主动施展后有${p.cleanse}%概率驱散自身全部可驱散负面。`;
      case 'qiren':return `本门普攻以100点基础内力强化时，伤害额外提高${p.k}%。保留气刃强化，内力不足时施展未强化普攻。`;
      case 'chuanxin':return `每${p.divisor}点悟性提高本门命中1点，本门普攻和绝招无法被普通格挡。主动八音绕梁命中后附加${p.penetrateTurns}回合【穿透】及3回合【碎甲】，防御降低${p.armor}%；与同类碎甲取强刷新。`+(version===VERSION?'碎甲不可驱散、不可抵抗。':'');
      case 'poshi':return `本门攻击前悟性不低于目标时，${p.ignore!==undefined?`本次普攻或绝招无视${p.ignore}%防御`:`本次绝招无视${p.ultimateIgnore}%防御、普攻无视${p.normalIgnore}%防御`}；有效命中后附加1层【破势】，每层降低内伤抵抗${p.resist}个百分点、造成伤害${p.f}%，持续5回合，最多3层。`;
      case 'shazhen':return `每主动施展一次十面埋伏，收招后获得1层【杀阵】。每层使自身全伤提高${p.f}%，十面埋伏伤害额外提高${p.k}%。持续时间无限，叠加层数无上限，不可驱散、不可抵抗；换出本门或卸下本条清空。`;
      case 'yunxia':return `本门受到的内力反伤降低${p.reflect}%；内力比拼获胜时提高至${[10,15,25,35,45][q-1]}%，两档不叠加。作为副手时不生效。`;
      case 'rongjin':return native+`\r\n烈阳融雪命中额外提高${p.hit}点。`;
      case 'shengsi':return native+`\r\n主动阴阳帖对主目标首次附帖明确因免疫失败时，返还实际耗内的${p.refund}%，每次施展最多一次。`;
      case 'changhong':return `本门主动攻击命中时吸取目标内力，按实际扣除量回复自身内力。阴阳帖造成伤害时，目标额外流失最大内力的${p.postDrain}%。内力占比领先时，普攻与烈阳融雪最多增伤${p.k}%。携带玄溟秘术时，上述数值按150%结算。`;
      default:throw Error('缺少文本 '+g.key);
    }
  }
  function createOverlay(base,texts={},version=VERSION){
    if(![VERSION,PREVIOUS_VERSION].includes(version))throw Error('未知原门领悟版本 '+version);
    if(base.localNativeSchoolVersion)throw Error('原门领悟视图重复叠加');
    const tables={...base,skill_Trick:{...base.skill_Trick},skill_quality:{...base.skill_quality},buff:{...base.buff},localNativeSchoolVersion:version},out={...texts};
    for(const g of groups)for(let q=1;q<=5;q++){
      const id=g.first+q-1,old=base.skill_Trick[id];
      if(!old||old.Trick_quality!==q||old.Trick_use_skill?.length!==1||old.Trick_use_skill[0]!==g.schoolID)throw Error('原门领悟来源改变 '+id);
      const row=tables.skill_Trick[id]=clone(old),p=params(g.key,q);
      row.Trick_use_quality=g.stage;row.localNativeSchool=g.key;
      out[row.nameID]=g.name+'-'+qualityNames[q-1];out[row.Trick_skill_des]=describe(g,q,texts[old.Trick_skill_des],version);
      // Empty native type 0 preserves the slot without registering a replaced
      // passive, callback, skill button or child a second time.
      if(g.schoolID===1268||['snowAccuracy','changhong'].includes(g.key))Object.assign(row,{type:0,Trick_skill_id:0,skill:[],parameterN:[],parameterM:[],add:[]});
      if(g.key==='qiren')Object.assign(row,{type:19,skill:[1268],parameterN:[0],parameterM:[100]});
      if(g.key==='fumo'||g.key==='qingjing')row.parameterN=[p.chance];
      if(g.key==='cibei'&&q===1)row.parameterN=[0];
      // The old discount is represented by the new base cost, exactly once.
      if(['jieniu','yuqi'].includes(g.key))row.add=row.add.filter(child=>!(base.skill_Trick[child]?.type===3&&base.skill_Trick[child]?.parameterN?.[0]===3)&&base.skill_Trick[child]?.type!==62);
    }
    tables.skill_quality[1000]=clone(base.skill_quality[1000]);
    for(let q=1;q<=3;q++)Object.assign(tables.skill_quality[1000][q],{Attribute1AddDamege:[6,[30,45,60][q-1]],Attribute2AddDamege:[3,[1800,3000,4800][q-1]],AddHit:[40,55,70][q-1],HoldRes:[10,20,30][q-1]});
    // Retain native grade grants, including Bayin's old-group -> new-group map.
    const buff=(id,name,description,fields)=>{
      if(base.buff[id]||Object.hasOwn(texts,id)||Object.hasOwn(texts,id+100))throw Error('原门领悟状态 ID 冲突 '+id);
      tables.buff[id]={...clone(base.buff[1968]),BuffID:id,Name:id,Description:id+100,Effect:20,DataN:[],DataM:[],round:99999,ShowEff:1,icon:'BF1005',...fields};out[id]=name;out[id+100]=description;
    };
    buff(ids.pengjin,'掤劲','下一次主动本门绝招伤害提高，持续2回合，不可叠加。',{IsDebreak:0});
    buff(ids.poshi,'破势','每层降低内伤抵抗及造成伤害，持续5回合，最多3层。',{Type:1,IsDebreak:0,IsResist:1,DataN:[21],DataM:[-15],diejia:3});
    buff(ids.shazhen,'杀阵','每层提高全伤及十面埋伏伤害。持续时间无限，层数无上限，不可驱散、不可抵抗。',{Effect:24,DataN:[0],round:0,Type:2,IsDebreak:1,IsResist:0,diejia:1});
    buff(ids.resolveCD,'化解冷却','接下来一次自身完整行动结束后解除。',{Type:2,IsDebreak:1,IsResist:0});
    return {tables,texts:out};
  }
  function projectStates(positive,negative,actor){
    for(const [key,id]of Object.entries(ids)){const s=actor.getStateByEffectID(id);if(!s||s.markfordeletion())continue;
      const list=key==='poshi'?negative:positive;let row=list.find(r=>r.id===id);if(!row){row={id,rl:s.roundLeft,ovrlp:s.numOverlap,dj:false};list.push(row);}
      row.localNativeGrade=s.localFivePower;
      if(key==='shazhen'){row.ovrlp=s.localNativeLayers;row.dj=true;row.rl=0;row.localInfinite=true;}
    }
  }
  return Object.freeze({VERSION,PREVIOUS_VERSION,schools,families,groups,group,params,ids,createOverlay,projectStates});
});
