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
catalogue = json.loads((ROOT / "src/data/catalogue.json").read_text())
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

crops = {row["id"]: row["color"] for row in catalogue["crops"]}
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
                if name in ("carrot","potato","peanut","garlic","onion"):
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

def stable_color(id):
    choices = ["#db9f65","#b9a78b","#c47a61","#93a876","#cdb56b","#9d8792","#91a3a4","#ce947f"]
    return choices[sum(ord(c)*(i+1) for i,c in enumerate(id)) % len(choices)]

for row in catalogue["buildings"]:
    name = row["sprite"]
    if name in manifest:
        continue
    if row["kind"] in {"machine","shelter","pet_shelter"}:
        size = row["size"]
        building(name,"#e7c69b","#b88e6e","#836f60",stable_color(name),
                 "wheel" if "mill" in name or "press" in name else "chimney" if row["kind"]=="machine" else "crate", size)
        continue
    image,p,o,line=sprite(96,104)
    o((17,77,79,96),(55,78,45,70))
    cr=stable_color(name)
    if row["kind"]=="orchard" or name.startswith(("tree","shrub","hedge","rose","tulip","orchid","planter")):
        p([(44,58),(52,61),(54,87),(46,90)],"#876046")
        o((18,30,79,79),"#60884e")
        o((23,23,72,72),"#7fa360")
        o((31,21,62,59),"#99b56f")
        for x,y in [(36,45),(62,48),(51,61)]:
            o((x-4,y-4,x+4,y+4),cr)
    elif name.startswith(("path","pond","stepping","gravel","brick","boardwalk")):
        p([(48,60),(82,78),(48,95),(14,78)],"#bdad7a")
        p([(48,62),(77,78),(48,92),(19,78)],"#81b6b0" if "pond" in name else cr)
        for x,y in [(36,77),(49,82),(58,75)]:
            line([(x-3,y),(x+3,y)],"#e4d6ab")
    elif name.startswith(("fence","gate","trellis","arch","rail","picket","stone_wall","hedge_gate")):
        for x,y in [(24,74),(47,85),(70,73)]:
            p([(x,y),(x+4,y-3),(x+7,y),(x+7,y-26),(x+4,y-31),(x,y-28)],"#ac7c54")
            line([(x+4,y-27),(x+4,y-4)],"#d3ac7d")
        for offset in (12,22):
            line([(27,74-offset),(50,85-offset),(74,73-offset)],cr,4)
    elif name.startswith(("lamp","sign","scarecrow","windmill","weaving","flag")):
        line([(48,89),(48,46)],"#846044",4)
        if "windmill" in name:
            p([(37,88),(61,88),(56,58),(42,58)],"#d0a875")
            for a,b in [((48,57),(65,38)),((48,57),(30,38)),((48,57),(65,74)),((48,57),(30,74))]:
                line([a,b],cr,4)
        elif "scarecrow" in name:
            line([(28,59),(69,58)],cr,6); o((40,37,57,54),"#dfae64"); line([(37,39),(61,39)],"#806045",3)
        else:
            p([(36,48),(48,39),(61,45),(62,59),(48,66),(36,60)],cr)
            line([(48,43),(48,62)],"#f5dfab")
    elif name.startswith(("bench","chair","stool","picnic","seat","swing","table")):
        line([(27,78),(27,88)],"#7f5b44",3); line([(66,78),(66,90)],"#7f5b44",3)
        p([(25,72),(43,62),(73,77),(55,87)],cr)
        line([(25,68),(55,83),(69,76)],"#dcbd8e",3)
    elif name.startswith(("well","barrel","watering","fountain","birdbath","planter_pot")):
        p([(30,65),(64,65),(65,85),(48,91),(32,85)],cr)
        o((30,58,65,75),"#f1cf92");o((35,62,60,72),"#7ca49e")
        if "well" in name:
            line([(32,69),(32,47),(62,47),(62,69)],"#916748",3)
            p([(26,48),(47,34),(70,48),(48,57)],"#b57e5d")
    elif "stone" in name:
        p([(24,84),(32,65),(52,60),(72,74),(64,88),(43,92)],"#888d80")
        p([(32,65),(52,60),(64,72),(47,80)],"#a6aa97")
    else:
        p([(26,64),(50,52),(72,65),(48,78)],cr)
        p([(26,64),(48,78),(48,92),(26,80)],"#a7754e")
        p([(48,78),(72,65),(72,80),(48,92)],"#8b654d")
        for d in (4,10):
            line([(28,65+d),(47,77+d),(70,66+d)],"#d2a777")
        if name.startswith(("cart","wagon")):
            o((26,77,41,93),"#756253");o((53,78,68,94),"#756253")
    save(name,image,[48,85])

