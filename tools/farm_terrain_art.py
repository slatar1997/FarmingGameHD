"""Original CC0 ground, soil and connected path art for Farm Village."""
from math import hypot
from random import Random

from PIL import ImageColor

DIAMOND = [(48, 0), (96, 24), (48, 48), (0, 24)]
DIRECTIONS = [(1, 0), (0, 1), (-1, 0), (0, -1)]


def ground(u, v):
    return (48 + u - v, 24 + (u + v) * .5)


def shade(color, amount):
    return tuple(max(0, min(255, value + amount)) for value in ImageColor.getrgb(color))


def terrain(sprite, save):
    for index in range(9):
        image, polygon, oval, line = sprite(96, 48)
        locked = index in (4, 6, 7, 8)
        base = "#97b96d" if not locked else "#aeb987"
        if index == 5:
            polygon(DIAMOND, "#fff6cf")
            save("grass-5", image, [48, 24])
            continue
        polygon(DIAMOND, base)
        rng = Random(index + 52)
        for _ in range(36):
            u, v = rng.uniform(-18, 18), rng.uniform(-18, 18)
            x, y = ground(u, v)
            size = rng.uniform(1.7, 6)
            oval((x-size, y-size*.34, x+size, y+size*.34), shade(base, rng.choice([-5, -3, 4, 7])))
        for n in range(16):
            x, y = ground(rng.uniform(-20, 20), rng.uniform(-20, 20))
            if n in (3, 8):
                line([(x-2,y), (x,y+.5), (x+1,y-2)], shade(base, -17 if not locked else -9))
            else:
                oval((x,y,x+1.2,y+.7), shade(base, 14 if not locked else 7))
        save(f"grass-{index}", image, [48, 24], transparent_rgb=base)

    for bit, (u, v) in enumerate(DIRECTIONS):
        image, polygon, _, _ = sprite(96, 48)
        # Painted into the locked neighbor, fading toward the meadow.
        for width in range(16, 0, -1):
            edge = 24
            points = [(edge,-24),(edge,24),(edge-width,24),(edge-width,-24)]
            project = (lambda a,b: ground(u*a,u*b)) if u else (lambda a,b: ground(v*b,v*a))
            polygon([project(a,b) for a,b in points], (151+width*2,185-width*2,109+width*2,round(115*(17-width)/16)))
        save(f"meadow-edge-{bit}", image, [48,24])

    image, polygon, oval, line = sprite(96, 48)
    polygon([(48,1),(94,24),(48,47),(2,24)], "#806044")
    polygon([(48,1),(94,22),(48,44),(2,22)], "#996b4a")
    polygon([(48,3),(89,22),(48,42),(7,22)], "#b38155")
    for offset in (-13,-6,1,8,15):
        # Run the furrows along the isometric grid, with a shaded near side.
        start, end = ground(offset,-19), ground(offset,18)
        line([(start[0],start[1]-1),(end[0],end[1]-1)], "#d2a16a", 3)
        line([start,end], "#9d6d48", 2)
        for v in (-14,-2,14):
            x,y=ground(offset+.8,v)
            oval((x,y,x+2,y+.9),"#c49260")
    save("soil", image, [48,24])

    # Ends meet at the common edge midpoints. Interior marks never touch a seam.
    for kind, colors in [
        ("dirt",("#a89d68","#c3a676","#d3b682")),
        ("clay",("#ad906b","#bf9c76","#cda781")),
    ]:
        for mask in range(16):
            image, polygon, oval, line = sprite(96, 48)
            for half_width, color in zip((11,9,7),colors):
                oval((48-half_width*1.48,24-half_width*.69,48+half_width*1.48,24+half_width*.69),color)
                for bit, (u,v) in enumerate(DIRECTIONS):
                    if not mask & (1 << bit):
                        continue
                    polygon([ground(u*a-v*b,v*a+u*b) for a,b in [(0,-half_width),(24,-half_width),(24,half_width),(0,half_width)]],color)
            rng=Random(105+mask)
            for _ in range(11):
                u,v=rng.uniform(-19,19),rng.uniform(-19,19)
                connected=any(mask & (1 << bit) and u*a+v*b>0 and abs(u*b-v*a)<6 for bit,(a,b) in enumerate(DIRECTIONS))
                if connected or hypot(u,v)<7:
                    x,y=ground(u,v)
                    oval((x,y,x+1.7,y+.9),rng.choice(["#e3c995","#bba276","#c4a978"]))
            save(f"{kind}-road-{mask}",image,[48,24])
