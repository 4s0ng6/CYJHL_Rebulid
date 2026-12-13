#!/usr/bin/env bash
set -euo pipefail
[[ $EUID == 0 ]] || { echo '请以 root 运行停服脚本'; exit 1; }
disable=0
case ${1:-} in '') ;; --disable) disable=1 ;; *) echo 'Usage: bash deploy/stop.sh [--disable]'; exit 1 ;; esac
root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)
if ! service_root=$(systemctl show maplebz.service --property=WorkingDirectory --value) || [[ ! "$service_root" -ef "$root" ]]; then
  echo '同名服务不属于此部署目录，未停止任何服务。'; exit 1
fi
# Stop scheduled jobs first; a running backup's exit hook can restart the game.
for unit in maplebz-backup.timer maplebz-cert-renew.timer maplebz-backup.service maplebz-cert-renew.service maplebz.service; do
  if systemctl cat "$unit" >/dev/null 2>&1; then
    systemctl stop "$unit"
    if [[ $disable == 1 && $unit != maplebz-backup.service && $unit != maplebz-cert-renew.service ]]; then
      systemctl disable "$unit"
    fi
  fi
done
echo '本游戏服务及定时任务已停止，角色存档和证书未删除。'
echo '本脚本不停止共享 Nginx。若需关闭游戏网站入口，请按部署说明停用对应站点配置。'
