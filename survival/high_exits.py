"""Raised one-way openings. Local +Z faces the street, in metres.

The runners slide over a 1.28 m sill in two lanes at x = ±.42. All
foreground fittings stay outside the middle 1.60 m of the aperture.
"""
from math import cos, sin, tau

from ruined_entry import _panel


def _shutters(m):
    """A slatted timber pair with one dropped hinge and a torn curtain."""
    # The faint crossbars of the opposite lightwell are visible between the folds.
    _panel(m,'#644c39',-.68,1.40,-.18,2.14,-1.83)
    for x in (-.646,-.426):
        for y in (1.68,1.912):
            _panel(m,'#907b5b',x,y,x+.192,y+.201,-1.82)
    _panel(m,'#5a4736',-.72,1.603,-.13,1.644,-1.81)
    box = m.box
    box('#948168',0,1.21,.096,2.39,.14,.192)
    box('#c8ad86',0,1.26,.19,2.44,.04,.022)
    box('#76513e',0,2.374,.084,2.26,.108,.165)
    box('#ab8c65',0,2.45,.102,2.42,.056,.178)
    for side in (-1,1):
        box('#a75f3c',side*1.052,1.8,.082,.104,1.04,.149)
        # A hinge, two raised rails and the bevel of every wooden slat.
        def leaf(c,l,y,r,h,z):
            def pt(u,v):
                return side*(1.091+u*.74),v-(u*.22 if side>0 else 0),z+.057*u
            quad = pt(l,y),pt(l,h),pt(r,h),pt(r,y)
            m.face(c, *(quad if side>0 else reversed(quad)))
        leaf('#4e3830',0,1.286,1,2.316,.169)
        for a in (0,.897):
            leaf('#91452e',a,1.285,a+.103,2.318,.18)
        for j in range(10):
            y = 1.32+j*.097
            leaf('#aa5939' if j%3 else '#94482c',.099,y,.903,y+.077,.178)
            leaf('#ca8b5c',.099,y,.903,y+.014,.184)
        for y in (1.34,2.15):
            leaf('#493c32',-.047,y,.306,y+.057,.193)
    # Strips of fabric hang clear of the inner edge of the sash.
    for i,c in enumerate(('#dcc698','#ab865b','#ead1a5','#a88865','#e8d7ac')):
        x = .824+i*.034
        y = (1.57,1.46,1.29,1.08,1.13)[i]
        m.face(c,(.825+.039*i,y,.205),(x,2.31,.133),(x+.034,2.31,.133),
               (.864+.039*i,y-.04,.208))
    for x,w,h in ((-.991,.24,.34),(-.74,.32,.088),(.392,.21,.072)):
        m.face('#a2bbb6',(x,2.32-h,.127),(x,2.32,.127),(x+w,2.32,.127))
    box('#70402b',-.958,1.64,.124,.076,.72,.06)


def _extractor(m):
    """Ventilation plenum with exposed impeller and a grille hanging below."""
    for i in range(6):
        y = 1.41+i*.122
        _panel(m,'#3e4d4c',-.894,y,.646,y+.05,-1.83)
    box = m.box
    box('#7c918e',.25,2.334,.084,3.34,.188,.162)
    box('#566661',.25,1.2,.086,3.34,.16,.163)
    box('#b2b7a5',.25,1.257,.17,3.34,.046,.052)
    for x in (-1.293,.9,1.857):
        box('#627875',x,1.76,.088,.105,.967,.171)
    # A radial fan occupies the undamaged half of the housing.
    _panel(m,'#273337',.95,1.275,1.81,2.25,.105)
    def wheel(r,angle,z):
        return 1.38+r*cos(angle),1.761+r*sin(angle),z
    for i in range(16):
        a,b = i*tau/16,(i+1)*tau/16
        m.face('#9daea7',wheel(.446,a,.215),wheel(.376,a,.232),
               wheel(.376,b,.232),wheel(.446,b,.215))
        m.face('#a57849',(1.38,1.761,.216),wheel(.103,b,.216),wheel(.103,a,.216))
    for j in range(6):
        t = j*tau/6
        m.face('#82938d',wheel(.085,t,.207),wheel(.334,t+.24,.18),
               wheel(.358,t-.24,.151),wheel(.085,t-.33,.199))
    for x in (1.19,1.57):
        _panel(m,'#49534c',x,1.392,x+.023,2.13,.247)
    # The disconnected grille is still hanging from its right catch.
    box('#594736',.774,1.166,.173,.109,.151,.055)
    for a,y in ((-1.53,.132),(.574,.44)):
        m.face('#646962',(a,y,.201),(a+.173,y+.746,.163),
               (a+.253,y+.758,.163),(a+.08,y+.012,.201))
    for j in range(7):
        x,y = -1.502+j*.025,.173+j*.104
        z = .205-j*.006
        m.face('#8a9994',(x,y,z),(x+.017,y+.081,z-.042),
               (x+2.144,y+.39,z-.042),(x+2.127,y+.309,z))
    for x in (-1.65,-1.51):
        box('#924c31',x,1.423,.115,.076,1.71,.079)
        box('#ad6a45',(x-1.32)/2,2.27,.115,-1.29-x,.075,.079)
        box('#723e31',x,.59,.072,.112,.119,.144)


