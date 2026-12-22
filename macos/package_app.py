"""Assemble Intel and Apple Silicon test bundles without executing target binaries."""
from concurrent.futures import ThreadPoolExecutor
import hashlib
from pathlib import Path
import plistlib
import runpy
import shutil
import subprocess
import sys
import tempfile
import zipfile

VERSION = '1.6.2'
CACHE = Path.home()/'.cache/gnx-mac'
APP = Path('Guitar Noob X.app/Contents')


def prepare(res):
    shutil.copytree('public', res/'www')
    lib = Path('node_modules/@coderline/alphatab')
    for folder in ['font', 'soundfont']:
        shutil.copytree(lib/'dist'/folder, res/'www/lib'/folder)
    for path in [lib/'dist/alphaTab.min.js', *lib.glob('LICENSE*')]:
        shutil.copy2(path, res/'www/lib')
    (res/'audio').mkdir()
    for name in ['convert.py','rhythm.py','riff_pitch.py','pitch.onnx','separate.onnx']:
        shutil.copy2(Path('audio')/name, res/'audio')
    subprocess.run([sys.executable,'tools/localize.py',str(res)], check=True)
    for path in (res/'www').glob('*'):
        if path.name.split('.')[0] not in ('index','app','tabs','studio'):
            continue
        text = path.read_text(encoding='utf8').replace('1.6.0', VERSION)
        text = text.replace('Windows и Linux','macOS').replace('Windows and Linux','macOS')
        text = text.replace('Ctrl+Tab','Control+Tab').replace('Ctrl+', '⌘')
        path.write_text(text, encoding='utf8')
    shutil.copy2('linux/main.py', res)
    icon = runpy.run_path('make-icon.py')['render'](1024)
    icon.save(res/'GuitarNoobX.icns')
    icon.resize((256,256)).save(res/'icon.png')


def package(arch, shared):
    label = 'arm64' if arch == 'aarch64' else 'x86_64'
    out = Path('dist')/f'Guitar-Noob-X-{VERSION}-macOS-{label}.zip'
    tmp = CACHE/(out.name+'.tmp')
    site = CACHE/arch/'site'
    python = CACHE/'python'/f'cpython-3.12.16-macos-{arch}-none'
    metadata = dict(CFBundleName='Guitar Noob X', CFBundleDisplayName='Guitar Noob X',
        CFBundleIdentifier='io.github.guitar-noob.GuitarNoobX', CFBundleExecutable='GuitarNoobX',
        CFBundlePackageType='APPL', CFBundleVersion=VERSION, CFBundleShortVersionString=VERSION,
        CFBundleIconFile='GuitarNoobX.icns', CFBundleDevelopmentRegion='en',
        LSMinimumSystemVersion='13.0', NSHighResolutionCapable=True,
        NSPrincipalClass='NSApplication', LSApplicationCategoryType='public.app-category.music',
        NSMicrophoneUsageDescription='Listen to a single string to tune your instrument locally.',
        NSDocumentsFolderUsageDescription='Find local scores in Documents.',
        NSDownloadsFolderUsageDescription='Find downloaded scores.',
        NSDesktopFolderUsageDescription='Find scores on your desktop.')
    resources = APP/'Resources'
    with zipfile.ZipFile(tmp,'w',zipfile.ZIP_DEFLATED,compresslevel=2) as z:
        z.writestr(str(APP/'Info.plist'), plistlib.dumps(metadata))
        z.write(CACHE/arch/'GuitarNoobX', APP/'MacOS/GuitarNoobX')
        z.write(next((site/'imageio_ffmpeg/binaries').glob('ffmpeg-*')), resources/'audio/ffmpeg')
        for folder, dest in [(shared,resources),(python,resources/'python'),(site,resources/'site')]:
            for path in sorted(folder.rglob('*')):
                relative = path.relative_to(folder)
                if not path.is_file() or '__pycache__' in relative.parts or path.is_symlink():
                    continue
                if folder == site and str(relative).startswith(('imageio_ffmpeg/binaries/ffmpeg-',
                        'PySide6/Qt/qml/', 'PySide6/examples/', 'bin/')):
                    continue
                z.write(path,dest/relative)
    with zipfile.ZipFile(tmp) as z:
        assert z.testzip() is None
        for path in [APP/'MacOS/GuitarNoobX', resources/'audio/ffmpeg', resources/'python/bin/python3.12',
                     resources/'site/PySide6/Qt/lib/QtWebEngineCore.framework/Versions/A/Helpers/QtWebEngineProcess.app/Contents/MacOS/QtWebEngineProcess']:
            assert z.getinfo(str(path)).external_attr >> 16 & 0o111, path
        for name in ['www/acoustic.sf2','www/index.en.html','audio/convert_en.py','python/lib/libpython3.12.dylib']:
            assert z.getinfo(str(resources/name)).file_size
    with tmp.open('rb') as stream:
        digest = hashlib.file_digest(stream,'sha256').hexdigest()
    shutil.move(tmp, out)
    out.with_suffix('.zip.sha256').write_text(f'{digest}  {out.name}\n')
    print(out, digest, flush=True)


if __name__ == '__main__':
    with tempfile.TemporaryDirectory(dir=CACHE) as d:
        prepare(Path(d))
        with ThreadPoolExecutor(2) as pool:
            list(pool.map(lambda a: package(a,Path(d)), ('aarch64','x86_64')))
