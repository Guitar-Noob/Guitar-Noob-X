'use strict'

// YIN difference function with a fixed window and parabolic lag refinement.
// Average the input down to about 12 kHz before comparing candidate periods.
function pitchDetector(sampleRate, size){
 const step=Math.max(1,Math.round(sampleRate/12000)), rate=sampleRate/step
 const x=new Float32Array(Math.floor(size/step))
 const min=Math.floor(rate/950),max=Math.min(x.length>>1,Math.ceil(rate/20))
 const diff=new Float32Array(max+1)
 return samples=>{
  let power=0
  for(let j=0;j<x.length;j++){
   let v=0
   for(let k=0;k<step;k++)v+=samples[j*step+k]
   x[j]=v/step
   power+=x[j]*x[j]
  }
  if(power/x.length<.000004)return 0
  let sum=0
  for(let lag=1;lag<=max;lag++){
   let d=0
   for(let j=0;j<max;j++){
    const delta=x[j]-x[j+lag]
    d+=delta*delta
   }
   sum+=d
   diff[lag]=sum?d*lag/sum:1
   const i=lag-1
   if(i>=min&&diff[i]<.15&&diff[i]<=diff[i-1]&&diff[i]<diff[lag]){
    const shift=(diff[i-1]-diff[lag])/(2*(diff[i-1]+diff[lag]-2*diff[i]))
    return rate/(i+shift)
   }
  }
  return 0
 }
}

