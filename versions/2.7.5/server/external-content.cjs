// Extension points and their RPCs are installed by the paired release. An
// uploaded declaration selects only these preinstalled validators and handlers.
const points = new Map();
const routes = new Map();
for (const point of points.values()) for (const method of point.methods) {
  if (routes.has(method)) throw Error('重复的模块扩展接口：' + method);
  routes.set(method,point.handle);
}

function validateContent(content) {
  if (!content || typeof content !== 'object' || Array.isArray(content) || !Object.keys(content).length)
    throw Error('content.json 需要声明至少一个支持的扩展点');
  for (const [name,entries] of Object.entries(content)) {
    const point = points.get(name);
    if (!point) throw Error('未知模块扩展点：' + name);
    point.validate(entries);
  }
  return content;
}
function validateActive(packages) {
  for (const point of points.values()) point.validateActive?.(packages);
}

module.exports = {validateContent, validateActive, rpc:(method, params) => routes.get(method)?.(method, params)};
