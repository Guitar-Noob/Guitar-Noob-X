const host=window.chrome?.webview
const shortcut=e=>e.ctrlKey||(host?.platform==='macos'&&e.metaKey)
const $=id=>document.getElementById(id), A=alphaTab,M=A.model
const bankPaths={recorded:'/acoustic.sf2',basic:'/lib/soundfont/sonivox.sf2'}
$('soundBank').value=localStorage.getItem('bank')==='basic'?'basic':'recorded'
const api=new A.AlphaTabApi($('score'),{
 core:{useWorkers:false,includeNoteBounds:true,fontDirectory:'/lib/font/',scriptFile:location.origin+'/lib/alphaTab.min.js'},
 player:{enablePlayer:true,soundFont:bankPaths[$('soundBank').value],scrollElement:'main',scrollMode:A.ScrollMode.Off}
})
let profile=1,voiceIndex=0,score,t=0,m=0,i=0,string=0,historyStack=[],dirty=false,last='',when=0
const staff=()=>score.tracks[t].staves[0],bar=()=>staff().bars[m],voice=()=>bar().voices[voiceIndex]?.beats.length?bar().voices[voiceIndex]:bar().voices[0],beats=()=>voice().beats
const message=x=>{ $('msg').textContent=x;if($('startPage').open)$('homeMsg').textContent=x }
const note=(beat,row)=>beat.notes.find(n=>n.string===staff().tuning.length-row)
function draw(refreshAudio=false){
 syncTabs()
 for(const tr of score.tracks)for(const st of tr.staves)for(const bar of st.bars)
  for(const v of bar.voices)for(const beat of v.beats)beat.isLetRing=beat.notes.some(n=>n.isLetRing)
 score.finish(api.settings)
 $('track').replaceChildren(...score.tracks.map((tr,j)=>new Option((j+1)+' · '+tr.name,j)))
 $('track').value=t
 $('song').value=score.title;$('artist').value=score.artist;$('tempo').value=score.tempo
 $('undo').disabled=!historyStack.length
 $('redo').disabled=!redoStack.length;showNotation(profile);inspectSong();mixer();api.renderScore(score,[t]);refreshSelection()
 if(loopBars)colorRange(...loopBars)
 if(refreshAudio)api.loadMidiForScore()
}
function refreshSelection(){
 last=''
 const list=beats(),tuning=staff().tuning
 i=Math.max(0,Math.min(i,list.length-1));string=Math.max(0,Math.min(string,tuning.length-1))
 $('bar').textContent='Такт '+(m+1)+' / '+score.masterBars.length
 $('prev').disabled=!m;$('next').disabled=m===score.masterBars.length-1
 const mb=score.masterBars[m],len=list.reduce((v,b)=>v+b.playbackDuration,0)
 $('meter').textContent=mb.timeSignatureNumerator+'/'+mb.timeSignatureDenominator+'　'+(len/960).toFixed(2)+' ♩'+(len!==mb.calculateDuration(false)?'　⚠ Проверьте длительности':'')
 $('duration').value=list[i]?.duration
 const editable=tuning.length>0&&!staff().isPercussion&&!!list.length
 for(const id of ['duration','insert','remove','erase'])$(id).disabled=!editable
 selection()

}
function edit(apply,reverse){
 api.stop()
 redoStack.length=0;historyStack.push({apply,reverse,voiceIndex,t,m,i,string})
 if(historyStack.length>80)historyStack.shift()
 apply();dirty=true;draw(true);message('Есть изменения')
}
$('undo').onclick=()=>{
 const h=historyStack.pop();if(!h)return
 api.stop();redoStack.push(h);h.reverse();({voiceIndex,t,m,i,string}=h);dirty=true;draw(true);message('Действие отменено')
}
function set(obj,key,value){
 const old=obj[key];if(old!==value)edit(()=>obj[key]=value,()=>obj[key]=old)
}
function fret(v,dead=false){
 if($('erase').disabled)return
 const b=beats()[i],n=note(b,string)
 if(v===null){if(n)edit(()=>b.removeNote(n),()=>b.addNote(n));return}
 if(n&&dead)set(n,'isDead',!n.isDead)
 else if(n?.isDead){
  const old=n.fret
  edit(()=>{n.isDead=false;n.fret=v},()=>{n.isDead=true;n.fret=old})
 }
 else if(n)set(n,'fret',v)
 else{
 const x=new M.Note();x.string=staff().tuning.length-string;x.fret=v;x.isDead=dead;x.isLetRing=b.notes.length>0&&b.notes.every(y=>y.isLetRing)
 const empty=b.isEmpty
 edit(()=>{b.isEmpty=false;b.addNote(x)},()=>{b.removeNote(x);b.isEmpty=empty})
 }
}
function rest(d){const b=new M.Beat();b.duration=d;return b}
function addExtraVoices(b,mb,count){
 while(b.voices.length<count){
  const v=new M.Voice()
  for(let slot=0;slot<mb.timeSignatureNumerator;slot++){
   const beat=rest(mb.timeSignatureDenominator);beat.isEmpty=true;v.addBeat(beat)
  }
  b.addVoice(v)
 }
}
function newBar(s,mb){
 const b=new M.Bar(),v=new M.Voice()
 b.clef=s.bars.at(-1)?.clef??b.clef
 b.addVoice(v);addExtraVoices(b,mb,s.bars.at(-1)?.voices.length||1);s.addBar(b)
 for(let j=0;j<mb.timeSignatureNumerator;j++)v.addBeat(rest(mb.timeSignatureDenominator))
}
$('append').onclick=()=>{
 const mb=new M.MasterBar(),prev=score.masterBars.at(-1)
 mb.timeSignatureNumerator=prev.timeSignatureNumerator;mb.timeSignatureDenominator=prev.timeSignatureDenominator
 const staves=score.tracks.flatMap(tr=>tr.staves)
 edit(()=>{score.addMasterBar(mb);staves.forEach(s=>newBar(s,mb));m=mb.index;i=0},()=>{
 score.masterBars.pop();prev.nextMasterBar=null
 for(const s of staves){s.bars.pop();s.bars.at(-1).nextBar=null}
 })
}
$('addTrack').onclick=()=>{
 const name=prompt('Название дорожки','Гитара '+(score.tracks.length+1));if(!name)return
 const tr=new M.Track();tr.ensureStaveCount(1);const s=tr.staves[0];s.stringTuning=new M.Tuning('Standard',[64,59,55,50,45,40],true);tr.playbackInfo.program=25
 tr.name=name;s.bars.length=0
 tr.playbackInfo.primaryChannel=(score.tracks.length*2)%16
 if(tr.playbackInfo.primaryChannel===8)tr.playbackInfo.primaryChannel=10
 tr.playbackInfo.secondaryChannel=tr.playbackInfo.primaryChannel+1
 edit(()=>{score.addTrack(tr);score.masterBars.forEach(mb=>newBar(s,mb));t=tr.index;i=string=0},()=>score.tracks.pop())
}
function spliceBeat(add){
 const v=voice(),j=i,old=v.beats.slice()
 if(!add&&old.length===1)return message('В такте должна остаться хотя бы одна доля')
 function replace(list){v.beats.length=0;list.forEach(b=>v.addBeat(b))}
 const list=old.slice()
 if(add)list.splice(j+1,0,rest(old[j].duration));else list.splice(j,1)
 edit(()=>{replace(list);if(add)i++},()=>replace(old))
}
$('insert').onclick=()=>spliceBeat(true);$('remove').onclick=()=>spliceBeat(false)
for(const d of [1,2,4,8,16,32,64,128])$('duration').add(new Option('1/'+d,d))
$('duration').onchange=e=>set(beats()[i],'duration',+e.target.value)
$('erase').onclick=()=>fret(null)
$('tempo').onchange=e=>{
 const v=+e.target.value
 if(v<20||v>400){e.target.value=score.tempo;return}
 const a=score.masterBars[0].tempoAutomations
 if(a.length)set(a[0],'value',v)
 else edit(()=>a.push(M.Automation.buildTempoAutomation(false,0,v,2)),()=>a.pop())
}
for(const [id,k] of [['song','title'],['artist','artist']])$(id).onchange=e=>set(score,k,e.target.value)
function selectTrack(index){
 if(index===t||!score.tracks[index])return
 cancelMotion()
 const tick=api.tickPosition
 const target=api.tickCache?.findBeat(new Set([index]),tick)?.beat
 const offset=beats()[i]?.playbackStart??0
 t=index
 $('track').value=t
 if(target&&(tick>0||api.playerState===1)){
  playingBeat=target
  m=target.voice.bar.index
  voiceIndex=target.voice.index
  i=target.index
 }else{
  playingBeat=null
  voiceIndex=0
  i=Math.max(0,beats().findLastIndex(b=>b.playbackStart<=offset))
 }
 // Changing the visible staff must not stop or reload the shared player.
 showNotation(profile)
 inspectSong()
 $('timeline').querySelectorAll('.lane').forEach((lane,j)=>lane.classList.toggle('selected',j===t+1))
 // Drop the old staff's visual selection without touching playbackRange.
 const anchor=beats()[i]||beats()[0]
 if(anchor)api.highlightPlaybackRange(anchor,anchor)
 api.renderTracks([score.tracks[t]])
 refreshSelection()
}
$('track').onchange=e=>{selectTrack(+e.target.value);e.target.blur()}

