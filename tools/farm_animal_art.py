"""Original CC0 animal poses with species silhouettes and shared foot pivots."""
from PIL import Image

# Body, shade, highlight, muzzle.
COATS = {
    "cow": ("#f3deba","#d3b08c","#fff1d2","#d69d88"),
    "sheep": ("#eddbb9","#c6aa89","#fff0d2","#886a54"),
    "duck": ("#ebd6a0","#c9ab72","#fff0bc","#e2a050"),
    "goat": ("#cfad87","#9c7d64","#ecd0a3","#e3c5a1"),
    "alpaca": ("#c4966d","#a07557","#ebc195","#e1b793"),
    "dog": ("#bc905b","#956845","#e4b887","#f1d4ac"),
    "cat": ("#ba8c72","#8e6658","#dfa78a","#e8b5a2"),
    "rabbit": ("#cbb8a7","#a38c7b","#efddca","#e1bcae"),
    "horse": ("#aa7450","#86543d","#cf9464","#b08b72"),
}


def animal_art(sprite,save,species):
    for name in species:
        if name=="chicken":
            continue
        for frame in range(3):
            image,p,o,line=sprite(74,68)
            bob=(0,-1,0)[frame]
            if name in ("bee","silkworm"):
                insect(name,frame,p,o,line)
            elif name in ("duck","rabbit","cat"):
                small(name,frame,bob,p,o,line)
            else:
                livestock(name,frame,bob,p,o,line)
            save(f"{name}-{frame}",image,[37,54])
            save(f"{name}-{frame}-left",image.transpose(Image.Transpose.FLIP_LEFT_RIGHT),[37,54])

        if name in ("dog","cat","rabbit","horse"):
            for posture in ("eat","rest"):
                image,p,o,line=sprite(74,68)
                body,shade,light,muzzle=COATS[name]
                shadow(o,46,8)
                # Lower the body onto a fixed ground pivot. Rest poses fold the legs.
                ground=53 if posture=="rest" else 49
                o((14,ground-15,52,ground),shade)
                o((14,ground-17,54,ground-4),body)
                o((18,ground-17,43,ground-10),light)
                line([(20,ground-4),(24,53),(34,53)],shade,4)
                if posture=="eat":
                    line([(45,41),(46,52),(53,52)],shade,4)
                else:
                    line([(36,50),(44,54),(55,54)],body,4)
                y=39 if posture=="rest" else 46
                if name=="rabbit":
                    o((44,y-23,50,y+1),light)
                    o((52,y-20,59,y+1),body)
                elif name in ("cat","horse"):
                    p([(45,y-3),(44,y-14),(53,y-6),(58,y-13),(59,y+2)],shade)
                o((43,y-7,64,y+7),light if name=="dog" else body)
                if name=="dog":
                    o((44,y-5,50,y+7),shade)
                o((55,y+1,68,y+8),muzzle)
                if posture=="rest":
                    line([(55,y),(57,y+1),(59,y)],"#59483c")
                    line([(20,ground-6),(13,ground-3),(17,ground+1)],shade,3)
                else:
                    o((55,y-3,57,y-1),"#4b4036")
                    o((63,52,70,54),"#c6975f")
                save(f"{name}-{posture}",image,[37,54])
                save(f"{name}-{posture}-left",image.transpose(Image.Transpose.FLIP_LEFT_RIGHT),[37,54])


def shadow(o, width=50, height=8, y=53):
    o((37-width/2,y-height/2,37+width/2,y+height/2),(51,68,43,60))
    o((39-width*.32,y-height*.32,39+width*.32,y+height*.40),(58,65,45,54))


def insect(name,frame,p,o,line):
    if name=="bee":
        shadow(o,23,5)
        o((17,25,45,45),"#e5a244")
        o((20,25,45,41),"#f4c35b")
        for x in (24,33):
            line([(x-1,28),(x,34),(x+2,40)],"#7c6042",3)
        wing=(0,-4,-1)[frame]
        o((19,15+wing,34,28+wing),(248,247,210,220))
        o((28,14+wing,45,27+wing),(250,249,221,230))
        line([(24,21+wing),(31,25+wing)],"#d1d9b4")
        o((38,27,51,39),"#ebb452")
        line([(42,28),(41,23),(44,21)],"#876443")
        o((47,30,49,32),"#513c30")
    else:
        shadow(o,36,6)
        for i in range(5):
            x=19+i*7
            y=43+(i+frame)%3*2
            o((x-6,y-7,x+8,y+8),"#94a96c")
            o((x-6,y-8,x+7,y+4),"#c6d6a2")
            o((x-3,y-7,x+2,y-4),"#e6eac3")
        o((46,39,59,51),"#d8dfac")
        line([(50,41),(49,36),(53,34)],"#8e9368")
        o((55,42,57,44),"#614f3c")


