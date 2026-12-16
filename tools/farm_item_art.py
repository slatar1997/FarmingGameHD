"""Original CC0 item artwork using the same palette as the farm sprites."""
from random import Random

from farm_botany_art import CROPS, FRUITS

FEEDS={
    "chicken":("#c79b61","#f4c477"),"cow":("#84a272","#bbd29a"),
    "sheep":("#ac8d9c","#e6c2c5"),"bee":("#bd975c","#f5d58b"),
    "duck":("#779c98","#b6d5c6"),"goat":("#bd8c70","#e9b694"),
    "alpaca":("#a28cb3","#d2bfd8"),"silkworm":("#8ca277","#dce1a4"),
}
BAKED={
    "bread":("#b87a4b","#e1aa68"),"cornbread":("#b68a50","#f0c575"),
    "cookie":("#b3845b","#d6a679"),"carrot_cake":("#ab7958","#e1a067"),
    "potato_pie":("#bd8952","#e6ba78"),"tomato_pie":("#b28359","#d37b61"),
    "cake":("#b88e76","#e8c3aa"),"strawberry_pie":("#af8057","#dd878b"),
    "pumpkin_pie":("#b48459","#e3a268"),"rice_crackers":("#c4a275","#e5c89a"),
    "rice_cakes":("#cbbb99","#efe4cb"),
}
JAR_NAMES=("jam","honey","preserve","sauce","marmalade","syrup","yogurt")
DRINK_NAMES=("juice","coffee","tea","milk","cream","oil")


def ingredient(name):
    for id,colors in FRUITS.items():
        if id in name:
            return id, colors
    for id,(_,_,base,light) in CROPS.items():
        if id in name:
            return id, (base,light)
    return name, ("#bb9a6c","#e4c998")


