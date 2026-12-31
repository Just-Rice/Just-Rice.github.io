import base64, gzip, io, json, numpy as np, sys
from PIL import Image
import os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
A='assets/'
def b(d): return base64.b64encode(d).decode()
def webp(path,**kw):
    bio=io.BytesIO(); Image.open(path).save(bio,'WEBP',method=6,**kw); return bio.getvalue()
def raw(path): return open(path,'rb').read()
h=np.fromfile(A+'height.i16',np.int16).reshape(513,513)
dh=np.diff(h.astype(np.int32),axis=1,prepend=0).astype(np.int16)
gz=lambda d:gzip.compress(d,9,mtime=0)
assets=dict(
 ground=b(raw(A+'ground.webp')), normal=b(webp(A+'normal.png',quality=90)), light=b(webp(A+'light.png',quality=88)),
 plane=b(raw(A+'plane_tex.webp')), trees=b(raw(A+'trees.webp')), treesN=b(raw(A+'treesn.webp')),
 boomA=b(raw(A+'boomA.webp')), boomB=b(raw(A+'boomB.webp')), boomC=b(raw(A+'boomC.webp')),
 fire=b(raw(A+'fire.webp')), puff=b(raw(A+'puff.webp')), puffa=b(raw(A+'puffa.webp')),
 height=b(gz(dh.tobytes())), forest=b(gz(raw(A+'forest.u4'))), extra=b(gz(raw(A+'extra.i16'))), houses=b(gz(raw(A+'houses.i16'))),
 vtx=b(gz(raw(A+'plane.vtx'))), idx=b(gz(raw(A+'plane.idx'))))
info=json.load(open(A+'plane.json'))
js='\n'.join(open('src/'+f).read() for f in ['a_math.js','b_world.js','c_gl.js','d_scene.js','d2_plane.js','d3_fx.js','e_game.js','f_hud.js','g_main.js'])
js=js.replace("'use strict';\n","'use strict';\nconst PLANE_INFO="+json.dumps(info,separators=(',',':'))+";\n",1)
page=open('src/page.html').read()
data='const ASSETS={'+','.join(f'{k}:"{v}"' for k,v in assets.items())+'};'
out=page.replace('<!--SCRIPTS-->','<script>\n'+data+'\n</script>\n<script>\n'+js+'\n</script>')
open('index.html','w').write(out)
print('size MB',round(len(out)/1e6,2),{k:len(v)//1024 for k,v in assets.items()})
