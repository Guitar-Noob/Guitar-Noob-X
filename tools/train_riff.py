"""Train on local aligned reference notes and cached separated guitar spectra."""
import json,sys
from pathlib import Path
import numpy as np
from scipy.optimize import minimize

root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'audio'))
import rhythm, riff_pitch

def fit(x,y,penalty,importance=1):
    def loss(w):
        z=x@w
        err=np.logaddexp(0,z)-y*z
        grad=x.T@((1/(1+np.exp(-z))-y)*importance)
        return (err*importance).sum()+penalty*(w[1:]@w[1:])/2,grad+penalty*np.r_[0,w[1:]]
    res=minimize(loss,np.zeros(x.shape[1]),jac=True,method='L-BFGS-B')
    if not res.success:raise RuntimeError(res.message)
    return res.x

def main():
    cache=root/'Desktop/obj'
    data=json.loads((cache/'analysis.jsonl').read_text().splitlines()[-1])['result']
    ref=json.loads((cache/'compare.json').read_text())[0]
    chunks=[(i*7.3,np.load(p)) for i,p in enumerate(sorted(cache.glob('part??.npy.feat.npy')))]
    labels={}
    for tick,p,*_ in ref:
        labels.setdefault(tick//2,[]).append(p)
    samples={}
    def collect(j,x,selected):
        samples[j]=(x,selected)
    speed=rhythm.refine(data['tracks'],data['bpm'],data['duration'],chunks,collect=collect)
    train=[(x,np.isin(riff_pitch.PITCHES,labels.get(j,[]))) for j,(x,_) in samples.items() if j<160]
    x,y=map(np.concatenate,zip(*train))
    with np.load(cache/'riff-train.npz') as extra:
        sx,sy=extra['x'].reshape(-1,x.shape[1]),extra['y'].ravel()
    previous=fit(x,y,.1).round(5)
    # Synthetic attacks lack separation noise and are more numerous.
    importance=np.r_[np.ones(len(y)),np.full(len(sy),.125)]
    w=fit(np.vstack((x,sx)),np.r_[y,sy],.1,importance).round(5)
    print(len(train),'recorded and',len(sy)//len(riff_pitch.PITCHES),'synthetic slots, weights:',w.tolist())
    from collections import Counter
    baseline=data['tracks']['guitar']
    def evaluate(start,end,model):
        expected=Counter((t,p) for t,p,*_ in ref if start<=t<end)
        predicted=Counter()
        for a,_,pitch,_ in baseline:
            tick=round(a*speed/15)
            if start<=tick<end and tick//2 not in samples:
                predicted[tick,pitch]+=1
        for j,(features,selected) in samples.items():
            if start<=2*j<end:
                pitches=selected if model is None else riff_pitch.predict(features,selected,model)
                predicted.update((2*j,p) for p in pitches)
        hits=sum((expected&predicted).values())
        n=sum(predicted.values())
        total=sum(expected.values())
        return dict(hits=hits,extra=n-hits,missed=total-hits,F1=round(2*hits/(n+total),3))
    for start,end in [(0,320),(320,448),(448,576),(0,576)]:
        print(start//16+1,end//16,evaluate(start,end,previous),evaluate(start,end,w))

    if len(sys.argv)>1:
        from riff_samples import benchmark
        benchmark(Path(sys.argv[1]),{'previous':previous,'new':w})

if __name__=='__main__':main()
