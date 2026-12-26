const { randomUUID } = require("crypto");
const active = new Map();
const lifetime = 120000;
const realms=require('./realms.cjs');
const release=require('./client-release.cjs');
function online(role) {
  const value = active.get(String(role));
  if (value && value.expiresAt > Date.now() && release.matches(value.clientIdentity)) return true;
  active.delete(String(role));
  return false;
}
function start(role = "1",serverID=realms.current()) {
  serverID=realms.id(serverID);realms.assertOpen(serverID);
  if (online(role)) {
    revoke(role);
    require('./pvp.cjs').disconnectRole(role);
    require('./websocket.cjs').disconnectRole(role);
  }
  const id = randomUUID();
  active.set(String(role), { id, serverID, scope:{}, clientIdentity:release.identity(), expiresAt: Date.now() + lifetime });
  return id;
}
function valid(id, role = require("./store.cjs").roleID(),serverID=realms.current()) {
  return Boolean(id) && online(role) && id === active.get(String(role)).id&&active.get(String(role)).serverID===Number(serverID);
}
// Ephemeral actions may use this opaque object as a WeakMap key. Logout,
// expiry and a new login all detach it without retaining the session token.
function scope(id,role) {
  return valid(id,role) ? active.get(String(role)).scope : undefined;
}
function touch(id, role) {
  if (valid(id, role))
    active.get(String(role)).expiresAt = Date.now() + lifetime;
}
function revoke(role) {
  active.delete(String(role));
}
module.exports = {
  start,
  valid,
  scope,
  revoke,
  online,
  touch,
  clear: () => active.clear(),
};
