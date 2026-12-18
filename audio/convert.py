"""Local conversion of a decoded music stream to editable note events."""
import sys,json,subprocess,os,shutil
from pathlib import Path
import numpy as np
import time
MODE=sys.argv[5] if len(sys.argv)>5 else 'auto'
USE_GPU=sys.platform=='win32' and MODE in ('auto','gpu','dml')
if USE_GPU:
    sys.path.insert(0,str(Path(__file__).resolve().parent/'dml'))
try:
    import onnxruntime as ort
except (OSError,ImportError):
    if not USE_GPU: raise
    sys.path.pop(0)
    for module in list(sys.modules):
        if module.startswith('onnxruntime'):sys.modules.pop(module,None)
    import onnxruntime as ort
    USE_GPU=False

BASE=Path(__file__).resolve().parent
RATE=44100
BLOCK=343980
HOP=1024
WIN=np.hanning(4097)[:-1].astype('f')
NAMES=['drums','bass','other','vocals','guitar','piano']

def report(**data):
    print(json.dumps(data,separators=(',',':')),flush=True)

def session(name,gpu):
    opt=ort.SessionOptions()
    opt.intra_op_num_threads=min(os.cpu_count() or 2,6)
    opt.inter_op_num_threads=1
    opt.enable_cpu_mem_arena=False
    opt.enable_mem_pattern=False
    opt.execution_mode=ort.ExecutionMode.ORT_SEQUENTIAL
    opt.log_severity_level=3
    providers=['CPUExecutionProvider']
    if gpu:
        providers.insert(0,'DmlExecutionProvider')
        if name=='pitch':opt.add_free_dimension_override_by_name('unk__749',5)
        else:name='separate_dml'
    model=ort.InferenceSession(str(BASE/(name+'.onnx')),opt,providers=providers)
    if gpu and 'DmlExecutionProvider' not in model.get_providers():raise RuntimeError('DirectML unavailable')
    return model

class Engine:
    def __init__(self,name):
        self.name=name
        self.backend='CPU'
        self.gpu=False
        if name=='pitch' and MODE=='auto':
            self.choose()
            return
        try:
            if MODE=='vulkan' and name=='pitch':
                self.start('Vulkan')
            elif USE_GPU:
                self.start('DirectML')
            else:self.start('CPU')
        except Exception:self.fallback()

    def start(self,key):
        if key=='Vulkan':
            from vk_pitch import Pitch
            self.model=Pitch(session('features',False))
        else:
            self.model=session(self.name,key=='DirectML')
        self.backend=key
        self.gpu=key!='CPU'

    def choose(self):
        cache=Path(os.getenv('LOCALAPPDATA',str(BASE)))/'GuitarNoob8'/'pitch-choice-v1.txt'
        try:
            if time.time()-cache.stat().st_mtime<7*86400:
                key=cache.read_text().strip()
                if key in ('CPU','Vulkan') or (USE_GPU and key=='DirectML'):
                    self.start(key)
                    return
        except Exception:pass
        backends=('CPU','DirectML','Vulkan') if USE_GPU else ('CPU','Vulkan')
        report(status='Автовыбор · '+', '.join(backends))
        reference=None
        best=float('inf')
        selected=None
        data=np.random.default_rng(19).normal(0,.12,(5,43844,1)).astype('f')
        for key in backends:
            try:
                self.start(key)
                args=(['StatefulPartitionedCall:1','StatefulPartitionedCall:2'],{self.model.get_inputs()[0].name:data})
                sample=self.model.run(*args)
                if reference is None:reference=sample
                if not all(np.allclose(x,y,atol=.002) for x,y in zip(reference,sample)):continue
                start=time.perf_counter()
                for _ in range(2):self.model.run(*args)
                elapsed=(time.perf_counter()-start)/2
                report(status=f'{key} · {elapsed*1000:.0f} мс на блок')
                if elapsed<best:
                    best=elapsed
                    selected=(self.model,self.backend,self.gpu)
            except Exception:
                if key=='CPU':raise
        self.model,self.backend,self.gpu=selected
        try:
            cache.parent.mkdir(parents=True,exist_ok=True)
            cache.write_text(self.backend)
        except OSError:pass

    def fallback(self):
        report(status='Ускоритель недоступен · продолжение на CPU')
        self.start('CPU')

    def run(self,outputs,inputs):
        try:
            result=self.model.run(outputs,inputs)
            if self.gpu and any(not np.isfinite(a).all() for a in result):
                raise ArithmeticError('Invalid GPU output')
            return result
        except Exception:
            if not self.gpu:raise
            self.fallback()
            return self.model.run(outputs,inputs)


