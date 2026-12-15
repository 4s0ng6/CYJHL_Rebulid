const fs = require("fs"),
  path = require("path"),
  crypto = require("crypto"),
  store = require("./store.cjs"),
  sessions = require("./session.cjs");
const security = require('./security.cjs');
const files = require('./backup-files.cjs');
const realms=require('./realms.cjs');
if (security.production && !fs.existsSync(path.join(store.dir,'accounts.json')) && (typeof process.env.BZ_ADMIN_PASSWORD !== 'string' || process.env.BZ_ADMIN_PASSWORD.length < 10 || process.env.BZ_ADMIN_PASSWORD.length > 128)) throw Error('Set a unique BZ_ADMIN_PASSWORD of 10 to 128 characters for first startup');
const file = path.join(store.dir, "accounts.json"),
  adminTokens = new Map(), noticeTokens = new Map(), accountTokens = new Map();
function hash(password, salt = crypto.randomBytes(16).toString("hex")) {
  return { salt, hash: crypto.scryptSync(password, salt, 64).toString("hex") };
}
function check(password, value) {
  if (typeof password !== "string" || password.length > 128 || !value) return false;
  const actual = Buffer.from(hash(password, value.salt).hash, "hex"),
    expected = Buffer.from(value.hash, "hex");
  return (
    actual.length === expected.length &&
    crypto.timingSafeEqual(actual, expected)
  );
}
function passwordValid(value) {
  return typeof value === "string" && value.length >= (security.production ? 10 : 6) && value.length <= 128;
}
let initialized = fs.existsSync(file);
let db = initialized
  ? JSON.parse(fs.readFileSync(file, "utf8"))
  : {
      version: 1,
      admin: { account: "admin", ...hash(security.production ? process.env.BZ_ADMIN_PASSWORD : "123456") },
      users: {},
    };
