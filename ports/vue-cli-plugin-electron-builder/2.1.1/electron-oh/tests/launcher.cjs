'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs'), os = require('os'), path = require('path')
const { once } = require('events')
const lib = require(path.resolve(process.argv[2], 'lib/launchElectron.js'))
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'vcpeb-launcher-'))
const fake = path.join(base, 'hdc')
fs.writeFileSync(fake, '#!/bin/sh\ncase "$*" in *force-stop*) echo "force stop process successfully.";; *) echo "start ability successfully.";; esac\n')
fs.chmodSync(fake, 0o755)
const options = { outputDir: '/data/project a', mainProcessArgs: ['--test'], rawArgs: [], pluginOptions: { ohos: { bundleName: 'org.ohosports.vcpeb.e37', hdcPath: fake } } }
test('both OHOS platform names select configured target; desktop remains unchanged', () => {
 for (const p of ['ohos','openharmony']) assert.equal(lib.isOhosTarget(options.pluginOptions,p),true)
 for (const p of ['darwin','linux','win32']) assert.equal(lib.isOhosTarget(options.pluginOptions,p),false)
 assert.equal(lib.isOhosTarget({},'ohos'),false)
})
test('aa receives typed Want strings and JSON argv', () => {
 const a=lib.buildOhosStartArgs({...options,bundleName:'demo'})
 assert.equal(a.includes('-p'),false)
 assert.deepEqual(a.slice(a.indexOf('--ps')),['--ps','outputDir',options.outputDir,'--ps','argv','["--test"]'])
})
test('short-lived launcher success does not terminate the serve session', async () => {
 const child=lib.launchOhos(options);let exited=false;child.on('exit',()=>{exited=true});child.on('error',e=>{throw e})
 await once(child,'spawn');await new Promise(r=>setTimeout(r,25));assert.equal(exited,false)
 const done=once(child,'exit');child.kill('SIGTERM');assert.deepEqual(await done,[0,'SIGTERM']);assert.equal(child.killed,true)
})
test('stop requested during launch is serialized after successful start',async()=>{
 const child=lib.launchOhos(options);child.on('error',e=>{throw e});const done=once(child,'exit');child.kill();await done;assert.equal(child.killed,true)
})
test('remote arguments preserve spaces, quotes and shell metacharacters',async()=>{
 const recorder=path.join(base,'record');const hdc=path.join(base,'quoted-hdc');const aa=path.join(base,'aa')
 fs.writeFileSync(aa,'#!/bin/sh\nprintf "%s\\n" "$@" > '+JSON.stringify(recorder)+'\necho "start ability successfully."\n');fs.chmodSync(aa,0o755)
 fs.writeFileSync(hdc,'#!/bin/sh\nshift\nPATH='+JSON.stringify(base)+':"$PATH" /bin/sh -c "$1"\n');fs.chmodSync(hdc,0o755)
 const value="/tmp/space ' ; $(touch /tmp/vcpeb-should-not-exist)"
 const child=lib.launchOhos({...options,outputDir:value,pluginOptions:{ohos:{bundleName:'demo',hdcPath:hdc}}})
 child.on('error',()=>{});await once(child,'spawn')
 const args=fs.readFileSync(recorder,'utf8').trim().split('\n');assert.equal(args[args.indexOf('outputDir')+1],value)
 assert.equal(fs.existsSync('/tmp/vcpeb-should-not-exist'),false)
 // This request fixture is intentionally one-shot; the session owns no live process after success.
})
test('aa failure text with exit code zero fails launch',async()=>{
 const bad=path.join(base,'bad');fs.writeFileSync(bad,'#!/bin/sh\necho "error: failed to start ability."\n');fs.chmodSync(bad,0o755)
 const child=lib.launchOhos({...options,pluginOptions:{ohos:{bundleName:'demo',hdcPath:bad}}});const errors=[];child.on('error',e=>errors.push(e));const done=new Promise(r=>child.once('exit',r));assert.equal(await done,1);assert.equal(errors.length,1)
})
test('spawn ENOENT is reported, not swallowed',async()=>{
 const child=lib.launchOhos({...options,pluginOptions:{ohos:{bundleName:'demo',hdcPath:path.join(base,'missing')}}});const errors=[];child.on('error',e=>errors.push(e));await new Promise(r=>child.once('exit',r));assert.equal(errors[0].code,'ENOENT')
})
test('timeout terminates a hung command and reports failure',async()=>{
 const hung=path.join(base,'hung');fs.writeFileSync(hung,'#!/bin/sh\nexec sleep 30\n');fs.chmodSync(hung,0o755)
 const child=lib.launchOhos({...options,pluginOptions:{ohos:{bundleName:'demo',hdcPath:hung,commandTimeout:60}}});const errors=[];child.on('error',e=>errors.push(e));await new Promise(r=>child.once('exit',r));assert.match(errors[0].message,/timed out/)
})
