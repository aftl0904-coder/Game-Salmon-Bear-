from pathlib import Path
import json
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
RAW = Path('/tmp/props3-raw')
OUT = ROOT / 'public/art/art-props-3'
OUT.mkdir(parents=True, exist_ok=True)
# The input is one completed original per asset.  No redraw or composited details.
# Landscape scenes retain alpha; sprites use binary alpha and <=63 opaque RGB
# colors plus transparency, in accordance with the existing visual-style rule.
SPECS = [
 ('A1-coast','A1-coast-backplate',(640,360),'scene'),
 ('A2-night-sea','A2-night-sea-backplate',(640,360),'scene'),
 ('A3-rain-road','A3-rain-road-backplate',(640,360),'scene'),
 ('A4-research-exterior','A4-research-exterior-backplate',(640,360),'scene'),
 ('A-taxi','A-taxi',(192,96),'sprite'),
 ('A-ferry','A-ferry',(200,80),'sprite'),
 ('A-umbrella','A-umbrella',(96,96),'sprite'),
 ('A-searchlight-cone','A-searchlight-cone',(160,160),'light'),
 ('B-bench','B-bench',(128,96),'sprite'),
 ('B-plant','B-plant',(96,112),'sprite'),
 ('B-bin','B-bin',(80,96),'sprite'),
 ('B-railing','B-railing',(160,80),'sprite'),
 ('B-floating-plank','B-floating-plank',(64,16),'tile-strip'),
 ('B-awning','B-awning',(64,32),'tile-strip'),
 ('C-shelf','C-warehouse-shelf',(96,160),'sprite'),
 ('C-warehouse-wall','C-warehouse-wall',(64,64),'square-tile'),
 ('D-real-honey','D-real-honey',(48,56),'sprite'),
 ('D-fake-honey','D-fake-honey',(48,56),'sprite'),
 ('D-coin-spin','D-coin-spin',(192,48),'coin-sheet'),
 ('E-pit-wall-dirt','E-pit-wall-dirt',(32,96),'wall-strip'),
 ('E-pit-wall-metal','E-pit-wall-metal',(32,96),'wall-strip'),
 ('E-pit-bottom-dirt','E-pit-bottom-dirt',(64,64),'square-tile'),
 ('E-pit-bottom-metal','E-pit-bottom-metal',(64,64),'square-tile'),
]

def alpha_bbox(im, threshold=128):
    return im.getchannel('A').point(lambda a: 255 if a >= threshold else 0).getbbox()

def fit(im, size, margin):
    w, h = size
    scale = min((w-2*margin)/im.width, (h-2*margin)/im.height)
    nw, nh = max(1, round(im.width*scale)), max(1, round(im.height*scale))
    scaled = im.resize((nw,nh), Image.Resampling.NEAREST)
    canvas = Image.new('RGBA', size, (0,0,0,0))
    canvas.paste(scaled, ((w-nw)//2, (h-nh)//2))
    return canvas, (nw, nh)

def pixel_sprite(im):
    a = im.getchannel('A').point(lambda v: 255 if v >= 128 else 0)
    rgb = im.convert('RGB').quantize(colors=63, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')
    result = rgb.convert('RGBA'); result.putalpha(a)
    clear = a.point(lambda x: 255 if x == 0 else 0)
    result.paste((0,0,0,0), (0,0,result.width,result.height), clear)
    return result

manifest=[]
for source, name, size, kind in SPECS:
    path=RAW/(source+'.png')
    if not path.is_file():
        print('MISSING', path)
        continue
    im=Image.open(path).convert('RGBA')
    source_size=im.size; bbox=alpha_bbox(im, 1 if kind == 'light' else 128)
    assert bbox, f'No visible content: {source}'
    fit_size=None
    if kind=='scene':
        assert im.width * size[1] == im.height * size[0]
        out=im.resize(size, Image.Resampling.NEAREST)
    elif kind=='square-tile':
        assert im.width == im.height
        out=pixel_sprite(im.resize(size, Image.Resampling.NEAREST))
    elif kind=='coin-sheet':
        # The original consists of one row of four non-overlapping, equal-column
        # coins. Crop only fully transparent top/bottom space to 4:1 canvas.
        w,h=im.size; strip_h=w//4; top=(h-strip_h)//2
        assert bbox[1]>=top and bbox[3]<=top+strip_h, (source,bbox,top,strip_h)
        im=im.crop((0,top,w,top+strip_h))
        out=pixel_sprite(im.resize(size, Image.Resampling.NEAREST))
    else:
        # Only crop transparent margins; never crop the visible sprite itself.
        im=im.crop(bbox)
        out,fit_size=fit(im,size,0 if kind in ('tile-strip','wall-strip') else 2)
        if kind=='light':
            # Explicit semi-transparency overrides the usual binary-alpha rule.
            a=out.getchannel('A').point(lambda v: round(v*0.55))
            out.putalpha(a)
        else:
            out=pixel_sprite(out)
    dest=OUT/(name+'.png'); out.save(dest, optimize=True)
    a=out.getchannel('A'); alphas=a.getcolors(256)
    colors=out.getcolors(out.width*out.height)
    record={'file':'public/art/art-props-3/'+name+'.png','size':list(size),'source_size':list(source_size),'source_bbox_alpha_threshold':1 if kind=='light' else 128,'source_visible_bbox':list(bbox),'visible_scaled_size':list(fit_size) if fit_size else None,'kind':kind,'alpha_minmax':list(a.getextrema()),'alpha_levels':len(alphas),'rgba_colors':len(colors)}
    manifest.append(record)
    print('OK',name,record)
(ROOT/'docs/qa-art-props-3/manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
assert len(manifest)==len(SPECS), f'{len(manifest)} of {len(SPECS)} sources present'
print('All',len(manifest),'items normalized')
