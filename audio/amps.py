"""Render instrument-specific amp and cabinet responses before SF2 packing."""
from hashlib import sha256
from pathlib import Path
import re
import subprocess
import urllib.request

import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfilt, resample_poly, iirpeak, lfilter

RATE = 32000
ARCHIVE = 'EGuitarFSBS-direct-SFZ+FLAC-20220911.7z'
URL = 'https://github.com/freepats/electric-guitar-FSBS-direct/releases/download/2022-09-11/'
DIGEST = '7ab2a4551bb8847342d6fd10cc56e0642fcaf43f3be8d665269c4dc9bfbbd599'

# Input low cut, gain, speaker resonance, mid colour, presence and cabinet rolloff.
PROFILES = {
    26: (65, 1.4, 118, 620, -.12, 3200),   # jazz combo
    27: (70, 1.1, 105, 2100, .24, 5900),  # clean twin
    28: (80, 2.6, 145, 1450, .38, 3800),  # damped
    29: (115, 7, 112, 1050, .48, 4850),   # crunch
    30: (155, 24, 98, 740, -.46, 5350),   # high gain
    33: (28, 1.8, 76, 730, .24, 3350),    # finger bass
    34: (30, 2.3, 85, 1250, .38, 4600),   # pick bass
}


def render(data, sr, program, hard):
    cut, drive, resonance, mid, colour, top = PROFILES[program]
    bass = program in (33, 34)
    start = max(0, np.argmax(abs(data) > .02 * np.max(abs(data))) - int(.002 * sr))
    seconds = .68 if program == 28 else 5.5
    x = resample_poly(data[start:start+int(seconds*sr)], RATE, sr)
    x = sosfilt(butter(2, cut, 'highpass', fs=RATE, output='sos'), x)
    x *= .115 / max(1e-6, np.std(x[:4800]))
    if program == 28:
        x *= np.exp(-np.arange(len(x)) * 11 / RATE)
    if not hard:
        x = sosfilt(butter(1, top * .66, fs=RATE, output='sos'), x)
    # Oversample nonlinear stages. Keep the low fundamental of the bass clean.
    hot = resample_poly(x, 2, 1) * drive * (1.15 if hard else .82)
    shaped = np.tanh(hot + .09) - np.tanh(.09)
    if program in (29, 30):
        shaped = np.tanh(1.8 * shaped)
    y = resample_poly(shaped, 1, 2)[:len(x)]
    if bass:
        y = .64 * x + .36 * y / drive
    y = sosfilt(butter(1, 22 if bass else 60, 'highpass', fs=RATE, output='sos'), y)
    for hz, q, level in [(resonance, 1.4, .38), (mid, .85, colour)]:
        y += level * lfilter(*iirpeak(hz, q, fs=RATE), y)
    y = sosfilt(butter(4, top, fs=RATE, output='sos'), y)
    # Leave headroom for polyphony and balance sustained distortion against clean notes.
    target = .092 if program in (29, 30) else .12
    y *= min(.84 / max(1e-6, np.max(abs(y))), target / max(1e-6, np.std(y[:6000])))
    y[:16] *= np.linspace(0, 1, 16)
    tail = min(len(y)//4, RATE//2)
    y[-tail:] *= np.linspace(1, 0, tail)**2
    return (y * 32767).astype('<i2').tobytes()


def electric_sources(cache: Path):
    archive = cache / ARCHIVE
    if not archive.exists():
        urllib.request.urlretrieve(URL + ARCHIVE, archive)
    if sha256(archive.read_bytes()).hexdigest() != DIGEST:
        raise ValueError('Invalid FSBS archive: ' + str(archive))
    folder = cache / 'EGuitarFSBS-direct SFZ+FLAC-20220911'
    subprocess.run(['tar', '-xf', str(archive), '-C', str(cache)], check=True)
    groups = next(folder.glob('*.sfz')).read_text().split('<group>')[1:]
    for group in groups:
        params = dict(re.findall(r'(\w+)=(\d+)', group))
        if 'key' in params:
            key = low = high = int(params['key'])
        else:
            key = int(params['pitch_keycenter'])
            low, high = int(params['lokey']), int(params['hikey'])
        paths = re.findall(r'sample=(\S+)', group)
        # Upper register has alternate takes but no separately recorded soft layer.
        for hard in (False, True):
            if ('lovel' in params and not hard) or ('hivel' in params and hard):
                continue
            data, sr = sf.read(folder / paths[int(hard)], always_2d=True)
            yield key, 0 if low == 35 else low, 127 if high == 86 else high, hard, data.mean(axis=1), sr
