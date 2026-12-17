"""Wall-mounted entrances, metres. Local +Z faces the street.

The wall owns collision. Each obstruction leaves a low crawl space for the
two infected lanes at x = ±.42. Keep the first .88 m clear across ±.78.
"""


def _panel(m, color, left, bottom, right, top, z):
    m.face(color, (left,bottom,z), (left,top,z), (right,top,z), (right,bottom,z))


def _lane(m,rng):
    """The nailed-shut timber leaves are splintered below the lower brace."""
    granite, edge = '#897f70','#b3aa97'
    for side in (-1,1):
        x = side*1.03
        m.box(granite,x,1.075,.122,.194,2.15,.185)
        m.box('#736d63',x,.176,.162,.287,.352,.266)
        m.box(edge,x,2.067,.151,.278,.145,.26)
        for i in range(4):
            _panel(m,'#585550',x-.097,.555+i*.423,x+.097,.568+i*.423,.217)
    m.box(granite,0,2.234,.142,2.49,.19,.237)
    m.box('#59554d',0,2.386,.165,2.63,.115,.288)
    m.box(edge,0,2.466,.176,2.79,.061,.32)
    # A stepped stone pediment with a relief lozenge.
    for side in (-1,1):
        face = ((0,2.48,.24),(0,2.692,.24),(side*.97,2.533,.24),(side*.97,2.48,.24))
        m.face(granite, *(face if side>0 else reversed(face)))
        face = ((0,2.634,.26),(0,2.702,.285),(side*1.04,2.541,.285),(side*1.04,2.48,.26))
        m.face(edge, *(face if side>0 else reversed(face)))
    m.face('#625f55',(-.132,2.573,.29),(0,2.66,.29),(.132,2.573,.29),(0,2.502,.29))
    _panel(m,'#462b24',-.94,.98,.94,2.15,.143)
    for j in range(12):
        x = -.936+.156*j
        color = rng.choice(('#ac543b','#993e2c','#a24331','#874032'))
        y = rng.uniform(.882,.971)
        tip = x+(.035 if j%3 else .12)
        m.face(color,(x,.978,.158),(x,2.15,.158),(x+.146,2.15,.158),(x+.146,.978,.158),
               (tip,y,.158))
        m.face('#bf865a',(x,.978,.16),(tip,1.025,.16),(tip,y,.16))
    # Iron hinge straps and a brass lock plate show that the leaves are shut.
    for side in (-1,1):
        x = .74*side
        _panel(m,'#39362e',x-.194,1.982,x+.194,2.058,.176)
        x = .106*side
        _panel(m,'#573427',x-.084,1.402,x+.084,1.638,.18)
        _panel(m,'#c19452',x-.047,1.458,x+.047,1.555,.195)
    for h,slope,c in ((1.046,.095,'#b0885e'),(1.836,-.174,'#936e51')):
        m.face(c,(-.965,h,.205),(-.965,h+.13,.205),(.965,h+.13+slope,.205),(.965,h+slope,.205))
        m.face('#654730',(-.965,h,.164),(-.965,h,.205),(.965,h+slope,.205),(.965,h+slope,.164))
        for x in (-.806,-.673,.641,.816):
            y = h+.059+(.965+x)*slope/1.93
            _panel(m,'#433c35',x-.018,y-.018,x+.018,y+.018,.208)
    # House number enamel plate with a chipped corner.
    _panel(m,'#c7c1ac',1.17,1.597,1.57,1.858,.095)
    _panel(m,'#365d72',1.184,1.61,1.556,1.844,.099)
    for a,b,w,h in ((1.26,1.657,.029,.142),(1.35,1.778,.122,.024),(1.442,1.657,.03,.14)):
        _panel(m,'#e1d8c2',a,b,a+w,b+h,.103)


