'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert/strict'),crypto=require('crypto');
const config=require('./config.json');
const root=path.join(__dirname,'node_modules/library-under-test');
const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json')));
assert.equal(pkg.name,config.packageName);assert.equal(pkg.version,config.packageVersion);
for(const [file,hash] of Object.entries(config.files))assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex'),hash,file);
require('./shared/suite.cjs').run(config).then(r=>{console.log(JSON.stringify(r,null,2));assert.equal(r.status,'passed');assert.equal(r.pass,12);}).catch(e=>{console.error(e);process.exitCode=1});
