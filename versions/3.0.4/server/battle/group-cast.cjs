// Keep the original hit calculations, but supply the multiplayer target set.
const O = require("../original.cjs");
const {alive,landed,isArea,opponents,targets,areaMultiplier} = require("./group-damage.cjs");
const protection = require("./group-protection.cjs");
const installed = new WeakSet();
function attackPool(g, actor) {
  if (g.shengyuanHell && actor.npcID === 13050) {
    const mark = require('./shengyuan-encounters.cjs').challenge(actor,g);
    if (mark) {
      const [x,y] = g.positions[mark.id];
      return [{key:mark.id,entity:g.players[mark.id],x,y}];
    }
  }
  if(actor.mode===1&&actor.oneOnOneTarget&&!actor.oneOnOneTarget.isDead){const target=actor.oneOnOneTarget,id=String(target.battleID),n=g.enemies[id];return [n||{key:id,entity:target,x:g.positions[id]?.[0]||0,y:g.positions[id]?.[1]||0}];}
  return opponents(g, actor);
}
function allies(g, actor) {
  return actor.team === 2
    ? Object.values(g.enemies).filter(n=>!n.friendly)
    : [
        ...Object.values(g.enemies).filter(n=>n.friendly),
        ...Object.entries(g.players)
          .filter(([id]) => !g.escaped.has(id))
          .map(([id, entity]) => ({
            key: id,
            entity,
            x: g.positions[id][0],
            y: g.positions[id][1],
          })),
        ...Object.values(g.partners || {})
          .filter((p) => p?.active)
          .map((p) => ({ key: p.key, entity: p.entity, x: p.position[0], y: p.position[1] })),
      ];
}

// ComboSkill tests parry once per attempt and increments _numHits only
// after a successful check. Observe its counter without repeating either
// roll, damage calculation, on-hit effects or dice consumption.
function calculateCombo(skill, original, args) {
  const before = [], test = skill.testParry;
  const previous = Object.getOwnPropertyDescriptor(skill, 'testParry');
  skill._numHits = skill._numParried = skill._dmgTotal = 0;
  skill.testParry = function (...params) {
    before.push(this._numHits);
    return test.apply(this, params);
  };
  try {
    protection.calculate(skill, original, args);
  } finally {
    if (previous) Object.defineProperty(skill, 'testParry', previous);
    else delete skill.testParry;
  }
  const count = skill._numCombos, hitNum = skill.curHit?.hitNum || 0;
  const plan = {count, hitNum};
  if (hitNum > 0 && hitNum < count && before.length === count) {
    before.push(hitNum);
    plan.landed = [];
    for (let i = 0; i < count; i++)
      if (before[i + 1] > before[i]) plan.landed.push(i);
  }
  return plan;
}

