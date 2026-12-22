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
 const programId=process.argv.includes('--electric')?30:25
 for(const [bank,program,title] of [['recorded',programId,'steel'],['recorded',programId,'max'],['recorded',programId,'mono']]){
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
 const data=await p.evaluate(async mode=>{
 for(const k of soundControls){
  if(mode!=='steel'){$(k).value=mode==='max'?100:0;$(k).oninput()}
 }
 routeSound()
 const ctx=rack.source.context,proc=ctx.createScriptProcessor(2048,2,1),blocks=[]
 proc.onaudioprocess=e=>{const a=e.inputBuffer.getChannelData(0),b=e.inputBuffer.getChannelData(1);blocks.push(Float32Array.from({length:a.length*2},(_,j)=>(j%2?b:a)[j>>1]))}
 rack.limit.connect(proc);proc.connect(ctx.destination)
 await new Promise(r=>setTimeout(r,8600))
 proc.disconnect();rack.limit.disconnect(proc)
 return {audio:blocks.map(b=>btoa(String.fromCharCode(...new Uint8Array(b.buffer)))),rate:ctx.sampleRate}
 },title)
 await p.click('#stop')
 const raw=Buffer.concat(data.audio.map(x=>Buffer.from(x,'base64')))
 const samples=new Float32Array(raw.buffer,raw.byteOffset,raw.length/4)
 const rms=Math.sqrt(samples.reduce((a,x)=>a+x*x,0)/samples.length)
 let peak=0,side=0
 for(let j=0;j<samples.length;j+=2){
  peak=Math.max(peak,Math.abs(samples[j]),Math.abs(samples[j+1]))
  side+=(samples[j]-samples[j+1])**2
 }
 const ratio=Math.sqrt(side/(2*samples.length))/rms
 console.log(title,{rms,peak,ratio,rate:data.rate})
 assert(peak<.9)
 if(title!=='mono')assert(ratio>.08)
 assert(rms>.001)
 fs.writeFileSync('Desktop/obj/'+title+'.f32',raw)
 }
 assert.equal(errors.length,0)
 }finally{await browser.close();server.close()}
})()
