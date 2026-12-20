const crypto = require("crypto");
const security = require("./security.cjs");
const clientRelease=require('./client-release.cjs');
const { protocols } = require("./original.cjs");
const store = require("./store.cjs");
const teams = require("./teams.cjs");
const ids = require("./config/tables.json").protoidmap;
const byName = Object.fromEntries(
  Object.entries(ids).map(([id, name]) => [name, Number(id)]),
);
const clients = new Set();
const max = 1024 * 1024;
function packet(name, value = {}) {
  const type = protocols()[name];
  const data = type
    ? Buffer.from(type.encode(value).finish())
    : Buffer.alloc(0);
  const p = Buffer.alloc(data.length + 8);
  p.writeInt32LE(p.length, 0);
  p.writeInt32LE(byName[name], 4);
  data.copy(p, 8);
  return p;
}
function frame(payload, opcode = 2) {
  const n = payload.length;
  const head = Buffer.alloc(n < 126 ? 2 : n <= 65535 ? 4 : 10);
  head[0] = 0x80 | opcode;
  head[1] = n < 126 ? n : n <= 65535 ? 126 : 127;
  if (n >= 126 && n <= 65535) head.writeUInt16BE(n, 2);
  else if (n > 65535) head.writeBigUInt64BE(BigInt(n), 2);
  return Buffer.concat([head, payload]);
}
function notifyLogin() {
  for (const c of clients)
    if (c.roleID === Number(store.roleID())) teams.login(c);
}
function attach(server) {
  server.on("upgrade", (req, socket, head) => {
    let serverID;
    try { serverID=require('./realms.cjs').fromRequest(req); }
    catch { return socket.destroy(); }
    return store.withServer(serverID,()=>{
    if (
      !security.sameOrigin(req)
    )
      return socket.destroy();
    const url = new URL(req.url, "http://127.0.0.1");
    const difficulty = url.searchParams.get('difficulty');
    const copyType = Number(url.searchParams.get('copy') || 1);
    const {rule} = require('./shengyuan-hell.cjs');
    if (difficulty !== null && (difficulty !== rule.calculationVersion || copyType !== rule.copyType))
      return socket.destroy();
    const clientIdentity={contentID:url.searchParams.get('content'),clientReleaseID:url.searchParams.get('release')};
    if(!clientRelease.matches(clientIdentity))return socket.destroy();
    if (
      url.pathname !== "/ws" ||
      req.headers["sec-websocket-version"] !== "13" ||
      !req.headers["sec-websocket-key"]
    )
      return socket.destroy();
    const roleID = Number(url.searchParams.get("role") || 1);
    const accountSession=url.searchParams.get('session')||require('./accounts.cjs').userToken(req);
    if(!require('./accounts.cjs').authorizeRole(accountSession,roleID))return socket.destroy();
    if(store.withRole(roleID,()=>store.get().creationPending))return socket.destroy();
    if (clients.size >= 64 || [...clients].filter(c=>c.roleID === roleID).length >= 4 || !security.take("ws-open:"+security.clientIP(req), 30)) return socket.destroy();
    const accept = crypto
      .createHash("sha1")
      .update(
        req.headers["sec-websocket-key"] +
          "258EAFA5-E914-47DA-95CA-C5AB0DC85B11",
      )
      .digest("base64");
    socket.write(
      "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " +
        accept +
        "\r\n\r\n",
    );
    try {
      store.withRole(roleID, () => store.get());
    } catch {
      return socket.destroy();
    }
    const c = {
      socket,
      roleID,
      serverID,
      chatScope:url.searchParams.get('chatScope')==='cross'?'cross':'local',
      copyType, shengyuanHell: difficulty === rule.calculationVersion,
      channel: 0,
      scene: 0,
      send(name, value) {
        if(!clientRelease.matches(clientIdentity)||!store.withServer(serverID,()=>require('./accounts.cjs').authorizeRole(accountSession,roleID,{touch:false}))){socket.destroy();return;}
        if (!socket.destroyed) (socket.writableLength > 4*max ? socket.destroy() : socket.write(frame(packet(name, value))));
      },
    };
    clients.add(c);
    teams.setPeers(clients);
    let pending = Buffer.alloc(0),
      fragments = [],
      fragmentSize = 0,
      fragmentOpen = false;
    function message(bytes) {
      if(!clientRelease.matches(clientIdentity)||!require('./accounts.cjs').authorizeRole(accountSession,roleID)){socket.destroy();return;}
      for (let offset = 0; offset < bytes.length; ) {
        if (bytes.length - offset < 8) throw Error("Incomplete packet");
        const n = bytes.readInt32LE(offset),
          id = bytes.readInt32LE(offset + 4);
        if (!security.take("ws-msg:"+roleID, 1200) || n < 8 || n > max || offset + n > bytes.length)
          throw Error("Invalid packet length");
        const name = ids[id],
          type = protocols()[name];
        const data = type
          ? type.decode(bytes.subarray(offset + 8, offset + n))
          : {};
        security.jsonSafe(data);
        offset += n;
        if (require('./battle/group-protocol.cjs').handle(c,name,data)) continue;
        if (require('./tournament.cjs').handle(c,name,data)) continue;
        if (require("./pvp.cjs").handle(c, name, data)) continue;
        if (require('./dungeon-exchange.cjs').handle(c, name, data)) continue;
        if (teams.handle(c, name, data, clients)) continue;
        if (require('./online-chat.cjs').handle(c,name,data,clients)) continue;
        switch (name) {
          case "Ping":
            c.send("Pong");
            break;
          case "ServicePing":
            c.send("ServicePong", {
              ack: data.syn || 0,
              pingCreateTime: data.pingCreateTime || 0,
              pongCreateTime: Date.now(),
            });
            break;
          case "LoginReq":
            teams.login(c);
            break;
          case "MapJamStatusReq":
            c.send("MapJamStatusRes", { ret: 0, mapJamInfo: [] });
            break;
          case "MoveMapReq":
            c.x = data.toPosX;
            c.y = data.toPosY;
            data.roleId = c.roleID;
            for (const peer of clients)
              if (peer !== c && teams.sameScene(peer,c))
                peer.send("MoveMapNotify", data);
            break;
          case "LeaveMapReq":
            teams.leaveScene(c);
            break;
        }
      }
    }
    function consume(chunk) {
      pending = Buffer.concat([pending, chunk]);
      if (pending.length > max + 14) throw Error("Frame too large");
      while (pending.length >= 2) {
        const fin = Boolean(pending[0] & 0x80),
          opcode = pending[0] & 15,
          masked = Boolean(pending[1] & 0x80);
        let n = pending[1] & 127,
          offset = 2;
        if (pending[0] & 0x70 || !masked)
          throw Error("Invalid websocket frame");
        if (n === 126) {
          if (pending.length < 4) return;
          n = pending.readUInt16BE(2);
          offset = 4;
        } else if (n === 127) {
          if (pending.length < 10) return;
          const big = pending.readBigUInt64BE(2);
          if (big > BigInt(max)) throw Error("Frame too large");
          n = Number(big);
          offset = 10;
        }
        if (n > max) throw Error("Frame too large");
        if (pending.length < offset + 4 + n) return;
        const mask = pending.subarray(offset, offset + 4),
          payload = Buffer.from(pending.subarray(offset + 4, offset + 4 + n));
        for (let i = 0; i < n; i++) payload[i] ^= mask[i % 4];
        pending = pending.subarray(offset + 4 + n);
        if (opcode >= 8) {
          if (!fin || n > 125) throw Error("Invalid control frame");
          if (opcode === 8) {
            socket.end(frame(payload, 8));
            return;
          }
          if (opcode === 9) socket.write(frame(payload, 10));
          continue;
        }
        if (
          (opcode !== 0 && opcode !== 2) ||
          (opcode === 0 && !fragmentOpen) ||
          (opcode === 2 && fragmentOpen)
        )
          throw Error("Invalid binary continuation");
        fragments.push(payload);
        fragmentSize += n;
        if (fragmentSize > max) throw Error("Message too large");
        fragmentOpen = !fin;
        if (fin) {
          message(Buffer.concat(fragments));
          fragments = [];
          fragmentSize = 0;
        }
      }
    }
    socket.on("data", (chunk) => {
      try {
        store.withServer(serverID,()=>store.withRole(roleID,()=>consume(chunk)));
      } catch (e) {
        console.warn("WS", e.message);
        socket.destroy();
      }
    });
    socket.on("close", () => clients.delete(c));
    socket.on("error", () => clients.delete(c));
    c.send("NotifyLinkID", {
      linkID: 1,
      loginTime: Date.now(),
      passBackSign: "local",
    });
    if (head.length) {
      try {
        store.withServer(serverID,()=>store.withRole(roleID,()=>consume(head)));
      } catch (e) {
        socket.destroy();
      }
    }
    });
  });
}
module.exports = {
  attach,
  getClient: roleID => [...clients].find(c=>c.roleID===Number(roleID)&&!c.socket.destroyed),
  notifyLogin,
  packet,
  sendRole: (roleID,name,value) => { for(const c of clients)if(c.roleID===Number(roleID))c.send(name,value); },
  disconnectRole: roleID => {for(const c of clients)if(c.roleID===Number(roleID)){c.socket.destroy();clients.delete(c);}},
  disconnectAll: () => {
    for (const c of clients) c.socket.destroy();
    clients.clear();
    require('./online-chat.cjs').clear();
  },
};
