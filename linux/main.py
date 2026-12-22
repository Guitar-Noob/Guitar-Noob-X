"""Qt desktop host for Linux and macOS."""
import base64
import json
import mimetypes
import os
from pathlib import Path
import sys
import tempfile
import threading

from PySide6.QtCore import (QObject, QFile, QIODevice, QProcess, QProcessEnvironment,
                            QUrl, Signal, Slot, Qt)
from PySide6.QtGui import QIcon
from PySide6.QtWidgets import QApplication, QFileDialog, QInputDialog, QMessageBox
from PySide6.QtWebChannel import QWebChannel
from PySide6.QtWebEngineCore import (QWebEngineUrlScheme, QWebEngineUrlSchemeHandler,
    QWebEngineUrlRequestJob, QWebEngineScript, QWebEnginePage, QWebEngineProfile,
    QWebEngineSettings, QWebEngineUrlRequestInterceptor, QWebEnginePermission)
from PySide6.QtWebEngineWidgets import QWebEngineView

ROOT = Path(__file__).resolve().parent
WWW = ROOT / 'www'
MAC = sys.platform == 'darwin'
DATA = Path.home() / ('Library/Application Support/Guitar Noob X' if MAC else '.local/share/guitar-noob-x')
PREFERENCE = (DATA if MAC else ROOT) / 'language.txt'
EN = not PREFERENCE.exists() or PREFERENCE.read_text().strip() != 'ru'


def ui(en, ru):
    return en if EN else ru


def editor_url():
    return 'gnx://editor/' + ui('index.en.html', 'index.html')
EXT = '.gp .gp3 .gp4 .gp5 .gpx .musicxml .mxl .xml .capx'.split()
LIMIT = 64_000_000


class Resources(QWebEngineUrlSchemeHandler):
    def requestStarted(self, job):
        url = job.requestUrl()
        path = (WWW / url.path().lstrip('/')).resolve()
        if (url.host() != 'editor' or not path.is_relative_to(WWW) or
                not path.is_file() or job.requestMethod() != b'GET'):
            job.fail(QWebEngineUrlRequestJob.Error.UrlNotFound)
            return
        f = QFile(str(path), job)
        if not f.open(QIODevice.OpenModeFlag.ReadOnly):
            job.fail(QWebEngineUrlRequestJob.Error.RequestFailed)
            return
        mime = mimetypes.guess_type(str(path))[0] or 'application/octet-stream'
        job.reply(mime.encode(), f)


class Offline(QWebEngineUrlRequestInterceptor):
    def interceptRequest(self, info):
        if info.requestUrl().scheme() not in ('gnx', 'data', 'blob'):
            info.block(True)


class Page(QWebEnginePage):
    def acceptNavigationRequest(self, url, kind, main):
        return main and url.toString() == editor_url()


def scan(home, stop, send):
    batch = []
    for base, dirs, names in os.walk(home):
        if stop.is_set():
            return
        if MAC:
            dirs[:] = [n for n in dirs if not n.endswith(('.app','.photoslibrary','.bundle'))
                       and not (Path(base) == home and n == 'Library')]
        dirs[:] = [n for n in dirs if not n.startswith('.') and
                   n not in ('node_modules', 'obj', '__pycache__', 'venv')]
        for n in names:
            if stop.is_set():
                return
            if not n.lower().endswith(tuple(EXT)) or n.startswith('.'):
                continue
            path = Path(base) / n
            try:
                if path.is_symlink() or not path.is_file():
                    continue
                stat = path.stat()
                if not 0 < stat.st_size <= LIMIT:
                    continue
                if path.suffix.lower() in ('.xml', '.gpx'):
                    with path.open('rb') as f:
                        head = f.read(4096)
                    if not (head.startswith((b'BCFS', b'BCFZ')) or
                            b'<score-partwise' in head or b'<score-timewise' in head):
                        continue
                batch.append(dict(path=str(path), modified=int(stat.st_mtime*1000)))
            except OSError:
                continue
            if len(batch) == 80:
                send(dict(items=batch))
                batch = []
    send(dict(items=batch, done=True))


