from pathlib import Path
from PIL import Image
import json, hashlib

ROOT = Path(__file__).resolve().parents[3]
QA = ROOT / 'docs/qa-art-props-2'
records = json.loads((QA / 'checks/assets.json').read_text())
tile_names = {'01-mall-floor.png', '05-warehouse-floor.png', '06-conveyor.png', '10-water-surface.png'}
report = []
for rec in records:
    path = ROOT / rec['file']
    image = Image.open(path)
    assert image.mode == 'RGBA', (rec['file'], image.mode)
    assert image.size == (rec['width'], rec['height']), (rec['file'], image.size)
    assert image.getchannel('A').getextrema()[0] == 0, (rec['file'], 'no fully transparent pixel')
    frames = []
    for i, state in enumerate(rec['frames']):
        f = image.crop((i * rec['frameWidth'], 0, (i+1)*rec['frameWidth'], rec['height']))
        alpha = f.getchannel('A')
        assert alpha.getextrema()[1] > 32, (rec['file'], state, 'empty')
        bbox = alpha.point(lambda p: 255 if p > 32 else 0).getbbox()
        left = sum(alpha.getpixel((0, y)) > 32 for y in range(f.height))
        right = sum(alpha.getpixel((f.width-1, y)) > 32 for y in range(f.height))
        frames.append({'state': state, 'alphaOver32Bbox': bbox, 'visiblePixelsOnLeftRightEdge': [left, right]})
    report.append({'file':rec['file'], 'size':list(image.size), 'mode':image.mode,
                   'alphaRange':image.getchannel('A').getextrema(), 'frames':frames,
                   'tileRequested':path.name in tile_names,
                   'sha256':hashlib.sha256(path.read_bytes()).hexdigest()})
(QA/'checks/image-check.json').write_text(json.dumps({'passedFileChecks':True,'items':report},ensure_ascii=False,indent=2)+'\n')
print(f'PASS: {len(report)} PNGs RGBA, correct canvas, contain full transparency, and non-empty intended cells')
print('Frame occupancy does not establish artistic correctness or seamless tiling.')
