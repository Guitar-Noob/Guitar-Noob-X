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


 await p.setInputFiles('#file',process.env.USERPROFILE+'/Downloads/Gravity Falls.gp')
 await p.waitForSelector('#score svg')
 await p.waitForTimeout(900)
 const check=await p.evaluate(()=>{
 const file=new A.midi.MidiFile()
 const g=new A.midi.MidiFileGenerator(score,api.settings,new A.midi.AlphaSynthMidiFileHandler(file,false))
 g.applyTranspositionPitches=false
 g.generate()
 const notes=file.events.filter(x=>x instanceof A.midi.NoteOnEvent)
 const orig=notes.map(e=>e.noteVelocity)
 softenRinging(file)
 const changed=notes.filter((e,k)=>e.noteVelocity!==orig[k])
 return [changed.length,notes.length,notes.every((e,k)=>e.noteVelocity===orig[k]||e.noteVelocity===Math.round(orig[k]*.75))]
 })
 console.log(check)
 assert(check[0]>0&&check[0]<check[1]&&check[2])
 for(const mode of [1,3,2]){
 await p.evaluate(mode=>document.querySelector('[data-profile="'+mode+'"]').click(),mode)
 await p.waitForTimeout(750)
 console.log(await p.evaluate(()=>{
 const stats=s=>s.tracks.map(tr=>tr.staves[0].bars.flatMap(b=>b.voices.flatMap(v=>v.beats.flatMap(x=>x.notes.filter(n=>n.isLetRing)))).length)
 const saved=A.importer.ScoreLoader.loadScoreFromBytes(new A.exporter.Gp7Exporter().export(score,api.settings),api.settings)
 return [profile,stats(score),stats(saved),[...document.querySelectorAll('#score text')].filter(t=>/ring/i.test(t.textContent)).map(t=>t.textContent).slice(0,3),api.settings.notation.notationMode]
 }))
 }
 assert.equal(errors.length,0)
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