class Bridge(QObject):
    response = Signal(str)
    batch = Signal(object, object)

    def __init__(self, view):
        super().__init__(view)
        self.view = view
        self.dirty = False
        self.originals = set()
        self.library = set()
        self.stop = threading.Event()
        self.batch.connect(self.receive, Qt.ConnectionType.QueuedConnection)
        self.proc = None

    def emit(self, **value):
        self.response.emit(json.dumps(value, ensure_ascii=False))

    def receive(self, token, data):
        if token is self.stop and not token.is_set():
            self.library.update(item['path'] for item in data['items'])
            self.emit(**data)

    def open(self, path):
        path = Path(path).resolve()
        if path.suffix.lower() not in EXT or not path.is_file():
            return
        if path.stat().st_size > LIMIT:
            raise ValueError(ui('File exceeds 64 MB','Файл больше 64 МБ'))
        data = base64.b64encode(path.read_bytes()).decode()
        self.originals.add(path)
        self.view.page().runJavaScript(f"openNative('{data}',{json.dumps(path.name)})")

    def save(self, msg):
        midi = msg.startswith('midi|')
        if midi:
            name, extension, encoded = 'Guitar Noob X', '.mid', msg[5:]
        else:
            _, title, encoded = msg.split('|', 2)
            name, extension = Path(title).name + ui(' - copy',' - копия'), '.gp'
        file, _ = QFileDialog.getSaveFileName(self.view, ui('Save','Сохранить'), name + extension,
                                               f'(*{extension})')
        if not file:
            return
        path = Path(file)
        if not path.suffix:
            path = path.with_suffix(extension)
            if path.exists():
                raise ValueError(ui('Choose another file name.','Выберите другое имя файла.'))
        if path.resolve() in self.originals or path.suffix.lower() != extension:
            raise ValueError(ui('Choose a new name ending in ','Выберите новое имя с расширением ') + extension)
        with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
            try:
                f.write(base64.b64decode(encoded, validate=True))
                f.close()
                os.replace(f.name, path)
            finally:
                Path(f.name).unlink(missing_ok=True)
        if not midi:
            self.originals.add(path.resolve())
            self.view.page().runJavaScript(f'savedTab({json.dumps(path.name)})')
        else:
            self.view.page().runJavaScript(ui("message('MIDI saved')","message('MIDI сохранён')"))

    def transcribe(self, args):
        _, mode, tempo, sensitivity, backend, job, length = args
        if self.proc:
            self.emit(job=job, audio=dict(error=ui('The previous analysis is still finishing','Предыдущий анализ ещё завершается')))
            return
        file, _ = QFileDialog.getOpenFileName(self.view, ui('Audio and video','Аудио и видео'), '',
                    'Media (*.mp3 *.mp4 *.wav *.ogg *.m4a *.flac *.webm *.mov);;All (*)')
        if not file:
            self.emit(job=job, audio=dict(cancelled=True))
            return
        gate = {'low':'.27','high':'.50'}.get(sensitivity, '.34' if mode == 'rhythm' else '.38')
        if mode not in ('quick','stems','rhythm') or backend not in ('auto','vulkan','cpu'):
            raise ValueError(ui('Unknown mode','Неизвестный режим'))
        argv = [str(ROOT/'audio'/ui('convert_en.py','convert.py')),file,mode,str(int(tempo)),gate,
                'cpu' if MAC else backend,'--preview']
        if length == '120':
            argv.append('--first-120')
        self.job = job
        proc = self.proc = QProcess(self)
        env = QProcessEnvironment.systemEnvironment()
        env.insert('LOCALAPPDATA', str(Path.home()/'.cache'))
        proc.setProcessEnvironment(env)
        proc.setWorkingDirectory(str(ROOT/'audio'))
        proc.setStandardErrorFile(QProcess.nullDevice())
        complete = False

        def read():
            nonlocal complete
            while proc.canReadLine():
                try:
                    data = json.loads(bytes(proc.readLine()))
                except ValueError:
                    continue
                if any(key in data for key in ('cancelled','result','error')):
                    complete = True
                self.emit(job=job, audio=data)

        def finished(*unused):
            if self.proc is not proc:
                return
            read()
            self.proc = None
            if not complete:
                self.emit(job=job, audio=dict(error=ui('Analysis interrupted','Анализ прерван')))
            proc.deleteLater()

        proc.readyReadStandardOutput.connect(read)
        proc.finished.connect(finished)
        proc.errorOccurred.connect(lambda e: finished() if e == QProcess.ProcessError.FailedToStart else None)
        proc.start(str(ROOT/'python/bin/python3.12') if MAC else sys.executable, argv)

    @Slot(str)
    def post(self, msg):
        global EN
        if self.view.url().toString() != editor_url():
            return
        try:
            if msg in ('language|en|now','language|ru|now','language|en|later','language|ru|later'):
                _, lang, when = msg.split('|')
                PREFERENCE.write_text(lang, encoding='utf8')
                if when == 'now' and not self.dirty:
                    self.stop.set()
                    EN = lang == 'en'
                    self.view.load(QUrl(editor_url()))
            elif msg in ('dirty','clean'):
                self.dirty = msg == 'dirty'
            elif msg.startswith('caption|'):
                self.view.setWindowTitle(msg[8:])
            elif msg in ('ready','scan'):
                self.stop.set()
                token = self.stop = threading.Event()
                self.library.clear()
                self.emit(reset=True)
                threading.Thread(target=scan, args=(Path.home(),token,
                    lambda data:self.batch.emit(token,data) if not token.is_set() else None),
                    daemon=True).start()
                if msg == 'ready':
                    for path in sys.argv[1:]:
                        self.open(path)
            elif msg == 'cancelScan':
                self.stop.set()
                self.emit(stopped=True)
            elif msg == 'open':
                files, _ = QFileDialog.getOpenFileNames(self.view,ui('Open','Открыть'),'',
                    ui('Scores (','Партитуры (')+' '.join('*'+e for e in EXT)+');;All (*)')
                for path in files:
                    self.open(path)
            elif msg.startswith('score|') and msg[6:] in self.library:
                self.open(msg[6:])
            elif msg.startswith(('save|','midi|')):
                self.save(msg)
            elif msg.startswith('transcribe|'):
                self.transcribe(msg.split('|'))
            elif self.proc and msg == 'continueAudio|'+self.job:
                self.proc.write(b'continue\n')
            elif self.proc and msg == 'cancelAudio':
                self.proc.kill()
        except (ValueError,OSError) as error:
            if msg.startswith('transcribe|') and len(msg.split('|')) > 5:
                self.emit(job=msg.split('|')[5],audio=dict(error=str(error)))
            else:
                QMessageBox.warning(self.view,'Guitar Noob X',str(error))


