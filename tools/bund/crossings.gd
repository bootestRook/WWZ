extends RefCounted

func build(g) -> void:
	g.zone("Square")
	# Split the main boulevard around the sunken metro court.
	for block in [
		[367,212,418,248,14], [373,217,399,240,32], [379,267,424,298,8],
		[360,313,395,329,6], [347,353,382,376,13], 
		[540,278,594,296,6], [570,348,598,379,8],
		[598,348,611,379,18], [343,419,362,445,12], [578,377,595,381,8],
		[301,199,315,235,8], [293,355,317,381,11], [318,480,325,493,5],
		[597,477,613,503,12], [380,387,398,388,6]
	]:
		g.box(block[0],block[1],block[2],block[3],0,block[4],"wall" if block[4]>10 else "slab")
	for x in [555]:
		g.box(x,355,x+10,382,0,3,"glass")
		g.box(x+2,355,x+4,382,3,6,"slab")
	g.box(617,238,620,255,0,12,"concrete")
	g.box(639,206,651,245,0,22,"slab")
	g.box(648,266,660,280,0,9,"slab")
	g.box(526,210,542,236,0,6,"glass")
	g.box(429,223,432,247,0,3,"concrete")
	g.box(334,353,347,376,5.1,13,"wall")
	g.box(333,353,336,376,0,5.1,"concrete")
	g.box(417,364,427,375,0,2,"concrete")
	g.box(515,321,523,330,0,2,"slab")
	# Deep plots between the main roads. The ground floors include passages
	# so players can cross between blocks before reaching the next junction.
	for lot in [[263,359,278,381,15],[328,202,336,240,11],[307,291,353,315,19],
			[369,179,409,196,8],[489,191,531,208,22],[522,301,543,310,6],
			[278,134,295,140,7],[317,44,341,95,15],[313,100,340,126,9],
			[614,46,640,132,24],[177,186,195,202,9],[102,201,142,209,8],
			[53,193,80,209,7],[873,377,883,391,8],
			[640,334,655,374,13],[642,418,661,462,17],
			[343,456,359,468,6],[597,553,606,592,5],[316,558,336,579,9]]:
		var x: int = lot[0]
		var z: int = lot[1]
		var u: int = lot[2]
		var v: int = lot[3]
		if u-x > 30:
			g.box(x,z,x+9,v,0,5,"concrete")
			g.box(u-9,z,u,v,0,5,"concrete")
			g.box(x,z,u,v,5,lot[4]+2,"wall")
		else:
			g.box(x,z,u,v,0,lot[4],"wall")
	g.box(311,295,331,311,21,41,"slab")
	g.box(499,193,525,205,24,42,"slab")
	g.box(645,425,658,444,17,27,"slab")
	# A lower pedestrian crossing over the metro light well.
	g.hole(464,316,508,376)
	for x in [463,508]:
		g.box(x,315,x+1,338,0,1,"slab")
		g.box(x,346,x+1,377,0,1,"slab")
	g.box(464,338,508,346,-0.45,0,"concrete")
	for x in [473,487,500]:
		g.box(x,343,x+2,345,-6,-0.43,"slab")
	for x in [484,494]:
		g.box(x,365,x+2,368,-6,-0.39,"slab")
	for z in [338,345.6]:
		g.box(464,z,508,z+0.4,0,0.9,"slab")
	g.box(464,315,508,316,0,1,"slab")
	g.box(464,376,484,377,0,1,"slab")
	g.box(496,376,508,377,0,1,"slab")
	g.box(484,364,496,376,-0.4,0,"ground")
	g.ramp(490,364,0,490,340,-6,12,"under")
	for x in [478,499]:
		g.box(x,377,x+4,378,0,4,"dark")
		g.sign(x+2,2.3,378.07,0,"B1",1.6,"white")

	g.zone("BrokenViaduct")
	# A true 78 m break, with each end reached from a different neighbourhood.
	_bridge(g,[[240,286,12],[348,274,12],[432,264,12]],22,"concrete",1.55)
	_bridge(g,[[510,264,12],[601,264,12],[611,268.416,12],[678,298,7.15]],22,"concrete",1.55)
	for p in [[252,290],[272,278],[304,279],[334,276],[357,273],[377,270],[397,268],[417,266],[526,264],[551,264],[579,264],[604,265]]:
		g.box(p[0]-2,p[1]-4,p[0]+2,p[1]+4,0,10.6,"slab")
		g.box(p[0]-4,p[1]-8,p[0]+4,p[1]+8,9.2,10.45,"dark")
	# The ends are visibly broken underneath, without closing either bridge deck.
	g.span(Vector3(410,0,268),Vector3(432,10.25,268),8,1.6,"slab")
	g.span(Vector3(510,10,262),Vector3(535,1,262),10,1.6,"slab")
	for x in [432,510]:
		g.box(x-0.25,254,x+0.25,274,12,13,"edge")
	g.sign(396,11.2,279,0,"05   断桥广场",1.3,"ink")
	# Hospital access now lands inside two different buildings at +9 m.
	for x in [348,562]:
		_bridge(g,[[x,136,6],[x,199,9]],8,"slab")
		for z in [148,162,181,195]:
			g.box(x-1,z-1,x+1,z+1,0,5.36+(z-136)/21.0,"slab")
	g.span(Vector3(678,7.15,298),Vector3(696,6,306),8,0.6,"deck")
	g.box(657,286,660,289,0,7.1,"slab")
	g.box(240,451,242,457,9.2,10,"edge")
	g.sign(241,9.56,454,-90,"07",0.7,"ink")

func _bridge(g,points: Array,width: float,mat := "deck",thick := 0.65) -> void:
	for i in range(1,points.size()):
		var a := Vector3(points[i-1][0],points[i-1][2],points[i-1][1])
		var b := Vector3(points[i][0],points[i][2],points[i][1])
		var axis := (b-a).normalized()
		var shift := axis.cross(Vector3.UP).normalized()*(width*0.5-0.21)
		var inset := minf(width*0.3,3.0)
		var extra := 1.8 if i < points.size()-1 and b.x != 611 else 0.0
		g.span(a-axis*(1.8 if i>1 and a.x != 611 else 0.0),b+axis*extra,width,thick,mat)
		for side in [-1,1]:
			var v: Vector3 = side*shift+Vector3.UP*0.83
			var start := a+axis*inset+v
			var end := b-axis*inset+v
			if width == 22 and side == -1 and a.x == 510:
				g.span(start,Vector3(556,start.y,start.z),0.38,0.87,"slab")
				g.span(Vector3(568,end.y,end.z),end,0.38,0.87,"slab")
			else:
				if width == 22 and side == -1 and is_equal_approx(b.x,348):
					end -= axis*5
				if width == 22 and side == -1 and is_equal_approx(a.x,348):
					start += axis*5
				g.span(start,end,0.38,0.87,"slab")
