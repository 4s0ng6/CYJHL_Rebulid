// Versioned wire names and progression used by the endless run only.
(function (root) {
  function enhanceCost(level) {
    if (!Number.isSafeInteger(level) || level < 0) return null;
    const earlyDiscount = 1000 * Math.max(4 - level, 0);
    const cost = 8000 + 3360 * level + 1440 * level ** 2 - earlyDiscount;
    return Number.isSafeInteger(cost) ? cost : null;
  }
  const floorStat = (value, multiplier) => value === 0 ? 0 :
    Math.min(Number.MAX_SAFE_INTEGER, Math.floor(value * 7 / 10 * multiplier));
  // These original treasures have no native suit. Apply their endless-only
  // completion bonuses through the same RawBonus attributes as RogueSuit.
  const treasureSuits = [
    {id:9600101, name:'八爪攻守套', members:[446,447], bonuses:[[5,700],[12,5]],
      description:'生命上限 +700，最终伤害减免 +5%'},
    {id:9600102, name:'红温帅虾套', members:[460,461,462], bonuses:[[38,7],[39,12]],
      description:'最终伤害 +7%，拆招 +12'},
  ];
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
        const silver = perFloor * floor;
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
  const rules = Object.freeze({
    calculationVersion:'endless-v4',
    treasureSuits,
    cloudHand,
    methods: Object.freeze({state:'getEndlessState', rank:'getEndlessRank', start:'startEndlessRun', act:'actEndlessRun'}),
    bossGap: Object.freeze([6,10]),
    bosses: Object.freeze([16085,16084]),
    bookPrices: Object.freeze([0,800,2400,4800,9600,14400]),
    openingStar:4,
    maxBookStar:6,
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
    enemyStats(stage, floor) {
      const n = floor - 1;
      const lowGrowth = 1 + 0.004 * n;
      return {
        bili:floorStat(stage.bili,lowGrowth), shenfa:floorStat(stage.shenfa,lowGrowth),
        gengu:floorStat(stage.gengu,lowGrowth), wuxing:floorStat(stage.wuxing,lowGrowth),
        BreakDef:floorStat(stage.BreakDef,lowGrowth),
        HP:floorStat(stage.HP,1.018 ** n), MP:floorStat(stage.MP,1 + 0.018 * n),
        Defense:floorStat(stage.Defense,(1 + 0.03 * n) ** 0.6),
        Attack:floorStat(stage.Attack,1), Hit:floorStat(stage.Hit,1),
        Miss:floorStat(stage.Miss,1), InterDamRes:floorStat(stage.InterDamRes,1),
      };
    },
    applyTreasures(req, entity, count, treasure, values) {
      const complete = treasureSuits.filter(suit => suit.members.every(id => treasure?.[id] > 0));
      if ((!count && !complete.length) || entity.endlessTreasureBonusesApplied) return entity;
      const RawBonus = req('RawBonus');
      const add = (id, value) => entity.id2AttributeDic[id].addRawBonus(new RawBonus(value));
      if (count) {
        const amounts = {1:5, 2:5, 3:5, 4:5, 5:500, 6:200, 38:4};
        for (const [id, amount] of Object.entries(amounts)) add(id,amount * count);
      }
      for (const suit of complete) for (const [id,value] of suit.bonuses) add(id,value);
      entity.endlessTreasureBonusesApplied = true;
      restoreVitals(entity,values);
      return entity;
    },
    createBattle(req, input) {
      const utils = req('MadUtils');
      const data = JSON.parse(JSON.stringify(input.playerData));
      utils.parsePlayerData(data);
      const player = rules.applyTreasures(req, utils.createPlayerBattleEntity(data),
        input.forgeCount, input.playerData.treasure, input.playerData.baseValueAy);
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
      const bs = new (req('BattleSystemRogue'))(input.seed, player, opponent(input.enemyData), false);
      for (const template of input.forms) {
        const form = opponent(template);
        form.start(bs);
        bs.npcEntitys[template.NpcID] = form;
      }
      return bs;
    },
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = rules;
  root.MapleEndlessRules = rules;
})(globalThis);
