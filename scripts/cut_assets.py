"""Tách sprite sheet trong assets/source/*.png thành WebP trong assets/ui/**.
Chạy: python3 scripts/cut_assets.py  (cần Pillow, numpy, scipy). Cắt theo bbox từng hình (thành phần liên thông alpha),
không chia lưới máy móc; bỏ viền/nhiễu alpha thấp quanh hình; giữ nguyên file gốc."""
import os, json
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'assets/source')
OUT = os.path.join(ROOT, 'assets/ui')

TILES = ['start', 'summon', 'event', 'protection', 'boss', 'healing', 'pvp', 'teleport', 'underworld', 'monster', 'treasure', 'shop']
TERR = ['binh-an-kinh', 'dai-giang-son', 'hac-da-son', 'song-hoang-xuyen', 'that-giac-son', 'phung-ma-chi-nguyen', 'nhat-luan-thanh', 'linh-loc-son', 'tuyet-vuc', 'minh-phu', 'cao-thien-nguyen']
ELEM = ['fire', 'water', 'wood', 'earth', 'metal', 'wind', 'thunder', 'ice', 'light', 'dark', 'neutral', 'multi']
ICONS = ['currency', 'victory-point', 'cards', 'battle', 'territory', 'speed', 'history', 'timer', 'settings', 'sound-on',
         'sound-off', 'zoom-in', 'zoom-out', 'fullscreen', 'help', 'back', 'next', 'close', 'confirm', 'leader']


def components(a, min_px=1500):
    lab, n = ndi.label(a > 128)
    out = []
    for i, s in enumerate(ndi.find_objects(lab)):
        m = lab[s] == i + 1
        if m.sum() >= min_px:
            out.append((s, i + 1))
    return lab, out


def crop_group(im, lab, parts):
    """Hợp các thành phần -> ảnh RGBA đã bỏ nền thừa, nằm giữa canvas vuông trong suốt."""
    y0 = min(s[0].start for s, _ in parts); y1 = max(s[0].stop for s, _ in parts)
    x0 = min(s[1].start for s, _ in parts); x1 = max(s[1].stop for s, _ in parts)
    keep = np.isin(lab, [i for _, i in parts])
    keep = ndi.binary_dilation(keep, iterations=2)  # giữ mép khử răng cưa, bỏ nhiễu xa
    arr = np.array(im)[y0:y1, x0:x1].copy()
    arr[~keep[y0:y1, x0:x1]] = 0
    return Image.fromarray(arr, 'RGBA')


def to_square(img, size, pad_ratio=0.0):
    w, h = img.size
    side = max(w, h)
    canvas = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    canvas.paste(img, ((side - w) // 2, (side - h) // 2))
    return canvas.resize((size, size), Image.LANCZOS)


def sheet(name, names, size, cols, rows=None, grouped=False):
    im = Image.open(os.path.join(SRC, name)).convert('RGBA')
    a = np.array(im)[:, :, 3]
    lab, comps = components(a, 300 if grouped else 3000)
    W, H = im.size
    items = []
    if grouped:  # UI: một icon có thể gồm nhiều mảnh -> gom theo ô lưới danh nghĩa 5x4 (chỉ để gom mảnh, ranh giới cắt vẫn theo bbox thật)
        cells = {}
        for s, i in comps:
            cx = (s[1].start + s[1].stop) / 2; cy = (s[0].start + s[0].stop) / 2
            cells.setdefault((int(cy / (H / rows)), int(cx / (W / cols))), []).append((s, i))
        for (r, c) in sorted(cells):
            items.append(cells[(r, c)])
    else:
        # sắp theo hàng (dòng) rồi cột, hàng cuối căn giữa vẫn đúng thứ tự trái -> phải
        comps.sort(key=lambda t: ((t[0][0].start + t[0][0].stop) / 2))
        per = [comps[k:k + cols] for k in range(0, len(comps), cols)]
        for row in per:
            row.sort(key=lambda t: t[0][1].start)
            items += [[c] for c in row]
    assert len(items) == len(names), (name, len(items), len(names))
    return im, lab, items


def run(name, names, folder, size, cols, rows, grouped=False):
    im, lab, items = sheet(name, names, size, cols, rows, grouped)
    out = os.path.join(OUT, folder)
    os.makedirs(out, exist_ok=True)
    rep = {}
    for n, parts in zip(names, items):
        c = crop_group(im, lab, parts)
        sq = to_square(c, size)
        sq.save(os.path.join(out, n + '.webp'), 'WEBP', quality=88, method=6)
        rep[n] = {'srcBox': [min(s[1].start for s, _ in parts), min(s[0].start for s, _ in parts), max(s[1].stop for s, _ in parts), max(s[0].stop for s, _ in parts)]}
    return rep


if __name__ == '__main__':
    rep = {
        'tiles': run('tiles.png', TILES, 'tiles', 256, 4, 3),
        'territories': run('territories.png', TERR, 'territories', 256, 4, 3),
        'elements': run('elements.png', ELEM, 'elements', 128, 4, 3),
        'icons': run('ui.png', ICONS, 'icons', 128, 5, 4, grouped=True),
    }
    json.dump(rep, open(os.path.join(OUT, 'cut-report.json'), 'w'), indent=1)
    print({k: len(v) for k, v in rep.items()})
