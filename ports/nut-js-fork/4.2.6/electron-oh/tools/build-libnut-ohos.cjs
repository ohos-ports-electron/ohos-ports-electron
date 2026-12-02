#!/usr/bin/env node
'use strict';
/*
 * build/build-libnut-ohos.cjs
 *
 * 交叉编译 @nut-tree/libnut-ohos 原生模块（N-API .node）到鸿蒙 PC（aarch64-unknown-linux-ohos）。
 *
 * 用法：
 *   node build/build-libnut-ohos.cjs --host electron-oh   # → dist/lib/electron/libnut_ohos.node（链 libshim.a + HIDE_NAPI_AND_UV）
 *   node build/build-libnut-ohos.cjs --host node           # → dist/lib/node/libnut_ohos.node（无 shim，napi_* 由设备 Node 动态解析）
 *   node build/build-libnut-ohos.cjs                       # 仅做源码语法检查（clang -fsyntax-only）
 *
 * 环境（00-env.json 已探测）：
 *   DEVECO_SDK_HOME      → NDK（路径含空格：本脚本始终引号直调 clang.exe，不依赖 NDK 官方封装脚本）
 *   ELECTRON_NAPI_LIBRARY→ Electron-OH N-API 垫片（include + libshim.a）
 *
 * 链接期自签：-Wl,--code-sign（鸿蒙 PC dlopen 的 .so/.node 强制代码签名）。
 * 目标指令档位：armv8-a 基线（安全基线，见 pc-knowledge-base aarch64 档位篇）。
 */
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');

const WS = path.resolve(__dirname, '..');
const SRC = path.join(WS, 'source', 'providers', 'libnut-ohos', 'src', 'libnut_ohos.c');

function fail(msg) { console.error('build-libnut-ohos: ' + msg); process.exit(1); }

function envRequired(name) {
  const v = process.env[name];
  if (!v || !fs.existsSync(v)) fail(`缺少环境/路径: ${name}=${v || '(unset)'}`);
  return v;
}

function ndkPaths() {
  const sdk = envRequired('DEVECO_SDK_HOME');
  const ndk = path.join(sdk, 'default', 'openharmony', 'native');
  const clang = path.join(ndk, 'llvm', 'bin', 'clang.exe');
  if (!fs.existsSync(clang)) fail(`NDK clang 不存在: ${clang}`);
  return { ndk, clang };
}

function sysrootIncludes(ndk) {
  return [
    path.join(ndk, 'sysroot', 'usr', 'include'),
  ];
}

function run(cmd, args, cwd) {
  const r = cp.spawnSync(cmd, args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.error) fail(`${cmd} spawn: ${r.error.message}`);
  if (r.status !== 0) {
    console.error(r.stdout || '');
    console.error(r.stderr || '');
    fail(`${cmd} ${args.join(' ')} 退出码 ${r.status}`);
  }
  return (r.stdout || '') + (r.stderr || '');
}

function compile({ host }) {
  if (!fs.existsSync(SRC)) fail(`源码不存在: ${SRC}`);
  const { ndk, clang } = ndkPaths();
  const napiLib = envRequired('ELECTRON_NAPI_LIBRARY');
  const napiInclude = path.join(napiLib, 'include', 'electron_node', 'src');
  const shim = path.join(napiLib, 'lib', 'libshim.a');
  if (!fs.existsSync(napiInclude)) fail(`N-API 头目录不存在: ${napiInclude}`);

  const base = [
    '--target=aarch64-linux-ohos',
    `--sysroot=${path.join(ndk, 'sysroot')}`,
    '-D__MUSL__=1',
    '-march=armv8-a',
    '-std=c11',
    '-Wall',
    '-Wno-unused-parameter',
    '-fPIC',
  ];
  for (const inc of sysrootIncludes(ndk)) base.push('-I' + inc);
  base.push('-I' + napiInclude);

  if (host === 'electron-oh') {
    base.push('-DHIDE_NAPI_AND_UV', '-DNAPI_VERSION=8');
  }

  const outDir = path.join(WS, 'dist', 'lib', host);
  fs.mkdirSync(outDir, { recursive: true });
  const out = path.join(outDir, 'libnut_ohos.node');
  const args = [
    ...base,
    '-shared',
    SRC,
    '-o', out,
    '-Wl,--code-sign',
    '-lohinput', '-lpasteboard', '-ludmf', '-lnative_display_manager',
  ];
  if (host === 'electron-oh') {
    args.push(shim); // 必须排在目标文件之后（归档语义）
  }
  run(clang, args, WS);

  const hash = sha(out);
  console.log(JSON.stringify({ host, out, sha256: hash, size: fs.statSync(out).size, elf: checkElf(out) }, null, 2));
  return out;
}

function syntaxOnly() {
  const { ndk, clang } = ndkPaths();
  const napiLib = envRequired('ELECTRON_NAPI_LIBRARY');
  const napiInclude = path.join(napiLib, 'include', 'electron_node', 'src');
  const args = [
    '--target=aarch64-linux-ohos',
    `--sysroot=${path.join(ndk, 'sysroot')}`,
    '-D__MUSL__=1',
    '-march=armv8-a',
    '-std=c11',
    '-fsyntax-only',
  ];
  for (const inc of sysrootIncludes(ndk)) args.push('-I' + inc);
  args.push('-I' + napiInclude, SRC);
  run(clang, args, WS);
  console.log('libnut_ohos.c 语法检查通过');
}

function sha(p) { return require('node:crypto').createHash('sha256').update(fs.readFileSync(p)).digest('hex'); }

function checkElf(p) {
  const { ndk } = ndkPaths();
  const readelf = path.join(ndk, 'llvm', 'bin', 'llvm-readelf.exe');
  if (!fs.existsSync(readelf)) return 'llvm-readelf 缺失';
  const r = cp.spawnSync(readelf, ['-h', '-d', p], { encoding: 'utf8' });
  if (r.status !== 0) return 'readelf 失败';
  const text = r.stdout;
  const machine = /Machine:\s+(\S+)/.exec(text);
  const needed = [...text.matchAll(/\(NEEDED\).*\[([^\]]+)\]/g)].map(m => m[1]);
  return { machine: machine ? machine[1] : '?', needed };
}

const argv = process.argv.slice(2);
const hostIdx = argv.indexOf('--host');
const host = hostIdx >= 0 ? argv[hostIdx + 1] : null;
if (host === 'electron-oh' || host === 'node') {
  compile({ host });
} else if (host === 'default' || host === null) {
  syntaxOnly();
} else {
  fail(`未知宿主: ${host}（支持 electron-oh / node）`);
}
