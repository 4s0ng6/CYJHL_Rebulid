// All native HTTP/socket adapters stay on the page's selected deployment.
export function pageEndpoint(page = location) {
  if (!['http:', 'https:'].includes(page.protocol) || !page.hostname)
    throw Error('游戏页面地址无效');
  return { origin: page.origin, hostname: page.hostname,
    http: page.protocol + '//' + page.hostname,
    url: (page.protocol === 'https:' ? 'wss://' : 'ws://') + page.hostname,
    port: Number(page.port) || (page.protocol === 'https:' ? 443 : 80) };
}
