const store = require("./store.cjs"),
  T = require("./config/tables.json"),
  S = require("./config/social.json").tables;
const fail = (message) => ({ eRet: 0, localUnsupported: true, message });
function rpc(method, p) {
  const r = store.get();
  switch (method) {
    case "getPlayerEmojis":
      return { eRet: 1, emojis: [1] };
    case "setPlayerCardType":
    case "setPlayerCardMoutsSycn": {
      store.update((role) => {
        if (method === "setPlayerCardType") role.bodyType = Number(p.type) || 0;
        else role.sycnType = Number(p.sycn) || 0;
      });
      return {
        eRet: 1,
        type: Number(p.type) || 0,
        sycn: store.get().sycnType || 0,
        e: r.mountsObj?.e || 0,
      };
    }
    case "equipTitle": {
      const id = Number(p.id),
        flag = Number(p.flag);
      if (
        ![0, 1].includes(flag) ||
        (flag &&
          (!require("./collections.cjs").titleIDs.has(id) ||
            !Object.hasOwn(r.titleObj || {}, id)))
      )
        return { eRet: 2 };
      store.update((role) => {
        (role.titleObj ||= {}).e = flag ? id : 0;
        role.equipTitle = role.titleObj.e;
      });
      return { eRet: 1, id, flag };
    }
    case "GetFashionList":
      return {
        eRet: 1,
        type: Number(p.type) || 0,
        FashionArr: Object.keys(S.fashionall)
          .filter(
            (id) =>
              T.item[id] &&
              !require("./collections.cjs").excluded(T.item[id]),
          )
          .map(Number)
          .map((id) => [id, 0]),
        FashionTimeMap: {},
      };
    case "BuyFashion": {
      const obj = p.itemObj;
      if (!obj || typeof obj !== "object") return fail("时装参数无效");
      for (const [slot, data] of Object.entries(obj)) {
        if (
          ![8, 9].includes(Number(slot)) ||
          !Array.isArray(data) ||
          (data[0] &&
            (!r.PlayerEquip[data[0]] ||
              T.item[data[0]]?.EquipType !== Number(slot)))
        )
          return fail("时装未解锁或部位不符");
      }
      store.update((role) => {
        for (const [slot, data] of Object.entries(obj))
          role.equipments[slot] = Number(data[0]) || null;
      });
      return { eRet: 1, titivateObj: r.titivateObj };
    }
    case "GetMountsList":
      return {
        eRet: 1,
        MountsArr: Object.keys(r.mountsObj || {})
          .filter((id) => id !== "e")
          .map(Number),
      };
    case "BuyMount": {
      const id = Number(p.moutsID);
      if (id && !Object.hasOwn(r.mountsObj || {}, id))
        return fail("坐骑未解锁");
      store.update((role) => {
        role.mountsObj.e = id;
        if (Number(p.type) === 1) role.sycnType = Number(p.sync) || 0;
      });
      return {
        eRet: 1,
        type: Number(p.type) || 0,
        sync: store.get().sycnType || 0,
      };
    }
    case "getFriendPartner":
      return {
        eRet: 1,
        isUnlock: 1,
        friendPartnerDatas: r.friendPartners || {},
        notFriendPartnerData: {},
        happinessNum: r.marryObj?.happinessNum || 0,
      };
    case "getMarryHappinessNum":
      return { eRet: 1, happinessNum: r.marryObj?.happinessNum || 0 };
    case "setFriendPartnerShow": {
      if (
        ![1, 2, 3].includes(Number(p.type)) ||
        ![0, 1].includes(Number(p.state))
      )
        return fail("伙伴显示参数无效");
      store.update((role) => {
        role.setting ||= [0, 0, 0];
        role.setting[p.type - 1] = p.state;
      });
      return { eRet: 1 };
    }
    case "upFriendPartnerFollow":
    case "upFriendPartnerGoFight": {
      const id = Number(p.fpId),
        key = method === "upFriendPartnerFollow" ? "s" : "fs";
      if (!r.friendPartners?.[id]) return fail("伙伴未解锁");
      const fps = r.friendPartners[id][key] ? 0 : 1;
      store.update((role) => {
        for (const [k, f] of Object.entries(role.friendPartners))
          if (S.Friend[k]?.type === S.Friend[id]?.type)
            f[key] = Number(k) === id ? fps : 0;
      });
      return { eRet: 1, fpId: id, fps };
    }
    case "upFriendPartnerSkill": {
      const id = Number(p.fpId),
        f = r.friendPartners?.[id], cf = S.Friend[id], slot = Number(p.type)-1;
      if (!f || !cf || ![0,1].includes(slot) || !Array.isArray(p.skillIds) || p.skillIds.length!==1)
        return fail("伙伴技能不匹配");
      const skillID=Number(p.skillIds[0]), skill=S.Friend_skill[skillID];
      // Spouses choose from Friend_skill, filtered by the original menu rules.
      // skill_single only defines their initial skill, not all available skills.
      const kind=cf.type===1?cf.type1:0;
      const unlocked=!skill?.unlock||skill.unlock==='0'||Number(r.marryObj?.wifeobj?.lv||0)>=Number(skill.unlock.split(',')[1]);
      const allowed=cf.type===1 && slot===0 && skill && cf.skill_type.includes(skill.type) &&
        (!skill.friendtype1.length||skill.friendtype1.includes(kind)) && skill.scene?.some(n=>[1,2,3].includes(n)) && unlocked;
      if(!allowed && !(cf.specialskill||[]).includes(skillID) && !(slot===0?cf.skill_single:cf.skill_multiple).includes(skillID))return fail('该伙伴尚未解锁此技能');
      store.update((role) => {
        role.friendPartners[id].ws ||= {};
        role.friendPartners[id].ws[slot] = [skillID];
      });
      return {
        eRet: 1,
        friendPartnerData: { [id]: store.get().friendPartners[id] },
      };
    }
    case "unlockFriendPartner": {
      const id = Number(p.fpId);
      return r.friendPartners?.[id]
        ? { eRet: 1, pId: id, friendPartnerData: r.friendPartners[id] }
        : fail("原版配置中没有该伙伴");
    }
    default:
      return null;
  }
}
module.exports = { rpc };
