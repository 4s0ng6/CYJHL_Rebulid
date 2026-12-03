#!/usr/bin/env bash
set -euo pipefail
[[ $EUID == 0 ]] || { echo '请以 root 运行安装脚本'; exit 1; }
root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)
cd -- "$root"
[[ -f server/main.cjs && -f runtime/battle.js && -f runtime/protocol.js ]] || { echo '部署资源不完整'; exit 1; }
[[ -f /etc/maplebz.env ]] || { echo '请先按 deploy/maplebz.env.example 创建 /etc/maplebz.env，填写本次服务地址与初始管理密码'; exit 1; }
node_bin=${BZ_NODE_BIN:-$(command -v node || true)}
[[ -x $node_bin ]] || { echo '请安装 Node.js 22 及以上，或指定 BZ_NODE_BIN'; exit 1; }
node_bin=$(readlink -f "$node_bin")
"$node_bin" -e 'if(+process.versions.node.split(".")[0]<22)process.exit(1)'
# Validate/render first. Existing environment, passwords and data stay intact.
"$node_bin" deploy/configure.cjs --env-file /etc/maplebz.env --root "$root" --node "$node_bin"
if [[ -f /etc/systemd/system/maplebz.service ]] && ! grep -Fqx "WorkingDirectory=$root" /etc/systemd/system/maplebz.service; then
  echo '同名服务属于其他部署，已停止安装'; exit 1
fi
id maplebz >/dev/null 2>&1 || useradd --system --home "$root" --shell /usr/sbin/nologin maplebz
install -d -m 750 -o maplebz -g maplebz "$root/data"
install -d -m 700 -o root -g root /var/backups/maplebz
chown -R root:root server client admin runtime deploy
chmod -R go-w server client admin runtime deploy
chmod 600 /etc/maplebz.env
install -m 644 deploy/generated/maplebz.service /etc/systemd/system/maplebz.service
install -m 644 deploy/generated/maplebz-backup.service /etc/systemd/system/maplebz-backup.service
install -m 644 deploy/maplebz-backup.timer /etc/systemd/system/maplebz-backup.timer
systemctl daemon-reload
systemctl enable --now maplebz.service maplebz-backup.timer
systemctl restart maplebz.service
echo '服务已启动；管理员凭据沿用已有数据，首次启动使用 /etc/maplebz.env 中的显式设置。'
echo '按部署说明安装 deploy/generated/ 的 Nginx 配置及对应证书。'
