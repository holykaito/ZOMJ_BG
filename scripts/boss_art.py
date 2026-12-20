"""Ảnh Boss (đợt 7f): tranh dọc của Toàn (~1000×1400, tỉ lệ 5:7), tên file = tên Boss.
Sinh assets/ui/bosses/<BOSSxx>.webp (720×1008, q85) cho màn lớn và thumb/<BOSSxx>.webp (300×420, q82) cho ô/chỗ nhỏ.
Ảnh được cắt giữa về đúng 5:7 rồi thu nhỏ (không méo). Khớp tên theo data/bosses.json, bỏ dấu + so gần đúng.
Chạy: python -I scripts/boss_art.py <thư mục PNG>"""
import difflib, json, os, sys, unicodedata
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets/ui/bosses'); THUMB = os.path.join(OUT, 'thumb')
FULL, SMALL = (720, 1008), (300, 420)

def key(s):
    s = unicodedata.normalize('NFD', s.replace('đ', 'd').replace('Đ', 'D'))
    return ''.join(c for c in s if c.isalnum() and not unicodedata.combining(c)).lower()

def crop57(im):
    w, h = im.size; tw = min(w, round(h * 5 / 7)); th = min(h, round(tw * 7 / 5))
    l, t = (w - tw) // 2, (h - th) // 2
    return im.crop((l, t, l + tw, t + th))

src = sys.argv[1]
bosses = json.load(open(os.path.join(ROOT, 'data/bosses.json'), encoding='utf-8'))['bosses']
names = {key(b['name']): b['id'] for b in bosses}
os.makedirs(THUMB, exist_ok=True)
for f in sorted(os.listdir(src)):
    if not f.lower().endswith('.png'): continue
    m = difflib.get_close_matches(key(os.path.splitext(f)[0]), names, n=1, cutoff=0.6)
    if not m: print('BỎ QUA (không khớp tên Boss):', f); continue
    bid = names[m[0]]
    im = crop57(Image.open(os.path.join(src, f)).convert('RGB'))
    im.resize(FULL, Image.LANCZOS).save(os.path.join(OUT, bid + '.webp'), 'WEBP', quality=85, method=6)
    im.resize(SMALL, Image.LANCZOS).save(os.path.join(THUMB, bid + '.webp'), 'WEBP', quality=82, method=6)
    print(f, '->', bid)
