# Recipe notes

Electron-only library. `files/` vendors the rebuilt dist plus package identity. Candidate is packed with Python tarfile (no npm needed in legacy CI). Peer electron is not bundled; the Electron-OH host provides it. Platform naming differs on Electron-OH 40 (`process.platform=ohos`); the CASE-02 assertion accepts both `ohos` and `openharmony`.
