// Versioned wire names and progression used by the endless run only.
(function (root) {
  const paths=typeof module!=='undefined' && module.exports ? require('./endless-paths.js') : root.MapleEndlessPaths;
  function enhanceCost(level) {
    if (!Number.isSafeInteger(level) || level < 0) return null;
    const earlyDiscount = 1000 * Math.max(4 - level, 0);
    const cost = 8000 + 3360 * level + 1440 * level ** 2 - earlyDiscount;
    return Number.isSafeInteger(cost) ? cost : null;
  }
  // Each threshold is additive. Native RogueSuit still owns native sets.
  const tier = (count, bonuses, description) => ({count, bonuses, description});
  function weaponSuit(id, name, members, coefficient, bonuses, description) {
    return {id, name, members, tiers:[
      tier(2,[[coefficient,6]],['拳','剑','刀','棍','鞭','暗器'][coefficient-24] + '系数 +6'),
      tier(3,bonuses,description),
    ]};
  }
  const treasureSuits = [
    {id:9600101, name:'八爪攻守套', members:[446,447], tiers:[
      tier(2,[[5,700],[12,5]],'生命上限 +700，最终伤害减免 +5%')]},
    {id:9600102, name:'红温帅虾套', members:[460,461,462], tiers:[
      tier(3,[[38,7],[39,12]],'最终伤害 +7%，拆招 +12')]},
    weaponSuit(9600103,'拳镇金刚套',[134,140,146],24,[[10,8],[23,12]],'防御 +8，招架 +12'),
    weaponSuit(9600104,'剑影流光套',[135,141,147],25,[[7,18],[39,12]],'命中 +18，拆招 +12'),
    weaponSuit(9600105,'刀破千军套',[136,142,148],26,[[9,120],[22,8]],'攻击 +120，破防 +8'),
    weaponSuit(9600106,'棍扫山河套',[137,143,149],27,[[5,1600],[12,4]],'生命上限 +1600，减伤 +4%'),
    weaponSuit(9600107,'鞭逐流云套',[138,144,150],28,[[8,16],[7,12]],'闪避 +16，命中 +12'),
    weaponSuit(9600108,'暗器追魂套',[139,145,151],29,[[22,6],[38,5]],'破防 +6，最终伤害 +5%'),
    {id:9600109, name:'禅心回春套', members:[252,254,257], tiers:[
      tier(2,[[6,600]],'内力上限 +600'),tier(3,[[33,12],[21,10]],'异常抵抗 +12%，内伤抵抗 +10%')]},
    {id:9600110, name:'蟹将破阵套', members:[463,464,465], tiers:[
      tier(2,[[22,6]],'破防 +6'),tier(3,[[7,15],[38,6]],'命中 +15，最终伤害 +6%')]},
  ];
  const suitCount = (suit, treasure) => suit.members.filter(id => treasure?.[id] > 0).length;
  // Carry the HP value and slope at n=300 into the tail. Each floor adds
  // more HP, with the exponent tapering towards 1.25 on very long runs.
  function guardGrowth(n,rank) {
    const opening = Math.min(n,100);
    const middle = Math.min(200,Math.max(0,n-100));
    const late = Math.max(0,n-300);
    // Ramp up with the two gear unlocks, then taper their contribution
    // as the increasingly expensive upgrades slow down.
    const gear = 22*n**3/(25**3+n**3)/(1+(n/88)**3);
    // On the shortest route the first large native stage increase starts
    // on floor 13. Ease off then, joining the gear curve at skill level 600.
    const hp=n<30 ? 1.156**Math.min(11,n)*1.075**Math.max(0,n-11) :
      1 + 0.14*opening + 0.001*opening**2 + 0.44*middle + 0.0045*middle**2 +
      2.24*late + 0.16*late**2 / (1 + late/120)**0.75 + gear;
    // Allow time for the first emotion treasures to awaken. Ease from
    // the original curve into the late game without a jump at floor 101.
    const progress=(Math.max(0,n-100)/300)**2;
    const endurance=1+2*progress/(1+progress);
    return {
      hp:hp*(1 + 0.8*rank)*endurance,
      depth:1.2*opening + 0.0005*opening**2 + 0.94*middle + 0.0003*middle**2 +
        0.8*late*(1 + late/500)**0.28,
    };
  }
  const cloudHand = Object.freeze({skillID:1991, baseStatus:2280, bonusStatus:2281,
    basePerFloor:500, bonusPerFloor:100, bonusPercent:40});

  function bindCloudHand(player, floor) {
    if (!Number.isSafeInteger(floor) || floor < 1) throw Error('无尽探云手的开战层数无效');
    const skill = player.getSkill(cloudHand.skillID);
    const feat = skill.getFeat(skill.get('ID1'));
    // Keep the native guaranteed and 40% rolls. Removing the third status
    // from this feat instance also removes its independent rare roll.
    feat.modifyMap.Buff3ID = [];
    const apply = player.addStatusAtOnce;
    player.addStatusAtOnce = function (effect) {
      if (effect.pSkillID === cloudHand.skillID && effect.caster === this &&
          (effect.id === cloudHand.baseStatus || effect.id === cloudHand.bonusStatus)) {
        const perFloor = effect.id === cloudHand.baseStatus ? cloudHand.basePerFloor : cloudHand.bonusPerFloor;
        const silver = perFloor * Math.min(20,floor) + perFloor / 5 * Math.max(0,floor - 20);
        if (!Number.isSafeInteger(silver) || !Number.isSafeInteger(this.coins + silver)) throw Error('探云手所得超出局内银两上限');
        effect._dn = [silver];
      }
      return apply.call(this,effect);
    };
  }
  function restoreVitals(entity, values) {
    entity.hp.limit = Math.min(values[28],entity.hp.finalValue);
    entity.hp.remaining = Math.min(values[27],entity.hp.limit);
    entity.mp.remaining = Math.min(values[29],entity.mp.limit);
    entity.initialHp = entity.hp.remaining;
    entity.initialHpLimit = entity.hp.limit;
  }
  const maxBookStar = 6;
  const fullForgeCount = 80;
  // Preview the same single fusion that the ledger will perform. A gifted
  // book is deposited separately and never triggers another fusion.
  function bookUpgrade(copies,star) {
    if (!copies || star>=maxBookStar) return;
    for (let partner=maxBookStar-1;partner>0;partner--) if (copies[partner]>0) {
      const from=Math.max(partner,star);
      return {partner,from,to:from+1};
    }
  }
  const rules = Object.freeze({
    calculationVersion:'endless-v8',
    isQuickWin:(win,turn)=>win && Number.isSafeInteger(turn) && turn>=1 && turn<=3,
    treasureSuits, suitCount,
    cloudHand,
    methods: Object.freeze({state:'getEndlessState', rank:'getEndlessRank', start:'startEndlessRun', act:'actEndlessRun'}),
    routeRows: Object.freeze(['nodes','preview','afterPreview','thirdPreview','fourthPreview']),
    bossGap: Object.freeze([6,10]),
    bosses: Object.freeze([16084,16085,16503,16504,16505,16565,16634,16635,16974,16975,16976,17330,17331,17332]),
    bookPrices: Object.freeze([0,800,2400,4800,9600,14400]),
    openingStar:4,
    maxBookStar, bookUpgrade,
    silverPerYuanbao: 3000,
    enhanceCost,
    applyEquipment(entity, entries, values) {
      for (const {slot,itemID,bonuses} of entries || []) {
        const item = entity.getEquipment(slot);
        if (Number(item?.data.itemID) !== itemID) throw Error('无尽强化装备与战斗快照不符');
        if (item.endlessBonusesApplied) continue;
        item.endlessBonusesApplied = true;
        const add = owner => {for (const [id,value] of bonuses) if (value) item.addProperty(owner,id,value);};
        // addProperty also records the bonus on this equipment. Native disarm
        // removes it together with ordinary gear, including in-battle disarms.
        let armed = entity;
        const arm = item.arm, disarm = item.disarm;
        item.arm = function (owner) {
          arm.call(this,owner);
          if (armed !== owner) { add(owner); armed = owner; }
        };
        item.disarm = function (owner) {
          disarm.call(this,owner);
          if (armed === owner) armed = null;
        };
        add(entity);
      }
      if (entries?.length && values) restoreVitals(entity,values);
      return entity;
    },
    difficulty: bosses => Math.min(26, 1 + bosses),
    enemySkillLevel: floor => Math.min(600, 300 + 10 * (floor - 1)),
    enemyStats(stage, floor, kind = 'fight', previous = stage, progress = 1) {
      const n = floor - 1;
      // The opening stays at the teaching baseline. Rank differences ramp
      // up over the first 20 floors, including on transformed opponents.
      const rank = (kind === 'boss' ? 1 : kind === 'elite' ? 0.5 : 0) * Math.min(1,n / 20);
      const stat = (key, multiplier, extra = 0) => {
        // Ease into large native HP jumps so the first interpolation step
        // does not compound the fastest part of the opening curve.
        const blend = key==='HP' && stage.HP > previous.HP*1.3 ? progress*(1+progress)/2 : progress;
        const base = previous[key] + (stage[key] - previous[key]) * blend;
        return Math.min(Number.MAX_SAFE_INTEGER, Math.floor(base * 7 / 10 * multiplier + extra));
      };
      const {hp,depth} = guardGrowth(n,rank);
      const traits = 1 + 0.005 * depth;
      const growth = Math.max(0,depth - 12.5);
      return {
        bili:stat('bili',traits), shenfa:stat('shenfa',traits),
        gengu:stat('gengu',traits), wuxing:stat('wuxing',traits),
        BreakDef:stat('BreakDef',traits,0.55 * growth),
        HP:stat('HP',hp),
        MP:stat('MP',1 + 0.018 * depth),
        Defense:stat('Defense',(1 + 0.03 * depth) ** 0.6),
        Attack:stat('Attack',1 + 0.2 * rank, growth * (4 + rank) + 6*Math.max(0,depth-125)),
        Hit:stat('Hit',1,2 * growth + 3*Math.max(0,depth-125)), Miss:stat('Miss',1,0.45 * growth),
        InterDamRes:stat('InterDamRes',1),
      };
    },
    fullForgeCount, growthCaps:Object.freeze({63:20,88:25,225:27}),
    applyTreasures(req, entity, count, treasure, values, progression, growth) {
      if (entity.endlessTreasureBonusesApplied) return entity;
      const active = treasureSuits.flatMap(suit => {
        const owned = suitCount(suit,treasure);
        return suit.tiers.filter(t => owned >= t.count);
      });
      if (!count && !active.length && !progression && !growth) return entity;
      const RawBonus = req('RawBonus');
      const add = (id, value) => entity.id2AttributeDic[id].addRawBonus(new RawBonus(value));
      if (count) {
        const full=Math.min(count,fullForgeCount), extra=count-full;
        for (const id of [1,2,3,4]) add(id,5*full+extra);
        add(5,500*full+125*extra);
        add(6,200*full+50*extra);
        add(38,4*full+extra);
      }
      for (const tier of active) for (const [id,value] of tier.bonuses) add(id,value);
      if (growth) {
        const wins=(treasure[88] ? growth[88] || 0 : 0)+(treasure[225] ? growth[225] || 0 : 0);
        if (wins) for (const id of [1,2,3,4]) add(id,2*wins);
        // Add the original 15% or 30% normal-attack effect to 后出师表.
        if (treasure[63] && growth[63]>=10) entity.initBuffs.push(growth[63]>=20 ? 2327 : 2303);
      }
      if (progression) paths.permanent(req,entity,progression);
      entity.endlessTreasureBonusesApplied = true;
      restoreVitals(entity,values);
      return entity;
    },
    createBattle(req, input) {
      const utils = req('MadUtils');
      const data = JSON.parse(JSON.stringify(input.playerData));
      utils.parsePlayerData(data);
      const player = rules.applyTreasures(req, utils.createPlayerBattleEntity(data),
        input.forgeCount, input.playerData.treasure, input.playerData.baseValueAy,input.paths,input.growth);
      rules.applyEquipment(player,input.equipmentBonuses,input.playerData.baseValueAy);
      if (player.outwitSkill === cloudHand.skillID) bindCloudHand(player,input.floor);
      player.isBoss = input.isBoss;
      function opponent(template) {
        const entity = new (req('NpcBattleEntity'))();
        utils.initRivalEntity(entity, JSON.parse(JSON.stringify(template)));
        entity.battleID = String(input.npcID) === String(player.battleID) ? input.npcID + 1 : input.npcID;
        entity.serverNpcID = input.npcID;
        entity.isBoss = input.isBoss;
        return entity;
      }
      const enemy=opponent(input.enemyData),forms=input.forms.map(opponent);
      if (input.emotions) {
        player.initBuffs.push(...input.emotions.player);
        for (const guard of [enemy,...forms]) {
          guard.initBuffs.push(...input.emotions.enemy);
          // In long fights consecutive hits can keep native 忿恨 at 99
          // stacks. Use the five-stack limit of its treasure counterpart.
          if (input.emotions.enemy.some(id=>id===3269 || id===3291)) {
            const apply=guard.addStatusAtOnce;
            guard.addStatusAtOnce=function(effect) {
              if ([3271,3272,3293,3294].includes(effect.id)) effect.maxNumOverlap=5;
              return apply.call(this,effect);
            };
          }
        }
      }
      // Native reflection assumes two comparable health pools. A late boss
      // can have thousands of times the player's HP. Keep reflection in
      // proportion to the share of its health removed by the attack.
      for (const guard of [enemy,...forms]) {
        for (const key of ['getValidRetRatio','getValidMpReflectRatio']) {
          const original=guard[key];
          guard[key]=function(...args) {
            return original.apply(this,args)*Math.min(.25,.6*player.hp.finalValue/Math.max(1,this.hp.finalValue));
          };
        }
      }
      const start=input.paths && paths.prepare(req,player,enemy,forms,input.paths);
      const bs = new (req('BattleSystemRogue'))(input.seed, player, enemy, false);
      if (start) start(bs);
      for (const [i,template] of input.forms.entries()) {
        const form = forms[i];
        form.start(bs);
        bs.npcEntitys[template.NpcID] = form;
      }
      return bs;
    },
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = rules;
  root.MapleEndlessRules = rules;
})(globalThis);
