extends RefCounted
## Width and centreline, metres in plan coordinates. Roads are clipped at the
## same cuts as the solid floor so descents and light wells stay open.
const STREETS := [
	[7,[132,100],[132,150],[200,150],[216,180]],
	[7,[216,180],[216,202],[210,216],[210,239],[221,253],[221,266],[216,283],[180,316]],
	[12,[446,76],[446,122],[446,170]],
	[12,[822,100],[822,182],[796,182],[799,219],[795,240],[796,268]],
	[12,[796,268],[736,318],[736,406]],
	[13,[480,302],[456,307],[441,325],[442,342],[442,396],[480,434]],
	[12,[480,302],[492,311],[514,312],[529,319],[530,331],[548,342],[548,390],[480,434]],
	[12,[180,316],[180,353],[170,361],[170,380],[180,396],[96,396],[96,454],[96,536]],
	[9,[180,316],[288,316],[309,327],[334,327],[349,339],[374,339],[390,334],[419,334],[442,342],[548,342],[567,333],[583,332],[600,320],[622,320],[642,312],[660,313],[670,318],[691,319],[704,318],[736,318],[900,318]],
	[11,[180,396],[200,390],[220,383],[236,383],[254,398],[275,404],[304,404],[324,391],[344,396],[442,396]],
	[13,[548,390],[632,390],[736,406],[856,406],[856,460],[848,510],[736,510]],
	[12,[96,536],[148,536],[177,543],[198,543],[219,536],[248,536],[274,525],[304,525],[324,540],[356,540],[384,552]],
	[10,[736,510],[690,510],[681,523],[665,534],[640,536],[622,536],[576,536]],
	[12,[736,406],[736,425],[728,442],[728,464],[736,484],[736,510]],
	[9,[48,180],[82,180],[99,171],[126,171],[142,180],[216,180],[237,180],[250,174],[269,155],[305,155],[324,158],[341,154],[361,154],[381,167],[446,170],[478,170],[498,179],[537,179],[556,170],[570,170],[595,170],[620,187],[650,182],[673,182],[689,192],[714,192],[732,178],[748,178],[765,188],[796,182]],
	[7,[50,100],[126,100],[132,104],[150,104],[165,100],[240,100],[276,138],[324,158]],
	[8,[96,396],[64,346],[64,245],[72,221],[90,210],[90,176]],
	[8,[216,283],[288,284],[288,316]],
	[10,[288,316],[283,288],[284,251],[295,243],[321,243],[324,158]],
	[7,[570,170],[593,192],[604,209],[604,225],[602,248],[620,278],[642,312],[638,330],[632,351],[632,390],[628,416],[630,455],[627,473],[627,516],[622,536]],
	[10,[96,396],[96,454],[148,454]],
	[10,[180,396],[180,448],[148,448],[148,454]],
	[10,[180,454],[248,454],[248,536]],
	[9,[248,536],[255,540],[255,594],[352,594],[376,586],[376,552],[384,552]],
	[10,[312,531],[312,460],[312,443],[335,426],[337,406],[344,396]],
	[9,[96,536],[96,594],[248,594]],
	[9,[352,594],[352,614],[622,614],[622,536]],
	[11,[384,552],[365,533],[365,516],[367,504],[367,483],[366,473],[362,472],[364,460],[390,456],[414,450],[480,451]],
	[9,[480,451],[548,451],[586,474],[586,516],[591,527],[586,536],[576,536]],
	[9,[856,406],[910,440],[900,560],[798,574],[777,574],[690,571],[659,562],[641,547],[622,536]],
	[9,[848,510],[798,574]],
	[8,[690,510],[674,462],[736,406]],
	[10,[642,312],[692,254],[796,268],[876,240],[900,318],[856,406]],
	[10,[650,182],[686,100],[822,100],[904,100],[904,182],[822,182]],
	[8,[446,76],[548,76],[570,170]],
	[8,[446,122],[364,122],[324,158]],
	[7,[180,316],[126,316],[126,248],[216,248]],
	[8,[180,396],[202,389],[223,383],[244,374],[288,316]],
	[6,[50,100],[50,150],[132,150]],
	[4,[88,100],[88,150]],
	[4,[200,150],[202,150],[216,180]],
	[7,[446,76],[446,122],[531,122],[531,76]],
	[5,[446,122],[412,122],[412,166]],
	[7,[706,318],[706,364],[738,382],[823,382],[844,318],[844,263],[796,268]],
	[7,[126,316],[126,380],[180,396]],
	[7,[736,406],[769,395],[850,395],[856,406]],
	[13,[446,170],[446,184],[436,198],[436,218],[451,236],[475,244],[480,254],[480,302]],
	[24,[480,434],[480,480]],
	[9,[446,184],[470,188],[475,199],[475,219],[484,234],[475,244]],
	[6,[436,210],[473,210],[480,210],[503,212],[512,212],[512,240],[508,256]],
]

