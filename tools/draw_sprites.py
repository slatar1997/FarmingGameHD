"""Rasterize the original Farm Village sprite set with Pillow."""
from hashlib import sha256
from math import cos, pi, sin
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

def structure(row):
    name = row["sprite"]
    image,p,o,line = sprite(192,160)

    def pt(x,y,z=0):
        return (96+x-y,144+(x+y)/2-z)

    def poly(points,color):
        p([pt(*point) for point in points],color)

    def rail(a,b,color,width=2):
        line([pt(*a),pt(*b)],color,width)

    def block(x,y,w,d,h,wall,side,top,z=0):
        X,Y=x+w,y+d
        poly([(x,Y,z),(X,Y,z),(X,Y,z+h),(x,Y,z+h)],wall)
        poly([(X,y,z),(X,Y,z),(X,Y,z+h),(X,y,z+h)],side)
        poly([(x,y,z+h),(X,y,z+h),(X,Y,z+h),(x,Y,z+h)],top)

    def gable(x,y,w,d,z,h,front,side):
        X,Y=x+w,y+d
        mid=x+w/2
        poly([(x,Y,z),(X,Y,z),(mid,Y,z+h)],front)
        poly([(mid,y,z+h),(X,y,z),(X,Y,z),(mid,Y,z+h)],side)
        poly([(x,y,z),(mid,y,z+h),(mid,Y,z+h),(x,Y,z)],front)
        rail((mid,y,z+h),(mid,Y,z+h),"#f6deaa",2)
        rail((X,y,z),(X,Y,z),"#634b49",2)

    def front(x,y,w,h,z,color):
        poly([(x,y,z),(x+w,y,z),(x+w,y,z+h),(x,y,z+h)],color)

    def tank(x,y,w,h,color,highlight,foot=0):
        sx,sy=pt(x,y,foot)
        o((sx-w/2,sy-7,sx+w/2,sy+7),"#666d54")
        p([(sx-w/2,sy),(sx+w/2,sy),(sx+w/2,sy-h),(sx-w/2,sy-h)],color)
        o((sx-w/2,sy-7,sx+w/2,sy+4),color)
        o((sx-w/2,sy-h-7,sx+w/2,sy-h+5),highlight)
        line([(sx-w*.26,sy-3),(sx-w*.26,sy-h+4)],highlight,2)

    def awning(x,y,w,z,first,second):
        for i in range(6):
            a=x+i*w/6
            b=a+w/6
            color=first if i%2==0 else second
            poly([(a,y,z),(b,y,z),(b,y+12,z-9),(a,y+12,z-9)],color)
            rail((a,y+12,z-9),(b,y+12,z-9),color,3)

    def fence(a,b,color):
        x,y=a
        X,Y=b
        for z in (5,12):
            rail((x,y,z),(X,Y,z),color,3)
        for i in range(4):
            u,v=x+(X-x)*i/3,y+(Y-y)*i/3
            rail((u,v,0),(u,v,17),"#9c704e",4)
            rail((u,v,16),(u,v,17),"#e4be88",3)

    def window(x,y,z,width=15,shutter="#63949b"):
        front(x-2,y,width+4,17,z-2,"#fff0c8")
        front(x,y,width,13,z,shutter)
        rail((x+width/2,y,z),(x+width/2,y,z+13),"#fff1cb",2)
        rail((x,y,z+6),(x+width,y,z+6),"#fff1cb",2)

    poly([(-80,-79,0),(10,-79,0),(10,10,0),(-80,10,0)],"#62724f")
    poly([(-77,-77,2),(7,-77,2),(7,7,2),(-77,7,2)],"#bda071")

    if row["kind"] in {"shelter","pet_shelter"}:
        grounds={
            "coop":("#dfbe79","#9e543f"),"cow_pen":("#92ae6a","#669c9e"),
            "sheep_pen":("#a2b575","#8275a6"),"hive":("#d5bb6c","#bd823a"),
            "duck_shelter":("#aab779","#6d9da3"),"goat_shelter":("#cbb987","#a8794f"),
            "alpaca_shelter":("#a4b581","#947c66"),"silkworm_shelter":("#b0b985","#73996b"),
            "pet_shelter":("#c6b181","#ba7155"),
        }
        grass,roof=grounds[name]
        poly([(-74,-73,3),(4,-73,3),(4,4,3),(-74,4,3)],grass)
        fence((-70,-70),(5,-70),"#e9cd95")
        fence((-70,-70),(-70,5),"#e9cd95")
        if name=="hive":
            for x in (-61,-38):
                block(x,-66,16,15,18,"#d8a653","#ab723f","#efc978")
                block(x-2,-68,20,19,4,"#c59247","#ab723f","#f5d174",18)
                front(x+4,-50,8,3,8,"#795c3c")
        elif name=="silkworm_shelter":
            for y in (-62,-44,-26):
                block(-63,y,12,12,7,"#a98b55","#806e43","#71975b")
                for x in (-62,-57,-52):
                    rail((x,y+2,8),(x+2,y+10,8),"#d4db8c",2)
        else:
            depth=24 if name in {"cow_pen","alpaca_shelter"} else 20
            block(-67,-65,30,depth,23,"#e8cf9b","#aa8664","#d3b77e")
            gable(-69,-68,34,depth+5,23,13,"#d5a47c",roof)
            front(-59,-65+depth,13,15,0,"#78624b")
            if name=="coop":
                rail((-57,-45,9),(-48,-25,0),"#936c48",5)
                for y in (-41,-36,-31):
                    rail((-57,y,4),(-47,y,4),"#e6c58c",2)
            if name=="duck_shelter":
                sx,sy=pt(-42,-25)
                o((sx-20,sy-9,sx+24,sy+12),"#79aeb0")
                line([(sx-9,sy),(sx+5,sy-2)],"#bbdada",2)
            if name=="pet_shelter":
                sx,sy=pt(-51,-45,22)
                o((sx-3,sy-4,sx+3,sy+2),"#fff2cb")
        for x,y in [(-61,-13),(-45,-6),(-25,-59)]:
            sx,sy=pt(x,y)
            line([(sx-2,sy),(sx,sy-4),(sx+2,sy)],"#817b4f")
        fence((5,-70),(5,5),"#c39b6a")
        fence((-70,5),(5,5),"#ead0a0")
    else:
        palettes={
            "house":("#eed7a5","#c19b70","#ce7356","#a85142"),
            "warehouse":("#bdaa86","#91775e","#719a8b","#456a63"),
            "mill":("#f4ddad","#c49b72","#ceb070","#8a6f59"),
            "bakery":("#f0cc9e","#bb8767","#d58a60","#aa5e55"),
            "dairy":("#d9e4da","#9eb3b0","#8bbabd","#577e85"),
            "sugar":("#edd69d","#bb9167","#ba9565","#956b53"),
            "loom":("#dfc8dc","#ac8ca3","#a28aba","#775d94"),
            "jam":("#e8cad2","#be929b","#c47988","#965466"),
            "juicer":("#efdaa0","#b79b70","#e8ad64","#bb7c49"),
            "oil_press":("#d6d39a","#a49964","#a8ae68","#77884f"),
            "rice_mill":("#ded9bf","#a39e8b","#c3aa8d","#8d846b"),
            "coffee_roaster":("#dfbd9a","#aa8061","#a1705f","#724d47"),
            "tea_house":("#dccda8","#b9a474","#a7ad78","#687e62"),
            "salad_kitchen":("#d5deac","#a5b17c","#8eb889","#569484"),
            "confectionery":("#f1cfbe","#c29996","#dd9da8","#ad6d86"),
            "textile_workshop":("#d6cbe4","#a194b7","#8789ba","#625e91"),
            "preserve_kitchen":("#ead3ad","#baa17e","#b89063","#856650"),
        }
        wall,side,roof,dark=palettes[name]
        x,y=-66,-61
        w,d=65,55
        height=45
        if name in {"warehouse","rice_mill"}:
            height=52
        if name in {"bakery","juicer","salad_kitchen","tea_house"}:
            height=36
        if name=="mill":
            w,d,height=45,45,65
        block(x,y,w,d,height,wall,side,roof)
        X,Y=x+w,y+d
        if name in {"house","bakery","tea_house","loom","textile_workshop","preserve_kitchen"}:
            gable(x-4,y-4,w+8,d+8,height,22,roof,dark)
        elif name=="warehouse":
            gable(x-3,y-3,w+6,d+6,height,16,roof,dark)
            rail((x,Y,12),(X,Y,12),"#dbc8a0",3)
            front(x+17,Y,31,30,0,"#73574b")
            for n in range(6):
                rail((x+19,Y,n*4+3),(x+46,Y,n*4+3),"#ba9e79",2)
            block(-4,-29,12,16,10,"#c49559","#87613f","#e4bc76")
            block(0,-14,10,11,7,"#bd854d","#87613f","#ddad68")
        elif name=="mill":
            tank(-14,-49,22,50,"#b88d56","#efc987")
            gable(x-3,y-3,w+6,d+6,height,15,roof,dark)
            sx,sy=pt(x+w*.47,Y+1,43)
            o((sx-4,sy-4,sx+4,sy+4),"#77593e")
            for dx,dy in [(-23,-19),(21,-21),(21,21),(-22,20)]:
                line([(sx,sy),(sx+dx,sy+dy)],"#6d5946",3)
                line([(sx+dx*.45,sy+dy*.45),(sx+dx,sy+dy)],"#f2dcaa",9)
        elif name in {"sugar","coffee_roaster"}:
            block(-39,-51,15,12,45,"#936a58","#71504b","#dc9a70",height)
            for shift in (2,20,35):
                rail((-39,-39,height+shift),(-24,-39,height+shift),"#b98568",2)
        elif name in {"dairy","oil_press","rice_mill"}:
            tank(-3,-34,22,43,dark,roof)
            tank(2,-13,16,32,side,wall)
        elif name in {"confectionery","juicer"}:
            block(x+8,y+7,w-14,d-12,14,wall,side,roof,height)
        else:
            block(x-3,y-3,w+6,d+6,5,roof,dark,roof,height)
        if name!="warehouse":
            front(x+7,Y,14,22,0,"#80644e")
            front(x+10,Y,8,16,3,"#a88058")
            window(x+32,Y,16,14 if name=="mill" else 17)
        if name in {"bakery","juicer","jam","confectionery","salad_kitchen","tea_house"}:
            awning(x+3,Y,w-7,27,"#fff0cc",dark)
        if name=="house":
            block(-28,-52,11,10,22,"#bd795f","#925345","#e29e78",height+4)
            front(x+9,Y,9,4,8,"#f6d887")
            block(-10,0,9,7,6,"#b68b62","#987452","#97a760")
        if name=="bakery":
            sx,sy=pt(-52,Y+12,9)
            o((sx-7,sy-3,sx+7,sy+4),"#b88045")
            line([(sx-3,sy-1),(sx+3,sy-1)],"#f3d18d",2)
        if name in {"loom","textile_workshop"}:
            for i,color in enumerate(("#dbb890","#c0777b","#7e9eb7")):
                front(x+22+i*6,Y,4,15,27,color)
        if name in {"jam","preserve_kitchen","oil_press"}:
            for pos in (-48,-34,-20):
                sx,sy=pt(pos,Y+11,8)
                o((sx-4,sy-7,sx+4,sy+3),roof)
                line([(sx-3,sy-7),(sx+3,sy-7)],"#fff1c7",2)
    save(name,image,[96,144],row["size"])

