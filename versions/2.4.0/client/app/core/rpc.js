const failureHandlers = new Map();
const requestPrefix = globalThis.crypto?.randomUUID?.() ||
  Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
let requestSerial = 0;
export const handlesRPCFailure = key => (failureHandlers.get(key) || 0) > 0;

export function createRPC(req) {
  const { NetMgr } = req('NetMgr');
  const MC = req('MessageCenter').MessageCenter;
  return function rpc(method, p = {}, options = {}) {
    return new Promise((resolve, reject) => {
      const key = 'User.' + method, scope = {}, http = NetMgr.http;
      const requestID = requestPrefix + '-' + (++requestSerial).toString(36);
      // Feature adapters may wrap the native failure callback. The immutable
      // request ID still identifies both the queued and in-flight packet.
      const ownsPacket = packet => packet?.[1]?.localRPCID === requestID || packet?.[2] === failed;
      let settled = false, timer;
      failureHandlers.set(key, (failureHandlers.get(key) || 0) + 1);

      function finish(error, data) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        MC.off(key, receive, scope);
        const remaining = (failureHandlers.get(key) || 1) - 1;
        if (remaining) failureHandlers.set(key, remaining);
        else failureHandlers.delete(key);
        // A timed-out request still waiting in the original HTTP queue must
        // not unexpectedly mutate the role when the connection recovers.
        if (Array.isArray(http._cache)) {
          for (let i = http._cache.length - 1; i >= 0; i--)
            if (ownsPacket(http._cache[i])) http._cache.splice(i, 1);
        }
        if (error) reject(error);
        else resolve(data);
      }

      function failed() {
        finish(Error('网络连接中断，操作结果未确认，请重新读档后重试'));
      }

      function receive(name, data) {
        // Native TellAction permits overlapping HTTP, so _curCacheData does
        // not reliably identify a response. The paired server echoes this ID;
        // untagged, unrelated and late replies must never settle another RPC.
        if (data?.localRPCID !== requestID) return;
        (options.accept || [1]).includes(data?.eRet)
          ? finish(null, data)
          : finish(Object.assign(Error(data?.message || '操作请求失败'),
              data?.localBattleRejected ? {localBattleRejected:true} : {}));
      }

      timer = setTimeout(() => {
        finish(Error('操作响应超时，结果未确认，请重新读档后重试'));
      }, 15000);
      MC.on(key, receive, scope);
      try {
        http.sendRequest(key, { ...p, localRPCID: requestID }, failed, !options.background);
        // The original transport silently drops requests when its queue is full.
        if (!settled && !ownsPacket(http._curCacheData) &&
            !http._cache?.some(ownsPacket))
          finish(Error('操作请求未进入发送队列，请稍后重试'));
      } catch (error) {
        finish(error);
      }
    });
  };
}
