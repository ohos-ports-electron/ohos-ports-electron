'use strict';
const fs=require('fs'), path=require('path'), vm=require('vm'), crypto=require('crypto');
const methods=['assert','clear','count','debug','dir','dirxml','error','exception','group','groupCollapsed','groupEnd','info','log','markTimeline','profile','profileEnd','table','time','timeEnd','timeStamp','trace','warn'];
const names=['CJS returns host console','Existing host methods preserved','All 22 methods available','Missing methods share no-op','No-op accepts arbitrary arguments','Falsy methods replaced','Truthy values preserved','Unlisted properties untouched','CJS import cache identity','ESM exact source returns host console','UMD CommonJS returns console','Minified UMD returns console'];
async function run(root,identity={}) {
 const results=[]; const startedAt=new Date().toISOString(); const runId=crypto.randomUUID();
 async function check(name,expected,fn) {const start=Date.now();let actual=null,error=null;try {actual=await fn();if(JSON.stringify(actual)!==JSON.stringify(expected))throw Error('Expected '+JSON.stringify(expected)+', got '+JSON.stringify(actual));}catch(e){error=String(e.stack||e);}results.push({name,status:error?'failed':'passed',expected,actual,durationMs:Date.now()-start,...(error?{error}:{})});}
 const cjs=path.join(root,'lib/index.js'),text=fs.readFileSync(cjs,'utf8');
 const before=Object.fromEntries(methods.filter(n=>global.console[n]).map(n=>[n,global.console[n]]));
 let exported;
 await check(names[0],true,()=>{exported=require(cjs);return exported===global.console;});
 await check(names[1],true,()=>Object.entries(before).every(([n,f])=>global.console[n]===f));
 await check(names[2],22,()=>methods.filter(n=>typeof exported[n]==='function').length);
 // Isolated vm consoles exercise missing/falsy branches without altering the host.
 function isolated(c,source=text){const sandbox={console:c,module:{exports:{}},exports:{}};sandbox.exports=sandbox.module.exports;vm.runInNewContext(source,sandbox);return sandbox.module.exports;}
 await check(names[3],true,()=>{const c=isolated({});return methods.every(n=>c[n]===c.log);});
 await check(names[4],true,()=>{const c=isolated({});return methods.every(n=>c[n](null,undefined,{x:1},Symbol('x'))===undefined);});
 await check(names[5],true,()=>{const c=isolated({log:null,warn:false,error:0});return c.log===c.warn&&c.warn===c.error&&typeof c.log==='function';});
 await check(names[6],true,()=>{const f=()=>42;const c=isolated({log:f,warn:'upstream-truthy'});return c.log===f&&c.log()===42&&c.warn==='upstream-truthy';});
 await check(names[7],true,()=>{const marker={};const c=isolated({custom:marker});return c.custom===marker&&c.notInList===undefined;});
 await check(names[8],true,()=>require(cjs)===exported);
 await check(names[9],true,async()=>{const source=fs.readFileSync(path.join(root,'es/index.js'));const mod=await import('data:text/javascript;base64,'+source.toString('base64'));return mod.default===global.console;});
 await check(names[10],true,()=>{const c={};return isolated(c,fs.readFileSync(path.join(root,'umd/console.js'),'utf8'))===c&&methods.every(n=>typeof c[n]==='function');});
 await check(names[11],true,()=>{const c={};return isolated(c,fs.readFileSync(path.join(root,'umd/console.min.js'),'utf8'))===c&&methods.every(n=>typeof c[n]==='function');});
 const pass=results.filter(x=>x.status==='passed').length;
 return {...identity,runId,pid:process.pid,startedAt,versions:process.versions,platform:process.platform,arch:process.arch,expectedTotal:names.length,total:results.length,pass,fail:results.length-pass,results};
}
module.exports={run,names};
