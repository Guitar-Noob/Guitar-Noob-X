process.env.TEST_ONLY='1'
const server=require('./server.cjs'),{chromium}=require('playwright-core'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.LOCALAPPDATA+'/Google/Chrome/Application/chrome.exe'})
 try{
 const p=await browser.newPage({viewport:{width:1650,height:990}})
 const errors=[]
 p.on('pageerror',e=>{errors.push(e);console.error(e.stack)})
 await p.goto('http://127.0.0.1:'+server.address().port)
 await p.click('#example')
 await p.waitForSelector('#score svg')
 await p.locator('aside').screenshot({path:'palette.png'})
 await p.click('#voices button:nth-child(2)')
 assert.equal(await p.evaluate(()=>voiceIndex),1)
 await p.keyboard.press('3')
 await p.click('#voices button:first-child')
 await p.click('#play')
 await p.waitForFunction(()=>rack?.limit&&api.playerState===1)
 console.log('Rack',await p.evaluate(()=>[rack.drive,rack.room,rack.body.gain.value,rack.limit.reduction,document.querySelectorAll('aside button').length]))
 const peak=await p.evaluate(async()=>{
 const node=rack.source.context.createAnalyser()
 rack.limit.connect(node)
 let peak=0
 const data=new Float32Array(node.fftSize)
 for(let i=0;i<20;i++){
 await new Promise(r=>setTimeout(r,60))
 node.getFloatTimeDomainData(data)
 peak=Math.max(peak,...data.map(Math.abs))
 }
 return peak
 })
 console.log('peak',peak)
 assert(peak>0&&peak<=1)
 await p.click('#stop')
 assert.equal(errors.length,0)
 }finally{await browser.close();server.close()}
})()