$('zoom').onchange=e=>{api.settings.display.scale=parseInt(e.target.value)*.0078;$('score').parentElement.style.setProperty('--paper',8.32*parseInt(e.target.value)+'px');api.updateSettings();api.render()}
$('print').onclick=()=>window.print()
$('prev').onclick=()=>{jump(m-1)};$('next').onclick=()=>{jump(m+1)}
// alphaTab reports the beat but not the row clicked on an empty TAB cell.
let pointerY=null,clickedTab=false
$('score').addEventListener('pointerdown',e=>{
 pointerY=e.clientY-$('score').getBoundingClientRect().top
 clickedTab=false
},true)
window.addEventListener('pointerup',()=>{pointerY=null;clickedTab=false},true)
api.beatMouseDown.on(b=>{
 m=b.voice.bar.index;i=b.index;voiceIndex=b.voice.index
 const tab=tabPosition(b)
 if(tab&&pointerY!==null){
  const row=Math.round((pointerY-tab.top)/tab.step)
  if(row>=0&&row<staff().tuning.length){
   string=row
   clickedTab=true
  }
 }
 refreshSelection()
})
api.playerReady.on(()=>$('play').disabled=false)
let bankChange=null
$('soundBank').onchange=()=>{
 const bank=$('soundBank').value
 bankChange={bank,tick:api.tickPosition,play:api.playerState===1,score}
 if(bankChange.play)api.pause()
 $('soundBank').disabled=true;$('play').disabled=true
 message('Загружаю звуки…')
 api.loadSoundFont(bankPaths[bank],false)
}
api.soundFontLoaded.on(()=>{
 if(!bankChange)return
 const pending=bankChange;bankChange=null
 localStorage.setItem('bank',pending.bank)
 updateVoiceNames()
 $('soundBank').disabled=false;$('play').disabled=false
 if(score===pending.score){api.tickPosition=pending.tick;if(pending.play)api.play()}
 message('Звуки загружены')
})
api.playerStateChanged.on(e=>{$('play').innerHTML=icons[e.state?'pause':'play'];updateClock(api.timePosition)})
api.error.on(e=>message(e.message||String(e)))
let pauseTick=null
function pauseInPlace(){
 if(api.playerState!==1)return
 pauseTick=api.tickPosition
 api.pause()
}
api.playerStateChanged.on(e=>{
 if(e.state||e.stopped){pauseTick=null;return}
 const tick=pauseTick
 pauseTick=null
 // alphaTab snaps to the beat start in its own pause handler.
 if(tick!==null)queueMicrotask(()=>{if(api.playerState===0)api.tickPosition=tick})
})
$('play').onclick=()=>api.playerState===1?pauseInPlace():api.play()
$('stop').onclick=()=>api.stop()

$('fresh').onclick=()=>{load(A.importer.ScoreLoader.loadAlphaTex('r r r r'))}
$('openFile').onclick=()=>$('file').click()
$('file').onchange=async e=>{
 const files=Array.from(e.target.files);e.target.value=''
 for(const f of files){
 
 try{const bytes=new Uint8Array(await f.arrayBuffer());const s=A.importer.ScoreLoader.loadScoreFromBytes(bytes,api.settings)
 if(!s.tracks.length||!s.masterBars.length)throw Error('Нет дорожек')
 load(s,false,f.name);remember(f.name,bytes);message(f.name)}catch(err){message('Ошибка открытия · '+err.message)}}
}
$('save').onclick=()=>{
 try{
 const bytes=new A.exporter.Gp7Exporter().export(score,api.settings)
 const check=A.importer.ScoreLoader.loadScoreFromBytes(bytes,api.settings)
 if(check.tracks.length!==score.tracks.length||check.masterBars.length!==score.masterBars.length)throw Error('Изменилась структура')
 if(host){
 let data=''
 for(let j=0;j<bytes.length;j+=16384)data+=String.fromCharCode(...bytes.subarray(j,j+16384))
 host.postMessage('save|'+(score.title||'Guitar Noob X').replaceAll('|','-')+'|'+btoa(data));return
 }
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([bytes]));a.download=(score.title||'Guitar Noob X')+'.gp';a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),30000);dirty=false;syncTabs();message('Файл передан браузеру')
 }catch(e){message('Ошибка сохранения · '+e.message)}
}
window.onbeforeunload=e=>{if(anyDirty()&&!host){e.preventDefault();e.returnValue=true}}
window.addEventListener('keydown',e=>{
 if(document.getElementById('studio')?.open)return
 if((e.code!=='Space'&&e.key!==' ')||homeDialog.open||!score||e.isComposing||e.ctrlKey||e.altKey||e.metaKey)return
 if(e.target.isContentEditable||e.target.matches('textarea,input:not([type=range]):not([type=checkbox]):not([type=number])'))return
 e.preventDefault()
 e.stopImmediatePropagation()
 if(e.repeat||$('play').disabled)return
 $('play').click()
},true)
window.addEventListener('blur',()=>{last=''})
window.addEventListener('pointerdown',()=>{last=''},true)
window.onkeydown=e=>{
 if(homeDialog.open||$('studio')?.open)return
 if(shortcut(e)&&['KeyS','KeyZ'].includes(e.code)){
  if(e.code==='KeyZ'&&e.target.matches('input,textarea'))return
  e.preventDefault();$(e.code==='KeyS'?'save':e.shiftKey?'redo':'undo').click();return
 }
 if(e.target.matches('input,select,textarea')||e.target.isContentEditable||e.ctrlKey||e.altKey||e.metaKey||e.isComposing||!score)return
 const digit=/^Numpad[0-9]$/.test(e.code)?e.code.slice(-1):e.key
 if(/^\d$/.test(digit)){
 e.preventDefault()
 if(e.repeat)return
 const v=last&&performance.now()-when<1500&&+(last+digit)<=36?last+digit:digit
 fret(+v);last=/^[1-3]$/.test(v)?v:'';when=performance.now()
 }else switch(e.key){

 case 'Backspace':last='';if(!e.repeat)fret(0,true);break
 case 'Delete':last='';fret(null);break
 case 'ArrowLeft':if(!i&&m){m--;i=beats().length-1}else i--;refreshSelection();break
 case 'ArrowRight':if(i===beats().length-1&&m+1<score.masterBars.length){m++;i=0}else i++;refreshSelection();break
 case 'ArrowUp':string--;refreshSelection();break
 case 'ArrowDown':string++;refreshSelection();break
 default:return
 }
 if(e.key.startsWith('Arrow'))mark(true)
 e.preventDefault()
}
let redoStack=[]
const main=document.querySelector('main')
function btn(parent,label,title,action){
 const el=document.createElement('button')
 el.textContent=label;el.title=title;el.onclick=action;parent.append(el);return el
}
for(const el of document.querySelectorAll('[data-icon]'))el.innerHTML=icons[el.dataset.icon]||el.title
const groups={
 'Файл':['goStart','fresh','openFile','save','print'],
 'Правка':['undo','redo','erase'],
 'Дорожка':['addTrack','bottom'],
 'Такт':['prev','next','append'],
 'Нота':['insert','remove','dot'],
 'Эффекты':[],'Часть':[],'Инструменты':['lyrics','text','trackTab'],
 'Звук':['play','stop','loop','clickTrack'],
 'Вид':['left','bottom','right'],'Окно':[],'Справка':[]
}
for(const [name,ids] of Object.entries(groups)){
 const menu=document.createElement('details')
 menu.name='menu';menu.innerHTML='<summary>'+name+'</summary><div></div>'
 for(const id of ids)btn(menu.lastChild,$(id).title||$(id).textContent,'',()=>{menu.open=false;$(id).click()})
 $('menus').append(menu)
}
document.addEventListener('pointerdown',e=>{if(!e.target.closest('details'))document.querySelectorAll('details').forEach(d=>d.open=false)})
function toggle(id,fn){
 $(id).onclick=()=>fn($(id).classList.toggle('on'))
}
toggle('left',v=>{document.querySelector('aside').hidden=!v;api.render()})
toggle('bottom',v=>$('dock').hidden=!v)
let dragStart=null, loopBars=null, resumeMidi=null
function colorRange(a,b){
 const lo=Math.min(a,b),hi=Math.max(a,b)
 for(const cell of $('timeline').querySelectorAll('.cell')){
 const idx=+cell.dataset.index
 cell.classList.toggle('inLoop',idx>=lo&&idx<=hi)
 }
 $('rangeInfo').hidden=lo<0
 $('rangeInfo').textContent='Такт '+(lo+1)+(hi===lo?'':' – '+(hi+1))+'  ×'
}
function loopState(active){
 api.isLooping=active
 $('loop').classList.toggle('on',active)
 $('loop').setAttribute('aria-pressed',String(active))
}
function clearLoop(){
 loopBars=null;loopState(false)
 api.playbackRange=null
 api.clearPlaybackRangeHighlight()
 colorRange(-1,-1)
}
function applyBars(a,b){
 const lo=Math.min(a,b),hi=Math.max(a,b)
 const first=staff().bars[lo].voices[0].beats[0]
 const last=staff().bars[hi].voices[0].beats.at(-1)
 if(!first||!last)return
 const range=new A.synth.PlaybackRange()
 range.startTick=api.tickCache.getMasterBarStart(score.masterBars[lo])
 range.endTick=api.tickCache.getMasterBarStart(score.masterBars[hi])+score.masterBars[hi].calculateDuration(false)-1
 api.playbackRange=range
 api.highlightPlaybackRange(first,last)
 api.tickPosition=range.startTick
 loopBars=[lo,hi];colorRange(lo,hi);loopState(true)
}
$('loop').onclick=()=>{if(api.isLooping)clearLoop();else loopState(true)}
$('rangeInfo').onclick=clearLoop
$('timeline').addEventListener('pointerdown',e=>{
 const cell=e.target.closest('.cell')
 if(cell&&e.button===0)dragStart=+cell.dataset.index
})
$('timeline').addEventListener('pointerover',e=>{
 const cell=e.target.closest('.cell')
 if(cell&&dragStart!==null)colorRange(dragStart,+cell.dataset.index)
})
window.addEventListener('pointerup',e=>{
 if(dragStart===null)return
 const a=dragStart;dragStart=null
 const cell=e.target.closest('.cell')
 if(cell&&(a!==+cell.dataset.index||e.shiftKey))applyBars(a,+cell.dataset.index)
 else colorRange(...(loopBars||[-1,-1]))
})
$('timeline').addEventListener('click',e=>{
 if(e.shiftKey&&e.target.closest('.cell'))e.stopPropagation()
},true)
let sheetStart=null
api.beatMouseDown.on(b=>sheetStart=b)
api.beatMouseUp.on(b=>{
 if(b&&sheetStart&&sheetStart!==b&&api.playbackRange){
 loopBars=[sheetStart.voice.bar.index,b.voice.bar.index]
 colorRange(...loopBars);loopState(true)
 }else if(!api.playbackRange&&loopBars)clearLoop()
 sheetStart=null
})
window.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!document.querySelector('#studio[open]')&&!homeDialog.open&&api.isLooping)clearLoop()
})
api.midiLoaded.on(()=>{
 if(!resumeMidi)return
 const pending=resumeMidi;resumeMidi=null
 if(pending.score!==score)return
 if(pending.range)api.playbackRange=pending.range
 loopState(pending.loop??!!pending.range)
 api.tickPosition=pending.tick
 if(pending.play)api.play()
})