creatures = [row["id"] for row in catalogue["animals"]] + [row["id"] for row in catalogue.get("pets",[])]
for name in creatures:
    if name=="chicken":
        continue
    body={"cow":"#f5e6cb","sheep":"#e9dfbe","bee":"#efbe56","duck":"#f2deaa","goat":"#d0b291","alpaca":"#dcb690","silkworm":"#d5ddab",
          "dog":"#ba966e","cat":"#c9a188","rabbit":"#ddd1b9","horse":"#b17c64"}[name]
    for frame in range(3):
        image,p,o,line=sprite(74,66)
        o((7,48,67,59),(54,72,43,60))
        legs = name not in ("bee","silkworm")
        if legs:
            for x,y in [(22,48),(32,49),(48,47),(56,46)]:
                line([(x,y-7),(x+frame%2,y+7)],"#83654e",3)
        if name in ("bee","silkworm"):
            for i in range(4):
                o((13+i*8,29+i%2*3,40+i*8,51+i%2*3),body if i%2==0 or name=="silkworm" else "#947249")
            if name=="bee":
                o((21,20+frame,42,34+frame),"#ebe5cf");o((39,19+frame,56,33+frame),"#f1ead6")
        else:
            o((13,27,57,51),body)
            if name=="cow":
                o((20,28,34,42),"#8d7466");o((43,39,53,50),"#8d7466")
            if name in ("sheep","alpaca"):
                for x,y in [(21,29),(32,25),(42,28),(27,37),(41,38)]:
                    o((x-8,y-7,x+8,y+6),body)
            if name in ("horse","dog","cat","cow"):
                line([(15,33),(10,28),(9,22-frame)],"#8f6b56",3)
        hx,hy=(51,23+frame) if name in ("horse","alpaca","goat") else (53,31+frame)
        if name not in ("silkworm","bee"):
            o((hx-10,hy-12,hx+10,hy+12),body)
            if name=="rabbit":
                o((hx-9,hy-24,hx-3,hy-4),body);o((hx,hy-26,hx+6,hy-6),body)
            elif name in ("cow","goat"):
                p([(hx-8,hy-5),(hx-11,hy-17),(hx-3,hy-8)],"#8b7661")
                p([(hx+5,hy-6),(hx+11,hy-17),(hx+11,hy-5)],"#8b7661")
            else:
                p([(hx-9,hy-6),(hx-9,hy-17),(hx-1,hy-8)],body)
            if name=="duck":
                o((hx+4,hy+1,hx+15,hy+7),"#dda457")
            else:
                o((hx+3,hy+2,hx+13,hy+9),"#b99883")
        o((hx+3,hy-3,hx+5,hy-1),"#433c32")
        save(f"{name}-{frame}",image,[37,54])

