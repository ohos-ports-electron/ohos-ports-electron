'use strict';
// blocked-at core scenario suite (shared by device-node and electron-oh carriers).
// Implements CASE-01..CASE-06 from 02-baseline.json against the shipped production package.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const blocked = require('@ohos-ports-electron/blocked-at');
const work = require('./fixtures/blocking-work.js');

const fixturesDir = path.join(__dirname, 'fixtures');
const blockingFixture = path.join(fixturesDir, 'blocking-work.js');
const debugFixture = path.join(fixturesDir, 'debug-run.js');

function sleep(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

function waitFor(predicate, timeoutMs, label) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const timer = setInterval(() => {
      let ok = false;
      try { ok = predicate(); } catch (error) { clearInterval(timer); reject(error); return; }
      if (ok) { clearInterval(timer); resolve(); }
      else if (Date.now() - start > timeoutMs) { clearInterval(timer); reject(new Error('等待超时: ' + label)); }
    }, 10);
  });
}

function stackText(stack) { return Array.isArray(stack) ? stack.join('\n') : String(stack); }
function brief(value, limit = 300) {
  let text;
  try { text = typeof value === 'string' ? value : JSON.stringify(value); } catch { text = String(value); }
  if (text === undefined) text = String(value);
  return text.length > limit ? text.slice(0, limit) + '...' : text;
}

function markerLine(file, marker) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  const index = lines.findIndex((line) => line.includes(marker));
  if (index < 0) throw new Error('夹具 ' + path.basename(file) + ' 中缺少标记 ' + marker);
  return index + 1;
}

function runDebugChild(mode) {
  if (!process.versions.electron) {
    const { spawnSync } = require('node:child_process');
    return new Promise((resolve) => {
      const result = spawnSync(process.execPath, [...process.execArgv, debugFixture, mode], {
        encoding: 'utf8', timeout: 20000,
      });
      resolve({
        status: result.error ? -1 : result.status,
        error: result.error ? String(result.error.message || result.error) : null,
        stdout: String(result.stdout || ''),
        stderr: String(result.stderr || ''),
      });
    });
  }
  // Electron-OH: process.execPath is /system/bin/appspawn and utilityProcess.fork does not
  // execute the requested module on device; use the documented in-process equivalent execution
  // (fresh-module load with stdout/stderr tee) while preserving the same debug-output contract.
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    const realStdoutWrite = process.stdout.write;
    const realRawDebug = process._rawDebug;
    const restore = () => {
      process.stdout.write = realStdoutWrite;
      process._rawDebug = realRawDebug;
    };
    process.stdout.write = function (chunk, ...rest) {
      const text = typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8');
      stdout += text;
      return realStdoutWrite.call(process.stdout, chunk, ...rest);
    };
    process._rawDebug = function (...args) {
      stderr += args.map((item) => (typeof item === 'string' ? item : String(item))).join(' ') + '\n';
      return realRawDebug.apply(process, args);
    };
    const savedArgv = process.argv;
    let loadError = null;
    try {
      const blockedPath = require.resolve('@ohos-ports-electron/blocked-at', { paths: [fixturesDir] });
      delete require.cache[blockedPath];
      delete require.cache[debugFixture];
      process.argv = [process.execPath, debugFixture, mode];
      require(debugFixture);
    } catch (error) {
      loadError = error;
    } finally {
      process.argv = savedArgv;
    }
    if (loadError) {
      restore();
      resolve({ status: -1, error: String(loadError && loadError.stack || loadError), stdout, stderr });
      return;
    }
    const startedAt = Date.now();
    const timer = setInterval(() => {
      if (stdout.includes('REPORTS=')) {
        clearInterval(timer);
        restore();
        resolve({ status: 0, error: null, stdout, stderr });
      } else if (Date.now() - startedAt > 5000) {
        clearInterval(timer);
        restore();
        resolve({ status: -1, error: 'in-process debug fixture timeout', stdout, stderr });
      }
    }, 20);
  });
}