toggle('clickTrack',v=>api.metronomeVolume=v?$('clickVol').value/100:0)
$('home').onclick=()=>{api.stop();api.tickPosition=0;jump(0)}
$('redo').onclick=()=>{
 const h=redoStack.pop();if(!h)return
 api.stop();({voiceIndex,t,m,i,string}=h);h.apply();historyStack.push(h);dirty=true;draw(true);message('Повторено')
}
const rhythm=[],dyn=[],effects=[]
for(let k=0;k<8;k++){
 const d=2**k
 rhythm.push(btn($('rhythm'),String.fromCodePoint(0xe1d2+(k?2*k-1:0)),'1/'+d,()=>set(beats()[i],'duration',d)))
 const name=M.DynamicValue[k].toLowerCase()
 dyn.push(btn($('dynamics'),name,'Динамика '+name,()=>{
 const b=beats()[i],all=[b,...b.notes],old=all.map(x=>x.dynamics)
 edit(()=>all.forEach(x=>x.dynamics=k),()=>all.forEach((x,j)=>x.dynamics=old[j]))
 }))
}
for(const [label,title,key,value] of [
 ['×','Мёртвая нота · Backspace','isDead',true],['P.M.','Глушение ладонью','isPalmMute',true],
 ['~','Вибрато','vibrato',1],['>','Акцент','accentuated',1],
 ['H/P','Легато','isHammerPullOrigin',true],['( )','Призрачная нота','isGhost',true],
 ['•','Стаккато','isStaccato',true],['L.R.','Let Ring · оставить звучать (аккорд или выделенные такты)','isLetRing',true]
]){
 effects.push([btn($('effects'),label,title,()=>{
 if(key==='isLetRing'){
  const notes=loopBars?chosenBars().flatMap(bar=>bar.voices[voiceIndex]?.beats.flatMap(b=>b.notes)||[]):beats()[i].notes
  if(!notes.length)return
  const flags=notes.map(n=>n.isLetRing),next=!flags.every(Boolean)
  edit(()=>notes.forEach(n=>n.isLetRing=next),()=>notes.forEach((n,j)=>n.isLetRing=flags[j]))
  return
 }
 const n=note(beats()[i],string)
 if(n)set(n,key,n[key]?(typeof value==='boolean'?false:0):value)
 }),key])
}
$('dot').onclick=()=>set(beats()[i],'dots',beats()[i].dots?0:1)
for(const b of document.querySelectorAll('[data-profile]'))b.onclick=()=>{
 profile=+b.dataset.profile
 showNotation(profile)
 api.renderScore(score,[t])
}
function selection(){
 updatePanel()
 const b=beats()[i],n=b&&note(b,string),off=$('erase').disabled
 $('position').textContent=off?'':(string+1)+' стр. · Доля '+(i+1)
 rhythm.forEach((x,k)=>{x.disabled=off;x.classList.toggle('on',b?.duration===2**k)})
 dyn.forEach((x,k)=>{x.disabled=off;x.classList.toggle('on',b?.dynamics===k)})
 effects.forEach(([x,key])=>{
 if(key==='isLetRing'){
  x.disabled=!loopBars&&!b?.notes.length
  x.classList.toggle('on',!!b?.notes.some(n=>n.isLetRing))
  return
 }
 x.disabled=!n;x.classList.toggle('on',!!n?.[key])})
 $('dot').disabled=off;$('dot').classList.toggle('on',!!b?.dots)
 highlight(m);mark()
}
function tabPosition(beat){
 const st=staff()
 if(!st.showTablature||st.isPercussion||st.tuning.length<2)return null
 // Both staves share a beat. TAB is the lower set of bounds.
 const bounds=api.renderer.boundsLookup?.findBeats(beat)?.at(-1)
 if(!bounds)return null
 const bar=bounds.barBounds.visualBounds
 const step=bar.h/(st.tuning.length-1)
 if(!(step>0))return null
 return {x:bounds.onNotesX,top:bar.y,step,bar}
}
function mark(scroll=false){
 const el=$('marker')
 el.style.display='none'
 if(!score)return
 const b=beats()[i],bounds=b&&api.renderer.boundsLookup?.findBeat(b)
 if(!bounds)return
 const origin=$('score'),tab=tabPosition(b)
 el.classList.toggle('tabCell',!!tab)
 if(tab){
  const height=2*Math.max(10,Math.round(tab.step*.95))
  const width=2*Math.max(14,Math.round(tab.step*1.35))
  const left=Math.round(tab.x)-width/2
  el.style.setProperty('--row-left',(tab.bar.x-left-2)+'px')
  el.style.setProperty('--row-width',tab.bar.w+'px')
  el.style.setProperty('--row-height',Math.max(3,Math.round(tab.step*.64))+'px')
  Object.assign(el.style,{display:'block',left:(origin.offsetLeft+left)+'px',
   top:(origin.offsetTop+Math.round(tab.top+string*tab.step)-height/2)+'px',width:width+'px',height:height+'px'})
 }else{
  const n=note(b,string)
  const head=n&&bounds.notes?.find(x=>x.note===n)?.noteHeadBounds
  const rect=head||bounds.visualBounds
  const left=origin.offsetLeft+(head?head.x+head.w/2:bounds.onNotesX)
  Object.assign(el.style,{display:'block',left:(left-10)+'px',top:(origin.offsetTop+rect.y-3)+'px',width:'20px',height:(rect.h+6)+'px'})
 }
 if(scroll)el.scrollIntoView({block:'nearest',inline:'nearest'})
}
let highlightedBar=-1
function highlight(j){
 const box=$('timeline')
 if(highlightedBar!==j){
  for(const lane of box.children){
   if(highlightedBar>=0)lane.children[highlightedBar+1]?.classList.remove('now')
   lane.children[j+1]?.classList.add('now')
  }
  highlightedBar=j
 }
 const x=j*25
 if((follow||api.playerState!==1)&&(x<box.scrollLeft||x+box.querySelector(".channel").offsetWidth+27>box.scrollLeft+box.clientWidth))box.scrollLeft=Math.max(0,x-55)
}
function jump(j){
 m=j;i=0;refreshSelection();mark(true)
 if(beats()[0])api.tickPosition=beats()[0].absolutePlaybackStart
}
function mixer(){
 highlightedBar=-1
 const box=$('timeline'),left=box.scrollLeft
 box.replaceChildren()
 $('doc').textContent=(score.title||'Без названия')
 $('total').textContent='Дорожек · '+score.tracks.length+'　　 Тактов · '+score.masterBars.length
 for(let k=-1;k<score.tracks.length;k++){
 const tr=score.tracks[k],lane=document.createElement('div'),ch=document.createElement('div')
 lane.className='lane'+(k===t?' selected':'');ch.className='channel'
 lane.append(ch);box.append(lane)
 if(!tr)ch.innerHTML='<small>ИНСТРУМЕНТ</small><span></span><small>ГРОМКОСТЬ</small>'
 else{
 const name=document.createElement('strong');name.textContent=(k+1)+'　'+tr.name
 name.onclick=()=>{$('track').value=k;$('track').dispatchEvent(new Event('change'))}
 ch.append(name)
 for(const [label,key,method] of [['M','isMute','changeTrackMute'],['S','isSolo','changeTrackSolo']]){
 const b=btn(ch,label,label==='M'?'Отключить':'Соло',()=>{
 const value=!tr.playbackInfo[key];api[method]([tr],value);tr.playbackInfo[key]=value
 b.classList.toggle('on',value);dirty=true;syncTabs()
 })
 b.classList.toggle('on',!!tr.playbackInfo[key])
 }
 const vol=document.createElement('input');vol.type='range';vol.max=16;vol.value=tr.playbackInfo.volume;vol.title='Громкость'
 vol.oninput=()=>{tr.playbackInfo.volume=+vol.value;api.changeTrackVolume([tr],vol.value/16);dirty=true;syncTabs()}
 ch.append(vol)
 }
 score.masterBars.forEach((mb,j)=>{
 const cell=btn(lane,tr?'':(j===0||(j+1)%4===0?j+1:''),'Такт '+(j+1),()=>{if(tr&&t!==k)selectTrack(k);else jump(j)})
 cell.className='cell';cell.dataset.index=j
 if(tr){
 const count=tr.staves[0].bars[j]?.voices[0]?.beats.reduce((s,b)=>s+b.notes.length,0)||0
 if(count){const fill=document.createElement('i');fill.style.height=Math.min(22,6+count*1.3)+'px';cell.append(fill)}
 }
 })
 }
 box.scrollLeft=left
}
api.postRenderFinished.on(()=>{
 mark()
 const range=api.playbackRange
 if(!range||!api.tickCache)return
 const tracks=new Set([t])
 const start=api.tickCache.findBeat(tracks,range.startTick)?.beat
 const end=api.tickCache.findBeat(tracks,range.endTick)?.beat
 const lookup=api.renderer.boundsLookup
 if(start&&end&&lookup?.findBeat(start)&&lookup.findBeat(end))api.highlightPlaybackRange(start,end)
})
api.noteMouseDown.on(n=>{if(!clickedTab&&n.string>0){string=staff().tuning.length-n.string;refreshSelection()}})
api.playerPositionChanged?.on(e=>updateClock(e.currentTime))
function setText(id,value){const el=$(id);if(el.textContent!==value)el.textContent=value}
function updateClock(ms){
 const sec=Math.floor(ms/1000)
 setText('clock',[Math.floor(sec/60),sec%60].map(n=>String(n).padStart(2,'0')).join(':'))
}
let follow=false, playingBeat=null, expectedScroll=null
let scrollFrame=0, scrollGoal=null
function cancelMotion(){
 cancelAnimationFrame(scrollFrame)
 scrollFrame=0;scrollGoal=null
}
function glideTo(top){
 const goal=Math.max(0,Math.min(top,main.scrollHeight-main.clientHeight))
 if(scrollGoal!==null&&Math.abs(scrollGoal-goal)<3)return
 cancelMotion()
 const start=main.scrollTop,delta=goal-start
 if(Math.abs(delta)<2)return
 scrollGoal=goal
 const begin=performance.now(),duration=Math.min(640,320+Math.abs(delta)*.55)
 function step(now){
  const x=Math.min(1,Math.max(0,(now-begin)/duration))
  main.scrollTop=start+delta*x*x*(3-2*x)
  expectedScroll=main.scrollTop
  if(x<1)scrollFrame=requestAnimationFrame(step)
  else cancelMotion()
 }
 scrollFrame=requestAnimationFrame(step)
}
api.playerStateChanged.on(e=>{if(!e.state)cancelMotion()})
function setFollow(value){
 if(!value)cancelMotion()
 follow=value
 $('follow').classList.toggle('on',value)
 $('follow').setAttribute('aria-pressed',String(value))
 $('follow').title=value?'Отключить слежение за курсором':'Следовать за курсором'
}
function followBeat(b){
 if(!follow||!b)return
 const rect=api.renderer.boundsLookup?.findBeat(b)?.visualBounds
 if(!rect)return
 const y=$('score').offsetTop+rect.y
 const h=main.clientHeight,top=scrollGoal??main.scrollTop
 const margin=Math.min(90,h*.15)
 if(y<top+12||y+rect.h>top+h-margin){
  glideTo(y-Math.max(22,Math.min(h*.30,h-rect.h-margin-12)))
 }
}
setFollow(false)
$('follow').onclick=()=>{
 setFollow(!follow)
 if(follow)followBeat(playingBeat||beats()[i])
}
function manualScroll(){if(follow)setFollow(false)}
main.addEventListener('wheel',e=>{if(e.deltaY&&!e.ctrlKey)manualScroll()},{passive:true})
main.addEventListener('touchmove',manualScroll,{passive:true})
main.addEventListener('scroll',()=>{
 if(follow&&Math.abs(main.scrollTop-(expectedScroll??-5))>1)manualScroll()
 expectedScroll=null
},{passive:true})
$('timeline').addEventListener('wheel',manualScroll,{passive:true})
api.playedBeatChanged.on(b=>{
 if(!b)return
 playingBeat=b
 displayBeatInfo(b)
 $('counter').textContent=(b.voice.bar.index+1)+' / '+score.masterBars.length
 highlight(b.voice.bar.index)
 updateClock(api.timePosition)
 if(api.playerState===1)followBeat(b)
})
function brightness(){
 const level=+$('brightness').value
 $('level').textContent=level+'%'
 const night=$('paper').value==='night'
 const warm=$('paper').value==='soft'
 const lightness=night?12+(level-65)*.48:level
 document.documentElement.style.setProperty('--sheet-color','hsl('+(night?'225 7%':warm?'38 37%':'215 7%')+' '+lightness+'%)')
}
function theme(value){
 document.documentElement.dataset.paper=value
 $('paper').value=value
 const night=value==='night',r=api.settings.display.resources
 const ink=night?new M.Color(246,244,238):new M.Color(22,25,30)
 r.mainGlyphColor=r.scoreInfoColor=ink
 r.secondaryGlyphColor=night?new M.Color(222,224,226):new M.Color(50,54,61)
 r.staffLineColor=night?new M.Color(156,161,170):new M.Color(107,112,120)
 r.barSeparatorColor=night?new M.Color(198,200,203):new M.Color(58,61,66)
 r.barNumberColor=night?new M.Color(255,189,166):new M.Color(132,49,39)
 r.tablatureFont.size=16
 brightness()
 api.updateSettings()
 if(score)api.render()
}
$('brightness').value=localStorage.getItem('sheetBrightness')||92
$('brightness').oninput=()=>{brightness();localStorage.setItem('sheetBrightness',$('brightness').value)}
theme(localStorage.getItem('paperV2')||'light')
$('paper').onchange=e=>{theme(e.target.value);localStorage.setItem('paperV2',e.target.value)}



