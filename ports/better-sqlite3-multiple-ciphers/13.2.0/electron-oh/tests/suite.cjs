'use strict';
const fs=require('fs'),path=require('path'),crypto=require('crypto'),assert=require('assert/strict');
const cases=[];let Database,config,work,root,loaded;
function test(name,expected,fn){cases.push({name,expected,fn});}
function db(fn,file=':memory:',options){const d=new Database(file,options);try{return fn(d);}finally{d.close();}}
function filename(name){return path.join(work,name);}
test('package identity and complete file hashes',true,()=>{
 const p=JSON.parse(fs.readFileSync(path.join(root,'package.json')));
 if(config.phase==='candidate'){const result=require(path.join(root,'install.cjs'))();assert.deepStrictEqual(result,{mode:'bundled-ohos',platform:process.platform,arch:process.arch});config.targetInstallScriptResult=result;}
 return p.name===config.packageName&&p.version===config.packageVersion&&Object.entries(config.libraryFiles).every(([f,h])=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,f))).digest('hex')===h);
});
test('native default loading and actual module hash',true,()=>{
 db(d=>d.prepare('SELECT 1').get());loaded=Object.keys(require.cache).find(p=>p.endsWith('.node')&&(/bs3mc|better_sqlite|electron-oh|openharmony/.test(p)));
 if(!loaded)throw Error('native module path not observed');
 const h=crypto.createHash('sha256').update(fs.readFileSync(loaded)).digest('hex');return Object.values(config.libraryFiles).includes(h);
});
test('CRUD and named bindings',[[1,'updated']],()=>db(d=>{d.exec('CREATE TABLE t(id INTEGER PRIMARY KEY,name TEXT)');d.prepare('INSERT INTO t(name) VALUES(@name)').run({name:'first'});d.prepare('INSERT INTO t(name) VALUES(?)').run('second');d.prepare('UPDATE t SET name=? WHERE id=?').run('updated',1);d.prepare('DELETE FROM t WHERE id=?').run(2);return d.prepare('SELECT * FROM t').raw().all();}));
test('persistent reopen and read-only rejection',[7,'SQLITE_READONLY'],()=>{const f=filename('reopen.db');db(d=>d.exec('CREATE TABLE t(x);INSERT INTO t VALUES(7)'),f);return db(d=>{let code;try{d.exec('INSERT INTO t VALUES(8)');}catch(e){code=e.code;}return[d.prepare('SELECT x FROM t').pluck().get(),code];},f,{readonly:true});});
test('transaction modes and rollback',[4,4,true,true,true],()=>db(d=>{const log=[];d.close();const x=new Database(':memory:',{verbose:s=>log.push(s)});try{x.exec('CREATE TABLE t(x)');const tx=x.transaction(v=>{x.prepare('INSERT INTO t VALUES(?)').run(v);return v;});tx(1);tx.deferred(2);tx.immediate(3);const value=tx.exclusive(4);assert.throws(x.transaction(()=>{x.exec('INSERT INTO t VALUES(5)');throw Error('rollback');}));return[value,x.prepare('SELECT count(*) FROM t').pluck().get(),log.includes('BEGIN DEFERRED'),log.includes('BEGIN IMMEDIATE'),log.includes('BEGIN EXCLUSIVE')];}finally{x.close();}}));
test('nested transaction savepoint rollback',[1,3],()=>db(d=>{d.exec('CREATE TABLE t(x)');d.transaction(()=>{d.exec('INSERT INTO t VALUES(1)');assert.throws(d.transaction(()=>{d.exec('INSERT INTO t VALUES(2)');throw Error('nested');}));d.exec('INSERT INTO t VALUES(3)');})();return d.prepare('SELECT x FROM t').pluck().all();}));
test('AES256 encryption hides header and wrong key fails',[true,'SQLITE_NOTADB',42],()=>{const f=filename('aes.db');db(d=>{d.pragma("cipher='aes256cbc'");d.key(Buffer.from('secret'));d.exec('CREATE TABLE t(x);INSERT INTO t VALUES(42)');},f);const hidden=fs.readFileSync(f).subarray(0,16).toString()!=='SQLite format 3\0';let code;db(d=>{d.pragma("cipher='aes256cbc'");d.key(Buffer.from('wrong'));try{d.prepare('SELECT * FROM t').get();}catch(e){code=e.code;}},f);return[hidden,code,db(d=>{d.pragma("cipher='aes256cbc'");d.key(Buffer.from('secret'));return d.prepare('SELECT x FROM t').pluck().get();},f)];});
test('SQLCipher legacy configuration roundtrip','encrypted',()=>{const f=filename('sqlcipher.db');const open=fn=>db(d=>{d.pragma("cipher='sqlcipher'");d.pragma('legacy=4');d.pragma("key='passphrase'");return fn(d);},f);open(d=>d.exec("CREATE TABLE t(x);INSERT INTO t VALUES('encrypted')"));return open(d=>d.prepare('SELECT x FROM t').pluck().get());});
test('binary rekey persists new key',[0,0,9],()=>{const f=filename('rekey.db');let a,b;db(d=>{a=d.key(Buffer.from('old'));d.exec('CREATE TABLE t(x);INSERT INTO t VALUES(9)');b=d.rekey(Buffer.from('new'));},f);return[a,b,db(d=>{d.key(Buffer.from('new'));return d.prepare('SELECT x FROM t').pluck().get();},f)];});
test('encryption rejects non-Buffer key',true,()=>db(d=>{assert.throws(()=>d.key(123),TypeError);return true;}));
test('scalar function and argument checks',[16,null,true],()=>db(d=>{d.function('add2',(a,b)=>a+b);d.function('empty',{varargs:true},()=>{});assert.throws(()=>d.prepare('SELECT add2(1,2,3)').get());return[d.prepare('SELECT add2(12,4)').pluck().get(),d.prepare('SELECT empty(1,2)').pluck().get(),true];}));
test('aggregate and window inverse',[6,[1,3,5],6,3,'123','6',6,true,9],()=>db(d=>{
 d.exec('CREATE TABLE t(x);INSERT INTO t VALUES(1),(2),(3)');
 d.aggregate('sumall',{start:0,step:(a,b)=>a+b});d.aggregate('winsum',{start:0,step:(a,b)=>a+b,inverse:(a,b)=>a-b});
 d.aggregate('nullseed',{start:null,step:(a,b)=>(a===null?0:a)+b});
 d.aggregate('undefinedseed',{start:()=>undefined,step:(_a,b)=>b});
 d.aggregate('stringseed',{start:'',step:(a,b)=>a+b});
 d.aggregate('bigseed',{start:0n,step:(a,b)=>a+BigInt(b)});
 d.aggregate('objectseed',{start:()=>({sum:0}),step:(a,b)=>{a.sum+=b;},result:a=>a.sum});
 d.aggregate('throwseed',{start:()=>{throw undefined;},step:(a,_b)=>a});let caught=false;
 try{d.prepare('SELECT throwseed(x) FROM t').get();}catch(e){caught=e===undefined;}
 const scalar=name=>d.prepare('SELECT '+name+'(x) FROM t').pluck().get();
 return[scalar('sumall'),d.prepare('SELECT winsum(x) OVER(ORDER BY x ROWS BETWEEN 1 PRECEDING AND CURRENT ROW) FROM t').pluck().all(),scalar('nullseed'),scalar('undefinedseed'),scalar('stringseed'),d.prepare('SELECT bigseed(x) FROM t').safeIntegers().pluck().get().toString(),scalar('objectseed'),caught,d.prepare('SELECT 9').pluck().get()];
}));
test('parameterized virtual table',[5,6,7],()=>db(d=>{d.table('seq',{columns:['value'],parameters:['length','start'],*rows(length,start=0){for(let n=start;n<start+length;n++)yield {value:n};}});return d.prepare('SELECT value FROM seq(3,5)').pluck().all();}));
test('WAL checkpoint and journal transition',['wal',true,true,0,'delete',false],()=>db(d=>{const f=filename('wal.db');const mode=d.pragma('journal_mode=WAL',{simple:true});d.exec('CREATE TABLE t(x);INSERT INTO t VALUES(1)');const wal=fs.existsSync(f+'-wal'),shm=fs.existsSync(f+'-shm'),cp=d.pragma('wal_checkpoint(RESTART)')[0];return[mode,wal,shm,cp.busy,d.pragma('journal_mode=DELETE',{simple:true}),fs.existsSync(f+'-wal')];},filename('wal.db')));
test('query plan and bytecode',[true,true],()=>db(d=>{d.exec('CREATE TABLE t(id INTEGER PRIMARY KEY)');return[d.explain('SELECT * FROM t WHERE id=?').every(r=>typeof r.opcode==='string'),/SEARCH|SCAN/.test(d.explain('QUERY PLAN SELECT * FROM t WHERE id=?')[0].detail)];}));
test('online backup and progress',[0,true,[1,2,3]],async()=>{const d=new Database(filename('backup-source.db'));try{d.exec('CREATE TABLE t(x);INSERT INTO t VALUES(1),(2),(3)');let called=false;const f=filename('backup.db');const r=await d.backup(f,{progress(p){called=typeof p.totalPages==='number';return 100;}});return[r.remainingPages,called,db(b=>b.prepare('SELECT x FROM t').pluck().all(),f,{readonly:true})];}finally{d.close();}});
test('serialization and Buffer reopen',[true,true,17],()=>db(d=>{d.exec('CREATE TABLE t(x);INSERT INTO t VALUES(17)');const buf=d.serialize();return db(b=>[Buffer.isBuffer(buf),b.memory,b.prepare('SELECT x FROM t').pluck().get()],buf);}));
test('constraint error class and extended code',[true,'SQLITE_CONSTRAINT_UNIQUE'],()=>db(d=>{d.exec('CREATE TABLE t(x UNIQUE);INSERT INTO t VALUES(1)');try{d.exec('INSERT INTO t VALUES(1)');}catch(e){return[e instanceof Database.SqliteError,e.code];}}));
test('BigInt Buffer null and real binding',['1006028374637854687',[1,2,3],null,3.5],()=>db(d=>{d.exec('CREATE TABLE t(a,b,c,d)');d.prepare('INSERT INTO t VALUES(?,?,?,?)').run(1006028374637854687n,Buffer.from([1,2,3]),null,3.5);const r=d.prepare('SELECT * FROM t').safeIntegers().get();return[r.a.toString(),Array.from(r.b),r.c,r.d];}));
test('pluck raw expand iterate and columns',[[1,2],[[1,'a'],[2,'b']],true,2,['id','name']],()=>db(d=>{d.exec("CREATE TABLE t(id,name);INSERT INTO t VALUES(1,'a'),(2,'b')");return[d.prepare('SELECT id FROM t').pluck().all(),d.prepare('SELECT * FROM t').raw().all(),d.prepare('SELECT * FROM t').expand().get().t.name==='a',[...d.prepare('SELECT * FROM t').iterate()].length,d.prepare('SELECT * FROM t').columns().map(x=>x.name)];}));
test('loadExtension and missing library error',[4,'SQLITE_ERROR'],()=>db(d=>{const ext=config.targetId==='node'?path.join(root,'prebuilds/test_extension.so'):['/data/storage/el1/bundle/electron/libs/arm64/bs3mc_test_extension.so','/data/storage/el1/bundle/libs/arm64/bs3mc_test_extension.so'].find(p=>fs.existsSync(p));d.loadExtension(ext);let code;try{d.loadExtension(ext+'-missing');}catch(e){code=e.code;}return[d.prepare('SELECT testExtensionFunction(NULL,123,99,2)').pluck().get(),code];}));
test('file descriptor database and journal',6,()=>{const f=filename('fd.db');const fd=fs.openSync(f,'w+'),journalFd=fs.openSync(f+'-journal','w+');try{return db(d=>{d.exec('CREATE TABLE t(x);INSERT INTO t VALUES(1),(2),(3)');return d.prepare('SELECT sum(x) FROM t').pluck().get();},fd,{journalFd});}finally{fs.closeSync(fd);fs.closeSync(journalFd);}});
test('unsafeMode restores iteration guard',[true,true,true],()=>db(d=>{d.exec('CREATE TABLE t(x)');const read=d.prepare('SELECT 1'),write=d.prepare('INSERT INTO t VALUES(0)');let a=false,b=false,c=false;for(const r of read.iterate()){try{write.run();}catch(e){a=e instanceof TypeError;}}d.unsafeMode();for(const r of read.iterate()){write.run();b=true;}d.unsafeMode(false);for(const r of read.iterate()){try{write.run();}catch(e){c=e instanceof TypeError;}}return[a,b,c];}));
test('close releases connection and rejects reuse',[false,true],()=>{const d=new Database(':memory:');d.close();assert.throws(()=>d.prepare('SELECT 1'),TypeError);return[d.open,true];});
test('Worker default binding isolation persistence and clean exit',[true,'undefined',2,2,5,0,true],async()=>{
 const f=filename('worker.db'),d=new Database(f);d.exec('CREATE TABLE t(x)');const stmt=d.prepare('SELECT 1');stmt.constructor.foo=5;
 try{return await new Promise((resolve,reject)=>{const {Worker}=require('worker_threads');const w=new Worker(path.join(__dirname,'worker.cjs'),{workerData:{packageName:config.packageName,file:f,hashes:config.libraryFiles}});let m;const timer=setTimeout(()=>{w.terminate();reject(Error('Worker exit timeout'));},15000);w.once('message',x=>m=x);w.once('error',e=>{clearTimeout(timer);reject(e);});w.once('exit',code=>{clearTimeout(timer);if(!m||m.error)return reject(Error(m&&m.error||'missing Worker result'));resolve([m.ok,m.sawFoo,m.changes,d.prepare('SELECT count(*) FROM t').pluck().get(),stmt.constructor.foo,code,m.nativeHashMatches]);});});}finally{delete stmt.constructor.foo;d.close();}
});
async function run(c,out){
 config=c;const startedAt=new Date().toISOString(),runId='bs3mc-'+Date.now()+'-'+process.pid+'-'+crypto.randomBytes(4).toString('hex');
 work=path.join(out,runId+'-db');fs.mkdirSync(work,{recursive:true});const results=[];let loadError;
 try{root=path.dirname(require.resolve(config.packageName+'/package.json'));Database=require(config.packageName);}catch(e){loadError=e;}
 let nativeError;
 for(const item of cases){fs.writeFileSync(path.join(out,"progress.json"),JSON.stringify({runId,pid:process.pid,case:item.name,completed:results}));const start=Date.now();let actual=null,error=null,status='passed';
  if((loadError||nativeError)&&results.length>=2){status='not-run';error={message:'native load prerequisite failed'};}
  else try{if(loadError)throw loadError;actual=await item.fn();assert.deepStrictEqual(actual,item.expected);}catch(e){status='failed';error={name:e&&e.name||typeof e,message:e&&e.message||String(e),stack:e&&e.stack};if(item===cases[1])nativeError=e;}
  results.push({name:item.name,status,expected:item.expected,actual,durationMs:Date.now()-start,...(error?{error}:{})});
 }
 const pass=results.filter(x=>x.status==='passed').length,fail=results.filter(x=>x.status==='failed').length,notRun=results.filter(x=>x.status==='not-run').length;
 const report={...config,runId,pid:process.pid,startedAt,completedAt:new Date().toISOString(),versions:process.versions,platform:process.platform,arch:process.arch,loadedNative:loaded||null,expectedTotal:cases.length,total:results.length,pass,fail,notRun,status:fail||notRun?'failed':'passed',results};
 const raw=JSON.stringify(report,null,2)+'\n';fs.writeFileSync(path.join(out,runId+'.json'),raw);const temp=path.join(out,'latest-'+runId+'.tmp');fs.writeFileSync(temp,raw);fs.renameSync(temp,path.join(out,'latest.json'));console.log('BS3MCPORT_RESULT '+JSON.stringify(report));return report;
}
module.exports={run,cases:cases.map(({name,expected})=>({name,expected,required:true}))};
