process.env.TEST_ONLY='1'
const server=require('./server.cjs'),{chromium}=require('playwright-core'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.LOCALAPPDATA+'/Google/Chrome/Application/chrome.exe'})
 try{
  const p=await browser.newPage({viewport:{width:1300,height:850}})
  p.setDefaultTimeout(9000)
  const errors=[]
  p.on('pageerror',e=>{errors.push(e.message);console.error(e)})
  await p.addInitScript(()=>{
   const bridge=window.chrome.webview=new EventTarget()
   window.sent=[]
   bridge.postMessage=msg=>sent.push(msg)
   window.reply=(audio,job=document.querySelector('#studio').dataset.busy)=>bridge.dispatchEvent(new MessageEvent('message',{data:{audio,job}}))
  })
  await p.goto('http://127.0.0.1:'+server.address().port)
  await p.click('#example')
  await p.waitForSelector('#score svg')
  const data={title:'Test',duration:30,bpm:120,device:'CPU',tracks:{guitar:[[0,.5,40,.8],[.5,1,47,.7],[1,2,52,.8]],bass:[[0,.5,28,.7]]}}
  const aligned=await p.evaluate(()=>{
   const song=audioScore({title:'Aligned',duration:2,bpm:180,rhythm:true,tracks:{guitar:[[2.75,2.9,40,.8]]}})
   return song.tracks[0].staves[0].bars.at(-1).voices[0].beats.flatMap(b=>b.notes.map(n=>n.fret))
  })
  assert.deepEqual(aligned,[0])
  for(const accept of [false,true]){
   await p.evaluate(()=>importMedia())
   assert.equal(await p.inputValue('#separation'),'rhythm')
   assert.equal(await p.inputValue('#audioLength'),'full')
   if(!accept)await p.selectOption('#separation','stems')
   else await p.selectOption('#audioLength','120')
   await p.click('#studio .primary')
   const job=await p.evaluate(()=>studio.dataset.busy)
   assert.equal(await p.evaluate(()=>sent.at(-1).split('|').at(-1)),accept?'120':'full')
   assert.equal(await p.evaluate(()=>sent.at(-1).split('|')[1]),accept?'rhythm':'stems')
   await p.evaluate(d=>reply({preview:d}),{...data,rhythm:accept})
   await p.waitForSelector('#previewNotes svg')
   assert.equal((await p.innerText('#audioPreview p')).includes('Riff v4'),accept)
   assert.match(await p.innerText('#audioPreview h3'),/30 секунд/i)
   assert.equal(await p.evaluate(()=>documentsList.length),1)
   assert.equal(await p.evaluate(()=>sent.filter(x=>x.startsWith('continueAudio')).length),0)
   if(!accept){
    // The bundled soundfont can take longer than a UI action on a cold start.
    await p.waitForSelector('#listenPreview:enabled',{timeout:60000})
    await p.click('#listenPreview')
    await p.waitForFunction(()=>previewApi.playerState===1)
    await p.selectOption('#previewTrack','1')
    if(process.env.PREVIEW_SCREENSHOT)await p.locator('#studio').screenshot({path:process.env.PREVIEW_SCREENSHOT})
    await p.click('#studio .toolBottom button:first-child')
    await p.waitForFunction(()=>sent.includes('cancelAudio')&&!previewApi)
   }else{
    await p.click('#studio .primary')
    assert.equal(await p.evaluate(()=>sent.at(-1)),'continueAudio|'+job)
    await p.evaluate(d=>reply({result:{...d,duration:42}}),data)
    await p.waitForFunction(()=>documentsList.length===2&&!studio.open)
    assert.equal(await p.evaluate(()=>score.masterBars.length),21)
   }
  }
  assert.deepEqual(errors,[])
  console.log('Preview, playback, track selection, cancel, continue and new tab passed')
 }finally{await browser.close();server.close()}
})()
