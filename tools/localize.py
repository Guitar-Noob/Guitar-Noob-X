"""Compile the English UI at packaging time. Never translate imported scores."""
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
TEXT = json.loads((ROOT/'tools/en.json').read_text(encoding='utf8'))
PHRASE = re.compile(r'[А-Яа-яЁё]+(?:[ \t-]+[А-Яа-яЁё]+)*')
FILES = ('index.html','app.js','tabs.js','studio.js','tuner.js','style.css')


def compile_file(source, target):
    text = source.read_text(encoding='utf8')
    def translate(m):
        if m[0] not in TEXT:
            raise ValueError(f'Missing English text in {source.name}: {m[0]}')
        return TEXT[m[0]]
    text = PHRASE.sub(translate, text)
    if source.name == 'index.html':
        text = text.replace('lang="ru"', 'lang="en"')
        for name in FILES[1:]:
            text = text.replace('"'+name+'"', '"'+name.replace('.', '.en.')+'"')
    if source.name == 'app.js':
        text = text.replace("'ru-RU'", "'en-US'").replace("Intl.Collator('ru'", "Intl.Collator('en'")
    if source.name == 'studio.js':
        text = text.replace('Only CPU','CPU only').replace('First 30 seconds ready','Your 30-second preview is ready')
        text = text.replace('Listen and decide, whether','Listen and decide whether')
        text = text.replace('>Middle</option><option value="high"', '>Medium</option><option value="high"')
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(text, encoding='utf8')


if __name__ == '__main__':
    target = Path(sys.argv[1])
    for name in FILES:
        compile_file(ROOT/'public'/name, target/'www'/name.replace('.', '.en.'))
    compile_file(ROOT/'audio/convert.py', target/'audio/convert_en.py')