def _garage(m,rng):
    """The buckled shutter has pulled free of one guide."""
    rail, tin = '#3e4647','#8b9390'
    for s in (-1,1):
        x = 1.642*s
        m.box(rail,x,1.244,.136,.154,2.488,.227)
        m.box(tin,x-.052*s,1.212,.223,.04,2.424,.127)
        for j in range(3):
            y = .14+j*.216
            m.face('#cb9946',(x-.07,y,.255),(x-.07,y+.115,.255),
                   (x+.07,y+.169,.255),(x+.07,y+.054,.255))
    m.box('#4b595a',0,2.56,.179,3.545,.244,.316)
    m.box(tin,0,2.647,.317,3.566,.034,.058)
    # The kink dies away towards the roller. The bottom bar has a rusty lip.
    for a,b,lo,hi in ((-1.58,-.65,.56,.977),(-.65,1.58,.977,.846)):
        m.face('#b47441',(a,lo,.223),(a,lo+.094,.223),(b,hi+.094,.223),(b,hi,.223))
        m.face('#453c34',(a,lo,.14),(a,lo,.223),(b,hi,.223),(b,hi,.14))
        dy,dt = (2.366-lo)/14,(2.366-hi)/14
        for j in range(14):
            y,t = lo+.094+j*dy,hi+.094+j*dt
            c = '#6f7b78' if j%5==0 else '#86928c'
            m.face(c,(a,y,.198),(a,y+dy-.019,.177),(b,t+dt-.019,.177),(b,t,.198))
            m.face('#404e4f',(a,y+dy-.019,.177),(a,y+dy,.198),(b,t+dt,.198),(b,t+dt-.019,.177))

    m.box('#657070',-1.916,1.372,.098,.261,.435,.157)
    m.box('#575b54',-1.91,2.026,.081,.039,.915,.094)
    for j,c in enumerate(('#a54731','#5c9276')):
        _panel(m,c,-1.984,1.383-.119*j,-1.87,1.466-.119*j,.181)
    for i in range(8):
        x = -1.495+.017*(i%2)
        y = 1.89-.082*i
        _panel(m,'#b3a280',x,y,x+.022,y+.094,.265)
    m.box('#ab672f',-1.48,1.284,.251,.088,.121,.054)


def _breach(m,rng):
    """The sagging floor slab rests on what remains of the brick piers."""

    clay = ('#a46549','#774837','#91513a','#885442','#764234')
    # Each return is a stepped break. The narrow side faces expose actual
    # depth; neighbouring courses end at different distances from the wall.
    for s,ends in ((-1,(.826,.91,1.01,.96,.86,1.025,1.01,.963,.84,.763,.855,.791)),
                   (1,(.892,.821,.812,.93,1.04,.97,.875,.835,.956,1.01,.927,.924))):
        for i,w in enumerate(ends):
            y = i*.181
            outer = rng.uniform(1.32,1.62) if s<0 else rng.uniform(1.38,1.79)
            tip, end = s*w,s*outer
            depth = rng.uniform(.147,.22)
            x = tip+s*.29
            def face(c,*points):
                m.face(c, *(points if s>0 else reversed(points)))
            face('#63594e',(tip,y,.107),(tip,y+.181,.107),(end,y+.181,.032),(end,y,.032))
            face('#583e32',(tip,y,.079),(tip,y+.172,.079),(tip,y+.172,depth),(tip,y,depth))
            color = rng.choice(clay)
            face(color,(tip,y,depth),(tip,y+.163,depth),(x,y+.165,.142),(x,y,.142))
            if i%3!=1:
                face(rng.choice(clay),(x+s*.012,y,.134),(x+s*.012,y+.161,.134),
                     (end,y+.163,.045),(end,y,.045))
    # Fractured lintel above the hanging mass of rubble.
    ledge = ((-1.38,2.131),(-.718,2.088),(-.246,2.145),(.084,2.069),(.318,2.092),
             (.467,1.977),(1.024,1.957),(1.431,2.132))
    for (x,y),(u,v) in zip(ledge,ledge[1:]):
        m.face('#524e48',(x,y,.058),(x,y,.203),(u,v,.203),(u,v,.058))
        m.face(rng.choice(('#918676','#998e80','#80776a')),(x,y,.203),
               (x,2.384+.1*x,.037),(u,2.384+.1*u,.037),(u,v,.203))
    for i in range(4):
        x = -.637+i*.155
        y = 1.933+.028*(i%3)
        m.face('#59382c',(x,y,.148),(x-.038,2.277,.205),(x-.011,2.277,.205),(x+.026,y,.148))
    m.face('#79472d',(-.743,1.947,.172),(-.743,1.972,.172),(.361,2.062,.194),(.361,2.037,.194))
    _panel(m,'#5d5246',-1.04,1.03,1.04,2.161,.112)
    for j in range(3):
        for i in range(5):
            x = -1.053+i*.421+.103*(j%2)
            y = 1.442+j*.185+.11*x
            m.face(clay[(i+2*j)%5],(x,y,.124),(x,y+.165,.124),
                   (x+.403,y+.211,.124),(x+.403,y+.046,.124))
    lip = ((-1.214,.762),(-.819,.932),(-.546,.888),(-.175,.956),(.085,.937),
           (.361,.974),(.725,.9),(.893,.968),(1.19,.628))
    for i,((x,y),(u,v)) in enumerate(zip(lip,lip[1:])):
        m.face('#504a41',(x,y,.089),(x,y,.214),(u,v,.214),(u,v,.089))
        m.face('#776858',(x,y,.214),(x,y+.086,.23),(u,v+.086,.23),(u,v,.214))
        m.face(('#9f9787','#98907e','#8b8579')[i%3],(x,y+.086,.23),
               (x,1.455+.11*x,.167),(u,1.455+.11*u,.167),(u,v+.086,.23))
    # Exposed steel along a diagonal crack.
    m.face('#55382b',(-.941,1.06,.223),(-.94,1.092,.223),(.622,1.248,.223),(.62,1.217,.223))
    for x in (-.799,-.431,.119,.492):
        y = 1.158+.1*x
        m.face('#6b4433',(x,y-.036,.23),(x+.034,y+.22,.214),
               (x+.067,y+.22,.214),(x+.029,y-.036,.23))
    # Lying bricks and two fallen pieces of plaster at the foot of the wall.
    for x,y,w in ((-1.472,.086,.389),(-1.239,.252,.327),(1.188,.078,.345)):
        m.box(rng.choice(clay),x,y,.231,w,.17 if x<0 else .156,.219)
    for x in (-1.798,1.577):
        m.face('#7a7160',(x-.191,0,.295),(x-.154,.106,.159),(x+.129,.063,.173),(x+.205,0,.303))
        m.face('#aca090',(x-.154,.106,.159),(x-.159,.123,.047),(x+.159,.096,.039),(x+.129,.063,.173))


