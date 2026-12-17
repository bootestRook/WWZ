"""Four wall-mounted crawl spaces. Metres, ground at Y=0, street towards +Z."""
from math import cos, sin, tau

from avenue import Mesh as Tubes
from street_detritus import attach
from ruined_entry import _panel


def _drain(m):
    """Wharf culvert. Cut granite with a mossy waterline and broken trash rack."""
    def arc(t, r, z):
        return (1.33*r*cos(t),1.145*r*sin(t),z)

    # Radiating stones and a deeper keystone. The blackened underside of the
    # vault runs all the way around the opening, including the springing.
    mortar, wet = '#4c5149','#40504d'
    for i in range(15):
        a,b = i*tau/30,(i+1)*tau/30
        z = (.183,.173,.191,.18)[i%4]
        r = 1.39 if i==7 else 1.27
        stone = ('#858677','#aa9e85','#9b9585','#c2b59a')[i%4]
        if i<2 or i>12:
            stone = '#647469' if i%2 else '#5f6b5e'
        # Spandrels close the rectangle above the arched bore.
        p,q = arc(a,1,.069),arc(b,1,.069)
        m.face('#454740',q,(q[0],1.15,.069),(p[0],1.15,.069),p)
        m.face(wet,arc(a,1,.069),arc(b,1,.069),arc(b,1,z),arc(a,1,z))
        m.face(mortar,arc(a,1,z),arc(b,1,z),arc(b,r,z),arc(a,r,z))
        a += .006
        b -= .006
        m.face(stone,arc(a,1,z+.006),arc(b,1,z+.006),arc(b,r,z+.006),arc(a,r,z+.006))
        m.face('#707164',arc(a,r,z+.006),arc(b,r,z+.006),arc(b,r,.02),arc(a,r,.02))
    # The central bars have sheared off where they met the cross member.
    for side in (-1,1):
        for x,y,foot in ((.16,1.14,.91),(.48,1.08,.93),(.876,.89,.12),(1.1,.68,.01)):
            x *= side
            m.face('#765136',(x-.019,foot,.146),(x-.036,y,.153),
                   (x+.018,y,.153),(x+.035,foot,.146))
        for i in range(4):
            x = side*(1.344+i*.074)
            h = (.39,.173,.461,.282)[i]
            m.face('#425b49',(x-.023,0,.21),(x-.013,h,.21),(x+.026,h*.58,.21),(x+.029,0,.21))
        m.box('#797a6b',side*1.485,.083,.112,.797,.166,.222)
    m.box('#655642',0,.943,.146,1.964,.068,.059)
    _panel(m,'#97704c',-.978,.95,.978,.972,.18)
    # Water pooled on the sill, with two broken lines of reflected light.
    m.rect('#505f59',.006,0,-.6,2.5,1.54)
    for x,z,w in ((-.76,-.07,.46),(-.257,-.605,.129),(.171,-.13,.407),(.61,-.45,.112)):
        m.rect('#88928a',.008,x,z,w,.022)


def _shop(m):
    """The upper bracket still holds. A buckled rack props up the striped awning."""
    _panel(m,'#504a3c',-1.491,.962,1.491,2.43,.079)
    for x,y in ((-1.5,.04),(1.5,.018)):
        m.box('#426561',x,1.19+y,.064,.146,2.38,.117)
        m.box('#776d55',x,.128,.106,.235,.256,.172)
    # Uprights of the broken rack, side crates and remaining stock.
    for side in (-1,1):
        for j in range(3 if side<0 else 4):
            x = side*(1.24+.056*(j%2))
            y = .041+.255*j
            _panel(m,'#684935',x-.257,y,x+.257,y+.244,.148)
            for f in (.022,.144):
                _panel(m,'#ab8051',x-.252,y+f,x+.252,y+f+.073,.161)
            _panel(m,'#cb9b65',x-.166,y,x-.098,y+.243,.175)
    m.face('#938069',(-.993,.9,.206),(-.993,.976,.206),(1.133,1.021,.206),(1.133,.945,.206))
    m.face('#584936',(-.993,.90,.121),(-.993,.90,.206),(1.133,.945,.206),(1.133,.945,.121))
    for i in range(7):
        x = -.922+.234*i
        y = .98+.021*(x+1)
        high = y+(.309,.222,.261)[i%3]
        _panel(m,('#8f5036','#5f7873','#b18956')[i%3],x,y,x+.164,high,.153)
        _panel(m,'#d2b88e',x,y+.066,x+.164,y+.129,.157)

    m.box('#3f5953',0,2.445,.108,3.67,.163,.19)
    m.box('#b7ad91',0,2.509,.191,3.744,.039,.062)
    # Different tensions on the two arms make a long diagonal crease. Give
    # each strip a hanging scallop, except where the end has ripped away.
    def fold(i):
        x = -1.71+i*.285
        y = 1.161+.058*abs(i-9)+.036*max(0,2-i)
        return (x,2.435,.148),(x+.065,1.935-.019*i,.177),(x+.102,y,.216)
    for i in range(12):
        a,b,c = fold(i)
        d,e,f = fold(i+1)
        m.face(('#d7c9a6','#b54934')[i%2],a,d,e,b)
        m.face(('#baac8d','#913929')[i%2],b,e,f,c)
        x,y,z = c
        u,v,_ = f
        if i==8:
            m.face('#bdaf8d',(x,y-.139,.218),c,f)
            continue
        p = (x+.5*(u-x),(y+v)/2-.176,.219)
        m.face(('#e0cea2','#c65036')[i%2],(x,y-.098,.218),c,f,(u,v-.098,.218),p)
    m.face('#826b4a',(-1.54,.194,.196),(-1.54,.29,.196),(-.89,1.02,.202),(-.836,.951,.202))


