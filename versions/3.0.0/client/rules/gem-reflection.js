(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory();
  else root.MapleGemReflection=factory();
})(globalThis,function(){
  'use strict';
  const installations=new WeakMap();
  function install(req){
    const utils=req('ItemUtils');
    if(installations.has(utils))return installations.get(utils);
    const original=utils.chaosAttrSplit2;
    function split(attributes,...args){
      if(!attributes||!Object.hasOwn(attributes,'j_4009'))return original.call(this,attributes,...args);
      // Text 6019731 defines percentage points of received reflection damage.
      // Native j_ parsing instead multiplies all existing resistance bonuses.
      // Fold this one affix into its ordinary pair (60/61); keep save bytes and
      // unrelated refinement multipliers unchanged.
      const projected={...attributes,4009:Number(attributes[4009]||0)+Number(attributes.j_4009)};
      delete projected.j_4009;
      return original.call(this,projected,...args);
    }
    utils.chaosAttrSplit2=split;
    const token={uninstall(){if(utils.chaosAttrSplit2===split)utils.chaosAttrSplit2=original;installations.delete(utils);}};
    installations.set(utils,token);return token;
  }
  return Object.freeze({VERSION:'gem-reflection-v1',install});
});
