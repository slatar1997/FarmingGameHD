"""Rasterize the original Farm Village sprite set with Pillow."""
from hashlib import sha256
from math import cos, pi, sin
import json
from pathlib import Path
from random import Random

from PIL import Image, ImageColor, ImageDraw
from farm_terrain_art import terrain
from farm_botany_art import crop_art, orchard_art
from farm_animal_art import animal_art
from farm_decoration_art import decoration_art
from farm_item_art import crop_products, item_art
from farm_coast_art import coast_art
from farm_ui_art import ui_art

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

def save(name, image, anchor, footprint=1, trim=False, transparent_rgb=None):
    image = image.resize((image.width//S, image.height//S), Image.Resampling.LANCZOS)
    if transparent_rgb is not None:
        invisible=image.getchannel("A").point(lambda alpha:255 if alpha==0 else 0)
        image.paste((*ImageColor.getrgb(transparent_rgb),0),(0,0,image.width,image.height),invisible)
    source_size = [image.width,image.height]
    if trim:
        l,t,r,b=image.getchannel("A").getbbox()
        l,t,r,b=max(0,l-2),max(0,t-2),min(image.width,r+2),min(image.height,b+2)
        image=image.crop((l,t,r,b))
        anchor=[anchor[0]-l,anchor[1]-t]
    file = ASSETS / f"{name}.png"
    image.save(file, optimize=True)
    manifest[name] = dict(path=f"/assets/{file.name}", width=image.width, height=image.height,
                          anchor=anchor, footprint=footprint, author="Farm Village project",
                          license="CC0-1.0", source="tools/draw_sprites.py",
                          sha256=sha256(file.read_bytes()).hexdigest())
    if trim:
        manifest[name].update(sourceSize=source_size, trimOffset=[l,t])

terrain(sprite, save)

def mix(color, other, weight):
    first, second = ImageColor.getrgb(color), ImageColor.getrgb(other)
    return tuple(round(a*(1-weight)+b*weight) for a,b in zip(first,second))

def structure(row, running=False):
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
        if h>=22:
            for level in range(5,h-2,7):
                rail((x,Y,z+level),(X,Y,z+level),mix(wall,"#825e4d",.16),1)
                rail((X,y,z+level),(X,Y,z+level),mix(side,"#644d41",.17),1)
            rail((x,Y,z+h-2),(X,Y,z+h-2),mix(wall,"#fff2cb",.51),2)
            rail((X,y,z+h-2),(X,Y,z+h-2),mix(side,"#f7d6ab",.35),2)
            rail((X,Y,z+1),(X,Y,z+h),mix(side,"#fff0cd",.34),2)

    def gable(x,y,w,d,z,h,front,side):
        X,Y=x+w,y+d
        mid=x+w/2
        poly([(x,Y,z),(X,Y,z),(mid,Y,z+h)],front)
        poly([(mid,y,z+h),(X,y,z),(X,Y,z),(mid,Y,z+h)],side)
        poly([(x,y,z),(mid,y,z+h),(mid,Y,z+h),(x,Y,z)],front)
        for i in range(1,5):
            ratio=i/5
            near=mid+(X-mid)*ratio
            level=z+h*(1-ratio)
            rail((near,y,level),(near,Y,level),mix(side,"#513e38",.30),1)
            far=mid+(x-mid)*ratio
            rail((far,y,level),(far,Y,level),mix(front,"#fce0aa",.27),1)
            for shift in range((i%2)*4+3,round(d),11):
                v=y+shift
                rail((near,v,level),(near+3,v,level-2),mix(side,"#ffe2bb",.23),1)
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

    for width, alpha in [(94,25),(90,39),(86,44)]:
        a,b=-34-width/2,-34+width/2
        poly([(a+2,a+4,0),(b+2,a+4,0),(b+2,b+4,0),(a+2,b+4,0)],(67,75,46,alpha))
    poly([(-79,-78,1),(9,-78,1),(9,9,1),(-79,9,1)],"#a38e62")
    poly([(-77,-77,3),(7,-77,3),(7,7,3),(-77,7,3)],"#d3b583")
    rng = Random(name)
    for _ in range(34):
        sx, sy = pt(rng.randrange(-73,5),rng.randrange(-73,5),3)
        o((sx,sy,sx+2,sy+1),rng.choice(["#b49a69","#dfc593","#c5ab79"]))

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
        if name not in ("hive","silkworm_shelter"):
            block(-30,-18,16,7,5,"#ac885f","#86684f","#edcc92")
            front(-28,-11,12,3,2,"#ad774e")
            sx,sy=pt(-20,-15,5)
            o((sx-4,sy-2,sx+4,sy+1),"#849d8a" if name=="duck_shelter" else "#e3b778")
        save(name,image,[96,144],row["size"])
        image,p,o,line=sprite(192,160)
        fence((5,-70),(5,5),"#c39b6a")
        fence((-70,5),(5,5),"#ead0a0")
        save(name+"-front",image,[96,144],row["size"])
        return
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
            if not running:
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
        if name in {"dairy","rice_mill","oil_press"}:
            for y_offset in (-32,-16):
                rail((-9,y_offset,30),(1,y_offset,30),mix(roof,"#fff2c7",.33),3)
        if name=="sugar":
            for i in range(4):
                rail((-10,-25+i*4,1),(10,-12+i*3,2),"#8f9e60",4)
                rail((4,-16+i*3,2),(10,-12+i*3,2),"#d0ca81",2)
        if name=="coffee_roaster":
            tank(-8,-6,19,17,"#93654d","#d6a675")
            rail((-10,-9,17),(-1,-9,17),"#f2cca1",2)
        if name=="juicer":
            tank(-6,-7,18,22,"#b7814f","#f6c278")
            sx,sy=pt(-48,Y+13,5)
            for dx,dy in [(-6,0),(0,-3),(6,1)]:
                o((sx+dx-4,sy+dy-3,sx+dx+4,sy+dy+4),"#e3a052")
                o((sx+dx-2,sy+dy-2,sx+dx,sy+dy),"#f9cd88")
        if name in {"tea_house","salad_kitchen"}:
            for v in (-19,-6):
                block(-3,v,13,9,6,"#a2845b","#795f46","#d3bc82")
                for j in range(3):
                    sx,sy=pt(-2+j*4,v+4,7)
                    o((sx-3,sy-6,sx+4,sy+1),"#88ac6e" if j%2 else "#a6c382")
        if name=="confectionery":
            sx,sy=pt(-7,-8,15)
            o((sx-10,sy-10,sx+10,sy+9),"#d88b96")
            o((sx-7,sy-8,sx+7,sy+6),"#ffe1b7")
            line([(sx-3,sy-4),(sx+3,sy-3),(sx+4,sy+1),(sx,sy+3),(sx-3,sy)],"#c77586",2)
            line([(sx,sy+8),(sx,sy+19)],"#946d55",3)
        if name=="textile_workshop":
            for j,color in enumerate(("#ce8c8c","#8daaae","#d2b574")):
                v=-19+j*6
                rail((-4,v,19),(10,v,19),"#9e7656",2)
                poly([(-2,v,18),(8,v,18),(8,v,4),(-2,v,4)],color)
        if name in {"jam","preserve_kitchen","oil_press"}:
            for pos in (-48,-34,-20):
                sx,sy=pt(pos,Y+11,8)
                o((sx-4,sy-7,sx+4,sy+3),roof)
                line([(sx-3,sy-7),(sx+3,sy-7)],"#fff1c7",2)
    save(name+"-running" if running else name,image,[96,144],row["size"])

for row in catalogue["buildings"]:
    if row["kind"] in {"house","warehouse","machine","shelter","pet_shelter"}:
        structure(row)

structure(next(row for row in catalogue["buildings"] if row["sprite"]=="mill"),running=True)

for frame in range(8):
    image,p,o,line=sprite(54,54)
    # Four sails share a fixed axle and a quarter turn repeats the silhouette.
    for blade in range(4):
        angle=(frame/8+blade)*pi/2+pi/4
        x,y=cos(angle),sin(angle)
        line([(27,27),(27+x*23,27+y*23)],"#765b46",3)
        p([(27+x*d-y*w,27+y*d+x*w) for d,w in [(10,-3),(23,-3),(23,5),(10,5)]],"#f2dbab")
        line([(27+x*12-y*4,27+y*12+x*4),(27+x*22-y*4,27+y*22+x*4)],"#d6ad73")
    o((24,24,30,30),"#795c46")
    save(f"fx-sails-{frame}",image,[27,27])

image,p,o,line=sprite(16,16)
o((1,7,13,14),(176,122,76,195))
o((3,4,11,12),(199,150,101,225))
o((4,5,7,8),(223,179,123,220))
save("fx-dust",image,[7,9])

image,p,o,line=sprite(20,20)
p([(10,1),(12,7),(18,10),(12,12),(10,18),(7,12),(1,10),(7,7)],"#efc66c")
o((8,8,11,11),"#fff1b1")
save("fx-glint",image,[10,10])

image,p,o,line=sprite(22,17)
o((2,7,17,15),(247,239,216,150)); o((7,3,21,12),(255,245,224,142))
save("fx-steam",image,[11,10])

image,p,o,line=sprite(14,12)
o((3,3,10,7),"#b0854b"); o((1,5,12,10),"#c89a58"); o((4,5,8,7),"#edc972")
save("fx-feed",image,[7,7])

image,p,o,line=sprite(13,11)
p([(1,8),(4,3),(11,2),(8,8),(4,9)],"#a4b86b");line([(3,8),(9,4)],"#d4d991")
save("fx-leaf",image,[6,5])

crop_art(sprite, save)
orchard_art(sprite, save)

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

decoration_art(sprite, save, [row for row in catalogue["buildings"] if row["kind"]=="decoration"])

creatures = [row["id"] for row in catalogue["animals"]] + [row["id"] for row in catalogue.get("pets",[])]
animal_art(sprite, save, creatures)

item_art(sprite,save,catalogue["goods"])
crop_products(sprite, save)
coast_art(sprite, save, json.loads((ROOT / "src/data/coast.json").read_text()))

image,p,o,line=sprite(34,36)
o((3,7,32,34),(63,79,49,110))
o((2,3,31,31),"#886c45")
o((3,2,30,29),"#f6d37a")
o((5,4,28,27),"#ffe19d")
line([(9,15),(14,20),(23,11)],"#496950",3)
save("ready",image,[17,18])

# Pack scene sprites into one sheet. Product thumbnails stay available separately.
scene_ids = {row["sprite"] for row in catalogue["buildings"]}
scene_ids.update(f"{crop['id']}-{frame}" for crop in catalogue["crops"] for frame in range(3))
scene_ids.update(f"{creature}-{frame}" for creature in creatures for frame in range(3))
scene_ids.update(chicken_animation)
scene_ids.update(name for name in manifest if name.endswith(("-left","-ripe","-front","-breeze","-eat","-rest")) or
                 name.startswith(("grass-","meadow-edge-","dirt-road-","clay-road-","fx-")) or name in ("mill-running",))
scene_ids.add("ready")
thumbnails=({row["sprite"] for row in catalogue["buildings"]+catalogue["goods"]}
            | {row["id"]+"-2" for row in catalogue["crops"]}
            | {name+"-0" for name in creatures})
for name in scene_ids-thumbnails:
    manifest[name]["atlasOnly"]=True
manifest.update(ui_art(ASSETS))
(ASSETS / "assets-manifest.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n")

atlas_size=2048
pad=2
atlas=Image.new("RGBA",(atlas_size,atlas_size))
frames={}
packed=[]
for name in scene_ids:
    entry=manifest[name]
    with Image.open(ASSETS / f"{name}.png") as source:
        image=source.convert("RGBA")
    # The chicken rig uses a shared canvas and pivot through the entire gait.
    if name.startswith("chicken-"):
        packed.append((name,image,entry["anchor"]))
        continue
    l,t,r,b=image.getchannel("A").getbbox()
    image=image.crop((l,t,r,b))
    packed.append((name,image,[entry["anchor"][0]-l,entry["anchor"][1]-t]))

x=y=shelf=0
for name,image,anchor in sorted(packed,key=lambda value:(-value[1].height,value[0])):
    w,h=image.size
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
    for source_x,sheet_x in ((0,x),(w-1,ax+w)):
        for source_y,sheet_y in ((0,y),(h-1,ay+h)):
            atlas.paste(image.getpixel((source_x,source_y)),(sheet_x,sheet_y,sheet_x+pad,sheet_y+pad))
    frames[name]={"x":ax,"y":ay,"w":w,"h":h,"anchor":anchor}
    x+=w+pad*2
    shelf=max(shelf,h+pad*2)

atlas_file=ASSETS / "scene-atlas.webp"
atlas.save(atlas_file,lossless=True,method=6,quality=100,exact=True)
(ASSETS / "scene-atlas.json").write_text(json.dumps({"size":atlas_size,"padding":pad,
    "path":"/assets/"+atlas_file.name,"sha256":sha256(atlas_file.read_bytes()).hexdigest(),"frames":frames},separators=(",",":"))+"\n")