def item_art(sprite,save,goods):
    for row in goods:
        name=row["id"]
        if row["sprite"] in ("egg","duck_egg","sack"):
            continue
        image,p,o,line=sprite(80,80)
        kind,(base,light)=ingredient(name)
        o((16,62,66,73),(49,66,44,47))
        if name in FRUITS:
            fruit(p,o,line,name,40,47,18,base,light)
        elif name.endswith("_feed"):
            cloth,mark=FEEDS[name.removesuffix("_feed")]
            bag(p,o,line,cloth,mark)
            mark_x={"chicken":2,"cow":-1,"sheep":3,"bee":0,"duck":1,"goat":-2,"alpaca":2,"silkworm":-2}
            for i in range(3):
                x=32+8*i
                y=46+(i+mark_x[name.removesuffix("_feed")])%4
                o((x-3,y-2,x+3,y+2),mark)
                line([(x-1,y),(x+1,y-1)],"#f7deb0")
        elif name in BAKED:
            baked(p,o,line,name,*BAKED[name])
        elif name in ("butter","cheese"):
            p([(15,52),(43,34),(65,45),(61,64),(37,69),(15,60)],"#c39052")
            p([(15,52),(43,34),(65,45),(38,61)],"#f1ce84")
            p([(38,61),(65,45),(61,64),(37,69)],"#dbad63")
            if name=="cheese":
                for x,y in [(30,49),(43,45),(48,53),(53,58)]:
                    o((x-3,y-2,x+3,y+2),"#c89c5c")
            else:
                line([(23,51),(37,57),(57,45)],"#fff2b6",2)
        elif "salad" in name or name in ("rice_noodles","rice_cereal"):
            bowl(p,o,line,name,base,light)
        elif any(word in name for word in ("wool","fiber","yarn","silk","cloth")):
            textile(p,o,line,name,base,light)
        elif not name.endswith("_candy") and (any(word in name for word in JAR_NAMES) or name=="pickled_cucumber"):
            if name=="honey":
                base,light="#bd8244","#ecd082"
            elif "yogurt" in name:
                base,light="#d5c1a0","#faf0d3"
            jar(p,o,line,kind,base,light,name)
        elif any(word in name for word in DRINK_NAMES) and name not in ("roasted_coffee","ground_coffee","dried_tea"):
            if name in ("milk","goat_milk","cream"):
                base,light=("#a5b3b3","#f7efda") if name=="milk" else ("#c4b9a8","#fbefcf")
            if name.endswith("coffee"):
                base,light=("#82563e","#d8b584") if name=="black_coffee" else ("#ad7752","#f0d2a3")
            if name=="milk_tea":
                base,light="#be946b","#f0c894"
            if name.startswith("iced"):
                p([(24,28),(56,28),(52,65),(28,65)],light)
                p([(26,42),(54,42),(51,64),(29,64)],base)
                o((24,23,56,34),"#eadac0")
                line([(41,47),(44,25),(50,17)],"#9c8071",2)
                for x,y in [(34,47),(45,52),(35,57)]:
                    p([(x-3,y-3),(x+2,y-4),(x+3,y+2),(x-2,y+3)],light)
            else:
                cup=name.endswith("coffee") or name.endswith("tea")
                drink(p,o,line,kind,base,light,cup)
                if name=="sweet_milk_coffee":
                    line([(34,41),(38,37),(44,40),(42,44),(37,45)],"#f9e4be",2)
        elif any(word in name for word in ("candy","sweets","brittle","caramel")):
            for x,y in [(25,54),(43,46),(54,60)]:
                p([(x-9,y),(x-3,y-7),(x+5,y-8),(x+10,y-3),(x+8,y+6),(x+2,y+9),(x-8,y+5)],base)
                line([(x-5,y-1),(x-1,y-5),(x+5,y-6)],light,3)
                if "candy" in name:
                    p([(x-5,y+1),(x-14,y-4),(x-15,y+3),(x-7,y+4)],light)
        else:
            base,light=("#a97e62","#d7b493") if "coffee" in name else ("#8a9e65","#c7d19b") if "tea" in name else ("#c9ac85","#f1ddad")
            bag(p,o,line,base,light)
            for x,y in [(34,46),(42,49),(47,44)]:
                o((x-3,y-2,x+3,y+2),light)
                line([(x-1,y),(x+1,y-1)],base)
        save(row["sprite"],image,[40,67],trim=True)

    for name in ("egg","duck_egg","sack"):
        image,p,o,line=sprite(80,80)
        o((17,62,65,73),(49,66,44,47))
        if name=="sack":
            bag(p,o,line,"#bc9869","#eddeaa")
            for x,y in [(32,48),(40,45),(48,48)]:
                o((x-3,y-2,x+3,y+2),"#f4d18b")
                line([(x-2,y),(x+1,y-1)],"#f9e4ac")
        else:
            shade,light=("#b9c3ad","#e8edce") if name=="duck_egg" else ("#cbb194","#fff0cf")
            for x,y,r in [(34,45,14),(50,53,11)]:
                o((x-r,y-r*1.30,x+r,y+r*1.4),shade)
                o((x-r+1,y-r*1.32,x+r-1,y+r*1.08),light)
                o((x-r*.7,y-r,x-r*.15,y-r*.25),"#fff5de")
        save(name,image,[40,67],trim=True)


