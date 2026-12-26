(function (root) {
  'use strict';
  function attributeMaximum(key) {
    const limits = typeof module === 'object' && module.exports
      ? require('../client/rules/compatibility.js') : root.MapleCompatibility;
    return key === 'gender' ? 1 : limits.maximum[key] ?? 1e9;
  }
  const fields = {name:['角色名字',1],gold:['金条',-1],gender:['性别',3],strength:['臂力',7],agility:['身法',8],bone:['根骨',9],perception:['悟性',10],hpBase:['基础气血',11],mpBase:['基础内力',12],attack:['基础攻击（默认 20）',15],defense:['基础防御',16],luck:['当前福源',17],experience:['经验',18],age:['基础年龄',20],evilness:['善恶值',22],potentials:['潜能',34],coins:['银两',35]};
  function integer(value, label, min, max) {
    if (value === '' || value === null || value === undefined || !Number.isSafeInteger(Number(value)) || Number(value)<min || Number(value)>max) throw Error(label+'须为 '+min+' 至 '+max+' 的整数');
    return Number(value);
  }
  function accountRows(text) {
    const lines=text.split(/\r?\n/).filter(line=>line.trim());
    if(!lines.length||lines.length>500)throw Error('每批填写 1 至 500 个账号');
    const seen=new Set();
    return lines.map((line,index)=>{
      const i=line.search(/[,，]/),account=line.slice(0,i).trim(),password=line.slice(i+1);
      if(i<1||!account)throw Error('第 '+(index+1)+' 行缺少账号或逗号');
      if(seen.has(account))throw Error('第 '+(index+1)+' 行账号与前面重复');
      if(password.length<10||password.length>128)throw Error('第 '+(index+1)+' 行密码须为 10 至 128 位');
      seen.add(account);
      return {account,password};
    });
  }
  function rolePatch(role, values, skills, progression) {
    const attributes={},changedSkills={},p={};
    for(const [key,meta]of Object.entries(fields)){
      const value=key==='name'?String(values[key]).trim():integer(values[key],meta[0],key==='evilness'?-1e9:0,attributeMaximum(key));
      if(key==='name'&&(!value||value.length>16))throw Error('角色名字须为 1 至 16 字');
      if(value!==(key==='gold'?role.curGold:role.baseValueAy[meta[1]]))attributes[key]=value;
    }
    for(const [id,value]of Object.entries(skills)){const n=integer(value,'武学等级',0,999);if(n!==(role.skillMap[id]?.[0]||0))changedSkills[id]=n;}
    const previous=role.progression||{};
    for(const key of ['blood','cultivation','random']){const array=progression[key].map(v=>integer(v,'培养点',0,1e9));if(JSON.stringify(array)!==JSON.stringify(previous[key]||[0,0,0,0]))p[key]=array;}
    const rounds=integer(progression.rounds,'轮次',0,10000),firstLifeName=String(progression.firstLifeName).trim();
    if(!firstLifeName||firstLifeName.length>16)throw Error('第一世名字须为 1 至 16 字');
    if(rounds!==(previous.rounds||0))p.rounds=rounds;
    if(firstLifeName!==(previous.firstLifeName||role.baseValueAy[1]))p.firstLifeName=firstLifeName;
    const out={adminRevision:role.adminRevision||0};
    const psych=integer(values.psych,'可用真元',0,1e9);
    if(psych!==(role.veinObj?.[0]||0))out.psych=psych;
    if(values.resetMeridians)out.resetMeridians=true;
    if(Object.keys(changedSkills).length)out.skills=changedSkills;
    if(Object.keys(p).length)out.progression=p;
    const realm=integer(values.realm,'境界',0,1e9);
    if(realm!==(role.innerDegree?.fixed??role.realm??role.baseValueAy[49]??0))out.realm=realm;
    const school=integer(values.school,'门派',0,1e9),senior=integer(values.seniorSchool,'进阶门派',0,1e9),appearance=integer(values.appearanceGrade,'容貌',-1e9,1e9),spouse=integer(values.spouse,'伴侣',0,1e9);
    if(school!==role.baseValueAy[23])attributes.school=school;
    if(senior!==(role.seniorSchool||0))out.seniorSchool=senior;
    if(appearance!==role.appearanceGrade)out.appearanceGrade=appearance;
    if(spouse!==(role.marryObj?.marryNpc||0))out.spouse=spouse;
    if(Object.keys(attributes).length)out.attributes=attributes;
    return out;
  }
  const toInput=value=>{const n=Number(value);return Number.isFinite(n)&&n>0?new Date(n+8*3600000).toISOString().slice(0,16):'';};
  function fromInput(value){if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value))throw Error('请完整填写北京时间');const n=Date.parse(value+':00+08:00');if(!Number.isSafeInteger(n))throw Error('时间无效');return n;}
  function safeNext(value){try{const url=new URL(value,'http://local');return url.origin==='http://local'&&['/admin','/manage','/modules','/accounts','/characters','/rogue','/items','/tournament'].includes(url.pathname)?url.pathname+url.search:'';}catch{return '';}}
  const model={fields,attributeMaximum,integer,accountRows,rolePatch,toInput,fromInput,safeNext};
  if(typeof module==='object'&&module.exports)module.exports=model;else root.AdminModel=model;
})(typeof window==='object'?window:globalThis);
