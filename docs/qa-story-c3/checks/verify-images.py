from pathlib import Path
import json
from PIL import Image

root = Path(__file__).resolve().parents[3]
records = json.loads((root / 'docs/qa-story-c3/checks/assets.json').read_text(encoding='utf-8'))
assert len(records) == 18
for item in records:
    path = root / 'public' / item['path'].lstrip('/')
    with Image.open(path) as im:
        im.verify()
    with Image.open(path) as im:
        icon = '/sign-icons/' in item['path']
        expected = (64, 64) if icon else (960, 540)
        assert im.format == 'PNG', path
        assert im.size == expected, (path, im.size)
        if icon:
            assert im.mode == 'RGBA', (path, im.mode)
            lo, hi = im.getchannel('A').getextrema()
            assert lo == 0 and hi > 0, (path, lo, hi)
        print(f"OK {item['path']} {im.size} {im.mode} alpha={item['alpha_range']}")
print('PASS 10 story PNG and 8 transparent icon PNG')
