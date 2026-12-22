"""Builds the stone structure and surface relief library of the planning studio.

Input: unpacked ambientCG materials (CC0 1.0) in <scans>/<Id>/<Id>_2K-JPG_Color.jpg.
Output: grey structure maps (brightness rank, equalised) and tileable relief normal maps.
A structure map carries no colour: every stone brings its own colour ramp, so one scan
serves many trade names. The relief maps are generated here from the tool pattern and
have a real size in millimetres.

  python3 -I scripts/assets/build_stone_structures.py <scans> apps/web/static/planning-materials
"""
import hashlib, json, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates, distance_transform_edt
from scipy.spatial import cKDTree

scans, target = Path(sys.argv[1]), Path(sys.argv[2])
N = 1536
rng = np.random.default_rng(20261222)

def ranks(values):
    """Uniform histogram 0..1; the colour ramp of a stone is read along this axis."""
    flat = values.ravel(); order = np.argsort(flat, kind='stable')
    out = np.empty_like(order, dtype=np.float32); out[order] = np.linspace(0, 1, flat.size, dtype=np.float32)
    return out.reshape(values.shape)

def scan(name):
    image = Image.open(scans / name / f'{name}_2K-JPG_Color.jpg').convert('RGB').resize((N, N), Image.LANCZOS)
    rgb = np.asarray(image, dtype=np.float32)
    return ranks(rgb @ np.array([.2126, .7152, .0722], dtype=np.float32) + rng.normal(0, .01, (N, N)))

def noise(cell, stretch=1.0, angle=0.0, size=N):
    """Periodic Gaussian noise with a feature size in pixels, optionally drawn out along one axis."""
    f = np.fft.fftfreq(size); fx, fy = np.meshgrid(f, f)
    c, s = np.cos(angle), np.sin(angle); u, v = fx * c + fy * s, -fx * s + fy * c
    spectrum = np.exp(-2 * (np.pi * cell / 2) ** 2 * ((u * stretch) ** 2 + v ** 2) / 2)
    field = np.fft.ifft2(np.fft.fft2(rng.normal(size=(size, size))) * spectrum).real
    return (field / field.std()).astype(np.float32)

def fbm(cell, octaves=4, **kw): return sum(noise(max(1.0, cell / 2 ** i), **kw) * .55 ** i for i in range(octaves))

def cells(count, warp=0.0, size=N):
    """Periodic Voronoi: index of the nearest seed, distance to it and to the second one."""
    seeds = rng.random((count, 2)) * size; y, x = np.mgrid[0:size, 0:size].astype(np.float64)
    if warp: x += noise(24, size=size) * warp; y += noise(24, size=size) * warp
    d, i = cKDTree(seeds, boxsize=size).query(np.stack([x % size, y % size], -1).reshape(-1, 2), k=2, workers=4)
    return i[:, 0].reshape(size, size), d[:, 0].reshape(size, size).astype(np.float32), d[:, 1].reshape(size, size).astype(np.float32), seeds

def warped(field, dx, dy):
    y, x = np.mgrid[0:N, 0:N].astype(np.float32)
    return map_coordinates(field, [(y + dy) % N, (x + dx) % N], order=1, mode='wrap')

def unit(a): return (a - a.min()) / max(1e-9, a.max() - a.min())

def labradorite():
    """Coarse feldspar laths with bright cleavage faces in a dark matrix (larvikite)."""
    index, first, second, seeds = cells(2300, 5); tone = rng.random(len(seeds))[index]; gap = second - first
    angle = rng.random(len(seeds))[index] * np.pi; y, x = np.mgrid[0:N, 0:N]
    stripes = np.sin((x * np.cos(angle) + y * np.sin(angle)) * .55) * .06
    return ranks(tone ** 1.6 + stripes - np.clip(1 - gap / 7, 0, 1) * .75 + noise(3) * .05)