def separate(model,x):
    # Hybrid Demucs combines a time signal and a normalized complex STFT.
    mean=x.mean()
    scale=max(float(x.std()),1e-6)
    x=(x-mean)/scale
    pad=1536
    y=np.pad(x,((0,0),(pad,pad+336*HOP-BLOCK)),mode='reflect')
    frames=np.lib.stride_tricks.sliding_window_view(y,4096,axis=1)[:,::HOP]
    z=np.fft.rfft(frames*WIN,norm='ortho')[:,:,:2048].transpose(0,2,1)
    spec=np.stack((z.real,z.imag),axis=1).reshape(1,4,2048,336).astype('f')
    freq,time=model.run(None,{'input':x[None].astype('f'),'onnx::ReduceMean_1':spec})
    # Average stereo before resynthesis for monophonic analysis.
    f=freq[0].reshape(6,2,2,2048,336).mean(axis=1)
    z=f[:,0]+1j*f[:,1]
    frames=np.fft.irfft(z.transpose(0,2,1),n=4096,norm='ortho')*WIN
    result=np.zeros((6,y.shape[1]),'f')
    for k in range(4):
        block=frames[:,k::4].reshape(6,-1)
        result[:,k*HOP:k*HOP+block.shape[1]]+=block
    return (result[:,pad:pad+BLOCK]/1.5+time[0].mean(axis=1))*scale

def detect(model,y,sensitivity):
    y=(y[::2]+y[1::2])*.5
    peak=np.max(np.abs(y))
    if peak<1e-5:return []
    y=y*.75/peak
    stride=43844-30*256
    padded=np.pad(y,(15*256,43844))
    windows=np.stack([padded[k:k+43844] for k in range(0,len(y),stride)])
    if model.gpu and len(windows)<5:windows=np.pad(windows,((0,5-len(windows)),(0,0)))
    acts,onsets=model.run(['StatefulPartitionedCall:1','StatefulPartitionedCall:2'],{model.model.get_inputs()[0].name:windows[:,:,None].astype('f')})
    frames=acts[:,15:-15].reshape(-1,88)[:int(np.ceil(len(y)*142/stride))]
    starts=onsets[:,15:-15].reshape(-1,88)[:len(frames)]
    period=stride/142/22050
    result=[]
    for j in np.flatnonzero(frames.max(axis=0)>sensitivity):
        line=frames[:,j]
        onset=starts[:,j]
        peaks=np.flatnonzero((onset>max(.28,sensitivity-.09))&(onset>=np.roll(onset,1))&(onset>np.roll(onset,-1)))
        rising=np.flatnonzero(np.diff(np.r_[False,line>sensitivity].astype(int))==1)
        end=-1
        for a in np.union1d(peaks,rising):
            if a<end:continue
            if not np.any(line[a:a+6]>sensitivity):continue
            later=peaks[peaks>a+5]
            stop=later[0] if len(later) else len(line)
            end=a+1
            while end<stop and np.max(line[end:end+3])>sensitivity*.62:end+=1
            if end-a>=6:
                result.append([round(a*period,3),round(end*period,3),int(j)+21,round(float(np.max(line[a:end])),3)])
    return sorted(result)

