#!/usr/bin/env node
"use strict";

// jsdom@31.1.0 核心场景用例执行器（宿主 Node 自证）。
//
// 被测对象：纯 JS Node 库 jsdom，通过公开入口 lib/api.js（发布包中即 require("jsdom")）加载。
// 本文件用真实使用链路驱动 jsdom，逐条输出 CASE-0N PASS|FAIL|SKIP，并写出唯一一行 RUN_EXIT_CODE。
// 运行方式见 .ohos-adaptation-pc/core-scenario-cases.json 的 run 字段。
//
// 环境变量：
//   JSDOM_ENTRY  覆盖被测入口。默认 "source/lib/api.js"（相对工作区）；设备侧阶段 3 可设为
//                "jsdom"（裸包名，按本文件所在目录向上解析 node_modules）或运行时绝对路径。

const fs = require("node:fs");
const path = require("node:path");
const { Worker } = require("node:worker_threads");
const { isDeepStrictEqual } = require("node:util");
const { pathToFileURL } = require("node:url");

const WORKSPACE = path.resolve(__dirname, "..", "..");
const FIXTURES = path.join(__dirname, "fixtures");
const ALL_CASES = ["CASE-01", "CASE-02", "CASE-03", "CASE-04", "CASE-05", "CASE-06"];

const logLines = [];
function emit(line = "") {
  logLines.push(line);
  process.stdout.write(`${line}\n`);
}

function render(value) {
  if (typeof value === "string") return JSON.stringify(value);
  if (value === undefined) return "undefined";
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function parseArgs(argv) {
  const parsed = { cases: [], log: "", out: "" };
  let index = 0;
  while (index < argv.length) {
    const flag = argv[index];
    if (flag === "--case") {
      index++;
      while (index < argv.length && !argv[index].startsWith("--")) {
        parsed.cases.push(argv[index]);
        index++;
      }
      continue;
    }
    if (flag === "--log") {
      parsed.log = argv[index + 1] || "";
      index += 2;
      continue;
    }
    if (flag === "--out") {
      parsed.out = argv[index + 1] || "";
      index += 2;
      continue;
    }
    throw new Error(`未知参数: ${flag}`);
  }

  if (!parsed.cases.length) throw new Error("必须通过 --case 显式选择至少一条 CASE");
  const unknown = parsed.cases.filter(id => !ALL_CASES.includes(id));
  if (unknown.length) throw new Error(`未知 CASE: ${unknown.join(", ")}`);
  if (new Set(parsed.cases).size !== parsed.cases.length) throw new Error("--case 不允许重复选择同一 CASE");
  return parsed;
}

function loadJsdom() {
  const configured = process.env.JSDOM_ENTRY || "source/lib/api.js";
  const isPathLike = configured.includes("/") || configured.includes(path.sep) || configured.startsWith(".");
  const entry = isPathLike ? path.resolve(WORKSPACE, configured) : configured;
  // eslint-disable-next-line import/no-dynamic-require
  const mod = require(entry);
  return { mod, entry: isPathLike ? entry : require.resolve(entry) };
}

// ---------------------------------------------------------------- 服务夹具

let serverHandle = null;

function startFixtureServer() {
  return new Promise((resolve, reject) => {
    const hits = [];
    const worker = new Worker(path.join(__dirname, "http-fixture-server.cjs"));
    const timer = setTimeout(() => {
      worker.terminate();
      reject(new Error("夹具服务启动超时（10s）"));
    }, 10000);
    const settle = fn => value => {
      clearTimeout(timer);
      fn(value);
    };
    worker.on("message", message => {
      if (message.type === "ready") {
        settle(resolve)({
          base: `http://127.0.0.1:${message.port}`,
          wsURL: `ws://127.0.0.1:${message.port}/socket`,
          hits,
          async close() {
            await worker.terminate();
          }
        });
      } else if (message.type === "hit") {
        hits.push({ url: message.url, ua: message.ua, upgrade: Boolean(message.upgrade) });
      } else if (message.type === "error") {
        worker.terminate();
        settle(reject)(new Error(`夹具服务错误: ${message.message}`));
      }
    });
    worker.on("error", settle(reject));
  });
}

async function ensureServer() {
  if (!serverHandle) serverHandle = await startFixtureServer();
  return serverHandle;
}

function waitFor(predicate, label, timeout = 4000, interval = 20) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const tick = () => {
      let value;
      try {
        value = predicate();
      } catch (error) {
        reject(error);
        return;
      }
      if (value) {
        resolve(value);
        return;
      }
      if (Date.now() - start > timeout) {
        reject(new Error(`等待超时：${label}`));
        return;
      }
      setTimeout(tick, interval);
    };
    tick();
  });
}

function waitForEvent(target, type, label, timeout = 8000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      target.removeEventListener(type, handler);
      reject(new Error(`等待事件超时：${label}`));
    }, timeout);
    function handler(event) {
      clearTimeout(timer);
      target.removeEventListener(type, handler);
      resolve(event);
    }
    target.addEventListener(type, handler);
  });
}

// ---------------------------------------------------------------- 判定记录