for row in catalogue["buildings"]:
    if row["kind"] in {"house","warehouse","machine","shelter","pet_shelter"}:
        structure(row)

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

# Feet, shadow and feathers keep a fixed ground pivot across the whole rig.
def draw_chicken(name, phase=None, dip=0, yaw=1, reverse=False):
    image,p,o,line=sprite(64,60)
    o((11,46,53,54),(52,68,44,60))
    stride=13
    bob=0 if phase is None else -.85*sin(phase*2*pi)**2
    lean=dip*.13
    for i,(hip,level,shade) in enumerate(((29,49,"#a66f45"),(36,51,"#c99254"))):
        swing=lift=0
        if phase is not None:
            t=(phase+i*.5)%1
            if t<.5:
                # A planted foot travels backwards at the same rate as the actor advances.
                swing=stride*(.5-2*t)
            else:
                t=(t-.5)*2
                swing=stride*(-.5+t*t*(3-2*t))
                lift=4.5*sin(pi*t)
        toe=hip+swing*yaw
        knee=hip+swing*.45*yaw+lean
        floor=level-lift
        line([(hip+lean,38+bob),(knee,(42+floor)/2),(toe,floor)],shade,2)
        line([(toe-1,floor),(toe+4*yaw,floor),(toe+6*yaw,floor-1)],shade,2)

    def body(x,y):
        return (32+(x-32)*(.58+yaw*.42)+lean,y+bob)

    def feather(box,color):
        x,y=body(*box[:2])
        X,Y=body(*box[2:])
        o((x,y,X,Y),color)

    p([body(18,33),body(7,23),body(12,23),body(10,18),body(23,25),body(26,34)],"#edd4ad")
    feather((13,25,47,45),"#cda982")
    feather((13,23,47,42),"#fff2d2")
    feather((18,27,38,39),"#e9cda5")
    line([body(22,32),body(28,35),body(34,34)],"#f8e1bc",2)

    # The shoulder stays attached while the head follows a dipping arc.
    hx=32+(12+dip*.36)*yaw
    hy=19+bob+dip
    feather((32,22,45,39),"#f4dfba")
    p([body(33,27),body(43,31),(hx+6,hy+5),(hx-4,hy+9)],"#f9e5bd")
    o((hx-8,hy-7,hx+8,hy+10),"#fff5d9")
    o((hx-5,hy-11,hx-1,hy-5),"#c75446")
    o((hx-2,hy-13,hx+3,hy-5),"#d96c56")
    o((hx+2,hy-10,hx+6,hy-5),"#c05a4c")
    beak=hx+5*yaw
    p([(beak-1,hy+2),(beak+8*yaw,hy+4+dip*.34),(beak,hy+7)],"#dea050")
    o((hx+2*yaw,hy-2,hx+2*yaw+2,hy+1),"#47382c")
    if yaw==0:
        o((hx-4,hy-2,hx-2,hy+1),"#47382c")
        p([(hx-4,hy+3),(hx+4,hy+3),(hx,hy+8)],"#dea050")
    if reverse:
        image=image.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    save(name,image,[32,51])

for frame in range(3):
    draw_chicken(f"chicken-{frame}")
chicken_animation=["chicken-turn-front"]
draw_chicken("chicken-turn-front",yaw=0)
for direction in ("right","left"):
    reverse=direction=="left"
    name=f"chicken-turn-{direction}"
    draw_chicken(name,yaw=.45,reverse=reverse)
    chicken_animation.append(name)
    for frame in range(1,13):
        name=f"chicken-walk-{direction}-{frame}"
        draw_chicken(name,phase=(frame-1)/12,reverse=reverse)
        chicken_animation.append(name)
    for frame,dip in enumerate((0,3,7,12,16,19,20)):
        name=f"chicken-peck-{direction}-{frame}"
        draw_chicken(name,dip=dip,reverse=reverse)
        chicken_animation.append(name)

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
scene_ids.update(chicken_animation)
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
