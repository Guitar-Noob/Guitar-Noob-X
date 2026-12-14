from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
root=Path('GuitarNoobX-Desktop')
with ZipFile('GuitarNoobX-Windows.zip','w',compression=ZIP_DEFLATED,compresslevel=3) as z:
    for item in root.rglob('*'):
        if item.is_file() and '__pycache__' not in item.parts and item.suffix not in ['.pyc','.pdb']:
            z.write(item,item.relative_to(root))
with ZipFile('GuitarNoobX-Windows.zip') as z:
    assert z.testzip() is None
    assert {'audio/separate.onnx','audio/pitch.onnx','www/tabs.js','audio/features.onnx','audio/rhythm.py','www/acoustic.sf2','audio/head.bin','audio/vk_pitch.py','audio/ffmpeg.exe','audio/python.exe','www/studio.js','Guitar Noob X.exe','Guitar Noob X.dll'}<=set(z.namelist())
    print(len(z.namelist()),Path('GuitarNoobX-Windows.zip').stat().st_size)
