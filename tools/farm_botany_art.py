"""Original CC0 crop and orchard silhouettes for Farm Village."""
from math import cos, sin, tau
from random import Random

CROPS = {
    # habit, leaf, crop color, crop highlight
    "wheat": ("grain","#8ea151","#d9a54e","#ffe2a0"),
    "rice": ("grain","#6c994d","#b8b65d","#e6e3a6"),
    "corn": ("stalk","#68a057","#eeb944","#ffdb78"),
    "sugarcane": ("cane","#749a64","#ab837a","#c8b19b"),
    "carrot": ("root","#6a9e58","#db814e","#f6ac67"),
    "onion": ("bulb","#558f73","#ad718a","#f0baca"),
    "garlic": ("bulb","#78997b","#e0d0a6","#fff1ce"),
    "potato": ("tuber","#6b8e4d","#b99157","#e4b77c"),
    "peanut": ("tuber","#609052","#cca273","#edca8b"),
    "soybean": ("pod","#72a253","#85a945","#bfd56d"),
    "tomato": ("vine","#608d52","#d56a57","#f1a072"),
    "strawberry": ("berry","#5d935b","#cc5d67","#f7948b"),
    "pumpkin": ("runner","#768d53","#df9152","#f8be64"),
    "watermelon": ("runner","#5e9154","#639663","#a9bf69"),
    "lettuce": ("head","#69a06c","#88bd72","#badb89"),
    "cabbage": ("head","#62928b","#85b3a1","#b7d8ba"),
    "broccoli": ("crown","#638d75","#588959","#91b879"),
    "cucumber": ("vine","#65975b","#75a254","#a6c477"),
    "pepper": ("vine","#5b905d","#dc8d50","#f5b66b"),
    "coffee": ("shrub","#4f8e68","#b46059","#ed9371"),
    "tea": ("shrub","#6b9e58","#81b96c","#acd08a"),
    "cotton": ("shrub","#739574","#ddcaae","#fff2d6"),
    "pineapple": ("rosette","#5e9a84","#c89956","#ffd079"),
    "eggplant": ("vine","#5f8e6e","#8a648e","#be8bae"),
    "sunflower": ("flower","#64965b","#edbd56","#ffde8e"),
}

FRUITS = {
    "apple": ("#d76953","#f5a77f"),
    "orange": ("#e69848","#ffd084"),
    "pear": ("#9ba959","#d4d984"),
    "peach": ("#ea9f81","#f8c7a8"),
    "cherry": ("#bc5e65","#ed9096"),
    "mango": ("#de9e51","#efd075"),
    "coconut": ("#9f795c","#dbb58c"),
    "lemon": ("#d9b751","#f7e083"),
}


def leaf(polygon, line, x,y, dx,dy, width, color, vein):
    length=max(1,abs(dx)+abs(dy))
    ux,uy=-dy/length*width,dx/length*width
    polygon([(x,y),(x+dx*.34+ux,y+dy*.34+uy),(x+dx*.73+ux*.58,y+dy*.73+uy*.58),
             (x+dx,y+dy),(x+dx*.63-ux,y+dy*.63-uy),(x+dx*.27-ux*.55,y+dy*.27-uy*.55)],color)
    line([(x,y),(x+dx*.72,y+dy*.72)],vein)


