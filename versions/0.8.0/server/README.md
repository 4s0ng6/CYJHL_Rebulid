# 服务端源码

服务入口为本目录的 main.cjs。game.cjs 和 gameplay.cjs 负责游戏协议分派，战斗、角色、背包、区服与管理功能各自放在相应的模块中。config 目录保存运行时配置，effective-config.cjs 提供战斗所用的配置视图。

paths.cjs 负责解析原资源和运行库位置。store.cjs 与 role-storage.cjs 处理角色持久化，accounts.cjs 维护账号凭据和每服角色映射。对外分发的源码包和服务 ZIP 均由部署者在首次运行时建立数据目录。

源码包根目录的 `build-<版本>.cmd` 调用 `build.py`，按所选版本和规则恢复资源并编译。联机服务 ZIP 则从其根目录运行 `deploy/install.sh`，相关操作见该包内的联机部署说明。