def ovoids():
    """Rounded feldspars with a rim (rapakivi, Baltic Brown)."""
    index, first, second, seeds = cells(1100, 3); radius = 17 + rng.random(len(seeds))[index] * 13
    body = np.clip((radius - first) / 5, 0, 1); rim = np.exp(-((first - radius) / 3.2) ** 2)
    return ranks(body * (.55 + .25 * rng.random(len(seeds))[index]) + rim * .12 + noise(3) * .1 + noise(9) * .08)

def porphyry():
    """Large light feldspars in a medium grained ground (Rosa Porriño, Vånga, Viscount)."""
    index, first, second, seeds = cells(5200, 4); kind = rng.random(len(seeds))[index]; gap = second - first
    return ranks(np.where(kind > .5, .75 + kind * .25, kind * .9) - np.clip(1 - gap / 3, 0, 1) * .16 + noise(3) * .09 + noise(40) * .05)

def galaxy():
    """Almost black ground with sparse bronzite flakes."""
    ground = noise(2.2) * .05 + noise(6) * .05; flakes = np.zeros((N, N), np.float32); count = 5200
    xs, ys, r, a, e = rng.random(count) * N, rng.random(count) * N, .7 + rng.gamma(1.6, .75, count), rng.random(count) * np.pi, 1 + rng.random(count) * 2
    for px, py, rad, ang, el in zip(xs, ys, r, a, e):
        k = int(rad * el) + 3; yy, xx = np.mgrid[-k:k + 1, -k:k + 1]; u = xx * np.cos(ang) + yy * np.sin(ang); v = -xx * np.sin(ang) + yy * np.cos(ang)
        blob = np.clip(1.4 - np.hypot(u / el, v) / rad, 0, 1); iy, ix = (yy + int(py)) % N, (xx + int(px)) % N
        flakes[iy, ix] = np.maximum(flakes[iy, ix], blob * (.4 + .6 * rng.random()))
    return np.clip(.5 + ground, 0, .72) * (flakes < .05) + (flakes >= .05) * np.clip(.74 + flakes * .26, 0, 1)

def fine_dark(): return ranks(noise(2.4) + noise(5) * .8 + noise(14) * .3)

def migmatite(base):
    """Flowing bands of light and dark minerals, grained like a granite (Paradiso, Himalaya, Orissa)."""
    y = np.linspace(0, 2 * np.pi, N, endpoint=False)[:, None].repeat(N, 1)
    bands = warped(np.sin(y * 5) + .7 * np.sin(y * 13 + 1.3) + .45 * np.sin(y * 29 + .4), noise(620) * 60, noise(520) * 150 + noise(170) * 34 + noise(48) * 8)
    lenses = noise(26, stretch=5, angle=.05)
    return ranks(bands * .95 + lenses * .35 + (base - .5) * 1.9 + noise(3) * .25)

def gneiss():
    """Foliated grain with eyes."""
    return ranks(noise(5, stretch=7, angle=.03) + noise(12, stretch=6, angle=.03) * .8 + noise(3) * .7 + np.clip(noise(16, stretch=2.4, angle=.03) - 1.5, 0, 3) * 1.6)

def sandstone(): return ranks(noise(2.2) * 1.0 + noise(4) * .5 + noise(240, stretch=7) * .55 + noise(60, stretch=9) * .35)

def sandstone_banded():
    bend = noise(500) * 60; bands = warped(np.sin(fbm(130, 3, stretch=11) * 3.1), bend, bend * .5)
    return ranks(bands * 1.3 + noise(2.2) * .42 + noise(26, stretch=16) * .5)

def limestone():
    """Quiet dense limestone: soft clouds, small fossil fragments, a few stylolites."""
    fragments = np.clip(np.abs(noise(9, stretch=2.6, angle=.4)) - 1.9, 0, 2) - np.clip(np.abs(noise(7, stretch=3, angle=2.2)) - 2.1, 0, 2)
    seam = np.exp(-(np.abs(warped(np.sin(np.linspace(0, 6 * np.pi, N, endpoint=False))[:, None].repeat(N, 1), noise(60) * 12, noise(24) * 9)) / .02) ** 2)
    return ranks(fbm(180, 4) * .42 + fragments * 1.3 + noise(2.4) * .22 - seam * .55)

