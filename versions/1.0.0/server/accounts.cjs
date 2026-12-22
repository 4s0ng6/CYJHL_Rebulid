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
      admin: { account: "admin", ...hash(process.env.BZ_ADMIN_PASSWORD || "local-admin") },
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
function setRoles(user, mappings) {
  user.roles=mappings;
  const ids=Object.values(mappings);
  if(!ids.includes(user.roleID))user.roleID=ids[0]??null;
}
function hasRetiredOrder(account,id) {
  return require('./secret-orders.cjs').receiptIDs(db.users[account]?.retiredOrderClaims).includes(id);
}
function managedRoles({tournament=false}={}) {
  return store.list({createdOnly:tournament}).filter(role=>{
    const user=db.users[role.account];
    return user && !user.removed && (!tournament || user.enabled) && links(user)[role.serverID]===role.roleID;
  });
}
// A preference belongs to the account, not the character copied or moved
// between realms. Resolve it from the server's role, never a client name.
function groupPlaybackSpeed(role, speed) {
  const name=role.baseValueAy[0],user=db.users[name];
  if(!user||Number(links(user)[realms.roleServer(role)])!==Number(role.roleID)){
    if(speed===undefined)return 1;
    throw Error('角色所属账号不匹配，无法保存战斗倍速');
  }
  if(speed===undefined)return Number.isSafeInteger(user.groupPlaybackSpeed)&&user.groupPlaybackSpeed>0
    ? user.groupPlaybackSpeed : 1;
  if(!Number.isSafeInteger(speed)||speed<1)throw Error('无效的战斗倍速');
  if(user.groupPlaybackSpeed!==speed){
    const next=draft();
    next.users[name].groupPlaybackSpeed=speed;
    commit(next);
  }
}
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
    next.version=2;setRoles(next.users[account],{...links(u),[serverID]:roleID});commit(next,creation);
  }else{
    const saved=store.withRole(roleID,()=>store.get());if(saved.baseValueAy[0]!==account)throw Error('账号与角色映射不匹配');
    if(store.ensureAccount(account)!==roleID)throw Error('账号与角色映射不匹配');
  }
  const rememberedLogin = rememberLogin(u, options);
  store.withRole(roleID,require('./activities.cjs').login);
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
    .flatMap(({ salt, hash, remembered, retiredOrderClaims, ...u }) => {
      const mappings=links(u),rows=realms.global()?Object.entries(mappings):[[realms.current(),mappings[realms.current()]||null]];
      return rows.map(([serverID,roleID])=>({...u,roles:{...mappings},serverID:Number(serverID),roleID,
        online:roleID? sessions.online(roleID):false,...(roleID?store.withRole(roleID,store.identity):{name:''})}));
    });
}
// An account appears once in the global directory. Return only the fields
// used by the administrator, without exposing credential or eligibility data.
function directory(includeRemoved=false) {
  return Object.values(db.users).filter(user=>includeRemoved||!user.removed).map(user=>{
    const roles=Object.entries(links(user)).map(([serverID,roleID])=>({
      serverID:Number(serverID),roleID,online:sessions.online(roleID),
      ...store.withServer(serverID,()=>store.withRole(roleID,store.identity)),
    }));
    return {account:user.account,enabled:user.enabled,createdAt:user.createdAt,roles,...(user.removed?{removed:true}:{})};
  });
}
function batch(action, rows, {reserve=true}={}) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 500)
    throw Error("每批须包含 1 至 500 个账号");
  const results = [];
  const next = draft(), revoked = new Set(), changedAccounts = new Set();
  const creation = action === 'create' && reserve ? store.accountTransaction() : null;
  for (const row of rows) {
    const account = typeof row?.account==='string' ? row.account.trim() : '';
    try {
      if (!require("./account-name.cjs")(account) || ['admin','__proto__','prototype','constructor'].includes(account))
        throw Error("账号格式无效或为管理账号");
      if (changedAccounts.has(account)) throw Error('本批次账号重复');
      let u = next.users[account];
      const previouslyEligible = !!(u?.enabled && !u.removed);
      const previousRogueEligibility = u?.rogueEligibility;
      if (action === "create" || action === "restore") {
        if (action==='create' && u) throw Error(u.removed?'账号已移除，请在已移除列表中恢复':'账号已存在');
        if (action==='restore' && !u?.removed) throw Error('账号未移除，请刷新后重试');
        if (!passwordValid(row.password))
          throw Error("密码须满足本服长度要求（联机版 10 至 128 个字符）");
        const credential = hash(row.password);
        const mappings={...links(u)};
        if (creation) mappings[realms.current()]=creation.ensureAccount(account);
        next.version=2;
        u = next.users[account] = {
          ...u, account,
          enabled: true,
          removed: false,
          createdAt: u?.createdAt || Date.now(),
          ...credential,
        };
        setRoles(u,mappings);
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
      if (action!=='enable') delete u.remembered;
      changedAccounts.add(account);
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
    if (action!=='enable') {
      for (const [token,auth] of accountTokens) if (changedAccounts.has(auth.account)) accountTokens.delete(token);
      for (const id of revoked) sessions.revoke(id);
      for (const id of revoked) {
        require('./websocket.cjs').disconnectRole(id);
        require('./pvp.cjs').disconnectRole(id);
      }
    }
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
function deleteRole({account,serverID,roleID,revision}) {
  const user=db.users[account];
  if (realms.global() || serverID!==realms.current() || !Number.isSafeInteger(roleID) ||
      !user || user.removed || user.account!==account || links(user)[serverID]!==roleID)
    throw Error('角色不属于当前服和所选账号，请刷新列表');
  if (Object.values(db.users).flatMap(allRoleIDs).filter(id=>id===roleID).length!==1 ||
      store.list().filter(r=>r.account===account).length!==1)
    throw Error('角色归属有冲突，请先核对存档');
  const role=store.withRole(roleID,store.get);
  if (role.baseValueAy[0]!==account || role.roleID!==roleID || role.creationPending)
    throw Error('只能删除当前账号已完成建角的角色');
  if (!Number.isSafeInteger(revision) || revision!==(role.revision??0))
    throw Error('角色存档已更新，请刷新列表后重新确认');
  if (require('./teams.cjs').teamOf(roleID) || role.instanceRun || require('./pvp.cjs').rooms.has(roleID) || role.crossPvpPending)
    throw Error('请先结束组队、副本或对战结算，再删除角色');
  if (require('./tournament.cjs').participating(roleID))
    throw Error('该角色在本届武林大会签表中，请先结束或暂停赛事');
  const next=draft(), saved=next.users[account], mappings={...links(saved)};
  delete mappings[serverID];
  next.version=2;
  setRoles(saved,mappings);
  const {receiptIDs}=require('./secret-orders.cjs');
  const receipts=new Set([...receiptIDs(saved.retiredOrderClaims),...receiptIDs(role.secretOrderClaims)]);
  if(receipts.size)saved.retiredOrderClaims={version:1,ids:[...receipts]};
  const transaction=store.accountTransaction();
  transaction.deleteRole(roleID);
  commit(next,transaction);
  sessions.revoke(roleID);
  for (const auth of accountTokens.values()) if (auth.account===account) auth.sessions.delete(roleID);
  require('./websocket.cjs').disconnectRole(roleID);
  require('./pvp.cjs').disconnectRole(roleID);
  return {ok:true,account,serverID,roleID};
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
  transfer, deleteRole, hasRetiredOrder, managedRoles,
  remembered,
  forget,
  adminLogin,
  adminLogout,
  isAdmin,
  adminToken,
  userToken,
  authorizeRole,
  groupPlaybackSpeed,
  list,
  directory,
  batch,
  changeAdminPassword,
  noticeLogin, isNoticeAdmin, noticeToken, changeNoticePassword,
  noticeLogout: token=>noticeTokens.delete(token),
};
