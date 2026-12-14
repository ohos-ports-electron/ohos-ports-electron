"use strict";

// 夹具 HTTP/WebSocket 服务，运行在 worker 线程。
//
// 为什么放在独立线程：CASE-03 需要验证同步 XMLHttpRequest（open(..., false)）。同步 XHR
// 会阻塞主线程的事件循环，若 HTTP 服务与用例同在主线程，服务将无法及时响应而自锁。
// 独立线程的事件循环不受主线程阻塞影响，从而能真实验证同步 XHR 的请求/响应。
//
// 服务同时承担：
//   /page          -> 可被 iframe / fromURL 加载的 HTML 页面
//   /external.js   -> 外部脚本（验证 resources:"usable" + runScripts:"dangerously"）
//   /style.css     -> 样式表（验证子资源自动加载）
//   /api           -> 纯文本响应（验证异步/同步 XHR）
//   /redirect      -> 302 跳到 /page（验证 fromURL 跟随重定向）
//   upgrade 请求   -> 最小 WebSocket 握手并下发一条文本消息（验证 window.WebSocket）

const http = require("node:http");
const crypto = require("node:crypto");
const { parentPort } = require("node:worker_threads");

const PAGE_HTML = `<!DOCTYPE html><html><head><title>remote</title></head><body><div id="target">page</div></body></html>`;
const EXTERNAL_SCRIPT = `window.externalReady = 42; document.body.setAttribute("data-ext", "yes");`;

const server = http.createServer((req, res) => {
  parentPort.postMessage({ type: "hit", url: req.url, ua: req.headers["user-agent"] || "" });

  if (req.url === "/zstd" || req.url === "/gzip") {
    const type = req.url.slice(1);
    res.writeHead(200, { "Content-Type": "text/html", "Content-Encoding": type });
    res.end(require("fs").readFileSync(require("path").join(__dirname, "fixtures", type === "zstd" ? "page.zst" : "page.gz")));
    return;
  }
  if (req.url === "/page") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(PAGE_HTML);
    return;
  }
  if (req.url === "/external.js") {
    res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8" });
    res.end(EXTERNAL_SCRIPT);
    return;
  }
  if (req.url === "/style.css") {
    res.writeHead(200, { "Content-Type": "text/css" });
    res.end("body { color: rgb(0, 128, 0); }");
    return;
  }
  if (req.url === "/api") {
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("api-body");
    return;
  }
  if (req.url === "/redirect") {
    res.writeHead(302, { Location: "/page" });
    res.end();
    return;
  }
  res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("not found");
});

server.on("upgrade", (req, socket) => {
  parentPort.postMessage({
    type: "hit",
    url: req.url,
    ua: req.headers["user-agent"] || "",
    upgrade: true
  });

  const key = req.headers["sec-websocket-key"] || "";
  const accept = crypto
    .createHash("sha1")
    .update(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11")
    .digest("base64");

  socket.write(
    "HTTP/1.1 101 Switching Protocols\r\n" +
      "Upgrade: websocket\r\n" +
      "Connection: Upgrade\r\n" +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
  );

  // 握手完成后下发一条未掩码文本帧（opcode 0x1），内容 "hello-ws"。
  setTimeout(() => {
    const payload = Buffer.from("hello-ws");
    const frame = Buffer.concat([Buffer.from([0x81, payload.length]), payload]);
    socket.write(frame);
  }, 30);

  socket.on("error", () => {});
});

server.on("error", error => {
  parentPort.postMessage({ type: "error", message: error.message });
});

server.listen(0, "127.0.0.1", () => {
  parentPort.postMessage({ type: "ready", port: server.address().port });
});
