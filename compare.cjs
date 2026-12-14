const a=require('@coderline/alphatab'),fs=require('fs'),dir=process.env.USERPROFILE+'/Downloads/',m=a.midi
const files=['master of puppets.gp','metallica-master_of_puppets_solo_acoustic_guitar.gpx','Guitar Noob X/Vulkan/Master of Puppets - Vulkan - 00m00-02m00.gp',...process.argv.slice(2)]
const rows=files.map((file,j)=>{
 const s=a.importer.ScoreLoader.loadScoreFromBytes(fs.readFileSync(dir+file),new a.Settings()),f=new m.MidiFile(),g=new m.MidiFileGenerator(s,new a.Settings(),new m.AlphaSynthMidiFileHandler(f,false))
 g.generate()
 const notes=[]
 for(const b of g.tickLookup.masterBars)for(const v of s.tracks[0].staves[0].bars[b.masterBar.index].voices)for(const beat of v.beats){
 const k=(b.start+beat.playbackStart)/240
 if(k>=576)continue
 for(const n of beat.notes)if(!n.isTieDestination)notes.push([k,n.realValue+(j===1?2:0),n.string,n.fret])
 }
 return notes
})
for(const notes of rows){
 const used=new Set(),attacks=new Set(notes.map(n=>n[0])),ref=new Set(rows[0].map(n=>n[0]))
 let pos=0
 for(const [k,p,s,f] of notes){
 const i=rows[0].findIndex(([t,q],j)=>!used.has(j)&&p===q&&Math.abs(k-t)<=1)
 if(i>=0){used.add(i);if(s===rows[0][i][2]&&f===rows[0][i][3])pos++}
 }
 console.log({notes:notes.length,attacks:attacks.size,exactBeats:[...attacks].filter(t=>ref.has(t)).length,hits:used.size,pos,F1:(2*used.size/(notes.length+rows[0].length)).toFixed(3)})
}
fs.writeFileSync('Desktop/obj/compare.json',JSON.stringify(rows))
