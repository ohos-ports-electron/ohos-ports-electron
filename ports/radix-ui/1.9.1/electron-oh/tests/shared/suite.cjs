'use strict';
const fs = require('fs');
const path = require('path');
const {inspect} = require('util');
exports.run = async function(config) {
  const r = {phase:config.phase, packageSha256:config.packageSha256, runId:Date.now()+'-'+process.pid, pid:process.pid, startedAt:new Date().toISOString(), versions:process.versions, platform:process.platform, arch:process.arch, results:[]};
  const dom = require('./env.cjs').createEnvironment();
  const {createHarness} = require('./harness.cjs');
  async function record(name, fn) {
    const started=Date.now(), assertions=[];
    const check=(label,actual,expected)=> {const status=require('util').isDeepStrictEqual(actual,expected)?'passed':'failed'; assertions.push({name:label,actual,expected,status}); if(status==='failed')throw Error(label+': '+inspect(actual)+' != '+inspect(expected));};
    let error;
    try {await fn(check,assertions);} catch(e){error=String(e.stack||e);}
    r.results.push({name,status:error?'failed':'passed',expected:'all assertions pass',actual:{pass:assertions.filter(a=>a.status==='passed').length,fail:assertions.filter(a=>a.status==='failed').length},assertions,durationMs:Date.now()-started,...(error?{error}:{})});
  }
  await record('aggregate CommonJS and subpath exports', async check=>{
    const radix=require('library-under-test');
    const names=['AccessibleIcon','Accordion','AlertDialog','AspectRatio','Avatar','Checkbox','Collapsible','ContextMenu','Dialog','Direction','DropdownMenu','Form','HoverCard','Label','Menubar','NavigationMenu','Popover','Portal','Progress','RadioGroup','ScrollArea','Select','Separator','Slider','Slot','Switch','Tabs','Toast','Toggle','ToggleGroup','Toolbar','Tooltip','VisuallyHidden','unstable_OneTimePasswordField','unstable_PasswordToggleField'];
    check('all public namespaces',Object.keys(radix).sort(),names.sort());
    check('dialog subpath identity', require('library-under-test/dialog').Root===radix.Dialog.Root,true);
    check('accordion subpath identity', require('library-under-test/accordion').Root===radix.Accordion.Root,true);
  });
  await record('native ESM entry and subpath exports',async check=>{
    const radix=await import('library-under-test');
    const dialog=await import('library-under-test/dialog');
    check('ESM namespace',!!radix.Dialog.Root,true);
    check('ESM subpath identity',radix.Dialog.Root===dialog.Root,true);
  });
  for(const file of fs.readdirSync(__dirname).filter(f=>/^case-\d+.*\.cjs$/.test(f)).sort()) {
    const name=file.replace(/\.cjs$/,'');
    await record(name,async(check,assertions)=>{
      const h=createHarness(dom);
      for(const method of ['check','checkTruthy','checkFalsy','checkIncludes','checkMatch']) {
        const original=h[method];
        h[method]=(...args)=>{
          const [label,actual,expected]=args; let error,value;
          try{value=original(...args);}catch(e){error=e;}
          assertions.push({name:label,status:error?'failed':'passed',actual:(actual && typeof actual==='object' ? inspect(actual,{depth:1,maxArrayLength:20}) : actual??null),expected:expected instanceof RegExp?String(expected):expected??({'checkTruthy':'truthy','checkFalsy':'falsy'}[method]||null)});
          if(error)throw error;return value;
        };
      }
      try{await require('./'+file).run(h);}finally{h.unmount();dom.window.document.body.innerHTML='';}
    });
  }
  dom.window.close();
  if(config.rendererSmoke)await record('real Chromium renderer interactions',async(check,assertions)=>{
    const value=await config.rendererSmoke(); assertions.push(...value.assertions);check('renderer error',value.error||null,null);check('renderer failures',value.assertions.filter(a=>a.status!=='passed').length,0);
  });
  r.expectedTotal=12+(config.rendererSmoke?1:0);r.total=r.results.length;r.pass=r.results.filter(x=>x.status==='passed').length;r.fail=r.results.filter(x=>x.status==='failed').length;r.notRun=r.expectedTotal-r.total;r.status=r.pass===r.expectedTotal?'passed':'failed';
  return r;
};
