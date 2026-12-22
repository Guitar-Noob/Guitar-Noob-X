const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process')
const root=path.resolve(__dirname,'..'),out=path.join(__dirname,'ui')
const from=rel=>path.join(root,rel),dest=rel=>path.join(out,rel)
fs.mkdirSync(out,{recursive:true})
const localized=from('Desktop/obj/native-localized')
execFileSync('python',['tools/localize.py',localized],{cwd:root})
for(const rel of ['font','soundfont','alphaTab.min.js']){
 fs.cpSync(from('node_modules/@coderline/alphatab/dist/'+rel),dest('lib/'+rel),{recursive:true})
}
for(const name of ['icons.js','riff.svg','strings.bin','language.js'])fs.copyFileSync(from('public/'+name),dest(name))
for(const en of [false,true]){
 const dir=en?path.join(localized,'www'):from('public')
 for(const name of ['index.html','app.js','tabs.js','studio.js','style.css','tuner.js']){
  const filename=en?name.replace('.','.en.'):name
  let text=fs.readFileSync(path.join(dir,filename),'utf8')
  if(name==='index.html'){
   text=text.replace(/<dialog id="startPage"[\s\S]*?<\/dialog>/,'<div id="desktop"></div>')
    .replace(/<script src="lib\/alphaTab.min.js"[\s\S]*$/,'<link rel="stylesheet" href="desktop.css"><script src="desktop.js"></script></html>')
  }
  if(name==='app.js'){
   text=text.replace('window.chrome?.webview','window.gnx').replace("'/acoustic.sf2'","window.gnx.bank")
    .replace('setupLibrary(host)','').replace(/function setupLibrary\(bridge\)[\s\S]*?function displayBeatInfo/,'function displayBeatInfo')
  }
  if(name==='studio.js')text=text.replace('1.6.3','1.7.1 · Rust + React')
  fs.writeFileSync(dest(filename),text)
 }
}
require('esbuild').buildSync({entryPoints:[path.join(__dirname,'desktop.jsx')],outfile:dest('desktop.js'),bundle:true,minify:true,jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'}})
