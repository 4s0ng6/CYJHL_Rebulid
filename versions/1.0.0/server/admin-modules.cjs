// Catalogue built-ins from the same manifests checked by the content build.
const {features} = require('./content-features.cjs');
const {localRules} = require('../client/content-profile.json');
const packages = require('./external-modules.cjs');
const fs = require('node:fs');
const path = require('node:path');
const {root, docsRoot} = require('./paths.cjs');

const featureNames = {
  roleCreation:'初始建角与新手引导', innerDegree:'内功境界', skillBreak:'武学突破',
  groupBattle:'多人战斗与队长倍速', npcRewards:'人物与副本掉落', birthPurchase:'自助投胎机', secretOrders:'全服暗号',
  martialModules:'武学模块管理', innerFusion:'内功融合', deploymentPrivacy:'部署地址与资源脱敏',
  resourceRepairs:'资源修复', offlineClient:'单机客户端与内置服务', finalGrasp:'武学领悟定稿',
  gemReflection:'精炼反伤抗性', equipmentRestore:'装备拆卸还原', chatHistory:'聊天历史',
  graspAdditions:'武学领悟补充', shadowBlades:'影忍三刀流', overlordBlade:'雄霸天下刀法', fourSchoolGrasp:'四门领悟',
  nativeSchoolGrasp:'原门领悟', fiveSchoolGrasp:'五门与七门领悟', rogueRank:'无量排名',
  realmAccounts:'多服账号与角色', crossChat:'跨服聊天', globalPvp:'跨服对战',
  crossPvpRating:'跨服段位', shengyuanArtifacts:'圣渊神器', consumableUse:'消耗品使用',
  garden:'药园', inn:'客栈', skillSkins:'武学皮肤', achievements:'成就',
  taskRoutes:'任务路由', ordinaryTasks:'普通任务', skillPills:'武学丹药', ageConsumables:'年龄道具',
  fixedFashionGifts:'固定时装礼包', fixedPotentialGifts:'固定潜能礼包', storage:'仓库',
  fixedResourceGifts:'固定资源礼包', verifiedGifts:'已核实礼包', progression:'角色成长',
  combatRevisions:'战斗版本', rogueLoot:'无量掉落', rogueStartingBooks:'无量初始秘籍',
  onhook:'挂机', trainingConsumables:'修炼消耗品', battleAnimation:'战斗动画',
  soloBattle:'单人战斗', towerEventRewards:'福地事件奖励', craftingEvidence:'制作配方',
  signIn:'签到', activitySchedule:'限时活动与排期', externalModules:'外部模块',
};
const featureRows = Object.entries(features).map(([id, definition]) => ({
  id, name:featureNames[id] || id, files:definition.modules || [],
  methods:[...(definition.methods || []), ...(definition.localMethods || [])],
}));
const ruleRows = Object.entries(localRules).map(([id, sha256]) => ({id, sha256}));
const switchNames = {graspModification:'武学领悟修改', innerFusion:'内功融合'};
const clientCodeFolders = new Set(['app','systems','rules']);
const privateFolders = new Set(['config','configs','data','private','keys','secrets','signing','backups','backup','node_modules','build','cache']);
let fileCatalogue;
function implementationFiles() {
  if (fileCatalogue) return fileCatalogue;
  const files = [];
  function scan(folder, suffix) {
    const absolute = path.join(root,folder);
    if (!fs.lstatSync(absolute,{throwIfNoEntry:false})?.isDirectory()) return;
    for (const entry of fs.readdirSync(absolute,{withFileTypes:true})) {
      if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue;
      const relative = folder + '/' + entry.name;
      if (entry.isFile() && entry.name.endsWith(suffix)) files.push(relative);
      if (!entry.isDirectory() || privateFolders.has(entry.name.toLowerCase())) continue;
      if (folder !== 'client' || clientCodeFolders.has(entry.name)) scan(relative,suffix);
    }
  }
  scan('server','.cjs');
  scan('client','.js');
  scan('admin','.js');
  return fileCatalogue = Object.freeze(files.sort());
}

const packagePath = '/api/admin/modules/packages';
const catalogPath = '/api/admin/modules/catalog';
function snapshot() {
  return {revision:packages.revision(), packages:packages.list()};
}
function failure(status, message) {
  return Object.assign(Error(message), {status});
}
function expectedRevision(header) {
  if (header === undefined) return undefined;
  const match = /^"(0|[1-9][0-9]*)"$/.exec(header);
  if (!match || !Number.isSafeInteger(Number(match[1]))) throw failure(400,'模块目录修订号无效');
  return Number(match[1]);
}
async function readPackage(req) {
  if (req.headers['content-type']?.toLowerCase().split(';')[0].trim() !== 'application/zip')
    throw failure(415,'请以 application/zip 上传 ZIP 文件');
  const limit = packages.MAX_PACKAGE_BYTES;
  const tooLarge = () => failure(413,'ZIP 文件超过上传大小上限');
  if (Number(req.headers['content-length']) > limit) { req.resume(); throw tooLarge(); }
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({destroyOnReturn:false})) {
    size += chunk.length;
    if (size > limit) { req.resume(); throw tooLarge(); }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}

async function handle(req, res, pathname, json, readJson) {
  try {
    if (pathname === '/api/admin/modules/guide' && req.method === 'GET') {
      const guide = process.env.BZ_OFFLINE_PACKAGE === '1'
        ? '当前版本暂无可安装的外部模块。旧模块可查看或删除，删除不会改动角色背包。'
        : fs.readFileSync(path.join(docsRoot, '外部模块制作.md'));
      res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'});
      return res.end(guide);
    }
    if (pathname === catalogPath && req.method === 'GET') {
      const switches = Object.entries(require('./module-settings.cjs').get())
        .map(([id,enabled]) => ({id,name:switchNames[id] || id,enabled}));
      return json(res,{...snapshot(), switches, features:featureRows, rules:ruleRows,
        implementationFiles:implementationFiles(), maxPackageBytes:packages.MAX_PACKAGE_BYTES});
    }
    const revision = expectedRevision(req.headers['if-match']);
    if (pathname === packagePath && req.method === 'POST') {
      packages.install(await readPackage(req), req.headers['x-module-sha256'], revision);
      return json(res,snapshot());
    }
    if (pathname.startsWith(packagePath + '/')) {
      const id = pathname.slice(packagePath.length + 1);
      if (!id || id.includes('/')) throw failure(404,'模块路径无效');
      if (req.method === 'PATCH') {
        const data = await readJson();
        if (typeof data?.enabled !== 'boolean' || Object.keys(data).length !== 1)
          throw failure(400,'请指定模块开关 enabled');
        packages.setEnabled(id,data.enabled,revision);
        return json(res,snapshot());
      }
      if (req.method === 'DELETE') {
        packages.remove(id,revision);
        return json(res,snapshot());
      }
    }
    return json(res,{error:'操作方式无效'},405);
  } catch (error) {
    if (!error.status) throw error;
    return json(res,{error:error.message},error.status);
  }
}
module.exports = {handle};