async function case01(ctx) {
  const rec = [];
  const add = (ok, actual, expected) => rec.push({ ok, actual, expected });
  try {
    const primaryLine = markerLine(blockingFixture, 'marker:schedule-primary');
    const reports = [];
    const handle = blocked((time, stack, details) => { reports.push({ time, stack, details }); });
    add(!!handle && typeof handle.stop === 'function', typeof (handle && handle.stop), 'function');
    work.schedulePrimary(5, 120);
    await waitFor(() => reports.length >= 1, 4000, 'CASE-01 阻塞上报');
    const report = reports[0] || {};
    add(reports.length === 1, reports.length, 1);
    add(typeof report.time === 'number' && report.time > 20, report.time, '> 20');
    const stackOk = Array.isArray(report.stack) && report.stack.length > 0 &&
      report.stack.every((line) => typeof line === 'string' && line.length > 0) &&
      !report.stack.some((line) => line.trim() === 'Error');
    add(stackOk, brief(report.stack), '字符串数组且不含首行 Error');
    const joined = stackText(report.stack);
    add(joined.includes('blocking-work.js:' + primaryLine), brief(joined, 400), 'blocking-work.js:' + primaryLine);
    const details = report.details;
    add(!!details && typeof details === 'object' && details.type === 'Timeout' && details.resource === undefined,
      brief({ type: details && details.type, resource: details && details.resource }), 'type=Timeout resource=undefined');
    handle.stop();
    await sleep(150);
    add(reports.length === 1, reports.length, 1);
  } catch (error) {
    add(false, String(error && error.message || error), '无异常');
  }
  for (let i = 0; i < rec.length; i++) ctx.check(i, rec[i].ok, rec[i].actual, rec[i].expected);
}

async function case02(ctx) {
  const rec = [];
  const add = (ok, actual, expected) => rec.push({ ok, actual, expected });
  try {
    const aboveLine = markerLine(blockingFixture, 'marker:schedule-above-threshold');
    const reports = [];
    const handle = blocked((time, stack, details) => { reports.push({ time, stack, details }); }, { threshold: 50 });
    await new Promise((resolve) => work.scheduleShort(5, 5, resolve));
    await sleep(100);
    add(reports.length === 0, reports.length, 0);
    work.scheduleAboveThreshold(5, 120);
    await waitFor(() => reports.length >= 1, 4000, 'CASE-02 超过阈值上报');
    const report = reports[0] || {};
    add(reports.length === 1, reports.length, 1);
    add(typeof report.time === 'number' && report.time > 50, report.time, '> 50');
    const joined = stackText(report.stack);
    add(joined.includes('blocking-work.js:' + aboveLine), brief(joined, 400), 'blocking-work.js:' + aboveLine);
    handle.stop();
    await sleep(100);
    add(reports.length === 1, reports.length, 1);
  } catch (error) {
    add(false, String(error && error.message || error), '无异常');
  }
  for (let i = 0; i < rec.length; i++) ctx.check(i, rec[i].ok, rec[i].actual, rec[i].expected);
}

async function case03(ctx) {
  const rec = [];
  const add = (ok, actual, expected) => rec.push({ ok, actual, expected });
  try {
    const { AsyncResource } = require('node:async_hooks');
    const interruptedLine = markerLine(blockingFixture, 'marker:schedule-interrupted');
    const uninterruptedLine = markerLine(blockingFixture, 'marker:schedule-uninterrupted');
    const reports = [];
    const handle = blocked((time, stack, details) => { reports.push({ time, stack, details }); },
      { trimFalsePositives: true, threshold: 30 });
    const subResource = new AsyncResource('UserSubTask');
    await new Promise((resolve) => work.scheduleInterrupted(5, 100, subResource, resolve));
    await sleep(80);
    add(reports.length === 0, reports.length, 0);
    await new Promise((resolve) => work.scheduleUninterrupted(5, 100, resolve));
    await waitFor(() => reports.length >= 1, 2000, 'CASE-03 未被打断上报');
    const report = reports[0] || {};
    add(reports.length === 1, reports.length, 1);
    add(typeof report.time === 'number' && report.time > 30, report.time, '> 30');
    const joined = stackText(report.stack);
    add(joined.includes('blocking-work.js:' + uninterruptedLine), brief(joined, 400), 'blocking-work.js:' + uninterruptedLine);
    add(!joined.includes('blocking-work.js:' + interruptedLine), brief(joined, 400), '不含 blocking-work.js:' + interruptedLine);
    handle.stop();
    await sleep(100);
    add(reports.length === 1, reports.length, 1);
  } catch (error) {
    add(false, String(error && error.message || error), '无异常');
  }
  for (let i = 0; i < rec.length; i++) ctx.check(i, rec[i].ok, rec[i].actual, rec[i].expected);
}

