"""Build the small upright signage font from Noto Sans SC (SIL OFL 1.1)."""
from pathlib import Path
import sys
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

root = Path(__file__).resolve().parents[1]
chars = set(''.join(chr(i) for i in range(32, 127)) + '←↑→↓↗↘↙↖·｜–—')
for folder in ('level', 'player', 'tools'):
    for path in (root / folder).rglob('*.gd'):
        chars.update(path.read_text(encoding='utf-8'))
font = TTFont(sys.argv[1])
subsetter = subset.Subsetter()
subsetter.populate(text=''.join(sorted(chars)))
subsetter.subset(font)
instantiateVariableFont(font, {'wght': 760}, inplace=True)
for entry in font['name'].names:
    if entry.nameID in {1, 3, 4, 6, 16}:
        entry.string = 'BundSigns'.encode(entry.getEncoding())
font.save(root / 'assets' / 'signs.ttf')
