"""Original CC0 landscape props drawn at the farm's 2:1 pitch."""
from random import Random

TREES={
    "tree":("#557d4d","#79a461","#a3bf76"),
    "tree_birch":("#6b894e","#a5b566","#c6cf87"),
    "tree_willow":("#518460","#75a16b","#a4bf7b"),
    "tree_maple":("#a46b58","#c78761","#e0a46c"),
    "shrub":("#5a8052","#83a866","#b6c483"),
    "hedge_round":("#537b52","#729d63","#a9b77a"),
}
FLOWERS={
    "flower":("#d58b76","#ffbd9b"),"rose_bush":("#c06867","#e99b9d"),
    "tulip_bed":("#cc8760","#f3bd72"),"orchid_pot":("#a77b9e","#e7b3c7"),
    "planter_herbs":("#638a60","#b4c97c"),
}
PAVING={
    "path":("#b9a274","#d9bb86"),"path_clay":("#a77f58","#c9a477"),
    "brick_path":("#95665a","#c68672"),"boardwalk":("#9c7956","#c8a271"),
    "gravel_path":("#a69b87","#c8baa2"),"stepping_slate":("#63777a","#91a2a5"),
    "pond_tile":("#719388","#87b5af"),"pond_corner":("#759289","#8ebeb7"),
}


