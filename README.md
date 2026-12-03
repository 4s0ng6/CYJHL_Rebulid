# CYJHL_Rebuild Source Kit

This kit contains the source for the online and standalone editions of the game, Windows build scripts, and the resources that the official CDN cannot restore.

## Getting started

1. Download the source ZIP and its matching `.sha256` file from the [release for your version](https://github.com/4s0ng6/CYJHL_Rebulid/releases).
2. In PowerShell, run `Get-FileHash -Algorithm SHA256 -LiteralPath .\CYJHL-Source-2.4.0.zip`, using the name of the ZIP you downloaded. Compare the result with the first field in the checksum file.
3. Extract the entire ZIP on 64-bit Windows. Install Python 3.11 or later and Node.js 22 or later.
4. Double-click the script for your version in the extracted directory. Choose a ruleset and enter the game name, artifact name, and Android application ID when prompted. To choose the target interactively instead, run `python -B build.py`.

## Version-specific build scripts

Every new source release includes one `build-<version>.cmd` per source version. The exporter generates the scripts and the table below from the same version registry. Each script selects its own edition and accepts the shared builder's options.

<!-- build-scripts:start -->

| Source version | Windows build script | Output |
| --- | --- | --- |
| 2.4.0 (online) | [`build-2.4.0.cmd`](build-2.4.0.cmd) | Android APK, matching `-server.zip`, checksums, and server release metadata |
| 0.8.0 (standalone) | [`build-0.8.0.cmd`](build-0.8.0.cmd) | Android APK with an embedded local server and game resources, plus its checksum |

To preview an online build from PowerShell, run

```powershell
.\build-2.4.0.cmd --plan --rules base --server game.example.com
```

[node-license]: versions/0.8.0/android/licenses/NODE-LICENSE.txt
[libcxx-license]: versions/0.8.0/android/licenses/LIBCXX-LICENSE.txt

<!-- build-scripts:end -->

The [original source ZIP](https://github.com/4s0ng6/CYJHL_Rebulid/releases/tag/v2.4.0-source) predates these named scripts. With that ZIP, run `python -B build.py --version 2.4.0` for the online edition or `python -B build.py --version 0.8.0` for standalone.

The **game name** appears on the Android home screen and in the game page title. The **artifact name** sets the output filenames. The **application ID**, such as `org.example.jianghu`, identifies the app on Android.

For an online build, enter the domain or IP address that players will use. You can include a port, as in `game.example.com:8443`. The builder writes the same HTTPS address into the APK and the server's deployment template. When deploying, configure a TLS certificate that players' devices trust for that domain or IP, and set the initial administrator password on the server. [Online deployment guide](readme/%E8%81%94%E6%9C%BA%E9%83%A8%E7%BD%B2.md) and [standalone installation guide](readme/%E5%8D%95%E6%9C%BA%E5%AE%89%E8%A3%85.md) (both in Chinese).

## Choosing a ruleset

- **Custom rules** (`local`) enable the gameplay changes maintained for the selected version, including skill insight, artifact balancing, and character presets.
- **Base rules** (`base`) use the original configuration for martial arts, skill insight, and artifacts. New characters start with level-one basic skills and 100 equipment slots. The inn follows its event schedule, and players claim achievements through the original menu. Accounts, server selection, administration, saves, and gameplay without available upstream server formulas use the project's local implementations. Examples include cross-server scoring and the library rotation.

Each ruleset uses separate saves. In online builds, the client and server check that their content matches. Default Android application IDs differ by target and ruleset. To update an existing installation, reuse its application ID and signing keys.

## Command-line examples

```powershell
# Preview an online build without downloading resources or compiling
python -B build.py --plan --mode online --rules base --game-name "Jianghu" --artifact-name "Jianghu-Online" --application-id org.example.jianghu --server game.example.com

# Build a standalone APK with custom rules
python -B build.py --mode offline --rules local --game-name "My Jianghu" --artifact-name "Jianghu-Offline" --application-id org.example.jianghu.offline

# Restore and verify game resources before building
python -B build.py --restore-only

# Restore resources and check the selected source and ruleset
python -B build.py --check --mode online --rules base --server game.example.com
```

## Resource downloads

The kit pins CDN resource version `1790754750721`. With an empty cache, it downloads 3,151 shards (about 876 MiB) from the official game CDN. These restore 119,464 file paths and account for 82.1% of the shared resources by logical byte size. The builder verifies each shard and each restored file against the manifest.

The remaining 5,265 paths come from `resource-store/retained.zip`. This archive stores one copy of each distinct file that is missing from the pinned CDN version or has been modified locally. The manifest at `resource-store/manifest.json` records each path, its size, its SHA-256 digest, and its source. Version-specific configuration, scripts, and a small set of patches live alongside the code.

The builder caches restored files in `.source-kit/cache` for later builds. Set `BZ_SOURCE_CDN_CACHE` to reuse an existing shard cache when extracting the kit on another machine.

## Toolchains, output, and signing keys

The first build downloads a JDK and the Android SDK. Standalone builds also need native tools. To reuse a compatible Android toolchain, set `BZ_ANDROID_TOOLCHAIN` to its directory. Set `BZ_NODE_BIN` to select a Node.js executable.

The builder applies your choices in a temporary working copy and writes each build to a separate directory under `output/`. Use `--output-dir` to choose a different location.

On the first build for an application ID, the builder creates an Android signing key. Online builds also create a hot-update signing key. Back up the application directory printed at the end of the build. Later builds use its keys and increment its build number. Use `--state-dir` to choose the parent directory for this persistent state.

## License and upstream resources

The project authors' code is available under the MIT License. The original game assets and third-party components are subject to their respective owners' licenses and terms of service. [Project license](LICENSE), [Node.js license][node-license], and [libc++ license][libcxx-license].

> [!WARNING]
> The game is not officially available in mainland China. The first resource restore requires access to the official game CDN, and the first build requires access to the upstream toolchain download sites. Follow applicable laws and the game's terms of service when accessing these downloads.