def fruit(p,o,line,kind,x,y,r,base,light):
    if kind=="cherry":
        for dx,dy in [(-.55*r,1),(.48*r,.35*r)]:
            o((x+dx-r*.56,y+dy-r*.56,x+dx+r*.56,y+dy+r*.56),base)
            o((x+dx-r*.39,y+dy-r*.40,x+dx,y+dy-r*.12),light)
            line([(x+dx,y+dy-r*.5),(x+r*.12,y-r*.84),(x+r*.34,y-r)],"#6b8b59",2)
        return
    shape=(x-r,y-r*.75,x+r,y+r)
    if kind=="pear":
        o((x-r*.54,y-r*1.17,x+r*.57,y+r*.3),base)
        shape=(x-r*.8,y-r*.32,x+r*.8,y+r)
    elif kind=="lemon":
        p([(x-r*1.14,y),(x-r*.71,y-r*.48),(x+r,y-r*.15),(x+r*1.12,y+r*.36),(x+r*.49,y+r*.51),(x-r*.68,y+r*.43)],base)
        shape=(x-r,y-r*.6,x+r,y+r*.63)
    elif kind=="mango":
        shape=(x-r*.81,y-r*.92,x+r*.92,y+r)
    o(shape,base)
    o((x-r*.61,y-r*.39,x+r*.11,y+r*.36),light)
    if kind=="coconut":
        o((x+r*.1,y-r*.37,x+r*.8,y+r*.3),"#e9ceaa")
        for dx,dy in [(.40,-.12),(.50,.07),(.58,-.18)]:
            o((x+r*dx-1,y+r*dy-1,x+r*dx+1,y+r*dy+1),"#8c684e")
    else:
        line([(x,y-r*.65),(x+r*.12,y-r)],"#8d7851",2)
        p([(x,y-r*.69),(x+r*.35,y-r*1.12),(x+r*.75,y-r),(x+r*.5,y-r*.68)],"#7fa365")


def bag(p,o,line,base,light):
    o((18,41,62,68),base)
    p([(21,54),(26,36),(24,27),(57,27),(53,38),(60,54),(52,66),(26,66)],base)
    p([(24,27),(57,27),(51,34),(29,34)],light)
    line([(28,38),(40,41),(53,38)],"#8f6c50",3)
    p([(26,48),(30,44),(28,58),(34,64),(26,62)],light)
    line([(47,64),(56,60),(58,54)],"#866a53")


def baked(p,o,line,name,base,light):
    if name=="cookie" or name in ("rice_crackers","rice_cakes"):
        for x,y in [(31,54),(47,47),(48,61)]:
            o((x-13,y-9,x+12,y+7),base)
            o((x-12,y-10,x+12,y+4),light)
            for dx,dy in [(-5,-3),(0,1),(5,-4)]:
                o((x+dx-1,y+dy-1,x+dx+2,y+dy+2),base)
    elif name.endswith("pie"):
        o((17,43,63,70),base)
        o((17,38,63,62),light)
        o((22,42,58,58),base)
        o((25,42,55,56),light)
        for x,y in [(20,47),(23,43),(30,40),(41,39),(52,42),(59,46),(55,56),(46,60),(33,60),(23,54)]:
            o((x-2,y-2,x+2,y+1),"#f3ce98")
        line([(30,44),(46,53)],"#b07d53",2)
        line([(38,43),(52,50)],"#c89466",2)
    elif name.endswith("cake") or name=="cornbread":
        p([(17,53),(48,36),(63,48),(62,61),(33,70),(17,64)],base)
        p([(17,53),(48,36),(63,48),(33,59)],light)
        line([(18,59),(33,65),(62,55)],"#f4d6a9",3)
        if name=="carrot_cake":
            p([(38,47),(49,43),(47,49),(40,51)],"#d17e4e")
            line([(47,44),(51,41)],"#829854",2)
    else:
        o((17,39,65,69),base)
        o((17,35,65,63),light)
        for x in (29,40,51):
            line([(x-4,44),(x+1,54)],"#f6d391",3)


def bowl(p,o,line,name,base,light):
    o((15,42,65,70),"#b99a70")
    o((15,40,65,61),"#f0d6aa")
    o((20,41,60,56),"#8ca16e" if "salad" in name else "#b5a081")
    rng=Random(name)
    for i in range(10):
        x,y=rng.uniform(24,53),rng.uniform(41,52)
        color=rng.choice(("#8fad70","#acc780",base,light)) if "salad" in name else rng.choice(("#eee2b6","#e7c990","#c6aca0"))
        o((x-4,y-2,x+4,y+2),color)
        if name=="rice_noodles":
            line([(x-4,y+2),(x-2,y-2),(x+2,y),(x+4,y-3)],"#f9e9bc",2)
    line([(21,56),(36,61),(54,58)],"#e3be92",2)


