const a=require('@coderline/alphatab'),fs=require('fs')
for(const f of process.argv.slice(2)){
try{
 const read=b=>a.importer.ScoreLoader.loadScoreFromBytes(b,new a.Settings())
 const stats=s=>[s.tracks.length,s.masterBars.length,s.tracks.flatMap(t=>t.staves.flatMap(st=>st.bars.flatMap(b=>b.voices.flatMap(v=>v.beats.flatMap(x=>x.notes))))).length]
 const s=read(fs.readFileSync(f)),before=stats(s),out=read(new a.exporter.Gp7Exporter().export(s))
 console.log(require('path').basename(f).slice(0,25),before,stats(out))
}catch(e){console.error(e.message)}
}
