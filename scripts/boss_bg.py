"""Ảnh nền giao tranh từng Boss (đợt 7g): ảnh ngang của Toàn (1920×1080), tên file chứa tên Boss (có/không dấu, có thể có số thứ tự đầu).
Sinh assets/ui/bosses/bg/<BOSSxx>.webp 1600×900 (cắt giữa về 16:9, q82). Khớp TÊN với data/bosses.json (không theo số thứ tự).
Chạy: python -I scripts/boss_bg.py <thư mục PNG>"""
import difflib, json, os, re, sys, unicodedata
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets/ui/bosses/bg'); SIZE = (1600, 900)

def key(s):
    s = unicodedata.normalize('NFD', s.replace('đ', 'd').replace('Đ', 'D'))
    return ''.join(c for c in s if c.isalpha() and not unicodedata.combining(c)).lower()

bosses = json.load(open(os.path.join(ROOT, 'data/bosses.json'), encoding='utf-8'))['bosses']
names = {key(b['name']): b['id'] for b in bosses}
os.makedirs(OUT, exist_ok=True)
for f in sorted(os.listdir(sys.argv[1])):
    if not f.lower().endswith('.png'): continue
    m = difflib.get_close_matches(key(re.sub(r'^\d+[_ -]*', '', os.path.splitext(f)[0])), names, n=1, cutoff=0.6)
    if not m: print('BỎ QUA:', f); continue
    im = Image.open(os.path.join(sys.argv[1], f)).convert('RGB')
    w, h = im.size; tw = min(w, round(h * 16 / 9)); th = min(h, round(tw * 9 / 16))
    im = im.crop(((w - tw) // 2, (h - th) // 2, (w + tw) // 2, (h + th) // 2)).resize(SIZE, Image.LANCZOS)
    im.save(os.path.join(OUT, names[m[0]] + '.webp'), 'WEBP', quality=82, method=6)
    print(f, '->', names[m[0]])