def _loading(m):
    """Pallet transfer bay with a cast concrete dock and rubber fenders."""
    box = m.box
    box('#928670',0,.748,.078,3.59,1.015,.146)
    box('#bca685',0,1.20,.097,3.72,.16,.193)
    box('#805938',0,1.137,.194,3.74,.063,.018)
    _panel(m,'#736955',-.742,.319,.742,.92,.157)
    for s in (-1,1):
        x = s*1.577
        box('#b26638',x,1.778,.085,.205,1,.168)
        box('#59544b',x+.06*s,1.766,.184,.061,.959,.08)
        box('#393a35',s*1.207,.798,.194,.522,.615,.2)
        for i in range(6):
            _panel(m,'#5a5950',s*1.207-.203,.562+i*.089,s*1.207+.203,.605+i*.089,.298)
        for j in range(3):
            y = 1.36+j*.172
            m.face('#ecc06d',(x-.1,y,.183),(x-.1,y+.084,.183),(x+.1,y+.145,.183),(x+.1,y+.061,.183))
    # Rusty door slide and counterweight chain above two strapped cartons.
    box('#615140',0,2.394,.083,3.56,.268,.159)
    box('#ca803e',0,2.292,.17,3.72,.074,.054)
    for x in (-1.23,1.23):
        box('#494640',x,2.482,.177,.244,.203,.05)
    for x,y,w,h,z,c in ((1.14,1.28,.558,.42,.22,'#ae7645'),(1.226,1.7,.414,.306,.174,'#c1905d'),
                        (-1.255,1.28,.36,.577,.224,'#8a6445')):
        box(c,x,y+h/2,z/2,w,h,z)
        _panel(m,'#d7b685',x-.041,y,x+.041,y+h,z+.005)
        _panel(m,'#d5c7a3',x+.067,y+.038,x+w*.46,y+.109,z+.006)
    for j in range(10):
        y = 1.404+.086*j
        _panel(m,'#cfab72',-1.052,y,-1.014+j%2*.019,y+.074,.175)


def _clerestory(m):
    """A long ribbon window, with blue safety panes and bent aluminium blinds."""
    _panel(m,'#3c5759',-.748,1.4,.748,1.587,-1.83)
    _panel(m,'#172d34',.094,1.4,.644,2.082,-1.83)
    _panel(m,'#778b80',-.565,2.07,-.061,2.127,-1.83)
    box = m.box
    # Slim vertical mullions, a continuous head rail and pale ceramic tiles.
    for side in (-1,1):
        x = 1.436*side
        _panel(m,'#4a747d',x-.423,1.264,x+.423,2.35,.128)
        _panel(m,'#93b8bc',x-.4,2.087,x+.4,2.314,.133)
        for u in (.969,1.875):
            box('#c5c8bd',u*side,1.805,.099,.069,1.056,.14)
        _panel(m,'#c3ccc4',x-.421,2.024,x+.421,2.084,.156)
        for i in range(5):
            y = 1.305+.14*i
            _panel(m,'#689099',x-.4,y,x+.4,y+.113,.134)
    box('#bcc7bf',0,2.38,.092,3.836,.107,.171)
    box('#a8b7b1',0,1.22,.103,3.84,.12,.189)
    box('#2a8785',0,1.046,.043,3.82,.187,.081)
    for i in range(12):
        x = -1.905+.319*i
        _panel(m,'#d3d6ca',x,.702,x+.311,.942,.045)
    # A buckled top rail has dropped into the rightmost pane.
    for j in range(7):
        y = 2.288-j*.088
        z = .207+j*.008
        m.face('#c8d1bf',(.896,y-.073,z),(.896,y,z-.032),
               (1.827,y-.433,z-.032),(1.827,y-.506,z))
    for x,w,h in ((-.909,.32,.061),(-.675,.14,.095),(.48,.306,.083),(.791,.136,.18)):
        m.face('#9cbdb9',(x,2.327,.157),(x+w,2.327,.157),(x+w,2.327-h,.157))
    for x,h in ((-.899,.18),(-.956,.433)):
        m.face('#87a9ad',(x,1.281,.166),(x,1.281+h,.166),(x+.092,1.281,.166))


def high_opening(mesh, variant):
    (_shutters, _extractor, _loading, _clerestory)[variant](mesh)