def shell_limestone():
    """Muschelkalk: curved shell sections and pores."""
    fields = [np.exp(-(np.abs(noise(c, stretch=st, angle=an)) / .11) ** 2) * (noise(70) > .25) for c, st, an in [(20, 2.4, .15), (28, 2.2, 2.9), (15, 2.8, 1.2)]]
    return ranks(fbm(90, 4) * .55 + sum(fields) * 1.1 + noise(2.6) * .35 - np.clip(noise(6) - 1.9, 0, 2) * 2.2)

def quartzite():
    """Soft diagonal clouds with fine healed veins."""
    veins = sum(np.exp(-(np.abs(fbm(c, 4, stretch=2.6, angle=.5)) / w) ** 2) * g for c, w, g in [(260, .05, .9), (150, .035, .55)])
    return ranks(fbm(150, 5, stretch=3.4, angle=.42) + fbm(420, 2) * .5 + noise(3) * .22 - veins * 1.5)

def pegmatite():
    """Very large light crystals with dark clusters (Patagonia, Super White)."""
    index, first, second, seeds = cells(240, 34); tone = rng.random(len(seeds))[index]; dark = np.clip(fbm(120, 4) - 1.1, 0, 2)
    return ranks(tone * .8 - np.clip(1 - (second - first) / 9, 0, 1) * .25 - dark * 1.0 + fbm(60, 4) * .13)

def slate(): return ranks(noise(160, stretch=5, angle=.1) * .5 + noise(18, stretch=5, angle=.1) * .5 + noise(2.6) * .5 + noise(50, stretch=9, angle=.1) * .45)

migm = scan('Granite002A')
# name, map, width of one tile in millimetres, source
library = [
    ('granite-fine', lambda: scan('Granite002A'), 520, 'Granite002A'), ('granite-medium', lambda: scan('Granite001A'), 560, 'Granite001A'),
    ('granite-cloud', lambda: scan('Granite003A'), 700, 'Granite003A'), ('granite-dense', lambda: scan('Granite005A'), 520, 'Granite005A'),
    ('granite-blotch', lambda: scan('Granite007A'), 760, 'Granite007A'),
    ('marble-soft', lambda: scan('Marble001'), 1500, 'Marble001'), ('marble-vein', lambda: scan('Marble012'), 1700, 'Marble012'),
    ('marble-net', lambda: scan('Marble016'), 1300, 'Marble016'), ('marble-thread', lambda: scan('Marble020'), 1300, 'Marble020'),
    ('marble-patch', lambda: scan('Marble014'), 1500, 'Marble014'), ('marble-breccia', lambda: scan('Marble006'), 1300, 'Marble006'),
    ('marble-quiet', lambda: scan('Marble024'), 1500, 'Marble024'), ('stone-pore', lambda: scan('Marble026'), 1100, 'Marble026'),
    ('travertine-soft', lambda: scan('Travertine009'), 1200, 'Travertine009'), ('travertine-band', lambda: scan('Travertine004'), 1200, 'Travertine004'),
    ('travertine-fine', lambda: scan('Travertine007'), 1100, 'Travertine007'),
    ('onyx-wave', lambda: scan('Onyx001'), 1500, 'Onyx001'), ('onyx-swirl', lambda: scan('Onyx009'), 1400, 'Onyx009'), ('onyx-fine', lambda: scan('Onyx012'), 1400, 'Onyx012'),
    ('feldspar', labradorite, 620, None), ('ovoid', ovoids, 900, None), ('porphyry', porphyry, 700, None), ('galaxy', galaxy, 560, None), ('gabbro', fine_dark, 460, None),
    ('migmatite', lambda: migmatite(migm), 1500, 'Granite002A'), ('gneiss', gneiss, 900, None), ('sandstone', sandstone, 700, None), ('sandstone-band', sandstone_banded, 1100, None),
    ('limestone', limestone, 900, None), ('limestone-shell', shell_limestone, 700, None), ('quartzite', quartzite, 1600, None), ('pegmatite', pegmatite, 1800, None), ('slate', slate, 800, None),
]
manifest = {'version': '2026-12-22.1', 'structures': [], 'reliefs': [], 'grounds': [], 'lights': []}