class Window(QWebEngineView):
    def closeEvent(self, event):
        if self.bridge.dirty and QMessageBox.question(self,'Guitar Noob X',
                ui('Close without saving?','Закрыть без сохранения?'),defaultButton=QMessageBox.StandardButton.No
                ) != QMessageBox.StandardButton.Yes:
            event.ignore()
            return
        self.bridge.stop.set()
        if self.bridge.proc:
            proc = self.bridge.proc
            proc.kill()
            proc.waitForFinished(3000)
        super().closeEvent(event)


def start():
    global EN
    scheme = QWebEngineUrlScheme(b'gnx')
    scheme.setSyntax(QWebEngineUrlScheme.Syntax.Host)
    flags = QWebEngineUrlScheme.Flag
    scheme.setFlags(flags.SecureScheme | flags.FetchApiAllowed | flags.CorsEnabled)
    QWebEngineUrlScheme.registerScheme(scheme)
    app = QApplication([sys.argv[0]])
    app.setApplicationName('Guitar Noob X')
    app.setDesktopFileName('guitar-noob-x')
    app.setWindowIcon(QIcon(str(ROOT/'icon.png')))
    if MAC and not PREFERENCE.exists():
        language, ok = QInputDialog.getItem(None, 'Guitar Noob X', 'Language / Язык',
                                            ['English','Русский'], 0, False)
        if not ok:
            sys.exit(0)
        DATA.mkdir(parents=True, exist_ok=True)
        EN = language == 'English'
        PREFERENCE.write_text('en' if EN else 'ru', encoding='utf8')
    view = Window()
    view.setWindowTitle('Guitar Noob X')
    view.setMinimumSize(840,620)
    profile = QWebEngineProfile('GuitarNoobX',app)
    profile.setPersistentStoragePath(str(DATA/'profile'))
    view.assets = Resources(view)
    view.blocker = Offline(view)
    profile.installUrlSchemeHandler(b'gnx',view.assets)
    profile.setUrlRequestInterceptor(view.blocker)
    page = Page(profile,view)

    def microphone(permission):
        origin = permission.origin()
        if (permission.permissionType() != QWebEnginePermission.PermissionType.MediaAudioCapture
                or origin.scheme() != 'gnx' or origin.host() != 'editor'
                or page.url().toString() != editor_url()):
            permission.deny()
            return
        answer = QMessageBox.question(view, ui('Tuner','Тюнер'),
            ui('Allow the tuner to use your microphone?', 'Разрешить тюнеру использовать микрофон?'),
            defaultButton=QMessageBox.StandardButton.No)
        if permission.isValid():
            if answer == QMessageBox.StandardButton.Yes:
                permission.grant()
            else:
                permission.deny()

    page.permissionRequested.connect(microphone)
    view.setPage(page)
    page.settings().setAttribute(QWebEngineSettings.WebAttribute.PlaybackRequiresUserGesture,False)
    view.bridge = Bridge(view)
    channel = QWebChannel(page)
    channel.registerObject('desktop',view.bridge)
    page.setWebChannel(channel)
    source = QFile(':/qtwebchannel/qwebchannel.js')
    if not source.open(QIODevice.OpenModeFlag.ReadOnly):
        raise RuntimeError('Missing Qt WebChannel')
    script = QWebEngineScript()
    script.setInjectionPoint(QWebEngineScript.InjectionPoint.DocumentCreation)
    script.setWorldId(QWebEngineScript.ScriptWorldId.MainWorld)
    script.setSourceCode(bytes(source.readAll()).decode() + """
    ;(() => {
        const events = new EventTarget(), pending = [];
        events.platform = '__PLATFORM__';
        events.postMessage = value => pending.push(value);
        window.chrome = window.chrome || {};
        window.chrome.webview = events;
        new QWebChannel(qt.webChannelTransport, channel => {
            const host = channel.objects.desktop;
            host.response.connect(data => events.dispatchEvent(new MessageEvent('message',{data:JSON.parse(data)})));
            events.postMessage = value => host.post(value);
            pending.splice(0).forEach(events.postMessage);
        });
    })();
    """.replace('__PLATFORM__', 'macos' if MAC else 'linux'))
    page.scripts().insert(script)
    page.printRequested.connect(lambda: save_pdf(view))
    view.load(QUrl(editor_url()))
    return app, view


def save_pdf(view):
    path, _ = QFileDialog.getSaveFileName(view,'PDF','Guitar Noob X.pdf','PDF (*.pdf)')
    if path:
        view.page().printToPdf(path)


if __name__ == '__main__':
    app, view = start()
    view.showMaximized()
    sys.exit(app.exec())
