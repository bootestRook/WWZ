"""Offline material baker for the CPU renderer. Run with Python + NumPy."""
from pathlib import Path
import numpy as np
from leaves import foliage
from facades import highrise

N = 512
Y, X = np.indices((N,N), dtype=np.float32)
rng = np.random.default_rng(73265)


def noise(nx, ny=None):
    """Tileable, smooth value noise. All lighting detail is in world space."""
    ny = ny or nx
    f = rng.uniform(-1, 1, (ny, nx))
    u, v = X*(nx/N), Y*(ny/N)
    a, b = u.astype(int), v.astype(int)
    i, j = (a+1)%nx, (b+1)%ny
    u, v = u-a, v-b
    u, v = u*u*(3-2*u), v*v*(3-2*v)
    return (f[b,a]*(1-u)+f[b,i]*u)*(1-v)+(f[j,a]*(1-u)+f[j,i]*u)*v


def distributed(x, y, cols, rows):
    return rng.uniform(-1,1,(rows,cols))[y.astype(int)%rows,x.astype(int)%cols]


def mineral():
    # Four channels of related surface detail. 8 m per repeat on the ground.
    grain = rng.normal(0, 1, (N,N))
    grit = noise(192)
    pores = noise(72)
    coarse = noise(25)
    stain = noise(6)
    pale = 233 + 3*grain + 7*grit + 6*pores + 6*coarse + 7*stain
    pale -= (grit < -.76)*14 + (pores < -.69)*10
    pale -= np.maximum(0,noise(91,4)-.4)*22
    road = 211 + 15*grain + 17*grit + 11*pores + 7*coarse + 14*stain
    # Fine tar repairs follow an irregular seam instead of a square grid.
    seam = np.abs(noise(7)+.19*coarse+.048*pores+.025*grit)
    road -= np.clip(1-seam*38,0,1)*67*np.clip(1+stain*3,0,1)
    stone = 227 + 6*grain + 12*grit + 10*pores + 8*stain
    row = Y//32
    u = (X+(row%2)*32)%64
    v = Y%32
    stone += distributed((X+(row%2)*32)//64,row,8,16)*11
    stone -= (u==0)*76 + (v==0)*88 + (u==63)*18 + (v==31)*14
    stone += (u==1)*21 + (v==1)*21
    metal = 236 + noise(94,8)*7 + noise(200,72)*7 + grain*2 + stain*9
    return np.stack([pale,road,stone,metal],axis=2)


def elevation(kind):
    # Each repeating elevation has 4x4 distinct bays. Bake joint relief,
    # jambs, reveals, sun shades and blinds, leaving the glass mask in A.
    u, v = X%128, Y%128
    i, j = X//128, Y//128
    seed = distributed(i,j,4,4)
    weather = noise(13)*5+noise(68)*4+rng.normal(0,1.8,X.shape)
    streak = noise(142,7)
    out = np.zeros((N,N,4), dtype=np.float32)
    def fill(mask, color, value=0, glass=0):
        out[mask,:3] = np.array(color) + (value[mask,None] if isinstance(value,np.ndarray) else value)
        out[mask,3] = glass
    def rect(x0,y0,x1,y1,color,value=0):
        fill((u>=x0)&(u<x1)&(v>=y0)&(v<y1),color,value)

    if kind=='brick':
        course=Y//4
        t=(X+(course%2)*8)
        grain=distributed(t//16,course,32,128)*18 + weather
        fill(X>=0,(166,82,59),grain+streak*8)
        fill((t%16==0)|(Y%4==0),(171,130,103),grain*.35)
        rect(10,108,118,118,(200,168,132),weather)
        rect(14,110,114,112,(117,78,58),weather)
        rect(8,26,120,32,(230,202,166),weather)
        rect(12,19,116,26,(97,63,49),weather)
        rect(0,0,128,3,(93,57,47))
        rect(0,3,128,6,(211,174,137),weather)
        w,l,h=43,32,108
    elif kind=='limestone':
        fill(X>=0,(227,212,183),weather+streak*6)
        fill((v%21==0)|(u<2),(171,149,126),weather)
        rect(5,0,10,128,(194,169,139),weather)
        rect(10,0,13,128,(245,229,196),weather)
        rect(115,0,119,128,(167,140,117),weather)
        rect(15,5,114,27,(125,107,90),weather)
        rect(18,6,112,23,(190,164,134),weather)
        rect(10,26,118,32,(251,234,210),weather)
        rect(10,112,118,118,(156,133,110),weather)
        rect(0,121,128,125,(249,233,204),weather)
        w,l,h=45,32,112
    elif kind=='office':
        fill(X>=0,(144,163,173),weather*.35+seed*6)
        rect(0,0,128,6,(57,77,86))
        rect(0,6,128,27,(74,106,123),streak*6+weather*.6)
        rect(0,8,128,10,(149,168,167))
        rect(0,117,128,123,(80,93,102))
        rect(0,123,128,128,(179,192,195))
        rect(1,0,5,128,(228,227,211))
        rect(6,0,10,128,(47,65,73))
        w,l,h=53,29,116
    else:
        w,l,h=64,0,128

    # Adjustable roller blinds and reflected light strips break up the grid.
    x=np.abs(u-64)
    recess=np.minimum(w-x, np.minimum(v-l,h-v))
    inside=recess>=0
    glow=kind=='room'
    fill(inside,(20,30,36),weather*.2)
    if not glow:
        fill(inside&(recess<=2),(76,71,62))
        fill(inside&(v>=h-9),(43,43,44))
        fill(inside&(x>w-8),(41,47,52))
    glass=inside if glow else recess>6
    if kind=='office':
        fill(glass,(57,93,114),seed*20+(v-l)*.24+streak*4,150)
    elif glow:
        fill(glass,(41,42,45),seed*17+v*.09+streak*3,144)
    else:
        fill(glass,(51,65,77),seed*14+(v-l)*.22+streak*5,125)
    # Interior silhouettes, curtain folds, lit panes, transoms.
    fill(glass&(seed>.65),(150,109,67),v*.29+streak*8,100)
    fill(glass&(seed>.60)&(np.abs(v-86)<2)&(x<28),(253,223,166),0,75)
    curtain=(x>w-21+streak*2)&(seed<-.15)
    fill(glass&curtain,(145,135,120),streak*15+v*.11,137)
    blinds=glass&(seed>=-.15)&(seed<.59)&(v>h-13-seed*108)
    fill(blinds,(172,154,126),weather*.4-(v%4<1)*36,131)
    if not glow:
        fill(glass&((x<2.4)|(np.abs(v-h+25)<2)),(34,40,42))
        fill(glass&((u==67)|(v==h-22)),(132,122,104))
        fill(inside&(recess<1.2),(32,38,39))
    fill(glass&(v<l+15)&(x>5),(32,40,42),seed*9,104)
    return out


def retail():
    """Two continuous rows of shop displays, viewed with shallow parallax."""
    v=Y%256
    u=X%128
    out=np.empty((N,N,4),dtype=np.float32)
    wall=42 + 18*noise(8) + 45*(Y>=256) + 8*noise(140,5)
    wall += np.clip(1-np.abs(u-64)/(12+(225-v)*.33),0,1)*72
    out[:,:,:3]=wall[:,:,None]*[1.14,.91,.68]
    out[:,:,3]=133
    def panel(x,y,w,h,color):
        out[y:y+h,x:x+w,:3]=color
    palette=[(178,113,66),(99,126,124),(224,198,134),(133,55,33),(67,88,104)]
    for y in (0,256):
        for x in range(0,512,128):
            panel(x,y,6,256,(35,33,32))
            panel(x+6,y,2,256,(174,139,87))
            panel(x+12,y+44,112,25,(50,43,39))
            if (x//128+y//256)%2:
                # Framed art print set into the back wall.
                panel(x+30,y+78,74,104,(58,42,31))
                panel(x+34,y+82,66,96,(225,191,132))
                panel(x+39,y+87,56,86,(59,105,108))
                disc=(X-x-66)**2+(Y-y-140)**2<19**2
                out[disc,:3]=(251,183,93)
                for h,w in [(94,27),(100,40),(106,18)]:
                    panel(x+48,y+h,w,2,(245,217,167))
            else:
                for h in (64,103,142):
                    panel(x+15,y+h,106,6,(47,38,29))
                    panel(x+15,y+h+5,106,2,(219,171,95))
                    for j in range(6):
                        panel(x+20+j*16,y+h+7,13,rng.integers(9,26),palette[rng.integers(5)])
            panel(x+49,y+206,33,4,(255,247,196))
            panel(x+16,y+224,98,3,(202,157,90))
    halo=np.exp(-((u-65)**2+(v-208)**2)*.003)
    out[:,:,:3]+=halo[:,:,None]*[133,106,72]
    out[:,:,3]-=halo*68
    return out


def weathering():
    """Tiling dirt, vertical streaks, cracked substrate and eroded patches."""
    grit = rng.normal(0, 1, (N,N))
    grime = sum(noise(n)*k for n,k in [(3,.38),(8,.32),(17,.24),(39,.19),(87,.15),(181,.13)])
    streaks = noise(183,5)*.44 + noise(61,4)*.33 + noise(19,3)*.17 + .2*grime
    def fissures(n, width):
        seam = abs(noise(n)+.16*noise(4*n)+.043*noise(n*11)+.022*noise(185))
        return np.clip(1-seam*width,0,1)
    cut = np.maximum(fissures(7,23),fissures(17,16)*.73)
    cut *= np.clip(.55 + noise(5)*1.54, 0, 1)
    flake = .48*noise(8)+.29*noise(27)+.16*noise(72)+.17*noise(164)+.072*grit
    return np.stack([125+172*grime+14*grit,128+208*streaks,254*cut,127+196*flake],axis=2)


def bake():
    # Mip chains are contiguous. The renderer uses one lookup per surface.
    result=bytearray()
    # In surface.h order. Filter the foliage with premultiplied alpha
    # so its transparent background cannot darken the edge of a leaf.
    leaves=foliage()
    for material in [mineral(), *(elevation(k) for k in ('brick','limestone','office')),
                     *(highrise(k,X,Y,rng) for k in ('bronze','ribbon','jade','clay')),
                     elevation('room'), retail(), leaves]:
        tile=material.clip(0,255)
        for level in range(4):
            result.extend(tile.round().astype('uint8').tobytes())
            if level==3:
                break
            if material is leaves:
                tile[:,:,:3]*=tile[:,:,3:]
            tile=(tile[::2,::2]+tile[1::2,::2]+tile[::2,1::2]+tile[1::2,1::2])*.25
            if material is leaves:
                tile[:,:,:3]/=np.maximum(tile[:,:,3:],.001)
    Path(__file__).with_name('materials.bin').write_bytes(result)
    # Only WebGPU consumes this layer. Keep the eleven software layers intact.
    tile=weathering().clip(0,255)
    masks=bytearray()
    for _ in range(4):
        masks.extend(tile.round().astype('uint8').tobytes())
        tile=(tile[::2,::2]+tile[1::2,::2]+tile[::2,1::2]+tile[1::2,1::2])*.25
    Path(__file__).with_name('weather.bin').write_bytes(masks)


if __name__=='__main__':
    bake()