def digest(path): data = path.read_bytes(); return {'sha256': hashlib.sha256(data).hexdigest(), 'bytes': len(data)}
def record(name): return {'source': f'https://ambientcg.com/a/{name}', 'license': 'CC0-1.0', 'licenseUrl': 'https://docs.ambientcg.com/license/'} if name else {'source': 'scripts/assets/build_stone_structures.py', 'license': 'own-work'}

folder = target / 'structure'; folder.mkdir(parents=True, exist_ok=True)
for name, make, size, source in library:
    path = folder / f'{name}.webp'; Image.fromarray((np.clip(make(), 0, 1) * 255).astype(np.uint8), 'L').save(path, quality=62, method=6)
    manifest['structures'].append({'id': name, 'path': f'/planning-materials/structure/{name}.webp', 'tileMm': size, **record(source), **digest(path)})

# ---- Surface relief -------------------------------------------------------
M = 1024
def relief_noise(cell, **kw): return noise(cell, size=M, **kw)

def flamed():
    """Heat spalls single crystals: small angular flakes on a rough ground."""
    index, a, b, seeds = cells(5200, 0, M); y, x = np.mgrid[0:M, 0:M]; tilt = rng.normal(0, 1, (len(seeds), 2)); lift = rng.random(len(seeds))
    dx = (x - seeds[index, 0] + M / 2) % M - M / 2; dy = (y - seeds[index, 1] + M / 2) % M - M / 2
    return lift[index] * .55 + (dx * tilt[index, 0] + dy * tilt[index, 1]) * .035 + relief_noise(30) * .18 + relief_noise(4) * .05

def bush_hammered():
    """Stockhammer: dense small pits from the teeth, slightly irregular."""
    step = M / 44; out = np.zeros((M, M), np.float32); y, x = np.mgrid[0:M, 0:M].astype(np.float32); seeds = []
    for i in range(44):
        for j in range(44): seeds.append(((i + .5 + rng.normal(0, .17)) * step % M, (j + .5 + rng.normal(0, .17)) * step % M))
    d, k = cKDTree(np.array(seeds), boxsize=M).query(np.stack([x, y], -1).reshape(-1, 2), workers=4); depth = (.6 + rng.random(len(seeds)) * .4)[k].reshape(M, M)
    return -depth * np.exp(-(d.reshape(M, M) / (step * .33)) ** 2) + relief_noise(5) * .07 + relief_noise(60) * .06

def sandblasted(): return relief_noise(2.4) * .35 + relief_noise(5) * .35 + relief_noise(14) * .12

def chiselled():
    """Scharriert: parallel chisel strokes, each with a slightly different depth and start."""
    lanes = 30; height = np.zeros((M, M), np.float32); step = M / lanes; y = np.arange(M)
    for lane in range(lanes):
        rows = ((y - lane * step) % M) < step; phase = ((y[rows] - lane * step) % M) / step; x = np.arange(M)
        wobble = noise(90, size=M)[lane]; cut = 1 - np.abs(phase * 2 - 1) ** 1.6; joints = np.sort(rng.random(5)) * M
        level = np.interp(x, np.concatenate([joints, joints + 3]).clip(0, M - 1)[np.argsort(np.concatenate([joints, joints + 3]).clip(0, M - 1))], rng.random(10) * .35)
        height[rows] = -(cut[:, None] * (.75 + wobble * .09 + level)[None, :])
    return gaussian_filter(height, (1, 2), mode='wrap') + relief_noise(4) * .035