function createCase(id) {
  const failures = [];
  let passed = 0;
  let total = 0;
  let currentStep = 0;

  const ctx = {
    id,
    step(number, text) {
      currentStep = number;
      emit(`\n[${id}] Step ${number}: ${text}`);
    },
    ok(label, fn) {
      total++;
      try {
        const value = fn();
        if (value === false) {
          failures.push(`step ${currentStep}: ${label}`);
          emit(`  ✗ ${label} (判定返回 false)`);
          return;
        }
        passed++;
        emit(`  ✓ ${label}`);
      } catch (error) {
        const detail = `${error && error.constructor ? error.constructor.name : "Error"}: ${error && error.message ? error.message : error}`;
        failures.push(`step ${currentStep}: ${label} (抛出 ${detail})`);
        emit(`  ✗ ${label} (抛出 ${detail})`);
      }
    },
    eq(label, actual, expected) {
      total++;
      if (isDeepStrictEqual(actual, expected)) {
        passed++;
        emit(`  ✓ ${label} = ${render(actual)}`);
        return;
      }
      const detail = `step ${currentStep}: ${label} 期望 ${render(expected)}，实际 ${render(actual)}`;
      failures.push(detail);
      emit(`  ✗ ${detail}`);
    },
    throws(label, fn, expectedName, messagePart) {
      total++;
      let thrown = null;
      try {
        fn();
      } catch (error) {
        thrown = error;
      }
      if (!thrown) {
        const detail = `step ${currentStep}: ${label} 期望抛出 ${expectedName}，实际未抛出`;
        failures.push(detail);
        emit(`  ✗ ${detail}`);
        return;
      }
      const name = thrown.name || (thrown.constructor && thrown.constructor.name) || "";
      const ctorName = thrown.constructor && thrown.constructor.name ? thrown.constructor.name : "";
      const nameOk = !expectedName || name === expectedName || ctorName === expectedName;
      const messageOk = !messagePart || String(thrown.message || "").includes(messagePart);
      if (nameOk && messageOk) {
        passed++;
        emit(`  ✓ ${label} (抛出 ${name}: ${thrown.message})`);
        return;
      }
      const detail =
        `step ${currentStep}: ${label} 期望 ${expectedName}${messagePart ? ` 且消息含 ${JSON.stringify(messagePart)}` : ""}，` +
        `实际 ${name}: ${thrown.message}`;
      failures.push(detail);
      emit(`  ✗ ${detail}`);
    },
    fail(label) {
      total++;
      failures.push(`step ${currentStep}: ${label}`);
      emit(`  ✗ ${label}`);
    },
    get failures() {
      return failures;
    }
  };

  function finish() {
    if (failures.length) {
      for (const failure of failures) emit(`  - ${failure}`);
      emit(`${id} FAIL ${failures.length}/${total} 项判定未通过`);
      return "FAIL";
    }
    emit(`${id} PASS (${passed}/${total} checks)`);
    return "PASS";
  }

  return { ctx, finish };
}

// ---------------------------------------------------------------- CASE-01

// CASE-01 用户任务：把一段 HTML（或原始字节）交给 jsdom，得到可查询、可改写、可再次序列化的文档。
async function case01(ctx) {
  const { JSDOM } = requireEnsuredEntry();

  // Step 1: 用 HTML 字符串构建文档并查询关键要素。
  ctx.step(1, "new JSDOM('<!DOCTYPE html><p>Hello world</p>') 构建文档并读取查询结果");
  {
    const dom = new JSDOM(`<!DOCTYPE html><p>Hello world</p>`);
    const { document } = dom.window;
    ctx.eq("document.querySelector('p').textContent", document.querySelector("p").textContent, "Hello world");
    ctx.eq("document.contentType", document.contentType, "text/html");
    ctx.eq("document.documentElement.localName（隐式 html 标签）", document.documentElement.localName, "html");
    ctx.eq("document.body.localName（隐式 body 标签）", document.body.localName, "body");
    dom.window.close();
  }

  // Step 2: 对列表文档执行选择器、标签名与 XPath 查询。
  ctx.step(2, "对 <ul><li class=item> 文档执行 querySelectorAll / getElementsByTagName / document.evaluate");
  {
    const { window } = new JSDOM(`<ul><li class="item">a</li><li class="item">b</li></ul>`);
    const { document } = window;
    ctx.eq("querySelectorAll('.item').length", document.querySelectorAll(".item").length, 2);
    ctx.eq("getElementsByTagName('li').length", document.getElementsByTagName("li").length, 2);
    const snapshot = document.evaluate(
      "//li",
      document,
      null,
      window.XPathResult.ORDERED_NODE_SNAPSHOT_TYPE,
      null
    );
    ctx.eq("XPath //li 的 snapshotLength", snapshot.snapshotLength, 2);
    ctx.eq("XPath 第一个节点文本", snapshot.snapshotItem(0).textContent, "a");
    window.close();
  }

  // Step 3: 改写 DOM 并做 innerHTML/outerHTML 与整文档序列化。
  ctx.step(3, "写入 div.innerHTML、appendChild(hr)，再用 JSDOM#serialize 输出整文档");
  {
    const dom = new JSDOM(`<body><div id="box"></div></body>`);
    const div = dom.window.document.getElementById("box");
    div.innerHTML = "<b>x</b>";
    ctx.eq("div.firstChild.nodeName", div.firstChild.nodeName, "B");
    ctx.eq("div.innerHTML", div.innerHTML, "<b>x</b>");
    const before = div.children.length;
    div.appendChild(dom.window.document.createElement("hr"));
    ctx.eq("appendChild 后 children.length 增量", div.children.length - before, 1);
    ctx.eq("div.outerHTML", div.outerHTML, `<div id="box"><b>x</b><hr></div>`);

    const serialized = new JSDOM(`<!DOCTYPE html>hello`).serialize();
    ctx.eq(
      "new JSDOM('<!DOCTYPE html>hello').serialize()",
      serialized,
      "<!DOCTYPE html><html><head></head><body>hello</body></html>"
    );
    dom.window.close();
  }

  // Step 4: 读取计算样式与媒体查询结果。
  ctx.step(4, "对 <div style=\"color:red\"> 读取 getComputedStyle 并求值 matchMedia");
  {
    const { window } = new JSDOM(`<div style="color:red"></div>`);
    const style = window.getComputedStyle(window.document.querySelector("div"));
    ctx.eq("getComputedStyle(div).color", style.color, "rgb(255, 0, 0)");
    ctx.eq("getComputedStyle(div).display（UA 默认样式表）", style.display, "block");
    ctx.eq("matchMedia('(min-width: 0px)').matches", window.matchMedia("(min-width: 0px)").matches, true);
    ctx.eq(
      "matchMedia('(min-width: 99999px)').matches",
      window.matchMedia("(min-width: 99999px)").matches,
      false
    );
    window.close();
  }

  // Step 5: 用 JSDOM.fragment 解析片段并核对跨调用共享 ownerDocument。
  ctx.step(5, "JSDOM.fragment 解析两段 HTML，核对子节点数、查询结果与共享 ownerDocument");
  {
    const fragment = JSDOM.fragment(`<p>Hello</p><p><strong>Hi!</strong>`);
    ctx.eq("fragment.childNodes.length", fragment.childNodes.length, 2);
    ctx.eq("fragment.querySelector('strong').textContent", fragment.querySelector("strong").textContent, "Hi!");
    ctx.eq("fragment.firstChild.outerHTML", fragment.firstChild.outerHTML, "<p>Hello</p>");
    const second = JSDOM.fragment(`<span>other</span>`);
    ctx.ok("两次 fragment() 共享同一 ownerDocument", () => fragment.ownerDocument === second.ownerDocument);
  }

  // Step 6: 传入原始字节，核对编码嗅探与 BOM 处理。
  ctx.step(6, "传入带 UTF-8 BOM 的字节与含 <meta charset=windows-1252> 的字节，核对 characterSet");
  {
    const bomBytes = Buffer.concat([
      Buffer.from([0xef, 0xbb, 0xbf]),
      Buffer.from(`<meta charset="windows-1252"><p>héllo</p>`, "utf8")
    ]);
    const bomDom = new JSDOM(new Uint8Array(bomBytes));
    ctx.eq("BOM 优先于 meta 的 characterSet", bomDom.window.document.characterSet, "UTF-8");
    ctx.eq("BOM 文档段落文本（BOM 已剥离）", bomDom.window.document.querySelector("p").textContent, "héllo");
    ctx.ok("document.body.textContent 不含 U+FEFF", () => !bomDom.window.document.body.textContent.includes("\uFEFF"));

    const legacyBytes = Buffer.from(`<meta charset="windows-1252"><p>café</p>`, "latin1");
    const legacyDom = new JSDOM(new Uint8Array(legacyBytes));
    ctx.eq("meta charset 嗅探结果", legacyDom.window.document.characterSet, "windows-1252");
    ctx.eq("windows-1252 文档段落文本", legacyDom.window.document.querySelector("p").textContent, "café");
    bomDom.window.close();
    legacyDom.window.close();
  }

  // Step 7: 非法构造参数必须按契约抛错，不能静默降级。
  ctx.step(7, "用 text/plain contentType 与不可解析 url 构造 JSDOM，核对抛出的错误类型");
  ctx.throws(
    "contentType:'text/plain' 抛 RangeError",
    () => new JSDOM("", { contentType: "text/plain" }),
    "RangeError"
  );
  ctx.throws(
    "url:'not a url' 抛 TypeError",
    () => new JSDOM("", { url: "not a url" }),
    "TypeError"
  );
}

