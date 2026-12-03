# CYJHL_Rebuild Source Kit

Use 64-bit Windows with Python 3.11+ and Node.js 22+. Work from the repository root or extract the complete source ZIP. For a release download, compare `Get-FileHash .\CYJHL-Source-*.zip -Algorithm SHA256` with the matching `.sha256` file. [Releases](https://github.com/4s0ng6/CYJHL_Rebulid/releases)

## Build

Each new source release includes one Windows build script per version, listed below. Double-click your script and enter the ruleset, game display name, output filename and Android application ID. Builds and checksums go in `output/`. Run `python -B build.py --help` for command-line options.

<!-- build-scripts:start -->

| Version | Windows build script | Output |
| --- | --- | --- |
| 2.4.0 (online) | [`build-2.4.0.cmd`](build-2.4.0.cmd) | APK and matching server ZIP |
| 0.8.0 (standalone) | [`build-0.8.0.cmd`](build-0.8.0.cmd) | APK with embedded server and game assets |

Preview the online settings in PowerShell before downloading or building.

```powershell
.\build-2.4.0.cmd --plan --rules base --server game.example.com
```

[node-license]: versions/0.8.0/android/licenses/NODE-LICENSE.txt
[libcxx-license]: versions/0.8.0/android/licenses/LIBCXX-LICENSE.txt

<!-- build-scripts:end -->

The original [v2.4.0-source ZIP](https://github.com/4s0ng6/CYJHL_Rebulid/releases/tag/v2.4.0-source) uses `python -B build.py --version 2.4.0` for online or `python -B build.py --version 0.8.0` for standalone.

**Online deployment.** Enter the domain or IP players will use, including the port if needed. The APK and server template use the same HTTPS address. Install a trusted TLS certificate for that address and set an administrator password on the server. [Online deployment](readme/%E8%81%94%E6%9C%BA%E9%83%A8%E7%BD%B2.md) and [standalone installation](readme/%E5%8D%95%E6%9C%BA%E5%AE%89%E8%A3%85.md) (Chinese).

**Rules.** Choose `local` for custom skill, artifact and starting character rules. Choose `base` for the original martial arts, skill insight and artifact settings. Both use the project's account, save and server implementations. The two rulesets use separate saves.

**Downloads and updates.** The first restore fetches most game resources from the official CDN and verifies their hashes. The kit includes missing or locally modified files in `resource-store/retained.zip`. To update an installation, keep its application ID and back up the signing directory printed after the build. It holds the Android signing key and, for online builds, the hot-update key.

## License

The project authors license their code under MIT. Original game assets and third-party components retain their respective licenses and terms. [Project license](LICENSE), [Node.js license][node-license], and [libc++ license][libcxx-license].

> [!WARNING]
> The game is not officially available in mainland China. The first resource restore requires access to the official game CDN, and the first build requires access to the upstream toolchain download sites. Follow applicable laws and the game's terms of service when accessing these downloads.
