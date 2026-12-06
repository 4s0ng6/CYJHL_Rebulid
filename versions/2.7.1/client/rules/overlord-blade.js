(function (root, factory) {
  const rules = factory();
  if (typeof module === 'object' && module.exports) module.exports = rules;
  else root.MapleOverlordBlade = rules;
})(globalThis, function () {
  'use strict';
  const school = 1267, slash = 1271, triple = 1272, seven = 2553;
  const shadowID = 9290101, attackID = 9290104;
  const accuracy = 11837, shadow = 11842, fear = 11847, hell = 11852, sever = 11857;
  const family = [school, slash, triple, seven];
  const shadowChance = [16,22,28,34,40], shadowDamage = [15,22,30,38,45];
  const firstCut = [30,50,70,90,110], attackCap = [80,160,240,320,400];
  const sevenLow = [3,6,9,12,15], sevenMiddle = [4,8,12,16,20], sevenFull = [6,12,18,24,30];

  function createOverlay(view) {
    const base = view.tables;
    const tables = {...base, buff: {...base.buff}, skill_Trick: {...base.skill_Trick}};
    const texts = {...view.texts};
    // The original spell reader fills empty parameter arrays on first use.
    for (const [first,last] of [[accuracy-4,11865],[11874,11878],[12220,12220]]) {
      for (let id=first;id<=last;id++) {
        const row=base.skill_Trick[id];
        tables.skill_Trick[id]={...row,parameterN:row.parameterN.slice(),parameterM:row.parameterM.slice()};
      }
    }
    if (base.buff[shadowID] || attackCap.some((_,i)=>base.buff[attackID+i]) || texts[9290102] || texts[9290103] || texts[9290109] ||
        base.buff[1012].Effect !== 20 || base.buff[4112].Effect !== 139 ||
        base.skill_Trick[11864].type !== 3 || base.skill_Trick[11864].parameterN[0] !== 5 ||
        base.skill_Trick[shadow].Trick_skill_id !== 2546 || base.skill_Trick[hell].type !== 91 ||
        base.buff[4253].DataN[0] !== 20 || base.buff[4254].DataN[0] !== 30 ||
        !base.skill_Trick[sever].add.includes(12220) || base.skill_Trick[sever].parameterM[0] !== seven)
      throw Error('雄霸天下刀法的领悟配置已改变');
    const copy = {
      [accuracy]: '雄霸天下刀法命中率提升15点，拆招率提升30点。',
      [fear]: '善恶值额外提供拆招值，自身善恶值越低，获得的额外拆招值越多，增幅等级5。\r\n绝情斩冷却时间减少2回合，命中时无视目标额外防御力。绝情斩命中善恶值不低于自身的目标会附带3回合恐惧效果，被恐惧目标无法近战反击（特殊反击和识破除外），命中、闪避降低20点。多人战斗中，绝情斩每击杀一个目标，会立即对另一个随机目标施放一次绝情斩。',
    };
    for (let i=0; i<5; i++) {
      const q=i+1, mark=shadow-4+i, abyss=hell-4+i, grant=sever-4+i;
      const shadowRow=tables.skill_Trick[mark], hellRow=tables.skill_Trick[abyss], sevenRow=tables.skill_Trick[grant];
      if (shadowRow.Trick_skill_id!==2542+i || hellRow.type!==91 || sevenRow.parameterM[0]!==seven ||
          !sevenRow.add.includes(11874+i) || base.buff[4108+i].DataM[0]!==10) throw Error('霸刀口诀来源已改变 '+q);
      tables.skill_Trick[mark]={...shadowRow,Trick_skill_id:0};
      tables.skill_Trick[abyss]={...hellRow,type:0};
      const attack=attackID+4-i, parent=base.buff[4108+i];
      tables.buff[attack]={...parent,BuffID:attack,DataN:[9],DataM:[10,-2000,0,attackCap[i]]};
      tables.buff[parent.BuffID]={...parent,withbuff:[...parent.withbuff,attack]};
      tables.skill_Trick[grant]={...sevenRow,add:[11874+i,12220]};
      const mid=base.buff[4249+i];
      tables.buff[mid.BuffID]={...mid,DataN:[0]};
      copy[mark]=`雄霸天下刀法普攻、绝招命中目标后留下残影。若目标已有残影，有${shadowChance[i]}%几率消去残影，按本次对气血及生命护盾所造成伤害的${shadowDamage[i]}%追加真实伤害。`;
      copy[abyss]=`自身善恶值越低，受到的近战反射伤害越低，被缴械概率越低。自身善恶值低于对手时，敌我善恶值差距越大，自身攻击力和伤害减免越高，增益等级${q}。阿鼻道三刀的首刀伤害提高${firstCut[i]}%。敌方目标受到真实伤害或反击伤害时，阿鼻道三刀冷却时间减少1回合。`;
      const control=(full)=>{
        if(q<=2)return '。';
        let line=q>=4?'，无视目标额外防御':'';
        if(q===5)line+='，驱散自身可驱散的异常状态';
        line+=q===5&&full?'，命中目标附带':'，命中目标有'+(q===3?35:60)+'%概率附带';
        return line+'2回合断情效果，无法使用吸气和道具。';
      };
      copy[grant]=['新增绝招：断情七刀。',`群攻，无法被招架，邪恶值加成，伤害等级${q}，攻击判定次数为1。`,
        `进入战斗或普攻获得1层绝情，施展绝情斩、阿鼻道三刀获得${q>=3?2:1}层绝情，最多叠加5层。`,
        `【断情七刀】命中善恶值不低于自身的目标时，对生命护盾造成的伤害提高${20*q}%。`,
        '施展【断情七刀】会消耗自身所有绝情，按本次对气血及生命护盾造成的伤害附加真实伤害。',
        `消耗2层及以下的绝情：附加${sevenLow[i]}%真实伤害。`,
        `消耗3至4层绝情：附加${sevenMiddle[i]}%真实伤害`+control(false),
        `消耗5层绝情：附加${sevenFull[i]}%真实伤害`+control(true),
        '冷却时间'+base.skill[seven].CD+'回合','内力消耗'+base.skill[seven].Cost].join('\r\n');
    }
    for (const [id, value] of Object.entries(copy)) {
      const row = base.skill_Trick[id];
      if (row.Trick_quality !== (Number(id)-11833)%5+1 || row.Trick_use_skill[0] !== school) throw Error('雄霸天下刀法口诀归属已改变 ' + id);
      texts[row.Trick_skill_des] = value;
    }
    texts[9290102] = '残影';
    texts[9290103] = '身上留下残影。';
    texts[9290109] = '[5]身上残影未散。';
    tables.buff[shadowID] = {...base.buff[1012], BuffID: shadowID, Name: 9290102, Description: 9290103,
      diejiaDescription: 9290109, Type: 1, DataN: [8], DataM: [0], ReplaceLevel: 0, diejia: 99999, round: 99999, IsDebreak: 1};
    tables.skill_Trick[11864] = {...tables.skill_Trick[11864], parameterM: [-2, 0]};
    // Keep the native grant, grade modifier and opening passive. Calculate the
    // shield multiplier only for the direct hit, before the separate true damage.
    tables.buff[4254] = {...base.buff[4254], DataN: [0], withbuff: base.buff[4254].withbuff.filter(id => id !== 4242)};
    return {tables, texts};
  }

  function installCombat(req) {
    const cf = req('CFMgr'), H = cf.localFiveSchoolCombat;
    if (H.overlordBlade) return;
    const SF = req('StatusEffectFactory'), DS = req('DataSkill').prototype, E = req('BattleEntity').prototype;
    function grade(actor, peak) {
      if (actor?.attackSkillEquipped !== school) return 0;
      const owned=H.grasp(actor,school);
      if (!owned || owned.rare<cf.dic.skill_Trick[peak].Trick_use_quality) return 0;
      const groups=actor.getSkill(school)?.spellGroups;
      return Math.max(0,...owned.slot.map(Number).filter(id=>id>peak-5&&id<=peak&&
        groups?.some(g=>Number(g.id)===id)).map(id=>id-peak+5));
    }
    function grant(actor, id, layers, skillID) {
      const effect = SF.createStatusEffect(id, actor, actor, skillID);
      effect.numOverlap = layers;
      actor.addStatusAtOnce(effect);
    }
    function shorten(actor) {
      if (!actor || actor.isDead || !grade(actor, hell)) return;
      const cast = H.current(actor);
      if (cast?.active && cast.skillID === triple)
        cast.action.overlordCooldown = (cast.action.overlordCooldown || 0) + 1;
      else if (actor.getSkillCDLeft(triple) > 0) actor.updateCD(triple, 1);
    }
    function enemyHurt(target) {
      const bs = target.battleSystem;
      if (!bs) return;
      if (bs.sqGroupA && bs.sqGroupB) {
        const enemy = bs.sqGroupA.getPlayer(target.battleID) ? bs.sqGroupB : bs.sqGroupA;
        for (const actor of enemy.getAllFighters()) shorten(actor);
        return;
      }
      shorten(target.opponent);
    }
    H.wrap(req('MainSkill').prototype, 'addSpellGroup', function (original, args) {
      const id = Number(args[0].id);
      if (id >= accuracy-4 && id <= sever &&
          (this.id !== school || !Number.isInteger(this.quality) || this.quality < Math.max(2, cf.dic.skill_Trick[id].Trick_use_quality) || this.quality > 3)) return;
      return original.apply(this, args);
    });
    H.subscribe({
      castStart({actor, cast, skillID}) {
        if (!cast.active || !family.includes(skillID)) return;
        const q=grade(actor,sever);
        if (!q) return;
        if (skillID !== seven) {
          grant(actor, 4243, skillID === school || q < 3 ? 1 : 2, skillID);
          return;
        }
        const layers = H.getState(actor, 4243)?.numOverlap || 0;
        cast.overlordTruePercent = (layers >= 5 ? sevenFull : layers >= 3 ? sevenMiddle : sevenLow)[q-1];
        H.removeState(actor, 4243);
        if (layers >= 3) grant(actor, layers >= 5 && q===5 ? 4254 : 4248+q, 1, seven);
      },
      directDamage(e) {
        if (e.cast?.overlordFirstCut && e.skillID === triple && e.dSkill === e.cast.dSkill && e.kind !== 'counter')
          e.multiplier *= 1+e.cast.overlordFirstCut/100;
      },
      actionEnd({actor,action}) {
        if (action.overlordCooldown && actor.getSkillCDLeft(triple) > 0)
          actor.updateCD(triple, action.overlordCooldown);
      },
    });
    // The native three-cut combo passes 2, 1, 0 remaining cuts, including misses.
    H.wrap(req('Skill').prototype, 'calculateAtk', function (original, args) {
      const cast = H.current(this._performer);
      if (cast?.skill !== this || cast.skillID !== triple) return original.apply(this, args);
      cast.overlordFirstCut = args[0] === 2 && firstCut[grade(cast.actor, hell)-1];
      try { return original.apply(this, args); } finally { delete cast.overlordFirstCut; }
    });

    const rivals = H.rivals;
    let direct, receiving, trueSource;
    function withTrueDamage(actor, target, fn) {
      const previous = trueSource;
      trueSource = {actor, target};
      try { return fn(); } finally { trueSource = previous; }
    }
    H.overlordBlade = {withTrueDamage};
    // Poison, recoil, ordinary hits and true damage all use dealDamage. Classify
    // the documented true-damage sources where the native spell or state fires.
    const dot = req('DamageOverTimeEffect').prototype;
    H.wrap(dot, 'takeEffect', function (original, args) {
      if (this.id < 2893 || this.id > 2897) return original.apply(this, args);
      return withTrueDamage(this.caster, this.target, () => original.apply(this, args));
    });
    for (const [type, accepts] of [
      ['Ef224', id => id >= 4314 && id <= 4318 || id === 4374 || id === 4375],
      ['Ef304', id => id >= 4438 && id <= 4442],
      ['Ef323', id => id >= 4758 && id <= 4762],
    ]) H.wrap(req(type).prototype, 'trigger', function (original, args) {
      if (!accepts(this.id)) return original.apply(this, args);
      const victimMark = type === 'Ef304';
      return withTrueDamage(victimMark ? args[0] : this.target, victimMark ? this.target : args[0],
        () => original.apply(this, args));
    });
    H.wrap(req('Spell103').prototype, 'applyToSkill', function (original, args) {
      const result = original.apply(this, args);
      if (this.cfg.parameterM[0] !== 5134) return result;
      const skill = args[0], index = skill.onSkillHits.indexOf(this.callback), native = this.callback;
      if (index >= 0) skill.onSkillHits[index] = this.callback = target =>
        withTrueDamage(this.owner, target, () => native(target));
      return result;
    });
    H.wrap(req('Spell90').prototype, 'applyToSkill', function (original, args) {
      if (Number(this.id) !== 11865) return original.apply(this, args);
      // The native kill-chain dispatcher accepts a new target only after a kill.
      // Use the battle RNG so browser and server choose the same surviving enemy.
      this.callback = (defeated, next) => {
        if (!defeated.isDead || !next) return;
        const bs = this.owner.battleSystem, group = bs.getActingGrp?.(defeated.battleID);
        const enemies = group?.getAllFighters().filter(enemy => enemy !== defeated && !enemy.isDead &&
          !enemy.inactive && rivals(this.owner,enemy));
        if (enemies?.length) next(enemies[Math.floor(bs.getRand() * enemies.length)]);
      };
      args[0].nextCastOnTarget.push(this.callback);
    });
    // The native guard routes can change the receiver inside dealDamage. Read
    // HP at the entity that actually accepted the packet, after shield and death saves.
    H.wrap(E, 'dealDamage', function (original, args) {
      const previous = receiving;
      const matches = frame => frame?.actor === this && frame.target === args[1] && !frame.taken;
      if (matches(trueSource)) {
        trueSource.taken = true;
        receiving = {actor:this, real:true};
      } else {
        receiving = matches(direct) ? direct : null;
        if (receiving) receiving.taken = true;
      }
      try { return original.apply(this, args); } finally { receiving = previous; }
    });
    H.wrap(E, 'applyDamage', function (original, args) {
      const frame = receiving;
      if (!frame || frame.recipient) return original.apply(this, args);
      frame.recipient = this;
      const hp = this.hp.remaining, sd = this.sd.remaining;
      const shieldPercent = frame.seven && sd > 0 && rivals(frame.actor,this) && frame.actor.evilness <= this.evilness
        ? 100+20*frame.seven : 100;
      if (shieldPercent>100) this.sd.remaining = Math.ceil(sd*100/shieldPercent);
      const effectiveShield = this.sd.remaining;
      let result;
      try { result = original.apply(this, args); } finally {
        if (shieldPercent>100) this.sd.remaining = Math.max(0, sd - Math.floor((effectiveShield-this.sd.remaining)*shieldPercent/100));
      }
      frame.hpLost = Math.max(0, hp - this.hp.remaining);
      frame.shieldLost = Math.max(0, sd - this.sd.remaining);
      frame.originalShield = sd;
      if ((frame.real || frame.counter) && (frame.hpLost > 0 || this.sd.remaining < sd) && rivals(frame.actor, this))
        enemyHurt(this);
      return result;
    });
    function trueDamage(actor, target, amount) {
      if (amount <= 0 || target.isDead) return;
      const hp = target.hp.remaining, sd = target.sd.remaining;
      withTrueDamage(actor, target, () => actor.dealDamage(amount, target, 0));
      const lifeLoss = hp - target.hp.remaining, shieldLoss = sd - target.sd.remaining;
      if (lifeLoss > 0) actor.battleSystem.addDotInfo({target, dmg: -lifeLoss});
      if (shieldLoss > 0) actor.battleSystem.addDotInfo({target, dmg: -shieldLoss, isSd:true});
    }
    let counter = false;
    for (const name of ['counterAtk','specialcounterAtk']) H.wrap(req('Skill').prototype, name, function (original, args) {
      const before = counter;
      counter = true;
      try { return original.apply(this, args); } finally { counter = before; }
    });
    H.wrap(DS, 'applyDamage', function (original, args) {
      const actor = this.owner, prior = direct;
      const frame = direct = {actor, target:args[1], counter:counter && !args[4],
        seven:this.id === seven && !args[4] && grade(actor, sever)};
      let result;
      try { result = original.apply(this, args); } finally { direct = prior; }
      const target = frame.recipient;
      if (args[4] || !family.includes(this.id) || !rivals(actor, target) || target.isDead) return result;
      const settled = frame.hpLost + frame.shieldLost;
      const shadowGrade = grade(actor, shadow);
      if (shadowGrade) {
        const layers = H.getState(target, shadowID)?.numOverlap || 0;
        if (layers && actor.battleSystem.getRand()*100 < shadowChance[shadowGrade-1]) {
          H.removeState(target, shadowID);
          trueDamage(actor, target, Math.floor(settled * shadowDamage[shadowGrade-1]/100));
        } else {
          const mark=H.addState(target, shadowID, {caster: actor, skillID: this.id, stacks: layers + 1});
          if (mark) {
            mark.localHideStacks=true;
            mark.localGraspDescription='雄霸天下刀法命中时，有几率消去残影并追加真实伤害。不可驱散。';
            req('BattleUtils').showStatusDes(mark,actor.battleSystem);
          }
        }
      }
      const cast = H.current(actor);
      if (this.id === seven && cast?.dSkill === this && !counter)
        trueDamage(actor, target, Math.floor(settled * (cast.overlordTruePercent || 0) / 100));
      // Native hit rendering subtracts the full shield delta, including the
      // separately displayed follow-up. Keep the ordinary HP figure accurate.
      if ((shadowGrade || frame.seven) && frame.originalShield > 0 && target === args[1] && args[3])
        args[3].dmg = frame.hpLost + frame.originalShield - target.sd.remaining;
      return result;
    });
  }
  return {shadowID, createOverlay, installCombat};
});
