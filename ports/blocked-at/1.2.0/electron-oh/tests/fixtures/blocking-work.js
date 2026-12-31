'use strict'

// 阻塞检测场景的固定夹具。
// 每个 scheduleXxx 函数内的 marker 注释与 setTimeout() 调用位于同一行，
// 用例运行时按 marker 行号计算期望的调用栈 "file:line"，避免硬编码行号。
function burn (ms) {
  const start = Date.now()
  while (Date.now() - start < ms) {
    Math.sqrt(1234567)
  }
}

function schedulePrimary (delayMs, busyMs) { /* marker:schedule-primary */ return setTimeout(function primaryTimerCallback () { burn(busyMs) }, delayMs) }

function scheduleShort (delayMs, busyMs, onDone) { /* marker:schedule-short */ return setTimeout(function shortTimerCallback () { burn(busyMs); if (typeof onDone === 'function') onDone() }, delayMs) }

function scheduleAboveThreshold (delayMs, busyMs) { /* marker:schedule-above-threshold */ return setTimeout(function aboveThresholdTimerCallback () { burn(busyMs) }, delayMs) }

function scheduleInterrupted (delayMs, busyMs, subResource, onDone) { /* marker:schedule-interrupted */ return setTimeout(function interruptedTimerCallback () { subResource.runInAsyncScope(function nestedUserTask () { burn(2) }); burn(busyMs); if (typeof onDone === 'function') onDone() }, delayMs) }

function scheduleUninterrupted (delayMs, busyMs, onDone) { /* marker:schedule-uninterrupted */ return setTimeout(function uninterruptedTimerCallback () { burn(busyMs); if (typeof onDone === 'function') onDone() }, delayMs) }

function schedulePrimaryWithFollowup (delayMs, busyMs, followup) { /* marker:schedule-primary-with-followup */ return setTimeout(function primaryFollowupCallback () { burn(busyMs); if (typeof followup === 'function') followup() }, delayMs) }

function scheduleSecondary (delayMs, busyMs) { /* marker:schedule-secondary */ return setTimeout(function secondaryTimerCallback () { burn(busyMs) }, delayMs) }

function longLived (ms) {
  return setTimeout(function longLivedTimerCallback () {}, ms)
}

module.exports = {
  burn,
  schedulePrimary,
  scheduleShort,
  scheduleAboveThreshold,
  scheduleInterrupted,
  scheduleUninterrupted,
  schedulePrimaryWithFollowup,
  scheduleSecondary,
  longLived
}
