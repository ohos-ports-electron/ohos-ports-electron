'use strict';
const fs=require('fs'),path=require('path'),crypto=require('crypto'),cp=require('child_process'),assert=require('assert');
const names=['package loads','public API shape','executable exists','FFmpeg bytes match','version exits zero','version is FFmpeg 9.1','generate PCM WAV','decode WAV','invalid argument exits nonzero','missing input exits nonzero'];
exports.names=names;
exports.run=async function(config){
 const r={phase:config.phase,pid:process.pid,runId:Date.now()+'-'+process.pid+'-'+crypto.randomBytes(4).toString('hex'),startedAt:new Date().toISOString(),versions:process.versions,platform:process.platform,arch:process.arch,packageSha256:config.packageSha256,expectedTotal:names.length,results:[]};
 let mod,version,wav;const tmp=fs.mkdtempSync(path.join(config.temp,'ffmpeg-'));
 async function test(name,expected,fn,dependent=true){const start=Date.now();if(dependent&&!mod){r.results.push({name,status:'not-run',expected,actual:null,durationMs:0,error:'Package load failed'});return;}try{let actual=await fn();r.results.push({name,status:'passed',expected,actual,durationMs:Date.now()-start});}catch(e){r.results.push({name,status:'failed',expected,actual:null,error:String(e.stack||e),durationMs:Date.now()-start});}}
 function exec(args){return new Promise((resolve,reject)=>{const child=cp.spawn(mod.path,args);let stdout='',stderr='',settled=false;const timer=setTimeout(()=>{child.kill('SIGKILL');if(!settled){settled=true;reject(Error('No exit event within 15s; stdout='+stdout.slice(0,200)));}},15000);child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);child.on('error',e=>{clearTimeout(timer);if(!settled){settled=true;reject(e)}});child.on('close',(code,signal)=>{clearTimeout(timer);if(!settled){settled=true;resolve({code,signal,stdout,stderr})}});});}
 await test(names[0],'module loads',()=>{mod=require(config.packageDir);return 'loaded'},false);
 await test(names[1],['path','url','version'],()=>{const a=Object.keys(mod).sort();assert.deepStrictEqual(a,['path','url','version']);return a});
 await test(names[2],'absolute existing file',()=>{assert(path.isAbsolute(mod.path));assert(fs.statSync(mod.path).isFile());return mod.path});
 await test(names[3],config.binarySha256,()=>{const h=crypto.createHash('sha256').update(fs.readFileSync(mod.path)).digest('hex');assert.equal(h,config.binarySha256);return h});
 await test(names[4],'exit 0',async()=>{version=await exec(['-version']);assert.equal(version.code,0);return {code:version.code,signal:version.signal}});
 await test(names[5],'ffmpeg version 9.1',()=>{assert(version);assert.match(version.stdout,/ffmpeg version 9\.1/);assert.equal(mod.version,'9.1');return version.stdout.split('\n')[0]});
 await test(names[6],'exit 0 and RIFF/WAVE header',async()=>{wav=path.join(tmp,'test.wav');const v=await exec(['-hide_banner','-loglevel','error','-f','lavfi','-i','sine=frequency=440:duration=0.1','-c:a','pcm_s16le',wav]);assert.equal(v.code,0);const b=fs.readFileSync(wav);assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WAVE');assert(b.length>100);return {code:v.code,size:b.length,header:'RIFF/WAVE'}});
 await test(names[7],'exit 0',async()=>{assert(wav);const v=await exec(['-v','error','-i',wav,'-f','null','-']);assert.equal(v.code,0);return {code:v.code}});
 await test(names[8],'nonzero exit and diagnostic',async()=>{const v=await exec(['-ohos_invalid_option']);assert(v.code!==0&&v.code!==null);assert(v.stderr.length>0);return {code:v.code,diagnostic:v.stderr.slice(-400)}});
 await test(names[9],'nonzero exit and diagnostic',async()=>{const v=await exec(['-i',path.join(tmp,'missing.wav'),'-f','null','-']);assert(v.code!==0&&v.code!==null);assert(v.stderr.length>0);return {code:v.code,diagnostic:v.stderr.slice(-400)}});
 fs.rmSync(tmp,{recursive:true,force:true});r.total=names.length;r.pass=r.results.filter(x=>x.status==='passed').length;r.fail=r.results.filter(x=>x.status==='failed').length;r.notRun=r.results.filter(x=>x.status==='not-run').length;r.status=r.pass===r.total?'passed':'failed';return r;
};
