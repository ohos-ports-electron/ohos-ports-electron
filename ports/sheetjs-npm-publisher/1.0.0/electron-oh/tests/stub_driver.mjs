#!/usr/bin/env node
/**
 * stub_driver.mjs — fetch 受控驱动
 *
 * 场景：被测对象 source/index.ts 的发布判定依赖两个外部 HTTPS 服务（SheetJS CDN
 * 版本列表 / npm registry 元数据）与一个 tgz 下载源。真实服务的版本状态不可控，
 * 无法稳定走进「CDN 高于 npm → 需要发布」或「外部接口异常」分支；本驱动在被测脚本
 * import 之前替换全局 fetch，用 fixture 数据提供受控的外部服务响应，让被测脚本的
 * 版本比较、下载、解包、打补丁、异常终止链路在确定输入下运行。
 *
 * 只替换「外部服务响应」这一观测面，不修改被测源码；tar/npm 子进程仍由被测脚本
 * 通过 child_process.execFile 真实调用。
 *
 * 环境变量：
 *   STUB_FIXTURE   fixture JSON 的绝对路径（结构见 fixtures/*.json）
 *   STUB_INDEX     被测脚本 source/index.ts 的绝对路径
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const fixturePath = process.env.STUB_FIXTURE;
const indexPath = process.env.STUB_INDEX;
if (!fixturePath) throw new Error('STUB_FIXTURE 未设置');
if (!indexPath) throw new Error('STUB_INDEX 未设置');

const fixture = JSON.parse(await fs.readFile(fixturePath, 'utf8'));
const fixtureDir = path.dirname(fixturePath);

let tgzBuffer = null;
if (fixture.tgzPath) {
  const resolved = path.isAbsolute(fixture.tgzPath)
    ? fixture.tgzPath
    : path.join(fixtureDir, fixture.tgzPath);
  tgzBuffer = await fs.readFile(resolved);
}

const httpErrors = fixture.httpErrors ?? {};
const cdnList = String(fixture.cdnList ?? '');
const npmJson = fixture.npmJson ?? {};

/** 构造最简 Response 兼容对象（被测脚本只用 ok/status/text/json/arrayBuffer） */
function fakeResponse({ ok, status, textBody = '', jsonBody = null, arrayBuffer }) {
  return {
    ok,
    status,
    async text() { return textBody; },
    async json() { return jsonBody ?? {}; },
    async arrayBuffer() { return arrayBuffer ?? new ArrayBuffer(0); },
  };
}

globalThis.fetch = async (url) => {
  const u = String(url);
  for (const [sub, status] of Object.entries(httpErrors)) {
    if (u.includes(sub)) {
      return fakeResponse({ ok: false, status: Number(status) });
    }
  }
  if (u.includes('/xlsx.lst')) {
    return fakeResponse({ ok: true, status: 200, textBody: cdnList });
  }
  if (u.includes('registry.npmjs.org')) {
    return fakeResponse({ ok: true, status: 200, jsonBody: npmJson });
  }
  if (u.includes('.tgz')) {
    if (!tgzBuffer) throw new Error(`stub: 未配置 tgz 内容: ${u}`);
    const ab = tgzBuffer.buffer.slice(tgzBuffer.byteOffset, tgzBuffer.byteOffset + tgzBuffer.byteLength);
    return fakeResponse({ ok: true, status: 200, arrayBuffer: ab });
  }
  throw new Error(`stub: 未预期的 URL ${u}`);
};

// 被测脚本为顶层 await 的 ESM；import 即执行。
await import(pathToFileURL(indexPath).href);
