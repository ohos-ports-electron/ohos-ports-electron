'use strict'
// blocked-at debug-output scenario fixture.
// Usage: node debug-run.js on|off
const blocked = require('@ohos-ports-electron/blocked-at')

const debug = process.argv[2] === 'on'
const reports = []

const handle = blocked((time, stack, details) => {
  reports.push({ time, type: details && details.type })
}, { debug, threshold: 30 })

setTimeout(function slowTimerCallback () { /* marker:debug-slow */ const start = Date.now(); while (Date.now() - start < 60) { Math.sqrt(1234567) } }, 5)

setTimeout(function finish () {
  handle.stop()
  process.stdout.write('REPORTS=' + reports.length + '\n')
}, 450)
