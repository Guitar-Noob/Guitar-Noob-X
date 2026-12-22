'use strict'
const studio=document.createElement('dialog')
studio.id='studio'
document.body.append(studio)
const operations=new Map()
function register(group,id,label,action,quick=false){
 let menu=[...$('menus').children].find(d=>d.firstChild.textContent===group)
 if(!menu){
  menu=document.createElement('details');menu.name='menu'
  menu.innerHTML='<summary></summary><div></div>';menu.firstChild.textContent=group;$('menus').append(menu)
 }
 const run=()=>{menu.open=false;action()}
 const b=btn(menu.lastChild,label,label,run);b.id=id
 operations.set(label,run)
 if(quick)btn($('shortcuts'),label,label,run)
}
function panel(title,html,save){
 studio.innerHTML='<form><div class="toolTitle"><strong></strong><span></span><button type="button" aria-label="Закрыть">×</button></div>'+html+'<p id="toolError" role="alert"></p><div class="toolBottom"><button type="button">Закрыть</button><button class="primary">Применить</button></div></form>'
 studio.querySelector('strong').textContent=title
 studio.querySelectorAll('button').forEach(b=>{b.type='button'})
 studio.querySelector('.toolTitle button').onclick=studio.querySelector('.toolBottom button').onclick=()=>studio.close()
 const submit=studio.querySelector('.primary')
 submit.hidden=!save;submit.type='submit'
 studio.querySelector('form').onsubmit=e=>{
  e.preventDefault()
  if(save&&save()!==false)studio.close()
 }
 if(!studio.open)studio.showModal()
}
function options(id,choices,value){
 for(const [key,label] of Object.entries(choices))$(id).add(new Option(label,key))
 $(id).value=String(value)
}
function errorText(text){$('toolError').textContent=text;return false}
function fields(obj,values){
 const old=Object.fromEntries(Object.keys(values).map(k=>[k,obj[k]]))
 edit(()=>Object.assign(obj,values),()=>Object.assign(obj,old))
}
function interval(){
 const [a,b]=loopBars||[m,m]
 return [Math.min(a,b),Math.max(a,b)]
}
function chosenBars(){
 const [a,b]=interval()
 return staff().bars.slice(a,b+1)
}
function updateIndices(){
 const masters=score.masterBars
 let start=0
 masters.forEach((mb,j)=>{
  mb.index=j;mb.start=start;mb.score=score
  mb.previousMasterBar=masters[j-1]||null;mb.nextMasterBar=masters[j+1]||null
  if(!mb.isAnacrusis)start+=mb.calculateDuration()
 })
 for(const tr of score.tracks)for(const st of tr.staves)st.bars.forEach((b,j)=>{
  b.staff=st;b.index=j;b.previousBar=st.bars[j-1]||null;b.nextBar=st.bars[j+1]||null
 })
 score.rebuildRepeatGroups()
}
function modifyBars(insert){
 const [a,b]=interval(),count=insert?1:b-a+1
 if(!insert&&(count>=score.masterBars.length||!confirm('Удалить такты '+(a+1)+'–'+(b+1)+' во всех дорожках?')))return
 const ref=score.masterBars[a],mb=new M.MasterBar()
 mb.timeSignatureNumerator=ref.timeSignatureNumerator;mb.timeSignatureDenominator=ref.timeSignatureDenominator
 const arrays=[score.masterBars],created=[mb]
 for(const tr of score.tracks)for(const st of tr.staves){
  arrays.push(st.bars)
  const bar=new M.Bar(),v=new M.Voice()
  bar.clef=st.bars[a].clef;bar.keySignature=st.bars[a].keySignature
  bar.addVoice(v);addExtraVoices(bar,mb,st.bars[a].voices.length)
  for(let j=0;j<mb.timeSignatureNumerator;j++)v.addBeat(rest(mb.timeSignatureDenominator))
  created.push(bar)
 }
 const removed=arrays.map(list=>list.slice(a,a+count))
 clearLoop()
 edit(()=>{
  arrays.forEach((list,j)=>insert?list.splice(a,0,created[j]):list.splice(a,count))
  updateIndices();m=Math.min(a,score.masterBars.length-1);i=0
 },()=>{
  arrays.forEach((list,j)=>insert?list.splice(a,1):list.splice(a,0,...removed[j]))
  updateIndices()
 })
}
register('Такт','insertBar','Вставить такт',()=>modifyBars(true))
register('Такт','deleteBar','Удалить такты',()=>modifyBars(false))
function duplicateBeat(src){
 function scalar(target,source){
  for(const [k,v] of Object.entries(source))if(!['id','index','displayStart','playbackStart','timer'].includes(k)&&!k.startsWith('_')&&['number','boolean','string'].includes(typeof v))target[k]=v
  return target
 }
 const out=scalar(new M.Beat(),src)
 if(src.lyrics)out.lyrics=src.lyrics.slice()
 for(const note of src.notes){
  const n=scalar(new M.Note(),note)
  for(const p of note.bendPoints||[])n.addBendPoint(new M.BendPoint(p.offset,p.value))
  out.addNote(n)
 }
 for(const p of src.whammyBarPoints||[])out.addWhammyBarPoint(new M.BendPoint(p.offset,p.value))
 return out
}
function fillVoice(v,list){
 v.beats=[];v._isEmpty=true;v._isRestOnly=true
 for(const b of list)v.addBeat(b)
}
let clip=null
function copyBars(){
 clip={source:staff(),bars:chosenBars().map(b=>(b.voices[voiceIndex]||b.voices[0]).beats.map(duplicateBeat))}
 message('Скопировано тактов · '+clip.bars.length)
}
function pasteBars(){
 if(!clip)return message('Сначала скопируйте такты')
 if(clip.source.tuning.length!==staff().tuning.length)return message('Разное количество струн')
 if(m+clip.bars.length>staff().bars.length)return message('Добавьте такты в конце партитуры')
 const voices=clip.bars.map((_,j)=>staff().bars[m+j].voices[voiceIndex])
 if(voices.some(v=>!v))return message('В целевых тактах отсутствует выбранный голос')
 const before=voices.map(v=>v.beats.slice()),after=clip.bars.map(list=>list.map(duplicateBeat))
 if(clip.source!==staff())for(const b of after.flat())b.chordId=null
 const replace=lists=>voices.forEach((v,j)=>fillVoice(v,lists[j]))
 edit(()=>{replace(after);i=0},()=>replace(before))
}
register('Правка','copyBars','Копировать такты · Ctrl+C',copyBars)
register('Правка','pasteBars','Вставить в такты · Ctrl+V',pasteBars)
register('Правка','transpose','Транспонировать',()=>{
 const notes=chosenBars().flatMap(b=>b.voices.flatMap(v=>v.beats.flatMap(bt=>bt.notes.filter(n=>n.string>0&&!n.isDead))))
 panel('Транспонирование · такты '+interval().map(x=>x+1).join('–'),'<label>Полутонов<input type="number" id="semitones" min="-24" max="24" value="1" required></label><small>На текущих струнах. Обозначения аккордов сохраняются.</small>',()=>{
  const d=+$('semitones').value
  if(!notes.length||notes.some(n=>n.fret+d<0||n.fret+d>36))return errorText('Выход за пределы грифа или нет струнных нот')
  const shift=delta=>notes.forEach(n=>n.fret+=delta)
  edit(()=>shift(d),()=>shift(-d))
 })
})
register('Такт','barSettings','Раздел и темп',()=>{
 const mb=currentBar(),a=mb.tempoAutomations
 panel('Такт '+(m+1),'<label>Название раздела<input id="partName" placeholder="Куплет, припев…"></label><label>Темп в начале такта<input type="number" min="20" max="400" id="partTempo" placeholder="Без изменения"></label><label>Знаки при ключе<select id="keySig"></select></label>',()=>{
  const section=new M.Section();section.text=$('partName').value.trim()
  const tempos=a.filter(x=>x.ratioPosition!==0)
  if($('partTempo').value)tempos.unshift(M.Automation.buildTempoAutomation(false,0,+$('partTempo').value,2))
  const b=bar(),old=b.keySignature,oldSection=mb.section,key=+$('keySig').value
  edit(()=>{mb.section=section.text?section:null;mb.tempoAutomations=tempos;b.keySignature=key},()=>{mb.section=oldSection;mb.tempoAutomations=a;b.keySignature=old})
 })
 $('partName').value=mb.section?.text||''
 $('partTempo').value=a.find(x=>x.ratioPosition===0)?.value||''
 const names=['C♭','G♭','D♭','A♭','E♭','B♭','F','C','G','D','A','E','B','F♯','C♯']
 names.forEach((x,j)=>$('keySig').add(new Option(x,j-7)));$('keySig').value=bar().keySignature
},true)
register('Нота','tuplet','Триоли и группы',()=>{
 const list=beats().slice(i)
 panel('Ритмическая группа','<label>Количество нот<input type="number" min="1" max="16" value="3" id="tupleN" required></label><label>За время скольких нот<input type="number" min="1" max="16" value="2" id="tupleD" required></label><small>Начиная с выбранной доли. Для снятия укажите равные числа.</small>',()=>{
  const n=+$('tupleN').value,d=+$('tupleD').value
  if(n>list.length)return errorText('В такте недостаточно долей')
  const group=list.slice(0,n),old=group.map(b=>[b.tupletNumerator,b.tupletDenominator])
  edit(()=>group.forEach(b=>{b.tupletNumerator=n===d?-1:n;b.tupletDenominator=n===d?-1:d}),()=>group.forEach((b,j)=>{[b.tupletNumerator,b.tupletDenominator]=old[j]}))
 })
})
register('Нота','makeRest','Пауза вместо нот',()=>{
 const b=currentBeat(),old=b.notes.slice()
 edit(()=>old.forEach(n=>b.removeNote(n)),()=>old.forEach(n=>b.addNote(n)))
})
register('Эффекты','technique','Бенд и приёмы',()=>{
 const b=currentBeat(),n=currentNote()
 if(!n)return message('Выберите ноту на струне')
 panel('Приёмы игры','<div class="toolGrid"><label>Бенд<select id="bend"></select></label><label>Флажолет<select id="harm"></select></label><label>Левая рука<select id="leftFinger"></select></label><label>Мелизм<select id="orn"></select></label><label>Правая рука<select id="hand"></select></label><label>Плавность звука<select id="fade"></select></label></div>',()=>{
  const old=[n.bendType,n.bendPoints,n.maxBendPoint,n.harmonicType,n.harmonicValue,n.leftHandFinger,n.ornament,b.tap,b.slap,b.pop,b.fade]
  const amount=+$('bend').value,h=+$('harm').value,f=+$('leftFinger').value,o=+$('orn').value,r=$('hand').value,fade=+$('fade').value
  edit(()=>{
   if(amount>=0){
    n.bendPoints=n.maxBendPoint=null;n.bendType=0
    if(amount){n.addBendPoint(new M.BendPoint(0,0));n.addBendPoint(new M.BendPoint(60,amount));n.bendType=M.BendType.Bend}
   }
   n.harmonicType=h;n.harmonicValue=h===1?n.fret:h?12:0;n.leftHandFinger=f;n.ornament=o
   b.tap=r==='tap';b.slap=r==='slap';b.pop=r==='pop';b.fade=fade
  },()=>{[n.bendType,n.bendPoints,n.maxBendPoint,n.harmonicType,n.harmonicValue,n.leftHandFinger,n.ornament,b.tap,b.slap,b.pop,b.fade]=old})
 })
 options('bend',{'-1':'Оставить как есть',0:'Нет',1:'¼ тона',2:'½ тона',4:'Тон',6:'1½ тона',8:'2 тона'},-1)
 options('harm',['Нет','Натуральный','Искусственный','Щипковый','Тэппинг','Полуфлажолет','Обратная связь'],n.harmonicType)
 options('leftFinger',{'-2':'Без указания','-1':'Открытая',0:'Большой',1:'Указательный',2:'Средний',3:'Безымянный',4:'Мизинец'},n.leftHandFinger)
 options('orn',['Нет','Обратное группетто','Группетто','Верхний мордент','Нижний мордент'],n.ornament)
 options('hand',{none:'Обычная',tap:'Тэппинг',slap:'Слэп',pop:'Подцеп'},b.tap?'tap':b.slap?'slap':b.pop?'pop':'none')
 options('fade',['Обычная','Нарастание','Затухание','Волна'],b.fade)
},true)
const pitches=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B']
const intervals={'':[0,4,7],m:[0,3,7],5:[0,7],7:[0,4,7,10],maj7:[0,4,7,11],m7:[0,3,7,10],m7b5:[0,3,6,10],dim:[0,3,6],dim7:[0,3,6,9],aug:[0,4,8],sus2:[0,2,7],sus4:[0,5,7],6:[0,4,7,9],m6:[0,3,7,9],9:[0,4,7,10,2],m9:[0,3,7,10,2],add9:[0,4,7,2],madd9:[0,3,7,2],maj9:[0,4,7,11,2],'7sus4':[0,5,7,10]}
const openShapes={C:'x32010',D:'xx0232',E:'022100',F:'133211',G:'320003',A:'x02220',B:'x24442',Am:'x02210',Bm:'x24432',Dm:'xx0231',Em:'022000',Fm:'133111',Gm:'355333','F#m':'244222',C7:'x32310',D7:'xx0212',E7:'020100',A7:'x02020',G7:'320001',B7:'x21202',Am7:'x02010',Em7:'020000',Dm7:'xx0211',Cmaj7:'x32000',Dmaj7:'xx0222',Dsus4:'xx0233',Dsus2:'xx0230',Asus2:'x02200',Asus4:'x02230','G/B':'x20003','C/G':'332010','D/F#':'200232'}
function rootNumber(name){
 return ({C:0,D:2,E:4,F:5,G:7,A:9,B:11}[name[0].toUpperCase()]+(name[1]==='#'?1:name[1]==='b'?-1:0)+12)%12
}
function chordShape(raw){
 const saved=ownChords().find(x=>x.name.toLowerCase()===raw.trim().toLowerCase()&&x.frets.length===staff().tuning.length)
 if(saved)return saved
 const match=/^([a-gA-G][#b]?)([^/]*)(?:\/([a-gA-G][#b]?))?$/.exec(raw.trim().replaceAll('♯','#').replaceAll('♭','b'))
 if(!match)return
 const root=match[1][0].toUpperCase()+match[1].slice(1)
 const quality=({'M':'',M7:'maj7',min:'m',maj:'',sus:'sus4','+':'aug','°':'dim'})[match[2]]??match[2].toLowerCase()
 if(!Object.hasOwn(intervals,quality))return
 const name=root+quality+(match[3]?'/'+match[3][0].toUpperCase()+match[3].slice(1):'')
 const tuning=staff().tuning.slice().reverse()
 if(!tuning.length||staff().isPercussion)return
 if(openShapes[name]&&tuning.join()==='40,45,50,55,59,64')return {name,frets:[...openShapes[name]].map(x=>x==='x'?-1:+x)}
 const bass=rootNumber(match[3]||root),tones=intervals[quality].map(n=>(rootNumber(root)+n)%12)
 let best=null,cost=Infinity
 // Search four-fret windows. Keep the bass and every chord tone, then prefer low positions.
 for(let start=0;start<=12;start++){
  let states=new Map([[0,{frets:[],cost:0}]])
  for(const pitch of tuning){
   const next=new Map()
   for(const [mask,state] of states){
    for(const fret of [-1,start,start+1,start+2,start+3]){
     const pc=(pitch+fret)%12,idx=tones.indexOf(pc)
     if(fret>=0&&((!mask&&pc!==bass)||(idx<0&&(mask||pc!==bass))))continue
     const key=fret<0?mask:mask|128|(idx<0?0:1<<idx)
     const value=state.cost+(fret<0?(mask?12:5):fret===0?0:1+(fret-start)*.45)
     if(!next.has(key)||next.get(key).cost>value)next.set(key,{frets:[...state.frets,fret],cost:value})
    }
   }
   states=next
  }
  const full=states.get(128|((1<<tones.length)-1))
  if(full&&full.cost+start*2<cost){cost=full.cost+start*2;best=full.frets}
 }
 if(best)return {name,frets:best}
}
function putChord(shape){
 const b=currentBeat(),s=staff()
 if(!b||!shape||s.isPercussion||shape.frets.length!==s.tuning.length)return false
 const old=b.notes.slice(),empty=b.isEmpty,oldId=b.chordId
 const chord=new M.Chord(),id=crypto.randomUUID()
 chord.name=shape.name;chord.strings=shape.frets.slice().reverse()
 const positive=shape.frets.filter(x=>x>0)
 chord.firstFret=Math.max(...positive)>5?Math.min(...positive):1
 const notes=[]
 shape.frets.forEach((f,j)=>{
  if(f<0)return
  const n=new M.Note();n.fret=f;n.string=j+1;n.dynamics=b.dynamics
  n.isLetRing=old.some(x=>x.isLetRing&&x.string===n.string)||!!old.length&&old.every(x=>x.isLetRing)
  notes.push(n)
 })
 const replace=(list,key,isEmpty)=>{
  for(const n of b.notes.slice())b.removeNote(n)
  for(const n of list)b.addNote(n)
  b.chordId=key;b.isEmpty=isEmpty
 }
 edit(()=>{s.addChord(id,chord);replace(notes,id,false)},()=>{replace(old,oldId,empty);s.chords.delete(id)})
 message(shape.name+' · '+shape.frets.map(x=>x<0?'×':x).join(' '))
 return true
}
const inline=document.createElement('div')
inline.id='inlineChord';inline.hidden=true
inline.innerHTML='<input id="chordInput" autocomplete="off" maxlength="20" aria-label="Аккорд" placeholder="Am, F#m, G7"><button id="chordOK">Вставить ↵</button><small></small>'
document.body.append(inline)
let chordTarget=null
$('chordInput').addEventListener('keydown',e=>{
 if(e.ctrlKey||e.metaKey||e.altKey||!/[а-яё]/i.test(e.key)||!/^Key[A-Z]$/.test(e.code))return
 if(ownChords().some(x=>x.name.toLowerCase().startsWith(($('chordInput').value+e.key).toLowerCase())))return
 e.preventDefault()
 const x=$('chordInput')
 x.setRangeText(e.shiftKey?e.code.slice(-1):e.code.slice(-1).toLowerCase(),x.selectionStart,x.selectionEnd,'end')
 x.oninput()
})
function closeChord(){inline.hidden=true;chordTarget=null}
function promptChord(initial=''){
 if(!currentBeat()||!staff().tuning.length||staff().isPercussion)return message('Выберите струнную дорожку')
 chordTarget=currentBeat()
 const r=$('marker').getBoundingClientRect(),area=main.getBoundingClientRect()
 inline.hidden=false
 inline.style.left=Math.max(8,Math.min(innerWidth-266,r.width?r.left-45:area.left+35))+'px'
 inline.style.top=Math.min(innerHeight-102,Math.max(area.top+5,r.top-92))+'px'
 $('chordInput').value=initial;$('chordInput').focus();$('chordInput').oninput()
}
$('chordInput').oninput=()=>{
 const shape=chordShape($('chordInput').value)
 inline.querySelector('small').textContent=shape?shape.name+'   ·   '+shape.frets.map(f=>f<0?'×':f).join('  '):'Введите аккорд · Esc для отмены'
 $('chordOK').disabled=!shape
}
$('chordOK').onclick=()=>{
 if(chordTarget===currentBeat()&&putChord(chordShape($('chordInput').value)))closeChord()
}
$('chordInput').onkeydown=e=>{
 e.stopPropagation()
 if(e.key==='Escape')closeChord()
 if(e.key==='Enter'||e.key===' '){e.preventDefault();$('chordOK').click()}
}
document.addEventListener('pointerdown',e=>{if(!inline.contains(e.target))closeChord()},true)
main.addEventListener('scroll',closeChord)
register('Нота','addChord','Аккорд',()=>promptChord(),true)
for(const name of ['Am','C','G','Dm','Em','F','E7','D'])btn($('quickChords'),name,'Вставить '+name,()=>{
 if(!putChord(chordShape(name)))message('Аппликатура недоступна для этого строя')
})
register('Нота','chordBuilder','Аппликатура',()=>{
 if(!staff().tuning.length||staff().isPercussion)return message('Выберите струнную дорожку')
 panel('Редактор аккорда','<label>Название<input id="chName" required maxlength="30"></label><div id="chordGrid"></div><label><input type="checkbox" id="storeShape" checked> Сохранить в моих аккордах</label><small>Лады от толстой струны к тонкой. −1 означает пропуск струны.</small>',()=>{
  const frets=[...$('chordGrid').querySelectorAll('input')].map(x=>+x.value)
  if(!frets.some(f=>f>=0))return errorText('Укажите хотя бы одну звучащую струну')
  const name=$('chName').value.trim()
  if(!name)return errorText('Введите название')
  if($('storeShape').checked)saveShape(name,frets)
  return putChord({name,frets})
 })
 $('chName').value=currentBeat().chord?.name||''
 staff().tuning.slice().reverse().forEach((pitch,j)=>{
  const l=document.createElement('label');l.textContent=pitchName(pitch)
  const x=document.createElement('input');x.type='number';x.min=-1;x.max=36;x.required=true
  x.value=currentBeat().notes.find(n=>n.string===j+1)?.fret??-1;l.append(x);$('chordGrid').append(l)
 })
},true)

function ownChords(){
 try{return JSON.parse(localStorage.getItem('myChords')||'[]')}catch{return []}
}
function saveShape(name,frets){
 const records=ownChords().filter(x=>x.name.toLowerCase()!==name.toLowerCase())
 records.push({name,frets})
 localStorage.setItem('myChords',JSON.stringify(records))
 showOwn()
}
function showOwn(){
 const box=$('ownChords')
 box.replaceChildren()
 for(const entry of ownChords()){
  const line=document.createElement('div')
  btn(line,entry.name,'Вставить '+entry.name,()=>{if(!putChord(entry))message('Количество струн не совпадает')})
  btn(line,'×','Удалить из моих аккордов',()=>{
   if(!confirm('Удалить «'+entry.name+'» из словаря?'))return
   localStorage.setItem('myChords',JSON.stringify(ownChords().filter(x=>x.name!==entry.name)));showOwn()
  })
  box.append(line)
 }
}
showOwn()
function commands(){
 const all=new Map(operations)
 for(const menu of $('menus').children)for(const item of menu.querySelectorAll('button'))if(!all.has(item.textContent))all.set(item.textContent,()=>item.click())
 panel('Палитра команд','<input type="search" id="command" placeholder="Команда или название аккорда"><div id="commandList"></div>')
 const input=$('command'),list=$('commandList')
 input.oninput=()=>{
  list.replaceChildren()
  const value=input.value.trim(),shape=chordShape(value)
  function action(name,fn){const button=btn(list,name,name,()=>{studio.close();fn()});button.type='button'}
  if(shape)action('Вставить '+shape.name,()=>putChord(shape))
  for(const [name,run] of all)if(name.toLowerCase().includes(value.toLowerCase()))action(name,run)
 }
 input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();list.firstChild?.click()}}
 input.oninput();input.focus()
}
register('Инструменты','commands','Команды · Ctrl+E',commands)
window.addEventListener('keydown',e=>{
 if(homeDialog.open||!score)return
 if(studio.open){e.stopImmediatePropagation();return}
 if(e.target.matches('input,select,textarea')||e.altKey)return
 const key=e.code
 const command=shortcut(e)?{KeyC:copyBars,KeyV:pasteBars,KeyE:commands}[key]:null
 if(command){e.preventDefault();e.stopImmediatePropagation();command();return}
 if(!e.ctrlKey&&!e.metaKey&&/^Key[A-G]$/.test(key)){
  e.preventDefault();e.stopImmediatePropagation();promptChord(key.slice(-1))
 }
},true)
function inferChord(notes){
 const classes=new Set(notes.map(n=>n%12))
 if(classes.size<3)return null
 let best=0,label=null
 for(const root of classes)for(const type of ['','m','7','maj7','m7','dim','sus4','sus2']){
  const tones=intervals[type].map(n=>(n+root)%12)
  const hits=tones.filter(n=>classes.has(n)).length
  if(hits<3||hits<tones.length)continue
  const weight=hits*3-(classes.size-hits)*2+(root===Math.min(...notes)%12 ? .6 :0)
  if(weight>best){best=weight;label=pitches[root]+type}
 }
 return label
}
function audioMethod(data){
 return data.rhythm?'Riff v4 · сетка 1/8':Object.keys(data.tracks).length>1?'Разделение · сетка 1/16':'Сетка 1/16'
}
function audioScore(data){
 const out=new M.Score()
 out.title=data.title
 const bpm=Math.max(30,Math.min(300,data.bpm)),rate=bpm/15
 // Drum alignment can shift the last note past the nominal audio length.
 let last=0
 if(data.rhythm)for(const events of Object.values(data.tracks)){
  for(const [start] of events)last=Math.max(last,Math.round(start*rate)+1)
 }
 const count=Math.max(1,Math.ceil(Math.max(data.duration*rate,last)/16))
 for(let j=0;j<count;j++){
  const mb=new M.MasterBar()
  if(!j)mb.tempoAutomations.push(M.Automation.buildTempoAutomation(false,0,bpm,2))
  out.addMasterBar(mb)
 }
 const labels={guitar:'Гитара',bass:'Бас',vocals:'Вокал · мелодия',piano:'Клавиши',other:'Аккомпанемент',drums:'Ударные'}
 const harmony=new Map()
 let channel=0
 for(const [key,events] of Object.entries(data.tracks)){
  if(key==='drums')continue
  for(const [a,z,p] of events){
   const start=Math.round(a*rate)
   for(let j=Math.floor(start/4);j<Math.ceil(z*rate/4);j++){
    if(!harmony.has(j))harmony.set(j,[])
    harmony.get(j).push(p)
   }
  }
 }
 let chordStaff=null,previous=''
 for(const key of Object.keys(labels)){
  const events=data.tracks[key]
  if(!events?.length)continue
  const tr=new M.Track();tr.ensureStaveCount(1)
  const st=tr.staves[0],bass=key==='bass',drum=key==='drums'
  const tuning=bass?[43,38,33,28]:[64,59,55,50,45,40]
  tr.name=labels[key];tr.shortName=labels[key].slice(0,6)
  st.isPercussion=drum
  if(!drum){
   st.stringTuning=new M.Tuning('Standard',tuning,true)
   st.displayTranspositionPitch=-12
   st.showTablature=true
   if(!chordStaff&&(!bass||Object.keys(data.tracks).every(k=>['bass','drums'].includes(k))))chordStaff=st
  }
  st.showStandardNotation=true
  tr.playbackInfo.primaryChannel=drum?9:channel
  tr.playbackInfo.secondaryChannel=drum?9:(channel===8?10:channel+1)
  if(!drum)channel+=2
  tr.playbackInfo.program=drum?0:bass?(data.rhythm?34:33):key==='vocals'?27:key==='guitar'?25:24
  out.addTrack(tr)
  const grid=new Map()
  for(const [a,z,p,v] of events){
   const index=Math.round(a*rate)
   if(index>=16*count)continue
   if(!grid.has(index))grid.set(index,[])
   grid.get(index).push({pitch:p,volume:v,len:Math.max(1,Math.round((z-a)*rate))})
  }
  let hand=2
  for(let j=0;j<count;j++){
   const bar=new M.Bar(),voice=new M.Voice()
   if(drum)bar.clef=M.Clef.Neutral
   if(bass)bar.clef=M.Clef.F4
   st.addBar(bar);bar.addVoice(voice)
   for(let k=0;k<16;){
    const step=j*16+k,group=grid.get(step)||[]
    let until=1
    while(k+until<16&&!grid.has(step+until))until++
    const space=group.length?Math.min(until,Math.max(...group.map(a=>a.len))):until
    const length=[16,8,4,2,1].find(x=>x<=space)
    const b=rest(16/length)
    const used=new Set(),played=new Set(),fretted=[]
    for(const event of group.sort((a,b)=>b.volume-a.volume)){
     let p=event.pitch
     const n=new M.Note()
     if(drum){n.percussionArticulation=p}
     else{
      while(p<tuning.at(-1))p+=12
      while(p>tuning[0]+24)p-=12
      if(played.has(p))continue
      const choices=tuning.map((open,r)=>({r,f:p-open})).filter(x=>x.f>=0&&x.f<=24&&!used.has(x.r))
      if(!choices.length)continue
      const cost=x=>x.f===0?0:Math.abs(hand-x.f)+x.f*.23+(fretted.length?Math.max(0,Math.abs(fretted[0]-x.f)-4)*8:0)
      const {r,f}=choices.sort((a,b)=>cost(a)-cost(b))[0]
      n.string=tuning.length-r;n.fret=f
      if(!bass&&event.len>until&&key==="guitar")n.isLetRing=true
      used.add(r);played.add(p);if(f)fretted.push(f)
     }
     b.addNote(n)
    }
    if(fretted.length)hand=fretted.reduce((x,y)=>x+y)/fretted.length
    if(st===chordStaff&&b.notes.length){
     const keys=[...played].sort((a,b)=>a-b)
     const fifth=keys.length===2&&keys[1]-keys[0]===7
     const label=fifth?pitches[keys[0]%12]+'5':inferChord(harmony.get(Math.floor(step/4))||[])
     if(label&&label!==previous){
      const c=new M.Chord();c.name=label;c.strings=tuning.map(()=>-1);c.showDiagram=false
      b.chordId='auto-'+step;st.addChord(b.chordId,c);previous=label
     }
    }
    voice.addBeat(b);k+=length
   }
  }
 }
 if(!out.tracks.length)throw Error('Нет распознанных партий')
 out.finish(api.settings)
 return out
}
let previewApi=null
function clearPreview(){
 if(previewApi){previewApi.destroy();previewApi=null}
 $('audioPreview')?.remove()
 studio.classList.remove('previewing')
}
function showPreview(data){
 const box=document.createElement('section')
 box.id='audioPreview'
 box.innerHTML='<h3>Первые 30 секунд готовы. Продолжить до конца?</h3><p></p><div class="previewTools"><button type="button" id="listenPreview" disabled>Загрузка звука…</button><select id="previewTrack" aria-label="Партия для просмотра"></select></div><div id="previewScroll"><div id="previewNotes"></div></div><small>После продолжения темп и ноты на стыке могут уточниться.</small>'
 $('progressText').before(box)
 studio.classList.add('previewing')
 const accept=studio.querySelector('.primary')
 const limited=$('audioLength').value==='120'
 if(limited)box.querySelector('h3').textContent='Первые 30 секунд готовы. Продолжить до 2:00?'
 accept.textContent=limited?'Да, до 2:00':'Да, продолжить до конца'
 accept.disabled=false
 studio.querySelector('.toolBottom button').textContent='Нет, отменить'
 $('progressText').textContent=''
 if(!Object.values(data.tracks).some(tr=>tr.length)){
  box.querySelector('p').textContent='В начале нет распознанных нот. Продолжить поиск после вступления?'
  box.querySelector('.previewTools').hidden=true
  $('previewScroll').hidden=true
  return
 }
 const song=audioScore(data)
 box.querySelector('p').textContent=audioMethod(data)+' · '+song.tempo+' BPM · Дорожек: '+song.tracks.length+' · '+data.device
 const listen=$('listenPreview'),track=$('previewTrack')
 song.tracks.forEach((tr,j)=>track.add(new Option(tr.name,j)))
 const player=previewApi=new A.AlphaTabApi($('previewNotes'),{
  core:{useWorkers:false,fontDirectory:'/lib/font/',scriptFile:location.origin+'/lib/alphaTab.min.js'},
  display:{scale:.85,staveProfile:A.StaveProfile.Tab},
  player:{enablePlayer:true,soundFont:bankPaths[$('soundBank').value],scrollElement:'#previewScroll',scrollMode:A.ScrollMode.Off}
 })
 player.playerReady.on(()=>{listen.disabled=false;listen.textContent='▶ Прослушать'})
 player.playerStateChanged.on(e=>listen.textContent=e.state?'■ Стоп':'▶ Прослушать')
 player.playerPositionChanged.on(e=>{if(e.currentTime>=data.duration*1000&&player.playerState===1)player.stop()})
 player.error.on(e=>{if(player===previewApi)errorText(e.message||String(e))})
 listen.onclick=()=>player.playerState===1?player.stop():player.play()
 function renderPreview(){
  const tr=song.tracks[+track.value]
  player.settings.display.staveProfile=tr.staves[0].isPercussion?2:3
  player.updateSettings()
  player.renderScore(song,[tr.index])
 }
 track.onchange=()=>{player.stop();renderPreview()}
 renderPreview()
}
function importMedia(){
 if(!host){alert('Распознавание доступно в настольном приложении');return}
 
 panel('Ноты из аудио и видео','<p>Сначала распознаем 30 секунд. Послушайте результат и решите, продолжать ли разбор. Короткие записи откроются сразу.</p><label>Вычисления<select id="processor"><option value="auto">Авто · тест скорости</option><option value="dml">DirectML</option><option value="vulkan">Vulkan + CPU</option><option value="cpu">Только CPU</option></select></label><small>Vulkan ускоряет распознавание нот. Разделение партий в этом режиме выполняет CPU.</small><label>Режим<select id="separation"><option value="rhythm">Авто · разделение и коррекция риффов Riff v4</option><option value="stems">Соло · разделить без коррекции риффов</option><option value="quick">Одна гитара · быстро</option></select></label><label>Разобрать<select id="audioLength"><option value="full">Всю запись</option><option value="120">Первые 2 минуты</option></select></label><div class="toolGrid"><label>Темп BPM<input type="number" id="audioBpm" min="30" max="300" placeholder="Автоматически"></label><label>Порог распознавания<select id="accuracy"><option value="normal">Средний</option><option value="high">Меньше лишних нот</option><option value="low">Больше тихих нот</option></select></label></div><small>Для быстрых низких риффов с ударными автоматически уточняем темп и высоту нот. Для соло можно отключить коррекцию.</small><p id="progressText"></p>',()=>{
  studio.querySelector('.primary').disabled=true
  if($('audioPreview')){
   clearPreview()
   $('progressText').textContent='Продолжаю распознавание…'
   studio.querySelector('.primary').textContent='Обработка…'
   studio.querySelector('.toolBottom button').textContent='Отменить'
   host.postMessage('continueAudio|'+studio.dataset.busy)
   return false
  }
  if(studio.dataset.busy)return false
  if(score)pauseInPlace()
  $('progressText').textContent='Выбор файла…'
  studio.dataset.busy=crypto.randomUUID()
  for(const field of studio.querySelectorAll('select,input'))field.disabled=true
  host.postMessage(['transcribe',$('separation').value,$('audioBpm').value||0,$('accuracy').value,$('processor').value,studio.dataset.busy,$('audioLength').value].join('|'))
  return false
 })
 if(host.platform==='macos'){
  const select=$('processor')
  select.closest('label').nextElementSibling.hidden=true
  select.replaceChildren(select.querySelector('[value=cpu]'))
  select.disabled=true
  select.value='cpu'
 }else{
 if(host.platform==='linux')$('processor').querySelector('[value=dml]').remove()
 $('processor').value=localStorage.getItem('processor')||'auto'
 if(!$('processor').value)$('processor').value='auto'
 $('processor').onchange=()=>localStorage.setItem('processor',$('processor').value)
 }
 studio.querySelector('.primary').textContent='Выбрать файл…'
}
studio.addEventListener('close',()=>{
 clearPreview()
 if(studio.dataset.busy){delete studio.dataset.busy;host?.postMessage('cancelAudio')}
})
if(host)host.addEventListener('message',({data})=>{
 const result=data.audio
 if(!result||!studio.dataset.busy||data.job!==studio.dataset.busy)return
 if(result.status){$('progressText').textContent=result.status;return}
 if(result.preview){
  try{showPreview(result.preview);return}
  catch(e){host.postMessage('cancelAudio');result.error=e.message}
 }
 clearPreview()
 delete studio.dataset.busy
 for(const field of studio.querySelectorAll('select,input'))field.disabled=false
 studio.querySelector('.primary').textContent='Выбрать файл…'
 studio.querySelector('.toolBottom button').textContent='Закрыть'
 studio.querySelector('.primary').disabled=false
 $('progressText').textContent=''
 if(result.cancelled)return
 if(result.error)return errorText(result.error)
 try{
  const s=audioScore(result.result)
  studio.close();load(s,true)
  message(audioMethod(result.result)+' · '+(result.result.device||'Черновик')+' · '+s.tracks.length+' дор. · '+s.tempo+' BPM')
 }catch(e){errorText(e.message)}
})
$('fromSong').onclick=$('mediaStart').onclick=importMedia
register('Файл','mediaImport','Ноты из MP3 / MP4',importMedia)
function midiBytes(){
 const midi=new A.midi.MidiFile(),handler=new A.midi.AlphaSynthMidiFileHandler(midi,true)
 new A.midi.MidiFileGenerator(score,api.settings,handler).generate()
 const buffer=A.io.ByteBuffer.empty()
 midi.writeTo(buffer)
 return buffer.toArray()
}
register('Файл','exportMidi','Экспорт MIDI',()=>{
 const bytes=midiBytes()
 if(host){
  let data=''
  for(let j=0;j<bytes.length;j+=16384)data+=String.fromCharCode(...bytes.subarray(j,j+16384))
  host.postMessage('midi|'+btoa(data))
 }else{
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([bytes]));a.download=(score.title||'Score')+'.mid';a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
})

