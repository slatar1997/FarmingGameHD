"""Rasterize original Farm Village interface art without changing world sprites."""
from hashlib import sha256
import json
from math import cos, pi, sin
from pathlib import Path

from PIL import Image, ImageDraw


def order_board(draw):
    draw.rounded_rectangle((23, 14, 92, 106), 12, fill='#633921', outline='#4c2b1d', width=4)
    draw.rounded_rectangle((17, 9, 88, 100), 12, fill='#ac6439', outline='#674123', width=4)
    draw.rounded_rectangle((25, 18, 80, 91), 6, fill='#ffe8ac', outline='#d09b59', width=3)
    draw.rounded_rectangle((35, 6, 70, 24), 5, fill='#e0ae54', outline='#785029', width=3)
    for y in (38, 56, 73):
        draw.line((34, y, 39, y+5, 47, y-4), fill='#50773a', width=5, joint='curve')
        draw.rounded_rectangle((51, y-1, 71, y+4), 2, fill='#b28251')


def chest(draw):
    draw.rounded_rectangle((11, 31, 101, 95), 12, fill='#754022', outline='#59331e', width=4)
    draw.rounded_rectangle((11, 40, 101, 85), 8, fill='#bb733f', outline='#633d24', width=4)
    draw.rounded_rectangle((12, 22, 100, 54), 11, fill='#d58f51', outline='#734626', width=4)
    draw.line((20, 31, 88, 31), fill='#f8c87e', width=4)
    draw.line((22, 73, 89, 73), fill='#9a552e', width=3)
    for x in (21, 84):
        draw.rounded_rectangle((x, 28, x+8, 89), 4, fill='#edbd63', outline='#88532d', width=2)
    draw.rounded_rectangle((44, 46, 67, 68), 4, fill='#edbd63', outline='#774b27', width=4)
    draw.ellipse((53, 53, 60, 61), fill='#794828')


def badge(draw):
    points = []
    for i in range(10):
        angle = i*pi/5 - pi/2
        radius = 47 if i % 2 == 0 else 24
        points.append((56+cos(angle)*radius, 55+sin(angle)*radius))
    draw.polygon([(x+1, y+6) for x, y in points], fill='#a86228', outline='#653d21', width=4)
    draw.polygon(points, fill='#f8cd62', outline='#875028', width=4)
    draw.line((points[0], points[9], points[8]), fill='#fff0a7', width=4, joint='curve')
    draw.line((54, 41, 53, 65), fill='#ffe895', width=5)


def coin(draw):
    draw.ellipse((15, 20, 101, 105), fill='#a5692a', outline='#774b27', width=4)
    draw.ellipse((10, 9, 96, 95), fill='#d59337', outline='#815222', width=4)
    draw.ellipse((18, 17, 88, 87), fill='#f6c858', outline='#ffeba2', width=4)
    draw.line((36, 36, 69, 36), fill='#ffeda7', width=4)
    draw.line((38, 71, 43, 47, 53, 56, 64, 46, 71, 71, 38, 71), fill='#9a632c', width=4, joint='curve')


def hammer(draw):
    draw.line((33, 91, 68, 44), fill='#734a2b', width=24)
    draw.line((34, 87, 68, 42), fill='#ca8c4b', width=14)
    draw.rounded_rectangle((26, 22, 90, 44), 6, fill='#5d766e', outline='#374e45', width=4)
    draw.rounded_rectangle((20, 13, 90, 39), 6, fill='#a1b6a3', outline='#4b6358', width=4)
    draw.line((29, 21, 80, 21), fill='#d8e8cb', width=4)


def stacked_wood(draw):
    for x, y, length in ((11, 45, 62), (35, 37, 52), (21, 24, 60)):
        draw.rounded_rectangle((x, y, x+length, y+29), 11, fill='#986039', outline='#674127', width=3)
        draw.line((x+12, y+6, x+length-9, y+6), fill='#cf9860', width=4)
        draw.ellipse((x+length-23, y, x+length+2, y+29), fill='#efbd7c', outline='#7b5334', width=3)
        draw.arc((x+length-17, y+6, x+length-4, y+23), 35, 320, fill='#b78450', width=2)


def axe(draw):
    draw.line((34, 95, 69, 29), fill='#6d4527', width=17)
    draw.line((34, 93, 66, 31), fill='#ca9657', width=10)
    draw.polygon(((54, 26), (75, 35), (91, 37), (97, 17), (87, 12), (67, 17)), fill='#9db7b3', outline='#4b625b', width=4)
    draw.line((86, 16, 93, 20, 89, 32), fill='#e2f3df', width=3)


def ui_art(assets):
    records = {}
    for icon, paint in (('ui-orders', order_board), ('ui-menu', chest), ('ui-missions', badge),
                        ('ui-coin', coin), ('ui-build', hammer), ('wood', stacked_wood), ('ui-axe', axe)):
        image = Image.new('RGBA', (112, 112))
        paint(ImageDraw.Draw(image))
        path = assets / (icon+'.png')
        image.resize((80, 80), Image.Resampling.LANCZOS).save(path, optimize=True)
        records[icon] = {
            "path": "/assets/"+path.name, "width": 80, "height": 80, "anchor": [40, 40],
            "footprint": 1, "author": "Farm Village project", "license": "CC0-1.0",
            "source": "tools/farm_ui_art.py", "sha256": sha256(path.read_bytes()).hexdigest(),
        }
    return records


if __name__ == '__main__':
    assets = Path(__file__).resolve().parents[1] / 'public' / 'assets'
    manifest_path = assets / 'assets-manifest.json'
    manifest = json.loads(manifest_path.read_text())
    manifest.update(ui_art(assets))
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2)+"\n")