def _pipes(m):
    """Bent diamond mesh fastened to the pipe chase above a torn lower bay."""
    _panel(m,'#2b3736',-1.058,.96,1.058,2.121,.082)
    # Two sets of diagonal strips, clipped against the frame.
    for sign in (-1,1):
        for i in range(15):
            x = -2.066+.218*i
            a,b = max(-1.034,x),min(1.034,x+1.105)
            p,q = .953+(a-x),.953+(b-x)
            if sign<0:
                a,b,p,q = -b,-a,q,p
            z = .129+.007*sign
            m.face('#8a9186' if sign>0 else '#667267',
                   (a,p,z),(a,p+.031,z),(b,q+.031,z),(b,q,z))
    iron,steel = '#505956','#939a90'
    m.box(iron,0,2.114,.105,2.25,.11,.143)
    for s in (-1,1):
        m.box(iron,s*1.082,1.072,.105,.107,2.144,.143)
        m.box(steel,s*1.082,.182,.116,.175,.1,.175)
        m.face('#707973',(s-.05,.96,.177),(s+.05,.96,.177),
               (s*.867+.015,.296,.216),(s*.867-.043,.296,.216))
    m.face('#899387',(-1.072,.881,.184),(-1.072,.967,.184),(1.072,1.048,.184),(1.072,.962,.184))
    m.face(iron,(-1.072,.881,.099),(-1.072,.881,.184),(1.072,.962,.184),(1.072,.962,.099))

    tubes = Tubes()
    for x,y,r,c in ((-1.391,2.304,.095,'#538180'),(1.362,2.525,.049,'#b07442')):
        d = 1 if x<0 else -1
        path = ((x,.006,.108),(x,y-.199,.108),(x+.056*d,y-.056,.108),
                (x+.199*d,y,.108),(1.756*d,y,.108),(1.756*d,y,-.018))
        for a,b in zip(path,path[1:]):
            tubes.tube(a,b,r,r,c,6)
        for h in (.229,1.867):
            tubes.tube((x,h,.108),(x,h+.083,.108),r+.02,r+.02,steel,6,True)
    tubes.tube((1.711,.011,.094),(1.711,1.756,.094),.063,.063,'#958f79',6,True)
    tubes.tube((1.711,1.756,.094),(1.711,1.756,-.013),.074,.074,iron,6)
    # Handwheel with a cast rim and three spokes.
    def wheel(t,r):
        return (-1.391+r*cos(t),1.124+r*sin(t),.228)
    for i in range(12):
        a,b = i*tau/12,(i+1)*tau/12
        m.face('#c14a2e',wheel(a,.232),wheel(b,.232),wheel(b,.284),wheel(a,.284))
        if i%4==0:
            m.face('#b95131',wheel(a,.04),wheel(a+.41,.04),wheel(a+.11,.247),wheel(a-.069,.247))
    tubes.tube((-1.391,1.124,.112),(-1.391,1.124,.239),.089,.055,'#ba6237',7,True)
    attach(m,tubes)


def _quarantine(m):
    """An isolation bay patched with zinc sheets, barricade planks and sandbags."""
    for x in (-1.371,1.371):
        m.box('#837f6e',x,1.19,.07,.169,2.38,.133)
        m.box('#516761',x,2.266,.12,.306,.127,.16)
    m.box('#687774',0,2.428,.091,3.024,.141,.157)
    _panel(m,'#64695d',-1.322,.939,1.322,2.372,.118)
    for i in range(13):
        x = -1.3+i*.2
        m.face('#81968b',(x,.946,.124),(x,2.358,.124),(x+.049,2.358,.145),(x+.049,.946,.145))
        _panel(m,'#a8ae98',x+.049,.947,x+.18,2.358,.145)
    # Rough timber braces, lock-down beam and two opposing piles of bags.
    for s in (-1,1):
        m.face('#8e6443',(-1.328,1.611-.546*s,.157),(-1.328,1.816-.546*s,.157),
               (1.328,1.816+.546*s,.157),(1.328,1.611+.546*s,.157))
    m.box('#8c7255',0,1.003,.147,2.75,.173,.127)
    for s in (-1,1):
        for j in range(5 if s<0 else 4):
            for k in range(2 if j<3 else 1):
                x = s*(1.124+.491*k+.076*(j%2)+.141*(j>=3))
                y = .004+j*.228
                w = .272-.017*(j%2)
                p,q = (x-w,y+.103,.184),(x+w,y+.135,.184)
                a,b = (x-w*.77,y,.176),(x+w*.83,y+.014,.176)
                c,d = (x-w*.79,y+.229,.166),(x+w*.74,y+.244,.166)
                u,v = (x-w*.65,y+.133,.225),(x+w*.72,y+.149,.225)
                m.face(('#8a7753','#746753','#957e59')[(j+k)%3],a,p,u,v,q,b)
                m.face('#a69367',p,c,u)
                m.face('#b6a475',u,c,d,v)
                m.face('#8c805d',v,d,q)
    # Red isolation roundel on an enamel square, readable without lettering.
    _panel(m,'#46453c',-.446,1.196,.446,2.164,.177)
    _panel(m,'#dfd9be',-.409,1.231,.411,2.127,.181)
    m.face('#ae3826',*((.351*cos(i*tau/16),1.685-.351*sin(i*tau/16),.19) for i in range(16)))
    _panel(m,'#fff3d9',-.248,1.615,.248,1.756,.194)
    for x in (-.35,.35):
        for y in (1.286,2.065):
            _panel(m,'#665747',x-.017,y-.017,x+.017,y+.017,.191)


def low_opening(mesh, variant):
    """0 culvert, 1 shop awning, 2 service fence, 3 quarantine bay."""
    (_drain, _shop, _pipes, _quarantine)[variant](mesh)
