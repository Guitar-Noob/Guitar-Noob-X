"""Transient alignment and rhythm guitar cleanup for separated, fast rock tracks."""
import numpy as np

RATE=44100

def features(y):
    # Keep compact spectral peaks rather than whole stem audio.
    frames=np.lib.stride_tricks.sliding_window_view(y,4096)[::441]
    hz=440*2**((np.arange(39,85)-69)/12)
    bins=np.round(hz*8192/RATE).astype(int)
    window=np.hanning(4096).astype('f')
    result=[]
    for start in range(0,len(frames),64):
        spec=abs(np.fft.rfft(frames[start:start+64]*window,8192))
        result.append(spec[:,bins].astype('f'))
    return np.vstack(result)

def refine(tracks,bpm,duration,chunks,auto=True,collect=None):
    guitar=tracks.get('guitar',[])
    drums=tracks.get('drums',[])
    # A short intro may contain fewer hits than a full phrase.
    min_hits=min(12,max(8,round(duration*.8)))
    if not chunks or len(drums)<min_hits or len(guitar)<25:return bpm
    # Only apply the tight eighth-note grid to dense, predominantly low riffs.
    if len(guitar)/duration<4 or np.median([n[2] for n in guitar])>58:return bpm
    original_bpm=bpm
    if auto and 85<=bpm<=117:bpm*=2
    if bpm<155:return bpm
    anchors=np.array([e[0] for e in drums])
    if auto:
        # Estimate the tempo from the opening. A later breakdown should not
        # change the grid for a riff that already worked in the short import.
        calibration=anchors[anchors<120]
        if len(calibration)<min_hits:calibration=anchors
        blocks=np.split(calibration,np.flatnonzero(np.diff(calibration//16))+1)
        def coherence(b):
            return sum(abs(np.exp(2j*np.pi*b*block/30).sum()) for block in blocks)
        # Short intros give a coarser initial tempo. Check nearby drum grids.
        radius=round(bpm*.07)
        bpm=max(range(bpm-radius,bpm+radius+1),key=coherence)
    step=30/bpm
    origin=min(anchors[0],guitar[0][0])
    if origin>1.5:origin=0
    # Correct slow tempo drift with robust local alignment to the drum transients.
    # Fit a local beat lattice between reliable hits. Integrating the nominal
    # tempo alone accumulates a full eighth-note error after a few measures.
    times=[origin]
    indices=[0]
    for a in anchors:
        gap=(a-times[-1])/step
        slots=round(gap)
        if slots<1 or (slots<4 and abs(slots-gap)>.28):continue
        times.append(a)
        indices.append(indices[-1]+slots)
    times.append(times[-1]+step*(1+round((duration-times[-1])/step)))
    indices.append(indices[-1]+1+round((duration-times[-2])/step))
    grid=np.interp(np.arange(indices[-1]+1),indices,times)
    slots=np.arange(len(grid))
    def snap(t):
        return max(0,int(round(np.interp(t,grid,slots))))
    def frame(t):
        k=max(0,np.searchsorted(starts,t,side='right')-1)
        return chunks[k][1][min(len(chunks[k][1])-1,max(0,round((t-starts[k])*100)))]
    starts=[x[0] for x in chunks]
    grouped={}
    for a,z,p,v in guitar:
        row=grouped.setdefault(snap(a),{})
        if p<40:p+=12
        row[p]=max(v,row.get(p,0))
    spectra=np.array([frame(t+.012) for t in grid])
    level=spectra.max(axis=1)
    floor=np.median(level)*.18
    # Palm-muted low strings often have a stronger second partial than fundamental.
    low=np.argmax(spectra[:,11:16],axis=1)+50
    dominant=np.bincount(low).argmax()
    octave=max(40,int(dominant)-12)
    output=[]
    previous={}
    held=None
    for j,(t,spec) in enumerate(zip(grid,spectra)):
        if t>=duration:break
        row=grouped.get(j,{}).copy()
        near=anchors.searchsorted(t)
        hit=any(abs(a-t)<step*.32 for a in anchors[max(0,near-1):near+1])
        peak=int(spec.argmax())+39
        if level[j]<floor and not row:continue
        if level[j]>floor:
            if peak in (51,52,53,54) and (not row or max(row.values())<.64) and spec[1]>.11*level[j]:
                peak=40
            if not row or (peak==40 and max(row.values())<.56):
                row={max(40,peak):.55}
            if hit and peak in range(47,63) and spec[peak-46]>.28*level[j]:
                row.setdefault(peak-7,.49)
                row.setdefault(peak,.48)
        if not row:continue
        ranked=sorted(row,key=lambda p:row[p]+.25*(spec[p-39]/max(.001,level[j]) if 39<=p<85 else 0),reverse=True)
        selected=[ranked[0]]
        for p in ranked[1:]:
            if abs(p-selected[0]) in (5,7) and row[p]>=.38:selected.append(p);break
        if level[j]>floor and 50<=peak<=54 and len(selected)==1 and selected[0] in (40,41,50,51,52,53,54,59):
            if spec[13]+spec[14]>1.08*level[j] or not grouped.get(j):
                selected=[octave+(1 if peak>=53 and spec[14]>spec[13] else 0)]
                row.setdefault(selected[0],.53)
        # Distortion can mask the fundamental. Compare several upper partials
        # before folding a muted power-chord root to the lowest open string.
        if len(selected)==1 and selected[0] in (octave,octave+1) and level[j]>floor:
            support=[]
            for root in (octave,octave+1):
                support.append(sum(spec[root-39+k] for k in (12,19,24,28,31,34,36)))
            best=int(support[1]>support[0])
            if support[best]>1.15*support[1-best]:
                selected=[octave+best]
                row.setdefault(selected[0],.53)
        if hit and not grouped.get(j) and 46<=peak<=47 and spec[1]>.09*level[j]:
            selected=[40,47]
            for p in selected:row.setdefault(p,.5)
        if hit and len(selected)==1:
            p=selected[0]
            if 47<=p<=65:
                candidates=[q for q in (p-7,p+7) if 40<=q<=76]
                other=max(candidates,key=lambda q:spec[q-39])
                if spec[other-39]>.28*level[j]:
                    selected.append(other)
                    row.setdefault(other,.44)
        # A sustained power chord can retrigger the detector on its own harmonics.
        if hit:held=None
        if hit and len(selected)==2 and abs(selected[1]-selected[0])==7:
            held=(j,selected[:])
        if not hit and j and held and j-held[0]<=10:
            distance=j-held[0]
            if distance==1 or (min(held[1])>=45 and any(p in held[1] or p-12 in held[1] for p in row)):
                for p in held[1]:previous[p][1]=(j+1)*step
                continue
        for p in selected:
            if not hit and p>41 and p in previous and previous[p][1]>=j*step-.001 and level[j]<level[j-1]*1.3:
                previous[p][1]=(j+1)*step
                continue
            event=[j*step,(j+1)*step,p,row[p]]
            output.append(event)
            previous[p]=event
    if len(output)<5:return original_bpm
    # Keep timing and sustained notes from the transient pass.
    from riff_pitch import correct
    tracks['guitar']=correct(output,step,grid,frame,grouped,collect)
    # Only retime the rest of the band after a successful guitar pass.
    for name,events in tracks.items():
        if name=='guitar':continue
        for e in events:
            length=e[1]-e[0]
            e[0]=snap(e[0])*step
            e[1]=e[0]+length
    return bpm