def crop_art(sprite,save):
    for name,(habit,green,color,light) in CROPS.items():
        stages=[(0,False),(1,False),(2,False)]
        if name in ("wheat","rice","sugarcane","sunflower"):
            stages.append((2,True))
        for stage,breeze in stages:
            image,p,o,line=sprite(96,82)
            rng=Random(name)
            count = 3 if habit in ("runner","head","crown","rosette","flower") else 5
            anchors=[(31,56),(58,55),(49,65)] if count==3 else [(46,46),(33,53),(59,54),(44,62),(56,63)]
            for index,(x,y) in enumerate(anchors):
                y+=rng.choice([-1,0,1])
                radius=4 if stage==0 else 7 if count==5 else 10
                o((x-radius,y-1,x+radius+2,y+3),(65,67,43,65))
                if stage==0:
                    o((x-3,y-2,x+2,y+1),"#ae784d")
                    leaf(p,line,x,y-1,-4,-6,2,green,"#b5cc7d")
                    leaf(p,line,x,y-2,4,-8,3,"#91b86d","#cae192")
                    continue
                wind=2 if breeze else 0
                h=(13 if stage==1 else 20)+rng.randrange(-2,3)
                top=y-h
                if habit in ("grain","stalk","cane","flower"):
                    h+=6
                    top=y-h
                    line([(x,y),(x+1+wind,top)],"#668850",2)
                    leaf(p,line,x,y-h*.36,-9,-9,3,green,"#98b569")
                    leaf(p,line,x,y-h*.50,9,-10,3,"#86a95e","#a8c27b")
                if habit in ("runner","head","crown","rosette","root","bulb","tuber","pod","berry","vine","shrub"):
                    base=y-3 if habit in ("head","root","bulb","tuber","runner","rosette") else top+7
                    line([(x,y),(x,base-6)],"#507c51",2)
                    spread=13 if count==3 else 10
                    for direction in (-1,1):
                        leaf(p,line,x,base,direction*spread,-height_for_leaf(habit,stage),5,green,"#9cbe77")
                        leaf(p,line,x,base-2,direction*(spread-2),-h*.65,4,"#83ad65","#a8c681")
                if stage==1:
                    if habit in ("head","crown","rosette"):
                        leaf(p,line,x,y-4,1,-13,5,green,"#bed38e")
                    elif habit not in ("grain","stalk","cane","flower"):
                        o((x-2,top-1,x+3,top+4),"#a8ba72")
                    continue

                if habit=="grain":
                    lean=(5 if name=="rice" else 2)+wind
                    line([(x,y-7),(x+lean,top-6)],color,2)
                    for seed in range(4):
                        tip=x+lean*(seed+2)/6
                        yy=top+5-seed*3
                        o((tip-4,yy-1,tip,yy+3),color)
                        o((tip,yy-3,tip+3,yy+1),light)
                elif habit in ("stalk","cane"):
                    if name=="corn":
                        o((x-3,top+3,x+6,top+19),color)
                        line([(x+1,top+6),(x+1,top+14)],light,2)
                        leaf(p,line,x+1,top+18,7,-9,4,green,"#a5bd67")
                        line([(x+1,top),(x+3,top-6)],"#e0c085")
                    else:
                        line([(x,y),(x+2+wind,top-4)],color,3)
                        for yy in range(round(top),round(y),6):
                            line([(x-1,yy),(x+3,yy)],light)
                        leaf(p,line,x+2+wind,top,10,-7,3,green,"#a1bd79")
                elif habit=="root":
                    p([(x-5,y-6),(x+4,y-6),(x,y+7),(x-2,y+5)],color)
                    line([(x-3,y-3),(x-1,y+2)],light)
                    for dx in (-5,0,6):
                        leaf(p,line,x,y-6,dx,-11,2,green,"#a6be75")
                elif habit in ("bulb","tuber","pod"):
                    for dx,dy in [(-4,0),(3,-2)] if habit!="bulb" else [(0,0)]:
                        yy=y+dy-(10 if habit=="pod" else 0)
                        o((x+dx-5,yy-5,x+dx+5,yy+4),color)
                        o((x+dx-3,yy-4,x+dx+1,yy-1),light)
                        if habit=="tuber":
                            o((x+dx+2,yy,x+dx+3,yy+1),"#9a7650")
                    if habit=="bulb":
                        for dx in (-3,2):
                            line([(x+dx,y-2),(x+dx*.5,y-13)],green,2)
                elif habit in ("head","crown"):
                    o((x-11,y-17,x+11,y+2),green)
                    for dx,dy in [(-5,1),(5,2),(0,-4),(2,5)]:
                        o((x+dx-6,y+dy-14,x+dx+6,y+dy-3),color)
                        line([(x+dx-3,y+dy-11),(x+dx,y+dy-13),(x+dx+3,y+dy-12)],light)
                elif habit in ("runner","rosette"):
                    if habit=="rosette":
                        o((x-7,y-20,x+7,y+1),color)
                        for dy in (-16,-11,-6):
                            line([(x-5,y+dy),(x,y+dy+2),(x+5,y+dy)],light)
                        for dx in (-9,-4,2,7):
                            leaf(p,line,x,y-18,dx,-11,3,green,"#9ab780")
                    else:
                        o((x-10,y-14,x+10,y+2),color)
                        for dx in (-5,0,5):
                            line([(x+dx*.65,y-11),(x+dx,y-6),(x+dx*.6,y)],light,2)
                        line([(x,y-13),(x+3,y-17)],"#75824e",2)
                elif habit=="flower":
                    center=(x+1+wind,top)
                    for step in range(9):
                        angle=step*tau/9
                        cx,cy=center[0]+cos(angle)*6,center[1]+sin(angle)*6
                        o((cx-3,cy-3,cx+3,cy+3),light if step<5 else color)
                    o((x+wind-4,top-5,x+wind+6,top+5),"#8e6947")
                    o((x+wind-2,top-4,x+wind+1,top-1),"#b39055")
                else:
                    for dx,dy in [(-4,-7),(4,-11)]:
                        if name in ("cucumber","pepper","eggplant","strawberry"):
                            p([(x+dx-4,y+dy-5),(x+dx+4,y+dy-4),(x+dx+3,y+dy+3),
                               (x+dx-1,y+dy+(7 if name!="strawberry" else 5)),(x+dx-5,y+dy+2)],color)
                        else:
                            o((x+dx-4,y+dy-4,x+dx+5,y+dy+4),color)
                        line([(x+dx-2,y+dy-3),(x+dx-2,y+dy)],light,2)
                        if name in ("tomato","strawberry","eggplant"):
                            line([(x+dx-3,y+dy-4),(x+dx,y+dy-6),(x+dx+3,y+dy-4)],green,2)
            save(f"{name}-{stage}"+("-breeze" if breeze else ""),image,[48,58],trim=stage==2)


