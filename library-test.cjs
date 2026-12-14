process.env.TEST_ONLY='1'
const server=require('./server.cjs'),{chromium}=require('playwright-core'),assert=require('node:assert')
;(async()=>{
const browser=await chromium.launch({executablePath:process.env.LOCALAPPDATA+'/Google/Chrome/Application/chrome.exe'})
try{
 const p=await browser.newPage()
 p.setDefaultTimeout(4500)
 await p.addInitScript(()=>{
 const bridge=window.chrome.webview=new EventTarget()
 bridge.postMessage=msg=>{
 if(msg==='ready'||msg==='scan'){
 bridge.dispatchEvent(new MessageEvent('message',{data:{reset:true}}))
 bridge.dispatchEvent(new MessageEvent('message',{data:{items:Array.from({length:67},(_,i)=>({path:'C:\\Музыка\\Тест '+i+'.gp',modified:i})),done:true}}))
 }else if(msg.startsWith('score|')){window.chosen=msg.slice(6);openNative(window.binary)}
 }
 })
 await p.goto('http://127.0.0.1:'+server.address().port)
 await p.evaluate(data=>window.binary=data,require('fs').readFileSync('GuitarNoob-Test.gp','base64'))
 assert.equal(await p.innerText('#libCount'),'67')
 await p.click('#libNext')
 assert.equal(await p.locator('#libRows button').count(),17)
 await p.fill('#libSearch','тест 63')
 await p.click('#libRows button')
 await p.waitForSelector('#score svg')
 assert.equal(await p.evaluate(()=>chosen),'C:\\Музыка\\Тест 63.gp')
 console.log('Library search, paging and opening passed')
}finally{await browser.close();server.close()}
})()