// ---------------------------------------------------------------- CASE-02

// CASE-02 用户任务：把本地 HTML/XHTML 文件与远程页面读入为可查询文档，并能回查节点在源码中的位置。
async function case02(ctx) {
  const { JSDOM } = requireEnsuredEntry();
  const server = await ensureServer();
  const htmlPath = path.join(FIXTURES, "local-page.html");
  const xhtmlPath = path.join(FIXTURES, "sample.xhtml");

  // Step 1: 确认夹具文件可用（本地读取场景的输入）。
  ctx.step(1, "检查 fixtures 下 local-page.html 与 sample.xhtml 存在且可读");
  ctx.ok("local-page.html 存在", () => fs.statSync(htmlPath).isFile());
  ctx.ok("sample.xhtml 存在", () => fs.statSync(xhtmlPath).isFile());

  // Step 2: 从本地 HTML 文件构建文档。
  ctx.step(2, "await JSDOM.fromFile(local-page.html)，读取标题文本与 file:// 绝对 URL");
  {
    const dom = await JSDOM.fromFile(htmlPath);
    ctx.eq("document.getElementById('title').textContent", dom.window.document.getElementById("title").textContent, "本地内容");
    ctx.eq("document.querySelector('p').textContent", dom.window.document.querySelector("p").textContent, "Hello file");
    ctx.eq("window.location.href", dom.window.location.href, pathToFileURL(path.resolve(htmlPath)).href);
    ctx.ok("location.protocol 为 file:", () => dom.window.location.protocol === "file:");
    ctx.eq("document.contentType（.html 默认）", dom.window.document.contentType, "text/html");
    dom.window.close();
  }

  // Step 3: 从 .xhtml 文件构建文档，内容类型应为 XML。
  ctx.step(3, "await JSDOM.fromFile(sample.xhtml)，核对 contentType 与 XML 文档查询");
  {
    const dom = await JSDOM.fromFile(xhtmlPath);
    ctx.eq("document.contentType（.xhtml 默认）", dom.window.document.contentType, "application/xhtml+xml");
    ctx.eq("document.querySelector('p').textContent", dom.window.document.querySelector("p").textContent, "xml body");
    dom.window.close();
  }

  // Step 4: 用字符串构造 XML 文档，并验证 XML 不支持节点位置。
  ctx.step(4, "new JSDOM(xml, {contentType:'application/xhtml+xml'})，并尝试叠加 includeNodeLocations");
  {
    const dom = new JSDOM(`<root><a/></root>`, { contentType: "application/xhtml+xml" });
    ctx.eq("document.contentType", dom.window.document.contentType, "application/xhtml+xml");
    ctx.ok("querySelector('a') 命中 XML 元素", () => dom.window.document.querySelector("a") !== null);
    dom.window.close();

    ctx.throws(
      "XML contentType 叠加 includeNodeLocations:true 抛 TypeError",
      () => new JSDOM(`<root/>`, { contentType: "text/xml", includeNodeLocations: true }),
      "TypeError"
    );
  }

  // Step 5: 开启 includeNodeLocations 后回查源码位置；未开启时必须抛错。
  ctx.step(5, "对 includeNodeLocations:true 的文档调用 nodeLocation(p)，并对未开启的实例核对报错");
  {
    const dom = new JSDOM(`<p>Hello\n <img src="foo.jpg">\n</p>`, { includeNodeLocations: true });
    const p = dom.window.document.querySelector("p");
    const location = dom.nodeLocation(p);
    ctx.eq("nodeLocation(p).startOffset", location.startOffset, 0);
    ctx.eq("nodeLocation(p).startTag.startOffset", location.startTag.startOffset, 0);
    ctx.ok("nodeLocation(p).endOffset 大于 startOffset", () => location.endOffset > location.startOffset);
    ctx.eq("nodeLocation(document.body)（隐式节点）", dom.nodeLocation(dom.window.document.body), null);
    dom.window.close();

    ctx.throws(
      "未开启 includeNodeLocations 时 nodeLocation 抛 Error",
      () => {
        const plain = new JSDOM(`<p>x</p>`);
        try {
          plain.nodeLocation(plain.window.document.querySelector("p"));
        } finally {
          plain.window.close();
        }
      },
      "Error",
      "Location information was not saved"
    );
  }

  // Step 6: 从 URL 构建文档，跟随 302 重定向。
  ctx.step(6, `await JSDOM.fromURL('${server.base}/redirect')，核对最终 URL 与内容`);
  {
    const dom = await JSDOM.fromURL(`${server.base}/redirect`);
    ctx.eq("document.URL 等于最终响应 URL", dom.window.document.URL, `${server.base}/page`);
    ctx.eq("document.getElementById('target').textContent", dom.window.document.getElementById("target").textContent, "page");
    ctx.eq("document.contentType", dom.window.document.contentType, "text/html");
    dom.window.close();
  }

  // Step 7: 非 2xx 响应必须 reject 且消息带状态码。
  ctx.step(7, `await JSDOM.fromURL('${server.base}/missing')，核对 reject 消息`);
  {
    let error = null;
    try {
      await JSDOM.fromURL(`${server.base}/missing`);
    } catch (caught) {
      error = caught;
    }
    ctx.ok("fromURL 对 404 返回 reject", () => error !== null);
    ctx.ok(
      "reject 消息含 'Resource was not loaded. Status: 404'",
      () => error !== null && String(error.message).includes("Resource was not loaded. Status: 404")
    );
  }
}

