"""Chuẩn hóa ảnh Boss: crop khoảng trống theo alpha, đưa về khung vuông 512 (đáy canh đều), WebP có nền trong suốt.
Nguồn gốc giữ ở assets/source/bosses/<BOSSxx>.png. Chạy: python3 scripts/boss_art.py"""
from PIL import Image
import os
SRC = 'assets/source/bosses'; OUT = 'assets/ui/bosses'; BOX = 512; FIT = 488; MARGIN = 14; AREA = 190000  # cân bằng diện tích nhìn thấy giữa ảnh ngang và ảnh dọc
os.makedirs(OUT, exist_ok=True)
for f in sorted(os.listdir(SRC)):
    if not f.endswith('.png'): continue
    im = Image.open(os.path.join(SRC, f)).convert('RGBA')
    bb = im.split()[3].point(lambda v: 255 if v > 12 else 0).getbbox()
    im = im.crop(bb)
    k = min(FIT / max(im.size), (AREA / (im.width * im.height)) ** 0.5)
    im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
    canvas = Image.new('RGBA', (BOX, BOX), (0, 0, 0, 0))
    canvas.paste(im, ((BOX - im.width) // 2, BOX - MARGIN - im.height), im)
    canvas.save(os.path.join(OUT, f.replace('.png', '.webp')), 'WEBP', quality=90, method=6)
    print(f, bb, '->', im.size)