function run(skill, original, combo, args) {
  const bs=skill.battleSys,g=bs?.groupContext,actor=skill._performer;
  if(!g||actor!==bs.attacker||skill._groupCalculating)return original.apply(skill,args);
  if(g.transition)return;
  const formation=Number(skill.feat.getFormationType())||1,
    friendly=formation===9&&skill.feat.get('NoHurt'),
    encounter=g.shengyuanHell&&actor.shengyuanGuard&&!friendly&&require('./shengyuan-encounters.cjs'),
    pool=friendly?allies(g,actor):attackPool(g,actor),
    primary=pool.find(n=>n.entity===(friendly?actor:skill._rival))||(friendly&&pool.find(alive));
  if(!primary)return original.apply(skill,args);
  const bridge=O.originalRequire('CFMgr').localFiveSchoolCombat,
    plan=bridge?.finalGrasp?.targetPlan(actor,skill._skillID,pool,primary,targets),
    actualFormation=plan?.formation??formation, data=skill.dSkill,
    chain=actualFormation===10,killChain=data.nextCastOnTarget.length>0,
    area=isArea(actualFormation),
    locked=plan?.entries??targets(pool,primary,actualFormation),
    population=chain?1:locked.length,
    factor=area&&!friendly&&data.hasDmg(skill.feat)&&skill.feat.get('SpecialLogic')!==1
      ?areaMultiplier(population):1,
    previousHits=data.hitTargetNum,
    after=data.afterCastOnTarget,
    post=skill.dmgPostProcess,
    originalA=bs.entityA,originalB=bs.entityB,originalDefender=bs.defender,
    originalRival=skill._rival,actorIsA=originalA===actor,visited=new Set();
  let current=primary,segment=0;
  // Multi-impact animation is independent of the geometry of the attack.
  skill.btInfo.formation=actualFormation;skill.btInfo.fullArea=[2746,2085].includes(skill._skillID);
  skill.btInfo.areaPopulation=population;skill.btInfo.areaMultiplier=factor;
  skill._groupCalculating=true;
  // Count targets once, before dodge, shield, substitution, or death. Feed the
  // native landed fraction into the same bucket as Spell20, before percentage
  // additions. Flat bonuses, fixed damage and subsequent reductions stay native.
  function scale(coeff,target) {
    if (target !== skill._rival) return;
    coeff.multiplier *= factor;
    if (actualFormation===15 && target!==primary.entity && skill.feat.dmgMutiplier>0)
      coeff.multiplier *= skill.feat.dmgMutiplier;
  }
  data.hitTargetNum=Object.create(null);
  if(factor!==1)data.dmgEnhancements.unshift(scale);
  try{
    for(;;){
      const available=(killChain&&segment?[current]:locked)
        .filter(n=>alive(n)&&(!chain||!visited.has(n.key)));
      if(!available.length||g.transition||actor.isDead)break;
      const selected=area?available:[chain?plan?available[0]:segment===0?primary:available[Math.floor(bs.getRand()*available.length)]:current];
      for(const target of selected){
        if(!alive(target)||actor.isDead||g.transition)continue;
        current=target;visited.add(target.key);skill._rival=target.entity;
        actor.opponent=actor.rival=target.entity;target.entity.opponent=actor;
        target.entity._battleSystem=actor._battleSystem=bs;bs.defender=target.entity;
        bs.entityA=actorIsA?actor:target.entity;bs.entityB=actorIsA?target.entity:actor;
        bridge?.finalGrasp?.observeDefense(bridge.current(actor),target.entity);
        const extra=target.entity!==primary.entity;
        if(extra) for(const callback of data.beforeCastOnTarget.slice()) callback(target.entity,skill._skillID);
        const start=O.originalRequire('BattleInfoRecorder').getStatus(bs.entityA,bs.entityB,false),index=skill.btInfo.hits.length;
        skill.dmgPostProcess=function(damage,...rest){
          const result=post.call(this,damage,...rest)*(chain?1+this.dSkill.bonusPerSeg*segment/100:1);
          return encounter?encounter.linkedDamage(g,actor,target.entity,result):result;
        };
        let plan;
        if (combo) plan = calculateCombo(skill, original, args);
        else {
          // SanhuanTaoyue and ShJianHB call calculateAtk separately per
          // cut, and can stop early. One clip must consume only those cuts.
          if (skill._numCombos > 1) skill.btInfo.separateCuts = true;
          protection.calculate(skill, original, args);
        }
        const hits=skill.btInfo.hits.slice(index);
        if (hits.some(landed)) data.hitTargetNum[target.entity.battleID]=true;
        // The paired runtime normally closes the primary only after returning
        // from calculateAtk. Close it before a second target can overwrite
        // its Spell17/69/etc. bonus handle, and pair each extra target too.
        if (extra || (locked.length>1 || killChain) && after.length && skill._groupPerforming) {
          for (const callback of after.slice()) callback(target.entity,skill._skillID);
          if (!extra) skill._groupPrimaryClosed=true;
        }
        if(!friendly&&!area&&!combo)require('./group-splash.cjs')(g,actor,target.entity,skill,hits);
        // Extra targets have no paired turn to apply their queued effects.
        // The caster does: updateTurn ticks existing buffs and cooldowns
        // first, then activates new ones. Flushing it here loses a turn.
        if(target.entity!==actor)target.entity.statusTakeEffect();
        if(hits.length)hits[hits.length-1].endStatus=O.originalRequire('BattleInfoRecorder').getStatus(bs.entityA,bs.entityB,false);
        require('./group-status.cjs').afterHit(g,actor,target.entity,skill._skillID,hits);
        for(const [i,hit]of hits.entries()){
          hit.target=target.entity.battleID;hit.targetKey=target.key;
          hit.pulse=area?segment:chain?segment:i;
          hit.startStatus=hits[i-1]?.endStatus||start;
          // A preceding miss has no native end snapshot. Borrowing the
          // final HP here would display the next attack's damage on dodge.
          hit.endStatus ||= hit.ca?.endStatus || hit.startStatus;
          if (plan) hit.combo = plan;
        }
        require('./group-phases.cjs').check(g);
      }
      if(!chain&&!killChain)break;
      if(killChain){
        let next;const getter=bs.getActingGrp;
        bs.getActingGrp=function(id){const members=getter.call(this,id);Object.defineProperty(members,'getAllFighters',{configurable:true,value:()=>members.filter(e=>pool.some(n=>n.entity===e))});return members;};
        try{for(const callback of skill.dSkill.nextCastOnTarget.slice())callback(current.entity,entity=>{next||=pool.find(n=>n.entity===entity&&alive(n));});}
        finally{bs.getActingGrp=getter;}
        if(!next)break;current=next;
      }
      if(++segment>=pool.length)break;
    }
  }finally{
    if (factor!==1) {
      const index=data.dmgEnhancements.indexOf(scale);
      if (index>=0) data.dmgEnhancements.splice(index,1);
    }
    data.hitTargetNum=previousHits;
    if (skill._groupPrimaryClosed) data.afterCastOnTarget=[];
    skill.dmgPostProcess=post;
    bs.entityA=originalA;bs.entityB=originalB;bs.defender=originalDefender;
    skill._rival=originalRival;actor.opponent=actor.rival=originalRival;
    skill._groupCalculating=false;
  }
}