def height_for_leaf(habit,stage):
    return (7 if habit in ("runner","head","root") else 10)+stage*2


def orchard_art(sprite,save):
    silhouettes = {
        "apple": [(32,49,14,13),(48,36,21,19),(65,48,15,14),(49,59,20,13)],
        "orange": [(31,53,13,13),(47,42,18,18),(62,51,16,15),(48,62,17,14)],
        "pear": [(37,54,15,14),(49,40,17,21),(57,28,11,15),(63,57,13,14)],
        "peach": [(27,50,13,13),(44,38,18,16),(63,42,17,15),(63,62,16,13)],
        "cherry": [(27,49,13,11),(40,39,16,13),(61,39,18,12),(70,56,12,12),(49,58,13,13)],
        "mango": [(31,49,17,14),(48,35,21,17),(66,42,15,14),(61,57,19,15)],
        "lemon": [(32,57,14,14),(44,44,17,17),(64,44,15,15),(53,62,14,13)],
    }
    for name,(skin,highlight) in FRUITS.items():
        for ripe in (False,True):
            image,p,o,line=sprite(96,104)
            o((20,80,82,95),(67,76,44,66))
            if name=="coconut":
                p([(44,89),(53,89),(55,62),(58,42),(53,34),(48,50)],"#9a7955")
                for y in (55,65,76,84):
                    line([(46,y+3),(54,y)],"#c8a473",2)
                for dx,dy in [(-34,4),(-31,-12),(-15,-22),(16,-23),(31,-11),(32,5),(19,18),(-21,18)]:
                    leaf(p,line,54,39,dx,dy,10,"#62935e" if dy>0 else "#8fb66e","#aac77a")
                if ripe:
                    for x,y in [(45,46),(58,49),(52,54)]:
                        o((x-5,y-6,x+6,y+5),skin)
                        line([(x-3,y-4),(x,y-5)],highlight,2)
            else:
                p([(44,89),(55,88),(53,63),(64,53),(61,49),(51,57),
                   (46,43),(42,44),(45,61),(33,54),(31,57),(44,68)],"#89664d")
                line([(48,86),(48,65),(44,56)],"#bd9469",2)
                leaves=silhouettes[name]
                for x,y,rx,ry in sorted(leaves,key=lambda entry:entry[1]):
                    o((x-rx,y-ry,x+rx,y+ry),"#527c51")
                    o((x-rx+1,y-ry,x+rx-1,y+ry-5),"#79a363")
                    o((x-rx*.68,y-ry*.82,x+rx*.40,y+ry*.25),"#8eaf6a")
                    leaf(p,line,x-3,y-5,7,-7,2,"#a5bf7b","#bed28e")
                if ripe:
                    for i,(x,y,rx,ry) in enumerate(leaves):
                        fx=x+rx*.35*(-1 if i%2==0 else 1)
                        fy=y+ry*.2
                        radius=4 if name=="cherry" else 6
                        line([(fx,fy),(fx+2,fy-7)],"#53734a",2)
                        o((fx-radius,fy-radius,fx+radius,fy+radius+1),skin)
                        o((fx-radius+1,fy-radius+1,fx+1,fy-1),highlight)
                        if name=="cherry":
                            o((fx+3,fy-7,fx+10,fy),skin)
            save(f"orchard_{name}"+("-ripe" if ripe else ""),image,[48,86])
