process.env.TEST_ONLY='1'
const server=require('./server.cjs'),{chromium}=require('playwright-core'),assert=require('node:assert/strict'),fs=require('fs')
;(async()=>{
const browser=await chromium.launch({executablePath:process.env.LOCALAPPDATA+'/Google/Chrome/Application/chrome.exe'})
try{
 const p=await browser.newPage({viewport:{width:1500,height:900}})
 const errors=[]
 p.on('pageerror',e=>{errors.push(e);console.error(e.stack)})
 p.on('dialog',d=>d.accept())
 p.setDefaultTimeout(4000)
 await p.addInitScript(()=>{
  const bridge=window.chrome.webview=new EventTarget()
  bridge.postMessage=msg=>{
   if(msg.startsWith('transcribe|'))setTimeout(()=>bridge.dispatchEvent(new MessageEvent('message',{data:{audio:{result:window.fixture}}})),20)
  }
 })
 await p.goto('http://127.0.0.1:'+server.address().port)
 await p.evaluate(input=>window.fixture=input,JSON.parse(fs.readFileSync('Desktop/obj/stems.jsonl','utf8').trim().split('\n').at(-1)).result)
 await p.click('#fromSong');await p.click('#studio .primary')
 await p.waitForFunction(()=>score?.tracks.length===2)
 await p.click('#goStart')
 await p.click('#startNew')
 await p.waitForSelector('#score svg')
 await p.keyboard.type('Am');await p.keyboard.press('Enter')
 assert.equal(await p.evaluate(()=>currentBeat().chord.name),'Am')
 assert.deepEqual(await p.evaluate(()=>currentBeat().notes.map(n=>n.fret)),[0,2,2,1,0])
 await p.evaluate(()=>$('chordBuilder').click())
 await p.fill('#chName','Мой аккорд')
 await p.click('#studio .primary')
 await p.keyboard.press('ArrowRight')
 await p.click('#ownChords button:first-child')
 assert.equal(await p.evaluate(()=>currentBeat().chord.name),'Мой аккорд')
 await p.evaluate(()=>$('insertBar').click())
 await p.keyboard.press('Control+z')
 await p.keyboard.press('Control+Shift+e')
 await p.keyboard.press('Escape')
 console.log(await p.evaluate(()=>[score.masterBars.length,String.fromCharCode(...midiBytes().slice(0,4))]))
 for(const file of ['quick','stems']){
 const data=JSON.parse(fs.readFileSync('Desktop/obj/'+file+'.jsonl','utf8').trim().split('\n').at(-1)).result
 const result=await p.evaluate(data=>{
 const s=audioScore(data);load(s,true)
 const bytes=new A.exporter.Gp7Exporter().export(score,api.settings)
 const check=A.importer.ScoreLoader.loadScoreFromBytes(bytes,api.settings)
 return [check.tracks.map(tr=>tr.name),check.masterBars.length,check.tracks.flatMap(tr=>tr.staves[0].bars.flatMap(b=>b.voices[0].beats.map(x=>x.chord?.name).filter(Boolean))),check.tempo]
 },data)
 console.log(result);assert.equal(result[0].length,file==='quick'?1:2)
 assert(result[2].includes('Am'))
 await p.waitForTimeout(400)
 }
 await p.click('#play');await p.waitForFunction(()=>api.tickPosition>0);await p.click('#stop')
 await p.evaluate(()=>{
  const data=window.fixture
  for(const k of ['guitar','vocals','piano'])data.tracks[k]=data.tracks.other
  data.tracks.drums=[[0,.12,36,1],[.5,.6,42,1]]
  load(audioScore(data),true)
 })
 await p.waitForTimeout(500)
 assert.equal(await p.evaluate(()=>A.importer.ScoreLoader.loadScoreFromBytes(new A.exporter.Gp7Exporter().export(score),api.settings).tracks.length),6)
 await p.evaluate(()=>$('fretboard').click())
 assert.equal(await p.locator('#neck button').count(),150)
 await p.keyboard.press('Escape')
 await p.evaluate(()=>$('practice').click())
 await p.click('#studio .primary')
 await p.waitForFunction(()=>api.playerState===1)
 await p.click('#endTraining');await p.click('#stop')
 assert.equal(errors.length,0)
}finally{await browser.close();server.close()}
})()