async function case04(ctx) {
  const rec = [];
  const add = (ok, actual, expected) => rec.push({ ok, actual, expected });
  try {
    const primaryLine = markerLine(blockingFixture, 'marker:schedule-primary-with-followup');
    const secondaryLine = markerLine(blockingFixture, 'marker:schedule-secondary');
    const reports = [];
    const handle = blocked((time, stack, details) => { reports.push({ time, stack, details }); },
      { resourcesCap: 2, threshold: 30 });
    const longHandle = work.longLived(60000);
    const firstHandle = work.schedulePrimaryWithFollowup(5, 120, () => { work.scheduleSecondary(5, 120); });
    await waitFor(() => reports.length >= 2, 4000, 'CASE-04 两条资源详情上报');
    const first = reports[0] || {};
    const second = reports[1] || {};
    add(reports.length === 2, reports.length, 2);
    add(!!first.details && typeof first.details === 'object' && first.details.type === 'Timeout' && first.details.resource === firstHandle,
      brief({ type: first.details && first.details.type, sameResource: first.details && first.details.resource === firstHandle }), 'type=Timeout resource=firstHandle');
    add(!!second.details && typeof second.details === 'object' && second.details.type === 'Timeout' && second.details.resource === undefined,
      brief({ type: second.details && second.details.type, resource: second.details && second.details.resource }), 'type=Timeout resource=undefined');
    add(typeof first.time === 'number' && first.time > 30 && typeof second.time === 'number' && second.time > 30,
      [first.time, second.time], '均 > 30');
    const firstStack = stackText(first.stack);
    const secondStack = stackText(second.stack);
    add(firstStack.includes('blocking-work.js:' + primaryLine), brief(firstStack, 400), 'blocking-work.js:' + primaryLine);
    add(secondStack.includes('blocking-work.js:' + secondaryLine), brief(secondStack, 400), 'blocking-work.js:' + secondaryLine);
    clearTimeout(longHandle);
    handle.stop();
  } catch (error) {
    add(false, String(error && error.message || error), '无异常');
  }
  for (let i = 0; i < rec.length; i++) ctx.check(i, rec[i].ok, rec[i].actual, rec[i].expected);
}

async function case05(ctx) {
  const rec = [];
  const add = (ok, actual, expected) => rec.push({ ok, actual, expected });
  try {
    const uninterruptedLine = markerLine(blockingFixture, 'marker:schedule-uninterrupted');
    const reports = [];
    const handle = blocked((time, stack, details) => { reports.push({ time, stack, details }); }, { threshold: 30 });
    add(!!handle && typeof handle === 'object' && typeof handle.stop === 'function',
      brief({ type: typeof handle, stop: typeof (handle && handle.stop) }), 'object + function stop');
    work.schedulePrimary(5, 120);
    await waitFor(() => reports.length >= 1, 4000, 'CASE-05 首次上报');
    add(reports.length === 1, reports.length, 1);
    add(typeof reports[0].time === 'number' && reports[0].time > 30, reports[0].time, '> 30');
    handle.stop();
    await sleep(60);
    await new Promise((resolve) => work.scheduleUninterrupted(5, 120, resolve));
    await sleep(150);
    add(reports.length === 1, reports.length, 1);
    add(!reports.some((item) => stackText(item.stack).includes('blocking-work.js:' + uninterruptedLine)),
      brief(reports.map((item) => stackText(item.stack)), 400), '不含 blocking-work.js:' + uninterruptedLine);
  } catch (error) {
    add(false, String(error && error.message || error), '无异常');
  }
  for (let i = 0; i < rec.length; i++) ctx.check(i, rec[i].ok, rec[i].actual, rec[i].expected);
}

async function case06(ctx) {
  const rec = [];
  const add = (ok, actual, expected) => rec.push({ ok, actual, expected });
  try {
    const debugLine = markerLine(debugFixture, 'marker:debug-slow');
    const onResult = await runDebugChild('on');
    add(onResult.status === 0 && !onResult.error && onResult.stdout.includes('REPORTS=1'),
      brief({ status: onResult.status, error: onResult.error, stdout: onResult.stdout }), 'exit=0 stdout含REPORTS=1');
    const onErr = onResult.stderr || '';
    add(/^init \d+\s*$/m.test(onErr) && /^before \d+\s*$/m.test(onErr) && /^after \d+\s*$/m.test(onErr),
      brief(onErr, 500), 'init/before/after 调试行');
    add(/^stack Error/m.test(onErr) && onErr.includes('debug-run.js:' + debugLine),
      brief(onErr, 800), 'stack Error + debug-run.js:' + debugLine);
    const offResult = await runDebugChild('off');
    add(offResult.status === 0 && !offResult.error && offResult.stdout.includes('REPORTS=1'),
      brief({ status: offResult.status, error: offResult.error, stdout: offResult.stdout }), 'exit=0 stdout含REPORTS=1');
    const offErr = offResult.stderr || '';
    add(!/^init \d+\s*$/m.test(offErr) && !/^before \d+\s*$/m.test(offErr) && !/^after \d+\s*$/m.test(offErr) && !/^stack /m.test(offErr),
      brief(offErr, 500), '无 init/before/after/stack 调试文本');
  } catch (error) {
    add(false, String(error && error.stack || error), '无异常');
  }
  for (let i = 0; i < rec.length; i++) ctx.check(i, rec[i].ok, rec[i].actual, rec[i].expected);
}

module.exports = {
  'CASE-01': case01,
  'CASE-02': case02,
  'CASE-03': case03,
  'CASE-04': case04,
  'CASE-05': case05,
  'CASE-06': case06,
};
