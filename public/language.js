if(host){
 const english=document.documentElement.lang==='en'
 const button=$('changeLanguage')
 button.hidden=false
 button.textContent=english?'Русский':'English'
 button.onclick=()=>{
  const defer=documentsList.length>0
  if(defer&&!confirm(english?'Switch to Russian on the next launch? Your tabs will stay open.':'Перейти на английский при следующем запуске? Открытые вкладки останутся на месте.'))return
  host.postMessage('language|'+(english?'ru':'en')+'|'+(defer?'later':'now'))
 }
 register(english?'View':'Вид','switchLanguage',english?'Language · Русский':'Язык · English',()=>button.click())
}
