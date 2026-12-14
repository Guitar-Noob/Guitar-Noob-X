const fs=require('fs')
const icons={}
for(const id of 'house file-plus-2 folder-open save printer undo-2 redo-2 skip-back play pause square repeat-2 timer chevron-left chevron-right minus plus panel-left panel-bottom music-2 guitar settings-2 audio-lines list-music eraser volume-2 chevrons-left metronome panel-right zoom-in rewind fast-forward skip-forward crosshair audio-waveform piano music-4 sliders-horizontal rows-3 columns-3 list-music gauge tuning-fork chevrons-up-down'.split(' ')){
 const file='node_modules/lucide-static/icons/'+id+'.svg'
 if(fs.existsSync(file))icons[id]=fs.readFileSync(file,'utf8').trim()
}
fs.writeFileSync('public/icons.js','const icons='+JSON.stringify(icons))

