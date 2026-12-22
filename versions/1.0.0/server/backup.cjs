const crypto = require("node:crypto"),
  path = require("node:path"),
  store = require("./store.cjs"),
  accounts = require("./accounts.cjs"),
  files = require("./backup-files.cjs");
const digest = (data) =>
  crypto.createHash("sha256").update(JSON.stringify(data)).digest("hex");
function exportData() {
  const data = JSON.parse(
    JSON.stringify({ roles: store.snapshot(), accounts: accounts.snapshot(),realms:require('./realms.cjs').snapshot() }),
  );
  return {
    format: "maple-bz-offline",
    version: 2,
    createdAt: new Date().toISOString(),
    sha256: digest(data),
    data,
  };
}
function validate(backup) {
  const object = (v) => v && typeof v === "object" && !Array.isArray(v);
  const rawRoles = !backup?.format && object(backup?.roles);
  if (
    !rawRoles &&
    (backup?.format !== "maple-bz-offline" ||
      ![0, 1, 2].includes(backup.version) ||
      !backup.data ||
      backup.sha256 !== digest(backup.data))
  )
    throw Error("备份格式或校验值无效，未修改当前数据");
  const data = structuredClone(
    rawRoles ? { roles: backup, accounts: accounts.snapshot() } : backup.data,
  );
  const { roles, accounts: credentials } = data;
  const realms=require('./realms.cjs');
  data.realms=realms.validate(data.realms||realms.snapshot());
  const serverIDs=new Set(data.realms.servers.map(row=>row.id));
  if (rawRoles) {
    const users = Object.create(null);
    for (const [id, r] of Object.entries(roles.roles)) {
      const name = r?.baseValueAy?.[0],
        credential = Object.hasOwn(credentials.users || {}, name)
          ? credentials.users[name]
          : null;
      if (!credential)
        throw Error("旧存档不含密码，请先创建同名账号：" + String(name));
      users[name] = { ...credential, roleID:users[name]?.roleID||Number(id),roles:{...users[name]?.roles,[realms.roleServer(r)]:Number(id)} };
    }
    credentials.users = users;
  }
  const checkCredential = (v) =>
    object(v) &&
    /^[0-9a-f]{32}$/.test(v.salt) &&
    /^[0-9a-f]{128}$/.test(v.hash);
  if (
    !object(roles?.roles) ||
    !object(credentials?.users) ||
      ![0, 1, 2].includes(credentials.version) ||
    !checkCredential(credentials.admin) ||
    credentials.admin.account !== "admin"
  )
    throw Error("备份账号结构无效");
  const entries = Object.entries(roles.roles);
  if (roles.maxDeletedRoleID !== undefined &&
      (!Number.isSafeInteger(roles.maxDeletedRoleID) || roles.maxDeletedRoleID < 1 || roles.maxDeletedRoleID > 9999999999))
    throw Error("备份角色编号记录无效");
  if (entries.length > 10000)
    throw Error("备份角色数量无效");
  const scan = (value, depth = 0) => {
    if (depth > 64) throw Error("备份数据层级无效");
    if (value && typeof value === "object")
      for (const [key, item] of Object.entries(value)) {
        if (["__proto__", "constructor", "prototype"].includes(key))
          throw Error("备份数据键名无效");
        scan(item, depth + 1);
      }
  };
  scan(data);
  const names = new Set();
  for (const [id, role] of entries) {
    if (
      !/^[1-9]\d{0,9}$/.test(id) ||
      !object(role) ||
      String(role.roleID) !== id ||
      !Array.isArray(role.baseValueAy) ||
      role.baseValueAy.length < 44 ||
      !require("./account-name.cjs")(role.baseValueAy[0]) ||
      !serverIDs.has(realms.roleServer(role)) ||
      names.has(realms.roleServer(role)+':'+role.baseValueAy[0]) ||
      typeof role.baseValueAy[1] !== "string"
    )
      throw Error("备份角色身份无效");
    names.add(realms.roleServer(role)+':'+role.baseValueAy[0]);
    for (const key of ["skillMap", "itemObj", "PlayerEquip", "equipments"])
      if (!object(role[key])) throw Error("备份缺少角色数据：" + key);
    if (
      role.revision !== undefined &&
      (!Number.isSafeInteger(role.revision) || role.revision < 0)
    )
      throw Error("备份角色版本无效");
    require('./role-profile.cjs').assertCompatible(role);
    if (
      rawRoles ||
      backup.version === 0 ||
      role.revision === undefined ||
      role.baseValueAy.length < 48
    ) {
      const seed = store.initialRole();
      const base = seed.baseValueAy.slice();
      role.baseValueAy.forEach((v, i) => {
        if (v !== null && v !== undefined) base[i] = v;
      });
      if (role.realm !== undefined && role.baseValueAy[49] === undefined)
        base[49] = role.realm;
      const migrated = {
        ...seed,
        ...role,
        baseValueAy: base,
        revision: role.revision ?? 1,
      };
      roles.roles[id] = migrated;
    }
  }
  for (const [name, user] of Object.entries(credentials.users)) {
    const links=user.roles===undefined?{1:user.roleID}:user.roles;
    // Only the explicit v2 empty mapping represents an account without a role.
    const empty=credentials.version===2 && object(user.roles) && !Object.keys(user.roles).length && user.roleID===null;
    if (
      !checkCredential(user) ||
      user.account !== name || !require('./account-name.cjs')(name) ||
      !object(links)||
      Object.entries(links).some(([serverID,id])=>!Number.isSafeInteger(id)||id<1||!serverIDs.has(Number(serverID))||String(Number(serverID))!==serverID||roles.roles[id]?.baseValueAy[0]!==name||realms.roleServer(roles.roles[id])!==Number(serverID))||
      (!empty && !Object.values(links).includes(user.roleID))
    )
      throw Error("备份账号与角色不对应");
    require('./secret-orders.cjs').receiptIDs(user.retiredOrderClaims);
    if (rawRoles || backup.version === 0 || credentials.version === 0) {
      user.enabled ??= true;
      user.removed ??= false;
    }
  }
  for (const role of Object.values(roles.roles))
    if (!credentials.users[role.baseValueAy[0]]||Number((credentials.users[role.baseValueAy[0]].roles||{1:credentials.users[role.baseValueAy[0]].roleID})[realms.roleServer(role)])!==Number(role.roleID))
      throw Error("备份角色缺少账号");
  credentials.version = Object.values(credentials.users).some(u=>u.roles!==undefined)?2:1;
  return data;
}
function importData(backup) {
  const data = validate(backup);
  files.write(path.join(store.dir, "before-import.json"), exportData());
  files.commit(store.dir, data);
  // The durable journal is authoritative even if materializing one target
  // file is temporarily unavailable. Publish the same committed pair here.
  store.restore(data.roles);
  accounts.restore(data.accounts);
  require('./realms.cjs').restore(data.realms);
  require('./cross-pvp-settlement.cjs').resetRecovery();
  require("./session.cjs").clear();
  require("./websocket.cjs").disconnectAll();
  require("./teams.cjs").teams.clear();
  return {
    ok: true,
    accounts: Object.keys(data.accounts.users).length,
    roles: Object.keys(data.roles.roles).length,
    relogin: true,
  };
}
module.exports = { exportData, validate, importData };
