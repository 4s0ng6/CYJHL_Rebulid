(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MapleShore = factory();
})(globalThis, function() {
  'use strict';
  const copyType = 4, lobby = 40037;
  // Destination of the native 40039:40038 portal, without the sea encounter.
  const sea = 40038, landing = Object.freeze({map:40039, x:937, y:600});
  const island = Object.freeze({map:40045, x:600, y:600});
  // Keep the elite story's original, non-combat task IDs and conditions.
  // Trigger them at the destination instead of the retired sea map.
  function shoreTrigger(scene,object) {
    if (object.type !== 'trigger') return object;
    if (scene === landing.map && object.name === sea+':'+landing.map) {
      return portal(object,scene,island);
    }
    if (scene === island.map && object.name === sea+':'+island.map)
      return portal(object,scene,landing);
    if (scene === landing.map && object.name === '722360')
      return {...object,name:'722350:722360'};
    if (scene === island.map && object.name === '722230:722300')
      return {...object,name:'722220:722290:722560:722230:722300'};
    return object;
  }
  function portal(object,scene,to) {
    return {...object,name:to.map+':'+scene,properties:{...object.properties,x:String(to.x),y:String(to.y)}};
  }
  // Map followed by its valid boss IDs. The two walker fights share a gate.
  const encounters = Object.freeze([
    [landing.map,13017], [40040,13020,13064],
    [40042,13022], [40043,13032], [40044,13050],
  ].map(Object.freeze));
  const progress = killed => encounters.filter(([, ...ids]) => ids.some(id => killed.includes(id))).length;
  const naval = elite => elite?.map === sea || elite?.NavalBattle === 1;
  return Object.freeze({copyType, lobby, sea, landing, shoreTrigger, encounters, progress, naval});
});
