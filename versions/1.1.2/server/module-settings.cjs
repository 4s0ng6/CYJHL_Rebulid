// Keep the packet shape used by older saves. This build has no rule switches.
const flags = Object.freeze({graspModification:false, innerFusion:false});
const state = Object.freeze({...flags, revision:0});
exports.get = () => flags;
exports.snapshot = () => state;