// ---------------------------------------------------------------- CASE-03

// CASE-03 用户任务：在解析出的页面里执行脚本、加载外部资源、发起 XHR/WebSocket，并从控制台观察失败。
async function case03(ctx) {
  const { JSDOM, VirtualConsole, requestInterceptor } = requireEnsuredEntry();
  const server = await ensureServer();
  const inlineHTML = `<body><div id="content"></div><script>document.getElementById("content").append(document.createElement("hr"));</script></body>`;

  // Step 1: 默认不执行内联脚本，开启 runScripts 后才执行。
  ctx.step(1, "分别以默认配置与 runScripts:'dangerously' 构造同一段内联脚本页面");
  {
    const off = new JSDOM(inlineHTML);
    ctx.eq("默认配置下 #content.children.length", off.window.document.getElementById("content").children.length, 0);
    off.window.close();

    const on = new JSDOM(inlineHTML, { runScripts: "dangerously" });
    ctx.eq("runScripts:'dangerously' 下 #content.children.length", on.window.document.getElementById("content").children.length, 1);
    ctx.eq("脚本插入的元素标签", on.window.document.getElementById("content").children[0].localName, "hr");
    on.window.close();
  }

  // Step 2: 外部脚本在 resources:'usable' + runScripts:'dangerously' 时加载并执行。
  ctx.step(2, "让页面通过 <script src> 加载 /external.js，核对脚本写入的全局与 DOM 属性");
  {
    const withResources = new JSDOM(`<body><script src="/external.js"></script></body>`, {
      url: `${server.base}/page`,
      runScripts: "dangerously",
      resources: "usable"
    });
    await waitForEvent(withResources.window, "load", "外部脚本页面 load");
    ctx.eq("window.externalReady", withResources.window.externalReady, 42);
    ctx.eq("document.body data-ext", withResources.window.document.body.getAttribute("data-ext"), "yes");
    withResources.window.close();

    const withoutResources = new JSDOM(`<body><script src="/external.js"></script></body>`, {
      url: `${server.base}/page`,
      runScripts: "dangerously"
    });
    await new Promise(resolve => setTimeout(resolve, 150));
    ctx.eq("未开启 resources 时 window.externalReady", withoutResources.window.externalReady, undefined);
    withoutResources.window.close();
  }

  // Step 3: 子资源（样式表/iframe）自动加载；未开启 resources 时不发起请求。
  ctx.step(3, "分别以默认配置与 resources:'usable' 加载样式表与 iframe，核对请求与服务端命中");
  {
    const beforeDefault = server.hits.length;
    const off = new JSDOM(`<iframe src="/page"></iframe><link rel="stylesheet" href="/style.css">`, {
      url: `${server.base}/host`
    });
    await new Promise(resolve => setTimeout(resolve, 300));
    const defaultHits = server.hits.slice(beforeDefault);
    ctx.eq("默认配置下页面子资源请求数", defaultHits.length, 0);
    ctx.eq("默认配置下 styleSheets.length", off.window.document.styleSheets.length, 0);
    ctx.eq(
      "默认配置下 iframe 内没有目标内容",
      off.window.document.querySelector("iframe").contentDocument?.getElementById("target") ?? null,
      null
    );
    off.window.close();

    const on = new JSDOM(`<iframe src="/page"></iframe><link rel="stylesheet" href="/style.css">`, {
      url: `${server.base}/host`,
      resources: "usable"
    });
    await waitForEvent(on.window, "load", "子资源页面 load");
    ctx.eq("resources:'usable' 下 styleSheets.length", on.window.document.styleSheets.length, 1);
    ctx.eq(
      "iframe 内容文档中的 #target 文本",
      on.window.document.querySelector("iframe").contentDocument?.getElementById("target")?.textContent ?? null,
      "page"
    );
    on.window.close();
  }

  // Step 4: 请求拦截替换脚本内容；自定义 UA 同时反映到请求头与 navigator.userAgent。
  ctx.step(4, "用 requestInterceptor 合成脚本响应，并用 resources.userAgent 观察真实请求头");
  {
    const intercepted = [];
    const dom = new JSDOM(`<body><script src="https://example.com/some-specific-script.js"></script></body>`, {
      url: "https://example.com/",
      runScripts: "dangerously",
      resources: {
        userAgent: "Mellblomenator/9000",
        interceptors: [
          requestInterceptor((request, context) => {
            intercepted.push({ url: request.url, element: context.element && context.element.localName });
            if (request.url === "https://example.com/some-specific-script.js") {
              return new Response("window.someGlobal = 5;", {
                headers: { "Content-Type": "application/javascript" }
              });
            }
            return undefined;
          })
        ]
      }
    });
    await waitForEvent(dom.window, "load", "拦截脚本页面 load");
    ctx.eq("被拦截脚本写入的 window.someGlobal", dom.window.someGlobal, 5);
    ctx.eq("拦截器收到的请求数", intercepted.length, 1);
    ctx.eq("拦截器收到请求的 URL", intercepted[0] && intercepted[0].url, "https://example.com/some-specific-script.js");
    ctx.eq("拦截上下文 element.localName", intercepted[0] && intercepted[0].element, "script");
    ctx.eq("navigator.userAgent", dom.window.navigator.userAgent, "Mellblomenator/9000");
    dom.window.close();

    const before = server.hits.length;
    const uaDom = new JSDOM(`<iframe src="/page"></iframe>`, {
      url: `${server.base}/host`,
      resources: { userAgent: "Mellblomenator/9000" }
    });
    await waitForEvent(uaDom.window, "load", "自定义 UA 页面 load");
    const uaHits = server.hits.slice(before).filter(hit => hit.url === "/page");
    ctx.eq("服务端收到的 /page 请求数", uaHits.length, 1);
    ctx.eq("服务端收到的 User-Agent 头", uaHits[0] && uaHits[0].ua, "Mellblomenator/9000");
    uaDom.window.close();
  }

  // Step 5: 异步与同步 XMLHttpRequest 都能取回相同正文。
  ctx.step(5, "在 jsdom 页面里分别发起异步与同步 GET /api");
  {
    const dom = new JSDOM(``, { url: `${server.base}/`, runScripts: "outside-only" });
    const asyncResult = await new Promise((resolve, reject) => {
      const xhr = new dom.window.XMLHttpRequest();
      const timer = setTimeout(() => reject(new Error("异步 XHR 超时")), 8000);
      xhr.open("GET", "/api");
      xhr.onload = () => {
        clearTimeout(timer);
        resolve({ status: xhr.status, text: xhr.responseText });
      };
      xhr.onerror = () => {
        clearTimeout(timer);
        reject(new Error("异步 XHR onerror"));
      };
      xhr.send();
    });
    ctx.eq("异步 XHR status", asyncResult.status, 200);
    ctx.eq("异步 XHR responseText", asyncResult.text, "api-body");

    let syncResult = null;
    let syncError = null;
    try {
      const xhr = new dom.window.XMLHttpRequest();
      xhr.open("GET", "/api", false);
      xhr.send();
      syncResult = { status: xhr.status, text: xhr.responseText };
    } catch (error) {
      syncError = error;
    }
    ctx.ok("同步 XHR 未抛错", () => syncError === null);
    ctx.eq("同步 XHR status", syncResult && syncResult.status, 200);
    ctx.eq("同步 XHR responseText", syncResult && syncResult.text, "api-body");
    dom.window.close();
  }

  // Step 6: WebSocket 从 CONNECTING 进入 OPEN 并收到服务端文本消息。
  ctx.step(6, `连接本地 WebSocket 服务 ${server.wsURL}，核对 readyState 与 message 数据`);
  {
    const dom = new JSDOM(``, { url: `${server.base}/` });
    const states = [];
    const socket = new dom.window.WebSocket(server.wsURL);
    states.push(socket.readyState);
    const message = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`WebSocket 等待消息超时，readyState=${socket.readyState}`)), 8000);
      socket.onopen = () => states.push(socket.readyState);
      socket.onmessage = event => {
        clearTimeout(timer);
        resolve(String(event.data));
      };
      socket.onerror = () => {
        clearTimeout(timer);
        reject(new Error("WebSocket onerror"));
      };
    });
    ctx.eq("readyState 迁移（CONNECTING=0 → OPEN=1）", states, [0, 1]);
    ctx.eq("收到的消息数据", message, "hello-ws");
    socket.close();
    dom.window.close();
  }

  // Step 7: 不可达子资源通过 VirtualConsole 上报 resource-loading。
  ctx.step(7, "加载指向 127.0.0.1:1 的 iframe，核对 VirtualConsole 的 resource-loading 上报");
  {
    const virtualConsole = new VirtualConsole();
    const errors = [];
    virtualConsole.on("jsdomError", error => errors.push(error));
    const dom = new JSDOM(`<iframe src="http://127.0.0.1:1/none"></iframe>`, {
      url: `${server.base}/`,
      resources: "usable",
      virtualConsole
    });
    await waitFor(() => errors.length > 0, "resource-loading 上报", 8000);
    ctx.eq("jsdomError 类型", errors[0].type, "resource-loading");
    ctx.eq("jsdomError.url", errors[0].url, "http://127.0.0.1:1/none");
    ctx.ok("resource-loading 消息可读", () => String(errors[0].message).includes("http://127.0.0.1:1/none"));
    dom.window.close();
  }

  // Step 8: 未捕获脚本异常、未实现 API、页面 console 与 forwardTo 的上报。
  ctx.step(8, "用 VirtualConsole 观察 throw、window.alert 与页面 console.error，并验证 forwardTo");
  {
    const virtualConsole = new VirtualConsole();
    const errors = [];
    const consoleErrors = [];
    virtualConsole.on("jsdomError", error => errors.push(error));
    virtualConsole.on("error", (...args) => consoleErrors.push(args.map(String)));
    const dom = new JSDOM(`<body><script>throw new Error("boom");</script></body>`, {
      runScripts: "dangerously",
      virtualConsole
    });
    await waitFor(() => errors.some(error => error.type === "unhandled-exception"), "unhandled-exception 上报");
    const unhandled = errors.find(error => error.type === "unhandled-exception");
    ctx.eq("未捕获异常 jsdomError 类型", unhandled.type, "unhandled-exception");
    ctx.eq("未捕获异常的 cause.message", unhandled.cause && unhandled.cause.message, "boom");
    dom.window.close();

    const consoleDom = new JSDOM(`<body><script>console.error("in-page-error"); window.alert("hi");</script></body>`, {
      runScripts: "dangerously",
      virtualConsole
    });
    await waitFor(() => consoleErrors.length > 0 && errors.some(error => error.type === "not-implemented"), "console/alert 上报");
    ctx.eq("页面 console.error 收到首参", consoleErrors[0] && consoleErrors[0][0], "in-page-error");
    const notImplemented = errors.find(error => error.type === "not-implemented");
    ctx.ok("not-implemented 消息含 alert", () => String(notImplemented.message).includes("alert"));
    consoleDom.window.close();

    const forwarded = [];
    const sinkConsole = {
      error: (...args) => forwarded.push(args.map(String)),
      warn() {},
      log() {},
      info() {},
      dir() {},
      debug() {},
      trace() {},
      assert() {},
      count() {},
      group() {},
      groupEnd() {},
      table() {},
      time() {},
      timeEnd() {},
      clear() {}
    };
    const forwardingConsole = new VirtualConsole();
    forwardingConsole.forwardTo(sinkConsole, { jsdomErrors: "none" });
    const forwardDom = new JSDOM(`<body><script>console.error("forwarded");</script></body>`, {
      runScripts: "dangerously",
      virtualConsole: forwardingConsole
    });
    await waitFor(() => forwarded.length > 0, "forwardTo 收到 console.error");
    ctx.eq("forwardTo 目标收到的首参", forwarded[0] && forwarded[0][0], "forwarded");
    forwardDom.window.close();
  }
}

