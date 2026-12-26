// Shared by the browser, server and content tools. No Cocos dependency.
(function (root) {
  const protocolVersion = 1;
  const requiredCapabilities = ['rpc-correlation-v1', 'achievement-state-v1', 'solo-battle-replay-v1', 'training-timeline-v1', 'age-consumables-v1', 'combat-revisions-v1', 'wood-timeline-v1', 'item-use-context-v1', 'server-isolation-v1'];
  requiredCapabilities.push('martial-patch-v1', 'compatibility-rules-v1', 'account-before-realm-v1', 'realm-metadata-v1', 'cycle-hunger-base-v1');
  requiredCapabilities.push('native-realm-presentation-v1', 'cross-pvp-v1');
  requiredCapabilities.push('cross-match-preview-v1', 'cross-robot-snapshot-v1');
  requiredCapabilities.push('client-release-v1', 'server-modules-inner-fusion-v3');
  requiredCapabilities.push('local-shop-orders-v1');
  requiredCapabilities.push('plum-pile-round-v1');
  requiredCapabilities.push('endless-native-scenes-v2', 'endless-pack-settlement-v2');
  requiredCapabilities.push('endless-choice-trade-v1');
  requiredCapabilities.push('endless-expedition-controls-v3', 'endless-battle-floor-v1', 'endless-knack-limit-v1');
  requiredCapabilities.push('tower-group-actions-v1');
  requiredCapabilities.push('rogue-gather-key-v1', 'rogue-npc-v3', 'rogue-shop-v4', 'rogue-talent-books-v1', 'rogue-stone-v1', 'crystal-gift-v1', 'world-trade-v1', 'meridian-order-v1', 'world-recovery-v1', 'rogue-loot-key-v1');
  requiredCapabilities.push('rogue-native-cast-v1','role-save-base-v1');
  requiredCapabilities.push('rogue-sky-score-v1', 'rogue-theft-settlement-v1');
  requiredCapabilities.push('rogue-theft-fixture-v1');
  requiredCapabilities.push('combat-biyue-cycle-v1');
  requiredCapabilities.push('rogue-item-key-v1', 'rogue-map-medicine-v1', 'combat-yue-counter-v1');
  requiredCapabilities.push('map-vitals-v1', 'rogue-pve-resume-v1');
  requiredCapabilities.push('native-role-creation-v1', 'inner-degree-v1', 'skill-break-v1');
  requiredCapabilities.push('secret-orders-v1', 'group-speed-v1', 'birth-purchase-v1');
  requiredCapabilities.push('shengyuan-hell-v11', 'group-protection-v1');
  requiredCapabilities.push('group-preparation-v1');
  requiredCapabilities.push('group-medicine-v1', 'group-hit-segments-v1');
  function canonical(profile) {
    if (profile?.schemaVersion !== 1 || profile.engine !== 'cocos2d-js' ||
        !profile.files || !profile.configs) throw Error('游戏内容清单格式无效');
    const files = Object.keys(profile.files).sort().map(key => {
      const entry = profile.files[key];
      if (!entry || typeof entry.base !== 'string' || typeof entry.path !== 'string' ||
          !/^[a-f0-9]{64}$/.test(entry.sha256)) throw Error('游戏资源摘要无效');
      return [key, entry.base, entry.path, entry.sha256];
    });
    const configs = Object.keys(profile.configs).sort().map(key => {
      if (!/^[a-f0-9]{64}$/.test(profile.configs[key])) throw Error('游戏配置摘要无效');
      return [key, profile.configs[key]];
    });
    if (!files.length || !configs.length) throw Error('游戏内容清单为空');
    const identity=[profile.schemaVersion, profile.engine, files, configs];
    if (Object.hasOwn(profile, 'hotfix')) {
      const h=profile.hotfix;
      if (h?.channel!=='TW-android2' || typeof h.version!=='string' || !/^\d{13}$/.test(h.version) ||
          typeof h.date!=='string' || !/^\d{8}$/.test(h.date) ||
          ![h.projectSha256,h.resourcesSha256].every(hash=>typeof hash==='string' && /^[a-f0-9]{64}$/.test(hash)))
        throw Error('原版热更新清单无效');
      identity.push([h.channel,h.version,h.date,h.projectSha256,h.resourcesSha256]);
    }
    if(profile.localRules){
      const rules=Object.keys(profile.localRules).sort().map(name=>{
        if(!/^rules\/[a-z0-9-]+\.js$/.test(name)||!/^[a-f0-9]{64}$/.test(profile.localRules[name]))throw Error('本服规则清单无效');
        return [name,profile.localRules[name]];
      });
      if(!rules.length)throw Error('本服规则清单为空');
      identity.push(rules);
    }
    return JSON.stringify(identity);
  }
  function check(server, contentID) {
    if (server?.kind !== 'maplebz-content' || server.protocolVersion !== protocolVersion ||
        !Array.isArray(server.capabilities) || requiredCapabilities.some(name => !server.capabilities.includes(name)))
      throw Error('服务端协议与当前客户端不兼容，请更新配套服务端后重新进入游戏');
    if (!/^[a-f0-9]{64}$/.test(contentID) || server.contentID !== contentID)
      throw Error('客户端与服务端的资源、配置或本服规则不一致，请安装配套客户端后重新进入游戏');
    return server;
  }
  const api = {canonical, check, protocolVersion, requiredCapabilities};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.MapleContentContract = api;
})(globalThis);
