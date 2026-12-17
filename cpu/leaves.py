"""Four individual plane-tree blades. The top-left to bottom-right
diagonal follows the petiole and midrib, where the mesh folds."""
import numpy as np


Y, X = np.indices((256, 256), dtype=np.float32)
# Half an outline, from the central point to the basal notch. Prominent
# teeth are also the endpoints of the second-order veins.
MARGIN = np.array([
    (251,251), (221,199), (229,194), (211,164), (195,150), (207,146),
    (177,119), (145,90), (180,93), (219,95), (208,83), (224,72),
    (242,55), (235,50), (246,12), (221,19), (193,14), (195,26),
    (153,19), (137,31), (117,32), (126,6), (92,17), (88,10),
    (65,14), (62,27), (51,20), (45,39), (55,55)], dtype=np.float32)


def blade(tile, seed, color, notch, spread):
    rng = np.random.default_rng(seed)

    def grain(n):
        field = rng.normal(size=(n+1,n+1))
        x, y = X*(n/256), Y*(n/256)
        i, j = x.astype(int), y.astype(int)
        a, b = x-i, y-j
        return ((1-b)*((1-a)*field[j,i]+a*field[j,i+1]) +
                b*((1-a)*field[j+1,i]+a*field[j+1,i+1]))

    # Small undulations between teeth leave the tips intact.
    x = X + grain(21)*.47 + grain(76)*.33
    y = Y + grain(21)*.47 + grain(76)*.33
    inside = np.zeros_like(X, dtype=bool)
    veins = np.zeros_like(X)
    ridge = np.zeros_like(X)

    def rib(a, b, width, strength):
        dx, dy = b-a
        length = np.hypot(dx,dy)
        t = np.clip(((x-a[0])*dx + (y-a[1])*dy)/(length*length),0,1)
        d = np.hypot(x-a[0]-dx*t, y-a[1]-dy*t)
        w = width*(1-.75*t)
        np.maximum(veins, strength*np.clip(w+.55-d,0,1),out=veins)
        np.maximum(ridge, strength*np.exp(-d/(width*2+1)),out=ridge)

    base = MARGIN[-1]
    for side in (0,1):
        edge = MARGIN.copy()
        edge[7] += notch
        edge[20,0] += spread
        edge[1:-1] += rng.uniform(-4,4,(len(edge)-2,2))
        if side:
            edge = edge[:,::-1]
        for a,b in zip(edge,edge[1:]):
            # Even/odd crossing rule for the deeply recessed side lobes.
            dx, dy = b-a
            if dy:
                inside ^= ((y<a[1]) != (y<b[1])) & (x<a[0]+(y-a[1])*dx/dy)
        for tip, teeth, width in ((0,[5,2],1.6),(14,[18,9,16,12],1.23),(21,[24,23],.9)):
            end = edge[tip]
            if side or tip:
                rib(base,end,width,1)
            for index in teeth:
                dst = edge[index]
                start = base+(end-base)*(.58*np.dot(dst-base,end-base)/np.dot(end-base,end-base))
                rib(start,dst,.78,.80)
                # Fine lateral veins fork from the stronger secondaries.
                for j in (-1,1):
                    rib(start*.42+dst*.58, (dst+edge[index+j])*.5,.38,.47)

    # Keep the tapered point on the fold even after edge displacement.
    inside |= (X==Y) & (X>=55) & (X<=251)
    # Slender ochre stalk lights up through the notch.
    stem = (np.abs(Y-X)<3.5) & (X+Y<=111) & (X>0) & (Y>0)
    discolored = np.maximum(0,grain(42)+grain(9)*.57-2.1)
    mottling = 6*grain(6) + 3.7*grain(27) + 3*grain(92) + rng.normal(0,2,X.shape)
    tone = mottling + (X+Y-235)*.063 + 8*(X>Y) - 4 - 11*ridge
    albedo = (np.array(color) + tone[...,None]*[1.18,1,.43] +
              veins[...,None]*[72,48,19] + discolored[...,None]*[27,-31,-13])
    tile[inside,:3] = albedo[inside].clip(0,255)
    tile[stem,:3] = [163,153,66]
    tile[inside|stem,3] = 255


def foliage():
    result = np.zeros((512,512,4), dtype=np.float32)
    shapes = ((49,(85,148,44),-8,4), (853,(112,162,49),14,-10),
              (792,(69,132,55),-17,-12), (104,(104,153,43),6,9))
    for k, args in enumerate(shapes):
        x, y = k%2*256, k//2*256
        blade(result[y:y+256,x:x+256], *args)
    return result
