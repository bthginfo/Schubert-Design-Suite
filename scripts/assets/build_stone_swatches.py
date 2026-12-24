"""Small seamless preview of every stone, for the material library, the plan and documents.

Usage: node --experimental-strip-types -e "import('./packages/contracts/src/stone-looks.ts').then(m=>console.log(JSON.stringify(m.stoneLooks)))" > looks.json
       python3 -I scripts/assets/build_stone_swatches.py looks.json apps/web/static/planning-materials
The preview shows exactly one repeat of the structure map, so its edges match and a plan can use it at true scale.
"""
import json,os,sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image
looks=json.load(open(sys.argv[1]));base=sys.argv[2];SIZE=320
# Plans without a chosen stone: the same neutral grey as in the 3D view (UNKNOWN_LOOK_COLOR), no trade stone.
looks['open']={'structure':'stone-pore','scale':1,'ramp':'919391 0 a5a7a4 .2 b4b6b3 .55 b7b9b6 .82 bbbdba 1'}
def build(item):
    key,look=item;grey=Image.open(f"{base}/structure/{look['structure']}.webp").convert('L');parts=look['ramp'].split();pos=[float(p) for p in parts[1::2]]
    rgb=np.array([[int(h[i:i+2],16) for i in (0,2,4)] for h in parts[0::2]],float);v=np.asarray(grey,float)/255
    full=np.stack([np.interp(v,pos,rgb[:,k]) for k in range(3)],-1)
    small=Image.fromarray(full.round().astype('uint8')).resize((SIZE,SIZE),Image.BOX)
    small.save(f'{base}/stone/{key}.webp',quality=58,method=6);return os.path.getsize(f'{base}/stone/{key}.webp')
if __name__=='__main__':
    os.makedirs(f'{base}/stone',exist_ok=True)
    with ProcessPoolExecutor(4) as pool:sizes=list(pool.map(build,looks.items(),chunksize=8))
    print(len(sizes),'previews',round(sum(sizes)/1e6,2),'MB')