document.addEventListener('keydown',e=>{
 if(homeDialog.open&&e.code!=='KeyO')return
 if(shortcut(e)&&['KeyO','KeyY'].includes(e.code)){e.preventDefault();$(e.code==='KeyO'?'openFile':'redo').click()}
})

api.settings.notation.elements.set(A.NotationElement.EffectLetRing,true)
api.settings.notation.elements.set(A.NotationElement.ScoreTitle,false)
api.settings.notation.elements.set(A.NotationElement.ScoreArtist,false)
api.settings.display.scale=.78
api.settings.display.systemPaddingTop+=5
api.settings.display.firstSystemPaddingTop+=14
api.settings.display.barsPerRow=3
api.updateSettings()
const pitchName=p=>['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][p%12]+(Math.floor(p/12)-1)
function inspectSong(){
 const tr=score.tracks[t],p=tr.playbackInfo
 $('heading').textContent=score.title
 $('byline').textContent=score.artist
 for(const id of ['album','music'])$(id).value=score[id]||''
 $('trackName').value=tr.name
 $('tune').textContent=staff().tuning.map(pitchName).join('  ·  ')||'—'
 $('capo').value=staff().capo;$('balance').value=p.balance
 $('program').value=String(guitarProgram(p.program))
 $('program').title=isGuitar(p.program)||guitarProgram(p.program)===33?'Гитарный тембр':'Для прослушивания выбрана акустическая гитара. Исходный инструмент сохранён в партитуре.'
 $('tone').value=tone&&tone[1]===p.program?String(presets.indexOf(tone)):''; $('tone').disabled=$('program').disabled=staff().isPercussion
}
for(const id of ['album','music'])$(id).onchange=e=>set(score,id,e.target.value)
$('trackName').onchange=e=>set(score.tracks[t],'name',e.target.value)
$('capo').onchange=e=>set(staff(),'capo',Math.max(0,Math.min(24,Math.round(+e.target.value))))
for(const id of ['balance'])$(id).onchange=e=>set(score.tracks[t].playbackInfo,id,+e.target.value)
$('speed').onchange=e=>api.playbackSpeed=parseInt(e.target.value)/100
$('master').oninput=e=>api.masterVolume=e.target.value/100
$('clickVol').oninput=e=>{if($('clickTrack').classList.contains('on'))api.metronomeVolume=e.target.value/100}
$('bars').onchange=e=>{$('rowCount').value=e.target.value;api.settings.display.barsPerRow=+e.target.value;api.updateSettings();api.render()}
for(const [id,key] of [['tuning','GuitarTuning'],['chords','ChordDiagrams']])$(id).onchange=e=>{
 api.settings.notation.elements.set(A.NotationElement[key],e.target.checked);api.updateSettings();api.render()
}
for(const id of ['song','track'])$(id+'Tab').onclick=()=>{
 for(const j of ['song','track']){$(j+'Pane').hidden=id!==j;$(j+'Tab').classList.toggle('on',id===j)}
}
toggle('right',v=>{$('inspector').hidden=!v;api.render()})
$('back').onclick=()=>$('prev').click()
$('forward').onclick=()=>$('next').click()
for(const id of ['lyrics','text'])$(id).onclick=()=>{
 const b=beats()[i];if(!b)return
 const value=prompt(id==='lyrics'?'Слог на выбранной доле':'Надпись над долей',id==='lyrics'?b.lyrics?.[0]||'':b.text||'')
 if(value!==null)set(b,id,id==='lyrics'?[value,...(b.lyrics||[]).slice(1)]:value)
}
const extra=[]
function option(group,label,title,target,key,value,reset=0){
 const button=btn($(group),label,title,()=>{
 const obj=target();if(obj&&key==="brushType")return changeBrush(obj,value);if(obj)set(obj,key,obj[key]===value?reset:value)
 })
 extra.push(()=>{const obj=target();button.disabled=!obj;button.classList.toggle('on',obj?.[key]===value)})
}
const currentBeat=()=>beats()[i],currentNote=()=>currentBeat()&&note(currentBeat(),string),currentBar=()=>score.masterBars[m]
for(const [label,title,key,value,reset] of [['𝄆','Начало репризы','isRepeatStart',true,false],['𝄇','Конец репризы','repeatCount',2,0],['∥','Двойная черта','isDoubleBar',true,false]])option('measure',label,title,currentBar,key,value,reset)
for(const [label,num,den] of [['²⁄₄',2,4],['³⁄₄',3,4],['⁴⁄₄',4,4],['⁶⁄₈',6,8],['¹²⁄₈',12,8]])btn($('measure'),label,'Размер такта '+num+'/'+den,()=>{
 const mb=currentBar(),n=mb.timeSignatureNumerator,d=mb.timeSignatureDenominator
 function size(a,b){mb.timeSignatureNumerator=a;mb.timeSignatureDenominator=b}
 edit(()=>size(num,den),()=>size(n,d))
})
for(const [group,label,title,key,value] of [
 ['timing','••','Две точки','dots',2],['timing','<','Крещендо','crescendo',1],['timing','>','Диминуэндо','crescendo',2],
 ['strokes','↑','Бой вверх','brushType',1],['strokes','↓','Бой вниз','brushType',2],['strokes','⇡','Арпеджио вверх','brushType',3],['strokes','⇣','Арпеджио вниз','brushType',4],['strokes','∨','Медиатор вверх','pickStroke',1],['strokes','⊓','Медиатор вниз','pickStroke',2]
])option(group,label,title,currentBeat,key,value)
for(const [label,title,key,value] of [
 ['↗','Восходящий слайд','slideOutType',3],['↘','Нисходящий слайд','slideOutType',4],['/₃','Подъезд снизу','slideInType',1],['⁵∖','Подъезд сверху','slideInType',2],['3/5','Слайд','slideOutType',1],['⌒','Легато-слайд','slideOutType',2],['≈','Широкое вибрато','vibrato',2],['∧','Сильный акцент','accentuated',2]
])option('art',label,title,currentNote,key,value)
for(let j=0;j<4;j++){
 const b=btn($('voices'),j+1,'Голос '+(j+1),()=>{
 const target=bar()
 if(!target.voices[j]){
  const added=staff().bars.map((b,k)=>[b,b.voices.length,score.masterBars[k]])
  edit(()=>{
   for(const [b,old,mb] of added)addExtraVoices(b,mb,j+1)
   voiceIndex=j;i=0
  },()=>{for(const [b,old] of added)b.voices.splice(old)})
 }else{voiceIndex=j;i=0;refreshSelection()}
 })
 extra.push(()=>{b.disabled=staff().isPercussion;b.title=(bar().voices[j]?"Голос ":"Создать голос ")+(j+1);b.classList.toggle('on',voice()===bar().voices[j])})
}
function updatePanel(){
 renderPattern()
 extra.forEach(fn=>fn())
 const n=currentNote()
 $('pitch').textContent=n?pitchName(n.realValue):'—'
 displayBeatInfo(beats()[i])
 $('counter').textContent=(m+1)+' / '+score.masterBars.length
}
function formatTime(ms){return [Math.floor(ms/60000),Math.floor(ms/1000)%60].map(x=>String(x).padStart(2,'0')).join(':')}
api.playerPositionChanged?.on(e=>{setText('length','/ '+formatTime(e.endTime))})

const accents=document.createElement('div')
accents.id='accents'
$('score').after(accents)
function renderAccents(){
 accents.replaceChildren()
 const lookup=api.renderer.boundsLookup
 if(!score||!lookup||!staff().tuning.length||api.settings.display.staveProfile!==A.StaveProfile.Tab)return
 const fragment=document.createDocumentFragment()
 for(const bar of staff().bars){
 const drawn=new Set()
 for(const v of bar.voices)for(const b of v.beats){
 const accent=b.notes.find(n=>n.accentuated)?.accentuated
 if(!accent||drawn.has(b.playbackStart))continue
 const bounds=lookup.findBeat(b)
 if(!bounds)continue
 drawn.add(b.playbackStart)
 const tag=document.createElement('i')
 tag.textContent=['','>','∧','–'][accent]
 tag.style.left=($('score').offsetLeft+bounds.onNotesX)+'px'
 tag.style.top=($('score').offsetTop+bounds.visualBounds.y-7*api.settings.display.scale)+'px'
 tag.style.fontSize=(13*api.settings.display.scale)+'px'
 fragment.append(tag)
 }
 }
 accents.append(fragment)
}
api.postRenderFinished.on(renderAccents)
api.postRenderFinished.on(()=>{
 if(restoreTop!==null){main.scrollTop=restoreTop;restoreTop=null}
})
function changeBrush(b,value){
 const old=b.brushType,duration=b.brushDuration
 const next=old===value?0:value
 const ticks=next===0?0:(old&&old<=2&&next<=2&&duration?duration:next<=2?30:180)
 edit(()=>{b.brushType=next;b.brushDuration=ticks},()=>{b.brushType=old;b.brushDuration=duration})
}
const pattern=document.createElement('div')
pattern.id='pattern'
$('strokes').after(pattern)
function renderPattern(){
 pattern.replaceChildren()
 const names=['·','↑','↓','⇡','⇣']
 beats().forEach((b,j)=>{
 const sign=names[b.brushType]||'·'
 const pick=['','∨','⊓'][b.pickStroke]
 const accent=b.notes.some(n=>n.accentuated)
 const item=btn(pattern,(accent?'>':'')+(sign==='·'&&pick?pick:sign),'Доля '+(j+1)+' · '+(['Без боя','Бой вверх','Бой вниз','Арпеджио вверх','Арпеджио вниз'][b.brushType]),()=>{
 i=j;refreshSelection();mark(true)
 })
 item.classList.toggle('on',j===i)
 })
 pattern.scrollLeft=Math.max(0,i*24-pattern.clientWidth/2)
}

const guitarVoices=[
 'Классическая · нейлон','Акустическая · сталь','Джазовая электрогитара',
 'Чистая электрогитара','Приглушённая электрогитара','Электрогитара · овердрайв',
 'Электрогитара · дисторшн','Гитарные флажолеты'
]
const isGuitar=n=>Number.isInteger(n)&&((n>=24&&n<=31)||n===33||n===34)
const guitarProgram=n=>n>=32&&n<=39?(n===34?34:33):isGuitar(n)?n:25
function updateVoiceNames(){
 const live=$('soundBank').value==='recorded'
 const profiles=['Jazz Combo','Twin Clean','Muted','British Crunch','High Gain']
 const names=guitarVoices.map((name,j)=>[j+24,live&&profiles[j-2]?name+' · '+profiles[j-2]:name])
 const bass=live?'Yamaha RBX':'GM'
 names.push([33,'Бас · '+bass+' · пальцы'],[34,'Бас · '+bass+' · медиатор'])
 const select=$('program'),previous=select.value
 select.replaceChildren(...names.map(([id,label])=>new Option(label,id)))
 if(previous)select.value=previous
}
updateVoiceNames()
// Match actual played bar occurrences, including repeats, without editing the score.
function softenRinging(file){
 const windows=new Map()
 for(const bar of api.tickCache.masterBars){
  for(const tr of score.tracks)for(const st of tr.staves){
   if(st.isPercussion)continue
   for(const voice of st.bars[bar.masterBar.index]?.voices||[])for(const beat of voice.beats){
    const start=bar.start+beat.playbackStart
    for(const n of beat.notes){
     if(n.isTieDestination)continue
     const key=tr.index+':'+n.calculateRealValue(false,true)
     if(!windows.has(key))windows.set(key,[])
     windows.get(key).push({start,end:start+beat.playbackDuration,ring:n.isLetRing})
    }
   }
  }
 }
 for(const event of file.events){
  if(!(event instanceof A.midi.NoteOnEvent))continue
  const list=windows.get(event.track+':'+event.noteKey)
  if(!list)continue
  const hit=list.findLast(x=>event.tick>=x.start&&event.tick<x.end)
  if(hit?.ring)event.noteVelocity=Math.max(1,Math.round(event.noteVelocity*.75))
 }
}
// Remap non-guitar programs in the playback stream only, keeping the imported score intact.
api.midiLoad.on(file=>{
 softenRinging(file)
 for(const event of file.events){
  if(event.type!==192||event.channel%16===9)continue
  const tr=score.tracks[event.track]
  if(!tr||tr.staves[0].isPercussion)continue
  if(event.program>=32&&event.program<=39){event.program=guitarProgram(event.program);continue}
  if(!isGuitar(event.program))event.program=guitarProgram(tr.playbackInfo.program)
 }
})
const presets=[
 ['Нейлон · камерный',24,3,-2,-4,0],['Нейлон · фламенко',24,-2,3,4,0],['Нейлон · серенада',24,2,1,-3,.14],
 ['Акустика · студия',25,1,-1,2,0],['Акустика · фолк',25,3,-3,4,0],['Акустика · пальцы',25,-2,3,1,.08],
 ['Акустика · зал',25,1,-2,2,.23],['Джаз · клуб',26,4,1,-6,0],['Джаз · соло',26,-1,4,-2,.09],
 ['Джаз · бархат',26,3,-2,-5,.16],['Чистый · стекло',27,-3,-1,5,0],['Чистый · блюз',27,2,4,-2,0],
 ['Чистый · кантри',27,-3,2,4,.11],['Чистый · дрим-поп',27,1,-3,3,.29],['Чистый · эмбиент',27,3,-2,-2,.35],
 ['Мьют · фанк',28,-4,2,5,0],['Мьют · грув',28,4,1,-2,0],['Мьют · даб',28,3,-3,-4,.27],
 ['Овердрайв · винтаж',29,2,3,-4,0],['Овердрайв · гараж',29,-2,4,3,0],['Овердрайв · стадион',29,3,-2,2,.19],
 ['Овердрайв · соло',29,-1,5,-1,.15],['Дисторшн · ритм',30,2,-2,2,0],['Дисторшн · металл',30,4,-5,4,0],
 ['Дисторшн · гранж',30,2,4,-4,0],['Дисторшн · лид',30,-2,5,2,.18],['Дисторшн · стена',30,4,-2,-2,.12],
 ['Флажолеты · хрусталь',31,-4,1,5,.08],['Флажолеты · мерцание',31,-1,-3,3,.24],['Флажолеты · космос',31,2,2,-3,.36]
]
let tone=null, rack=null
const soundControls=['drive','room','widthFx']
for(const key of soundControls){
 const control=$(key)
 control.value=localStorage.getItem('amp.'+key)??control.value
 const label=$(key==='room'?'spaceValue':key+'Value')
 label.textContent=control.value+'%'
 control.oninput=()=>{
  localStorage.setItem('amp.'+key,control.value)
  label.textContent=control.value+'%'
  routeSound()
 }
}
function guitarRack(source){
 const ctx=source.context
 const gain=()=>ctx.createGain()
 const filter=(kind,hz,q=1)=>{
  const node=ctx.createBiquadFilter()
  node.type=kind;node.frequency.value=hz;node.Q.value=q;return node
 }
 const filters=[filter('lowshelf',220),filter('peaking',1100),filter('highshelf',3400)]
 const body=filter('peaking',175,.78),presence=filter('peaking',2550,.86)
 const pre=gain(),dry=gain(),warm=gain(),clean=gain(),sum=gain(),wet=gain(),space=gain()
 for(const node of [warm,wet,space])node.gain.value=0
 const shape=ctx.createWaveShaper()
 shape.curve=Float32Array.from({length:4097},(_,j)=>Math.tanh((j/2048-1)*1.65)/1.65)
 shape.oversample='2x'
 const echo=ctx.createDelay();echo.delayTime.value=.245
 // Keep early reflections out of the mono sum.
 const side=gain(),spread=gain(),inverse=gain(),pair=ctx.createChannelMerger(2)
 spread.gain.value=0
 inverse.gain.value=-1
 const mono=filter('highpass',245,.7)
 mono.channelCount=1
 mono.channelCountMode='explicit'
 const early=dry.connect(mono).connect(filter('lowpass',6200,.65))
 for(const [ms,level] of [[9.3,.34],[15.7,-.29],[24.1,.24],[36.2,-.17],[49.6,.12]]){
  const tap=ctx.createDelay(.1),weight=gain()
  tap.delayTime.value=ms/1000
  weight.gain.value=level
  early.connect(tap).connect(weight).connect(side)
 }
 side.connect(spread).connect(pair,0,0)
 spread.connect(inverse).connect(pair,0,1)
 pair.connect(sum)
 const compressor=ctx.createDynamicsCompressor()
 compressor.threshold.value=-8;compressor.knee.value=7;compressor.ratio.value=10
 compressor.attack.value=.002;compressor.release.value=.12
 const limit=ctx.createWaveShaper()
 limit.curve=Float32Array.from({length:8193},(_,j)=>{
  const x=j/4096-1,a=Math.abs(x)
  return a<=.72?x:Math.sign(x)*(.72+.17*Math.tanh((a-.72)/.17))
 })
 const room=ctx.createConvolver()
 const ir=ctx.createBuffer(2,Math.floor(ctx.sampleRate*1.12),ctx.sampleRate)
 let seed=361
 for(let c=0;c<2;c++){
  const data=ir.getChannelData(c)
  for(let j=Math.floor(.014*ctx.sampleRate);j<data.length;j++){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0
   data[j]=(seed/2147483648-1)*Math.exp(-6.1*j/data.length)
  }
  for(const [ms,level] of [[19,.9],[34,.72],[53,.46],[76,.28]])data[Math.floor(ctx.sampleRate*(ms+c*4)/1000)]+=level*10
 }
 room.buffer=ir
 source.disconnect(ctx.destination)
 source.connect(filters[0]).connect(filters[1]).connect(filters[2]).connect(body).connect(presence)
 presence.connect(clean).connect(dry)
 presence.connect(pre).connect(shape).connect(warm).connect(dry)
 dry.connect(sum)
 dry.connect(echo).connect(wet).connect(sum)
 dry.connect(filter("highpass",180,.7)).connect(filter("lowpass",5600,.7)).connect(room).connect(space).connect(sum)
 sum.connect(compressor).connect(limit).connect(ctx.destination)
 return {source,filters,body,presence,pre,dry,warm,clean,wet,space,spread,limit}
}
function routeSound(){
 const output=api.player?.output
 if(!output)return
 const source=Object.values(output).find(x=>x instanceof AudioNode&&['AudioWorkletNode','ScriptProcessorNode'].includes(x.constructor.name))
 if(!source)return
 if(rack?.source.context!==source.context){
  rack?.limit.disconnect()
  rack=guitarRack(source)
 }else if(rack.source!==source){
  // alphaTab replaces its worklet after pause. Reuse the filters and room impulse.
  source.disconnect(source.context.destination)
  source.connect(rack.filters[0])
  rack.source=source
 }
 const saturation=+$('drive').value/100,room=+$('room').value/100,width=+$('widthFx').value/100
 if(rack.tone===tone&&rack.drive===saturation&&rack.room===room&&rack.width===width)return
 Object.assign(rack,{tone,drive:saturation,room,width})
 const ramp=(node,value)=>node.gain.setTargetAtTime(value,source.context.currentTime,.025)
 rack.filters.forEach((f,j)=>ramp(f,tone?.[j+2]||0))
 ramp(rack.body,2.8*saturation);ramp(rack.presence,1.6*saturation)
 ramp(rack.pre,1+1.45*saturation)
 ramp(rack.warm,.32*saturation);ramp(rack.clean,1-.32*saturation)
 ramp(rack.spread,width)
 ramp(rack.space,room*.74);ramp(rack.wet,tone?.[5]||0)
 ramp(rack.dry,(tone?.[5]>.2 ? .84 : 1)/(1+.35*saturation+.18*room+.12*width))
}
let idleAudio,routeTimer
api.playerStateChanged.on(e=>{
 clearTimeout(idleAudio);clearTimeout(routeTimer)
 if(e.state){
  routeTimer=setTimeout(routeSound,60)
 }else{
  // Let reverb decay. The player activates the context again on play.
  idleAudio=setTimeout(()=>{
   const ctx=rack?.source.context
   if(!api.playerState&&ctx?.state==='running')ctx.suspend().catch(()=>{})
  },1500)
 }
})
api.playedBeatChanged.on(()=>{routeSound()})
presets.forEach((p,j)=>$('tone').add(new Option(p[0],j)))
function instrument(program,preset){
 if(!isGuitar(program)||staff().isPercussion)return
 resumeMidi={score,tick:api.tickPosition,play:api.playerState===1,range:api.playbackRange}
 const tr=score.tracks[t],info=tr.playbackInfo
 const events=tr.staves.flatMap(s=>s.bars[0].voices.flatMap(v=>v.beats[0]?.automations||[])).filter(a=>a.type===M.AutomationType.Instrument&&a.ratioPosition===0)
 const before=[info.program,...events.map(a=>a.value)],old=tone
 function assign(values,sound){
 info.program=values[0];events.forEach((a,k)=>a.value=values[k+1]);tone=sound;routeSound()
 }
 edit(()=>assign(Array(events.length+1).fill(program),preset),()=>assign(before,old))
}
$('tone').onchange=e=>{
 const selected=presets[e.target.value]
 if(selected)instrument(selected[1],selected)
 else{tone=null;routeSound()}
}
$('program').onchange=e=>instrument(+e.target.value,null)
function showNotation(profile){
 const s=staff()
 if(!s.tuning.length||s.isPercussion)profile=2
 s.showStandardNotation=profile!==3
 s.showTablature=profile!==2
 api.settings.display.staveProfile=profile
 for(const b of document.querySelectorAll('[data-profile]')){
 b.classList.toggle('on',+b.dataset.profile===profile)
 b.disabled=(!s.tuning.length||s.isPercussion)&&+b.dataset.profile!==2
 }
 api.updateSettings()
}

const homeDialog=$('startPage')
const library=new Promise(resolve=>{
 const request=indexedDB.open('guitarnoob-recent',1)
 request.onupgradeneeded=()=>request.result.createObjectStore('songs',{keyPath:'id'})
 request.onsuccess=()=>resolve(request.result)
 request.onerror=()=>resolve(null)
})
async function remember(title,bytes){
 const db=await library
 if(!db)return
 const store=db.transaction('songs','readwrite').objectStore('songs')
 const id=crypto.randomUUID()
 const row={id,title:title||'Без названия',time:Date.now(),bytes}
 store.getAll().onsuccess=e=>{
 const rows=e.target.result.sort((a,b)=>b.time-a.time)
 let count=0
 for(const item of rows)if(item.title===row.title||++count>=8)store.delete(item.id)
 store.put(row)
 }
}
async function recentList(){
 const db=await library
 const rows=db?await new Promise(resolve=>{
 const req=db.transaction('songs').objectStore('songs').getAll()
 req.onsuccess=()=>resolve(req.result)
 req.onerror=()=>resolve([])
 }):[]
 const box=$('recents');box.replaceChildren()
 $('clearRecent').hidden=!rows.length
 if(!rows.length){
 box.innerHTML='<div class="emptyHome">'+icons['folder-open']+'Здесь появятся открытые партитуры</div>'
 return
 }
 for(const row of rows.sort((a,b)=>b.time-a.time)){
 const item=btn(box,'','Открыть локальную копию',()=>{
 
 try{
 const s=A.importer.ScoreLoader.loadScoreFromBytes(row.bytes,api.settings)
 load(s,false,row.title);remember(row.title,row.bytes)
 }catch(e){$('homeMsg').textContent=e.message}
 })
 item.innerHTML='<b>'+icons['music-2']+'</b><strong></strong><small></small>'
 item.querySelector('strong').textContent=row.title
 item.querySelector('small').textContent='Локальная копия · '+new Date(row.time).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'})
 }
}
function startPage(){
 refreshLibrary?.()
 if(score)pauseInPlace()
 $('resume').hidden=!score
 $('resume').textContent='Вернуться · '+(score?.title||'Без названия')+(dirty?' *':'')
 $('homeMsg').textContent=''
 showHomeTabs()
 homeDialog.showModal()
 homeDialog.scrollTop=0
 recentList()
}
$('clearRecent').onclick=async()=>{
 if(!confirm('Удалить локальные копии из недавних? Исходные файлы останутся на диске.'))return
 const db=await library
 db.transaction('songs','readwrite').objectStore('songs').clear().onsuccess=recentList
}
$('goStart').onclick=startPage
$('resume').onclick=()=>homeDialog.close()
homeDialog.oncancel=e=>{if(!score)e.preventDefault()}
$('startOpen').onclick=()=>$('openFile').click()
$('startNew').onclick=()=>$('fresh').click()
function makeTemplate(bass){
 
 const s=A.importer.ScoreLoader.loadAlphaTex((bass?'\\tuning G2 D2 A1 E1 . ':'')+'r r r r')
 const tr=s.tracks[0]
 tr.name=bass?'Бас-гитара':'Классическая гитара'
 tr.playbackInfo.program=bass?33:24
 load(s)
}
$('guitarTemplate').onclick=()=>makeTemplate(false)
$('bassTemplate').onclick=()=>makeTemplate(true)
$('example').onclick=()=>{
 
 const demo=A.importer.ScoreLoader.loadAlphaTex('0.6 2.5 2.4 0.3 | 3.6 2.5 0.4 0.3 | 0.5 2.4 2.3 1.2 | (0.6 2.5 2.4 0.3 0.2 0.1).1')
 demo.title='Вечерний рифф';demo.tracks[0].name='Гитара'
 load(demo)
}
let refreshLibrary
startPage()
function openNative(data,name){
 try{
 const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));const s=A.importer.ScoreLoader.loadScoreFromBytes(bytes,api.settings)
 if(!s.tracks.length||!s.masterBars.length)throw Error('Нет дорожек')
 load(s,false,name);remember(s.title,bytes);return true
 }catch(e){message('Ошибка открытия · '+e.message);return false}
}
if(host){
 $('openFile').onclick=()=>{host.postMessage('open')}
 setupLibrary(host)
 host.postMessage('ready')
}







