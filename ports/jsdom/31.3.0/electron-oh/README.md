# Reproduction and validation

Run `bash build.sh --output /absolute/path/bundle` from this port. Python 3.12+, Node 24.20.0 and npm are used by CI; network access is required for integrity-locked registry inputs. The build extracts safe archives, applies both patch domains in order, converts ESM with esbuild 0.28.2, verifies every final file and creates a deterministic tgz. It contains no device runtime or signing material.

The same candidate was exercised on standalone Node 24.13.0, Electron-OH v34.8.6-release (Node 20.18.1), 37.2.0 (Node 22.17.0), and v40.0.1-release (Node 24.11.1). Each ran twice in distinct processes. The plan covers loading plus seven scenario groups: DOM/CSS/encoding, file/XML/source locations/HTTP, scripts/XHR/WebSocket/console, events/forms/SVG, cookies/storage/errors, VM/cleanup, and gzip/Zstandard HTTP responses. Assertions, actual values and Worker cleanup are in the archived reports. Generic host Node CI is separate from this device evidence.

Standalone Node uses the DevNode-OH 24.13.0 runtime under `--expose-gc --jitless` with the shared syscall fallback shim; exact runtime and shim fingerprints/source proof are in the delivery project. Electron renderer isolation remains enabled. The fixture HTTP server runs in a Worker to make synchronous XHR real without deadlocking the main process. The package does not claim browser rendering, optional Canvas integration, the full WPT suite, or unsupported Node clone-marking semantics for private Undici objects.

`python3 electron-oh/tools/release.py bind --bundle /path/bundle` binds the actual checkout. `verify` audits frozen bytes, current recipe and archived device reports. `host` installs the same candidate with ordinary npm ci and runs real host scenarios. `publish.sh` refuses publication without the repository/main push/workflow/environment checks and an explicit enable flag. New uploads and already-published candidates both validate final bytes and latest/electron-oh tags.

The release workflow is `.github/workflows/jsdom-electron-oh.yml`, environment `npm-publish`. Configure direct publish and independent dist-tag permissions for the package's Trusted Publisher. Initial publication may reuse authorized local npm authentication; that is recorded separately and does not prove a subsequent OIDC publish.

Ordinary host Node 20.18.1 cannot load this package because its V8 lacks global `Iterator`; CI checks that explicit unsupported boundary. Electron-OH 34 ships newer Chromium V8 and passed the real device scenarios. This is not a claim of general Node 20 support.
