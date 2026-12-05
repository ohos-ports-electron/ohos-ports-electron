# Electron-OH screenshots

Adaptation of electron-screenshots 0.6.2 (MIT), including the patched react-screenshots 0.6.1 editor (MIT).

The full API requires Electron. Standalone Node supports helper modules only; loading the main API requires Electron.

The host HAP must package native/screenshots_capture.node as a signed native library and declare screen capture, clipboard and topmost permissions. Electron-OH must provide requestSystemPermission and compatible BrowserView, custom protocol, clipboard and save dialog implementations. Other platforms retain the optional node-screenshots backend.

Device compatibility is established only by reports bound to this exact archive. Release evidence and supported runtime conditions are maintained in the contribution repository.
