"""Đợt 7d: chuyển ảnh nền lãnh địa (PNG 1920x1080 của Toàn) sang WebP.
Dùng: python -I scripts/region_art.py <thư mục ảnh nguồn>
Tên file nguồn phải chứa regionId (vd binh-an-kinh.png) hoặc đổi tên trước khi chạy.
Ra: assets/regions/<id>.webp (1920x1080, q85), md/<id>.webp (960x540), thumb/<id>.webp (480x270). Không cắt vuông.
"""
import os, sys
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'regions')
IDS = ['binh-an-kinh', 'dai-giang-son', 'hac-da-son', 'song-hoang-xuyen', 'that-giac-son', 'phung-ma-chi-nguyen', 'nhat-luan-thanh', 'linh-loc-son', 'tuyet-vuc', 'minh-phu', 'cao-thien-nguyen']

def main(src: str) -> None:
    for d in ('md', 'thumb'):
        os.makedirs(os.path.join(ROOT, d), exist_ok=True)
    for f in sorted(os.listdir(src)):
        rid = next((i for i in IDS if i in f.lower()), None)
        if not rid:
            print('bỏ qua', f)
            continue
        im = Image.open(os.path.join(src, f)).convert('RGB')
        if im.size != (1920, 1080):
            im = im.resize((1920, 1080), Image.LANCZOS)
        im.save(os.path.join(ROOT, rid + '.webp'), 'WEBP', quality=85, method=4)
        im.resize((960, 540), Image.LANCZOS).save(os.path.join(ROOT, 'md', rid + '.webp'), 'WEBP', quality=82, method=4)
        im.resize((480, 270), Image.LANCZOS).save(os.path.join(ROOT, 'thumb', rid + '.webp'), 'WEBP', quality=82, method=4)
        print(f, '->', rid)

if __name__ == '__main__':
    main(sys.argv[1])
