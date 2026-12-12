# @ohos-ports-electron/ffmpeg

Port of @ffmpeg-installer/ffmpeg 1.1.0. Exports `{path, version, url}`.

HarmonyOS arm64 includes FFmpeg 9.1, built from https://ffmpeg.org/releases/ffmpeg-9.1.tar.xz with the accompanying build recipe. FFmpeg remains LGPL-2.1-or-later; no GPL or nonfree options are enabled. Source archive SHA256: 1a4d394ae63d190a526cd052eb4415c156b5c5e2df37efab41a7de0b8fde2433.

For app sandbox execution, package the exact included binary as private HNP `ffmpeg.org/ffmpeg_9.1.0/bin/ffmpeg`. The exported path selects that installed executable after SHA256 verification. Without HNP, the bundled path is returned; the OS may reject sandbox execution. Host platforms retain upstream optional dependencies and path resolution.

Use asynchronous child_process.spawn on Electron-OH. Runtime compatibility and verification status are recorded in the contribution evidence; no successful device matrix is claimed by this README.