db.users = Object.assign(Object.create(null), db.users);
// Copy the current administrator hash once; subsequent password changes are independent.
db.notice ||= { salt: db.admin.salt, hash: db.admin.hash };
function draft() {
  const next = structuredClone(db);
  next.users = Object.assign(Object.create(null), next.users);
  return next;
}
function links(user){
  if(!user)return {};
  if(user.roles!==undefined){
    if(!user.roles||typeof user.roles!=='object'||Array.isArray(user.roles))throw Error('账号角色映射无效');
    for(const [serverID,roleID]of Object.entries(user.roles))if(String(realms.id(serverID))!==serverID||!Number.isSafeInteger(roleID)||roleID<1)throw Error('账号角色映射无效');
    return user.roles;
  }
  return user.roleID?{1:user.roleID}:{};
}
function allRoleIDs(user){return Object.values(links(user));}
function commit(next, creation) {
  // Publish credentials only after the fsynced replacement succeeds. Callers
  // must also defer session/token revocation until this commit has returned.
  if (creation) creation.commit(next);
  else {
    files.recover(store.dir);
    files.write(file, next);
  }
  db = next;
  initialized = true;
}
function init() {
  const next = draft();
  // Import legacy local roles only when creating the first credentials file.
  // Existing credentials must not silently acquire default-password accounts
  // from unrelated or previously orphaned role records.
  for (const r of (security.production || initialized ? [] : store.list()))
    if (!next.users[r.account])
      next.users[r.account] = {
        account: r.account,
        roleID: r.roleID,
        enabled: true,
        removed: false,
        createdAt: Date.now(),
        ...hash(r.account === "local" ? "local123456" : "test123456"),
      };
  commit(next);
}
function rememberDigest(token) {
  return typeof token === 'string' && /^[a-f0-9]{64}$/.test(token)
    ? crypto.createHash('sha256').update(token).digest('hex') : null;
}
function remembered(account, token) {
  const u=db.users[account], digest=rememberDigest(token);
  return !!(u?.enabled && !u.removed && digest && u.remembered?.[digest]?.version===u.salt && u.remembered[digest].at > Date.now()-30*86400000);
}
function forget(account, token) {
  const digest=rememberDigest(token),u=db.users[account];
  if(digest&&u?.remembered?.[digest]){
    const next=draft();delete next.users[account].remembered[digest];commit(next);
  }
}
function verified(account, password, options) {
  const user = db.users[account];
  return user?.enabled && !user.removed &&
    (options.rememberToken ? remembered(account, options.rememberToken) : check(password, user)) ? user : null;
}
function rememberLogin(user, options) {
  if (!options.remember || options.rememberToken) return {};
  const rememberToken = crypto.randomBytes(32).toString('hex');
  const next = draft(), saved = next.users[user.account];
  const all = Object.entries(saved.remembered || {}).sort((a, b) => b[1].at - a[1].at);
  saved.remembered = Object.fromEntries(all.filter(([, value]) => value.version === user.salt).slice(0, 7));
  saved.remembered[rememberDigest(rememberToken)] = {version: user.salt, at: Date.now()};
  commit(next);
  return {rememberToken};
}
function loginAccount(account, password, options = {}) {
  const user = verified(account, password, options);
  if (!user) return null;
  const rememberedLogin = rememberLogin(user, options);
  const now = Date.now();
  for (const [token, row] of accountTokens) if (row.expires <= now) accountTokens.delete(token);
  if (accountTokens.size >= 4096) throw Error('登录繁忙，请稍后重试');
  const accountSessionID = crypto.randomUUID();
  accountTokens.set(accountSessionID, {account, version: user.salt, clientIdentity:require('./client-release.cjs').identity(), expires: now + 8 * 3600000, sessions: new Map()});
  // Account authentication never creates a realm character or starts a role session.
  return {account, accountSessionID, ...rememberedLogin};
}
function enterAccount(token) {
  const auth = accountTokens.get(token), user = auth && db.users[auth.account];
  if (!auth || !require('./client-release.cjs').matches(auth.clientIdentity) || auth.expires <= Date.now() || !user?.enabled || user.removed || user.salt !== auth.version) {
    accountTokens.delete(token); return null;
  }
  const result = openRole(user, {});
  auth.sessions.set(result.roleID, result);
  return result;
}
function logoutAccount(token) {
  const auth = accountTokens.get(token);
  accountTokens.delete(token);
  for (const value of auth?.sessions.values() || []) {
    if (!sessions.valid(value.sessionID, value.roleID, value.serverID)) continue;
    sessions.revoke(value.roleID);
    require('./pvp.cjs').disconnectRole(value.roleID);
    require('./websocket.cjs').disconnectRole(value.roleID);
  }
}
function login(account, password, options={}) {
  if(options.serverID!==undefined&&realms.id(options.serverID)!==realms.current())return store.withServer(options.serverID,()=>login(account,password,{...options,serverID:undefined}));
  const user = verified(account, password, options);
  return user ? openRole(user, options) : null;
}
function openRole(u, options) {
  const account = u.account, serverID = realms.current(); realms.assertOpen(serverID);
  let roleID=links(u)[serverID];
  if(!roleID){
    const creation=store.accountTransaction(),next=draft();roleID=creation.ensureAccount(account);
    next.version=2;next.users[account].roles={...links(u),[serverID]:roleID};commit(next,creation);
  }else{
    const saved=store.withRole(roleID,()=>store.get());if(saved.baseValueAy[0]!==account)throw Error('账号与角色映射不匹配');
    if(store.ensureAccount(account)!==roleID)throw Error('账号与角色映射不匹配');
  }
  const rememberedLogin = rememberLogin(u, options);
  store.withRole(roleID,()=>{
    require('./spring-sword.cjs').login();
    require('./lunar-palace.cjs').login();
    require('./koi-activity.cjs').login();
  });
  // A failed migration or remembered-token write must not replace a working
  // session, disconnect its socket, or leave an undisclosed new session alive.
  const sessionID = sessions.start(roleID,serverID);
  if (!sessionID)
    return { duplicate: true, error: "该账号已在线，请先退出原客户端" };
  return { roleID, serverID,sessionID, account, ...rememberedLogin };
}
function adminLogin(account, password) {
  if (account !== db.admin.account || !check(password, db.admin)) return null;
  const token = crypto.randomUUID();
  adminTokens.set(token, Date.now() + 8 * 3600000);
  return token;
}
function adminLogout(token) {
  adminTokens.delete(token);
}
function isAdmin(token) {
  return Boolean(token) && adminTokens.get(token) > Date.now();
}
function cookie(req, name) {
  const part = (req.headers.cookie || "")
    .split(";")
    .map((s) => s.trim())
    .find((s) => s.startsWith(name + "="));
  return part?.slice(name.length + 1);
}
function adminToken(req) {
  return req.headers["x-local-admin"] || cookie(req, "bz_admin");
}
function userToken(req) {
  return req.headers["x-local-session"] || cookie(req, "bz_session");
}
function authorizeRole(token, id, {touch=true}={}) {
  const u = Object.values(db.users).find(
      (u) => Number(links(u)[realms.current()]) === Number(id),
    ),
    ok = Boolean(u?.enabled && !u.removed && realms.view().servers.some(r=>r.id===realms.current()&&r.enabled)&&sessions.valid(token, id));
  if (ok&&touch) sessions.touch(token, id);
  return ok;
}
function list(includeRemoved = false) {
  return Object.values(db.users)
    .filter((u) => includeRemoved || !u.removed)
    .flatMap(({ salt, hash, remembered, ...u }) => {
      const mappings=links(u),rows=realms.global()?Object.entries(mappings):[[realms.current(),mappings[realms.current()]||null]];
      return rows.map(([serverID,roleID])=>({...u,roles:{...mappings},serverID:Number(serverID),roleID,
        online:roleID? sessions.online(roleID):false,name:roleID?store.withRole(roleID,()=>store.get().baseValueAy[1]):''}));
    });
}
// An account appears once in the global directory. Return only the fields
// used by the administrator, without exposing credential or eligibility data.
function directory() {
  return Object.values(db.users).filter(user=>!user.removed).map(user=>{
    const roles=Object.entries(links(user)).map(([serverID,roleID])=>({
      serverID:Number(serverID),roleID,online:sessions.online(roleID),
      name:store.withServer(serverID,()=>store.withRole(roleID,()=>store.get().baseValueAy[1])),
    }));
    return {account:user.account,enabled:user.enabled,createdAt:user.createdAt,roles};
  });
}
function batch(action, rows) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 500)
    throw Error("每批须包含 1 至 500 个账号");
  const results = [];
  const next = draft(), revoked = new Set();
  const creation = action === 'create' ? store.accountTransaction() : null;
  for (const row of rows) {
    const account = String(row.account || "").trim();
    try {
      if (!require("./account-name.cjs")(account) || account === "admin")
        throw Error("账号格式无效或为管理账号");
      let u = next.users[account];
      const previouslyEligible = !!(u?.enabled && !u.removed);
      const previousRogueEligibility = u?.rogueEligibility;
      if (action === "create") {
        if (u && !u.removed) throw Error("账号已存在");
        if (!passwordValid(row.password))
          throw Error("密码须满足本服长度要求（联机版 10 至 128 个字符）");
        const credential = hash(row.password);
        const serverID=realms.current(),roleID=links(u)[serverID]||creation.ensureAccount(account);
        next.version=2;
        u = next.users[account] = {
          account,
          roleID:u?.roleID||roleID,
          roles:{...links(u),[serverID]:roleID},
          enabled: true,
          removed: false,
          createdAt: u?.createdAt || Date.now(),
          ...credential,
        };
      } else {
        if (!u || u.removed) throw Error("账号不存在");
        switch (action) {
          case "enable":
            u.enabled = true;
            break;
          case "disable":
            u.enabled = false;
            for(const id of allRoleIDs(u))revoked.add(id);
            break;
          case "reset_password":
            if (!passwordValid(row.password))
              throw Error("密码须为 6 至 128 个字符");
            Object.assign(u, hash(row.password));
            delete u.remembered;
            for(const id of allRoleIDs(u))revoked.add(id);
            break;
          case "remove":
            u.removed = true;
            u.enabled = false;
            for(const id of allRoleIDs(u))revoked.add(id);
            break;
          default:
            throw Error("未知操作");
        }
      }
      if (previouslyEligible !== !!(u.enabled && !u.removed)) {
        const honor=require('./rogue/honor.cjs');
        if (honor.validEligibility(previousRogueEligibility)) {
          const key=honor.calendar(Date.now()).quarter;
          u.rogueEligibility={...previousRogueEligibility};
          if (!Object.hasOwn(u.rogueEligibility,key)) u.rogueEligibility[key]=previouslyEligible;
        } else u.rogueEligibility=previousRogueEligibility;
      }
      results.push({ account, ok: true, roleID:links(u)[realms.current()]||null,serverID:realms.current() });
    } catch (e) {
      results.push({ account, ok: false, error: e.message });
    }
  }
  if (results.some(row => row.ok)) {
    commit(next, creation);
    for (const row of results) if (row.ok && ['disable', 'remove', 'reset_password', 'create'].includes(action))
      for (const [token, auth] of accountTokens) if (auth.account === row.account) logoutAccount(token);
    for (const roleID of revoked) sessions.revoke(roleID);
  }
  return results;
}
function changeAdminPassword(oldPassword, password) {
  if (!check(oldPassword, db.admin) || !passwordValid(password)) return false;
  const next = draft();
  Object.assign(next.admin, hash(password));
  commit(next);
  adminTokens.clear();
  return true;
}
function transfer(account, targetID) {
  const user=db.users[account], mappings=links(user);
  const plan=require('./realm-transfer.cjs').prepare(user,mappings,targetID);
  const next=draft(), transaction=store.accountTransaction();
  transaction.transferRole(plan.roleID,plan.destinationID);
  next.version=2;
  next.users[account].roles={...mappings,[plan.destinationID]:plan.roleID};
  delete next.users[account].roles[plan.sourceID];
  // The cross-file WAL is the commit point. Failure before it changes no session.
  commit(next,transaction);
  sessions.revoke(plan.roleID);
  for(const [token,auth]of accountTokens)if(auth.account===account)accountTokens.delete(token);
  require('./pvp.cjs').disconnectRole(plan.roleID);
  require('./websocket.cjs').disconnectRole(plan.roleID);
  return {ok:true,account,...plan,relogin:true};
}
function noticeLogin(password) {
  if (!check(password, db.notice)) return null;
  const token=crypto.randomUUID();noticeTokens.set(token, Date.now()+8*3600000);return token;
}
function isNoticeAdmin(token) { return !!token && noticeTokens.get(token)>Date.now(); }
function noticeToken(req) { return req.headers['x-notice-admin'] || cookie(req,'bz_notice'); }
function changeNoticePassword(oldPassword,password) {
  if(!check(oldPassword,db.notice)||!passwordValid(password))return false;
  const next=draft();next.notice=hash(password);commit(next);noticeTokens.clear();return true;
}
function restore(snapshot) {
  const next=structuredClone(snapshot);
  next.users=Object.assign(Object.create(null),next.users);
  next.notice||={salt:next.admin.salt,hash:next.admin.hash};
  db=next;
  initialized=true;
  adminTokens.clear();
  noticeTokens.clear();
  accountTokens.clear();
}
module.exports = {
  snapshot: () => structuredClone(db),
  reload: () => {
    files.recover(store.dir);
    restore(JSON.parse(fs.readFileSync(file, "utf8")));
  },
  restore,
  init,
  login,
  loginAccount, enterAccount, logoutAccount,
  transfer,
  remembered,
  forget,
  adminLogin,
  adminLogout,
  isAdmin,
  adminToken,
  userToken,
  authorizeRole,
  list,
  directory,
  batch,
  changeAdminPassword,
  noticeLogin, isNoticeAdmin, noticeToken, changeNoticePassword,
  noticeLogout: token=>noticeTokens.delete(token),
};
