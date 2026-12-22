import {useEffect,useMemo,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {flushSync} from 'react-dom'
import {FolderOpen,FilePlus2,Guitar,AudioLines,SlidersHorizontal,History,Library,Search,RotateCw,Square,Music2,Plus} from 'lucide-react'
import './desktop.css'

const en=document.documentElement.lang==='en', tr=(ru,eng)=>en?eng:ru
const {core,event}=window.__TAURI__
const bridge=window.gnx=new EventTarget()
bridge.platform='windows'
bridge.mic=core.invoke
let updates=Promise.resolve()
bridge.postMessage=msg=>{
 const send=()=>core.invoke('dispatch',{msg}).catch(err=>alert(String(err)))
 if(msg==='dirty'||msg==='clean'||msg.startsWith('caption|'))updates=updates.then(send)
 else return send()
}
const dates=new Intl.DateTimeFormat(en?'en-US':'ru-RU')

function ScoreTabs({tabs,open}){
 useEffect(()=>{document.querySelector('#documents .active')?.scrollIntoView({inline:'nearest',block:'nearest'})},[tabs])
 return <>{tabs.map((tab,i)=><div key={i} className={tab.active?'active':''}>
  <button title={tab.name} onClick={tab.select}>{tab.dirty?'●  ':''}{tab.name}</button>
  <button title={tr('Закрыть','Close')+' — '+tab.name} onClick={tab.close}>×</button>
 </div>)}<button title={tr('Главная','Home')} onClick={open}>＋</button></>
}

function Scores(){
 const [files,setFiles]=useState([]),[busy,setBusy]=useState(true)
 const [query,search]=useState(''),[type,filter]=useState(''),[order,sort]=useState('date'),[page,go]=useState(0)
 useEffect(()=>{
  let timer,dirty=false
  const seen=new Map()
  function publish(){
   clearTimeout(timer);timer=null
   if(dirty){setFiles([...seen.values()]);dirty=false}
  }
  function batch({data}){
   if(data.audio)return
   if(data.reset){seen.clear();dirty=true;setBusy(true);go(0)}
   for(const f of data.items||[]){
    const sep=Math.max(f.path.lastIndexOf('\\'),f.path.lastIndexOf('/')),dot=f.path.lastIndexOf('.')
    const ext=f.path.slice(dot+1).toUpperCase()
    seen.set(f.path,{...f,name:f.path.slice(sep+1,dot),folder:f.path.slice(0,sep),ext})
    dirty=true
   }
   if(data.done||data.stopped||data.error){setBusy(false);publish()}
   else timer??=setTimeout(publish,350)
  }
  bridge.addEventListener('message',batch)
  return ()=>{clearTimeout(timer);bridge.removeEventListener('message',batch)}
 },[])
 const rows=useMemo(()=>files.filter(f=>(!type||f.ext===type)&&f.path.toLowerCase().includes(query.toLowerCase()))
   .sort((a,b)=>order==='date'?b.modified-a.modified:a.name.localeCompare(b.name)),[files,type,order,query])
 const formats=useMemo(()=>[...new Set(files.map(f=>f.ext))].sort(),[files])
 const pages=Math.max(1,Math.ceil(rows.length/60)),current=Math.min(page,pages-1)
 return <section className="scores">
  <div className="filters"><Search/><input type="search" value={query} onChange={e=>{search(e.target.value);go(0)}} placeholder={tr('Поиск по названию или папке','Find scores or folders')}/>
   <select aria-label={tr('Формат','Format')} value={type} onChange={e=>{filter(e.target.value);go(0)}}><option value="">{tr('Все форматы','All formats')}</option>{formats.map(ext=><option key={ext}>{ext}</option>)}</select>
   <select aria-label={tr('Порядок','Order')} value={order} onChange={e=>{sort(e.target.value);go(0)}}><option value="date">{tr('Сначала новые','Newest first')}</option><option value="name">{tr('По названию','By name')}</option></select>
   <button onClick={()=>bridge.postMessage(busy?'cancelScan':'scan')}>{busy?<Square/>:<RotateCw/>}{busy?tr('Стоп','Stop'):tr('Обновить','Refresh')}</button>
  </div>
  <div className="fileList" key={current}>
   {rows.slice(current*60,current*60+60).map(f=><button key={f.path} title={f.path} onClick={()=>bridge.postMessage('score|'+f.path)}>
    <b>{f.ext}</b><div><strong>{f.name}</strong><small>{f.folder}</small></div><time>{dates.format(f.modified)}</time>
   </button>)}
   {!rows.length&&<p>{busy?tr('Ищу партитуры…','Scanning for scores…'):tr('Партитуры не найдены','No scores found')}</p>}
  </div>
  <div className="paging">{busy?tr('Идёт поиск','Scanning'):tr('Партитуры','Scores')} · {rows.length}<span/>
   <button disabled={!current} onClick={()=>go(current-1)}>‹</button>{current+1} / {pages}<button disabled={current>=pages-1} onClick={()=>go(current+1)}>›</button>
  </div>
 </section>
}

function Desktop(){
 const [recent,showRecent]=useState(false)
 return <dialog id="startPage" aria-label={tr('Главная','Home')}>
  <div className="desk">
   <div className="rail">
    <div className="identity"><AudioLines/>Guitar Noob <em>X</em></div>
    <button id="startOpen"><FolderOpen/>{tr('Открыть файл','Open file')}<span/>Ctrl O</button>
    <button id="startNew"><FilePlus2/>{tr('Новая партитура','New score')}</button>
    <button id="fromSong"><AudioLines/>MP3 / MP4 → TAB</button>
    <button id="homeTuner"><SlidersHorizontal/>{tr('Тюнер','Tuner')}</button>
    <small>{tr('Шаблоны','Templates')}</small>
    <button id="guitarTemplate"><Guitar/>{tr('Классическая · 6','Classical · 6')}</button>
    <button id="bassTemplate"><Guitar/>{tr('Бас-гитара · 4','Bass · 4')}</button>
    <button id="example"><Music2/>{tr('Вечерний рифф','Evening Riff')}</button>
    <button id="mediaStart" hidden/>
    <span/><button id="changeLanguage" hidden/><small>1.7.1 · Desktop</small>
   </div>
   <section className="workspace">
    <div className="deskTop"><h1>{tr('Партитуры','Scores')}</h1><span/><button id="resume" hidden/></div>
    <div id="homeTabs"/>
    <div className="places">
     <button aria-pressed={!recent} onClick={()=>showRecent(false)}><Library/>{tr('На компьютере','Computer')}</button>
     <button aria-pressed={recent} onClick={()=>showRecent(true)}><History/>{tr('Недавние','Recent')}</button>
     <span/><button onClick={()=>document.getElementById('startNew').click()}><Plus/>{tr('Создать','New')}</button>
    </div>
    <div hidden={recent} className="pane"><Scores/></div>
    <div hidden={!recent} className="pane recent"><button id="clearRecent" hidden>{tr('Очистить','Clear')}</button><div id="recents"/></div>
    <small id="homeMsg" role="status"/>
   </section>
  </div>
 </dialog>
}

async function start(){
 const config=await core.invoke('boot')
 if((config.language==='en')!==en){location.replace(en?'index.html':'index.en.html');return}
 bridge.bank=core.convertFileSrc(config.bank)
 await event.listen('gnx',({payload:d})=>{
  if(d.open)window.openNative(d.open,d.name)
  else if(d.saved)window.savedTab(d.saved)
  else if(d.reload)location.reload()
  else if(d.closing){
   if(confirm(tr('Закрыть без сохранения?','Close without saving?')))bridge.postMessage('quit')
  }else bridge.dispatchEvent(new MessageEvent('message',{data:d}))
 })
 flushSync(()=>createRoot(document.getElementById('desktop')).render(<Desktop/>))
 const tabRoot=createRoot(document.getElementById('documents'))
 bridge.renderTabs=(tabs,open)=>tabRoot.render(<ScoreTabs tabs={tabs} open={open}/>)
 for(const file of ['lib/alphaTab.min','icons','tabs','app','studio','tuner','language']){
  const script=document.createElement('script')
  script.src=file+(en&&['tabs','app','studio','tuner'].includes(file)?'.en':'')+'.js'
  await new Promise((resolve,reject)=>{script.onload=resolve;script.onerror=()=>reject(Error(script.src));document.head.append(script)})
 }
}
start().catch(error=>alert(String(error)))
