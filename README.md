# CYJHL_Rebuild Source Kit

Use 64-bit Windows with Python 3.11+ and Node.js 22+. Work from the repository root or extract the complete source ZIP. For a release download, compare `Get-FileHash .\CYJHL-Source-*.zip -Algorithm SHA256` with the matching `.sha256` file. [Releases](https://github.com/4s0ng6/CYJHL_Rebulid/releases)

## Build 111 · Online 3.0.4 and standalone 1.1.2

In Wuliang Tianji (无量天机), the victory screen shows only the battle drop. Silver from Tanyun Shou (探云手) goes straight to the expedition balance on victory. The 50% bonus applies only to battle drops. Encounter choices pay their listed amounts even when a fight is required. Standalone players need a new local build to receive these changes.

Both editions use the system font for game text and the admin console. Simplified Chinese character shapes are selected on the game's text canvases. The role editor loads the selected character first and fetches equipment and martial arts on demand. Conflicting edits prompt a reload.

The server limits world experience to 10 billion, potential to 1.5 billion and silver to 1.5 billion. The local display can temporarily exceed those limits. After login the game uses the settled balances. Existing equipment above the original 100-slot limit stays in the save. A full backpack stops new equipment drops in battle. Other rewards still settle.

The inn follows the original event calendar. Wuliang treasures apply only during an expedition. The Tianji Stone uses the 16 crafting entries from the original table, covering 6 pieces of equipment and 10 treasures. This project selects one of the seven listed prices by floor, capped at the seventh price.

Both editions read the original role records as schema 1. The admin console previews the affected accounts, realms, characters, capped balances and retained excess equipment before restoring a backup. Future schema changes are registered in `server/save-schema.cjs`. The server preserves the input files before migrating a checkpoint and refuses unsupported formats. Keep a separate backup of the complete data directory.

## Online 3.0.4

Build 111 updates the server. Existing build 110 clients remain compatible when the endpoint, signing keys and resource baseline are unchanged. Earlier clients still require an APK upgrade. For a new deployment, distribute the matching APK and server ZIP. Finish active battles and back up the complete data directory with the service stopped. Replays use `shengyuan-artifacts-v28` with modified martial arts or `base-fusion-v4` with original martial arts. Older recordings keep their original rules.

## Standalone 1.1.2

The 1.1.2 framework builds Android 1.1.2 with a local server based on 3.0.3 build 107. Its replay version is `offline-native-1.1.2`. The initial character in a fresh database starts at level 600 with no equipment. The original 100-slot equipment limit applies. Existing over-cap inventories keep their contents. Additional characters use the original creation flow. Tap the floating icon and confirm to open management or return to the game. Cancel to stay on the current screen. Saves are local and remote updates are disabled. Export a backup before upgrading and keep the same application ID and signing directory.

The fixed offline profile excludes practice dummies, Shengyuan Hell, Endless Cycle, Inner Fusion, the extra insight rules, the weapon adaptation and the custom Wuliang gold shop. Ordinary expedition merchants remain available. Expedition treasures stay in their run. The inn follows the original event schedule.

## Build

Double-click the script for your edition and enter the game display name, output filename and Android application ID. Online builds also prompt for a ruleset and server address. Builds and checksums go in `output/`. Run `python -B build.py --help` for command-line options.

<!-- build-scripts:start -->

| Version | Windows build script | Output |
| --- | --- | --- |
| 3.0.4 (online) | [`build-3.0.4.cmd`](build-3.0.4.cmd) | APK and matching server ZIP |
| 1.1.2 (standalone) | [`build-1.1.2.cmd`](build-1.1.2.cmd) | APK with embedded server and game assets |

Preview the online settings in PowerShell before downloading or building.

```powershell
.\build-3.0.4.cmd --plan --rules base --server game.example.com
```

[node-license]: versions/1.1.2/android/licenses/NODE-LICENSE.txt
[libcxx-license]: versions/1.1.2/android/licenses/LIBCXX-LICENSE.txt

<!-- build-scripts:end -->

**Versions.** The [source registry](versions/manifest.json) sets the first build number for each edition. Rebuilding with the same application ID and signing directory increments it. The online APK, server and signed update share a version and build number. The standalone edition retains its original source and save directory identifiers so existing saves remain accessible.

Use `--plan` to check your choices or `--check` to restore resources and validate build inputs. Omit both flags to compile. The first restore verifies about 876 MiB of downloads. Keep the extracted folder on a local drive with enough space for the resource cache and build files.

**Online deployment.** Enter the domain or IP players will use, including the port if needed. The APK and server template use the same HTTPS address. Install a trusted TLS certificate for that address and set a unique administrator password on the server. Local demonstration credentials are for local use only. See [online deployment](readme/%E8%81%94%E6%9C%BA%E9%83%A8%E7%BD%B2.md) and [standalone installation](readme/%E5%8D%95%E6%9C%BA%E5%AE%89%E8%A3%85.md) (Chinese).

**Online rules.** `local` includes one switch for skill insight, combat changes and Shengyuan artifacts. `base` omits this patch. Both builds keep Inner Fusion, Endless Cycle and Shengyuan Hell. Both builds use the original character creation flow. Keep saves separate for each ruleset.

The local ruleset adds bulk achievement claims, solo and group practice dummies and a shortcut for the Tianji lock puzzle. Both online rulesets use the original equipment limit and inn schedule.

**Downloads and updates.** The first restore fetches most game resources from the official CDN and verifies their hashes. The kit includes missing or locally modified files in `resource-store/retained.zip`. To update an installation, keep its application ID and back up the signing directory printed after the build. It holds the Android signing key and, for online builds, the hot-update key. Keep that directory, server configuration and player data private.

## License

The project authors license their code under MIT. Original game assets and third-party components retain their respective licenses and terms. [Project license](LICENSE), [Node.js license][node-license], and [libc++ license][libcxx-license].

> [!WARNING]
> The game is not officially available in mainland China. The first resource restore requires access to the official game CDN, and the first build requires access to the upstream toolchain download sites. Follow applicable laws and the game's terms of service when accessing these downloads.
