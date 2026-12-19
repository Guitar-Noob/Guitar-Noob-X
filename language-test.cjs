process.env.TEST_ONLY='1'
const assert=require('node:assert/strict'),{chromium}=require('playwright-core')
const path=require('node:path'),fs=require('node:fs')
const root=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'gnx-translation-'))
require('node:child_process').execFileSync('python',['tools/localize.py',root])
const server=require('./server.cjs')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.LOCALAPPDATA+'/Google/Chrome/Application/chrome.exe'})
 try{
  for(const en of [true,false]){
   const p=await browser.newPage({viewport:{width:1320,height:850}})
   p.setDefaultTimeout(25000)
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   await p.route(/\/[\w]+\.en\.(js|html|css)$/,route=>route.fulfill({path:path.join(root,'www',path.basename(route.request().url()))}))
   await p.addInitScript(()=>{
    window.sent=[]
    const bridge=window.chrome.webview=new EventTarget()
    bridge.postMessage=msg=>sent.push(msg)
   })
   await p.goto('http://127.0.0.1:'+server.address().port+(en?'/index.en.html':'/'))
   await p.waitForSelector('#changeLanguage')
   assert.equal(await p.innerText('h1'),en?'My scores':'Мои партитуры')
   await p.click('#changeLanguage')
   assert.equal(await p.evaluate(()=>sent.at(-1)),en?'language|ru|now':'language|en|now')
   await p.click('#fromSong')
   assert.match(await p.innerText('#studio'),en?/Detection threshold/:/Порог распознавания/)
   await p.click('#studio .toolTitle button')
   await p.click('#example')
   await p.waitForSelector('#score svg')
   assert.equal(await p.evaluate(()=>score.title),en?'Evening Riff':'Вечерний рифф')
   assert.equal(await p.innerText('#menus summary:first-child >> nth=0'),en?'File':'Файл')
   p.on('dialog',d=>d.accept())
   await p.evaluate(()=>document.querySelector('#switchLanguage').click())
   assert.equal(await p.evaluate(()=>sent.at(-1)),en?'language|ru|later':'language|en|later')
   assert.equal(await p.evaluate(()=>documentsList.length),1)
   assert.deepEqual(errors,[])
   if(en&&process.env.GNX_SCREEN)await p.screenshot({path:process.env.GNX_SCREEN})
   await p.close()
  }
  console.log('Both languages: home, import, score, menu and deferred switch passed')
 }finally{await browser.close();server.close();fs.rmSync(root,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1;server.close()})
