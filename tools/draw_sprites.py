"""Rasterize the original Farm Village sprite set with Pillow."""
from hashlib import sha256
import json
from pathlib import Path
from random import Random

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "public" / "assets"
ASSETS.mkdir(parents=True, exist_ok=True)
manifest = {}
S = 3

def sprite(width, height):
    image = Image.new("RGBA", (width * S, height * S))
    draw = ImageDraw.Draw(image)

    def polygon(points, color):
        draw.polygon([(round(x*S), round(y*S)) for x, y in points], fill=color)

    def oval(bounds, color):
        draw.ellipse(tuple(round(value*S) for value in bounds), fill=color)

    def line(points, color, width=1):
        draw.line([(round(x*S), round(y*S)) for x, y in points], fill=color, width=width*S)

    return image, polygon, oval, line

def save(name, image, anchor, footprint=1):
    image = image.resize((image.width//S, image.height//S), Image.Resampling.LANCZOS)
    file = ASSETS / f"{name}.png"
    image.save(file, optimize=True)
    manifest[name] = dict(path=f"/assets/{file.name}", width=image.width, height=image.height,
                          anchor=anchor, footprint=footprint, author="Farm Village project",
                          license="CC0-1.0", source="tools/draw_sprites.py",
                          sha256=sha256(file.read_bytes()).hexdigest())

for i, color in enumerate(("#93bf72", "#8fba6c", "#99c478", "#90bd73", "#a8ad86", "#dab989")):
    image, p, o, line = sprite(96, 48)
    p([(48,0),(96,24),(48,48),(0,24)], color)
    rng = Random(i)
    for n in range(26):
        x, y = rng.randrange(9,88), rng.randrange(6,43)
        if abs(x-48)/48 + abs(y-24)/24 < .87:
            o((x,y,x+2,y+1), ("#c3d495","#739d62","#bfd594")[n%3] if i<5 else "#c4a473")
    save(f"grass-{i}", image, [48,24])

image, p, o, line = sprite(96, 48)
p([(48,0),(96,24),(48,48),(0,24)], "#a46d41")
p([(48,2),(91,24),(48,44),(5,24)], "#c2935c")
for x in (18,29,40,51,62):
    p([(x,20),(x+4,18),(x+25,29),(x+21,31)], "#a47248")
    line([(x+1,19),(x+22,30)],"#dcaf72")
save("soil",image,[48,24])

def building(name, wall, shade, roof, ridge, detail, depth=2):
    image,p,o,line=sprite(192,160)
    o((25,110,175,149),(68,91,51,55))
    p([(96,77),(172,115),(96,153),(20,115)],"#d6bf87")
    p([(96,77),(171,114),(96,151),(21,114)],"#b7a071")
    p([(36,75),(96,105),(96,142),(36,112)],wall)
    p([(96,105),(154,76),(154,113),(96,142)],shade)
    for offset in (4,11,18,25):
        line([(40,76+offset),(95,103+offset)],"#ddbe90")
    p([(44,89),(61,98),(61,124),(44,115)],"#6d4c3c")
    p([(46,92),(58,98),(58,120),(46,114)],"#875b43")
    o((54,108,57,111),"#e6be65")
    p([(71,101),(86,109),(86,121),(71,114)],"#fff1c9")
    p([(73,104),(84,109),(84,118),(73,113)],"#6f9b9d")
    line([(78,107),(78,116)],"#e6d3a7")
    p([(106,106),(128,95),(128,107),(106,118)],"#f6d8a2")
    p([(109,107),(125,99),(125,106),(109,115)],"#728e8b")
    p([(30,76),(92,105),(109,77),(45,45)],roof)
    p([(45,45),(110,15),(174,47),(109,77)],ridge)
    p([(109,77),(174,47),(155,78),(92,108)],roof)
    p([(30,76),(92,105),(92,109),(30,80)],"#694638")
    p([(92,105),(155,75),(155,79),(92,111)],"#694638")
    for offset in (8,16,24):
        line([(47-offset*.47,46+offset),(109-offset*.47,77+offset)],roof if offset==8 else ridge)
    if detail=="chimney":
        p([(138,37),(148,32),(148,56),(138,61)],"#8d6357")
        p([(132,33),(142,28),(149,32),(139,37)],"#e4a385")
        p([(132,33),(139,37),(139,61),(132,57)],"#b77e65")
    if detail=="wheel":
        o((117,98,146,127),"#604c3a")
        o((121,101,143,124),"#a8784f")
        line([(131,100),(133,123)],"#e0c18c",2)
        line([(122,117),(141,107)],"#e0c18c",2)
    if detail=="crate":
        p([(143,116),(155,110),(165,115),(152,122)],"#e1ae65")
        p([(143,116),(152,122),(152,132),(143,126)],"#b18048")
        p([(152,122),(165,115),(165,126),(152,132)],"#916541")
    save(name,image,[96,144],depth)

building("house","#dfc399","#b59064","#a35241","#cc7356","chimney")
building("warehouse","#d1be9e","#9d8269","#647b69","#86a18b","crate")
building("coop","#e6bc7a","#b68d56","#8c5e43","#b98652","crate")
building("mill","#ebca9b","#b78d69","#796c83","#9b8aa0","wheel")
building("bakery","#edc897","#cd995c","#b2774e","#dca275","chimney")

crops = {"wheat":"#e7be59","corn":"#f2c953","carrot":"#f3964d"}
for name, color in crops.items():
    for stage in range(3):
        image,p,o,line=sprite(96,77)
        for x,y in [(38,57),(49,61),(59,54),(48,47),(28,52)]:
            o((x-6,y-2,x+6,y+2),(58,67,43,72))
            h=8+stage*7
            line([(x,y),(x+1,y-h)],"#517b47",2)
            p([(x,y-6),(x-8,y-h+4),(x-2,y-h+6),(x+1,y-3)],"#73a45b")
            p([(x,y-8),(x+8,y-h+1),(x+5,y-h+7)],"#a5bc68")
            if stage==2:
                if name=="carrot":
                    p([(x-5,y-7),(x+4,y-7),(x,y+1)], color)
                else:
                    o((x-4,y-h-5,x+4,y-h+6), color)
                    line([(x-1,y-h-4),(x-1,y-h+2)],"#ffe199")
        save(f"{name}-{stage}",image,[48,57])

for frame in range(3):
    image,p,o,line=sprite(56,55)
    o((9,40,48,49),(52,68,44,65))
    o((10,25,40,45),"#d4b88f")
    o((9,23,41,42),"#f7e4bb")
    p([(10,31),(5,23),(13,25),(19,30)],"#f7e4bb")
    o((27,14+frame*2,45,33+frame*2),"#fff0cf")
    p([(43,23+frame*2),(50,26+frame*2),(42,29+frame*2)],"#dda651")
    o((38,21+frame*2,40,24+frame*2),"#4a3930")
    o((32,12+frame*2,37,17+frame*2),"#cd7259")
    o((20,28,34,39),"#e6cca2")
    line([(24,42),(23,47),(19,47)],"#b48555",2)
    line([(33,41),(34,46),(38,46)],"#b48555",2)
    save(f"chicken-{frame}",image,[28,46])

for name, color in [("egg","#fff0cf"),("sack","#c09159"),("bread","#d7a15a"),("tree","#619651"),("pine","#4d7d52"),("flower","#eaa781")]:
    image,p,o,line=sprite(96,104)
    o((25,80,76,95),(55,78,45,70))
    if name in ("tree","pine"):
        p([(44,62),(52,59),(53,88),(44,89)],"#8c674b")
        if name=="tree":
            o((15,19,79,71),"#507d4d")
            o((18,17,75,64),color)
            o((26,12,62,51),"#79a85d")
            o((31,22,42,30),"#91b76c")
        else:
            for y in (61,44,28):
                p([(48,y-20),(77,y+13),(48,y+24),(20,y+11)],color)
                p([(48,y-20),(48,y+24),(20,y+11)],"#719c5c")
    elif name=="flower":
        for x,y in [(33,81),(48,75),(59,83)]:
            line([(x,y+8),(x,y-5)],"#638d4e",2)
            o((x-5,y-9,x+5,y+1), color)
            o((x-2,y-6,x+2,y-2),"#ffe1ae")
    elif name=="egg":
        o((31,42,65,88),"#c6ad80"); o((32,40,63,84),color); o((39,48,49,61),"#fff7e2")
    elif name=="sack":
        o((24,50,71,87),color)
        p([(36,60),(31,43),(65,43),(60,60)],"#e0b67b")
        line([(36,55),(60,55)],"#875c3d",3)
        line([(46,68),(52,76)],"#f4d090",3)
    else:
        o((21,48,78,86),"#a77546"); o((21,44,77,80),color)
        for x in (36,49,62):
            line([(x-4,53),(x+1,62)],"#ffe0a6",3)
    save(name,image,[48,85])

(ASSETS / "assets-manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