function setupLibrary(bridge){
 $('library').hidden=false
 const files=new Map(),size=50
 let page=0,busy=true,pending=false,timer
 refreshLibrary=()=>{if(pending)render()}
 const collator=new Intl.Collator('ru',{numeric:true,sensitivity:'base'})
 const dates=new Intl.DateTimeFormat('ru-RU')
 function render(reset=false){
  clearTimeout(timer);timer=null;pending=false
  if(reset){page=0;$('libRows').scrollTop=0}
  const query=$('libSearch').value.trim().toLowerCase(),type=$('libType').value
  const matches=Array.from(files.values()).filter(f=>(!type||type===f.type)&&f.path.toLowerCase().includes(query))
  matches.sort($('libOrder').value==='date'?(a,b)=>b.modified-a.modified:(a,b)=>collator.compare(a.name,b.name))
  const count=matches.length
  $('libCount').textContent=count===files.size?count:count+' из '+files.size
  page=Math.min(page,Math.max(0,Math.ceil(count/size)-1))
  const box=$('libRows')
  const oldTop=box.scrollTop
  const rows=document.createDocumentFragment()
  for(const f of matches.slice(page*size,(page+1)*size)){
   const item=btn(rows,'',f.path,()=>{bridge.postMessage('score|'+f.path)})
   item.innerHTML='<b></b><span><strong></strong><small></small></span><time></time>'
   item.querySelector('b').textContent=f.ext.toUpperCase()
   item.querySelector('strong').textContent=f.name
   item.querySelector('small').textContent=f.folder
   item.querySelector('time').textContent=dates.format(f.modified)
   rows.append(item)
  }
  if(!count){
   const info=document.createElement('p')
   info.textContent=busy?'Ищу партитуры…':'Партитуры не найдены'
   rows.append(info)
  }
  box.replaceChildren(rows);box.scrollTop=oldTop
  $('libPage').parentNode.hidden=count<=size
  $('libPage').textContent=(page+1)+' / '+Math.ceil(count/size)
  $('libPrev').disabled=page===0
  $('libNext').disabled=(page+1)*size>=count
 }
 for(const id of ['libSearch','libOrder','libType'])$(id).oninput=()=>render(true)
 for(const [id,delta] of [['libPrev',-1],['libNext',1]])$(id).onclick=()=>{page+=delta;render();$('libRows').scrollTop=0}
 $('rescan').onclick=()=>bridge.postMessage(busy?'cancelScan':'scan')
 bridge.addEventListener('message',({data})=>{
  if(data.audio)return
  if(data.reset)files.clear()
  for(const f of data.items||[]){
   const sep=Math.max(f.path.lastIndexOf('\\'),f.path.lastIndexOf('/')),dot=f.path.lastIndexOf('.')
   const ext=f.path.slice(dot+1).toLowerCase()
   files.set(f.path,{...f,ext,name:f.path.slice(sep+1,dot),folder:f.path.slice(0,sep),type:ext.startsWith('gp')?'gp':ext==='capx'?'capx':'xml'})
  }
  busy=!(data.done||data.stopped||data.error)
  $('scanStatus').textContent=data.error|| (busy?'Поиск на дисках…':data.stopped?'Поиск остановлен':data.skipped?'Поиск завершён · пропущено '+data.skipped:'Поиск завершён')
  $('rescan').textContent=busy?'Остановить':'Обновить'
  if(data.reset)page=0
  pending=true
  if(!homeDialog.open)return
  if(!busy||data.reset)render(data.reset)
  else timer??=setTimeout(()=>{timer=null;if(homeDialog.open)render()},250)
 })
}







