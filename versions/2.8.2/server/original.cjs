const fs = require("fs");
const vm = require("vm");
const path = require("path");
const { root, battleFile, protocolFile, engineFile } = require("./paths.cjs");
const environments = new Map();
function environment() {
  const modified = require('./module-settings.cjs').get().graspModification;
  if (environments.has(modified)) return environments.get(modified);
  const nativeModules = new Map();
  const context = {
    window: {},
    cc: { _RF: { push() {}, pop() {} } },
    console: Object.assign(Object.create(console),{log(...args){if(process.env.BZ_BATTLE_DEBUG==='1')console.log(...args);}}),
    Uint8Array,
    ArrayBuffer,
    Buffer,
    setTimeout,
    clearTimeout,
  };
  context.window = context;
  // The battle runtime uses decoded tables; encrypted client asset helpers are not invoked.
  context.__require = (name) => {
    if (name === "crypto-js") return {};
    if(nativeModules.has(name))return nativeModules.get(name);
    throw Error("Unknown original dependency: " + name);
  };
  vm.createContext(context);
  bundle(context,battleFile,'battle');
  const engine = { context, nativeModules, req: name => context.__require(name) };
  environments.set(modified, engine);
  return engine;
}
function bundle(context, file, key) {
  const bytes=fs.readFileSync(file);
  require('./content.cjs').checkSource(key,bytes);
  let code = bytes.toString('utf8');
  // Register original modules without running the Cocos component entry points.
  code = code.replace(/,\{\},\[[\s\S]*\]\);\s*$/, ",{},[]);");
  vm.runInContext(code, context, { filename: path.relative(root, file).split(path.sep).join('/') });
}
function originalFile(name) {
  return name === 'battle' || name === require('./content.cjs').profile.files.battle.path ? battleFile : engineFile;
}
function protocols() {
  const {context}=environment();
  if (!context.protocolLoaded) {
    bundle(context,protocolFile,'protocol');
    context.protocolLoaded = true;
  }
  return context.__require("proto").protocol;
}
module.exports = {
  get lz(){return environment().req('lz-string');},
  protocols,
  root,
  originalRequire: (name) => environment().req(name),
  environment,
  get context(){return environment().context;},
  originalFile,
};