def decoration_art(sprite,save,rows):
    for row in rows:
        name=row["sprite"]
        image,p,o,line=sprite(96,104)
        rng=Random(name)
        def pt(x,y,z=0):
            return 48+x-y,85+(x+y)*.5-z
        def poly(points,color):
            p([pt(*point) for point in points],color)
        def rail(a,b,color,width=2):
            line([pt(*a),pt(*b)],color,width)
        def block(x,y,w,d,h,a="#b68a5b",b="#8f6950",c="#d9ae77",z=0):
            X,Y=x+w,y+d
            poly([(x,Y,z),(X,Y,z),(X,Y,z+h),(x,Y,z+h)],a)
            poly([(X,y,z),(X,Y,z),(X,Y,z+h),(X,y,z+h)],b)
            poly([(x,y,z+h),(X,y,z+h),(X,Y,z+h),(x,Y,z+h)],c)
        def shadow(width=46,depth=12):
            o((49-width/2,89-depth/2,49+width/2,89+depth/2),(56,70,47,66))
        def blossom(x,y,base,light,r=4):
            for dx,dy in [(-r*.6,0),(0,-r*.6),(r*.6,0),(0,r*.55)]:
                o((x+dx-r*.7,y+dy-r*.65,x+dx+r*.7,y+dy+r*.65),base)
            o((x-r*.52,y-r*.73,x+r*.1,y-r*.1),light)
            o((x-r*.32,y-r*.28,x+r*.41,y+r*.30),"#f4d88a")
        if name=="pine":
            shadow(57,14)
            p([(43,65),(51,64),(53,89),(44,91)],"#906747")
            for y,wide in [(65,34),(50,27),(34,20)]:
                p([(48,y-24),(48+wide,y+9),(50,y+18),(48-wide,y+7)],"#4f774f")
                p([(48,y-24),(51,y+14),(48-wide,y+7)],"#719b61")
                p([(48,y-22),(47,y+4),(49-wide*.62,y+5)],"#8aab6c")
                line([(47-wide*.53,y+7),(49,y+11),(49+wide*.5,y+5)],"#698c56")
        elif name in TREES:
            dark,medium,light=TREES[name]
            bush=name in ("shrub","hedge_round")
            shadow(52 if bush else 65,15)
            if not bush:
                p([(42,87),(53,91),(54,64),(67,49),(62,45),(49,57),(31,51),(30,58),(44,66)],"#8c664e" if name!="tree_birch" else "#d8c1ab")
                line([(46,87),(47,70),(42,61)],"#bd956d",2)
                if name=="tree_birch":
                    for y in (67,75,82):
                        line([(44,y),(50,y-1)],"#947b69",2)
            clusters=[(29,72,14,13),(45,65,18,16),(63,72,17,12)] if bush else [
                (29,51,18,18),(47,34,22,21),(62,43,18,17),(47,60,21,17)]
            if name=="tree_willow":
                clusters=[(29,50,17,26),(47,35,22,21),(63,51,20,26),(48,56,16,19)]
            if name=="tree_birch":
                clusters=[(32,45,13,18),(54,30,17,20),(60,49,17,14),(42,59,13,14)]
            for x,y,rx,ry in clusters:
                o((x-rx,y-ry,x+rx,y+ry),dark)
                o((x-rx+1,y-ry,x+rx-1,y+ry-5),medium)
                o((x-rx*.75,y-ry*.86,x+rx*.48,y+ry*.22),light)
                for _ in range(3):
                    a,b=x+rng.randint(-7,7),y+rng.randint(-6,4)
                    line([(a-2,b+1),(a,b-1),(a+2,b)],medium)
        elif name in FLOWERS:
            shadow(54,11)
            if name=="orchid_pot":
                o((30,72,64,92),"#a97261")
                o((28,67,66,78),"#dfac84")
                o((34,69,60,75),"#8d6e54")
            if name=="planter_herbs":
                block(-18,-13,32,23,8)
            base,light=FLOWERS[name]
            for i,(x,y) in enumerate([(29,79),(39,72),(51,80),(62,74),(45,85)]):
                if name=="orchid_pot" and i>2:
                    break
                high=28+i*5 if name=="orchid_pot" else 9+i%3*3
                line([(x,y),(x-2,y-high)],"#5c8a57",2)
                p([(x,y),(x-9,y-9),(x-3,y-8),(x,y-4),(x+7,y-10),(x+6,y-4)],"#8eac65")
                if name.startswith("tulip"):
                    p([(x-7,y-high-4),(x-4,y-high-1),(x-1,y-high-5),(x+4,y-high-3),(x+1,y-high+4),(x-5,y-high+3)],base)
                    line([(x-4,y-high-2),(x-3,y-high+1)],light)
                else:
                    blossom(x-2,y-high,base,light,5 if name=="orchid_pot" else 4)
        elif name in PAVING:
            dark,light=PAVING[name]
            poly([(-22,-22,0),(22,-22,0),(22,22,0),(-22,22,0)],dark)
            poly([(-19,-19,2),(19,-19,2),(19,19,2),(-19,19,2)],light)
            if name.startswith("pond"):
                for x,y,r in [(-10,-10,4),(10,-4,4),(-4,11,5),(7,10,3)]:
                    sx,sy=pt(x,y,3)
                    line([(sx-r,sy),(sx,sy-1),(sx+r,sy)],"#d3ddbd")
                if name=="pond_corner":
                    for x,y in [(-12,-16),(-17,-10),(-4,-18)]:
                        sx,sy=pt(x,y,2)
                        o((sx-4,sy-3,sx+4,sy+2),"#8aa665")
                        line([(sx,sy),(sx-2,sy-7)],"#628954",2)
            elif name in ("boardwalk","brick_path"):
                for band in range(-16,20,7):
                    rail((-18,band,3),(18,band,3),dark)
                    if name=="brick_path":
                        for x in range(-13+band%3*3,18,10):
                            rail((x,band,3),(x,band+6,3),dark)
                if name=="boardwalk":
                    for n in (-16,16):
                        rail((n,-18,3),(n,18,3),"#e1ba82")
            elif name=="stepping_slate":
                for x,y in [(-12,-12),(0,0),(12,12)]:
                    poly([(x-6,y-4,3),(x+6,y-5,3),(x+8,y+4,3),(x-3,y+7,3)],dark)
            else:
                for _ in range(24):
                    x,y=pt(rng.uniform(-17,17),rng.uniform(-17,17),3)
                    o((x,y,x+2,y+1),rng.choice((dark,"#dec69b")))
        elif name.startswith(("fence","gate","picket","stone_wall","arch","trellis")):
            shadow(64)
            white=name=="picket_white"
            dark="#ac9d80" if white else "#916b49"
            light="#f0e4c6" if white else "#d7ae78"
            height=31 if name in ("fence_tall","trellis_pea") else 14 if name=="fence_low" else 21
            if name=="stone_wall":
                for i in range(4):
                    block(-24+i*12,2,11,8,8,"#a4a397","#797d72","#c8c2ac")
                for i in range(3):
                    block(-18+i*12,2,11,8,7,"#a7a69b","#7e8276","#d0c6b1",8)
            elif name=="arch_vine":
                for x in (-22,22):
                    rail((x,0,0),(x,0,29),dark,6)
                    rail((x-1,0,2),(x-1,0,29),light,2)
                points=[(-22,0,27),(-15,0,40),(0,0,45),(15,0,40),(22,0,27)]
                for a,b in zip(points,points[1:]):
                    rail(a,b,dark,5)
                    rail(a,b,"#789d62",3)
                for x,y,z in [(-17,0,34),(-8,0,41),(3,0,44),(13,0,38),(22,0,28)]:
                    sx,sy=pt(x,y,z)
                    blossom(sx,sy,"#ce8fa5","#f1c6c8",3)
            else:
                crossbar=0 if name.startswith("gate") else 3
                for z in (5,height-4):
                    rail((-23,0,z),(23,0,z),dark,4)
                    rail((-23,0,z+1),(23,0,z+1),light,2)
                count=7 if white or name=="trellis_pea" else 3 if name not in ("gate","gate_double") else 2
                for i in range(count):
                    x=-22+i*44/(count-1)
                    rail((x,0,0),(x,0,height+crossbar),dark,5)
                    rail((x-1,0,1),(x-1,0,height+crossbar),light,2)
                if name in ("gate","gate_double","fence_split"):
                    rail((-21,0,5),(21,0,height-4),light,3)
                    rail((-20,0,6),(20,0,height-3),dark)
                if name=="trellis_pea":
                    for i in range(5):
                        sx,sy=pt(-19+i*9,0,13+i*3)
                        o((sx-4,sy-5,sx+4,sy+3),"#8aab69")
                        o((sx-2,sy-3,sx+2,sy+2),"#cee08e")
        elif name.startswith(("bench","chair","stool","picnic","swing")):
            shadow()
            chair=name=="chair_cottage"
            table=name=="picnic_table"
            stool=name=="stool_wood"
            if name=="swing_seat":
                rail((-20,0,0),(-20,0,40),"#987050",5)
                rail((21,0,0),(21,0,40),"#987050",5)
                rail((-23,0,40),(24,0,40),"#d7ac77",5)
                for x in (-10,10):
                    rail((x,0,40),(x,0,11),"#ba9a6b",2)
                block(-12,-3,24,11,3,z=9)
            else:
                w=19 if stool else 26 if chair else 42
                x=-w/2
                for dx in (2,w-2):
                    for dy in (-5,8):
                        rail((x+dx,dy,0),(x+dx,dy,12 if not table else 20),"#88654d",3)
                block(x,-8,w,19 if table else 15,4,z=18 if table else 9)
                if not table and not stool and name!="bench_backless":
                    for dx in (1,w-1):
                        rail((x+dx,-8,9),(x+dx,-8,25),"#9b7452",4)
                    rail((x,-8,21),(x+w,-8,21),"#d8aa75",6 if name=="bench_curved" else 5)
                if table:
                    block(x,-16,w,6,3,z=8)
                    block(x,13,w,6,3,z=8)
        elif name.startswith(("lamp","sign","scarecrow","windmill")):
            shadow(40)
            z=45 if name.startswith(("lamp","windmill")) else 38
            rail((0,0,0),(0,0,z),"#8b654d",4)
            rail((-1,0,1),(-1,0,z),"#bc956c",2)
            if name.startswith("lamp"):
                offsets=(-10,10) if name=="lamp_double" else (9,) if name=="lamp_hanging" else (0,)
                rail((-10,0,z),(10,0,z),"#7b6250",3)
                for offset in offsets:
                    x,y=pt(offset,0,z-4)
                    p([(x-5,y-4),(x+5,y-4),(x+7,y+7),(x-7,y+7)],"#97715b")
                    p([(x-3,y-3),(x+3,y-3),(x+4,y+5),(x-4,y+5)],"#f8d887")
                    line([(x-8,y-5),(x,y-10),(x+8,y-5)],"#526b61",3)
            elif name.startswith("sign"):
                block(-16,-1,31,4,17,"#c7a071","#8f6d53","#e3bb86",19)
                rail((-10,3,29),(10,3,29),"#edcca0",2)
                if name=="sign_farm":
                    rail((-9,3,25),(3,3,25),"#6e8a5e",2)
            elif name.startswith("scarecrow"):
                x,y=pt(0,0,z)
                p([(x-15,y+8),(x+15,y+8),(x+6,y+19),(x+5,y+28),(x-6,y+28),(x-7,y+19)],"#748e7c" if name.endswith("patch") else "#b98963")
                o((x-6,y-7,x+7,y+8),"#d1a56f")
                line([(x-10,y-5),(x+10,y-5)],"#916944",4)
                line([(x-3,y+1),(x+3,y+1)],"#805c46")
            else:
                block(-10,-9,20,17,43,"#d4b484","#987850","#ba8c6a")
                x,y=pt(0,8,41)
                line([(x-12,y-12),(x+12,y+12)],"#725e50",3)
                line([(x-12,y+12),(x+12,y-12)],"#725e50",3)
                for dx,dy in [(-1,-1),(1,-1),(1,1),(-1,1)]:
                    p([(x+4*dx,y+4*dy),(x+14*dx,y+9*dy),(x+15*dx,y+15*dy),(x+8*dx,y+14*dy)],"#deb98a")
                o((x-3,y-3,x+3,y+3),"#967458")
        elif name in ("well","fountain_stone","birdbath"):
            shadow()
            high=21 if name=="birdbath" else 9
            x,y=pt(0,0,high)
            block(-14,-12,28,24,high,"#a9a292","#8d8b7c","#c4bb9e")
            o((x-15,y-8,x+15,y+9),"#d1c8b2")
            o((x-11,y-5,x+11,y+6),"#83aca6")
            line([(x-6,y+1),(x,y-1),(x+6,y)],"#c4d9c4")
            if name=="well":
                for side in (-15,15):
                    rail((side,0,4),(side,0,42),"#997151",4)
                poly([(-19,-11,40),(0,-11,51),(19,-11,40),(19,11,40),(0,11,51),(-19,11,40)],"#a46f55")
                rail((0,-11,51),(0,11,51),"#d6aa79",2)
            elif name=="fountain_stone":
                line([(x,y),(x-3,y-12),(x,y-16),(x+3,y-10)],"#a5c9bd",3)
        elif name.startswith(("barrel","watering_can","hay_bale")):
            shadow()
            high=11 if name.endswith("half") else 27
            if name=="hay_bale":
                block(-17,-11,31,23,18,"#c5a25c","#a6814b","#e4c178")
                for x in (-9,5):
                    rail((x,-11,19),(x,12,19),"#996e46",2)
            else:
                hay=name=="hay_bale_round"
                can=name.startswith("watering")
                base="#c1a057" if hay else "#b88461" if name.endswith("copper") else "#809c89" if can else "#ab8055"
                top="#eed492" if hay else "#d9ae88" if can else "#d7b27b"
                if can:
                    high=15
                    o((58,65,77,84),base)
                    o((62,68,73,79),(0,0,0,0))
                    line([(31,82),(21,78),(15,68)],base,5)
                    o((10,65,20,72),top)
                p([(31,85),(65,85),(64,85-high),(32,85-high)],base)
                o((31,79,65,92),base)
                o((32,79-high,65,92-high),top)
                for x in (37,44,53,60):
                    line([(x,87),(x,89-high)],"#d0b87a" if hay else "#8f755a")
                if not can and not hay:
                    for y in (81,86-high//2):
                        line([(31,y),(45,y+3),(65,y)],"#7c7062",2)
                if can:
                    o((41,75-high,57,82-high),"#667771")
        elif name=="stone":
            shadow(46)
            for x,y,r in [(40,77,16),(62,85,9),(26,87,7)]:
                p([(x-r,y+4),(x-r*.6,y-r*.6),(x+r*.3,y-r),(x+r,y),(x+r*.55,y+8),(x-r*.45,y+9)],"#818f84")
                p([(x-r*.6,y-r*.6),(x+r*.3,y-r),(x+r*.8,y-1),(x,y+3),(x-r*.7,y)],"#b3b9a6")
        else:
            shadow(53)
            cart=name in ("cart","wagon_cargo")
            if cart:
                for x,y in [(22,83),(68,86)]:
                    o((x-8,y-8,x+8,y+8),"#705944")
                    o((x-5,y-5,x+5,y+5),"#c19b71")
                    o((x-2,y-2,x+2,y+2),"#77604d")
                rail((9,6,9),(23,16,11),"#bf9464",3)
            block(-18,-15,32,26,17 if cart else 20,z=4 if cart else 0)
            rail((-18,11,6 if not cart else 9),(14,11,6 if not cart else 9),"#8f6a4f")
            rail((-16,11,16),(13,11,3),"#d4a974",2)
            if name in ("crate_stack","wagon_cargo"):
                block(-15,-11,18,16,13,z=21)
                rail((-14,5,23),(-2,5,32),"#edc48a",2)
        save(name,image,[48,85])
