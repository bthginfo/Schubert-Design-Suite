"""Raking light over every surface relief, for plans, lists and swatches that are not drawn in 3D.

  python3 -I scripts/assets/build_relief_light.py apps/web/static/planning-materials apps/web/src/lib/studio3d/library.json

Input are the relief normal maps of the library. Each output tile is grey: middle grey where the surface is flat,
lighter where it faces the window at the upper left, darker where it turns away. Laid over any stone with the blend
mode "hard-light" it shows what the tool left behind. Tile size and repeat equal those of the relief.
"""
import hashlib, json, sys
from pathlib import Path
import numpy as np
from PIL import Image

target, library = Path(sys.argv[1]), Path(sys.argv[2])
SIZE = 384
LIGHT = np.array([-.62, .62, .48]); LIGHT /= np.linalg.norm(LIGHT)
# Fine traces need more contrast than deep ones to stay visible in a flat picture.
GAIN = {'flamed': .62, 'bush-hammered': .6, 'sandblasted': .7, 'chiselled': .8, 'pointed': .75, 'cleft': .95, 'rock-face': .62, 'leathered': 1.1, 'sawn': 1.5, 'honed': .5}

manifest = json.loads(library.read_text()); folder = target / 'relief-light'; folder.mkdir(parents=True, exist_ok=True); total = 0
for relief in manifest['reliefs']:
    image = np.asarray(Image.open(target / 'relief' / f"{relief['id']}.webp").convert('RGB'), dtype=np.float32) / 127.5 - 1
    image /= np.linalg.norm(image, axis=-1, keepdims=True)
    lit = np.maximum(image @ LIGHT.astype(np.float32), 0) / LIGHT[2] - 1
    # Average light instead of colours, otherwise small tiles would turn grey.
    small = np.asarray(Image.fromarray(lit.astype(np.float32), 'F').resize((SIZE, SIZE), Image.BOX))
    small = np.clip((small - small.mean()) * GAIN[relief['id']], -.82, .82)
    # Shadows are seen more strongly than highlights on a matt surface.
    grey = np.where(small > 0, 127.5 + small * .62 * 127.5, 127.5 + small * 127.5)
    path = folder / f"{relief['id']}.webp"; Image.fromarray(grey.round().astype(np.uint8), 'L').save(path, quality=62, method=6)
    data = path.read_bytes(); total += len(data)
    relief['light'] = {'path': f"/planning-materials/relief-light/{relief['id']}.webp", 'source': 'scripts/assets/build_relief_light.py', 'license': 'own-work', 'sha256': hashlib.sha256(data).hexdigest(), 'bytes': len(data)}
library.write_text(json.dumps(manifest, indent=1, ensure_ascii=False) + '\n')
print(len(manifest['reliefs']), 'tiles,', total // 1000, 'kB')