const scales={
 'Мажор':[0,2,4,5,7,9,11],'Натуральный минор':[0,2,3,5,7,8,10],
 'Гармонический минор':[0,2,3,5,7,8,11],'Дорийский':[0,2,3,5,7,9,10],
 'Фригийский':[0,1,3,5,7,8,10],'Лидийский':[0,2,4,6,7,9,11],
 'Миксолидийский':[0,2,4,5,7,9,10],'Локрийский':[0,1,3,5,6,8,10],
 'Мажорная пентатоника':[0,2,4,7,9],'Минорная пентатоника':[0,3,5,7,10],
 'Блюз':[0,3,5,6,7,10],'Хроматическая':Array.from({length:12},(_,i)=>i)
}
let referenceAudio,referenceBank,referenceVoice,referenceId=0
async function loadReferences(){
 const response=await fetch('strings.bin')
 if(!response.ok)throw Error()
 const bytes=await response.arrayBuffer(),v=new DataView(bytes),bank=[]
 if(v.getUint32(0)!==0x474e5831)throw Error()
 for(let i=4;i<bytes.byteLength;){
  const length=v.getUint32(i+8,true)
  bank.push({program:v.getUint8(i),key:v.getUint8(i+1),rate:v.getUint16(i+2,true),
   hz:v.getFloat32(i+4,true),pcm:new Int16Array(bytes,i+12,length)})
  i+=12+length*2
 }
 return bank
}
function stopReference(){
 referenceId++
 if(!referenceVoice)return
 const {source,gain}=referenceVoice,now=source.context.currentTime
 gain.gain.cancelScheduledValues(now)
 gain.gain.setTargetAtTime(0,now,.006)
 source.stop(now+.035)
 referenceVoice=null
}
studio.addEventListener('close',stopReference)
async function referencePitch(p,program=score?.tracks[t]?.playbackInfo.program,onStart){
 stopReference()
 const id=referenceId
 try{
  referenceAudio??=new AudioContext()
  const ctx=referenceAudio
  referenceBank??=loadReferences().catch(e=>{referenceBank=null;throw e})
  const [bank]=await Promise.all([referenceBank,ctx.resume()])
  if(id!==referenceId)return
  // Use a clean attack for distorted guitars so overtones do not obscure the pitch.
  const voice=program===100?100:program>=32&&program<=39?(program===34?34:33):program===24?24:program===25?25:27
  const take=bank.filter(x=>x.program===voice).reduce((a,b)=>Math.abs(p-a.key)<=Math.abs(p-b.key)?a:b)
  const buffer=ctx.createBuffer(1,take.pcm.length,take.rate),channel=buffer.getChannelData(0)
  for(let i=0;i<channel.length;i++)channel[i]=take.pcm[i]/32768
  const source=ctx.createBufferSource(),gain=ctx.createGain()
  source.buffer=buffer
  source.playbackRate.value=440*2**((p-69)/12)/take.hz
  const now=ctx.currentTime,duration=Math.min(2.3,buffer.duration/source.playbackRate.value)
  gain.gain.setValueAtTime(.72,now)
  gain.gain.setValueAtTime(.72,now+duration*.78)
  gain.gain.linearRampToValueAtTime(0,now+duration)
  source.connect(gain).connect(ctx.destination)
  referenceVoice={source,gain}
  source.onended=()=>{
   if(referenceVoice?.source===source)referenceVoice=null
   source.disconnect();gain.disconnect()
  }
  source.start(now);source.stop(now+duration)
  onStart?.(duration)
 }catch{
  if(id===referenceId)errorText('Не удалось загрузить записи струн')
 }
}
register('Инструменты','fretboard','Гриф и гаммы',()=>{
 if(!staff().tuning.length||staff().isPercussion)return message('Выберите гитарную дорожку')
 panel('Гриф и гаммы','<div class="toolGrid"><label>Тоника<select id="scaleRoot"></select></label><label>Гамма<select id="scaleName"></select></label></div><div id="neck"></div><p><label><input id="writeNeck" type="checkbox"> Вводить ноту в выбранную долю</label></p><small>Нажмите на лад для прослушивания. Красным выделена тоника, светлым — ноты гаммы.</small>')
 options('scaleRoot',pitches,0);options('scaleName',Object.keys(scales),0)
 function neck(){
  const root=+$('scaleRoot').value,scale=Object.values(scales)[+$('scaleName').value],box=$('neck')
  box.replaceChildren()
  for(let f=0;f<=24;f++){const k=document.createElement('small');k.textContent=f;box.append(k)}
  staff().tuning.forEach((pitch,row)=>{
   for(let f=0;f<=24;f++){
    const p=pitch+staff().capo+f,degree=(p-root+12)%12
    const b=btn(box,pitches[p%12],pitchName(p)+' · лад '+f,()=>{
     referencePitch(p)
     if($('writeNeck').checked){string=row;fret(f)}
    })
    b.type='button';b.className=degree===0?'root':scale.includes(degree)?'inScale':'outScale'
   }
  })
 }
 $('scaleRoot').onchange=$('scaleName').onchange=neck;neck()
},true)
register('Дорожка','setTuning','Строй гитары',()=>{
 const s=staff()
 if(!s.tuning.length)return message('У этой дорожки нет струн')
 panel('Строй гитары','<label>Шаблон<select id="tuneList"></select></label><div id="tuneNotes"></div><small>От толстой струны к тонкой. Номера ладов не изменятся. Нажмите ♪, чтобы услышать эталонный тон.</small>',()=>{
  const values=[...$('tuneNotes select')].map(x=>+x.value).reverse()
  set(s,'stringTuning',new M.Tuning($('tuneList').value,values,false))
 })
 const tunings={'Свой':s.tuning.slice().reverse(),'Стандартный':[40,45,50,55,59,64],'Drop D':[38,45,50,55,59,64],'Drop C':[36,43,48,53,57,62],'На полтона ниже':[39,44,49,54,58,63],DADGAD:[38,45,50,55,57,62],'Open G':[38,43,50,55,59,62],'Open D':[38,45,50,54,57,62],'Бас EADG':[28,33,38,43]}
 for(const [label,tune] of Object.entries(tunings))if(tune.length===s.tuning.length)$('tuneList').add(new Option(label,label))
 function choose(){
  $('tuneNotes').replaceChildren()
  for(const pitch of tunings[$('tuneList').value]){
   const row=document.createElement('div'),sel=document.createElement('select')
   for(let n=12;n<=100;n++)sel.add(new Option(pitchName(n),n))
   sel.value=pitch;row.append(sel);$('tuneNotes').append(row)
   btn(row,'♪','Прослушать',()=>referencePitch(+sel.value)).type='button'
  }
 }
 $('tuneList').onchange=choose;choose()
})
let trainer=null
register('Звук','practice','Тренировка',()=>{
 panel('Тренировка по кругу','<p>Сначала выделите ноты или такты. Без выделения повторяется вся песня.</p><div class="toolGrid"><label>Старт, %<input id="slow" type="number" min="25" max="200" required value="60"></label><label>Цель, %<input id="fast" type="number" min="25" max="200" required value="100"></label><label>Шаг, %<input id="increment" type="number" min="1" max="50" required value="5"></label><label>Повторов на шаг<input id="rounds" type="number" min="1" max="50" required value="2"></label></div><label><input id="count" type="checkbox"> Отсчёт перед началом</label>',()=>{
  const speed=+$('slow').value,target=+$('fast').value
  if(speed>target)return errorText('Начальная скорость выше целевой')
  trainer={speed,target,step:+$('increment').value,rounds:+$('rounds').value,cycles:0,last:-1}
  api.countInVolume=$('count').checked ? .65 :0
  loopState(true);api.tickPosition=api.playbackRange?.startTick||0
  trainingSpeed()
  if(!api.playerState)api.play()
 })
 studio.querySelector('.primary').textContent='Начать'
},true)
function trainingSpeed(){
 const label=trainer.speed+'%'
 if(![...$('speed').options].some(o=>o.value===label))$('speed').add(new Option(label,label))
 $('speed').value=label;api.playbackSpeed=trainer.speed/100
 $('endTraining').hidden=false;$('endTraining').textContent='Тренировка '+label+' ×'
}
function endTraining(){
 if(!trainer)return
 trainer=null;api.countInVolume=0;api.playbackSpeed=1;$('speed').value='100%';$('endTraining').hidden=true
}
$('endTraining').onclick=()=>{endTraining();clearLoop()}
api.playerPositionChanged.on(e=>{
 if(!trainer||api.playerState!==1)return
 if(!api.isLooping){endTraining();return}
 if(e.currentTick+80<trainer.last&&++trainer.cycles%trainer.rounds===0){
  trainer.speed=Math.min(trainer.target,trainer.speed+trainer.step)
  trainingSpeed()
 }
 trainer.last=e.currentTick
})
const backing=document.createElement('audio')
let backingUrl=null,offset=0
function syncBacking(){
 if(!backingUrl||!Number.isFinite(backing.duration))return
 const time=api.timePosition/1000-offset
 if(!api.playerState||time<0||time>=backing.duration){backing.pause();return}
 backing.playbackRate=api.playbackSpeed
 if(Math.abs(backing.currentTime-time)>.15)backing.currentTime=time
 if(backing.paused)backing.play().catch(()=>message('Нажмите воспроизведение повторно'))
}
function removeBacking(){
 backing.pause()
 if(backingUrl)URL.revokeObjectURL(backingUrl)
 backingUrl=null;backing.removeAttribute('src');$('audioName').textContent=''
}
api.playerStateChanged.on(syncBacking);api.playerPositionChanged.on(syncBacking)
backing.onloadedmetadata=syncBacking
backing.onerror=()=>{if(backingUrl)message('Формат фоновой записи не поддерживается')}
$('backFile').onchange=e=>{
 const file=e.target.files[0];if(!file)return
 removeBacking();backingUrl=URL.createObjectURL(file);backing.src=backingUrl;$('audioName').textContent=file.name
 e.target.value=''
}
$('backGain').oninput=e=>backing.volume=e.target.value/100
$('backOffset').onchange=e=>{offset=+e.target.value/1000;syncBacking()}
$('removeAudio').onclick=removeBacking
register('Звук','audioTrack','Фоновая запись',()=>{$('soundTools').open=true;$('soundTools').scrollIntoView({block:'nearest'});$('backFile').click()})
function resetStudio(){
 endTraining();removeBacking();offset=0;$('backOffset').value=0
}
register('Эффекты','equalizer','Эквалайзер и эхо',()=>{
 const current=tone||['Свой',25,0,0,0,0]
 panel('Эффекты общего микса','<div id="eq"></div><small>Применяются при прослушивании. В файл .gp не записываются.</small>',()=>false)
 const inputs=[]
 for(const [j,label] of ['Низкие · 220 Гц','Средние · 1,1 кГц','Высокие · 3,4 кГц','Эхо · 245 мс'].entries()){
  const l=document.createElement('label'),x=document.createElement('input')
  x.type='range';x.min=j===3?0:-10;x.max=j===3 ? .6 :10;x.step=j===3 ? .01 :1;x.value=current[j+2]
  l.textContent=label;l.append(x);$('eq').append(l);inputs.push(x)
 }
 studio.querySelector('form').onsubmit=e=>{
  e.preventDefault();tone=['Свой',score.tracks[t].playbackInfo.program,...inputs.map(x=>+x.value)];routeSound()
  $('tone').value='';studio.close();message('Эффекты применены')
 }
})
$('chordsTop').onclick=()=>promptChord()
const glyph=(id,label,title,action)=>{
 const button=btn($(id),label,title,action)
 button.setAttribute('aria-label',title)
 return button
}
const tool=(id,label,title,target,key,value,off=0)=>{
 option(id,label,title,target,key,value,off)
 $(id).lastChild.setAttribute('aria-label',title)
}
const linkTool=(id,label,title,key)=>glyph(id,label,title,()=>$(key).click())
const smufl=(code)=>String.fromCodePoint(code)
function musicIcon(id,code,title,action){
 const button=glyph(id,smufl(code),title,action)
 button.classList.add('smufl')
}
musicIcon('notation',0xe050,'Скрипичный или басовый ключ',()=>set(bar(),'clef',bar().clef===M.Clef.G2?M.Clef.F4:M.Clef.G2))
linkTool('notation','♯♯','Знаки при ключе','barSettings')
glyph('notation','⁴⁄₄','Указать размер',()=>{
 const b=currentBar(),raw=prompt('Размер такта, например 7/8',b.timeSignatureNumerator+'/'+b.timeSignatureDenominator)
 if(!raw)return
 if(!/^([1-9]|[12]\d|3[0-2])\/(1|2|4|8|16|32)$/.test(raw))return message('Неверный размер')
 const [n,d]=raw.split('/').map(Number)
 fields(b,{timeSignatureNumerator:n,timeSignatureDenominator:d})
})
linkTool('notation','♬³','Триоль или группа','tuplet')
tool('notation','┊','Пунктирная черта',bar,'barLineRight',1)
tool('notation','‖','Двойная тактовая черта',bar,'barLineRight',7)
tool('notation','𝄎','Повтор предыдущего такта',bar,'simileMark',1)
tool('notation','𝄂','Завершающая черта',bar,'barLineRight',6)
for(const [label,v] of [['8va',1],['8vb',3],['15ma',0],['15mb',4]])tool('notation',label,'Октавный перенос '+label,currentBeat,'ottava',v,2)
tool('notation','𝄌','Свободный размер',currentBar,'isFreeTime',true,false)
linkTool('notation','𝄽','Заменить ноты паузой','makeRest')
linkTool('notation','M','Раздел и темп','barSettings')
linkTool('notation','＋','Вставить такт','insertBar')
linkTool('timing','⌒','Лига · соединить с предыдущей нотой','tieNote')
for(const [label,v] of [['𝄫',6],['♭',5],['♮',2],['♯',3],['𝄪',4],['♮×',1]])tool('accidentals',label,'Случайный знак '+label,currentNote,'accidentalMode',v)
for(const [label,n] of [['−',-1],['+',1]])glyph('accidentals',label,'Изменить лад на '+n,()=>{
 const a=currentNote()
 if(a&&a.fret+n>=0&&a.fret+n<=36)fret(a.fret+n)
})
register('Нота','tieNote','Лига',()=>{
 const n=currentNote()
 if(!n)return message('Выберите ноту')
 let prev=currentBeat().previousBeat
 while(prev&&!prev.getNoteOnString(n.string))prev=prev.previousBeat
 if(!prev&&!n.isTieDestination)return message('Нет предыдущей ноты на этой струне')
 set(n,'isTieDestination',!n.isTieDestination)
})
for(const [label,title,value] of [['◇','Натуральный флажолет',1],['◆','Искусственный флажолет',2],['P.H.','Щипковый флажолет',3],['T.H.','Тэппинговый флажолет',4]]){
 glyph('techniques',label,title,()=>{
  const n=currentNote()
  if(!n)return message('Выберите ноту на струне')
  const next=n.harmonicType===value?0:value
  fields(n,{harmonicType:next,harmonicValue:next===1?n.fret:next?12:0})
 })
}
linkTool('techniques','↱','Бенд','technique')
tool('techniques','≋','Вибрато аккорда',currentBeat,'vibrato',1)
tool('techniques','⌁','Широкое вибрато аккорда',currentBeat,'vibrato',2)
tool('techniques','⊗','Удар по заглушённым струнам',currentBeat,'deadSlapped',true,false)
for(const name of ['tap','slap','pop'])glyph('techniques',name,name,()=>{
 const b=currentBeat()
 fields(b,{tap:false,slap:false,pop:false,[name]:!b[name]})
})
tool('techniques','P','Гольпе большим пальцем',currentBeat,'golpe',1)
tool('techniques','i','Гольпе пальцами',currentBeat,'golpe',2)
tool('techniques','⑥','Показать номер струны',currentNote,'showStringNumber',true,false)
tool('techniques','rasg.','Расгеадо',currentBeat,'rasgueado',3)
linkTool('techniques','1 2','Аппликатура пальцев','technique')
for(const [label,title,key,value] of [
 ['<','Нарастание','fade',1],['>','Затухание','fade',2],['<>','Волна громкости','fade',3],['○','Вау открыта','wahPedal',1],['●','Вау закрыта','wahPedal',2],
 ['♬','Соединить рёбра','beamingMode',2],['♪ ♪','Разделить рёбра','beamingMode',1],['♩↕','Перевернуть штиль','invertBeamDirection',true]
])tool('notations',label,title,currentBeat,key,value,value===true?false:0)
for(const [label,title,key] of [['▦','Диаграмма аккорда','chordBuilder'],['▤','Гриф и гаммы','fretboard'],['♩=','Смена темпа','barSettings'],['TXT','Текст над нотой','text'],['A','Метка раздела','barSettings'],['⇅','Транспонировать','transpose'],['◉','Метроном','clickTrack'],['♫','Тренировка','practice']])linkTool('utility',label,title,key)
$('lyrics').textContent='♬ Слова'
$('measure').append($('notation').children[8],$('notation').children[9],$('notation').children[10],$('notation').children[11])
$('notation').after($('measure'))
$('quickChords').before($('shortcuts'))
for(const b of $('shortcuts').children)if(['Аккорд','Бенд и приёмы','Раздел и темп'].includes(b.textContent))b.hidden=true
if(score)updatePanel()
for(const [title,value] of [['Открыть вау',1],['Закрыть вау',2]])tool('strokes',value===1?'◯':'◉',title,currentBeat,'wahPedal',value)
const signs=[0xe264,0xe260,0xe261,0xe262,0xe263]
signs.forEach((code,j)=>{
 const button=$('accidentals').children[j]
 button.classList.add('smufl');button.textContent=smufl(code)
})
for(const [label,key] of [['♯','barSettings'],['↔','transpose']])linkTool('voices',label,$(key).title,key)
for(const [label,type] of [['∿',3],['∾',4],['∽',2],['≀',1]])tool('art',label,['','Обратное группетто','Группетто','Верхний мордент','Нижний мордент'][type],currentNote,'ornament',type)
for(const [label,kind] of [['p',0],['i',1],['m',2],['a',3]])tool('art',label,'Палец правой руки · '+kind,currentNote,'rightHandFinger',kind,-2)
for(const [label,id] of [['♫','tuplet'],['⌁','equalizer'],['♪','audioTrack'],['♬','exportMidi']])linkTool('notation',label,$(id).title,id)
// Keep octave suffixes at full text size, even on a 1× display.
for(const b of Array.from($('measure').children).slice(8))b.classList.add('octave')
for(const [key,title,path] of [
 ['insert','Добавить долю','M14 17V3l7 3v4l-7-3 M14 17a3.5 3 0 1 1-7 0a3.5 3 0 1 1 7 0 M2 7h7 M5.5 3.5v7'],
 ['makeRest','Пауза вместо нот','M10 2l5 6-5 5 5 4c-8-4-9 1-4 5 M14 8l-3 5'],
 ['remove','Удалить долю','M15 17V3 M15 17a3.5 3 0 1 1-7 0a3.5 3 0 1 1 7 0 M2 8h8'],
 ['practice','Тренировка','M7 17V6l13-3v12 M7 10l13-3 M7 17a3 3 0 1 1-6 0a3 3 0 1 1 6 0 M20 15a3 3 0 1 1-6 0a3 3 0 1 1 6 0']
]){
 const b=linkTool('measure','',title,key)
 b.classList.add('beatAction')
 b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>'
}

