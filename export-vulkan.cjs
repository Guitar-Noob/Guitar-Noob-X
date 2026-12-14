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


 const revised=process.argv.includes('--rhythm')
 const data=JSON.parse(fs.readFileSync(revised?'Desktop/obj/better.json':'Desktop/obj/master120.jsonl','utf8').trim().split('\n').at(-1)).result
 assert(data.device.includes('Vulkan')&&data.duration===120)
 data.title='Master of Puppets · Vulkan · 00m00–02m00'
 if(!revised)data.bpm*=2
 else {data.rhythm=true;data.title+=' · Rhythm v2'}
 const bytes=await p.evaluate(data=>{
 const s=audioScore(data)
 s.artist='Metallica'
 s.tracks[0].playbackInfo.program=30
 return Array.from(new A.exporter.Gp7Exporter().export(s,api.settings))
 },data)
 const a=require('@coderline/alphatab')
 const s=a.importer.ScoreLoader.loadScoreFromBytes(Uint8Array.from(bytes),new a.Settings())
 console.log(s.title,s.tempo,s.masterBars.length)
 assert(s.tracks.length===3&&s.masterBars.length===Math.ceil(data.bpm/2))
 for(const t of s.tracks){
 const b=t.staves[0].bars.flatMap(bar=>bar.voices[0].beats)
 console.log(t.name,b.flatMap(x=>x.notes).length,b.filter(x=>x.chordId).length,b.filter(x=>x.isLetRing).length)
 assert(b.some(x=>x.notes.length))
 }
 const dir=process.env.USERPROFILE+'/Downloads/Guitar Noob X/Vulkan/'
 fs.mkdirSync(dir,{recursive:true})
 fs.writeFileSync(dir+'Master of Puppets - Vulkan - 00m00-02m00'+(revised?' - Rhythm v2':'')+'.gp',Buffer.from(bytes),{flag:'wx'})
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
