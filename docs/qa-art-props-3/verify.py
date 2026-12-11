from pathlib import Path
from PIL import Image
import json

root=Path(__file__).resolve().parents[2]
qa=root/'docs/qa-art-props-3'
items=json.loads((qa/'manifest.json').read_text(encoding='utf-8'))
assert len(items)==23
result=[]
for rec in items:
    path=root/rec['file']
    with Image.open(path) as im: im.verify()
    with Image.open(path) as im:
        assert im.format=='PNG' and im.mode=='RGBA' and list(im.size)==rec['size'],path
        alpha=im.getchannel('A'); levels=alpha.getcolors(256)
        assert alpha.getextrema()[0]==0 and alpha.getextrema()[1]>0, (path,alpha.getextrema())
        if rec['kind'] not in ('scene','light'):
            assert len(levels)==2, (path,levels)
            assert len(im.getcolors(im.width*im.height)) <= 64, path
        if rec['kind']=='light':
            assert len(levels)>2 and alpha.getextrema()[1]<255, path
        data={'file':rec['file'],'size':list(im.size),'mode':im.mode,'alpha':list(alpha.getextrema()),'alpha_levels':len(levels)}
        if rec['kind']=='coin-sheet':
            assert im.size==(192,48)
            boxes=[]
            for n in range(4):
                cell=alpha.crop((n*48,0,(n+1)*48,48))
                box=cell.getbbox(); assert box is not None
                assert box[0]>0 and box[2]<48, ('coin touches/crosses a frame edge',n,box)
                boxes.append(list(box))
            data['coin_cell_bounds']=boxes
        result.append(data)
        print('OK',data)
(qa/'verify.json').write_text(json.dumps({'passed':True,'items':result},indent=2)+'\n')
print('PASS 23 PNG dimensions, actual transparency, sprite palettes and 4 coin cells')
