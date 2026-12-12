import '../../systems/content-contract.js';
let localIdentity;

// In the APK, /content-profile.json is intercepted by the read-only resource
// provider while /api/content goes to the paired server. Desktop uses the same
// URLs. No session is created and no role snapshot is saved on a mismatch.
export async function ensureCompatible(fetcher = globalThis.fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const values = await Promise.all(['/content-profile.json', '/api/content'].map(async url => {
      const response = await fetcher(url, {cache:'no-store', signal:controller.signal});
      if (!response.ok) throw Error(url === '/api/content'
        ? '服务端未提供配套版本信息，请更新服务端后重新进入游戏'
        : '客户端内容清单缺失，请重新安装配套客户端');
      return response.json();
    }));
    if(!globalThis.crypto?.subtle)throw Error('当前浏览器不支持内容校验，请使用配套客户端或更新浏览器');
    const bytes = new TextEncoder().encode(globalThis.MapleContentContract.canonical(values[0]));
    const hash = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    const id = Array.from(new Uint8Array(hash), value => value.toString(16).padStart(2, '0')).join('');
    const paired=globalThis.MapleContentContract.check(values[1], id);
    if(!localIdentity){
      if(globalThis.MapleBZHost?.clientIdentity)localIdentity=JSON.parse(globalThis.MapleBZHost.clientIdentity());
      else{
        const response=await fetcher('/api/client-release',{cache:'no-store',signal:controller.signal});
        if(!response.ok)throw Error('客户端发布信息缺失，请重新进入游戏');
        localIdentity=await response.json();
      }
      localIdentity=Object.freeze({contentID:localIdentity.contentID,clientReleaseID:localIdentity.clientReleaseID});
    }
    if(localIdentity.contentID!==id||!/^[a-f0-9]{64}$/.test(localIdentity.clientReleaseID)
      ||values[1].clientReleaseID!==localIdentity.clientReleaseID)throw Error('客户端内容已更新，请重新进入游戏完成更新');
    return paired;
  } catch (cause) {
    const error = new Error(cause?.name === 'AbortError' ? '配套版本检查超时，请确认网络和服务端状态后重试'
      : cause?.message || '无法确认客户端与服务端版本，请重试');
    error.code = 'CONTENT_COMPATIBILITY';
    throw error;
  } finally {clearTimeout(timer);controller.abort();}
}