def pointed():
    """Gespitzt: short directional furrows of the point chisel."""
    height = relief_noise(70) * .3
    for _ in range(620):
        cx, cy, length, angle, depth = rng.random() * M, rng.random() * M, 26 + rng.random() * 46, .75 + rng.normal(0, .16), .5 + rng.random() * .7
        k = int(length) + 14; yy, xx = np.mgrid[-k:k + 1, -k:k + 1]; u = xx * np.cos(angle) + yy * np.sin(angle); v = -xx * np.sin(angle) + yy * np.cos(angle)
        groove = depth * np.exp(-(v / 5.5) ** 2) * np.clip(1 - (u / length) ** 2, 0, 1); iy, ix = (yy + int(cy)) % M, (xx + int(cx)) % M; height[iy, ix] -= groove * .8
    return height + relief_noise(5) * .07

def cleft():
    """Spaltrau: flat layers of different height that break off along ragged edges."""
    height = np.zeros((M, M), np.float32)
    for layer in range(9):
        edge = relief_noise(230, stretch=2.2, angle=.2) + relief_noise(60, stretch=1.6, angle=.2) * .22 + relief_noise(16) * .07
        height += (.35 + rng.random() * .65) * .16 * np.clip((edge - rng.normal(0, .7)) * 11, 0, 1)
    return height + relief_noise(120, stretch=2.4, angle=.2) * .07 + relief_noise(9, stretch=2.5, angle=.2) * .022 + relief_noise(3) * .012

def rock_face():
    """Bruchrau / bossiert: broad conchoidal hollows and ridges."""
    big = sum(np.abs(relief_noise(c)) * w for c, w in [(210, 1), (95, .55), (44, .28), (18, .13)]); return -big + relief_noise(5) * .05

def leathered(): return np.maximum(relief_noise(26) * .5 + relief_noise(11) * .28, -.45) + relief_noise(3) * .02
def sawn():
    """Gesägt: faint arcs of a large blade."""
    y, x = np.mgrid[0:M, 0:M]; phase = noise(200, size=M)
    return np.sin(2 * np.pi * y / M * 46 + phase * .8) * .14 + np.sin(2 * np.pi * y / M * 17 + phase) * .1 + relief_noise(3) * .07
def honed(): return relief_noise(2) * .3

reliefs = [('flamed', flamed, 260, 1.5), ('bush-hammered', bush_hammered, 220, 1.6), ('sandblasted', sandblasted, 180, .55), ('chiselled', chiselled, 300, 2.2), ('pointed', pointed, 420, 4.5),
           ('cleft', cleft, 520, 4.5), ('rock-face', rock_face, 460, 13), ('leathered', leathered, 240, .8), ('sawn', sawn, 420, .25), ('honed', honed, 120, .05)]
folder = target / 'relief'; folder.mkdir(parents=True, exist_ok=True)
for name, make, size, depth in reliefs:
    h = make(); lo, hi = np.percentile(h, [1, 99]); h = np.clip((h - lo) / (hi - lo), -.05, 1.05) * depth; pixel = size / M
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * pixel); dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * pixel)
    normal = np.stack([-dx, dy, np.ones_like(h)], -1); normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    path = folder / f'{name}.webp'; Image.fromarray(((normal * .5 + .5) * 255).round().astype(np.uint8), 'RGB').save(path, quality=84, method=5)
    manifest['reliefs'].append({'id': name, 'path': f'/planning-materials/relief/{name}.webp', 'tileMm': size, 'depthMm': depth, **record(None), **digest(path)})

(target / 'library.json').write_text(json.dumps(manifest, indent=1) + '\n')
print(len(manifest['structures']), 'structures', sum(s['bytes'] for s in manifest['structures']) // 1000, 'kB,', len(manifest['reliefs']), 'reliefs', sum(s['bytes'] for s in manifest['reliefs']) // 1000, 'kB')
