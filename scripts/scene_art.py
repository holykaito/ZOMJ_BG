"""Nền màn hình và logo của Toàn. Sinh assets/ui/scenes/<tên>.webp (1920×1080, q82) và assets/ui/logo.webp (rộng 1100, nền trong, cắt sát hình).
Chạy: python -I scripts/scene_art.py game=a.png lobby=b.png monster=c.png duel=d.png ranking=e.png logo=f.png (chỉ cần ghi ảnh muốn thay)"""
import os, sys
from PIL import Image, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets/ui/scenes')
os.makedirs(OUT, exist_ok=True)
for arg in sys.argv[1:]:
    name, src = arg.split('=', 1)
    im = ImageOps.exif_transpose(Image.open(src))
    if name == 'logo':
        im = im.convert('RGBA')
        im = im.crop(im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox())
        im.thumbnail((1100, 1100), Image.LANCZOS)
        im.save(os.path.join(ROOT, 'assets/ui/logo.webp'), 'WEBP', quality=88, method=6)
    elif name in ('game', 'lobby', 'monster', 'duel', 'ranking'):
        ImageOps.fit(im.convert('RGB'), (1920, 1080), Image.LANCZOS).save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=82, method=6)
    else:
        sys.exit(f'Tên không hợp lệ: {name}')
    print(name, im.size)
