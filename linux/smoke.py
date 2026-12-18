"""Run with the packaged Python against a staged app and isolated HOME."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(sys.argv.pop(1)).resolve()))
import main
from PySide6.QtCore import QTimer
app, view = main.start()
view.resize(1300,850)
view.setAttribute(main.Qt.WidgetAttribute.WA_DontShowOnScreen)
view.show()
page = view.page()
def finish(ok):
    print('PASS' if ok else 'FAIL',flush=True)
    view.bridge.dirty=False
    view.close()
    app.exit(0 if ok else 1)

def check():
    page.runJavaScript("""JSON.stringify([location.origin, typeof host, document.querySelector('#library').hidden,
        document.querySelectorAll('#score svg').length,typeof api!=='undefined' && api.isReadyForPlayback,
        document.querySelector('.homeGuitar').naturalWidth,typeof score!=='undefined' && score?.tracks?.length])""", report)

def report(s):
    import json
    print(s,flush=True)
    if s:
        result=json.loads(s)
        if result[0]=='gnx://editor' and result[2] is False and result[3] and result[4] and result[5] and result[6]:
            finish(True)
            return
    QTimer.singleShot(2000,check)

def loaded(ok):
    print('loaded',ok,flush=True)
    if not ok:
        finish(False)
        return
    page.runJavaScript("document.getElementById('example').click()")
    QTimer.singleShot(1500,check)

page.loadFinished.connect(loaded)
QTimer.singleShot(26000,lambda:finish(False))
sys.exit(app.exec())
