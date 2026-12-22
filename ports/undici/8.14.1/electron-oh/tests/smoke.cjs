'use strict';
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const undici = require(path.join(process.cwd(), 'node_modules', '@ohos-ports-electron', 'undici'));
(async () => {
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/plain' });
    res.end('undici-ok:' + req.url);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try {
    const res = await undici.request(`http://127.0.0.1:${port}/request`);
    assert.equal(res.statusCode, 200);
    assert.equal(await res.body.text(), 'undici-ok:/request');
    const fetched = await undici.fetch(`http://127.0.0.1:${port}/fetch`);
    assert.equal(fetched.status, 200);
    assert.equal(await fetched.text(), 'undici-ok:/fetch');
    const agent = new undici.Agent();
    await agent.close();
    console.log(JSON.stringify({ status: 'passed', node: process.versions.node, cases: ['request', 'fetch', 'agent-close'] }));
  } finally {
    server.close();
  }
})().catch((error) => { console.error(error); process.exit(1); });