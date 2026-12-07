#!/usr/bin/env node
'use strict';
/*---------------------------------------------------------------------------------------------
 * Cross-compile the patched native-keymap addon for both HarmonyOS PC hosts.
 *   node build-addon.cjs --source <patched package root> --out <dir> [--electron-napi <dir>]
 *
 * Inputs
 *   --source        package root of the patched baseline (patchs/0001 applied): the three src cc files
 *   --electron-napi Electron-OH napi library directory (include/electron_node/src + lib/libshim.a),
 *                   default $ELECTRON_NAPI_LIBRARY or the ohpt-agent runtime cache
 *   DEVECO_SDK_HOME DevEco SDK (default/openharmony/native = OHOS NDK clang + sysroot)
 *
 * Outputs (under --out)
 *   node/keymapping.node      device-node ABI: napi_ symbols stay UND and are resolved by the host node
 *   electron/keymapping.node  Electron-OH ABI: libshim.a + HIDE_NAPI_AND_UV, no napi or uv UND symbols
 *   native-manifest.json      source/toolchain/flag/output hashes and ELF dependency facts
 *--------------------------------------------------------------------------------------------*/
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const argv = process.argv.slice(2);
const arg = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null; };
const must = (cond, msg) => { if (!cond) throw new Error('[build-addon] ' + msg); };
const sha256 = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');

const source = path.resolve(arg('--source') || '');
const out = path.resolve(arg('--out') || '');
must(source && fs.existsSync(path.join(source, 'src', 'keyboard_ohos.cc')), '--source must point at the patched package root (src/keyboard_ohos.cc missing)');
must(out, '--out is required');
const sdk = process.env.DEVECO_SDK_HOME;
must(sdk && fs.existsSync(sdk), 'DEVECO_SDK_HOME is not set or missing');
const ndk = path.join(sdk, 'default', 'openharmony', 'native');
const host = process.platform === 'win32' ? '.exe' : '';
const clangxx = path.join(ndk, 'llvm', 'bin', 'clang++' + host);
const llvmReadelf = path.join(ndk, 'llvm', 'bin', 'llvm-readelf' + host);
const llvmNm = path.join(ndk, 'llvm', 'bin', 'llvm-nm' + host);
const sysroot = path.join(ndk, 'sysroot');
for (const p of [clangxx, llvmReadelf, sysroot]) must(fs.existsSync(p), 'NDK file missing: ' + p);

const napiLib = path.resolve(arg('--electron-napi') || process.env.ELECTRON_NAPI_LIBRARY ||
  'C:/Users/HW/.ohos-agent-pc-adapter/runtime/electron-oh/37.2.0/headers/electron-napi-library');
const napiInclude = path.join(napiLib, 'include', 'electron_node', 'src');
const shim = path.join(napiLib, 'lib', 'libshim.a');
must(fs.existsSync(path.join(napiInclude, 'node_api.h')), 'napi headers missing: ' + napiInclude);
must(fs.existsSync(shim), 'libshim.a missing: ' + shim);

const sources = ['src/string_conversion.cc', 'src/keymapping.cc', 'src/keyboard_ohos.cc']
  .map((rel) => path.join(source, rel));
for (const s of sources) must(fs.existsSync(s), 'source missing: ' + s);

const common = [
  '--target=aarch64-linux-ohos',
  '--sysroot=' + sysroot,
  '-D__MUSL__',
  '-DNAPI_VERSION=8',
  '-DNODE_GYP_MODULE_NAME=keymapping',
  '-O2',
  '-fstack-protector-strong',
  '-std=c++17',
  '-fPIC',
  '-shared',
  // NAPI_ASSERT embeds __FILE__ in its error messages; map the build directory to a fixed prefix so
  // builds from different directories produce identical bytes
  '-ffile-prefix-map=' + source + '=native-keymap',
  '-I' + napiInclude,
  '-I' + path.join(sysroot, 'usr/include'),
];

function run(exe, args, note) {
  const r = spawnSync(exe, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.stdout) process.stdout.write(r.stdout);
  if (r.stderr) process.stderr.write(r.stderr);
  must(!(r.error || r.status !== 0), note + ' failed: ' + (r.error ? r.error.message : 'exit ' + r.status));
  return r.stdout;
}
function compile(label, rel, extra) {
  const file = path.join(out, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const args = common.concat(extra, sources, ['-o', file, '-lc++_shared']);
  console.log('[build-addon] ' + label + ' -> ' + path.relative(process.cwd(), file));
  run(clangxx, args, label);
  must(fs.existsSync(file), label + ' output missing');
  return file;
}
function elfFacts(file) {
  const readelf = run(llvmReadelf, ['-d', '-h', file], 'llvm-readelf');
  const nm = run(llvmNm, ['-D', '--undefined-only', file], 'llvm-nm');
  const undef = nm.split(/\r?\n/).map((l) => l.trim().split(' ').pop()).filter(Boolean);
  const napiUndef = undef.filter((s) => /^napi_/.test(s));
  return {
    sha256: sha256(file),
    bytes: fs.statSync(file).size,
    needed: readelf.split(/\r?\n/).filter((l) => /\(NEEDED\)/.test(l)).map((l) => l.replace(/.*\[(.*)\].*/, '$1')),
    soname: (readelf.match(/\(SONAME\).*\[(.*)\]/) || [])[1] || null,
    machine: (readelf.match(/Machine:\s+(.*)/) || [])[1] || null,
    undefinedSymbols: undef.length,
    undefinedNapi: napiUndef.length,
    undefinedNapiSample: napiUndef.slice(0, 5),
    undefinedV8OrNodeCpp: undef.filter((s) => /^_ZN2v8|^_ZN4node/.test(s)).length,
    exportsRegisterModuleV1: /napi_register_module_v1/.test(run(llvmNm, ['-D', '--defined-only', file], 'llvm-nm')),
  };
}

const nodeFile = compile('device-node ABI', 'node/keymapping.node', ['-Wl,--code-sign']);
const electronFile = compile('Electron-OH ABI', 'electron/keymapping.node', ['-DHIDE_NAPI_AND_UV', '-Wl,--code-sign', shim]);

const manifest = {
  schemaVersion: 1,
  module: 'keymapping',
  builtAt: new Date().toISOString(),
  source: Object.fromEntries(['src/string_conversion.cc', 'src/keymapping.cc', 'src/keyboard_ohos.cc', 'src/keymapping.h', 'src/common.h', 'deps/chromium/keyboard_codes.h']
    .map((rel) => [rel, sha256(path.join(source, rel))])),
  toolchain: {
    clangxx: run(clangxx, ['--version'], 'clang++ --version').split(/\r?\n/)[0],
    target: 'aarch64-linux-ohos',
    sysroot,
    napiLibrary: { directory: napiLib, nodeApiHeader: sha256(path.join(napiInclude, 'node_api.h')), libshim: sha256(shim) },
  },
  flags: { common, deviceNodeExtra: ['-Wl,--code-sign'], electronExtra: ['-DHIDE_NAPI_AND_UV', '-Wl,--code-sign', 'libshim.a'], link: ['-lc++_shared'] },
  outputs: {
    'node/keymapping.node': elfFacts(nodeFile),
    'electron/keymapping.node': elfFacts(electronFile),
  },
};
fs.writeFileSync(path.join(out, 'native-manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log('[build-addon] done: ' + path.join(out, 'native-manifest.json'));
