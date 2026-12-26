'use strict';
const B = require('../effective-config.cjs').tables;
const rule = B.rogue_hidden[1];
const points = Object.values(B.rogue_point).filter(p => p.group === rule.hidden[1]);

// HiddenNpc.getTargetID returns hpId (the last visited scene), not its successor.
// Only one of mapData and hiddenMapData owns that scene, even across a JSON save.
function view(run) {
  const map = run.isHide ? run.mapData : run.hiddenMapData;
  return map ? {md:map.md, ps:map.ps} : run.mapData2;
}
function attach(run) {
  const m = run.mapData, p = B.rogue_point[m.td.pId];
  if (run.isHide || m.td.hId || run.hiddenMapData || !p || !m.ps.includes(p.id)) return false;
  const [,floor,num] = rule.trunk;
  if (run.levelId < rule.level[1] || p.floor !== floor || p.num !== num || m.f !== floor) return false;
  const md = {}, R = require('./state.cjs');
  for (const point of points) {
    const eligible = point.trunk.filter(id => B.Rogue_trunk[id].levelunlock.includes(run.levelId));
    if (!eligible.length) return false;
    (md[point.floor] ||= []).push({[point.id]:R.pickTrunk(eligible)});
  }
  m.td.hId = rule.id;
  run.hiddenMapData = {
    md, ps:[], td:{pId:0,zd:[],hpId:0,hId:rule.id}, f:0,
    fbs:[], fbz:[], mded:{}, s:0, ir:0,
  };
  run.mapData2 = view(run);
  return true;
}

// Quest and encounter state belongs to its map. Inventory, vitals and silver
// belong to the run. An interrupted event must resume with its original choice.
function swapContext(run, save, restore) {
  const context = {};
  for (const key of ['quests','pvpOpponent','pvpLoot','pendingEvent','robbery']) {
    if (Object.hasOwn(run,key)) context[key] = run[key];
    if (Object.hasOwn(run[restore] || {},key)) run[key] = run[restore][key];
    else delete run[key];
  }
  run[save] = context;
  delete run[restore];
}
function enter(run, point) {
  const R = require('./state.cjs'), current = run.mapData;
  if (!points.some(p => p.id === point) || current.td.zd.length || !run.placeId) return false;
  let resume = false;
  if (run.isHide) {
    if (!run.parentMapData || !R.available(run,point)) return false;
  } else {
    const map = run.hiddenMapData;
    if (current.td.hId !== rule.id || !map?.td || !Array.isArray(map.ps) ||
        points.every(p => map.ps.includes(p.id))) return false;
    // Keep an already generated entrance in a pre-fix boss save usable.
    if (!current.ps.includes(current.td.pId) && R.trunk(run)?.type !== 4001) return false;
    if (map.td.pId) {
      if (point !== current.td.hpId || point !== map.td.pId || !R.trunk({...run,mapData:map})) return false;
      resume = true;
    } else {
      if (!R.available({...run,mapData:map},point)) return false;
      // Unvisited scrolls from older saves carried the main floor's weather.
      // Entering floor 1 generates the hidden choice once. All three nodes
      // share that floor and leaving restores the untouched parent map.
      map.f=0;
    }
    swapContext(run,'parentContext','hiddenContext');
    run.parentMapData = current;
    run.mapData = map;
    delete run.hiddenMapData;
    run.isHide = 1;
  }
  if (!resume) R.enter(run,point);
  run.mapData.td.hId = rule.id;
  run.mapData2 = view(run);
  return true;
}
function leave(run) {
  if (!run.isHide || !run.parentMapData || run.mapData.td.zd.length) return false;
  swapContext(run,'hiddenContext','parentContext');
  run.hiddenMapData = run.mapData;
  run.mapData = run.parentMapData;
  delete run.parentMapData;
  run.mapData.td.hpId = run.hiddenMapData.td.pId;
  run.isHide = 0;
  run.mapData.s += run.hiddenMapData.s;
  run.hiddenMapData.s = 0;
  run.mapData2 = view(run);
  return true;
}
module.exports = {attach, enter, leave, view};
