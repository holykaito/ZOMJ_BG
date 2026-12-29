"""Ảnh lá sự kiện: tranh dọc của Toàn (tỉ lệ 5:7), tên file = tên lá sự kiện trong data/events.json (không cần đúng dấu).
Sinh assets/ui/events/<EVTxx>.webp (720×1008, q85) và thumb/<EVTxx>.webp (300×420, q82). Cắt giữa về đúng 5:7, không méo.
Sau khi chạy, thêm mã EVTxx vào EVENT_ART_IDS trong apps/client/src/assets/registry.tsx (test assets.test.ts nhắc nếu quên).
Chạy: python -I scripts/event_art.py <thư mục ảnh> [--xoa-icon-gemini]
--xoa-icon-gemini: xóa icon ngôi sao mờ của Gemini ở góc phải dưới (cần numpy). Icon là lớp trắng ~50% luôn ở một chỗ trên ảnh
1690×2368, nên trừ lớp trắng đó ra là lấy lại đúng tranh gốc. CHỈ bật khi mọi ảnh trong thư mục đều có icon, nếu không sẽ in vệt sao tối."""
import difflib, json, os, sys, unicodedata
from PIL import Image, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets/ui/events'); THUMB = os.path.join(OUT, 'thumb')
FULL, SMALL = (720, 1008), (300, 420)
ICON_AT = (1518, 2196)  # góc trái trên của gemini_icon_alpha.png trên ảnh gốc

def key(s):
    s = unicodedata.normalize('NFD', s.replace('đ', 'd').replace('Đ', 'D'))
    return ''.join(c for c in s if c.isalnum() and not unicodedata.combining(c)).lower()

def remove_gemini_icon(im):
    import numpy as np
    if im.size != (1690, 2368): sys.exit(f'--xoa-icon-gemini chỉ dùng cho ảnh 1690×2368, ảnh này là {im.size}')
    a = np.asarray(Image.open(os.path.join(ROOT, 'scripts/gemini_icon_alpha.png')), float)[..., None] / 255
    x, y = ICON_AT; box = (x, y, x + a.shape[1], y + a.shape[0])
    px = 255 - (255 - np.asarray(im.crop(box), float)) / (1 - a)
    im.paste(Image.fromarray(np.clip(px.round(), 0, 255).astype('uint8')), box)
    return im

src = sys.argv[1]; clean = '--xoa-icon-gemini' in sys.argv[2:]
events = json.load(open(os.path.join(ROOT, 'data/events.json'), encoding='utf-8'))['events']
ids = {key(e['name']): e['id'] for e in events}
done = {}
os.makedirs(THUMB, exist_ok=True)
for f in sorted(os.listdir(src)):
    name, ext = os.path.splitext(f)
    if ext.lower() not in ('.png', '.jpg', '.jpeg', '.webp'): continue
    m = difflib.get_close_matches(key(name), ids, n=1, cutoff=0.8)  # chịu được tên file gõ lệch một chữ
    if not m: print('BỎ QUA (không khớp tên lá sự kiện):', f); continue
    eid = ids[m[0]]
    if eid in done: sys.exit(f'Hai ảnh cùng khớp {eid}: {done[eid]} và {f}')
    done[eid] = f
    im = ImageOps.exif_transpose(Image.open(os.path.join(src, f))).convert('RGB')
    if clean: im = remove_gemini_icon(im)
    ImageOps.fit(im, FULL, Image.LANCZOS).save(os.path.join(OUT, eid + '.webp'), 'WEBP', quality=85, method=6)
    ImageOps.fit(im, SMALL, Image.LANCZOS).save(os.path.join(THUMB, eid + '.webp'), 'WEBP', quality=82, method=6)
    print(f, '->', eid, '' if key(name) == m[0] else '(khớp gần đúng, kiểm tra lại)')
