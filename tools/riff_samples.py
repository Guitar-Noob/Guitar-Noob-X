"""Build local training examples from the guitar banks. No rendered audio is saved."""
import io, re, zipfile, sys, json, subprocess
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy.signal import resample_poly
from functools import lru_cache

ROOT=Path(__file__).resolve().parents[1]
CACHE=ROOT/'Desktop/obj'
sys.path.insert(0,str(ROOT/'audio'))
import convert, rhythm, riff_pitch
RATE=convert.RATE

@lru_cache(None)
def bank(kind):
    prefix=f'meta-{kind}-guitar/'
    with zipfile.ZipFile(CACHE/(kind+'.zip')) as archive:
        sfz=archive.read(prefix+prefix[:-1]+'.sfz').decode().split('lochan=2')[0]
        samples={}
        for key,name in re.findall(r'<region> key=(\d+) sample=(\S+)',sfz):
            pitch=int(key)
            if not 40<=pitch<60:continue
            layer=int(re.search('Vel0([123])',name)[1])
            y,sr=sf.read(io.BytesIO(archive.read(prefix+'ogg/'+name)),dtype='float32')
            start=np.argmax(abs(y)>.035*abs(y).max())
            z=resample_poly(y[start:start+sr//3],147,160)
            samples[pitch,layer]=z/abs(z).max()
    return samples

def render(notes,tempo,kind,seed):
    rng=np.random.default_rng(seed)
    step=30/tempo
    if not 180<=tempo<=300 or (len(notes)+.2)*step*RATE>convert.BLOCK:
        raise ValueError('Use a fast riff that fits one analysis block')
    samples=bank(kind)
    y=np.zeros(convert.BLOCK,'f')
    drive=rng.uniform(1.2,8)
    for j,row in enumerate(notes):
        for pitch in row:
            start=round((j*step+rng.uniform(.001,.014))*RATE)
            dur=round(rng.uniform(.72,1.18)*step*RATE)
            envelope=np.exp(-np.linspace(0,rng.uniform(.6,3),dur))
            envelope[-250:]*=np.linspace(1,0,250)
            y[start:start+dur]+=samples[pitch,rng.integers(1,4)][:dur]*envelope*rng.uniform(.5,1)
    return np.tanh(y*drive).astype('f')

def random_riff(seed):
    rng=np.random.default_rng(seed)
    notes=[]
    for _ in range(44):
        p=int(rng.integers(40,53))
        if rng.random()<.3:p=40
        notes.append([p,p+7] if rng.random()<.3 else [p])
    return notes

def score_riff(path):
    # Use only a local score, keeping the notes out of the training set.
    script="""const a=require('@coderline/alphatab'),fs=require('fs')
    const s=a.importer.ScoreLoader.loadScoreFromBytes(fs.readFileSync(process.argv[1]),new a.Settings())
    const notes=Array.from({length:48},()=>[])
    for(const bar of s.tracks[0].staves[0].bars)for(const b of bar.voices[0].beats){
      const j=b.absolutePlaybackStart/480
      if(Number.isInteger(j)&&j>=0&&j<notes.length)notes[j]=b.notes.filter(n=>!n.isTieDestination).map(n=>n.realValue)
    }
    console.log(JSON.stringify([s.tempo,notes]))"""
    return json.loads(subprocess.check_output(['node','-e',script,str(path)],cwd=ROOT))

def collect(model,notes,tempo,kind,seed):
    y=render(notes,tempo,kind,seed)
    tracks={'guitar':convert.detect(model,y,.38),
            'drums':[[j*30/tempo,j*30/tempo+.1,36,1] for j in range(0,len(notes),2)]}
    examples=[]
    def save(j,x,selected):
        if j>=len(notes):return
        examples.append((j,x,np.isin(riff_pitch.PITCHES,notes[j]),selected))
    rhythm.refine(tracks,tempo,len(notes)*30/tempo,[(0,rhythm.features(y))],False,save)
    if not examples:raise ValueError('No low riff detected')
    return examples,tracks['guitar']

def build():
    convert.MODE='cpu'
    convert.USE_GPU=False
    model=convert.Engine('pitch')
    features=[];targets=[]
    for seed in range(12):
        examples,_=collect(model,random_riff(seed),[185,200,215,230][seed%4],'steel',seed+100)
        for _,x,y,_ in examples:
            features.append(x);targets.append(y)
    np.savez_compressed(CACHE/'riff-train.npz',x=np.stack(features),y=np.stack(targets))
    print('Training positions',len(features))

def benchmark(path,models):
    from collections import Counter
    convert.MODE='cpu'
    convert.USE_GPU=False
    model=convert.Engine('pitch')
    tempo,notes=score_riff(path)
    target=Counter((j,p) for j,row in enumerate(notes) for p in row)
    if any(not 40<=p<60 for _,p in target):
        raise ValueError('Use a low guitar riff in MIDI range 40–59')
    for kind in ('steel','nylon'):
        examples,events=collect(model,notes,tempo,kind,81)
        indices={j for j,*_ in examples}
        fixed=Counter((round(a*tempo/30),p) for a,_,p,_ in events if round(a*tempo/30) not in indices)
        for name,weights in models.items():
            generated=fixed.copy()
            for j,x,_,selected in examples:
                generated.update((j,p) for p in riff_pitch.predict(x,selected,weights))
            hits=sum((target&generated).values())
            print(kind,name,'hits',hits,'expected',sum(target.values()),'extra',sum(generated.values())-hits)

if __name__=='__main__':build()
