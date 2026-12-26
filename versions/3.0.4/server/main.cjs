const http = require("http");
const security = require("./security.cjs");
const clientRelease=require('./client-release.cjs');
require('./content.cjs'); // Validate original/config/rule inputs before any store or update target.
clientRelease.get(); // Freeze this process's client identity before accepting requests.
const hotUpdate=require('./hot-update.cjs');
const parseJSON = s => security.jsonSafe(JSON.parse(s));
const fs = require("fs");
const path = require("path");
const { root, engineFile } = require("./paths.cjs");
const { version } = require("../package.json");
const codec = require("./codec.cjs");
const store = require("./store.cjs");
const assets = require("./assets.cjs");
const game = require("./game.cjs");
const ws = require("./websocket.cjs");
const session = require("./session.cjs");
const accounts = require("./accounts.cjs");
const serverRealms = require('./realms.cjs');
const skillCatalog = require("./skill-catalog.cjs");
const realms = Object.values(
  require("./config/client-extra.json").degree,
).map((d) => ({
  id: d.id,
  name: require("./config/skills-extra.json").text[d.name],
}));
const port = Number(process.env.PORT || 8782);
accounts.init();
// Anchor the first 90-day campaign to this installation's first server start.
try { require('./activity-schedule.cjs').editor(); }
catch (error) { console.error('读取限时活动排期失败',error.message); }
const logFile = path.join(store.dir, "requests.jsonl");
function json(res, value, status = 200) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(value));
}
async function body(req, limit = 2e6) {
  let parts = [],
    size = 0;
  for await (const part of req) {
    size += part.length;
    if (size > limit) throw Error("Request too large");
    parts.push(part);
  }
  return Buffer.concat(parts).toString("utf8");
}
const {worldOrders,tradeKey}=require('../client/rules/compatibility.js');
function route(message, currentRole) {
  const p = message.p || {},
    method = message.do;
  if (!accounts.authorizeRole(p.localSession, store.roleID()))
    return {
      eRet: 0,
      localUnsupported: true,
      localSessionExpired: true,
      message: "登录已失效，请重新登录账号",
    };
  if (!security.production) fs.appendFileSync(
    logFile,
    JSON.stringify({
      at: new Date().toISOString(),
      mod: message.mod,
      method,
      roleID: store.roleID(),
    }) + "\n",
  );
  if ((currentRole || store.get()).creationPending && !['quicklogin','BackToLogin','TellAction','recordAttributes'].includes(method)
      && !require('./role-creation.cjs').handles(method))
    return {eRet:0, message:'请先完成角色创建'};
  if (method==='knackLottery' && (message.mod!=='User' || typeof p.localBookDraw!=='string'))
    return {eRet:0,localUnsupported:true,message:'请重新打开书阁确认参悟次数'};
  if (worldOrders.includes(method)) {
    const role=currentRole||store.get();
    const current=tradeKey(role.roleID,role.revision);
    const result=message.mod==='User' && p.localTradeKey===current
      ? game.rpc(method,p)
      : {eRet:0,localUnsupported:true,message:'角色数据已更新，请重新确认操作'};
    if (result?.eRet===1) return {...result,localTradeKey:current};
    // Native breathe/regenerate update the actor before the upload. On a
    // rejected close, restore this role's saved vitals and native buff clocks.
    if (message.mod==='User' && (method==='playerCure' || method==='EndRecoverMP'))
      return require('./world-recovery.cjs').restore(role,current,result);
    return result;
  }
  const implemented = game.rpc(method, p);
  if (implemented) return implemented;
  switch (method) {
    case "quicklogin": {
      const r = store.get();
      return {
        eRet: 1,
        account: r.baseValueAy[0],
        roleID: r.roleID,
        userName: r.baseValueAy[1],
        userGold: r.curGold,
        userYuanbao: r.curYuanbao,
        curJetton: r.curJetton || 0,
        loginFlag: "local",
        localModules:require('./module-settings.cjs').snapshot(),
      };
    }
    case "LoadGame":
      return store.loadGame();
    case "GetChatAddress":
      return {
        eRet: 1,
        Luck: store.get().baseValueAy[17],
        ...require('./training-rules.cjs').remaining(store.get()),
        domain: security.production ? new URL(security.origin).hostname : "127.0.0.1",
        ChatServerIP: security.production ? new URL(security.origin).hostname : "127.0.0.1",
        ChatServerPort: security.production ? require('./endpoints.cjs').port(new URL(security.origin)) : port,
      };
    case "LoginReq":
      ws.notifyLogin();
      return { eRet: 1 };
    case "TellAction":
    case "recordAttributes":
    case "BackToLogin":
      return { eRet: 1 };
    default:
      return {
        eRet: 0,
        localUnsupported: true,
        message: "本地服务端尚未实现此接口：" + message.mod + "." + method,
      };
  }
}
const loginMethods = new Map([
  ['/account', ['GET', 'HEAD']], ['/api/health', ['GET', 'HEAD']],
  ['/api/admin/auth', ['GET', 'HEAD']], ['/api/admin/login', ['POST']], ['/api/admin/logout', ['POST']],
  ['/local/account-login', ['POST']], ['/local/session', ['POST']],
]);
const handler = async (req, res) => {
  try {
    const requestURL=new URL(req.url,'http://127.0.0.1'),pathname=requestURL.pathname;
    const decodedPath=decodeURIComponent(pathname);
    if(!security.sameOrigin(req))return json(res,{error:'请求来源不匹配'},403);
    if(security.prepare(req,res,decodedPath)){
      res.setHeader('Retry-After','60');
      return json(res,{error:'请求过于频繁，请稍后重试'},429);
    }
    const allowed = loginMethods.get(decodedPath);
    if (allowed && !allowed.includes(req.method)) {
      res.setHeader('Allow', allowed.join(', '));
      return json(res, {error:'操作方式无效'}, 405);
    }
    if(decodedPath==='/api/update'||decodedPath==='/api/client-release'||decodedPath.startsWith('/updates/')){
      if(decodedPath.startsWith('/updates/'))return hotUpdate.serve(req,res,decodedPath);
      if(req.method!=='GET')return json(res,{error:'操作方式无效'},405);
      return json(res,decodedPath==='/api/update'?hotUpdate.negotiate(requestURL.searchParams):clientRelease.identity());
    }
    const administrator=accounts.isAdmin(accounts.adminToken(req));
    if(clientRelease.guarded(req,decodedPath,administrator)&&!clientRelease.matches(clientRelease.fromRequest(req)))
      return json(res,{error:'客户端内容已更新，请重新进入游戏完成更新',code:'CONTENT_COMPATIBILITY'},426);
    // Pages/assets contain no realm data. A stale bookmark after full restore
    // must still load the UI so it can select a registered server.
    const staticRequest=['GET','HEAD'].includes(req.method)&&!/^\/(api|local|online)(\/|$)/.test(pathname);
    const selecting=req.method==='POST'&&pathname==='/GetServerList';
    const serverID=staticRequest||selecting?1:serverRealms.fromRequest(req);
    const roleRequest=!selecting&&(['/api/role','/api/equipment','/local/save','/local/save-base','/local/load','/local/heartbeat','/online/subtitle','/online/tournament'].includes(decodedPath)||req.method==='POST'&&!/^\/(api|local|online|updates)(\/|$)/.test(decodedPath));
    const roleID=roleRequest?(req.headers['x-local-role']||requestURL.searchParams.get('role')||(serverID===1?'1':'0')):'0';
    return await store.withServer(serverID,()=>store.withRole(roleID,
    async () => {
      try {
        const url = requestURL;
        let p = decodedPath;
        // Canonical admin links work behind both the game and admin-domain proxy.
        if(/^\/(manage|admin|account|accounts|characters|rogue|items|notices|tournament|modules)\/$/.test(p)){
          res.writeHead(308,{Location:p.slice(0,-1)+url.search});return res.end();
        }
        if (p === '/api/content') return json(res, require('./content.cjs').descriptor());
        if (p === '/content-profile.json') return json(res, require('./content.cjs').profile);
        if (p === "/api/health")
          return json(res, {
            ok: true,
            ...(security.production ? {version} : {
            mode: "original-client-local-server",
            pid: process.pid,
            instance: process.env.BZ_INSTANCE || "",
            fetchAssets: false,
            }),
          });
        const admin = administrator;
        if(p==='/api/servers'){
          if(req.method==='GET')return json(res,{...serverRealms.view(),revision:serverRealms.revision(),statusOptions:serverRealms.statusOptions()});
          if(req.method==='POST'){
            if(!admin)return json(res,{error:'需要管理员权限'},403);
            const change=parseJSON(await body(req));
            if(!accounts.isAdmin(accounts.adminToken(req)))return json(res,{error:'管理登录已失效'},401);
            try {
              const next=serverRealms.configure(change);
              return json(res,{...next,revision:serverRealms.revision(),statusOptions:serverRealms.statusOptions()});
            } catch(error) {
              if(error.code==='STALE_REALMS')return json(res,{error:error.message},409);
              throw error;
            }
          }
          return json(res,{error:'操作方式无效'},405);
        }
        if(p==='/api/tournament'){
          if(!admin)return json(res,{error:'需要管理员权限'},403);
          const tournament=require('./tournament.cjs');
          if(req.method==='GET')return json(res,store.withGlobal(()=>({...tournament.view(),players:accounts.managedRoles({tournament:true})})));
          if(['POST','PATCH'].includes(req.method)){
            const data=parseJSON(await body(req));
            try {
              return json(res,store.withGlobal(()=>req.method==='PATCH'?tournament.toggle(data):
                tournament.configure(data,accounts.managedRoles({tournament:true}))));
            }catch(error){
              if(error.code==='STALE_TOURNAMENT')return json(res,{error:error.message},409);
              if(error.code)throw error;
              return json(res,{error:error.message},400);
            }
          }
          return json(res,{error:'操作方式无效'},405);
        }
        if(p==='/notice'){
          res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
          return res.end(require('./notices.cjs').html());
        }
        if(p==='/web/notice')return json(res,require('./notices.cjs').original());
        if(p==='/api/notices'||p.startsWith('/api/notices/')){
          const authorized=accounts.isNoticeAdmin(accounts.noticeToken(req));
          if(p==='/api/notices/auth')return json(res,{authorized});
          const noticeCookie=(token,age)=>res.setHeader('Set-Cookie',`bz_notice=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}`+(security.production?'; Secure':''));
          if(p==='/api/notices/login'&&req.method==='POST'){
            const token=accounts.noticeLogin(parseJSON(await body(req)).password);
            if(!token)return json(res,{error:'公告密码错误'},401);
            noticeCookie(token,28800);return json(res,{ok:true,token});
          }
          if(p==='/api/notices/logout'&&req.method==='POST'){
            accounts.noticeLogout(accounts.noticeToken(req));noticeCookie('',0);return json(res,{ok:true});
          }
          if(!authorized)return json(res,{error:'请先登录公告发布界面'},401);
          if(p==='/api/notices/password'&&req.method==='POST'){
            const data=parseJSON(await body(req));
            if(!accounts.changeNoticePassword(data.oldPassword,data.password))return json(res,{error:'原密码错误或新密码长度不符合要求'},400);
            noticeCookie('',0);return json(res,{ok:true});
          }
          const notices=require('./notices.cjs');
          if(p==='/api/notices'&&req.method==='GET')return json(res,notices.list());
          if(p==='/api/notices'&&req.method==='POST')return json(res,notices.publish(parseJSON(await body(req))));
          if(/^\/api\/notices\/[a-f0-9-]{36}$/.test(p)&&req.method==='DELETE'){notices.remove(p.split('/').pop());return json(res,{ok:true});}
          return json(res,{error:'操作方式无效'},405);
        }
        if(p==='/api/admin/secret-orders'){
          if(!admin)return json(res,{error:'需要管理员权限'},403);
          const orders=require('./secret-orders.cjs');
          try {
            if(req.method==='GET')return json(res,orders.read());
            if(req.method==='POST')return json(res,orders.configure(parseJSON(await body(req))));
            return json(res,{error:'操作方式无效'},405);
          } catch(error) {
            return json(res,{error:error.code==='STALE_ORDERS'||!error.code?error.message:'暗号设置写入失败'},error.code==='STALE_ORDERS'?409:400);
          }
        }
        if(p==='/api/items'||p==='/api/mail'){
          if(!admin)return json(res,{error:'需要管理员权限'},403);
          if(p==='/api/items'&&req.method==='GET')return json(res,require('./inventory.cjs').catalog());
          if(p==='/api/mail'&&req.method==='GET')return json(res,require('./quick-loadout.cjs').options());
          if(p==='/api/mail'&&req.method==='POST')return json(res,require('./mail.cjs').send(parseJSON(await body(req))));
          return json(res,{error:'操作方式无效'},405);
        }
        if(p==='/api/rogue-bots'){
          if(!admin)return json(res,{error:'需要管理员权限'},403);
          const registry=require('./rogue/node-players.cjs');
          if(req.method==='GET')return json(res,{targetIDs:registry.settings()});
          if(req.method==='POST')return json(res,{targetIDs:registry.configure(parseJSON(await body(req)).targetIDs)});
          return json(res,{error:'操作方式无效'},405);
        }
        if (p === "/api/data/export" || p === "/api/data/preview" || p === "/api/data/import") {
          if (!admin) return json(res, { error: "需要管理员权限" }, 403);
          const backup = require("./backup.cjs");
          if (p.endsWith("/export") && req.method === "GET")
            return json(res, backup.exportData());
          if (!p.endsWith("/export") && req.method === "POST") {
            const data=parseJSON(await body(req,64*1024*1024));
            if(!accounts.isAdmin(accounts.adminToken(req)))return json(res,{error:'管理登录已失效'},401);
            return json(res,p.endsWith("/preview")?backup.preview(data):backup.importData(data));
          }
          return json(res, { error: "操作方式无效" }, 405);
        }
        if (p === "/api/admin/login" && req.method === "POST") {
          const data = parseJSON((await body(req)) || "{}"),
            token = accounts.adminLogin(data.account, data.password);
          if (!token) return json(res, { error: "管理账号或密码错误" }, 401);
          res.setHeader(
            "Set-Cookie",
            "bz_admin=" +
              token +
              "; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800" + (security.production && !security.privateRequest(req) ? "; Secure" : ""),
          );
          return json(res, { ok: true, token });
        }
        if (p === "/api/admin/logout" && req.method === "POST") {
          accounts.adminLogout(accounts.adminToken(req));
          res.setHeader(
            "Set-Cookie",
            "bz_admin=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0",
          );
          return json(res, { ok: true });
        }
        if (p === "/api/admin/auth") return json(res, { admin });
        if (p === '/api/admin/rogue/theft') {
          if (!admin) return json(res,{error:'请先登录管理员'},401);
          const fixture=require('./rogue/theft-fixture.cjs');
          try {
            if (req.method==='GET') return json(res,fixture.editor());
            if (req.method==='PATCH') return json(res,fixture.configure(parseJSON(await body(req,1024))));
            return json(res,{error:'操作方式无效'},405);
          } catch (error) {
            if (error.code==='STALE_THEFT') return json(res,{error:error.message},409);
            if (error.code==='THEFT_FILE') return json(res,{error:error.message},500);
            if (error.code) return json(res,{error:'未能保存探云手设置，请重新读取后核对'},500);
            return json(res,{error:error instanceof SyntaxError?'请求格式无效':error.message},400);
          }
        }
        if (p === '/api/admin/rogue') {
          if (!admin) return json(res,{error:'请先登录管理员'},401);
          const sky=require('./rogue/sky.cjs');
          if (req.method==='GET') return json(res,sky.editor());
          if (req.method!=='PATCH') return json(res,{error:'操作方式无效'},405);
          try { return json(res,sky.configure(parseJSON(await body(req)))); }
          catch (error) {
            if (error.code==='STALE_SKY') return json(res,{error:error.message},409);
            throw error;
          }
        }
        if (p === '/api/admin/overview') {
          if (!admin) return json(res,{error:'请先登录管理员'},401);
          if (req.method!=='GET') return json(res,{error:'操作方式无效'},405);
          const users=accounts.directory();
          return json(res,{accounts:users.length,enabled:users.filter(u=>u.enabled).length,
            roles:users.flatMap(u=>u.roles.filter(r=>!r.creationPending).map(r=>({
              serverID:r.serverID,roleID:r.roleID,name:r.name,online:r.online})))});
        }
        if (p === '/api/admin/accounts') {
          if (!admin) return json(res,{error:'请先登录管理员'},401);
          if (req.method==='GET') return json(res,accounts.directory(url.searchParams.get('includeRemoved')==='1'));
          if (req.method!=='POST') return json(res,{error:'操作方式无效'},405);
          const data=parseJSON(await body(req));
          const create=data.action==='create';
          if (create!==Object.hasOwn(data,'initialServerID')) return json(res,{error:'仅创建账号时须指定初始服务器'},400);
          const reserve=create && data.initialServerID!==null;
          const results=store.withServer(reserve ? data.initialServerID : 1,()=>accounts.batch(data.action,data.rows,{reserve}));
          return json(res,{results:results.map(({account,ok,error})=>({account,ok,error}))});
        }
        if (p === '/api/admin/modules/activities') {
          if (!admin) return json(res,{error:'请先登录管理员'},401);
          const schedule = require('./activity-schedule.cjs');
          if (req.method === 'GET') return json(res,schedule.editor());
          if (req.method === 'PATCH') {
            try { return json(res,schedule.configure(parseJSON(await body(req)))); }
            catch (error) { return json(res,{error:error.message},error.status || 400); }
          }
          return json(res,{error:'操作方式无效'},405);
        }
        if (p === '/api/admin/modules/catalog' || p === '/api/admin/modules/guide' || p === '/api/admin/modules/packages' || p.startsWith('/api/admin/modules/packages/')) {
          if (!admin) return json(res, {error:'请先登录管理员'}, 401);
          return await require('./admin-modules.cjs').handle(req, res, p, json, async () => parseJSON(await body(req, 1024)));
        }
        if (p === '/api/admin/modules' || p === '/api/admin/modules/fusion') {
          if (!admin) return json(res, {error:'请先登录管理员'}, 401);
          const settings = require('./module-settings.cjs');
          if (p.endsWith('/fusion')) {
            if (req.method === 'GET') return json(res, settings.fusionEditor());
            if (req.method === 'PATCH') {
              try { return json(res, settings.configureFusion(parseJSON(await body(req)))); }
              catch (error) {
                if (error.code === 'STALE_FUSION_RULES') return json(res,{error:error.message},409);
                throw error;
              }
            }
            return json(res, {error:'操作方式无效'},405);
          }
          if (req.method === 'GET') return json(res, settings.get());
          if (req.method === 'PATCH') return json(res, settings.configure(parseJSON(await body(req))));
          return json(res, {error:'操作方式无效'}, 405);
        }
        if (p === "/api/admin/password" && req.method === "POST") {
          if (!admin) return json(res, { error: "请先登录管理员" }, 401);
          const data = parseJSON(await body(req));
          return accounts.changeAdminPassword(data.oldPassword, data.password)
            ? json(res, { ok: true })
            : json(res, { error: "原密码错误或新密码未满足长度要求（联机版至少 10 位）" }, 400);
        }
        if (p === '/api/accounts/transfer' && req.method === 'POST') {
          if (!admin) return json(res, {error:'请先登录管理员'}, 401);
          const data=parseJSON(await body(req));
          return json(res, accounts.transfer(data.account, data.targetServerID));
        }
        if (p === "/api/accounts") {
          if (!admin) return json(res, { error: "请先登录管理员" }, 401);
          if (req.method === "GET") return json(res, accounts.list().map(({account,serverID,roleID,name,revision,online,enabled,createdAt,creationPending})=>
            ({account,serverID,roleID,name,revision,online,enabled,createdAt,creationPending})));
          if (req.method === "POST") {
            const data = parseJSON(await body(req));
            return json(res, {
              results: accounts.batch(data.action, data.rows),
            });
          }
        }
        if (p === "/local/remember/check" && req.method === "POST") {
          const data=parseJSON((await body(req))||'{}');
          return json(res,{valid:accounts.remembered(data.account,data.rememberToken)});
        }
        if (p === "/local/remember/forget" && req.method === "POST") {
          const data=parseJSON((await body(req))||'{}');accounts.forget(data.account,data.rememberToken);
          return json(res,{ok:true});
        }
        if (p === '/local/account-login' && req.method === 'POST') {
          const data = parseJSON((await body(req)) || '{}');
          const login = accounts.loginAccount(data.account, data.password, {remember: data.remember === true, rememberToken: data.rememberToken});
          return login ? json(res, login) : json(res, {error: '账号或密码错误，或账号已停用'}, 401);
        }
        if (p === "/local/session" && req.method === "POST") {
          const data = parseJSON((await body(req)) || "{}"),
            login = data.accountSessionID ? accounts.enterAccount(data.accountSessionID) : accounts.login(data.account, data.password, {serverID:store.serverID(),remember: data.remember===true, rememberToken:data.rememberToken});
          if (!login)
            return json(res, { error: "账号或密码错误，或账号已停用" }, 401);
          if (login.duplicate) return json(res, login, 409);
          res.setHeader(
            "Set-Cookie",
            "bz_session=" +
              login.sessionID +
              "; HttpOnly; SameSite=Strict; Path=/" + (security.production && !security.privateRequest(req) ? "; Secure" : ""),
          );
          try {
            const entry=store.withRole(login.roleID,store.loginEntry);
            return json(res,{...login,entry,localModules:require('./module-settings.cjs').snapshot()});
          } catch(error) {
            session.revoke(login.roleID);
            res.removeHeader('Set-Cookie');
            throw error;
          }
        }
        if (p === "/local/logout" && req.method === "POST") {
          const data = parseJSON((await body(req)) || "{}");
          if (data.accountSessionID) accounts.logoutAccount(data.accountSessionID);
          if (session.valid(data.sessionID, data.roleID))
            session.revoke(data.roleID);
          return json(res, { ok: true });
        }
        if (p === "/local/heartbeat" && req.method === "POST")
          return json(res, {
            localModules:require('./module-settings.cjs').snapshot(),
            localWeatherWindow:require('./activity-schedule.cjs').weatherWindow(),
            online: accounts.authorizeRole(
              accounts.userToken(req),
              store.roleID(),
            ),
          });
        if (p === "/api/roles") {
          if (!admin) return json(res, { error: "请先登录管理员" }, 401);
          return json(res, accounts.managedRoles());
        }
        if (p === "/api/catalog" && url.searchParams.get('view')==='skills') {
          if(!admin)return json(res,{error:'请先登录管理员'},401);
          return json(res,skillCatalog.adminCatalog.map(({id,name,description,adminOnly,npc})=>({id,name,description,adminOnly,npc})));
        }
        if (p === "/api/catalog")
          return json(res, {
            skills: url.searchParams.get('view')==='base'?undefined:admin ? skillCatalog.adminCatalog : skillCatalog.catalog,
            realms: [{ id: 0, name: "自动（原版进度）" }, ...realms],
            equipmentCapacity: require('./equipment-capacity.cjs').capacity,
            titles: require("./collections.cjs").titles.map((t) => t.id),
            ...require("./management.cjs").catalog(),
          });
        if (p === "/local/save-base") {
          if(req.method!=='GET')return json(res,{error:'操作方式无效'},405);
          if(!accounts.authorizeRole(accounts.userToken(req),store.roleID()))
            return json(res,{error:'请先登录对应角色'},401);
          return json(res,store.saveBase());
        }
        const editor=url.searchParams.get('view')==='editor';
        if (editor && (p==='/api/role'||p==='/api/equipment')) {
          if(!admin)return json(res,{error:'请先登录管理员'},401);
          if(!req.headers['x-local-role']||!req.headers['x-local-server'])
            return json(res,{error:'请先选择区服和角色'},400);
        }
        if (p === "/api/role" && req.method === "GET") {
          if (
            !admin &&
            !accounts.authorizeRole(accounts.userToken(req), store.roleID())
          )
            return json(res, { error: "请先登录对应角色" }, 401);
          const role = store.get();
          if(editor)return json(res,require('./management.cjs').editor(role));
          return json(res, {
            ...require('./solo-battle.cjs').publicRole(role),
            progression:require('./progression.cjs').view(role),
            innerDegree:require('./inner-degree.cjs').view(role),
            seniorSchool:role.goodAndEvilData?.type||0,
            appearanceGrade: require("./management.cjs").appearanceGrade(role),
          });
        }
        if (p === "/api/role" && req.method === "DELETE") {
          if (!admin) return json(res, {error:'需要管理员权限'}, 403);
          const data=parseJSON(await body(req));
          if (!req.headers['x-local-server'] || !req.headers['x-local-role'] ||
              String(data.roleID)!==store.roleID() || data.serverID!==store.serverID())
            return json(res,{error:'请明确指定当前服务器与角色'},400);
          try {
            return json(res,accounts.deleteRole(data));
          } catch(error) {
            if(error.code)throw error;
            return json(res,{error:error.message},/刷新/.test(error.message)?409:400);
          }
        }
        if (p === "/api/role" && req.method === "PATCH") {
          if (!admin) return json(res, { error: "需要管理员权限" }, 403);
          const data = parseJSON(await body(req));
          if(!accounts.isAdmin(accounts.adminToken(req)))return json(res,{error:'管理登录已失效'},401);
          try {
            const M=require('./management.cjs'), saved=M.edit(data);
            return json(res,editor?M.editor(saved):saved);
          } catch (e) {
            return json(
              res,
              { error: e.message },
              /刷新/.test(e.message) ? 409 : 400,
            );
          }
        }
        if (p === "/api/equipment") {
          if (!admin) return json(res, { error: "需要管理员权限" }, 403);
          const M = require("./management.cjs");
          if (req.method === "GET") {
            const role = store.get();
            return json(res, {adminRevision: role.adminRevision || 0, equipment: M.equipmentCatalog(role)});
          }
          if (req.method === "PATCH") {
            const d = parseJSON(await body(req));
            if(!accounts.isAdmin(accounts.adminToken(req)))return json(res,{error:'管理登录已失效'},401);
            try {
              const saved=M.equipment(d.id, d.attrs, d.adminRevision, d.equipmentVersion);
              return json(res, editor?M.editor(saved):saved);
            } catch(error) {
              if(error.code==='STALE_EQUIPMENT')return json(res,{error:error.message},409);
              throw error;
            }
          }
        }
        if (p === "/api/accounts/copy" && req.method === "POST") {
          if (!admin) return json(res, { error: "需要管理员权限" }, 403);
          const d = parseJSON(await body(req)),
            active = new Set(accounts.list().map((u) => String(u.roleID)));
          if (
            !active.has(String(d.sourceID)) ||
            !Array.isArray(d.targetIDs) ||
            d.targetIDs.some((id) => !active.has(String(id)))
          )
            return json(res, { error: "来源或目标账号不存在" }, 400);
          return json(res, {
            results: require("./management.cjs").copy(d.sourceID, d.targetIDs,d.mode||'all'),
          });
        }
        if (p === "/local/save" && req.method === "POST") {
          const data = parseJSON(await body(req));
          if (!accounts.authorizeRole(data.sessionID, store.roleID()))
            return json(
              res,
              { sessionExpired: true, error: "登录已失效，请重新登录账号" },
              409,
            );
          if (
            !Array.isArray(data.baseValueAy) ||
            data.baseValueAy.length < 48 ||
            data.baseValueAy.length > 60 ||
            typeof data.baseValueAy[0] !== "string" ||
            typeof data.baseValueAy[1] !== "string" ||
            data.baseValueAy[1].length > 16
          )
            throw Error("Invalid role attributes");
          for (let i = 2; i < 44; i++)
            if (
              !Number.isFinite(data.baseValueAy[i]) ||
              Math.abs(data.baseValueAy[i]) > 1e12
            )
              throw Error("Invalid numeric attribute");
          for (const key of [
            "itemObj",
            "skillMap",
            "equipments",
            "PlayerEquip",
          ])
            if (
              !data[key] ||
              typeof data[key] !== "object" ||
              Array.isArray(data[key]) ||
              Object.keys(data[key]).length > 20000
            )
              throw Error("Invalid " + key);
          const {retiredWorldItem}=require('./inventory.cjs');
          for (const [id, n] of Object.entries(data.itemObj))
            if (!/^\d+$/.test(id) || retiredWorldItem(id) || !Number.isFinite(n) || n < 0 || n > 1e12)
              throw Error("Invalid inventory");
          for (const [id, row] of Object.entries(data.skillMap))
            if (
              !/^\d+$/.test(id) ||
              !Array.isArray(row) ||
              row.length !== 3 ||
              row.some((n) => !Number.isFinite(n) || n < 0 || n > 1e9)
            )
              throw Error("Invalid skill");
          for (const [id, row] of Object.entries(data.PlayerEquip))
            if (
              !/^\d+$/.test(id) ||
              !Array.isArray(row) ||
              ![1, 2].includes(row[0]) ||
              !Number.isFinite(row[1]) ||
              row[1] < 0 ||
              (row[0] === 2 && (!row[2] || typeof row[2] !== "object"))
            )
              throw Error("Invalid equipment");
          for (const key of [
            "finishTaskObj",
            "acceptTaskArray",
            "acceptTaskOrder",
            "taskLog",
          ])
            if (!Array.isArray(data[key]) || data[key].length > 20000)
              throw Error("Invalid " + key);
          if (
            !data.map ||
            !/^\d{1,12}$/.test(data.map.savedMapID) ||
            !Number.isFinite(data.map.spawnX) ||
            !Number.isFinite(data.map.spawnY)
          )
            throw Error("Invalid map");
          const currentRole=store.get();
          if (currentRole.creationPending) return json(res, {error:'请先完成角色创建'}, 409);
          if((data.lifeEpoch||0)!==(currentRole.lifeEpoch||0))return json(res,{reload:true,error:'角色已进入新一世，请重新读档'},409);
          if (security.production && (data.baseValueAy[0] !== currentRole.baseValueAy[0] || data.baseValueAy[1] !== currentRole.baseValueAy[1])) return json(res, {error:"角色身份不能由客户端改写"}, 400);
          if (data.revision !== currentRole.revision)
            return json(
              res,
              { reload: true, revision: currentRole.revision },
              409,
            );
          const snapshotConflict = require('./snapshot-policy.cjs').conflict(currentRole, data);
          if (snapshotConflict) return json(res, snapshotConflict, 409);
          Object.assign(data, require('./snapshot-policy.cjs').projectTasks(currentRole, data));
          // A fixed degree is an administrator choice. Never adopt a client's
          // computed or stale display value as the next login's override.
          if (Object.hasOwn(currentRole.baseValueAy,49)) data.baseValueAy[49] = currentRole.baseValueAy[49];
          else if (data.baseValueAy.length > 49) {
            if (data.baseValueAy.length === 50) data.baseValueAy.length = 49;
            else data.baseValueAy[49] = 0;
          }
          const result = store.update((role) => {
            // A new world snapshot abandons an unfinished battle. Its old
            // action log must never settle against the newly saved world.
            if(role.soloBattle?.status==='active')delete role.soloBattle;
            if (role.rogueRun && Object.values(require("./rogue/state.cjs").B.Rogue_trunk).some(t=>t.maps.includes(Number(data.map.savedMapID))))
              data.map = role.rogueRun.returnMap || role.map;
            for (const key of [
              "baseValueAy",
              "skillMap",
              "itemObj",
              "equipments",
              "PlayerEquip",
              "finishTaskObj",
              "acceptTaskArray",
              "acceptTaskOrder",
              "taskLog",
              "titivateObj",
              "map",
            ])
              if (data[key] !== undefined) role[key] = data[key];
          });
          require("./teams.cjs").refreshAppearance(store.roleID());
          return json(res, { revision: result.revision, achievementData: require('./achievements.cjs').clientState(result) });
        }
        if (p === "/local/load") {
          if (!accounts.authorizeRole(accounts.userToken(req), store.roleID()))
            return json(res, { error: "请先登录对应账号" }, 401);
          return json(res, store.loadGame());
        }
        if (p === "/server-list.json")
          return json(res, Object.fromEntries([0,...serverRealms.view().servers.map(s=>s.id)].map(id=>[id,[security.production?new URL(security.origin).hostname:'127.0.0.1']])));
        if(p==='/online/subtitle'&&req.method==='POST'){
          if(!accounts.authorizeRole(accounts.userToken(req),store.roleID()))return json(res,{error:'请先登录对应账号'},401);
          const data=parseJSON(await body(req,32768));
          if(data.scope!==undefined&&!['local','cross'].includes(data.scope))throw Error('录像来源无效');
          return json(res,require('./online-ranks.cjs').subtitle(String(data.action||''),data.params??{},data.scope||'local'));
        }
        if(p==='/online/tournament'&&req.method==='POST'){
          if(!accounts.authorizeRole(accounts.userToken(req),store.roleID()))return json(res,{error:'请先登录对应账号'},401);
          const data=parseJSON(await body(req,32768));
          return json(res,require('./tournament.cjs').subtitle(String(data.action||''),data.params??{}));
        }
        if (req.method === "POST") {
          const message = security.jsonSafe(codec.decode(await body(req)));
          if (
            typeof message.mod !== "string" ||
            typeof message.do !== "string" ||
            message.mod.length > 50 ||
            message.do.length > 80
          )
            throw Error("Invalid RPC");
          if(selecting&&(message.mod!=='User'||message.do!=='GetServerList'))throw Error('选服接口不接受角色操作');
          if(message.mod==='User'&&message.do==='GetServerList'){
            // Original selectHttp is used before a role session exists. This
            // public registry read must never touch, create or save a role.
            const address=security.production?new URL(security.origin):new URL('http://127.0.0.1:'+server.address().port),nativePort=Number(address.port)||(address.protocol==='https:'?443:80);
            const registered=serverRealms.view().servers;
            const result={eRet:1,serverObj:Object.fromEntries(registered.map(row=>[row.id,[row.id,address.protocol+'//'+address.hostname,nativePort,nativePort,row.nativeStatus,row.name,row.id]])),historyArr:[],localRealmInfo:Object.fromEntries(registered.map(row=>[row.id,{shortName:row.shortName}]))};
            return json(res,{eRet:1,errorCode:0,MsgData:codec.encode({p:'User.GetServerList','User.GetServerList':result})});
          }
          if(!accounts.authorizeRole(message.p?.localSession,store.roleID()))
            return json(res,{error:'登录已失效，请重新登录账号'},401);
          const before = store.get(), result = route(message, before);
          require('./equipment-disposal.cjs').processNewEquipment(before,result);
          const after = store.get();
          result.localRevision = after.revision;
          const note = result.note || {};
          // Create supplies a complete snapshot. The native entity does not
          // exist yet when incremental notifications would be dispatched.
          const created = before.creationPending && after.creationVersion === 1;
          if (!created && after.revision !== before.revision) {
            if (
              JSON.stringify([
                before.equipments,
                before.inheritObj,
                before.titivateObj,
                [3, 20, 21, 23, 39, 41, 42].map((i) => before.baseValueAy[i]),
              ]) !==
              JSON.stringify([
                after.equipments,
                after.inheritObj,
                after.titivateObj,
                [3, 20, 21, 23, 39, 41, 42].map((i) => after.baseValueAy[i]),
              ])
            )
              require("./teams.cjs").refreshAppearance(store.roleID());
            const ivch = {};
            for (const id of new Set([
              ...Object.keys(before.itemObj),
              ...Object.keys(after.itemObj),
            ])) {
              if (
                JSON.stringify(before.itemObj[id]) !==
                JSON.stringify(after.itemObj[id])
              )
                ivch[id] = after.itemObj[id] || 0;
            }
            const eco = {};
            for (const [key, index] of [
              ["coins", 35],
              ["exp", 18],
              ["ptt", 34],
            ])
              if (after.baseValueAy[index] !== before.baseValueAy[index])
                eco[key] = after.baseValueAy[index];
            if (Object.keys(eco).length) note.eco = eco;
            if (after.curGold !== before.curGold) {
              note.eco ||= {};
              note.eco.gold = after.curGold;
            }
            if (after.curYuanbao !== before.curYuanbao) {
              note.eco ||= {};
              note.eco.yuanbao = after.curYuanbao;
            }
            const gemch = {};
            for (const id of new Set([
              ...Object.keys(before.gemData || {}),
              ...Object.keys(after.gemData || {}),
            ]))
              if (
                JSON.stringify(before.gemData?.[id]) !==
                JSON.stringify(after.gemData?.[id])
              )
                gemch[id] = after.gemData?.[id] ?? null;
            if (Object.keys(gemch).length) note.gemch = gemch;
            if (Object.keys(ivch).length) note.ivch = ivch;
            const skch = {};
            for (const [id, skill] of Object.entries(after.skillMap))
              if (JSON.stringify(skill) !== JSON.stringify(before.skillMap[id]))
                skch[id] = skill;
            if (Object.keys(skch).length) note.skch = skch;
            if (
              JSON.stringify(after.WeapToSkill) !==
              JSON.stringify(before.WeapToSkill)
            )
              note.eqskillch = after.WeapToSkill;
            const eqch = {};
            for (const id of new Set([
              ...Object.keys(before.PlayerEquip),
              ...Object.keys(after.PlayerEquip),
            ]))
              if (
                JSON.stringify(before.PlayerEquip[id]) !==
                JSON.stringify(after.PlayerEquip[id])
              )
                eqch[id] = after.PlayerEquip[id]
                  ? [1, after.PlayerEquip[id]]
                  : [0];
            if (Object.keys(eqch).length) note.eqch = eqch;
            const skrl = {};
            const {publicGrasp} = require('./grasp-policy.cjs');
            const oldGrasp = publicGrasp(before.skillGrasp), newGrasp = publicGrasp(after.skillGrasp);
            for (const [id, value] of Object.entries(newGrasp.skillGrasp || {}))
              if (JSON.stringify(value) !== JSON.stringify(oldGrasp.skillGrasp?.[id])) skrl[id] = value;
            if (Object.keys(skrl).length) note.skrl = skrl;
            if (JSON.stringify(newGrasp.knackBag) !== JSON.stringify(oldGrasp.knackBag))
              note.knbag = newGrasp.knackBag || [];
            const attrch = {};
            for (const [key, index] of Object.entries({
              ...(message.do==='resetRole'?{armStrong:7,shenFa:8,bone:9,savvy:10}:{}),
              curhp: 27,
              hplmt: 28,
              curmp: 29,
              hunger: 31,
              mpTrained: 32,
              appearBase: 21,
              evil: 22,
              ndeath: 41,
              nhgtimes: 42,
              school: 23,
              gtime: 36,
            }))
              if (after.baseValueAy[index] !== before.baseValueAy[index])
                attrch[key] = after.baseValueAy[index];
            if (Object.keys(attrch).length) note.attrch = attrch;
          }
          result.note = note;
          const achievementNote=!created && require('./achievements.cjs').notification(before,after);
          if(achievementNote)note.achievement={...(note.achievement||{}),...achievementNote};
          // The original casino callback adds these rewards to the displayed
          // balance itself; also sending an economy delta would add them twice.
          if (message.do === "ExChangeJetton" && note.eco) {
            delete note.eco.coins;
            delete note.eco.ptt;
          }
          // MuzhuangModel.onEndWoodTr adds these two awards after notes dispatch.
          if (message.do === "EndPlayWooks" && result.eRet === 1 && note.eco) {
            delete note.eco.exp;
            delete note.eco.ptt;
          }
          // PVP's UUID-bound ActionRes already supplies restoredVitals. A late
          // unbound HTTP attrch must not restore vitals from an earlier match.
          if(message.do==='localPvpAction')delete note.attrch;
          // The native transport dispatches notes before the main response.
          // Delimit those synchronous notifications so the paired client can
          // ignore an old battle's notes without swallowing its RPC response.
          const envelope=typeof result.localSpecialBattleID==='string'||typeof result.localSpecialBattleRequestID==='string'
            ?{kind:'special',id:result.localSpecialBattleID,requestID:result.localSpecialBattleRequestID}
            :typeof result.localTradeKey==='string'
              ?{kind:'worldTrade',id:result.localTradeKey,revision:after.revision}
            :typeof result.localBoxOrderKey==='string'
              ?{kind:'crystalBox',id:result.localBoxOrderKey,revision:after.revision}
            :typeof result.localTalentOrderKey==='string'
              ?{kind:'rogueTalent',id:result.localTalentOrderKey,revision:after.revision}
            :typeof result.localShopKey==='string'
              ?{kind:'rogueShop',id:result.localShopKey}
            :typeof result.localLootKey==='string'
              ?{kind:'rogueLoot',id:result.localLootKey}
            :typeof result.localRogueItemKey==='string'
              ?{kind:'rogueItem',id:result.localRogueItemKey,...(result.localUnsupported?{revision:after.revision}:{})}
            :typeof result.localGatherKey==='string'
              ?{kind:'rogueGather',id:result.localGatherKey}
            :typeof message.p?.localGroupBattleID==='string'
              ?{kind:'group',id:message.p.localGroupBattleID}
            :['EndPlayWooks','changePlayWooksState'].includes(message.do)&&typeof message.p?.localWoodID==='string'
              ?{kind:'wood',id:message.p.localWoodID}
              :typeof message.p?.localRankBattleID==='string'
                ?{kind:'rank',id:message.p.localRankBattleID,revision:after.revision}:null;
          if(envelope)result.note={localBattleEnvelopeStart:envelope,...note,localBattleEnvelopeEnd:{}};
          const key = message.mod + "." + message.do;
          // Original TellAction may overlap another HTTP request. Echo the
          // companion client's identity instead of trusting its mutable queue.
          const rpcID = message.p?.localRPCID;
          if (typeof rpcID === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(rpcID))
            result.localRPCID = rpcID;
          if(message.do==='useItem'&&result.localRPCID)result.note={
            localItemUseStart:{requestID:rpcID,revision:after.revision},
            ...result.note,localItemUseEnd:{},
          };
          if(message.do==='completeLocalPurchase'&&result.eRet===1&&!result.localReplay)result.note={
            localShopStart:{order:message.p.order,roleID:after.roleID,revision:after.revision},
            ...result.note,localShopEnd:{},
          };
          return json(res, {
            eRet: 1,
            errorCode: 0,
            MsgData: codec.encode({ p: key, [key]: result,
              activeRed:result.localSessionExpired?{}:{...(result.activeRed||{}),...require('./sign-in.cjs').activity(after).activeRed} }),
          });
        }
        if (p === "/" || p === "/client/") {
          res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
          return res.end(security.production ? `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>联机江湖 ${version}</title><body style="background:#f7efd9;color:#483422;font:18px sans-serif;padding:32px"><h1>联机江湖 ${version}</h1><p>游戏资源内置于联机 APK，请安装客户端进入游戏。</p><p><a href="/account">登录管理后台</a></p></body></html>` : fs.readFileSync(path.join(root, "client/index.html")));
        }
        if (p === "/admin") {
          if (!admin) {
            res.writeHead(302, {
              Location: "/account?next=" + encodeURIComponent(req.url),
            });
            return res.end();
          }
          res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
          return res.end(fs.readFileSync(path.join(root, "admin/index.html")));
        }
        if (p === "/account") p = "/manage";
        if (['/modules','/accounts','/characters','/rogue','/manage','/items','/notices','/tournament'].includes(p)) {
          res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
          return res.end(fs.readFileSync(path.join(root,'admin',p.slice(1)+'.html')));
        }
        if (
          /^\/app\/[a-z0-9/-]+\.(js|json)$/.test(p) ||
          Object.hasOwn(require('./content.cjs').profile.localRules, p.slice(1)) ||
          p === "/account-login.js" ||
          p === "/systems/skill-order.js" ||
          p === "/systems/content-contract.js" ||
          p === "/systems/combat-rules.js" ||
          p === "/systems/equipment-runtime.js"
        ) {
          const file=path.join(root,"client",p.slice(1));
          if(!fs.existsSync(file))return json(res,{error:'Not found'},404);
          res.writeHead(200, {"Content-Type":p.endsWith('.json')?'application/json; charset=utf-8':'text/javascript; charset=utf-8'});
          return res.end(fs.readFileSync(file));
        }
        if(/^\/admin-assets\/[a-z][a-z0-9-]*\.js$/.test(p)){
          const file=p==='/admin-assets/compatibility.js'
            ? path.join(root,'client/rules/compatibility.js')
            : path.join(root,'admin',path.basename(p));
          if(!fs.existsSync(file))return json(res,{error:'Not found'},404);
          res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-cache'});return res.end(fs.readFileSync(file));
        }
        if(p==='/admin-theme.css'){res.writeHead(200,{'Content-Type':'text/css; charset=utf-8'});return res.end(fs.readFileSync(path.join(root,'admin/theme.css')));}
        if(p==='/shell.css'){
          res.writeHead(200,{'Content-Type':'text/css; charset=utf-8'});return res.end(fs.readFileSync(path.join(root,'client/shell.css')));
        }
        if (p === '/' + require('./content.cjs').publicPath('engine')) {
          // A cloud package serves the Android client, which carries its own engine.
          // Handle a missing file before sending headers, including file-open races.
          if (!engineFile) return json(res, { error: "当前服务包未提供此资源" }, 404);
          const stream = fs.createReadStream(engineFile);
          stream.once("error", error => {
            if (res.destroyed) return;
            if (res.headersSent) return res.destroy();
            json(res, { error: "当前服务包未提供此资源" }, error.code === "ENOENT" ? 404 : 500);
          });
          stream.once("open", () => {
            if (res.destroyed) return stream.destroy();
            res.writeHead(200, { "Content-Type": "text/javascript" });
            stream.pipe(res);
          });
          res.once("close", () => stream.destroy());
          return;
        }
        await assets.serve(req, res, p.slice(1));
      } catch (e) {
        console.error(security.production ? "Request rejected" : e.stack);
        if (!res.headersSent) json(res, { error: security.production ? "请求无效" : e.message }, 400);
        else res.end();
      }
    },
  )); } catch(e) {
    if(!res.headersSent)json(res,{error:e.message||'服务器请求无效'},400);
    else res.end();
  }
};
const server = http.createServer(handler);
server.maxConnections = 128;
server.requestTimeout = 15000;
server.headersTimeout = 10000;
ws.attach(server);
server.listen(port, "127.0.0.1", () =>
  console.log(
    `原版客户端 http://127.0.0.1:${server.address().port}/  属性管理 http://127.0.0.1:${server.address().port}/admin`,
  ),
);
module.exports = { server, route };
