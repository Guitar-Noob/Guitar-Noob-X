"""Integration check against an installation in a disposable HOME."""
from pathlib import Path
import sys
import tempfile

sys.path.insert(0,str(Path(sys.argv.pop(1)).resolve()))
import main
from PySide6.QtCore import QTimer

source = Path(sys.argv[1])
app, view = main.start()
view.setAttribute(main.Qt.WidgetAttribute.WA_DontShowOnScreen)
view.show()
folder = tempfile.TemporaryDirectory()
dest = Path(folder.name)/'copy.gp'
main.QFileDialog.getSaveFileName = lambda *args:(str(dest),'')
page = view.page()

def tick():
    if dest.exists() and dest.read_bytes().startswith(b'PK'):
        print('GP export OK',dest.stat().st_size,flush=True)
        view.bridge.dirty=False
        view.close()
        app.exit(0)
    else:
        page.runJavaScript("""if(typeof score!=='undefined' && score?.tracks?.length &&
            document.querySelector('#score svg') && !window.tested) {
            window.tested=true;
            document.querySelector('#save').click()
        }""")
        QTimer.singleShot(600,tick)

QTimer.singleShot(1800,tick)
QTimer.singleShot(30000,lambda:app.exit(1))
sys.exit(app.exec())
