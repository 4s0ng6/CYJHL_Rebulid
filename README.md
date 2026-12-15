# CYJHL_Rebuild Source Kit

Use 64-bit Windows with Python 3.11+ and Node.js 22+. Work from the repository root or extract the complete source ZIP. For a release download, compare `Get-FileHash .\CYJHL-Source-*.zip -Algorithm SHA256` with the matching `.sha256` file. [Releases](https://github.com/4s0ng6/CYJHL_Rebulid/releases)

## Online 2.8.3 (build 91)

Endless Cycle shows the current floor and the next four. Picking up or changing equipment automatically recycles eligible spares for 20% of their price. Equipped, enhanced and marked items are preserved. Battle results include the proceeds in the silver total. The update also fixes encounter text, double chests and narrow-screen layouts. Standalone 0.9.0 remains on 2.8.2.

### Applying the 2.8.2 to 2.8.3 source patch

1. Start with a clean copy of [the 2.8.2 source kit](https://github.com/4s0ng6/CYJHL_Rebulid/releases/tag/v2.8.2-source). Keep your signing directory and local changes backed up. A fresh checkout of the 2.8.3 tag already includes the patch.
2. Verify the patch ZIP against its SHA-256 file. Rename `versions/2.8.2` to `versions/2.8.3` and `build-2.8.2.cmd` to `build-2.8.3.cmd`.
3. Extract the patch into the kit root next to `build.py`, replacing matching files. Run `build-2.8.3.cmd` to build the online APK and server ZIP together. Apply this patch only to source files.

## Changes in 2.8.2 and 0.9.0

Standalone **0.9.0 (build 67)** uses the gameplay and management code from online **2.8.2 (build 90)**. It keeps the embedded server, local save directory and offline startup. Back up your saves before upgrading. Keep the same ruleset, application ID and signing directory for an in-place upgrade.

- **Endless Cycle (无尽轮回)** now previews guardians and combat moods on the map. Eight moods can upgrade matching treasures after a victory. New encounters include 访珍, 传功 and 淬炼.
- Merchant stock and equipment recycling now take the best gear of each type into account. Floor 700 is a balancing target. Runs can continue beyond it.
- Both editions include these changes in the `local` and `base` rulesets. The standalone edition also gains the treasure paths, weekly exploration effects and realm management introduced since its previous release.

## Build

Double-click the script for your edition and enter the ruleset, game display name, output filename and Android application ID. Builds and checksums go in `output/`. Run `python -B build.py --help` for command-line options.

<!-- build-scripts:start -->

| Version | Windows build script | Output |
| --- | --- | --- |
| 2.8.3 (online) | [`build-2.8.3.cmd`](build-2.8.3.cmd) | APK and matching server ZIP |
| 0.9.0 (standalone) | [`build-0.9.0.cmd`](build-0.9.0.cmd) | APK with embedded server and game assets |

Preview the online settings in PowerShell before downloading or building.

```powershell
.\build-2.8.3.cmd --plan --rules base --server game.example.com
```

[node-license]: versions/0.9.0/android/licenses/NODE-LICENSE.txt
[libcxx-license]: versions/0.9.0/android/licenses/LIBCXX-LICENSE.txt

<!-- build-scripts:end -->

**Versions.** The [source registry](versions/manifest.json) sets the first build number for each edition. Rebuilding with the same application ID and signing directory increments it. The online APK, server and signed update share a version and build number. The standalone edition retains its original source and save directory identifiers so existing saves remain accessible.

Use `--plan` to check your choices or `--check` to restore resources and validate build inputs. Omit both flags to compile. The first restore verifies about 876 MiB of downloads. Keep the extracted folder on a local drive with enough space for the resource cache and build files.

**Online deployment.** Enter the domain or IP players will use, including the port if needed. The APK and server template use the same HTTPS address. Install a trusted TLS certificate for that address and set a unique administrator password on the server. Local demonstration credentials are for local use only. See [online deployment](readme/%E8%81%94%E6%9C%BA%E9%83%A8%E7%BD%B2.md) and [standalone installation](readme/%E5%8D%95%E6%9C%BA%E5%AE%89%E8%A3%85.md) (Chinese).

**Rules.** Choose `local` for custom skill, artifact and starting character rules. Choose `base` for the original martial arts, skill insight and artifact settings. Both use the project's account, save and server implementations. The two rulesets use separate saves.

**Downloads and updates.** The first restore fetches most game resources from the official CDN and verifies their hashes. The kit includes missing or locally modified files in `resource-store/retained.zip`. To update an installation, keep its application ID and back up the signing directory printed after the build. It holds the Android signing key and, for online builds, the hot-update key. Keep that directory, server configuration and player data private.

## License

The project authors license their code under MIT. Original game assets and third-party components retain their respective licenses and terms. [Project license](LICENSE), [Node.js license][node-license], and [libc++ license][libcxx-license].

> [!WARNING]
> The game is not officially available in mainland China. The first resource restore requires access to the official game CDN, and the first build requires access to the upstream toolchain download sites. Follow applicable laws and the game's terms of service when accessing these downloads.