// ---------------------------------------------------------------- CASE-04

// CASE-04 用户任务：在已构建的文档里做交互式 DOM 操作（事件、自定义元素、变更观察、选区、表单、SVG）。
async function case04(ctx) {
  const { JSDOM } = requireEnsuredEntry();

  // Step 1: 事件监听、派发、移除与 target 指向。
  ctx.step(1, "对按钮 addEventListener('click') 后 dispatchEvent，再 removeEventListener 复测");
  {
    const { window } = new JSDOM(`<button id="b">go</button>`);
    const button = window.document.getElementById("b");
    let calls = 0;
    let lastTarget = null;
    const handler = event => {
      calls++;
      lastTarget = event.target;
    };
    button.addEventListener("click", handler);
    const dispatched = button.dispatchEvent(new window.Event("click", { bubbles: true }));
    ctx.eq("首次 dispatchEvent 后回调次数", calls, 1);
    ctx.ok("event.target 为该按钮", () => lastTarget === button);
    ctx.eq("dispatchEvent 返回值（未取消）", dispatched, true);
    button.removeEventListener("click", handler);
    button.dispatchEvent(new window.Event("click"));
    ctx.eq("移除监听后回调次数仍为 1", calls, 1);
    window.close();
  }

  // Step 2: 自定义元素注册与升级。
  ctx.step(2, "customElements.define('x-foo') 后分别检查已解析节点升级与 createElement 实例");
  {
    const { window } = new JSDOM(`<x-foo></x-foo>`);
    let constructed = 0;
    class FooElement extends window.HTMLElement {
      constructor() {
        super();
        constructed++;
      }
    }
    window.customElements.define("x-foo", FooElement);
    const upgraded = window.document.querySelector("x-foo");
    ctx.eq("已解析节点升级时 constructor 调用次数", constructed, 1);
    ctx.ok("已解析节点 instanceof 自定义类", () => upgraded instanceof FooElement);
    ctx.eq("customElements.get('x-foo') 返回同一构造器", window.customElements.get("x-foo") === FooElement, true);
    const created = window.document.createElement("x-foo");
    ctx.eq("createElement 后再调用 constructor 的次数", constructed, 2);
    ctx.ok("createElement 结果 instanceof 自定义类", () => created instanceof FooElement);
    window.close();
  }

  // Step 3: MutationObserver 观察 childList 变更。
  ctx.step(3, "observe(#root,{childList:true}) 后 appendChild(span)，核对异步回调记录");
  {
    const { window } = new JSDOM(`<div id="root"></div>`);
    const root = window.document.getElementById("root");
    const records = [];
    const observer = new window.MutationObserver(list => records.push(...list));
    observer.observe(root, { childList: true });
    root.appendChild(window.document.createElement("span"));
    await waitFor(() => records.length > 0, "MutationObserver 回调");
    ctx.eq("变更记录数", records.length, 1);
    ctx.eq("记录类型", records[0].type, "childList");
    ctx.eq("addedNodes.length", records[0].addedNodes.length, 1);
    ctx.eq("addedNodes[0].localName", records[0].addedNodes[0].localName, "span");
    observer.disconnect();
    window.close();
  }

  // Step 4: Range 与 Selection 都指向同一段文本。
  ctx.step(4, "用 Range 选中 <p>x</p> 文本并 addRange 到 window.getSelection()");
  {
    const { window } = new JSDOM(`<p>x</p>`);
    const range = window.document.createRange();
    range.selectNodeContents(window.document.querySelector("p"));
    const selection = window.getSelection();
    selection.addRange(range);
    ctx.eq("range.toString()", range.toString(), "x");
    ctx.eq("selection.toString()", selection.toString(), "x");
    ctx.eq("selection.rangeCount", selection.rangeCount, 1);
    window.close();
  }

  // Step 5: 表单约束校验随值变化。
  ctx.step(5, "对 required 且为空的 <input> 调 checkValidity，再赋值复测");
  {
    const { window } = new JSDOM(`<input id="i" required value="">`);
    const input = window.document.getElementById("i");
    ctx.eq("空值 checkValidity()", input.checkValidity(), false);
    ctx.eq("空值 validity.valueMissing", input.validity.valueMissing, true);
    input.value = "ok";
    ctx.eq("赋值后 checkValidity()", input.checkValidity(), true);
    ctx.eq("赋值后 validity.valueMissing", input.validity.valueMissing, false);
    window.close();
  }

  // Step 6: SVG 命名空间与 viewBox 的 SVGAnimatedRect。
  ctx.step(6, "createElementNS 创建 svg 并读取 namespaceURI 与 viewBox.baseVal");
  {
    const { window } = new JSDOM(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"></svg>`);
    const { document } = window;
    const created = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    ctx.eq("createElementNS 的 namespaceURI", created.namespaceURI, "http://www.w3.org/2000/svg");
    const svg = document.querySelector("svg");
    ctx.eq("解析出的 svg namespaceURI", svg.namespaceURI, "http://www.w3.org/2000/svg");
    ctx.eq("svg.viewBox.baseVal.width", svg.viewBox.baseVal.width, 100);
    ctx.eq("svg.viewBox.baseVal.height", svg.viewBox.baseVal.height, 50);
    window.close();
  }
}

// ---------------------------------------------------------------- CASE-05

// CASE-05 用户任务：让同一来源的多个文档共享会话状态（Cookie/存储），并核对隔离与配额限制。
async function case05(ctx) {
  const { JSDOM, CookieJar } = requireEnsuredEntry();

  // Step 1: document.cookie 写入后可按同一来源读回。
  ctx.step(1, "在 https://example.org/ 文档中写入 document.cookie 并读回");
  {
    const dom = new JSDOM(``, { url: "https://example.org/" });
    dom.window.document.cookie = "a=1";
    ctx.ok("document.cookie 含 'a=1'", () => dom.window.document.cookie.split(";").map(part => part.trim()).includes("a=1"));
    dom.window.close();
  }

  // Step 2: 共享 CookieJar 让第二个文档看到第一个文档写入的 cookie。
  ctx.step(2, "用同一个 CookieJar 构造两个 JSDOM，核对共享 cookie 与默认松散解析");
  {
    const jar = new CookieJar();
    const first = new JSDOM(``, { url: "https://example.org/", cookieJar: jar });
    first.window.document.cookie = "shared=yes";
    const second = new JSDOM(``, { url: "https://example.org/", cookieJar: jar });
    ctx.ok("第二个文档 document.cookie 含 'shared=yes'", () =>
      second.window.document.cookie.split(";").map(part => part.trim()).includes("shared=yes")
    );
    ctx.eq("第二个文档复用同一 CookieJar 实例", second.cookieJar === jar, true);
    // tough-cookie 6 把构造参数 looseMode 暴露为 enableLooseMode。
    ctx.eq("CookieJar 默认 enableLooseMode", jar.enableLooseMode, true);
    ctx.ok("松散解析接受以 '=' 开头的 cookie 对", () => {
      jar.setCookieSync("=looseValue", "https://example.org/");
      return jar.getCookiesSync("https://example.org/").some(cookie => cookie.value === "looseValue");
    });
    first.window.close();
    second.window.close();
  }

  // Step 3: localStorage/sessionStorage 往返与区域隔离。
  ctx.step(3, "对同一文档写入 localStorage 与 sessionStorage，分别读回");
  {
    const dom = new JSDOM(``, { url: "https://example.org/" });
    dom.window.localStorage.setItem("k", "v1");
    ctx.eq("localStorage.getItem('k')", dom.window.localStorage.getItem("k"), "v1");
    ctx.eq("localStorage.length", dom.window.localStorage.length, 1);
    dom.window.sessionStorage.setItem("s", "v2");
    ctx.eq("sessionStorage.getItem('s')", dom.window.sessionStorage.getItem("s"), "v2");
    ctx.eq("localStorage 不包含 sessionStorage 的键", dom.window.localStorage.getItem("s"), null);
    dom.window.close();
  }

  // Step 4: 不同 origin 不共享 localStorage。
  ctx.step(4, "在另一个 origin 的文档中读取同名 localStorage 键");
  {
    const other = new JSDOM(``, { url: "https://other.example/" });
    ctx.eq("不同 origin 的 localStorage.getItem('k')", other.window.localStorage.getItem("k"), null);
    other.window.close();
  }

  // Step 5: storageQuota 限制触发 QuotaExceededError。
  ctx.step(5, "以 storageQuota:4 构造文档并写入超限数据，核对异常名");
  {
    const dom = new JSDOM(``, { url: "https://example.org/", storageQuota: 4 });
    ctx.throws(
      "localStorage.setItem('k','1234') 抛 QuotaExceededError",
      () => dom.window.localStorage.setItem("k", "1234"),
      "QuotaExceededError"
    );
    dom.window.close();
  }

  // Step 6: 不透明 origin 访问存储必须抛 SecurityError。
  ctx.step(6, "对默认 about:blank（不透明 origin）的文档访问 localStorage 与 sessionStorage");
  {
    const dom = new JSDOM(``);
    ctx.throws("localStorage 访问抛 SecurityError", () => dom.window.localStorage, "SecurityError");
    ctx.throws("sessionStorage 访问抛 SecurityError", () => dom.window.sessionStorage, "SecurityError");
    dom.window.close();
  }
}

// ---------------------------------------------------------------- CASE-06

// CASE-06 用户任务：从 Node 侧驱动页面脚本上下文、重配置 URL、启用视觉伪装，并在结束时关闭页面释放定时器。
async function case06(ctx) {
  const { JSDOM } = requireEnsuredEntry();
  const { Script } = require("node:vm");

  // Step 1: outside-only 允许外部 window.eval 操作 DOM，但页面内脚本不执行。
  ctx.step(1, "runScripts:'outside-only' 下用 window.eval 插入 <p> 并核对页面脚本未执行");
  {
    const dom = new JSDOM(
      `<body><div id="content"></div><script>document.getElementById("content").append(document.createElement("hr"));</script></body>`,
      { runScripts: "outside-only" }
    );
    dom.window.eval(`document.getElementById("content").append(document.createElement("p"));`);
    ctx.eq("#content.children.length", dom.window.document.getElementById("content").children.length, 1);
    ctx.eq("页面内 <script> 未执行（hr 数）", dom.window.document.getElementsByTagName("hr").length, 0);
    ctx.eq("window.eval 插入的 p 数", dom.window.document.getElementsByTagName("p").length, 1);
    dom.window.close();
  }

  // Step 2: getInternalVMContext 返回可复用的 vm 上下文。
  ctx.step(2, "用 node:vm 的 Script 在同一 getInternalVMContext() 上下文中运行 3 次");
  {
    const dom = new JSDOM(``, { runScripts: "outside-only" });
    const script = new Script(`if (!this.ran) { this.ran = 0; } ++this.ran;`);
    const context = dom.getInternalVMContext();
    script.runInContext(context);
    script.runInContext(context);
    script.runInContext(context);
    ctx.eq("三次 runInContext 后 window.ran", dom.window.ran, 3);
    dom.window.close();

    ctx.throws(
      "未设置 runScripts 时 getInternalVMContext 抛 TypeError",
      () => new JSDOM(``).getInternalVMContext(),
      "TypeError"
    );
  }

  // Step 3: beforeParse 在解析前介入，注入的 API 解析后仍可用。
  ctx.step(3, "在 beforeParse 中记录 childNodes 长度并注入 window.someCoolAPI");
  {
    let nodesBeforeParse = -1;
    const dom = new JSDOM(`<p>Hello</p>`, {
      beforeParse(window) {
        nodesBeforeParse = window.document.childNodes.length;
        window.someCoolAPI = () => "cool";
      }
    });
    ctx.eq("beforeParse 中 document.childNodes.length", nodesBeforeParse, 0);
    ctx.eq("解析后 window.someCoolAPI()", dom.window.someCoolAPI(), "cool");
    ctx.eq("解析后文档内容", dom.window.document.querySelector("p").textContent, "Hello");
    dom.window.close();
  }

  // Step 4: URL 规范化与 reconfigure 在运行期改写 URL。
  ctx.step(4, "构造 url:'https:example.com' 的文档，再 reconfigure 到 https://example.org/");
  {
    const dom = new JSDOM(`<body><div id="keep">kept</div></body>`, { url: "https:example.com" });
    ctx.eq("规范化后的 window.location.href", dom.window.location.href, "https://example.com/");
    ctx.eq("document.referrer（未设置）", dom.window.document.referrer, "");
    const bodyBefore = dom.window.document.body.innerHTML;
    dom.reconfigure({ url: "https://example.org/" });
    ctx.eq("reconfigure 后 window.location.href", dom.window.location.href, "https://example.org/");
    ctx.eq("reconfigure 后 document.URL", dom.window.document.URL, "https://example.org/");
    ctx.eq("reconfigure 不改变 DOM 内容", dom.window.document.body.innerHTML, bodyBefore);
    ctx.eq("reconfigure 后 #keep 文本", dom.window.document.getElementById("keep").textContent, "kept");
    dom.window.close();
  }

  // Step 5: pretendToBeVisual 提供可见状态与 requestAnimationFrame。
  ctx.step(5, "分别以 pretendToBeVisual:true/false 构造文档，核对 hidden/visibilityState/rAF");
  {
    const visual = new JSDOM(``, { pretendToBeVisual: true });
    ctx.eq("document.hidden", visual.window.document.hidden, false);
    ctx.eq("document.visibilityState", visual.window.document.visibilityState, "visible");
    ctx.eq("requestAnimationFrame 存在", typeof visual.window.requestAnimationFrame, "function");
    const timestamp = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("requestAnimationFrame 回调超时")), 4000);
      visual.window.requestAnimationFrame(value => {
        clearTimeout(timer);
        resolve(value);
      });
    });
    ctx.ok("requestAnimationFrame 时间戳大于 0", () => typeof timestamp === "number" && timestamp > 0);
    visual.window.close();

    const plain = new JSDOM(``);
    ctx.eq("未开启时 document.hidden", plain.window.document.hidden, true);
    ctx.eq("未开启时 requestAnimationFrame", typeof plain.window.requestAnimationFrame, "undefined");
    plain.window.close();
  }

  // Step 6: window.close 终止已排定的定时器。
  ctx.step(6, "window.eval 排定 setTimeout 后立即 close，等待并核对回调未执行");
  {
    const dom = new JSDOM(``, { runScripts: "outside-only" });
    dom.window.eval(`window.__fired = false; setTimeout(() => { window.__fired = true; }, 20);`);
    dom.window.close();
    await new Promise(resolve => setTimeout(resolve, 150));
    ctx.eq("close 后定时器回调未执行", dom.window.__fired, false);
  }
}

