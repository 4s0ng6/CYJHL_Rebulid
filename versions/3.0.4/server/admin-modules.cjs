// Catalogue built-ins from the same manifests checked by the content build.
const {features} = require('./content-features.cjs');
const {profile:{localRules}, localEdition} = require('./content.cjs');
const ruleSet = require('./rule-set.json');
const {maximum} = require('../client/rules/compatibility.js');
const packages = require('./external-modules.cjs');
const fs = require('node:fs');
const path = require('node:path');
const {docsRoot} = require('./paths.cjs');

const featureNames = {
  roleCreation:'初始建角与新手引导', innerDegree:'内功境界', skillBreak:'武学突破',
  groupBattle:'多人战斗与队长倍速', npcRewards:'人物与副本掉落', birthPurchase:'自助投胎机', secretOrders:'全服暗号',
  martialModules:'武学模块管理', innerFusion:'内功融合', deploymentPrivacy:'部署地址与资源脱敏',
  resourceRepairs:'资源修复', hotUpdate:'客户端热更新', worldRules:'原版基础规则', localExtras:'本服便利功能',
  gemReflection:'精炼反伤抗性', equipmentRestore:'装备洗炼、拆卸与拓印', chatHistory:'好友与聊天历史',
  graspModification:'武学领悟修改', endlessCycle:'无尽轮回', rogueRank:'无量排名',
  plumPile:'梅花桩', localShop:'本服商城', rogueNpc:'无量对手属性', rogueSky:'无量天象',
  rogueTheftFixture:'无量天机 · 探云手测试治具',
  adminEquipment:'后台装备管理', crossMatch:'跨服匹配', rogueSceneCrystals:'无量龙晶石与天机石',
  inventoryBoxes:'背包宝箱', iceBed:'寒玉床', dungeonPlay:'副本玩法', battleRecovery:'战斗恢复',
  towerGuards:'福地守关', lotteryRebate:'抽卡返利', spreadFirePack:'传火礼包',
  springSword:'水枪狂欢', goldLottery:'黄金万两', koiActivity:'秋波渔影', lunarPalace:'月宫拾阶', templeSigns:'寺庙求签',
  realmAccounts:'多服账号与角色', crossChat:'跨服聊天', globalPvp:'跨服对战',
  crossPvpRating:'跨服段位', shengyuanHell:'圣渊地狱', consumableUse:'消耗品使用',
  garden:'药园与管家', inn:'客栈', skillSkins:'武学皮肤', achievements:'成就',
  taskRoutes:'任务路由', ordinaryTasks:'普通任务', skillPills:'武学丹药', ageConsumables:'年龄道具',
  fixedFashionGifts:'固定时装礼包', fixedPotentialGifts:'固定潜能礼包', storage:'仓库',
  fixedResourceGifts:'固定资源礼包', verifiedGifts:'已核实礼包', progression:'角色成长',
  combatRevisions:'战斗版本', rogueLoot:'无量掉落', rogueStartingBooks:'无量初始秘籍',
  meridians:'经脉修炼与重置', onhook:'挂机', trainingConsumables:'修炼消耗品', battleAnimation:'战斗动画',
  soloBattle:'单人战斗', towerEventRewards:'福地事件奖励', craftingEvidence:'制作配方',
  signIn:'签到', activitySchedule:'限时活动与排期', externalModules:'外部模块',
};
const featureRows = Object.entries(features).map(([id, definition]) => ({
  id, name:featureNames[id] || id, files:definition.modules || [],
  methods:definition.methods, localMethods:definition.localMethods || [],
}));
// One row per playable feature. Technical dependencies stay searchable below it.
const gameplay = ['graspModification','innerFusion','endlessCycle','shengyuanHell']
  .filter(id => features[id]).map(id => ({id,name:featureNames[id]}));
const ruleRows = Object.entries(ruleSet).flatMap(([group, files]) => {
  const name = group === 'common' ? featureNames.worldRules : featureNames[group];
  if (!name) throw Error('未登记规则分组名称 ' + group);
  return files.map(file => 'rules/' + file + '.js').filter(id => localRules[id])
    .map(id => ({id, group, name, sha256:localRules[id]}));
});
const world = {maximum, equipmentCapacity:require('./equipment-capacity.cjs').capacity, localEdition};
// Build tests verify the reverse mapping against the source tree. Runtime
// enumeration never needs to traverse private directories or follow links.
const implementationFiles = [...new Set(featureRows.flatMap(row => row.files)
  .filter(file => /^(server\/.+\.cjs|(?:client|admin)\/.+\.js)$/.test(file)))].sort();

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
      const guide = fs.readFileSync(path.join(docsRoot, '外部模块制作.md'));
      res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'});
      return res.end(guide);
    }
    if (pathname === catalogPath && req.method === 'GET') {
      const flags = require('./module-settings.cjs').get();
      const switches = gameplay.filter(row => Object.hasOwn(flags,row.id))
        .map(row => ({...row,enabled:flags[row.id]}));
      return json(res,{...snapshot(), gameplay, switches, world, features:featureRows, rules:ruleRows,
        implementationFiles, maxPackageBytes:packages.MAX_PACKAGE_BYTES});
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
