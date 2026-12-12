'use strict';
const assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path'),cp=require('child_process');
const mod=require('@ohos-ports-electron/ffmpeg');assert.deepStrictEqual(Object.keys(mod).sort(),['path','url','version']);assert(path.isAbsolute(mod.path));assert(fs.existsSync(mod.path));
const run=args=>cp.spawnSync(mod.path,args,{encoding:'utf8',timeout:20000});
let r=run(['-version']);assert.strictEqual(r.status,0);assert.match(r.stdout,/ffmpeg version/);
const d=fs.mkdtempSync(path.join(os.tmpdir(),'ffmpeg-host-'));
try{const file=path.join(d,'sine.wav');r=run(['-f','lavfi','-i','sine=frequency=440:duration=0.1','-c:a','pcm_s16le',file]);assert.strictEqual(r.status,0,r.stderr);const b=fs.readFileSync(file);assert.strictEqual(b.toString('ascii',0,4),'RIFF');assert.strictEqual(b.toString('ascii',8,12),'WAVE');r=run(['-i',file,'-f','null','-']);assert.strictEqual(r.status,0,r.stderr);r=run(['-ohos_invalid_option']);assert(r.status!==0&&r.stderr);console.log('Host platform resolver, real version, WAV generation/decode and error exit passed on '+process.version);}finally{fs.rmSync(d,{recursive:true,force:true});}