// ---------------------------------------------------------------- 装配与主流程

let ensuredEntry = null;
function requireEnsuredEntry() {
  return ensuredEntry;
}

const CASE_IMPLS = {
  "CASE-01": case01,
  "CASE-02": case02,
  "CASE-03": case03,
  "CASE-04": case04,
  "CASE-05": case05,
  "CASE-06": case06
};

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const logPath = args.log ? path.resolve(WORKSPACE, args.log) : "";
  const outDir = args.out ? path.resolve(WORKSPACE, args.out) : "";

  const results = {};
  let exitCode = 0;

  emit("=== jsdom 核心场景用例（宿主自证）");
  emit(`node: ${process.version}`);
  emit(`workspace: ${WORKSPACE}`);
  emit(`selected: ${args.cases.join(" ")}`);

  try {
    const loaded = loadJsdom();
    ensuredEntry = loaded.mod;
    emit(`jsdom entry: ${loaded.entry}`);
    // 版本仅作记录；设备侧只带发布包，可能没有 source/，取不到时不影响判定。
    let version = "unknown";
    try {
      version = require(path.join(WORKSPACE, "source", "package.json")).version;
    } catch {
      try {
        version = require("jsdom/package.json").version;
      } catch {
        version = "unknown";
      }
    }
    emit(`jsdom version: ${version}`);
  } catch (error) {
    emit(`无法加载被测入口：${error && error.stack ? error.stack : error}`);
    for (const id of args.cases) {
      emit(`${id} FAIL 被测入口无法加载`);
      results[id] = "FAIL";
    }
    exitCode = 1;
  }

  if (!exitCode) {
    for (const id of args.cases) {
      const { ctx, finish } = createCase(id);
      try {
        await CASE_IMPLS[id](ctx);
      } catch (error) {
        ctx.fail(`用例执行中断: ${error && error.stack ? error.stack : error}`);
      }
      results[id] = finish();
      if (results[id] !== "PASS") exitCode = 1;
    }
  }

  if (serverHandle) {
    try {
      await serverHandle.close();
    } catch {
      // 关闭失败不影响用例判定。
    }
    serverHandle = null;
  }

  const passed = Object.values(results).filter(status => status === "PASS").length;
  const failed = Object.values(results).filter(status => status === "FAIL").length;
  const skipped = Object.values(results).filter(status => status === "SKIP").length;
  emit("");
  emit(`=== summary: ${args.cases.length} cases, ${passed} passed, ${failed} failed, ${skipped} skipped`);
  emit(`RUN_EXIT_CODE=${exitCode}`);

  if (logPath) {
    fs.mkdirSync(path.dirname(logPath), { recursive: true });
    fs.writeFileSync(logPath, `${logLines.join("\n")}\n`);
  }
  if (outDir) {
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(
      path.join(outDir, "run-meta.json"),
      `${JSON.stringify(
        {
          node: process.version,
          jsdom_entry: ensuredEntry ? (process.env.JSDOM_ENTRY || "source/lib/api.js") : null,
          selected: args.cases,
          results,
          exit_code: exitCode,
          executed_at: new Date().toISOString()
        },
        null,
        2
      )}\n`
    );
  }

  process.exitCode = exitCode;
}

async function closeFixture() {
  const handle = serverHandle;
  serverHandle = null;
  if (handle) await handle.close();
}

module.exports = { CASE_IMPLS, closeFixture, setEntry(value) { ensuredEntry = value; } };

CASE_IMPLS["CASE-07"] = async function (ctx) {
 const {JSDOM}=requireEnsuredEntry();const server=await ensureServer();
 for (const encoding of ["gzip","zstd"]) {
  const dom=await JSDOM.fromURL(server.base+"/"+encoding);
  try {ctx.eq(encoding+" HTTP response decoded",dom.window.document.querySelector("#compressed").textContent,"compression verified")}finally{dom.window.close()}
 }
};
