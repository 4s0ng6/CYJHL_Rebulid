# CYJHL_Rebuild · 暴走英雄坛源码套件

An open-source project aimed at providing the essential resources for rebuilding the game and simplifying the deployment of game servers.

本次发行提供 **2.4.0 联机源码**和 **0.8.0 单机源码**，以及两条源码线共用的 Windows 打包入口。下载源码 ZIP 及同名校验文件后，可在 PowerShell 运行 `Get-FileHash .\MapleBZ-Source-2.4.0.zip -Algorithm SHA256`，与校验文件首列比对。[源码发行版与校验文件](https://github.com/4s0ng6/CYJHL_Rebulid/releases/tag/v2.4.0-source)

## 开始构建

在 Windows x64 上解压整个源码包，安装 Python 3.11 或以上版本和 Node.js 22 或以上版本，然后双击根目录的 **打包.cmd**。也可在解压目录运行 `python -B build.py`。

| 构建目标 | 使用的源码 | 运行脚本后生成 |
| --- | --- | --- |
| 联机配套 | 2.4.0 | 自定义文件名的 APK、同名前缀的 `-server.zip`、校验值及服务端发布信息 |
| 单机 | 0.8.0 | 自定义文件名的 APK 和校验值。服务与资源内置，安装后可以离线玩 |

两条线均可选择本服魔改或基础规则。依次填写游戏显示名、包体文件名和 Android 应用包名。显示名会写入桌面图标和游戏页面标题，包体文件名决定交付文件的名称，应用包名（例如 `org.example.jianghu`）决定设备上的应用身份。

联机版另外要求填写玩家实际访问的域名或 IP，可带端口，例如 `game.example.com:8443` 或 `192.0.2.10`。脚本把同一个 HTTPS 地址写入 APK 和服务端的 `deploy/maplebz.env.example`。部署时为该域名或 IP 配置设备信任的 TLS 证书，并在服务器上设置初始管理密码。[联机部署](readme/联机部署.md) · [单机安装](readme/单机安装.md)

## 规则选择

- **本服魔改**使用所选源码线上登记的完整玩法，含本服领悟、神器平衡及角色预设。
- **基础规则**采用原配置的武学、领悟与神器计算。新角色使用一级基本武学，装备背包按原表设为 100 格，客栈按活动时段开放，成就按原入口领取。账号、选服、后台、存档以及缺少官方服务端公式的玩法仍使用项目的本地兼容实现，例如跨服计分和书阁轮换。两种构建分别校验客户端与服务端的内容身份。
- 两套规则使用独立存档。默认应用包名按版本线、规则区分。需要覆盖自己之前的安装时，沿用上次的应用包名和签名目录。

## 在命令行使用

```powershell
# 预览选项，无下载或编译
python -B build.py --plan --mode online --rules base --game-name "江湖" --artifact-name "江湖联机" --application-id org.example.jianghu --server game.example.com

# 构建本服规则的单机版
python -B build.py --mode offline --rules local --game-name "我的江湖" --artifact-name "我的江湖单机" --application-id org.example.jianghu.offline

# 仅还原并验证游戏资源
python -B build.py --restore-only

# 在还原资源后对指定组合执行源码内容检查
python -B build.py --check --version 2.4.0 --rules base --server game.example.com
```

## 资源从哪里来

脚本从官方 CDN 获取清单指定版本的资源分片。分片和每个还原文件都要通过摘要校验。首次构建可执行 `--restore-only` 提前下载资源。可通过环境变量 `BZ_SOURCE_CDN_CACHE` 指定已有的分片缓存，在另一台机器解压同一套源码时复用。

本次资源版本为 `1790754750721`。从空缓存开始会下载 3,151 个分片，合计约 876 MiB，可恢复 119,464 个路径，占共享资源逻辑字节的 82.1%。其余 5,265 个路径由保留包恢复。

固定官方资源版本缺少的内容和本地维护的不同字节单独保存在 `resource-store/retained.zip`，相同内容只收录一次。`resource-store/manifest.json` 记录文件路径、大小、SHA-256 和来源。版本配置、脚本和少量项目修补资源直接保存在两条源码线中，方便修改。已还原的游戏资源存于解压目录的 `.source-kit/cache`，后续构建可复用。

## 工具和输出

首次编译还需下载 JDK、Android SDK 及所选目标需要的单机原生工具。已有相同布局的工具链可设置 `BZ_ANDROID_TOOLCHAIN`，Node 可通过 `BZ_NODE_BIN` 指定。

产物按次保存在 `output/`，可用 `--output-dir` 更改。脚本在独立临时副本中应用选项。首次构建会生成本应用专用的 Android 签名，联机版同时生成热更新签名。请备份 `%LOCALAPPDATA%/MapleBZ-source-kit/<应用包名>/`（或 `--state-dir` 指定目录下的同名子目录）。后续构建使用同一组密钥并递增构建号。

## 许可与上游来源

本项目作者提供的代码采用 MIT 许可证。原游戏资源和第三方组件各自适用权利方的授权和服务条款。首次还原需要能访问游戏官方 CDN，首次编译还需要能访问工具链的上游下载站。[项目许可证](LICENSE) · [Node.js 许可](versions/0.8.0/android/licenses/NODE-LICENSE.txt) · [libc++ 许可](versions/0.8.0/android/licenses/LIBCXX-LICENSE.txt)

> [!WARNING]
> The game is not officially available in mainland China. Therefore, access to the global internet is required to complete the build process.
>
> During the build process, certain files will be downloaded from the official CDN servers. Please ensure that your access complies with applicable laws and regulations, as well as the game's terms of service.
