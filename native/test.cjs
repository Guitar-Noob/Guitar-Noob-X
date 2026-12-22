const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.LOCALAPPDATA+'/Google/Chrome/Application/chrome.exe'})
 const server=require('node:http').createServer((req,res)=>{
  const name=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html'
  const file=name==='acoustic.sf2'?path.join(__dirname,'../public',name):path.join(__dirname,'ui',name)
  if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return}
  res.setHeader('Content-Type',({html:'text/html',css:'text/css',js:'text/javascript',svg:'image/svg+xml'})[name.split('.').pop()]||'application/octet-stream')
  fs.createReadStream(file).pipe(res)
 })
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 try{
  for(const language of ['ru','en']){
   const p=await browser.newPage({viewport:{width:1250,height:780}})
   p.setDefaultTimeout(15000)
   const errors=[]
   p.on('pageerror',e=>{console.error(e.stack);errors.push(e.message)})
   await p.addInitScript(language=>{
    window.log=[]
    window.__TAURI__={core:{invoke:async(cmd,args)=>{
     if(cmd==='boot')return {language,bank:'/acoustic.sf2'}
     if(cmd==='microphones')return ['Test input']
     if(cmd==='mic_start'||cmd==='mic_stop'){log.push(cmd);return}
     if(cmd==='mic_read')return [12000,Array.from({length:2048},(_,i)=>.25*Math.sin(i*110*Math.PI/6000))]
     log.push(args.msg)
     if(args.msg==='ready')window.receive({payload:{items:[{path:'D:/Music/Riff.gp',modified:1234567890}],done:true}})
    },convertFileSrc:x=>x},event:{listen:async(_,callback)=>{window.receive=callback}}}
   },language)
   await p.goto('http://127.0.0.1:'+server.address().port+'/index.html')
   await p.waitForSelector('.fileList strong')
   await p.waitForFunction(()=>typeof openTuner==='function')
   assert.equal(await p.innerText('.fileList strong'),'Riff')
   await p.fill('.filters input','nomatches')
   await p.waitForSelector('.fileList p')
   await p.fill('.filters input','')
   await p.click('#homeTuner')
   await p.waitForFunction(()=>document.querySelector('#tunerInput').length===2)
   assert(!await p.evaluate(()=>log.includes('mic_start')))
   await p.click('#tunerStart')
   await p.waitForFunction(()=>document.querySelector('#tunerNote').textContent==='A2')
   await p.click('#tunerStrings button:nth-child(2)')
   await p.click('#tunerPlay')
   await p.waitForFunction(()=>!!referenceVoice)
   await p.keyboard.press('Escape')
   await p.waitForFunction(()=>log.includes('mic_stop'))
   await p.click('#example')
   await p.waitForSelector('#score svg')
   await p.waitForFunction(()=>api.isReadyForPlayback)
   await p.keyboard.press('Control+s')
   assert(await p.evaluate(()=>log.some(x=>x.startsWith('save|'))))
   await p.click('#goStart')
   await p.waitForSelector('#startPage[open]')
   if(language==='ru')await p.screenshot({path:path.join(__dirname,'../Desktop/obj/native-ui.png')})
   assert.deepEqual(errors,[])
   await p.close()
   console.log(language,'OK')
  }
 }finally{await browser.close();server.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