function openTuner(){
 if(api.playerState===1)pauseInPlace()
 panel('Тюнер',`
 <div id="tuner">
  <div class="toolGrid">
   <label>Инструмент<select id="tunerKind"></select></label>
   <label>Строй<select id="tunerPreset"></select></label>
  </div>
  <div id="tunerDisplay">
   <div id="tunerReadout"><strong id="tunerNote">—</strong><div><b id="tunerCents">—</b><div id="tunerHz">A4 = 440 Гц</div></div></div>
   <div id="tunerScale"><span id="tunerNeedle" hidden></span></div>
   <div id="tunerTicks"><span>−50</span><span>−25</span><span>0</span><span>+25</span><span>+50</span></div>
   <div id="tunerHint" role="status"></div>
  </div>
  <div id="tunerStrings"></div>
  <div id="tunerTarget"><span></span><button id="tunerPlay">♪ Эталон</button></div>
  <label>Микрофон<select id="tunerInput"></select></label>
   <small>Звук обрабатывается на устройстве. Играйте по одной струне.</small>
 </div>`)
 const nativeMic=window.gnx?.mic, media=navigator.mediaDevices,kind=$('tunerKind'),preset=$('tunerPreset'),input=$('tunerInput')
 const hint=$('tunerHint'),display=$('tunerDisplay'),strings=$('tunerStrings'),needle=$('tunerNeedle')
 const target=$('tunerTarget').firstChild,play=$('tunerPlay')
 const toggle=btn(studio.querySelector('.toolBottom'),'Включить микрофон','',start)
 toggle.type='button';toggle.id='tunerStart'
 const guitar=[40,45,50,55,59,64],bass=[28,33,38,43]
 const kinds={
  electric:['Электрогитара · 6',guitar], acoustic:['Акустика · 6',guitar],
  nylon:['Классическая · 6',guitar], seven:['Электрогитара · 7',[35,...guitar]],
  eight:['Электрогитара · 8',[30,35,...guitar]],
  bass:['Бас · 4',bass],bass5:['Бас · 5',[23,...bass]],bass6:['Бас · 6',[23,...bass,48]],
  uke:['Укулеле',[67,60,64,69]]
 }
 if(score&&!homeDialog.open&&!staff().isPercussion&&staff().tuning.length)
  kinds.track=['Текущая дорожка',Array.from(staff().tuning).reverse()]
 let notes=[],manual=-1,active=-1,ctx,stream,timer,request=0,closed=false,muteUntil=0
 let captureId=null
 let devicesVersion=0,samples=[],lastTone=0,preferred=localStorage.getItem('tuner.mic')||''
 const hz=p=>440*2**((p-69)/12)
 const setHint=text=>{if(hint.textContent!==text)hint.textContent=text}
 function selectString(index){
  active=index
  ;[...strings.children].forEach((el,j)=>{
   el.setAttribute('aria-pressed',String(j===manual+1))
   el.classList.toggle('detected',index>=0&&j===index+1)
  })
  target.textContent=index<0?'Выберите струну для эталона':pitchName(notes[index])+'  ·  '+hz(notes[index]).toFixed(2)+' Гц'
  play.disabled=index<0
 }
 function reset(){
  samples=[];lastTone=0;needle.hidden=true
  display.classList.remove('inTune')
  $('tunerNote').textContent=manual<0?'—':pitchName(notes[manual])
  $('tunerCents').textContent='—';$('tunerHz').textContent='A4 = 440 Гц'
  setHint(stream||captureId?'Сыграйте открытую струну':'Микрофон выключен')
  selectString(manual)
 }
 function setPreset(){
  stopReference()
  notes=JSON.parse(preset.value)
  localStorage.setItem('tuner.'+kind.value,preset.value)
  strings.replaceChildren()
  for(let j=-1;j<notes.length;j++){
   const el=btn(strings,j<0?'Авто':pitchName(notes[j]),'',()=>{stopReference();manual=j;reset()})
   el.type='button'
   if(j>=0){
    const number=document.createElement('small')
    number.textContent=notes.length-j
    el.prepend(number)
   }
  }
  manual=-1;reset()
 }
 function setKind(){
  stopReference()
  const base=kinds[kind.value][1]
  const add=(label,values)=>preset.add(new Option(label,JSON.stringify(values)))
  preset.replaceChildren()
  if(kind.value==='track')add('Строй дорожки',base)
  else if(kind.value==='uke'){
   add('GCEA',base);add('Low G',[55,60,64,69]);add('DGBE',[50,55,59,64])
  }else{
   add('Стандартный',base)
   for(const shift of [0,1,2,3,4]){
    const lower=base.map(p=>p-shift)
    if(shift)add(['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B'][lower[0]%12]+' Standard',lower)
    lower[0]-=2
    if(hz(lower[0])>=21)add('Drop '+pitchName(lower[0]).slice(0,-1),lower)
   }
   if(base===guitar){
    add('DADGAD',[38,45,50,55,57,62]);add('Open G',[38,43,50,55,59,62])
    add('Open D',[38,45,50,54,57,62]);add('Open E',[40,47,52,56,59,64])
   }
  }
  preset.value=localStorage.getItem('tuner.'+kind.value)||''
  if(!preset.value)preset.selectedIndex=0
  localStorage.setItem('tuner.kind',kind.value)
  setPreset()
 }
 options('tunerKind',Object.fromEntries(Object.entries(kinds).map(([id,[name]])=>[id,name])),localStorage.getItem('tuner.kind')||'electric')
 if(!kind.value)kind.selectedIndex=0
 kind.onchange=setKind;preset.onchange=setPreset;setKind()
 play.onclick=()=>{
  if(active<0)return
  const program=kind.value==='track'?score.tracks[t].playbackInfo.program:
   kind.value.startsWith('bass')?33:({nylon:24,acoustic:25,uke:100}[kind.value]??27)
  referencePitch(notes[active],program,seconds=>{
   muteUntil=performance.now()+seconds*1000+300
   samples=[]
  })
 }
 function measure(freq){
  const now=performance.now()
  if(now<muteUntil)return
  if(!freq){
   if(lastTone&&now-lastTone>400)reset()
   return
  }
  lastTone=now
  samples.push(freq)
  if(samples.length>3)samples.shift()
  freq=[...samples].sort((a,b)=>a-b)[samples.length>>1]
  const midi=69+12*Math.log2(freq/440)
  const index=manual>=0?manual:notes.reduce((best,p,j)=>Math.abs(p-midi)<Math.abs(notes[best]-midi)?j:best,0)
  if(index!==active)selectString(index)
  const cents=Math.round(100*(midi-notes[index])),tuned=Math.abs(cents)<=4
  $('tunerNote').textContent=pitchName(Math.round(midi))
  $('tunerHz').textContent=freq.toFixed(1)+' Гц'
  $('tunerCents').textContent=(cents>0?'+':'')+cents+' ¢'
  needle.hidden=false;needle.style.left=Math.max(0,Math.min(100,50+cents))+'%'
  display.classList.toggle('inTune',tuned)
  setHint(tuned?'Настроено':cents<0?'Подтяните струну':'Ослабьте струну')
 }
 async function devices(){
  const version=++devicesVersion
  try{
   const list=nativeMic?(await nativeMic('microphones')).map(label=>({kind:'audioinput',label,deviceId:label})):await media.enumerateDevices()
   if(closed||version!==devicesVersion)return
   input.replaceChildren(new Option('Системный микрофон',''))
   for(const d of list)if(d.kind==='audioinput'&&d.deviceId&&d.deviceId!=='default')
    input.add(new Option(d.label||'Микрофон '+input.length,d.deviceId))
   const current=stream?.getAudioTracks()[0]?.getSettings().deviceId
   const has=id=>[...input.options].some(o=>o.value===id)
   if(preferred&&has(current))input.value=current
   else if(has(preferred))input.value=preferred
  }catch{ /* The system default can still be opened. */ }
 }
 function stop(){
  request++
  if(captureId)nativeMic('mic_stop',{id:captureId}).catch(()=>{})
  captureId=null
  clearInterval(timer)
  stream?.getTracks().forEach(track=>track.stop());stream=null
  ctx?.close().catch(()=>{});ctx=null
  toggle.textContent='Включить микрофон'
  if(!closed)reset()
 }
 async function start(){
  stop()
  const token=request,device=input.value
  errorText('');toggle.textContent='Остановить'
  setHint('Подключение…')
  try{
   if(nativeMic){
    const id=captureId=crypto.randomUUID()
    await nativeMic('mic_start',{id,device})
    if(token!==request)return
    reset()
    let detect
    const read=async()=>{
     try{
      const [rate,data]=await nativeMic('mic_read',{id})
      if(token!==request)return
      if(data.length===2048){
       detect??=pitchDetector(rate,data.length)
       measure(detect(data))
      }
      timer=setTimeout(read,65)
     }catch{
      if(token===request){stop();devices();errorText('Не удалось открыть микрофон. Выберите другой вход.')}
     }
    }
    read()
    return
   }
   ctx=new AudioContext()
   await ctx.resume()
   if(token!==request)return
   const audio={echoCancellation:false,noiseSuppression:false,autoGainControl:false}
   if(device)audio.deviceId={exact:device}
   else if(preferred)audio.deviceId={ideal:preferred}
   const capture=await media.getUserMedia({audio})
   if(token!==request){capture.getTracks().forEach(t=>t.stop());return}
   stream=capture
   stream.getAudioTracks()[0].onended=()=>{
    if(token===request){stop();devices();errorText('Микрофон отключён')}
   }
   const analyser=ctx.createAnalyser()
   analyser.fftSize=ctx.sampleRate>64000?16384:8192
   const filter=ctx.createBiquadFilter()
   filter.type='lowpass';filter.frequency.value=1800
   ctx.createMediaStreamSource(stream).connect(filter).connect(analyser)
   const data=new Float32Array(analyser.fftSize),detect=pitchDetector(ctx.sampleRate,data.length)
   timer=setInterval(()=>{analyser.getFloatTimeDomainData(data);measure(detect(data))},65)
   reset();devices()
  }catch(e){
   if(token!==request)return
   stop()
   errorText(e.name==='NotAllowedError'?'Разрешите доступ к микрофону в настройках системы':'Не удалось открыть микрофон. Выберите другой вход.')
  }
 }
 input.add(new Option('Системный микрофон',''))
 input.onchange=()=>{
  preferred=input.value;localStorage.setItem('tuner.mic',preferred)
  if(ctx||captureId)start()
 }
 toggle.onclick=()=>ctx||captureId?stop():start()
 if(nativeMic)devices()
 else if(media?.getUserMedia){
  devices();media.addEventListener('devicechange',devices)
 }else{toggle.disabled=true;errorText('Микрофон недоступен')}
 function dispose(){
  closed=true;stop()
  media?.removeEventListener('devicechange',devices)
  window.removeEventListener('pagehide',dispose)
 }
 window.addEventListener('pagehide',dispose)
 // The command palette can close and reopen this same dialog in one event.
 function onClose(){
  if(studio.open&&display.isConnected)return
  studio.removeEventListener('close',onClose)
  dispose()
 }
 studio.addEventListener('close',onClose)
}
register('Инструменты','openTuner','Тюнер',openTuner)
$('homeTuner').onclick=openTuner
