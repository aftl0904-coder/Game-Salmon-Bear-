from PIL import Image
from pathlib import Path
import json
import numpy as np

root=Path(__file__).resolve().parents[2]
qa=root/'docs/qa-art-props-3'
records=json.loads((qa/'manifest.json').read_text(encoding='utf-8'))
assert len(records)==23
images=[Image.open(root / r['file']).convert('RGBA') for r in records]
# Neutral solid background for the contact sheet; the assets themselves retain alpha.
canvas=Image.new('RGBA',(1312, 950),(31,39,50,255))
for i,im in enumerate(images[:4]):
    canvas.alpha_composite(im.resize((320,180),Image.Resampling.NEAREST),(4+i*328,8))
for i,im in enumerate(images[4:]):
    x=4+(i%5)*260; y=198+(i//5)*185
    sc=min(232/im.width, 166/im.height)
    w,h=max(1,round(im.width*sc)),max(1,round(im.height*sc))
    scaled=im.resize((w,h),Image.Resampling.NEAREST)
    canvas.alpha_composite(scaled,(x+(232-w)//2,y+(166-h)//2))
canvas.convert('RGB').save(qa/'preview-all.png',optimize=True)

names=['B-floating-plank','B-awning','C-warehouse-wall','E-pit-wall-dirt','E-pit-wall-metal','E-pit-bottom-dirt','E-pit-bottom-metal']
metrics=[]; tile_preview=Image.new('RGB',(840, len(names)*220),(32,40,50))
for i,name in enumerate(names):
    im=Image.open(root/'public/art/art-props-3'/f'{name}.png').convert('RGBA')
    bg=Image.new('RGBA',im.size,(50,60,70,255)); bg.alpha_composite(im); rgb=np.array(bg.convert('RGB'),dtype=np.int16)
    v={'file':name+'.png','left_right_exact_RGBA':bool(np.array_equal(np.asarray(im)[:,0],np.asarray(im)[:,-1])), 'top_bottom_exact_RGBA':bool(np.array_equal(np.asarray(im)[0,:],np.asarray(im)[-1,:])), 'left_right_mean_rgb_diff_dark_bg':round(float(np.abs(rgb[:,0,:]-rgb[:,-1,:]).mean()),2), 'top_bottom_mean_rgb_diff_dark_bg':round(float(np.abs(rgb[0,:,:]-rgb[-1,:,:]).mean()),2)}
    metrics.append(v)
    if 'pit-wall' in name: nx,ny=2,2
    elif 'plank' in name or 'awning' in name: nx,ny=3,1
    else: nx,ny=3,2
    stitched=Image.new('RGBA',(im.width*nx, im.height*ny),(50,60,70,255))
    for y in range(ny):
        for x in range(nx): stitched.alpha_composite(im,(x*im.width,y*im.height))
    sc=min(800/stitched.width,200/stitched.height)
    show=stitched.resize((max(1,round(stitched.width*sc)),max(1,round(stitched.height*sc))),Image.Resampling.NEAREST).convert('RGB')
    tile_preview.paste(show,((840-show.width)//2,i*220+(200-show.height)//2))
tile_preview.save(qa/'tile-repeat-preview.png',optimize=True)
(qa/'tile-metrics.json').write_text(json.dumps(metrics,indent=2)+'\n')
for x in metrics: print(x)
print('Preview layout: first row 4 scenes; following rows of 5 items, manifest order')
