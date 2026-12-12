#!/usr/bin/env bash
set -euo pipefail
[[ $EUID == 0 ]] || { echo '请以 root 运行启动脚本'; exit 1; }
root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)
if ! service_root=$(systemctl show maplebz.service --property=WorkingDirectory --value) || [[ ! "$service_root" -ef "$root" ]]; then
  echo '未发现属于此部署目录的 systemd 服务，请先检查安装配置。'; exit 1
fi
systemctl enable --now maplebz.service maplebz-backup.timer
if systemctl cat maplebz-cert-renew.timer >/dev/null 2>&1; then
  systemctl enable --now maplebz-cert-renew.timer
fi
echo '本游戏服务与已安装的定时任务已启动。'
