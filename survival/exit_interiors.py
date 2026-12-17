"""Street-side openings lead to recessed, solid-sided service spaces."""
from wall_openings import OPENINGS, ROOM_DEPTH


def interior(m, variant):
    left, y, right, top = OPENINGS[variant]
    plaster = ('#806a53','#566361','#8d785f','#456164','#555d4f','#806444',
               '#495655','#686962','#916f52','#667675','#8d755b','#648081')[variant]
    floor = ('#786755','#676461','#6e5c49','#596969')[variant%4]
    # The threshold and side returns meet the cut through the actual wall.
    # Leave side passages behind the piers for the two crawling lanes.
    back, span = -ROOM_DEPTH, 2.66
    ceiling = 2.5
    m.face('#57554e',(-span,y,back),(-span,ceiling,back),(span,ceiling,back),(span,y,back))
    m.rect(floor,y+.003,0,back/2,2*span,ROOM_DEPTH)
    m.rect(floor,y+.003,(left+right)*.5,.075,right-left,.15)
    m.rect('#363737',ceiling,0,back/2,-2*span,ROOM_DEPTH)
    for side,edge in ((-1,left),(1,right)):
        x = span*side
        face = ((x,y,back),(x,y,0),(x,ceiling,0),(x,ceiling,back))
        m.face(plaster,*(face if side>0 else reversed(face)))
        m.box(plaster,(x+edge)*.5,(ceiling+y)*.5,-.217,abs(x-edge),ceiling-y,.39)
        m.box('#48443d',edge+side*.055,(top+y)/2,-.164,.11,top-y,.32)
        m.box('#393a38',side*1.56,y+.465,-.488,1.34,.93,.14)
        m.box('#6a6961',side*.95,y+.45,-.382,.10,.90,.17)
    m.box(plaster,(left+right)*.5,(ceiling+top)*.5,-.157,right-left,ceiling-top,.30)
    # Break up the floor with seams, sill wear and the runners of the hoist.
    for z in (-.34,-1.10):
        m.rect('#393933',y+.005,0,z,3.8,.018)
    if variant in (1,10):
        for x in (-.83,.83):
            m.rect('#be9556',y+.007,x,-.81,.068,1.87)
    if variant in (0,2,5,8,10):
        # A stack of cargo and a shelf have different parallax from the wall.
        for side in (-1,1):
            x=side*1.26
            m.box('#574738',x,y+.52,-.242,.62,1.04,.34)
            for j in range(3):
                m.box('#ad8357',x,y+.167+.33*j,-.072,.60,.292,.088)
                m.box('#dac39a',x-.06,y+.167+.33*j,-.023,.079,.291,.012)
            m.box('#958470',side*.78,y+.12,-1.74,.49,.24,.18)
        m.box('#504330',.03,y+.58,-1.81,1.88,.075,.077)
        for x in (-.84,.84):
            m.box('#75614b',x,y+.5,-1.81,.06,1,.07)
        if variant==10:
            m.box('#a7734f',-.34,y+.785,-1.69,.52,.32,.282)
            m.box('#d6b477',-.4,y+.785,-1.537,.09,.32,.015)
    elif variant in (3,7,11):
        # Insulated cabinets with handles, kick plates and a wall stripe.
        m.box('#498887',0,y+.52,-1.84,4.8,.14,.032)
        for j in range(3):
            x=-1.16+j*.39
            m.box('#737e79',x,y+.47,-1.725,.38,.94,.22)
            m.box('#b1b1a0',x,y+.49,-1.607,.345,.83,.025)
            m.box('#4d5351',x+.106,y+.51,-1.58,.031,.142,.045)
            for k in range(3):
                m.box('#535856',x,y+.17+k*.041,-1.589,.254,.021,.012)
    else:
        # Return pipes are recessed well behind the damaged guard grille.
        for i in range(3):
            h=y+.27+.197*i
            m.box(('#997152','#859190','#596968')[i],0,h,-1.773,3.47,.099,.13)
            for x in (-.67,.79):
                m.box('#b9af94',x,h,-1.775,.059,.138,.151)
    m.box('#3c3930',.32,y+1.145,-.96,.67,.084,.16)
