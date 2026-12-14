const fs=require('fs'),path=require('path'),esbuild=require(process.env.ESBUILD_PATH);
const root=process.argv[2],changes=[];
function walk(dir,inherited){let type=inherited;const manifest=path.join(dir,'package.json');if(fs.existsSync(manifest)){const p=JSON.parse(fs.readFileSync(manifest));type=p.type||'commonjs';if(p.type==='module'){p.type='commonjs';fs.writeFileSync(manifest,JSON.stringify(p,null,2)+'\n');changes.push({path:path.relative(root,manifest),operation:'type commonjs'});}}
for(const f of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,f.name);if(f.isDirectory())walk(file,type);else if(f.name.endsWith('.js')&&type==='module'){const source=fs.readFileSync(file,'utf8'),out=esbuild.transformSync(source,{format:'cjs',platform:'node',target:'node20',sourcefile:path.relative(root,file),logLevel:'silent'});if(out.warnings.length)throw Error(JSON.stringify(out.warnings));fs.writeFileSync(file,out.code);changes.push({path:path.relative(root,file),operation:'ESM to CommonJS'});}}
}
walk(root,'commonjs');fs.writeFileSync(process.argv[3],JSON.stringify({esbuild:esbuild.version,changes},null,2));console.log('converted',changes.length);
