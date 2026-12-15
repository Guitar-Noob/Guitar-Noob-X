"""Relative harmonic evidence for the lowest register of distorted guitar."""
import numpy as np

PITCHES=np.arange(40,60)
PARTIALS=np.array([0,12,19,24,28,31,34,36])
BINS=PITCHES[:,None]-39+PARTIALS
# L2-regularized logistic regression, reproduced by tools/train_riff.py.
WEIGHTS=np.array([
    -9.47626, 2.44986, 7.41494, 1.28446, -1.07304, -.17914, -5.0835, 2.89092,
    -1.66755, -1.22151, -3.90867, 6.25401, 6.22705, 4.82541, 3.43282, 4.16929,
    1.18487, 2.00926, 1.03738, .34422, -.6122, 3.91596, -5.90799, 2.4003
])

def predictors(spec,detected,selected):
    # No song position or absolute pitch in the features.
    energy=np.sqrt(spec/max(.001,spec.max()))
    padded=np.pad(energy,(0,16))
    center=padded[BINS]
    contrast=center-(padded[BINS-1]+padded[BINS+1])*.5
    confidence=np.array([[detected.get(p+k,0) for k in (0,7,12,19,-7,-12)] for p in PITCHES])
    prior=np.isin(PITCHES,selected)
    return np.column_stack((np.ones(len(PITCHES)),center,contrast,confidence,prior))

def predict(x,selected,weights=WEIGHTS):
    scores=x@weights
    best=int(np.argmax(scores))
    if len(selected)==1:
        return [int(PITCHES[best])] if scores[best]>-1 else selected
    # Only revise a dyad when the model has strong evidence for its main note.
    if scores[best]<=0:return selected
    choices=np.flatnonzero(np.isin(abs(PITCHES-PITCHES[best]),(5,7)))
    second=choices[np.argmax(scores[choices])]
    result=[int(PITCHES[best])]
    if scores[second]>-1:result.append(int(PITCHES[second]))
    return result

def correct(events,step,grid,frame,grouped,collect=None):
    by_slot={}
    for e in events:
        by_slot.setdefault(round(e[0]/step),[]).append(e)
    output=[]
    for j,notes in by_slot.items():
        selected=[e[2] for e in notes]
        if min(selected)<40 or max(selected)>59:
            output.extend(notes)
            continue
        t=grid[j]
        spec=(frame(t+.005)+frame(t+.025)+frame(t+.045))/3
        x=predictors(spec,grouped.get(j,{}),selected)
        if collect is not None:
            collect(j,x,selected)
            output.extend(notes)
            continue
        predicted=predict(x,selected)
        # Preserve velocity and duration of any retained chord tone.
        unused=notes.copy()
        for pitch in sorted(predicted,key=lambda p:p not in selected):
            source=next((n for n in unused if n[2]==pitch),unused[0])
            unused.remove(source)
            output.append([source[0],source[1],pitch,source[3]])
    return output