def textile(p,o,line,name,base,light):
    if "cloth" in name:
        for dy in (5,0,-5):
            p([(15,52+dy),(45,40+dy),(64,51+dy),(37,66+dy)],base if dy==5 else light)
            line([(18,52+dy),(37,63+dy),(60,51+dy)],"#a18c79")
    else:
        for x,y,r in [(32,52,14),(46,47,16),(53,56,12)]:
            o((x-r,y-r,x+r,y+r),base)
            o((x-r,y-r,x+r-1,y+r-4),light)
            for dx in (-6,0,6):
                line([(x+dx-5,y-r+4),(x+dx,y),(x+dx-2,y+r-3)],base)
        line([(45,67),(52,69),(61,65),(67,65)],base,2)


def jar(p,o,line,kind,base,light,name):
    width=20 if "jam" in name or "preserve" in name else 17
    o((40-width,33,40+width,69),base)
    p([(40-width,53),(40-width,35),(27,30),(53,30),(40+width,35),(40+width,55)],base)
    o((26,22,54,39),light if "yogurt" in name else "#b49478")
    p([(26,25),(54,25),(54,32),(26,32)],"#a98265")
    line([(27,25),(51,25)],"#e4bc96",2)
    p([(23,46),(56,46),(56,59),(23,59)],"#f2dfb6")
    fruit(p,o,line,kind,40,51,5,base,light)
    line([(25,39),(23,44)],light,2)


def drink(p,o,line,kind,base,light,cup):
    if cup:
        o((52,38,67,56),light)
        o((54,41,63,52),base)
        p([(22,42),(57,42),(52,63),(40,68),(28,62)],light)
        o((22,35,57,49),light)
        o((25,37,54,46),base)
        line([(31,40),(37,39),(43,41)],"#f4d9b1")
    else:
        p([(32,24),(49,24),(49,36),(56,43),(56,61),(52,68),(29,68),(24,61),(24,43),(32,36)],base)
        line([(28,61),(28,44),(35,37),(35,28)],light,2)
        p([(31,22),(50,22),(50,28),(31,28)],"#ad956d")
        p([(27,47),(54,47),(54,58),(27,58)],"#f4e4be")
        fruit(p,o,line,kind,40,51,5,base,light)


