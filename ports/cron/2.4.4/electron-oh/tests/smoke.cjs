'use strict';
// Host smoke for @ohos-ports-electron/cron. Runs after the ordinary npm install of the frozen
// candidate tgz on a Node host (CI compatibility matrix, Node 20.18.1+).
//
// What this covers: package identity, the 9-file inventory and that the 8 non-manifest files are
// byte-identical to upstream cron@2.4.4 (SHA256 values from the locked baseline: a zero-patch
// republish whose only changed file is package.json); CronTime parsing/validation (6/5-field,
// presets, aliases, explicit errors, out-of-range day clamping warnings); next-run computation,
// timezone and UTC-offset resolution; Asia/Amman DST transitions; CronJob lifecycle (onTick /
// onComplete / context / addCallback ordering / runOnInit / setTime / unrefTimeout / one-shot
// Date jobs) and command-type callbacks that spawn a real child process.
// What it does NOT cover: the OpenHarmony device runtimes themselves; those are exercised by the
// five-case roster in demos/test-plan.json and summarized in electron-oh/release-evidence.json.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');

const TARGET = '@ohos-ports-electron/cron';
const VERSION = '2.4.4-electron-oh.0';
const pkgRoot = path.join(process.cwd(), 'node_modules', '@ohos-ports-electron', 'cron');
const consumer = Module.createRequire(path.join(process.cwd(), 'smoke-consumer.cjs'));
const cases = [];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(predicate, timeoutMs, intervalMs = 50) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (predicate()) return true;
    await sleep(intervalMs);
  }
  return !!predicate();
}
async function check(name, fn) {
  await fn();
  cases.push(name);
}
function walk(dir, base = dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, base, out);
    else out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out;
}
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
function captureError(fn) {
  try {
    fn();
    return null;
  } catch (error) {
    return error;
  }
}
function captureWarn(fn) {
  const original = console.warn;
  const warns = [];
  console.warn = (...args) => warns.push(args.map(String).join(' '));
  try {
    return { value: fn(), warns };
  } finally {
    console.warn = original;
  }
}

// SHA256 of every published file of cron@2.4.4 except package.json (the only file the port rewrites)
const UPSTREAM = {
  'CHANGELOG.md': 'fabf44fdfef141adcb61bd339e15c76950ee97862a3a51017a9f572237561e17',
  'LICENSE': '9eae0ed8b744dbc5e0077b6854b53cb8d037ccc02156a92a61854043a1b89eaa',
  'README.md': '6531c0787b359a3c4ff7bb1c580b7f3e7b6d2802c7898c18e989c2f26d77d0a7',
  'lib/cron.js': '742c015c2f8fb25fabb55d55453f30a6d5470c1f5850609d0106cc4f61f15205',
  'lib/job.js': '00ca0ac158b453d6052163da7d4902ac87dee0ff9ed81a9fd86bccbeb685cb2a',
  'lib/time.js': '46d881b283174da62dc985e8d7b1ad9ec6f97a58912a7fc0ab6ef0bac651ebe4',
  'types/index.d.ts': '5fb2f08d48495af34ef26103040df67a1edf216f7492cf0fce97e16788f5d246',
  'types/index.test-d.ts': '0c055abc25582e9c62fc72dc3e780aa0be06a7c4d550d7d39b8742bad214312f',
};

