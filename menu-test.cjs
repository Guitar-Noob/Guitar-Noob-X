process.env.TEST_ONLY='1'
const server=require('./server.cjs'),{chromium}=require('playwright-core')
;(async()=>{
 const assert=require('node:assert/strict'),errors=[]
 const browser=await chromium.launch({executablePath:process.env.LOCALAPPDATA+'/Google/Chrome/Application/chrome.exe'})
 try{
 const p=await browser.newPage()
 p.setDefaultTimeout(5000)
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto('http://127.0.0.1:'+server.address().port)
 await p.click('#example')
 await p.waitForSelector('#score svg')
 for(const w of [1920,1481,1366,1280,1151,1112,840]){
 await p.setViewportSize({width:w,height:860})
 assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth),'Overflow at '+w)
 }
 await p.waitForFunction(()=>!document.querySelector('#play').disabled)
 await p.click('#tuneUp')
 await p.click('#lastBar')
 assert.deepEqual(await p.evaluate(()=>[transposeSteps,m]),[1,3])
 await p.click('#tuneDown')
 assert.equal(await p.locator('#menus summary').count(),12)
 await p.click('#mixTool')
 await p.waitForSelector('#studio[open]')
 await p.keyboard.press('Escape')
 await p.click('#documents > button')
 await p.click('#homeTabs button')
 assert.deepEqual(errors,[])
 console.log('Toolbar OK')
 }finally{await browser.close();server.close()}
})()