def _service(m,rng):
    """Sealed fire doors with a barred inspection window and a torn-out vent."""

    metal, edge = '#4a5050','#7d827d'
    m.box(metal,0,2.236,.131,2.629,.197,.21)
    for x in (-1.21,1.19):
        m.box(metal,x,1.069,.139,.179,2.138,.226)
        m.box(edge,x,1.081,.246,.12,2.121,.022)
    _panel(m,'#452c29',-1.14,.935,1.12,2.149,.142)
    for s in (-1,1):
        x = s*.569
        _panel(m,'#a34b37',x-.551,.95,x+.551,2.121,.154)
        _panel(m,'#d3b792',x-.551,1.123,x+.551,1.186,.163)
        x = s*1.003
        m.box('#833f33',x,.461,.129,.246,.922,.113)
        _panel(m,edge,x-.094,.018,x+.094,.244,.191)
        for j in range(3):
            y = .42+.134*j
            m.face('#706f63',(x-.106,y,.193),(x-.106,y+.047,.193),
                   (x+.106,y+.047+s*.06,.207),(x+.106,y+s*.06,.207))
        x = s*.536
        _panel(m,'#c79167',x-.369,1.405,x+.369,1.959,.167)
        _panel(m,'#262e2e',x-.337,1.437,x+.337,1.93,.176)
        _panel(m,'#445a59',x-.319,1.458,x+.319,1.909,.182)
        for j in range(5):
            u = x-.283+j*.134
            _panel(m,'#282f2d',u,1.44,u+.031,1.929,.197)
        for j in range(2):
            y = 1.552+j*.166
            _panel(m,'#41413b',x-.337,y,x+.337,y+.045,.208)
    m.box('#6a6355',0,.932,.157,1.83,.089,.118)
    m.box('#463b35',0,1.183,.181,.288,.305,.052)
    m.box('#a7a08f',-.132,1.245,.225,.64,.065,.04)
    _panel(m,'#eab45a',-.063,1.061,.069,1.169,.212)
    # Cable channel, bank of conduits and split exhaust louvre.
    for x in (-1.563,-1.655):
        m.box('#6a6559',x,1.293,.072,.049,2.586,.098)
    m.box('#675c4c',-.826,2.531,.068,1.727,.046,.086)
    m.box('#3d4a4a',1.692,1.678,.071,.562,.583,.108)
    for i in range(6):
        y = 1.441+i*.083
        m.face('#88918b',(1.441,y,.187),(1.441,y+.065,.134),(1.943,y+.065,.134),(1.943,y,.187))
    m.box('#6d6453',.061,2.498,.136,.547,.202,.202)
    m.box('#d3903d',.061,2.498,.243,.438,.14,.131)
    _panel(m,'#ffdb81',-.136,2.448,.257,2.548,.311)
    for x in (-.081,.061,.203):
        _panel(m,'#665447',x-.011,2.421,x+.011,2.571,.315)


def broken_opening(mesh, rng, variant):
    """0 lane gate, 1 workshop shutter, 2 collapsed masonry, 3 fire doors."""
    (_lane, _garage, _breach, _service)[variant](mesh,rng)