func build(g) -> void:
	g.zone("Streets")
	var tiles: Array[Rect2] = [Rect2(0,0,960,620)]
	for cut in g.holes:
		var next: Array[Rect2] = []
		for tile in tiles:
			var overlap := tile.intersection(cut)
			if not overlap.has_area():
				next.append(tile)
				continue
			var a := tile.position
			var b := tile.end
			var c := overlap.position
			var d := overlap.end
			for piece in [Rect2(a.x,a.y,tile.size.x,c.y-a.y),Rect2(a.x,d.y,tile.size.x,b.y-d.y),
					Rect2(a.x,c.y,c.x-a.x,d.y-c.y),Rect2(d.x,c.y,b.x-d.x,d.y-c.y)]:
				if piece.has_area():
					next.append(piece)
		tiles = next
	var surface := SurfaceTool.new()
	surface.begin(Mesh.PRIMITIVE_TRIANGLES)
	surface.set_material(g.material("road"))
	surface.set_normal(Vector3.UP)
	var roads: Array[PackedVector2Array] = []
	for chain in STREETS:
		var path := PackedVector2Array()
		for i in range(1,chain.size()):
			path.append(Vector2(chain[i][0],chain[i][1]))
		roads.append_array(Geometry2D.offset_polyline(path,chain[0]*0.5,Geometry2D.JOIN_SQUARE,Geometry2D.END_SQUARE))
	for tile in tiles:
		var a := tile.position
		var b := tile.end
		g.box(a.x,a.y,b.x,b.y,-0.4,0,"ground")
		var outline := PackedVector2Array([a,Vector2(b.x,a.y),b,Vector2(a.x,b.y)])
		for road in roads:
			for poly in Geometry2D.intersect_polygons(outline,road):
				if poly.size() < 3:
					continue
				if Geometry2D.is_polygon_clockwise(poly):
					poly.reverse()
				for k in Geometry2D.triangulate_polygon(poly):
					surface.add_vertex(Vector3(poly[k].x,0.012,poly[k].y)-g.ORIGIN)
	var lanes := MeshInstance3D.new()
	lanes.mesh = surface.commit()
	lanes.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	g.attach(g.part,lanes,"Roadways")
	preload("res://tools/bund/markings.gd").new().build(g)
	_river(g)
	_border(g)

func _river(g) -> void:
	g.zone("Quay")
	g.block(Vector3(480,-3.5,990),Vector3(2400,1,750),"river",Vector3.ZERO,false)
	g.box(0,619.7,960,620,-7,-0.4,"dark")
	for pier in [[92,160,639],[183,246,648],[304,361,636],[424,439,656],[520,535,656],[598,656,632]]:
		g.box(pier[0],620,pier[1],pier[2],-4,0,"concrete")
	# The moored ferry closes the view. Its deck is continuous with both landings.
	g.box(370,654,566,682,-4,0,"slab")
	g.box(383,663,554,678,0,5,"wall")
	g.box(393,665,532,677,5,8,"concrete")
	g.box(512,665,529,677,8,12,"slab")
	g.sign(473,2.6,662.9,180,"黄浦江    07",3)
	# East embankment ramp to the riverside promenade.
	g.ramp(636,582,0,660,582,6,10)
	g.box(660,577,875,587,5.35,6,"deck")
	for x in range(665,875,19):
		g.box(x,578,x+3,580,0,5.35,"slab")
	g.ramp(875,582,6,899,582,0,10)
	# A different silhouette on the far bank keeps south legible.
	g.zone("Pudong")
	g.block(Vector3(480,0,1000),Vector3(2100,7,120),"concrete",Vector3.ZERO,false)
	for j in range(-18,19):
		var h := 26.0+absf(sin(j*27.751))*68.0
		g.block(Vector3(480+j*43,h*0.5,1010),Vector3(35,h,42),"glass" if j%3 else "slab",Vector3.ZERO,false)
	for i in 6:
		g.block(Vector3(549,17+34*i,966),Vector3(52-i*3,34,45-i*3),"glass",Vector3(0,0.19*i,0),false)
		g.block(Vector3(622,12+24*i,967),Vector3(44-i*5,24,33-i*4),"slab",Vector3.ZERO,false)
	for x in [339,346,353]:
		g.block(Vector3(x,71,966),Vector3(5,142,6),"slab",Vector3.ZERO,false)
	for pair in [[58,22],[143,15],[176,6]]:
		var p := MeshInstance3D.new()
		var ball := SphereMesh.new()
		ball.radius = pair[1]
		ball.height = pair[1]*2
		ball.material = g.material("dark")
		p.mesh = ball
		p.position = Vector3(346,pair[0],966)-g.ORIGIN
		g.attach(g.part,p,"Pearl"+str(pair[0]))
	g.block(Vector3(346,175,966),Vector3(3,76,3),"slab",Vector3.ZERO,false)

func _border(g) -> void:
	g.zone("CityEdge")
	# Low, broken perimeter blocks define the edges of the site.
	g.box(0,0,960,9,0,8,"concrete")
	for x in [0,951]:
		g.box(x,9,x+9,620,0,5,"concrete")
	for i in 24:
		var h := 14.0+absf(sin(i*3.81))*absf(cos(i*1.3))*75.0
		g.box(i*40,-30,i*40+38,10+(i%3)*4,0,h,"slab" if i%3 else "wall")
		if i < 15:
			g.box(-25,i*40,11+i%4*2,i*40+37,0,h*0.6,"wall")
			g.box(942+i%3*2,i*40,978,i*40+37,0,h*0.8,"slab")
			if i%3 == 1:
				g.box(-48,i*40+10,3,i*40+36,0,h+48,"concrete")
				g.box(951,i*40+4,982,i*40+31,0,h+32,"concrete")
		if i in [1,4,7,16,18,21]:
			g.box(i*40+6,-46,i*40+32,0,0,h+33,"concrete")
