"""Fit an upper-voice classifier to annotated audio. Each row is one eighth note."""
import json,sys
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy.optimize import minimize

def extract(samples,sr,bpm,start,count,low,high):
    pitches=np.arange(low,high+1)
    hz=440*2**((pitches-69)/12)
    harmonics=hz[:,None]*np.arange(1,7)
    indices=np.rint(harmonics).astype(int)
    rows=[]
    for i in range(count):
        k=round(sr*(start+i*30/bpm))
        fragment=samples[k:k+round(sr*26/bpm)]
        if len(fragment)<sr*.04:break
        spectrum=abs(np.fft.rfft(fragment*np.hanning(len(fragment)),sr))
        peaks=np.maximum.reduce([spectrum[indices+j] for j in range(-6,7)])
        contrast=peaks/(peaks+spectrum[indices-18]+spectrum[indices+18]+1e-6)
        power=np.sqrt(peaks/(peaks.max()+1e-6))
        baseline=np.sqrt(spectrum[np.rint(hz[:,None]*[.5,1/3]).astype(int)]/(peaks.max()+1e-6))
        rows.append(np.column_stack((power,contrast*power,baseline)))
    x=np.stack(rows)
    previous=np.r_[x[:1],x[:-1]]
    following=np.r_[x[1:],x[-1:]]
    return pitches,np.concatenate([x,np.minimum(previous,x),np.minimum(following,x)],axis=-1)

def fit(x,y):
    def loss(w):
        z=x@w
        z-=z.max(axis=1,keepdims=True)
        prob=np.exp(z)
        prob/=prob.sum(axis=1,keepdims=True)
        idx=np.arange(len(y)),y
        value=-np.log(prob[idx]).sum()+.1*(w@w)
        prob[idx]-=1
        return value,np.einsum('ij,ijk->k',prob,x)+.2*w
    result=minimize(loss,np.zeros(x.shape[2]),jac=True,method='L-BFGS-B')
    if not result.success:raise RuntimeError(result.message)
    return result.x

def main():
    path,description,output=map(Path,sys.argv[1:4])
    config=json.loads(description.read_text())
    audio,sr=sf.read(path,always_2d=True)
    pitches,x=extract(audio.mean(1),sr,**config['grid'])
    split=config['split']
    reference=np.asarray(config['labels'])[:len(x)]
    assert split<len(reference)<=len(x) and np.isin(reference,pitches).all()
    # Isolate training from lookahead at the validation boundary.
    train=x[:split].copy()
    train[-1,:,-14:]=train[-1,:,:14]
    w=fit(train,reference[:split]-pitches[0])
    scores=x@w
    scores/=scores.std(axis=1,keepdims=True).clip(.01)
    # Learn phrase templates from the labelled section only. Match by
    # relative energy across pitches, without assuming a fixed repeat length.
    bank=train[:len(train)//8*8,:,:6].reshape(-1,8,len(pitches),6)
    matches=[]
    for i in range(split,len(x),8):
        block=scores[i:i+8]
        query=x[i:i+8,:,:6]
        sims=[np.corrcoef(query.ravel(),b[:len(query)].ravel())[0,1] for b in bank]
        idx=int(np.argmax(sims))
        matches.append((idx,round(float(sims[idx]),3)))
        if sims[idx]>.45:
            candidates=reference[idx*8:idx*8+len(query)]-pitches[0]
            # A prior rather than a forced copy, so variations can win.
            block[np.arange(len(block)),candidates]+=sims[idx]*5
    print('Matched bars',matches)
    prediction=pitches[scores.argmax(axis=1)]
    for label,values in [('spectral',pitches[x[:,:,:4].sum(axis=2).argmax(axis=1)]),('fitted',prediction)]:
        print(label,'validation',sum(values[split:len(reference)]==reference[split:]),'of',len(reference)-split)
    output.write_text(json.dumps(dict(weights=w.tolist(),grid=config['grid'],templates=bank.tolist(),targets=reference[:split].tolist(),notes=prediction.tolist())))
    for i in range(0,len(x),8):print(i//8+1,prediction[i:i+8])
if __name__=='__main__':main()
