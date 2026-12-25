"""Cắt bảng 21 icon hiệu ứng sự kiện của Toàn (lưới 7×3, nền trong) thành assets/ui/status/<statusKey>.webp (176×176).
Chạy: python -I scripts/status_icons.py <ảnh.png>"""
import os, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets/ui/status')
# Thứ tự trên ảnh, từ trái sang phải, trên xuống dưới
KEYS = [
    'WAIVE_TOLL', 'TERRITORY_DISCOUNT', 'MERCHANT_DISCOUNT', 'VAULT_NEXT_RATE', 'BLOCK_TERRITORY_TOLL', 'BLOCK_TERRITORY_UPGRADE', 'NEXT_BATTLE_EVENT_BUFF',
    'NEXT_BATTLE_EVENT_WEAKEN', 'NEXT_BATTLE_EVENT_CURSE', 'NEXT_BATTLE_LOSS_DRAW', 'NEXT_BATTLE_SKILL_LOCK', 'DISABLE_REGION_BONUS', 'DISABLE_GUARD_COMBAT_BONUS', 'NEXT_GARRISON_SUPPRESSION',
    'SKIP_MOVE', 'EVENT_CARD_LOCK', 'BLOCK_ROLL_SKILLS', 'BLOCK_DIRECT_PVP', 'PVP_BOUNTY', 'FUSION_REDUCED_MATERIALS', 'SUMMON_EXTRA_CHOICE',
]
im = Image.open(sys.argv[1]).convert('RGBA')
# Tâm cột/hàng và nửa cạnh ô, đo trên ảnh 1152×864
k = im.width / 1152
os.makedirs(OUT, exist_ok=True)
for i, key in enumerate(KEYS):
    cx, cy = 89.5 + 162.1 * (i % 7), 173 + 267.7 * (i // 7)
    cell = Image.new('RGBA', (round(192 * k), round(192 * k)))
    # chỉ lấy trong ô của nó (±80 ngang) để không dính icon bên cạnh
    part = im.crop((round((cx - 80) * k), round((cy - 96) * k), round((cx + 80) * k), round((cy + 96) * k)))
    cell.paste(part, (round(16 * k), 0))
    cell.resize((176, 176), Image.LANCZOS).save(os.path.join(OUT, key + '.webp'), 'WEBP', quality=90, method=6)
