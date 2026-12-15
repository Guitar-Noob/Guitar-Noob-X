process.env.TEST_ONLY='1'
const server=require('./server.cjs'),{chromium}=require('playwright-core'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.LOCALAPPDATA+'/Google/Chrome/Application/chrome.exe'})
 try{
  const p=await browser.newPage({viewport:{width:1650,height:990}})
  p.setDefaultTimeout(15000)
  const errors=[],banks=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',r=>{if(r.url().endsWith('.sf2'))banks.push(r.url())})
  await p.goto('http://127.0.0.1:'+server.address().port)
  await p.waitForSelector('#startPage[open]')
  await p.waitForTimeout(1200)
  assert.equal(banks.length,0)
  if(process.argv[2])await p.setInputFiles('#file',process.argv[2])
  else await p.click('#example')
  await p.waitForFunction(()=>score&&api.tickCache&&!$('play').disabled&&api.renderer.boundsLookup)
  assert.equal(banks.length,1)
  for(const width of [1650,1150,840]){
   await p.setViewportSize({width,height:990})
   await p.evaluate(()=>document.fonts.ready)
   assert.equal(await p.evaluate(()=>document.querySelector('aside').scrollWidth<=document.querySelector('aside').clientWidth),true)
   assert.equal(await p.evaluate(()=>getComputedStyle($('accidentals').firstChild).fontFamily),'Music')
  }
  await p.setViewportSize({width:1650,height:990})
  await p.click('#play')
  await p.waitForFunction(()=>rack?.limit&&api.playerState===1)
  await p.evaluate(()=>{window.initialRack=rack})
  for(let n=0;n<3;n++){
   await p.waitForTimeout(500)
   await p.click('#play')
   await p.waitForFunction(()=>api.playerState===0&&rack.source.context.state==='suspended')
   const tick=await p.evaluate(()=>api.tickPosition)
   await p.click('#play')
   await p.waitForFunction(t=>api.playerState===1&&rack.source.context.state==='running'&&api.tickPosition>t+100,tick)
   assert(await p.evaluate(()=>rack===initialRack))
  }
  await p.click('#stop')
  await p.waitForFunction(()=>rack.source.context.state==='suspended')
  await p.evaluate(()=>{
   window.stalls=[]
   new PerformanceObserver(records=>stalls.push(...records.getEntries().map(x=>x.duration))).observe({entryTypes:['longtask']})
  })
  await p.waitForTimeout(Number(process.env.IDLE_MS)||5000)
  const tasks=await p.evaluate(()=>stalls)
  console.log('Idle tasks >=50ms:',tasks)
  assert(!tasks.some(ms=>ms>=500))
  assert.deepEqual(errors,[])
  console.log('Bank deferred, panel fits, rack reused, resume and idle passed')
 }finally{await browser.close();server.close()}
})()