function seekSection(direction){
 for(let j=m+direction;j>=0&&j<score.masterBars.length;j+=direction){
  if(score.masterBars[j].section){jump(j);return}
 }
 message('В этом направлении больше нет разделов')
}
register('Часть','editSection','Название раздела и темп',()=>$('barSettings').click())
register('Часть','previousSection','Предыдущий раздел',()=>seekSection(-1))
register('Часть','nextSection','Следующий раздел',()=>seekSection(1))
register('Окно','windowHome','Главная страница',startPage)
register('Окно','windowNext','Следующая вкладка · Ctrl+Tab',()=>activateDoc(documentsList[(documentsList.indexOf(currentDoc)+1)%documentsList.length]))
register('Окно','windowClose','Закрыть вкладку · Ctrl+W',()=>closeDoc(currentDoc))
register('Справка','shortcutsHelp','Горячие клавиши',()=>panel('Горячие клавиши','<p>Пробел — играть или приостановить</p><p>Стрелки — выбрать ноту · 0–9 — ввести лад</p><p>Ctrl+O — открыть партитуры · Ctrl+S — сохранить</p><p>Ctrl+Tab — сменить вкладку · Ctrl+W — закрыть</p><p>Ctrl+Z — отменить · Ctrl+Y — повторить</p><p>Ctrl+E — все команды</p>'))
register('Справка','aboutApp','О Guitar Noob X',()=>panel('Guitar Noob X 1.6.3','<p>Редактор партитур и табулатур для Windows и Linux</p><p>Нотная запись и воспроизведение — alphaTab.</p><p>Гитары — Meta Open Sound, FreePats FSBS. Бас — FreePats Yamaha RBX.</p>'))
