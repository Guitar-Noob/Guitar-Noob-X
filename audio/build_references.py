"""Build the small offline reference bank from the recorded SF2 and CC0 ukulele."""
from pathlib import Path
import hashlib
import io
import struct
import urllib.request
import zipfile

import numpy as np
from scipy.signal import resample_poly
import soundfile as sf

ROOT = Path(__file__).resolve().parents[1]
RATE = 24000
UKE = '86d345f6f7b79a106ace98eca0da19b087786dba'
programs = {
    'nylon': (24, 2, [40,45,50,55,59,64,69,74,79,83]),
    'steel': (25, 2, [40,45,50,55,59,64,69,74,79,84]),
    'FSBS27': (27, 0, [36,40,45,50,55,59,64,67,71,77,82,85]),
    'Finger': (33, 0, [28,31,33,36,39]),
    'Picked': (34, 0, [28,31,33,36,40]),
}


def measured_pitch(x, key):
    # Estimate tuning from the strongest of the first three partials after the attack.
    expected = 440 * 2**((key-69)/12)
    segment = x[2400:26400]
    fft = abs(np.fft.rfft(segment*np.hanning(len(segment)), 262144))
    peaks = []
    for h in (1,2,3):
        center = expected*h*262144/RATE
        lo, hi = int(center*.97), int(center*1.03)
        i = int(np.argmax(fft[lo:hi]))+lo
        a,b,c = fft[i-1:i+2]
        freq = (i+.5*(a-c)/(a-2*b+c))*RATE/262144/h
        peaks.append((b/h, freq))
    return max(peaks)[1]


def sample(program, key, data, rate):
    x = resample_poly(data[:rate*3],RATE,rate)
    start = max(0, np.argmax(abs(x)>.025*np.max(abs(x)))-60)
    x = x[start:start+RATE*5//2]
    pitch = measured_pitch(x,key)
    cents = 1200*np.log2(pitch/440)-(key-69)*100
    assert abs(cents)<45,(program,key,cents)
    x *= min(.85/np.max(abs(x)),.12/np.std(x[:4800]))
    x[:20] *= np.linspace(0,1,20)
    x[-2400:] *= np.linspace(1,0,2400)
    return struct.pack('<BBHfI',program,key,RATE,pitch,len(x))+np.asarray(x*32767,dtype='<i2').tobytes()


def build():
    bank = (ROOT/'public/acoustic.sf2').read_bytes()
    pcm = bank.index(b'smpl')+8
    headers = bank.rindex(b'shdr')+8
    result = bytearray(b'GNX1')
    for offset in range(headers,headers+struct.unpack_from('<I',bank,headers-4)[0]-46,46):
        label,start,end,_,_,rate,key = struct.unpack_from('<20sIIIIIB',bank,offset)
        name = label.rstrip(b'\0').decode('ascii',errors='replace')
        family = name.split('-')[0]
        if family not in programs:
            continue
        program,layer,keys = programs[family]
        if key in keys and name == f'{family}-{key}-{layer}':
            data = np.frombuffer(bank,'<i2',end-start,pcm+start*2).astype(float)
            result.extend(sample(program,key,data,rate))
            keys.remove(key)
    assert all(not keys for _,_,keys in programs.values()),programs
    archive = ROOT/'Desktop/obj/uke.zip'
    if not archive.exists():
        archive.parent.mkdir(parents=True,exist_ok=True)
        urllib.request.urlretrieve('https://codeload.github.com/freepats/ukulele1/zip/'+UKE,archive)
    if hashlib.sha256(archive.read_bytes()).hexdigest()!='263f6c0ba12364eda85489ea38460ba744f642d3e63a7682c27a0cd9ab532329':
        raise ValueError('Unexpected FreePats ukulele archive')
    with zipfile.ZipFile(archive) as z:
        for note,key in [('C4',60),('D4',62),('E4',64),('G4',67),('A4',69)]:
            data,rate = sf.read(io.BytesIO(z.read(f'ukulele1-{UKE}/samples/{note}.flac')))
            result.extend(sample(100,key,data,rate))
    (ROOT/'public/strings.bin').write_bytes(result)


if __name__=='__main__':
    build()