def crop_products(sprite,save):
    """Draw the harvested item, independent of its world growth stages."""
    for name,(habit,green,base,light) in CROPS.items():
        image,p,o,line=sprite(56,56)
        dark="#576447"
        o((10,43,48,50),(49,66,44,45))
        if habit=="grain":
            for shift in (-7,0,7):
                line([(28+shift*.5,44),(28+shift,14)],"#b1904d",2)
                for y in range(16,31,4):
                    o((23+shift,y-3,30+shift,y+2),base)
                    o((27+shift,y-4,33+shift,y),light)
            line([(21,37),(34,36)],"#ad704b",3)
        elif habit in ("stalk","cane"):
            for x in (21,34):
                o((x-6,12,x+6,43),base)
                if name=="corn":
                    for y in range(16,37,5):
                        o((x-4,y-1,x+1,y+2),light)
                        o((x+1,y-1,x+4,y+2),light)
                    p([(x-5,29),(x-11,23),(x-7,42),(x,46),(x+8,41),(x+10,27),(x+3,32)],green)
                else:
                    for y in (15,22,30,38):
                        line([(x-5,y),(x+5,y)],light,2)
        elif name=="carrot":
            p([(16,23),(21,18),(35,23),(34,29),(15,46),(12,46)],base)
            line([(17,26),(30,24),(18,39)],light,2)
            for dx,dy in [(0,-10),(9,-9),(13,-2)]:
                p([(26,24),(25+dx,19+dy),(30+dx,18+dy),(30,24)],green)
        elif name in ("onion","garlic"):
            p([(16,31),(23,23),(24,14),(28,18),(32,14),(33,24),(41,30)],base)
            o((12,25,44,46),base)
            for shift in (-7,0,7):
                o((20+shift,29,35+shift,43),light if shift==0 else base)
                line([(26+shift,32),(26+shift,40)],light if shift else base)
            line([(21,46),(29,47),(34,45)],"#a68b63",2)
        elif name in ("potato","peanut"):
            for x,y in [(22,34),(36,34)]:
                o((x-10,y-10,x+11,y+11),base)
                o((x-8,y-7,x+2,y-1),light)
                for dx,dy in ([(-4,5),(4,2),(2,-4)] if name=="potato" else [(-4,0),(0,0),(5,0)]):
                    line([(x+dx-1,y+dy+1),(x+dx+2,y+dy)],"#927052")
        elif name=="soybean":
            p([(11,23),(19,28),(30,29),(45,22),(47,29),(43,39),(29,44),(18,41),(12,36)],green)
            for x,y in [(20,34),(29,37),(39,33)]:
                o((x-5,y-5,x+5,y+4),base)
                o((x-3,y-3,x+1,y),light)
        elif name in ("lettuce","cabbage","broccoli"):
            if name=="broccoli":
                p([(23,30),(32,30),(34,45),(24,45)],"#a8bb7a")
            for x,y,r in [(19,29,10),(32,24,11),(39,32,10),(27,35,12)]:
                o((x-r,y-r,x+r,y+r),base)
                o((x-r+2,y-r+1,x+2,y+2),light)
                if name!="broccoli": line([(x-2,y-4),(x+2,y+5)],green,2)
        elif name in ("tea","coffee","cotton","sunflower"):
            if name=="tea":
                for x,y in [(19,36),(30,33),(40,30)]:
                    p([(x-8,y+4),(x-4,y-6),(x+11,y-12),(x+8,y+3),(x,y+7)],base)
                    line([(x-5,y+3),(x+7,y-7)],light,2)
            else:
                for x,y in [(20,35),(32,27),(39,38),(26,39)]:
                    o((x-7,y-9,x+7,y+8),base if name!="sunflower" else "#72604b")
                    line([(x-2,y-5),(x+2,y+4)],light,2)
        elif name in ("cucumber","eggplant","pepper"):
            if name=="pepper":
                for x in (20,29,37):
                    o((x-8,20,x+8,45),base)
                    o((x-5,25,x-2,39),light)
            else:
                p([(13,35),(28,18),(36,16),(43,21),(43,32),(32,45),(18,45)],base)
                line([(18,34),(28,24),(35,23)],light,3)
            p([(30,21),(35,14),(43,13),(40,18),(45,23),(35,21),(31,26)],green)
        elif name=="watermelon":
            p([(8,25),(49,25),(44,37),(34,45),(21,44),(12,35)],green)
            p([(12,25),(45,25),(39,35),(30,40),(20,37)],"#dd7572")
            for x,y in [(19,30),(27,34),(34,30),(38,32)]:
                line([(x,y),(x+2,y+2)],dark,2)
        elif name=="pineapple":
            o((16,19,41,47),base)
            for y in (27,34,41):
                line([(20,y-3),(37,y+1)],light,2)
            p([(23,23),(14,12),(25,16),(29,6),(33,16),(42,10),(36,22)],green)
        elif name=="strawberry":
            p([(13,27),(19,21),(35,21),(44,28),(38,39),(29,47),(21,42)],base)
            p([(18,23),(25,17),(29,21),(34,16),(40,22),(31,28)],green)
            for x,y in [(21,30),(30,31),(35,30),(26,37),(30,41)]:
                o((x-1,y-1,x+1,y+1),light)
        else:
            if name=="pumpkin":
                for x in (19,28,37): o((x-11,23,x+11,46),base)
                o((21,22,34,45),light)
            else:
                o((10,19,46,46),base)
                o((15,23,27,31),light)
            p([(18,21),(24,18),(26,12),(31,12),(31,18),(39,21),(32,23),(28,26),(24,23)],green)
        save(name,image,[28,44],trim=True)
