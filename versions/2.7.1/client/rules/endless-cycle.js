// Versioned wire names and progression used by the endless run only.
(function (root) {
  // Silver is integral. Keep the exact floor of 8000 * (8/5)^n until the
  // price exceeds what a saved balance can represent.
  const prices = [];
  for (let n=8000n,d=1n; n/d<=BigInt(Number.MAX_SAFE_INTEGER); n*=8n,d*=5n) prices.push(Number(n/d));
  function restoreVitals(entity, values) {
    entity.hp.limit = Math.min(values[28],entity.hp.finalValue);
    entity.hp.remaining = Math.min(values[27],entity.hp.limit);
    entity.mp.remaining = Math.min(values[29],entity.mp.limit);
    entity.initialHp = entity.hp.remaining;
    entity.initialHpLimit = entity.hp.limit;
  }
  const rules = Object.freeze({
    methods: Object.freeze({state:'getEndlessState', rank:'getEndlessRank', start:'startEndlessRun', act:'actEndlessRun'}),
    bossGap: Object.freeze([6,10]),
    bosses: Object.freeze([16085,16084]),
    bookPrices: Object.freeze([0,800,2400,4800,9600,14400]),
    openingStar:4,
    maxBookStar:6,
    silverPerYuanbao: 3000,
    enhanceCost: level => Number.isSafeInteger(level) && level >= 0 ? prices[level] ?? null : null,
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
    enemyVital(teachingValue, floor) {
      if (!teachingValue) return 0;
      return Math.min(Number.MAX_SAFE_INTEGER, Math.floor(teachingValue * 7 / 10 * Math.pow(1.2, floor - 1)));
    },
    applyForge(req, entity, count, values) {
      if (!count) return entity;
      const RawBonus = req('RawBonus');
      const amounts = {1:5, 2:5, 3:5, 4:5, 5:500, 6:200, 38:4};
      for (const [id, amount] of Object.entries(amounts))
        entity.id2AttributeDic[id].addRawBonus(new RawBonus(amount * count));
      restoreVitals(entity,values);
      return entity;
    },
    createBattle(req, input) {
      const utils = req('MadUtils');
      const data = JSON.parse(JSON.stringify(input.playerData));
      utils.parsePlayerData(data);
      const player = rules.applyForge(req, utils.createPlayerBattleEntity(data),
        input.forgeCount, input.playerData.baseValueAy);
      rules.applyEquipment(player,input.equipmentBonuses,input.playerData.baseValueAy);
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
