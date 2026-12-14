process.env.TEST_ONLY='1'
const server=require('./server.cjs'),{chromium}=require('playwright-core'),assert=require('assert')
;(async()=>{
const browser=await chromium.launch({executablePath:process.env.LOCALAPPDATA+'/Google/Chrome/Application/chrome.exe'})
try{
const p=await browser.newPage({viewport:{width:1896,height:1008}})
p.setDefaultTimeout(6000)
const errors=[]
p.on('pageerror',e=>{console.error(e.stack);errors.push(e)})
p.on('dialog',d=>d.accept('Bass'))
await p.goto('http://127.0.0.1:'+server.address().port)
await p.waitForSelector('#startPage[open]')
await p.setViewportSize({width:1100,height:740})
await p.screenshot({path:'home.png'})
await p.click('#bassTemplate')
assert.equal(await p.evaluate(()=>staff().tuning.length),4)
await p.click('#goStart')
await p.click('#resume')
await p.click('#goStart')
await p.click('#startNew')
await p.click('#goStart')
await p.click('#example')
await p.setViewportSize({width:1896,height:1008})
await p.waitForSelector('#score svg')
await p.screenshot({path:'preview.png'});await p.keyboard.type('12')
await p.click('#effects button:nth-child(2)')
await p.click('#undo')
await p.click('#redo')
assert(await p.evaluate(()=>note(beats()[i],string).isPalmMute))
await p.click('#strokes button:nth-child(2)');assert.deepEqual(await p.evaluate(()=>[beats()[i].brushType,beats()[i].brushDuration]),[2,30]);await p.click('#loop');await p.click('#loop')
await p.click('#clickTrack');await p.click('#clickTrack')
await p.click('.channel button')
await p.click('.channel button')
await p.click('#append')
await p.click('#addTrack')
await p.keyboard.press('5')
await p.fill('#tempo','108');await p.press('#tempo','Tab')
await p.click('#insert');await p.click('#undo')
await p.evaluate(()=>new A.exporter.Gp7Exporter().export(score,api.settings));const download=p.waitForEvent('download')
await p.click('#save');console.log(await p.innerText('#msg'))
const f=await (await download).path()
await p.setInputFiles('#file',f)
await p.waitForFunction(()=>historyStack.length===0)
assert.deepEqual(await p.evaluate(()=>[score.tracks.length,score.masterBars.length,score.tempo,beats()[0].getNoteOnString(6)?.fret,score.tracks[1].staves[0].bars[4].voices[0].beats[0].notes[0]?.fret]),[2,5,108,12,5])
assert.deepEqual(await p.evaluate(()=>[beats()[0].brushType,beats()[0].brushDuration]),[2,30]);await p.click('#play');await p.waitForFunction(()=>api.tickPosition>0);await p.click('#stop')
for(const file of process.argv.slice(2)){
await p.setInputFiles('#file',file)
await p.waitForFunction(name=>document.getElementById('msg').textContent===name,require('path').basename(file))
console.log(await p.evaluate(()=>[score.title,score.tracks.length,score.masterBars.length]))
}
await p.waitForTimeout(800);await p.screenshot({path:'loaded.png'});await p.screenshot({path:'detail.png',clip:{x:520,y:245,width:850,height:240}});assert.equal(errors.length,0)
if(process.argv.at(-1).endsWith('Interstellar.gp')){
 await p.focus('#song')
 await p.keyboard.press('Space')
 assert.equal(await p.evaluate(()=>api.playerState),0)
 await p.keyboard.press('Backspace')
 await p.focus('#tone')
 await p.keyboard.down('Space')
 await p.waitForFunction(()=>api.playerState===1)
 await p.keyboard.down('Space')
 await p.keyboard.up('Space')
 await p.waitForTimeout(300)
 assert.equal(await p.evaluate(()=>api.playerState),1)
 await p.keyboard.press('Space')
 await p.waitForTimeout(350);assert(await p.evaluate(()=>api.playerState===0&&api.timePosition>100))
 await p.keyboard.press('Space')
 await p.waitForFunction(()=>api.playerState===1)
 console.log('Space start/pause passed')
 await p.click('#follow')
 await p.locator('main').hover()
 await p.mouse.wheel(0,650)
 await p.waitForFunction(()=>main.scrollTop>450&&!follow)
 const y=await p.evaluate(()=>main.scrollTop)
 await p.waitForTimeout(2300)
 assert.equal(await p.evaluate(()=>main.scrollTop),y)
 await p.click('#follow')
 await p.waitForFunction(()=>main.scrollTop<300&&follow)
 assert(await p.evaluate(()=>main.scrollTop>0&&scrollFrame!==0))
 await p.waitForFunction(()=>scrollFrame===0&&follow)
 await p.click('#stop')
 console.log('Scroll test passed')
 assert.equal(await p.inputValue('#paper'),'light')
 for(const value of ['night','soft','light']){
 await p.selectOption('#paper',value)
 await p.waitForTimeout(300)
 await p.screenshot({path:value+'.png',clip:{x:520,y:245,width:850,height:240}})
 }
 await p.locator('#brightness').press('ArrowLeft')
 assert.equal(await p.innerText('#level'),'91%')
 assert.equal(await p.locator('#tone option').count(),31)
 assert.deepEqual(await p.locator('#program option').evaluateAll(opts=>opts.map(o=>+o.value)),[24,25,26,27,28,29,30,31])
 assert(await p.evaluate(()=>presets.every(p=>isGuitar(p[1]))))
 for(const mode of [2,3,1]){
 await p.click('[data-profile="'+mode+'"]')
 await p.waitForTimeout(350)
 assert.deepEqual(await p.evaluate(()=>[staff().showStandardNotation,staff().showTablature]),[mode!==3,mode!==2]);assert.equal(await p.locator('#accents i').count(),mode===3?68:0);console.log('View',mode,await p.evaluate(()=>[staff().showStandardNotation,staff().showTablature,document.getElementById('score').offsetHeight]))
 }
 await p.selectOption('#tone','13')
 await p.waitForTimeout(500)
 await p.click('#play')
 await p.waitForFunction(()=>rack?.tone===presets[13])
 await p.waitForTimeout(250)
 assert.equal(await p.evaluate(()=>score.tracks[0].playbackInfo.program),27)
 assert.equal(await p.evaluate(()=>{
 const unique=new Set()
 for(const preset of presets){
 tone=preset;routeSound()
 unique.add(JSON.stringify([preset[1],...preset.slice(2)]))
 if(rack.tone!==preset)throw Error('Audio routing')
 }
 return unique.size
 }),30)
 console.log('30 sound profiles passed')
 await p.click('#goStart')
 await p.locator('#recents button').filter({hasText:'Interstellar'}).first().click()
 assert.equal(await p.evaluate(()=>score.title),'Interstellar')
 await p.waitForTimeout(650)
 const drag=async(a,b)=>{
 await p.mouse.move(a.x,a.y);await p.mouse.down();await p.mouse.move(b.x,b.y,{steps:16});await p.mouse.up()
 }
 const cell=async j=>{const r=await p.locator('.lane:first-child [data-index="'+j+'"]').boundingBox();return {x:r.x+10,y:r.y+9}}
 await drag(await cell(1),await cell(3))
 assert(await p.evaluate(()=>api.isLooping&&api.playbackRange.startTick>0))
 await p.click('#rangeInfo')
 const coords=await p.evaluate(()=>[1,2].map(j=>{
 const b=api.renderer.boundsLookup.findBeat(staff().bars[0].voices[0].beats[j])
 const r=$('score').getBoundingClientRect()
 return {x:r.left+b.onNotesX,y:r.top+b.visualBounds.y+15}
 }))
 await drag(...coords)
 console.log('Sheet loop',await p.evaluate(()=>[api.isLooping,api.playbackRange,document.querySelectorAll('.at-selection>div').length]))
 assert(await p.evaluate(()=>api.isLooping&&!!api.playbackRange))
 await p.evaluate(()=>{
 window.changes=[];window.ticks=[]
 api.midiLoad.on(file=>changes.push(file.events.filter(e=>e.type===192).map(e=>e.program)))
 api.playerPositionChanged.on(e=>ticks.push(e.currentTick))
 })
 await p.click('#play')
 await p.waitForTimeout(2650)
 assert(await p.evaluate(()=>ticks.some((x,i)=>i>0&&x<ticks[i-1]-200)))
 await p.click('#trackTab')
 await p.selectOption('#program','30')
 await p.waitForTimeout(800)
 console.log('Instrument',await p.evaluate(()=>[changes,api.playerState,api.playbackRange]))
 assert(await p.evaluate(()=>changes.at(-1).includes(30)&&api.playerState===1))
 await p.focus('#program')
 await p.keyboard.press('Space')
 await p.waitForFunction(()=>api.playerState===0);await p.waitForTimeout(300);assert(await p.evaluate(()=>api.tickPosition>=api.playbackRange.startTick&&api.tickPosition<=api.playbackRange.endTick))
 console.log('Space loop pause passed')
 await p.keyboard.press('Escape')
 await p.evaluate(()=>{
 const tr=score.tracks[0]
 tr.playbackInfo.program=52
 const original=tr.staves[0].bars[0].voices[0].beats[0].automations.find(a=>a.type===2)
 if(original)original.value=105
 api.loadMidiForScore()
 })
 assert(await p.evaluate(()=>changes.at(-1).every(isGuitar)&&score.tracks[0].playbackInfo.program===52))
 console.log('Guitar-only playback passed')
 assert(await p.evaluate(()=>!api.isLooping&&!api.playbackRange))
 assert.equal(errors.length,0)

 await p.click('#stop')

}

}finally{await browser.close();server.close()}
})()
















