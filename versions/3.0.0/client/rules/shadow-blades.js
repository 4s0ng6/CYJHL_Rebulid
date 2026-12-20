(function (root, factory) {
  const rules = factory();
  if (typeof module === 'object' && module.exports) module.exports = rules;
  else root.MapleShadowBlades = rules;
})(globalThis, function () {
  'use strict';
  const school = 1424, ghostCut = 1427, worlds = 1428, finale = 2137;
  const qualitySkills = [school, ghostCut, worlds];
  const firstLabel = 9290200;
  // The native school opens at tier II. The first row supplies its free first slot.
  const stageHit = {2: [40, 70, 100], 3: [60, 90, 120]};
  // Coefficients use thousandths. Round 120% of each native move to the nearest 0.05.
  function scaledAttribute(pair) {
    return [pair[0], Math.round(pair[1] * 1.2 / 50) * 50];
  }
  const accuracy = [8, 16, 24, 32, 40];
  const burnBase = [650, 800, 950, 1050, 1200], burnAttack = [8, 16, 24, 32, 40];
  const healReduction = [5, 10, 20, 25, 35], burnCap = 2;
  const attackDown = [12, 18, 24, 30, 36], defenseDown = [4, 7, 10, 13, 16];
  const hitDown = [14, 22, 30, 38, 50], dodgeDown = [15, 23, 32, 42, 55];
  const opening = [2, 2, 3, 3, 4], auraDamage = 3, pierceTurns = 3;
  const lowBonus = [4, 5, 6, 8, 10], middleBonus = [7, 9, 11, 14, 18], fullBonus = 24;

  function createOverlay(view) {
    const base = view.tables;
    const tables = {...base, skill_quality: {...base.skill_quality}, skill_Trick: {...base.skill_Trick},
      feat: {...base.feat}, buff: {...base.buff}};
    const texts = {...view.texts};
    if (texts[9290220] || texts[9290221]) throw Error('霸王武装状态文案 ID 冲突');
    texts[9290220] = '浑身颤栗。';
    texts[9290221] = '身形不稳。';
    const schoolDescription = base.skill[school].Description;
    // The illustration only displays the first paragraph of the native lore.
    texts[schoolDescription] = texts[schoolDescription].replace('可解锁',
      '开悟后，臂力催锋，身法行刃，两者入招之力各增约两成。可解锁');
    const originalFinale = base.skill[finale], formation = base.feat[originalFinale.ID1];
    if (base.skill[school].op_quality !== 2 || base.skill[school].ed_quality !== 3 ||
        originalFinale.Iscloseatk !== 0 || formation.MTargetType !== 5 ||
        base.buff[1335].Effect !== 39 || base.buff[1335].diejia !== 5 ||
        base.skill_Trick[11326].parameterN[0] !== 3100 || base.buff[3100].DataN[0] !== 1335 ||
        base.buff[3099].Effect !== 12 || !base.buff[3099].withbuff.includes(3101) || base.buff[3101].Effect !== 110)
      throw Error('影忍三刀流的开悟、亡者之戏群攻或耗气路径已改变');

    // Native Spell.get writes a zero into empty parameter arrays; UI also annotates trick rows.
    for (const [first, last] of [[11099, 11145], [11304, 11349]]) {
      for (let id = first; id <= last; id++) {
        const row = base.skill_Trick[id];
        tables.skill_Trick[id] = {...row, parameterN: row.parameterN.slice(), parameterM: row.parameterM.slice()};
      }
    }
    for (const [index, id] of qualitySkills.entries()) {
      const rows = tables.skill_quality[id] = {...base.skill_quality[id]};
      for (const tier of [2, 3]) {
        const original = rows[tier], hit = stageHit[tier][index], summary = original.skill_quality_LvUP_des.split(',');
        const strength = scaledAttribute(original.Attribute1AddDamege);
        const agility = scaledAttribute(original.Attribute2AddDamege);
        summary[1] = String(1 + hit / 10);
        for (const [column, pair] of [[4, strength], [5, agility]]) {
          const textID = firstLabel + index * 4 + (tier - 2) * 2 + column - 4;
          if (texts[textID]) throw Error('三刀招式属性说明 ID 冲突 ' + textID);
          texts[textID] = texts[summary[column]] + '（×' + pair[1] / 1000 + '）';
          summary[column] = textID;
        }
        rows[tier] = {...original, Attribute1AddDamege: strength, Attribute2AddDamege: agility,
          AddHit: hit, skill_quality_des: rows[tier - 1].skill_quality_LvUP_des,
          skill_quality_LvUP_des: summary.join(','), localShadowBlades: true};
      }
    }
    const finaleStrength = scaledAttribute(formation.Attribute1AddDamege);
    const finaleAgility = scaledAttribute(formation.Attribute2AddDamege);
    tables.feat[formation.ID] = {...formation, localShadowAttributes: {
      Attribute1AddDamege: finaleStrength, Attribute2AddDamege: finaleAgility}};
    texts[originalFinale.Description] = texts[originalFinale.Description].replace(
      /【臂力加成】[^,\r\n]+,【身法加成】[^,\r\n]+/,
      `【臂力加成】中等（×${finaleStrength[1] / 1000}）,【身法加成】较多（×${finaleAgility[1] / 1000}）`);

    function description(id, grade, stage, group, value) {
      const row = base.skill_Trick[id];
      if (row.Trick_quality !== grade || row.Trick_use_quality !== stage ||
          row.Trick_des_group !== group || row.Trick_use_skill.length !== 1 || row.Trick_use_skill[0] !== school)
        throw Error('影忍三刀流原口诀归属已改变 ' + id);
      texts[row.Trick_skill_des] = value;
    }
    function buff(id, effect, fields) {
      const row = base.buff[id];
      if (row.Effect !== effect) throw Error('影忍三刀流原状态效果已改变 ' + id);
      tables.buff[id] = {...row, ...fields};
    }
    const burnBand = tables.skill_Trick[11337];
    const fullBurn = tables.skill_Trick[11341];
    if (burnBand.type !== 77 || burnBand.skill[0] !== ghostCut || burnBand.parameterM[2] !== 11340 ||
        fullBurn.type !== 66 || fullBurn.skill[0] !== ghostCut || fullBurn.parameterM[0] !== 2897 || fullBurn.parameterM[1] !== 2)
      throw Error('燃烧的刀的霸气分档已改变');
    tables.skill_Trick[11337] = {...burnBand, parameterM: [4, 6, 11340]};
    for (let id = 3093; id <= 3096; id++) {
      const proc = base.buff[id];
      if (proc.Effect !== 132 || proc.DataN[0] !== finale || proc.DataM[0] !== 3099)
        throw Error('亡者之戏的穿透触发来源已改变 ' + id);
    }
    function projectAccuracy(i, grade) {
      // Native passive, then the paired hit/parry states. Keep their equip/dispose lifecycle.
      buff(2878 + i, 20, {DataM: [accuracy[i]]});
      buff(2883 + i, 20, {DataM: [accuracy[i]]});
      const highHit = grade === 4 ? 15 : 25;
      if (grade >= 4) buff(grade === 4 ? 3102 : 3103, 20, {DataM: [highHit]});
      description(11099 + i, grade, 1, 100116, `影忍三刀流的拆招率、命中率提升${accuracy[i]}点。` +
        (grade >= 4 ? `自身霸气5层及以上时，影忍三刀流命中额外增加${highHit}点。` : ''));
    }

    function projectBurn(i, grade) {
      buff(2893 + i, 1, {DataN: [burnAttack[i]], DataM: [burnBase[i]], diejia: burnCap});
      buff(2888 + i, 82, {DataN: [healReduction[i]], DataM: [healReduction[i]]});
      const lines = [`鬼斩命中目标附带1层燃烧状态，持续2回合，最多叠加${burnCap}层。每层每回合造成${burnBase[i]}点加自身攻击力${burnAttack[i]}%的真实伤害。燃烧伤害等级${grade}。`];
      if (grade === 4) lines.push('自身拥有5层及以上霸气时，施展鬼斩额外附带1层燃烧状态。');
      if (grade === 5) lines.push('自身拥有4至6层霸气时，施展鬼斩额外附带1层燃烧状态。7层霸气时额外附带2层。');
      lines.push(`燃烧状态存在期间，气血和内力的状态回复效果降低${healReduction[i]}%。`);
      description(11104 + i, grade, 2, 100117, lines.join('\r\n'));
    }

    function projectOverlord(i, grade) {
      buff(2898 + i, 2, {Description:9290220, DataM: [-attackDown[i]]});
      buff(2903 + i, 20, {DataM: [-defenseDown[i]]});
      buff(2908 + i, 20, {Description:9290221, DataM: [-hitDown[i]]});
      buff(2913 + i, 20, {DataM: [-dodgeDown[i]]});
      const controlChance = grade === 4 ? 40 : 100;
      if (grade >= 4) {
        for (const [id, skill, status] of [[11346 + grade - 4, worlds, 2070], [11348 + grade - 4, ghostCut, 2868]]) {
          const proc = tables.skill_Trick[id];
          if (proc.type !== 4 || proc.skill[0] !== skill || proc.parameterM[0] !== status)
            throw Error('霸王武装的控制状态已改变 ' + id);
          tables.skill_Trick[id] = {...proc, parameterN: [controlChance]};
        }
      }
      const control = grade >= 4 ? `，有${controlChance}%几率额外附带` : '';
      const lines = [
        '三千世界命中臂力不高于自己的目标，会附带3回合【颤栗】状态' + (control ? control + '1回合虚弱状态。' : '。'),
        '鬼斩命中身法不高于自己的目标，会附带3回合【身形不稳】状态' + (control ? control + '1回合眩晕状态。' : '。'),
        `【颤栗】：攻击力降低${attackDown[i]}%，防御力降低${defenseDown[i]}点。`,
        `【身形不稳】：闪避降低${dodgeDown[i]}点，命中降低${hitDown[i]}点。`,
      ];
      if (grade >= 3) lines[1] += '属性降低等级' + grade + '。';
      if (grade >= 4) lines.push('【虚弱】：下次攻击必定打空。');
      description(11109 + i, grade, 2, 100118, lines.join('\r\n'));
    }

    function projectAura(i, grade) {
      const aura = tables.skill_Trick[11114 + i], cap = aura.parameterM[1];
      if (aura.type !== 76 || aura.parameterN[0] !== 1335 || cap !== (grade >= 4 ? 7 : 6))
        throw Error('霸气侧漏的原层数上限已改变');
      if (grade === 1) tables.skill_Trick[aura.ID] = {...aura, Trick_skill_id: 2134};
      description(aura.ID, grade, 3, 100119, `霸气层数上限提高至${cap}层，进入战斗获得${opening[i]}层霸气。` +
        (grade >= 2 ? `释放鬼斩和三千世界额外提供1层霸气，每层霸气使自身造成的伤害提高${auraDamage}%。` : ''));
    }

    function projectFinale(i, grade) {
      const grant = tables.skill_Trick[11119 + i], fixedDamage = tables.skill_Trick[11327 + i];
      const middle = tables.skill_Trick[11309 + i];
      if (grant.type !== 9 || grant.parameterM[0] !== finale || !grant.add.includes(fixedDamage.ID) ||
          !grant.add.includes(11326) || !grant.add.includes(middle.ID) || fixedDamage.type !== 3 ||
          fixedDamage.parameterN[0] !== 3 || fixedDamage.skill[0] !== finale || fixedDamage.add.length || middle.type !== 77 ||
          middle.parameterN[0] !== 1335 || middle.parameterM[0] !== 4 || middle.parameterM[1] !== 6)
        throw Error('亡者之戏的原授招或霸气分档已改变 ' + grant.ID);
      tables.skill_Trick[grant.ID] = {...grant, add: grant.add.filter(id => id !== 11326 && id !== fixedDamage.ID)};
      // A lower-grade finale can reach seven stacks through a separate high-grade aura.
      if (grade < 5) tables.skill_Trick[middle.ID] = {...middle, parameterM: [4, 7, middle.parameterM[2]]};
      buff(3082 + i, 24, {DataN: [lowBonus[i]]});
      buff(3087 + i, 24, {DataN: [middleBonus[i]]});
      const lines = ['新增绝招【亡者之戏】', '远程群攻伤害。',
        '施展时保留自身霸气，命中目标后获得1层霸气。',
        `自身有1至3层霸气时，造成的伤害提高${lowBonus[i]}%。`,
        `自身有4至${grade === 5 ? 6 : 7}层霸气时，造成的伤害提高${middleBonus[i]}%` +
          (grade >= 3 ? `，命中有${base.buff[3090 + grade].DataN[1]}%概率消除目标护体状态，并赋予目标${pierceTurns}回合穿透效果。` : '。')];
      if (grade === 5) lines.push(`自身有7层霸气时，造成的伤害提高${fullBonus}%，命中目标消除护体并赋予${pierceTurns}回合穿透效果。施展后清除自身可驱散的异常状态，三千世界冷却时间减少1回合。`);
      lines.push('冷却回合' + originalFinale.CD, '内力消耗' + originalFinale.Cost);
      description(grant.ID, grade, 3, 100120, lines.join('\r\n'));
    }
    for (const i of accuracy.keys()) {
      projectAccuracy(i, i + 1);
      projectBurn(i, i + 1);
      projectOverlord(i, i + 1);
      projectAura(i, i + 1);
      projectFinale(i, i + 1);
    }
    buff(3092, 24, {DataN: [fullBonus]});
    // The three opening passives already emit one, two and three native 1335 applications.
    for (const [id, slot] of [[213401, 2], [213501, 3], [213601, 4]]) {
      const row = base.feat[id];
      if (row['Buff' + slot + 'Probability'] || row['Buff' + (slot - 1) + 'ID'][0] !== 1335)
        throw Error('霸气侧漏开场被动已改变 ' + id);
      tables.feat[id] = {...row, ['Buff' + slot + 'Probability']: 100, ['Buff' + slot + 'ID']: [1335]};
    }
    return {tables, texts};
  }

  function installCombat(req) {
    const cf = req('CFMgr'), bridge = cf.localFiveSchoolCombat;
    if (bridge.shadowBlades) return;
    bridge.subscribe({stateAdded({state:s}) {
      if (s.id>=2898 && s.id<=2902) {
        const i=s.id-2898;
        s.localGraspDescription=`攻击降低${attackDown[i]}%，防御降低${defenseDown[i]}点。`;
      } else if (s.id>=2908 && s.id<=2912) {
        const i=s.id-2908;
        s.localGraspDescription=`闪避降低${dodgeDown[i]}点，命中降低${hitDown[i]}点。`;
      }
    }});
    bridge.wrap(req('MainSkill').prototype, 'addSpellGroup', function (original, args) {
      const id = Number(args[0].id);
      if (id >= 11099 && id <= 11123) {
        const required = Math.max(cf.dic.skill[school].op_quality, cf.dic.skill_Trick[id].Trick_use_quality);
        if (this.id !== school || !Number.isInteger(this.quality) || this.quality < required || this.quality > 3) return;
      }
      return original.apply(this, args);
    });
    // These five native IDs represent grades of the same burn. Replace a weaker
    // grade only after the new application passes native immunity and resistance.
    bridge.wrap(req('BattleEntity').prototype, 'addStatusAtOnce', function (original, args) {
      const burn = args[0];
      if (burn.id >= 2893 && burn.id <= 2897) {
        for (let id = 2897; id >= 2893; id--) {
          const current = this.getStateByEffectID(id);
          if (!current) continue;
          if (id > burn.id) { burn.disposeSideEffects(); return false; }
          if (id === burn.id) break;
          const accepted = original.apply(this, args);
          if (accepted) this.removeStatusEffect(current);
          return accepted;
        }
      }
      return original.apply(this, args);
    });
    // 3099 breaks guard for one turn and normally owns its 3101 child. Give
    // only this move's successful native proc an independently expiring pierce.
    bridge.wrap(req('Ef132').prototype, 'trigger', function (original, args) {
      const [target, skillID] = args;
      if (this.id < 3093 || this.id > 3096 || skillID !== finale) return original.apply(this, args);
      const prior = target.getStateByEffectID(3099);
      const result = original.apply(this, args), guard = target.getStateByEffectID(3099);
      if (guard && guard !== prior && guard.caster === this.target) {
        const index = guard.sideEffects.findIndex(effect => effect.id === 3101);
        if (index >= 0) guard.sideEffects.splice(index, 1)[0].numRounds = pierceTurns;
      }
      return result;
    });
    // Native 1335 survives unequipping. Its per-skill damage contribution and its
    // displayed stack count must change together when a lower cap trims live stacks.
    function updateAuraCap(owner, mantraCap) {
      const aura = owner.getStateByEffectID(1335);
      if (!aura || aura.caster !== owner) return;
      const limit = owner.maxNumOverlapBuffIds[1335] || mantraCap || cf.dic.buff[1335].diejia;
      const trim = aura.numOverlap > limit;
      if (trim) aura.dispose();
      aura.maxNumOverlap = limit;
      aura.maxNumOverlapTemp = mantraCap;
      aura.isOverlap = Boolean(mantraCap);
      if (trim) {
        aura.numOverlap = limit;
        aura.apply();
        owner._sID2NLayersDic[1335] = aura.numOverlap;
      }
    }
    // Native Spell77 skips its range check when the aura is absent. The
    // previous cast's child must end before a new cast can gain its first stack.
    // Family-wide Spell77/73 instances also need the right callback per move.
    function bindAuraCallbacks(spell) {
      const callbacks = new Map(), nativeApply = spell.applyToSkill, nativeDispose = spell.disposeForSkill;
      spell.applyToSkill = function (skill) {
        nativeApply.call(this, skill);
        if (this.type === 77) {
          const check = this.callback, child = this.cfg.parameterM[2];
          this.callback = () => {
            if (this.owner.hasEffectID(1335)) return check();
            if (this.group.has(child)) this.group.removeSpell(child);
          };
          skill.onSkillCasts[skill.onSkillCasts.length - 1] = this.callback;
        }
        callbacks.set(skill, this.callback);
      };
      spell.disposeForSkill = function (skill) {
        if (!callbacks.has(skill)) return;
        this.callback = callbacks.get(skill);
        callbacks.delete(skill);
        nativeDispose.call(this, skill);
      };
    }
    // Install the decorator before the opening passive fires, and unregister the same bound function.
    bridge.wrap(req('SpellFactory'), 'createSpell', function (original, args) {
      const spell = original.apply(this, args);
      if (spell.id >= 11304 && spell.id <= 11338 && (spell.type === 77 || spell.id === 11334 || spell.id === 11335))
        bindAuraCallbacks(spell);
      // Native Spell66 pre-increments an existing burn even when a new packet
      // is resisted. Put both offered stacks on the incoming instance instead.
      if (spell.id === 11341) {
        spell.applyToSkill = function (skill) {
          const [id, layers] = this.cfg.parameterM;
          this.callback = target => {
            const burn = req('StatusEffectFactory').createStatusEffect(id, this.owner, target, skill.id);
            burn.numOverlap = layers;
            target.addStatusAtOnce(burn);
          };
          skill.onSkillHits.push(this.callback);
        };
      }
      if (spell.id < 11114 || spell.id > 11118) return spell;
      const decorate = spell.decorator.bind(spell);
      // The native F attribute reads baseValue on demand, including after a
      // refresh, expiry or cap change. The equipped mantra owns the modifier.
      const damageBonus = spell.id > 11114 ? {baseMultiplier: 0, get baseValue() {
        const owner = spell.owner, aura = owner.getStateByEffectID(1335);
        return owner.attackSkillEquipped === school && aura?.caster === owner ? aura.numOverlap * auraDamage : 0;
      }} : null;
      spell.applyToOwner = function () {
        const decorators = this.owner.seDecDic[1335] ||= [];
        if (decorators.includes(decorate)) return;
        decorators.push(decorate);
        if (damageBonus) this.owner.finalAtkBonus.addRawBonus(damageBonus);
        updateAuraCap(this.owner, this.cfg.parameterM[1]);
        this.owner.attachPassiveSkill(this.cfg.Trick_skill_id);
      };
      spell.disposeEffectForOwner = function () {
        const decorators = this.owner.seDecDic[1335], index = decorators?.indexOf(decorate) ?? -1;
        if (index < 0) return;
        decorators.splice(index, 1);
        if (damageBonus) this.owner.finalAtkBonus.removeRawBonus(damageBonus);
        if (decorators.length === 0) delete this.owner.seDecDic[1335];
        updateAuraCap(this.owner, 0);
      };
      return spell;
    });
    // 2137 has no native skill_quality row. A copy or an unrelated actor keeps its own feat template.
    bridge.wrap(req('Feat').prototype, 'get', function (original, args) {
      const key = args[0], ds = this.dataSkill;
      if (ds?.id === finale && ds.mainSkillID === school && ds.owner?.attackSkillEquipped === school &&
          (key === 'Attribute1AddDamege' || key === 'Attribute2AddDamege') && !this.modifyMap[key]) {
        const owned = bridge.grasp(ds.owner, school);
        if (owned?.rare === 3 && owned.slot.some(id => id >= 11119 && id <= 11123) &&
            ds.owner.getSkill(school)?.hasUltimateSkill(finale))
          return cf.dic.feat[this.id].localShadowAttributes[key];
      }
      return original.apply(this, args);
    });
    bridge.shadowBlades = true;
  }
  return {qualitySkills, createOverlay, installCombat,
    isAttributeLabel:id=>Number.isInteger(Number(id)) && id>=firstLabel && id<firstLabel+qualitySkills.length*4};
});
