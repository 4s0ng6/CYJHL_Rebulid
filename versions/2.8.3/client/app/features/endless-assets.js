// Load each native screen when it is first shown and retain it for this visit.
const entry = 'rogue/entrance/RogueEntranceUI';
const map = 'rogue/stage/RogueMapUI';
const routeFloor = 'rogue/stage/floor1_1';
const groups = {
  entry:[entry], opening:['rogue/RogueSelectInitUI'], evaluation:['rogue/RogueEvaluationUI'],
  run:[map,'home/HomeMainUI','Alert'], mapPreview:[map,routeFloor], nextMap:[map,routeFloor], rank:['rogue/glory/RogueGloryList'],
  pack:['RogueMenuBg','RoguePropertyUI','RogueItemUI','RogueSkillUI'].map(name => 'rogue/home/'+name),
  forge:['rogue/upgrade/RogueUpgradeUI','rogue/upgrade/RogueSelectUI'],
  shop:['rogue/exchange/RogueExchangeUI','rogue/shop/RogueBuyUI'], reward:['rogue/reward/RogueRewardUI'],
  event:[map,'rogue/crossLevel/RogueCrossStartUI'], outwit:['rogue/crossLevel/RogueOutwitUI']
};

export function createEndlessAssets(bundle) {
  const prefabs = Object.create(null), pending = new Map();
  let closed = false;
  function load(path) {
    const name = path.slice(path.lastIndexOf('/')+1);
    if (prefabs[name]) return prefabs[name];
    if (!pending.has(path)) {
      const request = new Promise((resolve,reject) => bundle.load(path,cc.Prefab,(error,asset) => {
        if (error || !asset) return reject(error || Error('界面资源加载失败：'+name));
        if (!closed) prefabs[name] = asset.addRef();
        resolve(asset);
      }));
      pending.set(path,request.finally(() => pending.delete(path)));
    }
    return pending.get(path);
  }
  return {
    prefabs,
    prepare(p) {
      let paths = groups[p.sheet || p.screen] || [];
      if (!p.sheet && p.screen==='run' && p.state?.run?.phase==='map') paths = paths.concat(routeFloor);
      const required = p.needsRefresh && !paths.includes(map) ? paths.concat(map) : paths;
      const missing = required.filter(path => !prefabs[path.slice(path.lastIndexOf('/')+1)]);
      return missing.length ? Promise.all(missing.map(load)) : null;
    },
    destroy() {
      closed = true;
      for (const prefab of Object.values(prefabs)) prefab.decRef();
    }
  };
}
