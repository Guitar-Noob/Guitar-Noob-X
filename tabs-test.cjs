process.env.TEST_ONLY='1'
const server=require('./server.cjs'),{chromium}=require('playwright-core'),assert=require('node:assert/strict'),fs=require('fs')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.LOCALAPPDATA+'/Google/Chrome/Application/chrome.exe'})
 try{
 const p=await browser.newPage({viewport:{width:1550,height:900}})
 p.setDefaultTimeout(12000)
 const errors=[]
 p.on('pageerror',e=>{errors.push(e);console.error(e.stack)})
 await p.goto('http://127.0.0.1:'+server.address().port)

 await p.setInputFiles('#file',[process.env.USERPROFILE+'/Downloads/Interstellar.gp',process.env.USERPROFILE+'/Downloads/Game Of Thrones.gp'])
 await p.waitForFunction(()=>documentsList.length===2)
 await p.waitForTimeout(650)
 await p.evaluate(()=>{edit(()=>score.title='Test',()=>score.title='Old');api.tickPosition=1800})
 await p.waitForTimeout(250)
 await p.click('#documents div:first-child button:first-child')
 await p.waitForTimeout(650)
 assert(await p.evaluate(()=>anyDirty()&&!dirty))
 await p.click('#documents div:nth-child(2) button:first-child')
 await p.waitForTimeout(850)
 console.log(await p.evaluate(()=>[score.title,historyStack.length,api.tickPosition]))
 assert(await p.evaluate(()=>dirty&&historyStack.length===1&&score.title==='Test'&&api.tickPosition>0))
 await p.click('#undo')
 assert.equal(await p.evaluate(()=>score.title),'Old')
 p.on('dialog',d=>d.accept())
 await p.click('#documents .active button:last-child')
 await p.waitForTimeout(300)
 await p.click('#documents .active button:last-child')
 await p.click('#example')
 await p.waitForTimeout(500)
 assert.equal(errors.length,0)
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
