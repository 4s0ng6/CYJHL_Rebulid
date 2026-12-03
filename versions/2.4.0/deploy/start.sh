#!/usr/bin/env bash
set -euo pipefail
[[ $EUID == 0 ]] || { echo '请以 root 运行启动脚本'; exit 1; }
systemctl cat maplebz.service | grep -Fq 'WorkingDirectory=/www/server/maplebz' || { echo '未发现本游戏的 systemd 服务，请先运行 install.sh'; exit 1; }
systemctl enable --now maplebz.service maplebz-backup.timer
if systemctl cat maplebz-cert-renew.timer >/dev/null 2>&1; then
  systemctl enable --now maplebz-cert-renew.timer
fi
echo '本游戏服务与已安装的定时任务已启动。'
