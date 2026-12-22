"""Per-user setup. Run from the unpacked staging directory."""
import os
import sys
from pathlib import Path
import tempfile
import uuid

stage = Path(__file__).resolve().parent
target = stage.parent/'GuitarNoobX'
desktop = Path(os.environ.get('XDG_DATA_HOME') or Path.home()/'.local/share')/'applications/guitar-noob-x.desktop'


def install(language="en"):
    (stage/"language.txt").write_text(language, encoding="utf8")
    if target.is_symlink() or (target.exists() and not (target/'.gnx-install').is_file()):
        raise FileExistsError(target)
    desktop.parent.mkdir(parents=True, exist_ok=True)
    if desktop.exists() and 'X-GuitarNoobX=true' not in desktop.read_text():
        raise FileExistsError(desktop)
    exe = str(target/'guitar-noob-x')
    exe = ''.join(('\\'+c if c in '\\$"'+chr(96) else c) for c in exe)
    exe = exe.replace('%','%%').replace('\\','\\\\')
    entry = f"""[Desktop Entry]
Type=Application
Name=Guitar Noob X
Exec="{exe}" %F
Icon={target}/icon.png
Terminal=false
Categories=AudioVideo;Audio;Music;
StartupWMClass=Guitar Noob X
X-GuitarNoobX=true
"""
    (stage/'.gnx-install').touch()
    old = target.with_name('GuitarNoobX-backup-'+uuid.uuid4().hex)
    with tempfile.NamedTemporaryFile('w',dir=desktop.parent,delete=False) as f:
        f.write(entry)
    try:
        if target.exists():
            target.rename(old)
        try:
            stage.rename(target)
            os.replace(f.name,desktop)
        except Exception:
            if not stage.exists():
                target.rename(stage)
            if old.exists():
                old.rename(target)
            raise
    finally:
        Path(f.name).unlink(missing_ok=True)
    return old if old.exists() else None


def gui():
    from PySide6.QtCore import Qt
    from PySide6.QtWidgets import (QApplication, QComboBox, QDialog, QLabel,
                                   QVBoxLayout, QPushButton, QMessageBox)
    from PySide6.QtGui import QIcon
    app = QApplication([])
    win = QDialog()
    win.setWindowTitle('Guitar Noob X 1.6.3')
    win.setWindowIcon(QIcon(str(stage/'icon.png')))
    layout = QVBoxLayout(win)
    layout.setContentsMargins(30,25,30,25)
    layout.setSpacing(16)
    win.setStyleSheet("""QDialog {background:#201d20;color:#fff6e8}
        QLabel{color:#fff6e8;font-size:15px} QComboBox,QPushButton{padding:10px;font-size:16px}
        QPushButton{background:#ff694a;color:#181618;border-radius:7px;font-weight:bold}""")
    layout.addWidget(QLabel('<h2>Guitar Noob <font color="#ff694a">X</font></h2>'))
    layout.addWidget(QLabel('Language  /  Язык'))
    lang = QComboBox()
    lang.addItems(['English','Русский'])
    layout.addWidget(lang)
    text = QLabel()
    text.setTextFormat(Qt.TextFormat.PlainText)
    layout.addWidget(text)
    action = QPushButton()
    layout.addWidget(action)

    def translate():
        text.setText(('Install for this user. The editor will open in English.',
                      'Для текущего пользователя. Редактор откроется на русском.')[lang.currentIndex()]
                     +'\n'+str(target))
        action.setText(('Install','Установить')[lang.currentIndex()])

    lang.currentIndexChanged.connect(translate)
    translate()
    action.clicked.connect(win.accept)
    if not win.exec():
        return 0
    ru = lang.currentIndex()
    try:
        backup = install('ru' if ru else 'en')
    except OSError as exc:
        QMessageBox.critical(None,('Setup failed','Ошибка установки')[ru],str(exc))
        return 1
    msg = ('Installed. Open Guitar Noob X from the applications menu.',
           'Готово. Откройте Guitar Noob X в меню приложений.')[ru]
    if backup:
        msg += ('\nPrevious version saved in ','\nРезервная копия в ')[ru]+str(backup)
    QMessageBox.information(None,'Guitar Noob X',msg)
    return 0


if __name__ == '__main__':
    if sys.argv[1:] == ['--install']:
        install()
    else:
        sys.exit(gui())
