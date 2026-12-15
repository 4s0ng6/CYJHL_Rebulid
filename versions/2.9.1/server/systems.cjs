const store = require("./store.cjs"),
  tables = require("./config/tables.json"),
  sys = require("./config/systems.json"),
  C = require("./config/constants.json");
const growth = require('./skill-growth.cjs');
const fail = (message) => ({ eRet: 0, localUnsupported: true, message });
function getEquip(r, id) {
  const row = r.PlayerEquip[id];
  return row && row[1] > 0
    ? { row, item: tables.item[row[0] === 1 ? id : row[1]] }
    : null;
}
function locked(r, id) {
  return (r.equipLocks || []).map(String).includes(String(id));
}
function payItems(r, pairs) {
  const costs = {},
    field = { 4001: 35, 4002: 18, 4003: 34 };
  for (const [id, n] of pairs)
    if (id && n > 0) costs[id] = (costs[id] || 0) + n;
  const balance = (id) =>
    Number(id)===1?r.curGold||0:tables.item[id]?.Type===1?r.PlayerEquip[id]?.[0]===1?r.PlayerEquip[id][1]:0:field[id] === undefined ? r.itemObj[id] || 0 : r.baseValueAy[field[id]];
  if (Object.entries(costs).some(([id, n]) => balance(id) < n)) return false;
  for (const [id, n] of Object.entries(costs))
    if(Number(id)===1)r.curGold-=n;
    else if(tables.item[id]?.Type===1){r.PlayerEquip[id][1]-=n;if(!r.PlayerEquip[id][1])delete r.PlayerEquip[id];}
    else if (field[id] === undefined) r.itemObj[id] -= n;
    else r.baseValueAy[field[id]] -= n;
  return true;
}
function endTraining(p) {
  const r = store.get(),
    t = r.training;
  if (!t) return fail("尚未开始打坐或练功");
  const rules = require('./training-rules.cjs'), now = Date.now();
  const elapsed = Math.max(
    0,
    Math.min(28800, (now - t.beginTime) / 1000),
  );
  let result;
  store.update((role) => {
    const b = role.baseValueAy;
    let hg = Math.min(b[31], t.hg ?? b[31]);
    const active = Math.min(
      elapsed,
      hg / Math.max(0.001, t.hungerSpeed ?? (Number(p.speed) || 0.03)),
    );
    const profile=t.profile||rules.profile(role,t.flag,t.beginTime),buffs=rules.buffsAtStart(role,now);
    if (t.operate === 2) {
      const gain = rules.progress(profile,buffs,active,2);
      let progress = (role.meditationPgr || 0) + gain,
        limit = Number(t.maxMp) || b[12],
        added = 0;
      const maxBonus =
        Math.max(
          ...Object.entries(role.skillMap)
            .filter(
              ([id]) =>
                tables.skill[id]?.Type === 3 && tables.skill[id]?.Type1 === 2,
            )
            .map(([, row]) => row[0]),
          0,
        ) * (Number(C[33]) || 10);
      while (progress >= limit && added < 10000 && b[32]+added < maxBonus) {
        progress -= limit;
        limit++;
        added++;
      }
      b[32] = Math.min(maxBonus, b[32] + added);
      role.meditationPgr = b[32]>=maxBonus?0:progress;
    } else {
      const row = role.skillMap[t.skillID],
        coefficient = rules.skillCoefficient(role,t.skillID);
      let progress =
        Number(row[1]) +
        rules.progress(profile,buffs,active);
      const cap = growth.limit(role,t.skillID);
      const stopped = () => row[0] >= cap || growth.required(t.skillID,row[0],row[2]);
      if (stopped()) progress = row[1];
      while (!stopped()) {
        const lv = tables.level[row[0]],
          cost = Math.floor(
            lv.SkillPotential *
              coefficient * profile.costCoefficient,
          );
        const need = Math.floor(lv.SkillPotential * coefficient);
        if (progress < need || b[34] < cost)
          break;
        progress -= need;
        b[34] -= cost;
        row[0]++;
        if (stopped()) progress = 0;
      }
      row[1] = progress;
    }
    rules.consume(role,buffs,active);
    b[31] = Math.max(0, hg - active * (t.hungerSpeed ?? (Number(p.speed) || 0.03)));
    b[36] += active;
    delete role.training;
    result = {
      eRet: 1,
      ...rules.remaining(role,now),
      gTime: b[36],
      hg: b[31],
      hgtimes: b[42],
      skillid: t.skillID || 0,
      skillArr: [],
    };
  });
  return result;
}
function rpc(method, p) {
  const breakthrough = require('./skill-break.cjs').rpc(method,p);
  if (breakthrough) return breakthrough;
  const r = store.get();
  if(['equipWash','changeProperty','equipSuitsUpgrade','EquipSuitsUpgrade','equipInherit'].includes(method))try{
    for(const id of method==='equipInherit'?p.idArr||[]:[p.itemID||p.id])require('./equipment-id.cjs').assertUnambiguous(r,id);
  }catch(error){return fail(error.message);}
  if (
    r.forging &&
    [
      "PutOnEquipment",
      "equipWash",
      "changeProperty",
      "equipUpgrade",
      "equipResolve",
      "equipBatchResolve",
      "equipInherit",
    ].includes(method)
  ) {
    const ids =
      method === "PutOnEquipment"
        ? Object.values(p.equipments || {})
        : method === "equipBatchResolve"
          ? p.itemIDs || p.ids || p.idArr || []
          : method === "equipInherit"
            ? p.idArr || []
            : [p.itemID || p.id];
    if (ids.some((id) => String(id) === String(r.forging.sourceID)))
      return fail("该装备正在重铸，请先完成重铸");
  }
  switch (method) {
    case "getSkillGrasp":
      return {
        eRet: 1,
        skillGrasp: require('./grasp-policy.cjs').publicGrasp(r.skillGrasp),
      };
    case "upgradeVein": {
      const a = sys.acupoint[p.veinID],
        lv = (r.veinObj?.[1]?.[p.veinID] || 0) + 1;
      if (!a || lv > a.maxlevel) return fail("穴位已满级或不存在");
      const cost = a.cost[lv - 1] || 0;
      if ((r.veinObj?.[0] || 0) < cost) return fail("真元不足");
      if ((a.mutex || []).some((id) => r.veinObj?.[1]?.[id] > 0))
        return fail("该穴位与已开启穴位互斥");
      store.update((role) => {
        role.veinObj ||= [0, {}];
        role.veinObj[0] -= cost;
        role.veinObj[1][p.veinID] = lv;
      });
      return {
        eRet: 1,
        veinID: Number(p.veinID),
        lv,
        psych: store.get().veinObj[0],
      };
    }
    case "restVein": {
      store.update((role) => {
        role.veinObj ||= [0, {}];
        for (const [id, lv] of Object.entries(role.veinObj[1]))
          if (sys.acupoint[id]?.meridians !== 4) {
            role.veinObj[0] += sys.acupoint[id].cost
              .slice(0, lv)
              .reduce((a, b) => a + b, 0);
            delete role.veinObj[1][id];
          }
      });
      return { eRet: 1, psych: store.get().veinObj[0] };
    }
    case "BeginMeditation":
    case "BeginTraining": {
      const rules = require('./training-rules.cjs');
      if(r.training&&r.training.operate!==(method==='BeginMeditation'?2:1))return require('./onhook.cjs').blocked(r);
      if (r.training)
        return {
          eRet: 2,
          skillID: r.training.skillID,
          beginTime: r.training.beginTime,
          hyTime: r.training.buffs?.hanyusuiTime ?? rules.storedHanyusui(r,r.training.beginTime),
          hanyusuiTime: r.training.buffs?.hanyusuiTime ?? rules.storedHanyusui(r,r.training.beginTime),
          localTrainingState:rules.clientState(r),
        };
      const occupied=require('./onhook.cjs').blocked(r);
      if(occupied)return occupied;
      if (Number(p.flag)===1&&!require('./config/battle-config.json').tables.bedlevel[r.marryObj?.bedLevel]?.capacity)
        return fail('请先购买床铺');
      const hunger=Math.min(r.baseValueAy[31],Number(p.hg??r.baseValueAy[31]));
      if (!Number.isFinite(hunger)||Math.floor(hunger)<=0) return fail('饱食度不足');
      if (method === "BeginTraining" && !r.skillMap[p.skillID])
        return fail("尚未学会该武学");
      const beginTime = Date.now(),
        operate = method === "BeginMeditation" ? 2 : 1,
        buffs = rules.remaining(r,beginTime),
        entity = require('./battle-runtime.cjs').player(r);
      if (operate === 1) {
        const [lv,,broken] = r.skillMap[p.skillID];
        if (lv >= growth.limit(r,p.skillID,entity) || growth.required(p.skillID,lv,broken))
          return fail('武学达到上限或需要先突破');
      }
      store.update((role) => {
        role.training = {
          operate,
          skillID: Number(p.skillID) || 0,
          beginTime,
          flag: Number(p.flag) === 1 ? 1 : 0,
          buffs,
          profile:rules.profile(role,p.flag,beginTime,entity),
          hungerSpeed: entity.hungerConsumingSpeed.finalValue,
          hg: hunger,
          maxMp: Number(p.maxMp) || role.baseValueAy[12],
        };
      });
      return {
        eRet: 1,
        skillID: Number(p.skillID) || 0,
        beginTime,
        hyTime: buffs.hanyusuiTime,
        hanyusuiTime: buffs.hanyusuiTime,
        localTrainingState:rules.clientState(store.get(),beginTime),
        isCollective: 0,
      };
    }
    case "EndMeditation":
    case "EndTraining":
      if(r.training&&r.training.operate!==(method==='EndMeditation'?2:1))return fail('当前挂机类型不匹配');
      return endTraining(p);
    case "CheckOnHook":
      return {
        ...store.loadGame().OnhookObj,
        eRet: 1,
        OnhookObj: store.loadGame().OnhookObj,
      };
    case "getVigor":
      return { eRet: 1, vigor: r.vigor || 0 };
    case "useVigorMeditation":
    case "useVigorUpGradeSkill": {
      if ((r.vigor || 0) < 1) return fail("精力不足");
      if (method === 'useVigorUpGradeSkill') {
        const row = r.skillMap[p.skillID];
        if (!row || row[0] >= growth.limit(r,p.skillID) || growth.required(p.skillID,row[0],row[2]))
          return fail('武学达到上限或需要先突破');
      }
      store.update((role) => {
        role.vigor--;
        if (method === "useVigorMeditation") role.baseValueAy[32] += 100;
        else role.skillMap[p.skillID][0]++;
      });
      return { eRet: 1, vigor: store.get().vigor, skillID: p.skillID };
    }
    case "UnloadingEuipment": {
      store.update((role) => {
        for (let slot = 1; slot <= 7; slot++) role.equipments[slot] = null;
      });
      return { eRet: 1, equipments: store.get().equipments };
    }
    case "PutOnEquipment": {
      const eqs = p.equipments;
      if (!eqs || typeof eqs !== "object") return fail("装备列表无效");
      for (const [slot, id] of Object.entries(eqs))
        if (
          Number(slot) < 1 ||
          Number(slot) > 7 ||
          (id && getEquip(r, id)?.item.EquipType !== Number(slot))
        )
          return fail("装备不存在或部位不符");
      store.update((role) => Object.assign(role.equipments, eqs));
      return { eRet: 1, equipments: store.get().equipments };
    }
    case "getEquipLock":
      return { eRet: 1, equipLocks: r.equipLocks || [] };
    case "addEquipLock":
    case "delEquipLock": {
      const id = Number(p.id || p.itemID);
      if (!getEquip(r, id)) return fail("装备不存在");
      store.update((role) => {
        role.equipLocks = (role.equipLocks || []).filter((x) => x !== id);
        if (method === "addEquipLock") role.equipLocks.push(id);
      });
      return { eRet: 1, equipLocks: store.get().equipLocks };
    }
    case "getWashEquip":
      return {
        eRet: 1,
        equipObj: Object.fromEntries(
          Object.entries(r.PlayerEquip)
            .filter(([, e]) => e[0] === 2)
            .map(([id]) => [id, r.washStats?.[id] || [0, 0, 0, 0, 0]]),
        ),
      };
    case "equipWash": {
      const id = Number(p.itemID),
        eq = getEquip(r, id);
      if (!eq || eq.row[0] !== 2 || !eq.item.canwash)
        return fail("该装备不可洗炼");
      const result = require("./washing.cjs").wash(r, p, eq);
      if (result.eRet !== undefined) return result;
      store.update((role) => {
        role.curGold -= result.cost.gold;
        role.itemObj[result.cost.essenceID] =
          (role.itemObj[result.cost.essenceID] || 0) - result.cost.essence;
        role.washEquip ||= {};
        role.washEquip[id] = result.fresh;
        role.washStats ||= {};
        role.washStats[id] = result.stats;
      });
      return {
        eRet: 1,
        itemID: id,
        newAtt: result.fresh,
        addArr: result.stats,
      };
    }
    case "changeProperty": {
      const id = Number(p.itemID);
      if (!getEquip(r, id) || !r.washEquip?.[id])
        return fail("没有待替换的洗练属性");
      store.update((role) => {
        role.PlayerEquip[id][2] = role.washEquip[id];
        delete role.washEquip[id];
      });
      return { eRet: 1 };
    }
    case "equipUpgrade":
    case "equipSuitsUpgrade":
    case "EquipSuitsUpgrade": {
      const id = Number(p.id),
        eq = getEquip(r, id);
      if (!eq || locked(r, id)) return fail("装备不存在或已锁定");
      const effective=r.inheritObj?.[id]?.[0]||eq.item.ID,up = sys.equip_up[effective];
      if (!up || !tables.item[up.item]) return fail("该装备已达到当前升级上限");
      const pairs = Array.from({ length: 6 }, (_, i) => [
        up["material" + (i + 1)],
        Number(up["num" + (i + 1)]) || 0,
      ]);
      const draft = structuredClone(r);
      if (!payItems(draft, pairs)) return fail("升级材料不足");
      let newID = id,
        row = structuredClone(eq.row);
      if (row[0] === 1) {
        newID = up.item;
        row = [1, (draft.PlayerEquip[newID]?.[1] || 0) + 1, eq.row[2] || 0];
      } else if(!r.inheritObj?.[id])row[1] = up.item;
      store.update((role) => {
        role.itemObj = draft.itemObj;
        role.curGold=draft.curGold;role.PlayerEquip=draft.PlayerEquip;
        for (const i of [18, 34, 35])
          role.baseValueAy[i] = draft.baseValueAy[i];
        if (eq.row[0] === 1) {
          role.PlayerEquip[id][1]--;
          if (!role.PlayerEquip[id][1]) delete role.PlayerEquip[id];
        }
        role.PlayerEquip[newID] = row;
        if(role.inheritObj?.[id])role.inheritObj[id]=[up.item];
        for (const slot in role.equipments)
          if (Number(role.equipments[slot]) === id)
            role.equipments[slot] = newID;
      });
      return { eRet: 1, playerEquip: { [newID]: row },...(r.inheritObj?.[id]?{equipInherit:[newID,up.item]}:{}) };
    }
    case "equipInherit": {
      const [target, source] = p.idArr || [],
        a = getEquip(r, target),
        b = getEquip(r, source);
      if (
        !a ||
        !b ||
        String(target) === String(source) ||
        locked(r, source) ||
        locked(r, target) ||
        r.forging?.sourceID == target ||
        r.forging?.sourceID == source ||
        ![1, 2].includes(Number(p.type)) ||
        b.row[0] !== 2 ||
        a.item.EquipType !== b.item.EquipType ||
        a.item.WeaponType !== b.item.WeaponType
      )
        return fail("传承装备不符合条件");
      const pay = Object.values(sys.equip_pay).find(
        (x) =>
          Math.max(a.item.equiplevel, b.item.equiplevel) >= x.level_begin &&
          Math.max(a.item.equiplevel, b.item.equiplevel) <= x.level_end,
      );
      const draft = structuredClone(r);
      if (!pay) return fail("该等级暂无传承配置");
      const shell=tables.item[r.inheritObj?.[target]?.[0]||a.item.ID],cost=structuredClone(Number(p.type) === 1 ? pay.item : pay.item1);
      if(shell.Effect>0&&shell.BuffSet>0)cost[1]*=2;
      if (!payItems(draft, [cost]))
        return fail("传承材料不足");
      const nextID=require('./equipment-id.cjs').allocator(r),uid =
        a.row[0] === 2
          ? target
          : nextID();
      const previousShell=Number(r.inheritObj?.[source]?.[0])||0;
      if(previousShell&&!tables.item[previousShell])return fail('原传承底装配置不存在');
      // A[star] -> B returns A, while B is consumed into the new inherited gear.
      // Older transactions returned B again and silently discarded A's shell.
      const returnedID=previousShell?previousShell:a.row[0]===1?Number(target):nextID();
      if(previousShell&&a.row[0]===2&&Array.isArray(a.row[3])&&a.row[3].some(Number))return fail('请先卸下主装备魂晶');
      store.update((role) => {
        role.itemObj = draft.itemObj;
        role.curGold=draft.curGold;
        for (const i of [18, 34, 35])
          role.baseValueAy[i] = draft.baseValueAy[i];
        if(previousShell){
          if(a.row[0]===1){role.PlayerEquip[target][1]--;if(!role.PlayerEquip[target][1])delete role.PlayerEquip[target];}
          role.PlayerEquip[returnedID]=[1,(role.PlayerEquip[returnedID]?.[1]||0)+1,0];
        }else {
          role.PlayerEquip[returnedID]=structuredClone(a.row);
        }
        role.PlayerEquip[uid] = [
          2,
          b.item.ID,
          structuredClone(b.row[2]),
          structuredClone(b.row[3] || 0),
          b.row[4] || 0,
        ];
        delete role.PlayerEquip[source];
        role.inheritObj ||= {};
        role.inheritObj[uid] = [r.inheritObj?.[target]?.[0] || a.item.ID];
        delete role.inheritObj[source];
        delete role.inheritOrigins?.[source];
        delete role.washEquip?.[source];
        delete role.washStats?.[source];
        role.inheritOrigins||={};role.inheritOrigins[uid]={shell:role.inheritObj[uid][0],returnedID,...(previousShell?{returnKind:'previousShell'}:{})};
        for(const gem of Object.values(role.gemData||{}))if(Array.isArray(gem)&&Array.isArray(gem[3]))gem[3]=gem[3].map(id=>Number(id)===Number(source)?Number(uid):!previousShell&&Number(id)===Number(target)?returnedID:id);
        for (const slot in role.equipments)
          if (Number(role.equipments[slot]) === Number(source))
            role.equipments[slot] = null;
          else if (Number(role.equipments[slot]) === Number(target))
            role.equipments[slot] = uid;
      });
      return {
        eRet: 1,
        equip: [uid, r.inheritObj?.[target]?.[0] || a.item.ID],
        rewardArray: {},
        equipObj: { [uid]: store.get().PlayerEquip[uid],[returnedID]:previousShell?[1,1,0]:store.get().PlayerEquip[returnedID] },
      };
    }
    default:
      return null;
  }
}
module.exports = { rpc, getEquip };
