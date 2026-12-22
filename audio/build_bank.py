"""Build the local alphaTab bank. Replace acoustic, electric and bass voices."""
import io,re,struct,zipfile,urllib.request
from pathlib import Path
import numpy as np
from amps import RATE, electric_sources, render
import soundfile as sf
from scipy.signal import resample_poly
root=Path(__file__).resolve().parent.parent
bank=(root/'node_modules/@coderline/alphatab/dist/soundfont/sonivox.sf2').read_bytes()
def pack(fmt,*args):return struct.pack('<'+fmt,*args)
def chunks(blob):
    i=0
    while i+8<=len(blob):
        tag,n=struct.unpack_from('<4sI',blob,i)
        yield tag,blob[i+8:i+8+n]
        i+=8+n+(n%2)
def chunk(tag,data):
    return tag+pack('I',len(data))+data+bytes(len(data)%2)
lists={data[:4]:data[4:] for tag,data in chunks(bank[12:]) if tag==b'LIST'}
pd=dict(chunks(lists[b'pdta']))
pcm=bytearray(dict(chunks(lists[b'sdta']))[b'smpl'])
inst,ibag,igen,shdr=[bytearray(pd[k][:-z]) for k,z in [(b'inst',22),(b'ibag',4),(b'igen',4),(b'shdr',46)]]
def sample(z,name,layer):
    data,sr=sf.read(io.BytesIO(z.read(name)),dtype='float32')
    assert sr==48000 and data.ndim==1
    peak=np.max(np.abs(data))
    start=max(0,np.argmax(abs(data)>.035*peak)-100)
    data=resample_poly(data[start:start+sr*7],2,3)
    # Match attack levels while retaining differences between playing styles.
    rms=np.std(data[:6000])
    data*=min(.91/np.max(abs(data)),[.114,.133,.148][layer-1]/max(.00001,rms))
    data[:24]*=np.linspace(0,1,24)
    tail=min(len(data)//5,16000)
    data[-tail:]*=np.linspace(1,0,tail)**2
    return (data*32766).astype('<i2').tobytes()
pg=bytearray(pd[b'pgen'])
for program,g in enumerate(['nylon','steel'],24):
    archive=root/'Desktop/obj'/(g+'.zip')
    archive.parent.mkdir(exist_ok=True,parents=True)
    if not archive.exists():
        urllib.request.urlretrieve(f'https://github.com/facebookincubator/Meta-open-sound/releases/download/meta-{g}-guitar-v1.0.0/meta-open-sound-meta-{g}-guitar-ogg.zip',archive)
    z=zipfile.ZipFile(archive)
    prefix=f'meta-{g}-guitar/'
    sfz=z.read(prefix+prefix[:-1]+'.sfz').decode().split('lochan=2')[0]
    mapping={}
    for key,name in re.findall(r'<region> key=(\d+) sample=(\S+)',sfz):
        layer=int(re.search('Vel0([123])',name)[1])
        mapping[int(key),layer]=name
    assert len(mapping)==(132 if program==24 else 135)
    high=max(k for k,v in mapping)
    assert struct.unpack_from('<HH',pg,4*program)==(41,program)
    struct.pack_into('<H',pg,4*program+2,len(inst)//22)
    inst.extend(pack('20sH',('GN '+g).encode(),len(ibag)//4))
    for (key,layer),name in sorted(mapping.items()):
        raw=sample(z,prefix+'ogg/'+name,layer)
        a=len(pcm)//2;end=a+len(raw)//2
        pcm.extend(raw);pcm.extend(bytes(92))
        sample_id=len(shdr)//46
        shdr.extend(pack('20sIIIIIBbHH',f'{g}-{key}-{layer}'.encode(),a,end,a+16,end-16,32000,key,0,0,1))
        ibag.extend(pack('HH',len(igen)//4,0))
        lo,hi=[(0,64),(65,91),(92,127)][layer-1]
        igen.extend(pack('HBB',43,0 if key==40 else key,127 if key==high else key))
        igen.extend(pack('HBB',44,lo,hi))
        for gen,value in [(34,-12000),(38,-2020),(53,sample_id)]:
            igen.extend(pack('Hh',gen,value))
    print(g,len(mapping),flush=True)
def instrument(program, name):
    assert struct.unpack_from('<HH',pg,4*program)==(41,program)
    struct.pack_into('<H',pg,4*program+2,len(inst)//22)
    inst.extend(pack('20sH',name.encode(),len(ibag)//4))

def zone(name, key, low, high, hard, raw):
    a=len(pcm)//2
    end=a+len(raw)//2
    pcm.extend(raw)
    pcm.extend(bytes(92))
    sample_id=len(shdr)//46
    shdr.extend(pack('20sIIIIIBbHH', f'{name}-{key}-{int(hard)}'.encode(), a,end,a+16,end-16,RATE,key,0,0,1))
    ibag.extend(pack('HH',len(igen)//4,0))
    igen.extend(pack('HBB',43,low,high))
    igen.extend(pack('HBB',44,93 if hard else 0,127 if hard else 92))
    for gen,value in [(34,-12000),(38,-2250),(53,sample_id)]:
        igen.extend(pack('Hh',gen,value))

sources=list(electric_sources(root/'Desktop/obj'))
for program in range(26,31):
    instrument(program, f'FSBS {program}')
    coverage=np.zeros((128,2),dtype=int)
    for key,low,high,hard,data,sr in sources:
        coverage[low:high+1,int(hard)]+=1
        zone(f'FSBS{program}',key,low,high,hard,render(data,sr,program,hard))
    assert np.all(coverage==1)
    print('Electric',program,len(sources),flush=True)
for program,style in [(33,'Finger'),(34,'Picked')]:
    folder=root/'Desktop/obj'/(style+'BassYR SFZ+WAV-20190930')
    if not folder.exists():
        import subprocess
        archive=folder.parent/(style+'BassYR-SFZ+WAV-20190930.7z')
        urllib.request.urlretrieve('https://github.com/freepats/electric-bass-YR/releases/download/2019-09-30/'+archive.name,archive)
        subprocess.run(['tar','-xf',str(archive),'-C',str(folder.parent)],check=True)
    mapping={}
    for region in next(folder.glob('*.sfz')).read_text().split('<region>')[1:]:
        props=dict(pair.split('=',1) for pair in region.split() if '=' in pair)
        mapping[int(props.get('key',props.get('pitch_keycenter')))]=folder/props['sample']
    instrument(program,'RBX '+style)
    for key,path in sorted(mapping.items()):
        data,sr=sf.read(path,always_2d=True)
        for hard in (False,True):
            zone(style,key,0 if key==min(mapping) else key,127 if key==max(mapping) else key,
                 hard,render(data.mean(axis=1),sr,program,hard))
    print(style,len(mapping))
pd[b'pgen']=pg
pd[b'inst']=inst+pack('20sH',b'EOI',len(ibag)//4)
pd[b'ibag']=ibag+pack('HH',len(igen)//4,0)
pd[b'igen']=igen+bytes(4)
pd[b'shdr']=shdr+pack('20s',b'EOS')+bytes(26)
lists[b'pdta']=b''.join(chunk(k,v) for k,v in pd.items())
lists[b'sdta']=chunk(b'smpl',pcm)
out=chunk(b'RIFF',b'sfbk'+b''.join(chunk(b'LIST',k+v) for k,v in lists.items()))
(root/'public/acoustic.sf2').write_bytes(out)
print(len(out))
