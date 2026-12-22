process.env.TEST_ONLY='1'
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
const {chromium}=require('playwright-core')
const detector=vm.runInNewContext(fs.readFileSync('public/tuner.js','utf8').split('function openTuner')[0]+';pitchDetector')
for(const rate of [44100,48000,96000]){
 const size=rate>64000?16384:8192,detect=detector(rate,size)
 assert.equal(detect(new Float32Array(size)),0)
 for(const hz of [21.83,30.87,41.203,73.416,82.407,110,146.83,196,246.94,329.63,440,659.25]){
  const tone=Float32Array.from({length:size},(_,i)=>{
   const a=2*Math.PI*i*hz/rate
   return .25*Math.sin(a)+.18*Math.sin(2*a)+.11*Math.sin(3*a)
  })
  const measured=detect(tone)
  assert(Math.abs(1200*Math.log2(measured/hz))<4,`${rate}: ${hz} -> ${measured}`)
 }
}
const server=require('./server.cjs')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.LOCALAPPDATA+'/Google/Chrome/Application/chrome.exe'})
 try{
  const p=await browser.newPage({viewport:{width:1280,height:800}})
  const errors=[]
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  p.setDefaultTimeout(6000)
  await p.addInitScript(()=>{
   const devices=new EventTarget()
   window.captures=[]
   devices.enumerateDevices=async()=>['one','two'].map(deviceId=>({kind:'audioinput',deviceId,label:deviceId}))
   devices.getUserMedia=async({audio})=>{
    if(window.deny)throw new DOMException('denied','NotAllowedError')
    const ctx=new AudioContext(),osc=ctx.createOscillator(),out=ctx.createMediaStreamDestination()
    osc.frequency.value=audio.deviceId?.exact==='two'?112:110
    osc.connect(out);osc.start()
    captures.push({ctx,osc,track:out.stream.getAudioTracks()[0]})
    return out.stream
   }
   Object.defineProperty(navigator,'mediaDevices',{value:devices})
  })
  await p.goto('http://127.0.0.1:'+server.address().port)
  await p.click('#homeTuner')
  assert.equal(await p.evaluate(()=>captures.length),0)
  const timbres=await p.evaluate(async()=>{
   const outputs=[]
   for(const [kind,midi] of [['electric',40],['nylon',40],['acoustic',40],['bass',28],['uke',67]]){
    $('tunerKind').value=kind;$('tunerKind').onchange()
    $('tunerStrings').children[1].click()
    $('tunerPlay').click()
    await referenceBank
    await new Promise(r=>setTimeout(r,80))
    const {source}=referenceVoice
    const audio=source.buffer.getChannelData(0)
    const expected=440*2**((midi-69)/12)
    const detect=pitchDetector(source.buffer.sampleRate,4096)
    const hz=detect(audio.subarray(4800,8896))*source.playbackRate.value
    outputs.push([kind,1200*Math.log2(hz/expected),audio[4800]])
   }
   return outputs
  })
  console.log(timbres)
  assert.equal(new Set(timbres.map(x=>x[2])).size,5)
  for(const [,cents] of timbres)assert(Math.abs(cents)<10)
  await p.selectOption('#tunerKind','seven')
  assert.equal(await p.locator('#tunerStrings button').count(),8)
  await p.selectOption('#tunerKind','electric')
  await p.selectOption('#tunerPreset',{label:'Drop D'})
  await p.click('#tunerStart')
  await p.waitForSelector('#tunerDisplay.inTune')
  assert.equal(await p.innerText('#tunerNote'),'A2')
  await p.selectOption('#tunerInput','two')
  await p.waitForFunction(()=>document.querySelector('#tunerHint').textContent==='Ослабьте струну')
  assert.equal(await p.evaluate(()=>captures[0].track.readyState),'ended')
  await p.evaluate(()=>{captures.at(-1).osc.frequency.value=109})
  await p.waitForFunction(()=>document.querySelector('#tunerHint').textContent==='Подтяните струну')
  await p.evaluate(()=>{captures.at(-1).osc.frequency.value=110})
  await p.waitForSelector('#tunerDisplay.inTune')
  await p.locator('#studio').screenshot({path:'Desktop/obj/tuner.png'})
  await p.keyboard.press('Escape')
  await p.waitForFunction(()=>captures.every(c=>c.track.readyState==='ended'))
  await p.click('#example')
  await p.waitForSelector('#score svg')
  await p.evaluate(()=>document.querySelector('#openTuner').click())
  assert.equal(await p.inputValue('#tunerInput'),'two')
  assert.equal(await p.locator('#tunerPreset option:checked').innerText(),'Drop D')
  await p.selectOption('#tunerKind','track')
  await p.click('#tunerStrings button:nth-child(2)')
  assert.equal(await p.innerText('#tunerNote'),'E2')
  await p.evaluate(()=>window.deny=true)
  await p.click('#tunerStart')
  await p.waitForSelector('#toolError:not(:empty)')
  assert.deepEqual(errors,[])
  console.log('Pitch, microphone switching, automatic and manual targets, denied permission and cleanup passed')
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1;server.close()})
