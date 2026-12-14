const a=require('@coderline/alphatab'),fs=require('fs')
const beats=s=>s.tracks.flatMap(t=>t.staves.flatMap(st=>st.bars.flatMap(b=>b.voices.flatMap(v=>v.beats))))
function stats(s){
let b=beats(s)
return b.filter(x=>x.brushType||x.pickStroke||x.notes.some(n=>n.accentuated)||x.rasgueado).map(x=>[x.voice.bar.index,x.index,x.brushType,x.brushDuration,x.pickStroke,x.rasgueado,x.notes.filter(n=>n.accentuated).map(n=>n.accentuated)])
}
for(let f of process.argv.slice(2)){
let read=d=>a.importer.ScoreLoader.loadScoreFromBytes(d,new a.Settings()),s=read(fs.readFileSync(f))
const before=stats(s),after=stats(read(new a.exporter.Gp7Exporter().export(s))); console.log(require("path").basename(f).slice(0,17),before.length,JSON.stringify(before)===JSON.stringify(after))
}

