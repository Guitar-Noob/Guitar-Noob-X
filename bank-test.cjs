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
 await p.click('#example')
 await p.waitForSelector('#score svg')
 await p.click('#play')
 await p.waitForFunction(()=>rack?.limit&&api.playerState===1)
 await p.click('#stop')
 await p.waitForTimeout(250)
 const electric=process.argv.includes('--electric')
 const voices=electric
  ? [['basic',30,'stock'],...['jazz','clean','muted','crunch','metal'].map((title,i)=>['recorded',26+i,title])]
  : [['recorded',25,'steel'],['basic',25,'before'],['recorded',24,'nylon']]
 for(const [bank,program,title] of voices){
 if(await p.inputValue('#soundBank')!==bank){
 await p.selectOption('#soundBank',bank)
 await p.waitForFunction(()=>!bankChange)
 }
 if(await p.inputValue('#program')!==String(program)){
 await p.selectOption('#program',String(program))
 await p.waitForTimeout(600)
 }
 await p.click('#play')
 await p.waitForFunction(()=>api.playerState===1)
 const data=await p.evaluate(async duration=>{
 routeSound()
 const ctx=rack.source.context,proc=ctx.createScriptProcessor(2048,2,1),blocks=[]
 proc.onaudioprocess=e=>{const a=e.inputBuffer.getChannelData(0),b=e.inputBuffer.getChannelData(1);blocks.push(Int16Array.from(a,(v,j)=>Math.min(32767,Math.max(-32768,(v+b[j])*16383))))}
 rack.limit.connect(proc);proc.connect(ctx.destination)
 await new Promise(r=>setTimeout(r,duration))
 proc.disconnect();rack.limit.disconnect(proc)
 return {audio:blocks.map(b=>btoa(String.fromCharCode(...new Uint8Array(b.buffer)))),rate:ctx.sampleRate}
 },electric?3400:8600)
 await p.click('#stop')
 const raw=Buffer.concat(data.audio.map(x=>Buffer.from(x,'base64')))
 const samples=new Int16Array(raw.buffer,raw.byteOffset,raw.length/2)
 const rms=Math.sqrt(samples.reduce((a,x)=>a+x*x,0)/samples.length)/32768
 console.log(title,rms,raw.length,data.rate)
 assert(rms>.001)
 assert(samples.every(v=>Math.abs(v)<30000))
 fs.writeFileSync('Desktop/obj/'+title+'.pcm',raw)
 }
 assert.equal(errors.length,0)
 }finally{await browser.close();server.close()}
})()
