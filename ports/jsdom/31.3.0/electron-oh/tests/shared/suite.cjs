const fs=require('fs'),path=require('path'),crypto=require('crypto'),{isDeepStrictEqual}=require('util');
const core=require('./core-suite.cjs');
exports.run=async function(config){
 const startedAt=new Date().toISOString(),runId=Date.now()+'-'+process.pid+'-'+crypto.randomBytes(4).toString('hex');
 const r={phase:config.phase,runId,pid:process.pid,startedAt,versions:process.versions,platform:process.platform,arch:process.arch,packageSha256:config.packageSha256,expectedTotal:8,results:[]};
 let loaded=false,t=Date.now();
 try{core.setEntry(require(config.packageDir));if(typeof require(config.packageDir).JSDOM!=='function')throw Error('Missing JSDOM export');loaded=true;r.results.push({name:'package loads',status:'passed',expected:'public JSDOM function',actual:typeof require(config.packageDir).JSDOM,durationMs:Date.now()-t});}catch(e){r.results.push({name:'package loads',status:'failed',expected:'public JSDOM function',actual:null,error:String(e.stack),durationMs:Date.now()-t});}
 for(const [name,fn] of Object.entries(core.CASE_IMPLS)){
  t=Date.now();const checks=[];let error;
  const check=(label,actual,expected)=>checks.push({name:label,actual:actual===undefined?'undefined':actual,expected:expected===undefined?'undefined':expected,status:isDeepStrictEqual(actual,expected)?'passed':'failed',durationMs:0});
  const ctx={step(){},eq:check,ok(label,f){let actual;try{actual=f()!==false}catch(e){actual=String(e)}check(label,actual,true)},throws(label,f,expectedName,messagePart){let e;try{f()}catch(x){e=x}check(label,e?e.name:'no throw',expectedName);if(messagePart)check(label+' message',Boolean(e&&String(e.message).includes(messagePart)),true)},fail(label){check(label,false,true)}};
  if(loaded){try{await fn(ctx)}catch(e){error=String(e.stack)}finally{try{await core.closeFixture()}catch(e){error=String(e.stack)}}}
  const failed=checks.filter(x=>x.status==='failed').length;
  r.results.push({name,status:!loaded?'not-run':error||failed?'failed':'passed',expected:'all scenario assertions pass and fixture Worker exits',actual:loaded?{pass:checks.length-failed,fail:failed}:null,durationMs:Date.now()-t,assertions:checks,...error?{error}:{}});
 }
 r.total=r.results.filter(x=>x.status!=='not-run').length;r.pass=r.results.filter(x=>x.status==='passed').length;r.fail=r.results.filter(x=>x.status==='failed').length;r.notRun=r.results.filter(x=>x.status==='not-run').length;r.status=r.pass===r.expectedTotal?'passed':'failed';return r;
};