fruits = {
    "apple": ("#d96b52","#ef9e77"), "orange": ("#edaa56","#f8c578"),
    "pear": ("#9bb264","#c3d28a"), "peach": ("#e69f84","#f7c4a0"),
    "cherry": ("#bb5d63","#e8898a"), "mango": ("#dfaa54","#efd486"),
    "coconut": ("#9f795c","#d6b398"), "lemon": ("#e6c65f","#f4e18f"),
}
for row in catalogue["goods"]:
    name=row["sprite"]
    if name in manifest:
        continue
    image,p,o,line=sprite(80,80)
    o((14,62,66,73),(55,70,47,50))
    color=stable_color(name)
    if name in fruits:
        skin,light=fruits[name]
        if name=="cherry":
            o((21,43,44,65),skin);o((39,46,62,69),skin)
            line([(32,46),(42,29),(52,49)],"#6f804e",2)
            o((25,47,31,52),light);o((43,50,49,55),light)
        elif name=="pear":
            o((24,37,56,68),skin);o((31,28,49,52),skin)
            line([(40,30),(43,22)],"#8d6747",2)
            o((31,43,42,58),light)
        else:
            o((19,32,61,69),skin)
            o((23,36,55,61),light)
            o((29,39,53,63),skin)
            line([(41,34),(44,26)],"#86674a",2)
            p([(42,31),(51,23),(56,24),(51,31)],"#77975d")
    elif any(word in name for word in ("jam","juice","syrup","milk","tea","coffee","cream","yogurt","oil","preserve","sauce","honey")):
        p([(25,33),(34,22),(50,22),(57,33),(57,64),(24,64)],color)
        o((24,56,57,68),color)
        p([(28,20),(54,20),(54,28),(28,28)],"#ad815d")
        p([(27,43),(54,43),(54,55),(27,55)],"#f7e3b7")
        line([(29,35),(29,41)],"#ffe4b6",2)
    elif any(word in name for word in ("feed","sugar","flour","rice","cotton","silk","yarn","wool","fiber","cloth")):
        o((19,38,61,68),color)
        p([(26,43),(23,30),(58,30),(53,44)],color)
        line([(26,41),(54,41)],"#967454",3)
        for x in (32,39,46):
            line([(x,49),(x,60)],"#f5dba8")
    else:
        o((18,47,63,69),"#a77750")
        o((19,38,62,63),color)
        for x in (30,41,52):
            o((x-2,46,x+2,50),"#f8d9a1")
        line([(23,57),(55,57)],"#ebc18b")
    save(name,image,[40,67])

image,p,o,line=sprite(34,36)
o((3,7,32,34),(63,79,49,110))
o((2,3,31,31),"#886c45")
o((3,2,30,29),"#f6d37a")
o((5,4,28,27),"#ffe19d")
line([(9,15),(14,20),(23,11)],"#496950",3)
save("ready",image,[17,18])

(ASSETS / "assets-manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")

# Pack scene sprites into one sheet. Product thumbnails stay available separately.
scene_ids = {row["sprite"] for row in catalogue["buildings"]}
scene_ids.update(f"{crop['id']}-{frame}" for crop in catalogue["crops"] for frame in range(3))
scene_ids.update(f"{creature}-{frame}" for creature in creatures for frame in range(3))
scene_ids.update(["tree","pine","flower","ready",*(f"grass-{i}" for i in range(6))])
atlas_size = 2048
pad = 2
atlas = Image.new("RGBA",(atlas_size,atlas_size))
frames = {}
x = y = shelf = 0
for name in sorted(scene_ids,key=lambda name:(-manifest[name]["height"],name)):
    entry = manifest[name]
    with Image.open(ASSETS / f"{name}.png") as source:
        image = source.convert("RGBA")
    w,h = image.size
    if x+w+pad*2>atlas_size:
        x=0
        y+=shelf
        shelf=0
    if y+h+pad*2>atlas_size:
        raise ValueError("Scene sprites exceed the atlas size")
    ax,ay=x+pad,y+pad
    atlas.paste(image,(ax,ay))
    edges=[
        ((0,0,w,1),(ax,y),(w,pad)),
        ((0,h-1,w,h),(ax,ay+h),(w,pad)),
        ((0,0,1,h),(x,ay),(pad,h)),
        ((w-1,0,w,h),(ax+w,ay),(pad,h)),
    ]
    for bounds,position,size in edges:
        atlas.paste(image.crop(bounds).resize(size,Image.Resampling.NEAREST),position)
    frames[name]={"x":ax,"y":ay,"w":w,"h":h,"anchor":entry["anchor"]}
    x+=w+pad*2
    shelf=max(shelf,h+pad*2)
atlas.save(ASSETS / "scene-atlas.png",optimize=True)
(ASSETS / "scene-atlas.json").write_text(json.dumps({"size":atlas_size,"frames":frames},separators=(",",":"))+"\n")