function install(bs, g) {
  bs.groupContext = g;
  bs.searchOtherTarget = target => protection.protector(g,target);
  const dataSkill = O.originalRequire("DataSkill").prototype,
    triggerBuff = dataSkill.triggerBuff;
  if (installed.has(dataSkill)) return;
  installed.add(dataSkill);
  dataSkill.triggerBuff = function (feat, target, ...args) {
    const group = this.owner.battleSystem?.groupContext;
    if (group && this.id === protection.skillID && feat.get("MTargetType") === 11 && feat.get("NoHurt"))
      return protection.trigger(this, feat, triggerBuff, args);
    if (!group || feat.get("MTargetType") !== 9 || !feat.get("NoHurt"))
      return triggerBuff.call(this, feat, target, ...args);
    // The original multiplayer branch sends formation-9 self buffs to each
    // selected ally. The paired runtime otherwise always uses the caster.
    const get = feat.get;
    feat.get = function (key) {
      return key === "Target" ? 2 : get.call(this, key);
    };
    try {
      for (const ally of allies(group, this.owner).filter(alive)) {
        triggerBuff.call(this, feat, ally.entity, ...args);
        if(ally.entity!==this.owner)ally.entity.statusTakeEffect();
      }
    } finally {
      feat.get = get;
    }
  };
  const factory = O.originalRequire("SkillFactory"),
    get = factory.getSkill,
    ordinaryCombo = O.originalRequire("ComboSkill").prototype.comboCalculateAtk;
  factory.getSkill = function () {
    const skill = get.apply(this, arguments);
    const perform = skill.performSkill;
    if (perform) skill.performSkill = function (...args) {
      const data = this.dSkill;
      if (!this.battleSys?.groupContext || this._performer!==this.battleSys.attacker ||
          !data?.afterCastOnTarget.length || this._groupPerforming) return perform.apply(this,args);
      const after=data.afterCastOnTarget;
      this._groupPerforming=true;
      try { return perform.apply(this,args); }
      finally {
        data.afterCastOnTarget=after;
        this._groupPerforming=this._groupPrimaryClosed=false;
      }
    };
    for (const method of ["calculateAtk", "comboCalculateAtk"]) {
      const original = skill[method];
      // Custom combos call calculateAtk themselves, once per native cut.
      if (method === "comboCalculateAtk" && original !== ordinaryCombo) continue;
      if (original)
        skill[method] = function (...args) {
          return run(this, original, method === "comboCalculateAtk", args);
        };
    }
    return skill;
  };
}
module.exports = { install, targets };
