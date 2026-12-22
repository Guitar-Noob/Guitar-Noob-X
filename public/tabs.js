const documentsList=[]
let currentDoc=null,restoreTop=null
const anyDirty=()=>documentsList.some(d=>d===currentDoc?dirty:d.dirty)
const tabName=d=>d.name||d.score.title||'Без названия'
function syncTabs(){
 const strip=$('documents')
 if(currentDoc)currentDoc.dirty=dirty
 host?.postMessage(anyDirty()?'dirty':'clean')
 host?.postMessage('caption|'+(currentDoc?tabName(currentDoc)+' — ':'')+'Guitar Noob X')
 if(host?.renderTabs){
  host.renderTabs(documentsList.map(doc=>({
   name:tabName(doc),active:doc===currentDoc,dirty:doc.dirty,
   select:()=>activateDoc(doc),close:()=>closeDoc(doc)
  })),startPage)
  return
 }
 strip.replaceChildren()
 for(const d of documentsList){
  const group=document.createElement('div')
  const select=document.createElement('button'),close=document.createElement('button')
  group.classList.toggle('active',d===currentDoc)
  select.title=tabName(d)
  select.textContent=(d.dirty?'●  ':'')+select.title
  select.onclick=()=>activateDoc(d)
  close.title='Закрыть — '+select.title
  close.textContent='×'
  close.onclick=()=>closeDoc(d)
  group.append(select,close)
  strip.append(group)
 }
 const add=document.createElement('button')
 add.textContent='＋'
 add.title='Главная · открыть или создать партитуру'
 add.onclick=startPage
 strip.append(add)
 strip.querySelector('.active')?.scrollIntoView({inline:'nearest',block:'nearest'})
}
function showHomeTabs(){
 const strip=$('homeTabs')
 strip.replaceChildren()
 for(const doc of documentsList){
  const tab=document.createElement('button')
  tab.title=tabName(doc)
  tab.textContent=((doc===currentDoc?dirty:doc.dirty)?'●  ':'')+tab.title
  tab.classList.toggle('active',doc===currentDoc)
  tab.onclick=()=>doc===currentDoc?homeDialog.close():activateDoc(doc)
  strip.append(tab)
 }
}
function savedTab(name){
 currentDoc.name=name
 dirty=false
 syncTabs()
 message('Копия сохранена')
}
function load(s,changed=false,name=''){
 const doc={score:s,name,dirty:changed,profile:1,voiceIndex:0,t:0,m:0,i:0,string:0,historyStack:[],redoStack:[],tone:null,tick:0,top:0,loopBars:null}
 documentsList.push(doc)
 activateDoc(doc)
}
function activateDoc(d){
 if(d===currentDoc)return
 if(homeDialog.open)homeDialog.close()
 if(currentDoc){
  Object.assign(currentDoc,{profile,voiceIndex,t,m,i,string,historyStack,redoStack,dirty,tone,loopBars,
   tick:resumeMidi?.tick??api.tickPosition,range:api.playbackRange,loop:api.isLooping,top:main.scrollTop,
   url:backingUrl,audioName:$('audioName').textContent,offset})
  backingUrl=null
 }
 cancelMotion()
 resetStudio()
 api.stop()
 if(score)clearLoop()
 playingBeat=null
 currentDoc=d
 ;({score,profile,voiceIndex,t,m,i,string,historyStack,redoStack,dirty,tone,loopBars}=d)
 if(d.url){
  backingUrl=d.url;backing.src=d.url;offset=d.offset
  $('audioName').textContent=d.audioName;$('backOffset').value=offset*1000
 }
 routeSound()
 resumeMidi={score,tick:d.tick,range:d.range,loop:d.loop,play:false}
 restoreTop=d.top
 main.scrollTop=0
 draw()
 message(dirty?'Есть изменения':'Готово')
}
function closeDoc(d){
 if((d===currentDoc?dirty:d.dirty)&&!confirm('Закрыть «'+tabName(d)+'» без сохранения?'))return
 const index=documentsList.indexOf(d)
 documentsList.splice(index,1)
 if(d===currentDoc){
  if(documentsList.length)activateDoc(documentsList[Math.min(index,documentsList.length-1)])
  else{
   api.stop();clearLoop();resetStudio();cancelMotion()
   currentDoc=null;score=null;dirty=false;resumeMidi=null;d.url=null
   startPage()
  }
 }
 if(d.url)URL.revokeObjectURL(d.url)
 syncTabs()
}
window.addEventListener('keydown',e=>{
 if(!shortcut(e)||!currentDoc||document.querySelector('dialog[open]'))return
 if(e.code!=='Tab'&&e.code!=='KeyW')return
 e.preventDefault();e.stopImmediatePropagation()
 const n=documentsList.length
 if(e.code==='KeyW')closeDoc(currentDoc)
 else activateDoc(documentsList[(documentsList.indexOf(currentDoc)+(e.shiftKey?-1:1)+n)%n])
},true)