def drums(y):
    env=abs(y[:len(y)//512*512].reshape(-1,512)).mean(axis=1)
    diff=np.maximum(0,np.diff(env,prepend=0))
    out=[]
    for k in np.where((diff>diff.max()*.08)&(diff>np.roll(diff,1))&(diff>=np.roll(diff,-1)))[0]:
        t=k*512/RATE
        if out and t-out[-1][0]<.095:continue
        a=y[k*512:k*512+4096]
        power=abs(np.fft.rfft(a*np.hanning(len(a)),4096))
        kind=36 if power[:14].max()>power[15:].max()*1.7 else (42 if power[400:].mean()>power[25:150].mean() else 38)
        out.append([round(t,3),round(t+.1,3),kind,1])
    return out

def bpm(y):
    step=441
    frames=y[:len(y)//step*step].reshape(-1,step)
    env=np.sqrt(np.mean(frames**2,axis=1))
    flux=np.maximum(0,np.diff(env))
    if len(flux)<160:return 120
    flux-=flux.mean()
    corr=np.fft.irfft(abs(np.fft.rfft(flux,n=2*len(flux)))**2)
    lag=max(range(32,101),key=lambda i:(corr[i]+.38*corr[i*2])*np.exp(-.5*(np.log(i/50)/.5)**2))
    return round(6000/lag)

def convert(path,mode,tempo,threshold,preview=False,first_120=False):
    ffmpeg=BASE/('ffmpeg.exe' if sys.platform=='win32' else 'ffmpeg')
    if not ffmpeg.exists():ffmpeg=shutil.which('ffmpeg')
    if not ffmpeg:raise RuntimeError('FFmpeg не найден')
    report(status='Чтение аудио')
    cmd=[str(ffmpeg),'-v','error','-nostdin','-protocol_whitelist','file,pipe','-i',path,'-map','0:a:0','-vn','-ac','2','-ar',str(RATE),'-f','f32le','pipe:1']
    if first_120:cmd[-1:-1]=['-t','120']
    started=time.perf_counter()
    pitch=Engine('pitch')
    split=Engine('separate') if mode in ('stems','rhythm') else None
    chunks=[]
    if mode=='rhythm':import rhythm
    def device():
        label='Vulkan + CPU' if pitch.backend=='Vulkan' else pitch.backend
        return f'Ноты {label} · партии {split.backend}' if split else label
    tracks={}; offset=0; samples=[];overlap=RATE//2;tail=b''
    def analyze(raw):
        x=np.frombuffer(raw,dtype='<f4').reshape(-1,2).T
        length=x.shape[-1]
        if offset<RATE*60:samples.append(x.mean(axis=0)[overlap if offset else 0:])
        x=np.pad(x,((0,0),(0,BLOCK-length)))
        report(status=device()+' · '+('Разделение партий' if split else 'Распознавание нот')+' · '+str(round((offset+length)/RATE))+' с')
        if split:
            stems=separate(split,x)
            if split.gpu and np.std(stems.sum(axis=0)-x.mean(axis=0))>max(.01,2*np.std(x)):
                split.fallback()
                stems=separate(split,x)
            parts=dict(zip(NAMES,stems))
            if mode=='rhythm':chunks.append((offset/RATE,rhythm.features(parts['guitar'])))
        else:parts={'guitar':x.mean(axis=0)}
        mix=np.sqrt(np.mean(x*x))
        for name,part in parts.items():
            if np.sqrt(np.mean(part*part))<max(.0003,mix*.045):continue
            events=drums(part) if name=='drums' else detect(pitch,part,threshold)
            for a,b,p,v in events:
                if a*RATE<(overlap/2 if offset else 0) or a*RATE>=length-(overlap/2 if length==BLOCK else 0):continue
                tracks.setdefault(name,[]).append([round(a+offset/RATE,3),round(min(b,length/RATE)+offset/RATE,3),p,v])
    def result(duration):
        # Refinement changes timings in place. Keep raw events for continuation.
        events={k:[e.copy() for e in v] for k,v in tracks.items()}
        speed=tempo or bpm(np.concatenate(samples))
        raw_guitar=events.get('guitar')
        if chunks:speed=rhythm.refine(events,speed,duration,chunks,not tempo)
        corrected=events.get('guitar') is not raw_guitar
        return dict(device=device(),seconds=round(time.perf_counter()-started,2),
                    title=Path(path).stem+(' · 00:00–02:00' if first_120 and duration>=120 else ''),
                    bpm=speed,rhythm=corrected,tracks=events,duration=duration)
    boundary=30*RATE
    duration=0
    with subprocess.Popen(cmd,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL) as proc:
        try:
            while True:
                # One sample of lookahead distinguishes a complete 30 s file.
                limit=min(BLOCK,boundary-offset+1) if preview else BLOCK
                raw=tail+proc.stdout.read(limit*8-len(tail))
                if len(raw)<=len(tail):break
                if preview and offset+len(raw)//8>boundary:
                    saved={k:len(v) for k,v in tracks.items()}
                    analyze(raw[:-8])
                    report(preview=result(boundary/RATE))
                    waiting=time.perf_counter()
                    if sys.stdin.readline().strip()!='continue':
                        report(cancelled=True)
                        return
                    started+=time.perf_counter()-waiting
                    # Reuse the first complete model block. Only the truncated
                    # block at the boundary needs its missing audio context.
                    for k in list(tracks):
                        if k in saved:del tracks[k][saved[k]:]
                        else:del tracks[k]
                    samples.pop()
                    if chunks:chunks.pop()
                    preview=False
                    raw+=proc.stdout.read(BLOCK*8-len(raw))
                analyze(raw)
                length=len(raw)//8
                duration=(offset+length)/RATE
                if length<BLOCK:break
                tail=raw[-overlap*8:]
                offset+=BLOCK-overlap
        finally:
            if proc.poll() is None:proc.terminate()
    if not tracks:raise RuntimeError('Не удалось определить ноты. Проверьте аудиодорожку или уменьшите порог.')
    report(result=result(duration))

if __name__=='__main__':
    try:convert(sys.argv[1],sys.argv[2],int(sys.argv[3]),float(sys.argv[4]),
                '--preview' in sys.argv[6:],'--first-120' in sys.argv[6:])
    except Exception as exc:
        report(error=str(exc)[:500]);sys.exit(1)