async function main() {
  const cron = consumer(TARGET);
  const luxonEntry = consumer.resolve('luxon', { paths: [pkgRoot] });
  const luxon = consumer(luxonEntry);
  const { CronTime, CronJob } = cron;
  const cwd = process.cwd();

  await check('identity: @ohos-ports-electron/cron@2.4.4-electron-oh.0 republishes cron@2.4.4', () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(pkgRoot, 'package.json'), 'utf8'));
    assert.equal(manifest.name, TARGET);
    assert.equal(manifest.version, VERSION);
    assert.equal(manifest.main, 'lib/cron');
    assert.equal(manifest.types, 'types/index.d.ts');
    assert.equal(manifest.license, 'MIT');
    assert.deepEqual(manifest.dependencies, { '@types/luxon': '~3.3.0', luxon: '~3.3.0' });
    assert.equal(manifest.repository.url, 'git+https://github.com/ohos-ports-electron/ohos-ports-electron.git');
    assert.equal(manifest.repository.directory, 'ports/cron/2.4.4');
    assert.deepEqual(manifest.files, ['lib', 'types', 'CHANGELOG.md', 'LICENSE', 'README.md']);
    assert.deepEqual(manifest.engines, { node: '>=18' });
    assert.deepEqual(Object.keys(cron).sort(), ['CronJob', 'CronTime', 'job', 'sendAt', 'time', 'timeout']);
  });

  await check('9-file inventory; the 8 non-manifest files are byte-identical to upstream 2.4.4', () => {
    assert.deepEqual(walk(pkgRoot).sort(), Object.keys(UPSTREAM).concat('package.json').sort());
    for (const [rel, digest] of Object.entries(UPSTREAM)) assert.equal(sha256(path.join(pkgRoot, rel)), digest, rel);
    assert.equal(sha256(path.join(pkgRoot, 'package.json')), '74708bb8bdf1dac1a53fb71df6fe665ec0b49ac9a63d7fac4533a7dc6ab37308');
  });

  await check('runtime dependency luxon resolves nested under the package', () => {
    assert.equal(typeof luxon.DateTime, 'function');
    const luxonPkg = JSON.parse(fs.readFileSync(consumer.resolve('luxon/package.json', { paths: [pkgRoot] }), 'utf8'));
    assert.match(luxonPkg.version, /^3\.3\./);
  });

  await check('CronTime parsing: 6/5-field, presets, aliases, explicit rejects, day clamping warnings', () => {
    assert.ok(cron.time('0 0 0 1 1 *') instanceof CronTime);
    assert.deepEqual(cron.time('0 0 0 1 1 *').toJSON(), ['0', '0', '0', '1', '1', '*']);
    assert.equal(cron.time('0 0 0 1 1 *').toString(), '0 0 0 1 1 *');
    const five = cron.time('*/15 9-17 * * *').toJSON();
    assert.equal(five[0], '0');
    assert.equal(five[1], '0,15,30,45');
    assert.equal(five[2], '9,10,11,12,13,14,15,16,17');
    const presets = {
      '@yearly': '0 0 0 1 0 *',
      '@monthly': '0 0 0 1 * *',
      '@weekly': '0 0 0 * * 0',
      '@daily': '0 0 0 * * *',
      '@hourly': '0 0 * * * *',
      '@minutely': '0 * * * * *',
      '@secondly': '* * * * * *',
      '@weekdays': '0 0 0 * * 1,2,3,4,5',
      '@weekends': '0 0 0 * * 0,6',
    };
    for (const [preset, expected] of Object.entries(presets)) assert.equal(cron.time(preset).toString(), expected, preset);
    assert.equal(cron.time('0 0 0 * JAN MON').toString(), '0 0 0 * 0 1');
    const invalid = [
      ['* * * *', 'Too few fields'],
      ['* * * * * * *', 'Too many fields'],
      ['* * * * jar *', 'Unknown alias: jar'],
      ['* * * L * *', 'Unknown alias'],
      ['* * * 1/0 *', 'step of zero'],
      ['* 2-1 * * *', 'invalid range'],
      ['* 2- * * *', 'cannot be parsed'],
      ['* * * * 1234', 'out of range'],
      ['* * 32 FEB *', 'out of range'],
      ['* * * * 0*', 'invalid wildcard'],
      ['* * /4 * * *', 'cannot be parsed'],
    ];
    for (const [expr, fragment] of invalid) {
      const error = captureError(() => cron.time(expr));
      assert.ok(error instanceof Error && error.message.includes(fragment), `${expr}: ${error && error.message}`);
    }
    const warn30 = captureWarn(() => cron.time('0 0 0 30 1 *'));
    assert.ok(warn30.warns.some((text) => text.includes("Month '1' is limited to '29' days.")), JSON.stringify(warn30.warns));
    assert.deepEqual(Object.keys(warn30.value.dayOfMonth), ['1']);
    const warn31 = captureWarn(() => cron.time('0 0 0 31 1 *'));
    assert.ok(warn31.warns.some((text) => text.includes("Month '1' is limited to '29' days.")), JSON.stringify(warn31.warns));
    assert.deepEqual(Object.keys(warn31.value.dayOfMonth), ['2']);
    const warnOk = captureWarn(() => cron.time('0 0 0 31 0 *'));
    assert.equal(warnOk.warns.length, 0);
    assert.deepEqual(Object.keys(warnOk.value.dayOfMonth), ['31']);
  });

  await check('sendAt / nextDates / timeout: timezones, UTC offsets, dates and errors', () => {
    const before = Date.now();
    const next = cron.time('*/5 * * * * *').sendAt();
    assert.ok(next.toMillis() > before && next.second % 5 === 0 && next.millisecond === 0, next.toISO());
    const three = cron.time('0 0 * * * *').sendAt(3);
    assert.ok(Array.isArray(three) && three.length === 3);
    assert.ok(three.every((d, i) => d.minute === 0 && d.second === 0 && (i === 0 || d.toMillis() > three[i - 1].toMillis())));
    const job = new CronJob('0 0 * * * *', () => {}, null, false);
    assert.equal(job.nextDate().toMillis(), job.cronTime.sendAt().toMillis());
    const nd = job.nextDates(5);
    assert.ok(Array.isArray(nd) && nd.length === 5 && nd.every((d, i) => i === 0 || d.toMillis() > nd[i - 1].toMillis()));
    assert.equal(cron.sendAt('0 0 * * *').toMillis(), cron.time('0 0 * * *').sendAt().toMillis());
    const timeoutEverySec = cron.time('* * * * * *').getTimeout();
    assert.ok(timeoutEverySec > 0 && timeoutEverySec <= 1000, String(timeoutEverySec));
    assert.ok(cron.timeout('0 0 1 1 * *') > 0);

    const ammanNext = cron.time('0 */10 * * * *').getNextDateFrom(new Date('2018-08-10T02:19:59.999Z'), 'Asia/Amman');
    assert.equal(ammanNext.toMillis(), Date.parse('2018-08-10T02:20:00.000Z'));
    assert.equal(ammanNext.zoneName, 'Asia/Amman');
    const utc0 = new CronTime('0 11 * * *', null, 0).sendAt();
    assert.ok(utc0.hour === 11 && utc0.minute === 0 && utc0.offset === 0, utc0.toISO());
    const utcMinus120 = new CronTime('0 11 * * *', null, -120).sendAt();
    assert.ok(utcMinus120.hour === 11 && utcMinus120.offset === -120, utcMinus120.toISO());
    const spZone = cron.time('0 0 * * *', 'America/Sao_Paulo').sendAt();
    assert.ok(spZone.hour === 0 && spZone.minute === 0 && spZone.zoneName === 'America/Sao_Paulo', spZone.toISO());

    const errTz = captureError(() => cron.time('* * * * *', 'fake/timezone'));
    assert.ok(errTz instanceof Error && errTz.message === 'Invalid timezone.');
    const errOffset = captureError(() => new CronTime('* * * * *', null, 'abc').sendAt());
    assert.ok(errOffset instanceof Error && errOffset.message.includes('invalid UTC offset'));
    const past = new Date(Date.now() - 1000);
    const errPastSendAt = captureError(() => cron.time(past).sendAt());
    assert.ok(errPastSendAt instanceof Error && errPastSendAt.message.includes('Date in past'));
    const errPastTimeout = captureError(() => cron.time(past).getTimeout());
    assert.ok(errPastTimeout instanceof Error && errPastTimeout.message.includes('Date in past'));
    const fixed = new Date(Date.now() + 2000);
    assert.equal(cron.time(fixed).sendAt().toMillis(), fixed.getTime());
    const dtFuture = luxon.DateTime.local().plus({ seconds: 2 });
    assert.equal(cron.time(dtFuture).sendAt().toMillis(), dtFuture.toMillis());
    const farFuture = new Date(Date.now() + 9 * 365 * 24 * 3600 * 1000);
    const err8y = captureError(() => cron.time('* * * * * *').getNextDateFrom(farFuture));
    assert.ok(err8y instanceof Error && err8y.message.includes('No execution date was found in the next 8 years'));
  });

  await check('DST transitions: Asia/Amman 2018 spring-forward and fall-back arithmetic', () => {
    const at = (iso) => luxon.DateTime.fromISO(iso, { zone: 'Asia/Amman' });
    const dailyStart = at('2018-03-29T23:45');
    const dailyCt = cron.time('30 0 * * *');
    const dailyNext = dailyCt.getNextDateFrom(dailyStart, 'Asia/Amman');
    assert.equal(dailyNext.toMillis() - dailyStart.toMillis(), 15 * 60 * 1000);
    assert.ok(dailyNext.year === 2018 && dailyNext.month === 3 && dailyNext.day === 30 && dailyNext.hour === 1 && dailyNext.minute === 0, dailyNext.toISO());
    const dailyNext2 = dailyCt.getNextDateFrom(dailyNext, 'Asia/Amman');
    assert.equal(dailyNext2.toMillis() - dailyNext.toMillis(), 24 * 3600 * 1000 - 30 * 60 * 1000);

    const minStart = at('2018-03-29T23:59');
    const minCt = cron.time('* * * * *');
    const minNext = minCt.getNextDateFrom(minStart, 'Asia/Amman');
    const minNext2 = minCt.getNextDateFrom(minNext, 'Asia/Amman');
    assert.equal(minNext.toMillis() - minStart.toMillis(), 60 * 1000);
    assert.ok(minNext.day === 30 && minNext.hour === 1 && minNext.minute === 0, minNext.toISO());
    assert.equal(minNext2.toMillis() - minNext.toMillis(), 60 * 1000);
    assert.equal(minNext2.hour, 1);
    assert.equal(minNext2.minute, 1);

    const fallStart = at('2018-10-25T23:00');
    const fallNext = cron.time('0 0 * * *').getNextDateFrom(fallStart, 'Asia/Amman');
    const fallExpected = luxon.DateTime.fromISO('2018-10-26T00:00+03:00', { zone: 'Asia/Amman' });
    assert.equal(fallNext.toMillis(), fallExpected.toMillis());
    assert.ok(fallNext.year === 2018 && fallNext.month === 10 && fallNext.day === 26 && fallNext.hour === 0, fallNext.toISO());
  });

  await check('CronJob lifecycle: tick/complete, idempotent start, context, runOnInit, setTime, unref, one-shot', async () => {
    let ticks = 0;
    let completes = 0;
    const job = new CronJob('* * * * * *', () => { ticks += 1; }, () => { completes += 1; }, true);
    assert.equal(job.running, true);
    assert.ok(await waitFor(() => ticks >= 2, 6000), `ticks=${ticks}`);
    assert.ok(job.lastDate() instanceof Date && job.lastDate().getTime() <= Date.now() + 1000);
    const activeTimeout = job._timeout;
    job.start();
    job.start();
    assert.equal(job._timeout, activeTimeout);
    job.stop();
    const ticksAtStop = ticks;
    assert.equal(job.running, false);
    assert.equal(completes, 1);
    await sleep(1200);
    assert.equal(ticks, ticksAtStop);
    job.start();
    assert.equal(job.running, true);
    assert.ok(await waitFor(() => ticks > ticksAtStop, 4000));
    job.stop();

    const order = [];
    const ctxObj = { tag: 'context' };
    const onCompleteFn = () => 'complete';
    let seenArg = 'unset';
    let seenThis = null;
    const jobInit = new CronJob({
      cronTime: '* * * * * *',
      onTick: function (arg) { order.push('onTick'); seenArg = arg; seenThis = this; },
      onComplete: onCompleteFn,
      context: ctxObj,
      runOnInit: true,
    });
    assert.deepEqual(order, ['onTick']);
    assert.equal(seenThis, ctxObj);
    assert.equal(seenArg, onCompleteFn);
    assert.ok(jobInit.lastDate() instanceof Date);
    jobInit.stop();

    const order2 = [];
    const ctxObj2 = { tag: 'context2' };
    let seenArg2 = 'unset';
    let seenThis2 = null;
    const jobOrder = new CronJob({
      cronTime: '* * * * * *',
      onTick: function (arg) { order2.push('onTick'); seenArg2 = arg; seenThis2 = this; },
      onComplete: onCompleteFn,
      context: ctxObj2,
      start: true,
    });
    jobOrder.addCallback(function (arg) { order2.push('added'); seenArg2 = arg; seenThis2 = this; });
    jobOrder.addCallback('not-a-function');
    assert.equal(jobOrder._callbacks.length, 2);
    assert.ok(await waitFor(() => order2.length >= 2, 4000));
    assert.deepEqual(order2.slice(0, 2), ['added', 'onTick']);
    assert.equal(seenThis2, ctxObj2);
    assert.equal(seenArg2, onCompleteFn);
    jobOrder.stop();

    const jobSet = new CronJob('* * * * * *', () => {}, null, false);
    const errSetUndefined = captureError(() => jobSet.setTime(undefined));
    assert.ok(errSetUndefined instanceof Error && errSetUndefined.message.includes('time must be an instance of CronTime.'));
    jobSet.setTime(cron.time('*/2 * * * * *'));
    assert.equal(jobSet.running, false);
    assert.equal(jobSet.cronTime.toJSON()[0], '0,2,4,6,8,10,12,14,16,18,20,22,24,26,28,30,32,34,36,38,40,42,44,46,48,50,52,54,56,58');
    const jobSetBad = new CronJob('* * * * * *', () => {}, null, true);
    const errSetDate = captureError(() => jobSetBad.setTime(new Date()));
    assert.ok(errSetDate instanceof TypeError);
    jobSetBad.stop();

    const jobUnref = new CronJob({ cronTime: '* * * * * *', onTick: () => {}, unrefTimeout: true, start: true });
    assert.ok(jobUnref.running === true && jobUnref._timeout && jobUnref._timeout.hasRef() === false);
    jobUnref.stop();
    const jobRef = new CronJob('* * * * * *', () => {}, null, true);
    assert.equal(jobRef._timeout.hasRef(), true);
    jobRef.stop();

    let oneTicks = 0;
    const jobOne = new CronJob(new Date(Date.now() + 900), () => { oneTicks += 1; }, null, true);
    assert.ok(await waitFor(() => oneTicks >= 1, 5000), `oneTicks=${oneTicks}`);
    assert.equal(oneTicks, 1);
    assert.equal(jobOne.running, false);
    await sleep(700);
    assert.equal(oneTicks, 1);
    const pastJobErr = captureError(() => new CronJob(new Date(Date.now() - 1000), () => {}, null, true));
    assert.ok(pastJobErr instanceof Error && pastJobErr.message.includes('Date in past'));
  });

  await check('command-type callbacks spawn a real child process; empty command object is ignored', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cron-smoke-'));
    try {
      const marker = path.join(tmpDir, 'tick-marker.txt');
      const script = `require('fs').writeFileSync(${JSON.stringify(marker)},'ok')`;
      const job = new CronJob({
        cronTime: '* * * * * *',
        onTick: { command: process.execPath, args: ['-e', script], options: { stdio: 'ignore' } },
        start: true,
      });
      try {
        assert.ok(await waitFor(() => fs.existsSync(marker), 6000), 'command callback did not run');
        assert.equal(fs.readFileSync(marker, 'utf8'), 'ok');
        assert.equal(job.running, true);
      } finally {
        job.stop();
      }
      const completeMarker = path.join(tmpDir, 'complete-marker.txt');
      const completeScript = `require('fs').writeFileSync(${JSON.stringify(completeMarker)},'done')`;
      const jobComplete = new CronJob({
        cronTime: '* * * * * *',
        onTick: () => {},
        onComplete: { command: process.execPath, args: ['-e', completeScript], options: { stdio: 'ignore' } },
        start: true,
      });
      jobComplete.stop();
      assert.ok(await waitFor(() => fs.existsSync(completeMarker), 6000), 'onComplete command did not run');
      assert.equal(fs.readFileSync(completeMarker, 'utf8'), 'done');
      let emptyErr = null;
      let jobEmpty = null;
      try {
        jobEmpty = new CronJob({ cronTime: '* * * * * *', onTick: {} });
      } catch (error) {
        emptyErr = error;
      }
      assert.equal(emptyErr, null);
      assert.equal(jobEmpty._callbacks.length, 0);
      assert.equal(captureError(() => jobEmpty.stop()), null);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  assert.equal(process.cwd(), cwd);
}

main().then(() => {
  console.log(JSON.stringify({ package: TARGET, version: VERSION, status: 'passed', cases: cases.length, names: cases }));
}, (error) => {
  console.error(error && error.stack || error);
  process.exit(1);
});