def small(name,frame,bob,p,o,line):
    body,shade,light,muzzle=COATS[name]
    shadow(o,39,7)
    if name=="duck":
        for x,y in [(32,52),(43,53)]:
            p([(x-2,y-5),(x+1,y-5),(x+5+frame%2,y),(x-2,y+1)],"#b77c46")
        p([(27,45),(15,34),(25,33),(35,39)],light)
        o((19,32,53,50),shade)
        o((19,31,51,47),body)
        o((25,34,46,44),light)
        o((42,24+bob,57,44+bob),body)
        o((43,22+bob,59,37+bob),light)
        o((55,30+bob,67,36+bob),muzzle)
        line([(58,34+bob),(65,34+bob)],"#bc834b")
        o((53,27+bob,55,29+bob),"#4b4032")
        return
    if name=="cat":
        line([(22,44),(13,39),(9,28-frame),(13,22-frame)],shade,4)
        p([(44,35),(46,22+bob),(53,29),(59,22+bob),(62,37)],shade)
        p([(47,31),(48,25+bob),(51,31),(57,31),(59,26+bob),(60,33)],muzzle)
    else:
        o((13,36,26,47),light)
        for x,y in [(47,11+bob),(55,7+bob)]:
            o((x-4,y,x+4,y+25),light)
            o((x-1,y+4,x+2,y+18),muzzle)
    o((17,34+bob,53,51),shade)
    o((18,32+bob,53,47),body)
    o((19,33+bob,38,45),light)
    o((27,45,38+frame,54),shade)
    o((47,45,57-frame,54),body)
    o((42,28+bob,64,47+bob),body)
    if name=="cat":
        for i in range(3):
            line([(26+i*6,34+bob),(29+i*6,39+bob)],shade,2)
        line([(60,41+bob),(68,39+bob)],shade)
        line([(60,43+bob),(69,44+bob)],shade)
    o((55,37+bob,65,45+bob),light)
    o((60,38+bob,64,41+bob),muzzle)
    o((55,33+bob,57,35+bob),"#4b3f38")


def livestock(name,frame,bob,p,o,line):
    body,shade,light,muzzle=COATS[name]
    tall=name in ("alpaca","horse")
    fleeced=name in ("alpaca","sheep")
    shadow(o,48 if name in ("horse","cow") else 44)
    for i,(x,y) in enumerate([(22,52),(47,50),(27,55),(52,54)]):
        stride=(0,1,-1)[(frame+i)%3]
        line([(x,y-13),(x+stride,y-4),(x+stride+1,y)],shade if i<2 else body,4)
        line([(x+stride-1,y),(x+stride+3,y)],"#655143",2)

    if name in ("horse","cow","dog"):
        points=[(18,36),(12,31),(9,23+frame)] if name=="dog" else [(18,33),(12,41),(10,50-frame)]
        line(points,shade,4)
        x,y=points[-1]
        o((x-2,y-4,x+2,y+3),"#725748" if name!="dog" else light)
    o((14,27+bob,53,48),shade)
    o((14,25+bob,54,44),body)
    o((18,26+bob,43,35+bob),light)
    if name=="cow":
        p([(17,28),(25,27),(32,32),(28,39),(20,40),(16,36)],"#7d685d")
        o((39,35,48,45),"#918073")
        o((31,42,42,48),"#d7a39b")
    if fleeced:
        for x,y in [(21,34),(28,29),(36,29),(43,32),(29,38),(40,39)]:
            o((x-7,y-6+bob,x+7,y+5+bob),body)
            o((x-5,y-5+bob,x+4,y-2+bob),light)
    head=19+bob if tall else 32+bob
    if tall:
        p([(42,38),(51,38),(58,head+1),(50,head-3),(44,head+7)],body)
        line([(45,34),(49,22),(50,head)],"#785844" if name=="horse" else light,3)
    if name in ("cow","goat"):
        p([(49,head-6),(46,head-15),(51,head-13),(54,head-6)],"#826f59")
        p([(57,head-6),(61,head-16),(64,head-12),(61,head-5)],"#a08d72")
    elif name not in ("dog","sheep"):
        p([(50,head-5),(47,head-15),(54,head-11),(55,head-6),(59,head-13),(63,head-14),(62,head-4)],shade)
    o((47,head-8,65,head+12),light if name!="sheep" else shade)
    if name in ("dog","sheep"):
        o((43,head-7,53,head+5),shade)
    if name=="goat":
        p([(58,head+9),(64,head+9),(59,head+18)],shade)
    o((55,head+4,69,head+12),muzzle)
    o((61,head-2,63,head),"#493c34")
    o((65,head+6,67,head+8),"#6d5141")