function displayBeatInfo(beat){
 if(!beat)return
 const mb=beat.voice.bar.masterBar
 $('beatStatus').textContent=(beat.index+1)+' · '+(beat.voice.index+1)
 $('beatStatus').title='Доля · голос'
 $('timeSig').textContent=mb.timeSignatureNumerator+'/'+mb.timeSignatureDenominator
}
$('rowCount').innerHTML=$('bars').innerHTML
$('rowCount').value=$('bars').value
$('rowCount').onchange=e=>{
 $('bars').value=e.target.value
 $('bars').dispatchEvent(new Event('change'))
}
$('lastBar').onclick=()=>jump(score.masterBars.length-1)
for(const [id,target] of [['waveTool','audioTrack'],['neckTool','fretboard'],['mixTool','equalizer']]){
 $(id).onclick=()=>$(target).click()
}
let transposeSteps=0
function shiftPlayback(amount){
 transposeSteps=Math.max(-12,Math.min(12,amount))
 $('transposeValue').textContent=(transposeSteps>0?'+':'')+transposeSteps
 $('tuneUp').disabled=transposeSteps===12
 $('tuneDown').disabled=transposeSteps===-12
 if(score)api.changeTrackTranspositionPitch(score.tracks.filter(tr=>!tr.staves[0].isPercussion),transposeSteps)
}
$('tuneUp').onclick=()=>shiftPlayback(transposeSteps+1)
$('tuneDown').onclick=()=>shiftPlayback(transposeSteps-1)
api.midiLoaded.on(()=>{if(transposeSteps)shiftPlayback(transposeSteps)})
