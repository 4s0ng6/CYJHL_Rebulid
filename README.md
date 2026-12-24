# CYJHL_Rebuild Source Kit

Use 64-bit Windows with Python 3.11+ and Node.js 22+. Work from the repository root or extract the complete source ZIP. For a release download, compare `Get-FileHash .\CYJHL-Source-*.zip -Algorithm SHA256` with the matching `.sha256` file. [Releases](https://github.com/4s0ng6/CYJHL_Rebulid/releases)

## Online 3.0.2

Online build 106 pays silver from 探云手 when you win a Wuliang battle. You can restart the encounter and use the skill again. Only the winning attempt pays out. Robbing a merchant affects that shop alone. Weekly bonuses for normal and elite battles, PvP duels and the specified treasure set stay fixed at every difficulty. Duels require a verified battle replay.

The client and server restart the 凌波逍遥步 hit counter if 岳家枪法 blocks 蔽月 on the fourth hit. Both 枪反 and 蓄势 keep their one-turn dodge restriction. Replays use `shengyuan-artifacts-v26` with modified martial arts or `base-fusion-v2` with original martial arts. Older recordings remain listed but require their original combat rules to play.

Build 106 includes the skill restrictions and Demon Lord (心魔之主) animation fallback from build 105, the quick equipment loadouts from build 103 and the December 23 content from build 102.

For a fresh build, distribute the matching APK and server ZIP. Existing 3.0.2 installations with the build 102 resource baseline and matching keys can use the server update. Players upgrading from an older resource baseline should install the signed APK over the existing app. Keep the same application ID and signing keys.

## Standalone 1.0.0

Standalone builds start at 69. The embedded server uses the 2.9.1 build 93 source baseline and saves data locally. Remote updates are disabled. Export a backup before upgrading and keep the same application ID and signing directory.

## Build

Double-click the script for your edition and enter the ruleset, game display name, output filename and Android application ID. Builds and checksums go in `output/`. Run `python -B build.py --help` for command-line options.

<!-- build-scripts:start -->

| Version | Windows build script | Output |
| --- | --- | --- |
| 3.0.2 (online) | [`build-3.0.2.cmd`](build-3.0.2.cmd) | APK and matching server ZIP |
| 1.0.0 (standalone) | [`build-1.0.0.cmd`](build-1.0.0.cmd) | APK with embedded server and game assets |

Preview the online settings in PowerShell before downloading or building.

```powershell
.\build-3.0.2.cmd --plan --rules base --server game.example.com
```

[node-license]: versions/1.0.0/android/licenses/NODE-LICENSE.txt
[libcxx-license]: versions/1.0.0/android/licenses/LIBCXX-LICENSE.txt

<!-- build-scripts:end -->

**Versions.** The [source registry](versions/manifest.json) sets the first build number for each edition. Rebuilding with the same application ID and signing directory increments it. The online APK, server and signed update share a version and build number. The standalone edition retains its original source and save directory identifiers so existing saves remain accessible.

Use `--plan` to check your choices or `--check` to restore resources and validate build inputs. Omit both flags to compile. The first restore verifies about 876 MiB of downloads. Keep the extracted folder on a local drive with enough space for the resource cache and build files.

**Online deployment.** Enter the domain or IP players will use, including the port if needed. The APK and server template use the same HTTPS address. Install a trusted TLS certificate for that address and set a unique administrator password on the server. Local demonstration credentials are for local use only. See [online deployment](readme/%E8%81%94%E6%9C%BA%E9%83%A8%E7%BD%B2.md) and [standalone installation](readme/%E5%8D%95%E6%9C%BA%E5%AE%89%E8%A3%85.md) (Chinese).

**Online rules.** `local` includes one switch for skill insight, combat changes and Shengyuan artifacts. `base` omits this patch. Both builds keep Inner Fusion, Endless Cycle and Shengyuan Hell. World experience caps at 10 billion. Potential and silver each cap at 1.5 billion. Both builds use the original character creation flow. Keep saves separate for each ruleset.

The local build also includes 999 equipment slots, permanent inn access, bulk achievement claims, Wuliang treasures in the main world, solo and group practice dummies, and a shortcut for the Tianji lock puzzle. The base build uses 100 equipment slots and the original inn schedule. The standalone edition keeps its own rules.

**Downloads and updates.** The first restore fetches most game resources from the official CDN and verifies their hashes. The kit includes missing or locally modified files in `resource-store/retained.zip`. To update an installation, keep its application ID and back up the signing directory printed after the build. It holds the Android signing key and, for online builds, the hot-update key. Keep that directory, server configuration and player data private.

## License

The project authors license their code under MIT. Original game assets and third-party components retain their respective licenses and terms. [Project license](LICENSE), [Node.js license][node-license], and [libc++ license][libcxx-license].

> [!WARNING]
> The game is not officially available in mainland China. The first resource restore requires access to the official game CDN, and the first build requires access to the upstream toolchain download sites. Follow applicable laws and the game's terms of service when accessing these downloads.
