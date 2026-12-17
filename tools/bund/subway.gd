extends RefCounted
## The same corridor outlines drive both the visible paths and their collision
## walls. Every branch cuts an opening where it overlaps the next outline.
var spaces: Array[PackedVector2Array] = []

func build(g) -> void:
	g.zone("Subway")
	g.box(0,0,960,620,-6.55,-6,"basement")
	# Last rectangle is the terminal cutout. Its own module owns its walls.
	# Route through the former textile works and the port loading basements.
	_link(6,[[194,321],[194,338],[202,338],[220,356],[234,356]])
	_room(226,345,277,389)
	_link(6,[[268,381],[268,399],[296,427]])
	_room(287,403,344,452)
	_link(7,[[307,446],[307,465],[329,487],[357,487],[374,504],[374,520],[393,520]])
	_room(298,464,352,525)
	_link(6,[[226,545],[248,545],[248,536],[281,536],[301,516],[340,516],[360,536],[405,536]])
	_link(5,[[259,357],[259,316]])
	_link(7,[[194,338],[202,332],[220,332],[236,316],[266,316],[282,332],[300,332],[332,364],[400,364],[424,340],[534,340]])
	_room(226,307,270,331)
	_room(290,325,310,343)
	_link(5,[[332,364],[332,415],[345,415],[369,391],[394,391],[394,404]])
	_link(6,[[400,364],[400,491]])
	_link(6,[[400,404],[480,404]])

	# Hospital service gate, upper platform and lower bypass.
	_link(6,[[434,78],[434,102],[446,102],[446,184],[480,218],[480,238]])
	_link(6,[[446,184],[398,184],[398,218],[480,218]])
	_link(5,[[398,218],[398,249],[419,270],[466,270]])
	_room(453,228,511,303)
	_link(6,[[480,294],[480,404],[520,444],[520,491]])

	# East sidings feed the loading lane, grocery, parking and cold storage.
	_room(520,313,582,351)
	_link(7,[[577,326],[581,326],[612,357],[612,376],[628,392],[675,392],[693,374],[741,374],[759,392],[796,392]])
	_room(598,345,624,382)
	_link(5,[[564,340],[564,367],[548,383],[525,383],[525,428]])
	_room(685,360,746,397)
	_link(6,[[705,374],[705,363],[719,349],[796,349]])
	_link(5,[[675,392],[666,401],[666,439],[678,451],[678,468]])
	_link(6,[[808,270],[808,292],[796,292],[796,392],[736,452],[703,452],[687,468],[657,468],[636,489],[636,510],[622,524],[560,524]])
	_link(5,[[736,510],[706,510],[683,533],[654,533],[642,521],[636,510]])
	_link(5,[[687,468],[687,496],[706,510]])
	_room(614,482,660,538)
	_room(662,457,701,485)
	_link(5,[[736,452],[736,424],[704,424]])
	_link(5,[[796,392],[827,392],[842,407],[864,407],[882,389],[882,356]])
	_room(835,392,865,416)
	_room(699,417,711,431)
	_room(875,350,889,362)
	_room(421,97,462,132)
	_room(389,196,407,212)
	_room(462,315,509,380)
	_room(374,392,415,417)
	_room(756,312,842,378)
	_room(733,435,853,523)
	_room(182,334,209,349)
	_room(244,530,259,552)
	_room(734,112,800,160)
	_room(371,412,595,444)
	_room(384,480,576,546)
	_walls(g)
	# Fifth surface descent is in the sunken square, two more are inside the station.
	_stair(g,434,76,434,102)
	_stair(g,194,319,194,338)
	_stair(g,224,545,248,545)
	_stair(g,808,268,808,292)
	_stair(g,848,501,826,501)
	_halls(g)
	_wash_house(g)
	_platform(g)
	_east_freight(g)

func _link(width: float, points: Array) -> void:
	var path := PackedVector2Array()
	for point in points:
		path.append(Vector2(point[0],point[1]))
	spaces.append_array(Geometry2D.offset_polyline(path,width*0.5,Geometry2D.JOIN_MITER,Geometry2D.END_SQUARE))

func _room(x: float,z: float,u: float,v: float) -> void:
	spaces.append(PackedVector2Array([Vector2(x,z),Vector2(u,z),Vector2(u,v),Vector2(x,v)]))

func _walls(g) -> void:
	var floor_mesh := SurfaceTool.new()
	floor_mesh.begin(Mesh.PRIMITIVE_TRIANGLES)
	floor_mesh.set_material(g.material("concrete"))
	floor_mesh.set_normal(Vector3.UP)
	for i in spaces.size():
		var poly := spaces[i].duplicate()
		if Geometry2D.is_polygon_clockwise(poly):
			poly.reverse()
		for j in Geometry2D.triangulate_polygon(poly):
			floor_mesh.add_vertex(Vector3(poly[j].x,-5.99,poly[j].y)-g.ORIGIN)
		if i == spaces.size()-1:
			break
		poly.append(poly[0])
		var lines := [poly]
		for j in spaces.size():
			if i == j:
				continue
			var split := []
			for line in lines:
				split.append_array(Geometry2D.clip_polyline_with_polygon(line,spaces[j]))
			lines = split
		for line in lines:
			for k in range(1,line.size()):
				var a: Vector2 = line[k-1]
				var b: Vector2 = line[k]
				if a.distance_to(b) < 0.02:
					continue
				g.span(Vector3(a.x,-0.36,a.y),Vector3(b.x,-0.36,b.y),0.28,5.65,"slab")
	var paving := MeshInstance3D.new()
	paving.mesh = floor_mesh.commit()
	g.attach(g.part,paving,"Concourse")

func _stair(g,x: int,z: int,u: int,v: int) -> void:
	var a := Vector3(x,0,z)
	var b := Vector3(u,0,v)
	var side := (b-a).normalized().cross(Vector3.UP)*3.18
	var cut := side.abs().normalized()*3
	g.hole(x-cut.x,z-cut.z,u+cut.x,v+cut.z)
	g.ramp(x,z,0,u,v,-6,6,"under")
	for i in [-1,1]:
		var d: Vector3 = i*side+Vector3.UP
		g.span(a+d,b+d,0.32,1,"under")
	g.span(b-side+Vector3.UP,b+side+Vector3.UP,0.32,1,"under")

func _halls(g) -> void:
	for x in [469,500]:
		for z in [322,368]:
			g.box(x,z,x+2,z+2,-6,0,"concrete")
	for x in [740,751,835,845]:
		for z in [442,468,487,515]:
			g.box(x,z,x+2,z+2,-6,-0.4,"slab")
	for x in [763,776,804,817,830]:
		for z in [324,356]:
			g.box(x,z,x+4,z+16,-6,-3.8,"glass")
	g.box(425,108,433,122,-6,-2.2,"slab")
	g.box(453,110,458,126,-6,-2,"glass")
	g.box(377,395,388,400,-6,-2,"slab")
	g.box(377,408,392,414,-6,-2,"slab")
	g.box(499,350,504,354,-6,-3,"glass")
	# Already-open doorframes mark the three shortcuts during layout review.
	for p in [[268,394,0],[463,201,45],[583,524,90]]:
		var center := Vector3(p[0],-6,p[1])
		var basis := Basis(Vector3.UP,deg_to_rad(p[2]))
		for side in [-1,1]:
			g.block(center+basis.x*side*2.22+Vector3.UP*2,Vector3(0.46,4,0.6),"under",basis.get_euler())
		g.block(center+Vector3.UP*4.35,Vector3(5,0.7,0.6),"under",basis.get_euler())
	g.sign(488,-3.2,315.18,0,"B1   地铁换乘",1.65)
	g.sign(484,-3.2,379.81,180,"北门   ↑",1.7)
	g.sign(783,-3,377.8,180,"地下超市",2)
	g.sign(781,-3,522.8,180,"车库",2)
	g.sign(704,-3,417.2,0,"票亭",1.5)
	g.sign(882,-3,350.2,0,"冷库",1.5)
	g.sign(385,-3,392.18,0,"泵房",1.5)

# The raised loading dock crosses the former wash house. The low service lane
# runs behind the vats and returns to the same lift lobby from the south.
func _wash_house(g) -> void:
	g.box(235,321,252,330,-6,-1.8,"glass")
	g.box(238,307,253,312,-6,-0.4,"slab")
	g.box(264,322,267,328,-6,-0.4,"concrete")
	g.box(241,350,256,365,-6,-0.4,"slab")
	g.box(261,352,272,359,-6,-3.3,"glass")
	g.box(242,367,258,377,-6,-4.5,"deck")
	g.ramp(234,372,-6,242,372,-4.5,6,"under")
	g.ramp(258,372,-4.5,266,372,-6,6,"under")
	for x in [238,251,264]:
		g.box(x,378,x+2,380,-6,-0.4,"concrete")
		g.box(x,366,x+2,368,-6,-0.4,"concrete")
		g.box(x,366,x+2,380,-1.1,-0.4,"slab")
	g.box(243,377,254,379,-6,-3.6,"glass")
	g.sign(248,-2.2,365.08,0,"漂洗间",1.3)

	# The pressure gallery connects the textile works with the main pump room.
	g.box(290,407,300,417,-6,-2.2,"glass")
	g.box(301,408,311,420,-6,-0.4,"slab")
	g.box(313,432,330,439,-6,-2.2,"glass")
	g.box(302,438,304,451,-6,-0.4,"slab")
	g.box(322,419,331,429,-6,-0.4,"concrete")
	for x in [309,324,340]:
		g.box(x,409,x+2,411,-6,-0.4,"concrete")
		g.box(x,446,x+2,448,-6,-0.4,"concrete")
	g.sign(326,-3.5,429.06,0,"调压站",1.3)

	# An island of sorting bays, with one alley on each side of the transfer lift.
	g.box(298,477,312,501,-6,-4.6,"deck")
	g.box(299,479,307,488,-4.6,-0.4,"concrete")
	g.box(303,490,307,499,-4.6,-1.8,"glass")
	g.box(324,464,344,477,-6,-0.4,"slab")
	g.box(332,476,349,482,-6,-4.8,"concrete")
	g.box(324,494,350,508,-6,-4.9,"deck")
	g.box(327,496,334,504,-4.9,-0.4,"slab")
	g.box(338,496,345,504,-4.9,-2.3,"glass")
	for z in [476,493,509]:
		g.box(313,z,315,z+2,-6,-0.4,"concrete")
		g.box(347,z,349,z+2,-6,-0.4,"concrete")
		g.box(313,z,349,z+2,-1.4,-0.4,"slab")
	g.sign(330,-3.4,504.07,0,"转运仓",1.4)

func _platform(g) -> void:
	# A side entrance from the utility wing opens directly onto the platform.
	# Opposite it the concourse continues at the lower track-bed elevation.
	g.box(461,256,473,279,-6,-4.2,"deck")
	g.ramp(466,246,-6,466,256,-4.2,7,"under")
	g.ramp(466,279,-4.2,466,289,-6,7,"under")
	g.ramp(451,270,-6,461,270,-4.2,5,"under")
	g.box(474,247,489,263,-6,-0.4,"slab")
	g.box(474,269,489,285,-6,-0.4,"concrete")
	g.box(474,263,489,269,-6,-4.2,"deck")
	g.ramp(489,266,-4.2,497,266,-6,5,"under")
	g.box(473,263,474,269,-6,-4.2,"deck")
	g.box(499,245,510,254,-6,-2.5,"glass")
	g.box(492,271,497,282,-6,-2.7,"glass")
	g.box(455,244,460,261,-6,-1.7,"glass")
	g.box(454,280,459,303,-6,-0.4,"concrete")
	for z in [233,250,276,298]:
		for x in [470,503]:
			g.box(x,z,x+1.6,z+1.6,-6,-0.4,"concrete")
	for z in [246,284]:
		g.box(455,z,509,z+1.3,-1.5,-0.4,"slab")
	g.sign(481,-2.9,246.9,180,"七号码头站",1.5)
	g.sign(481,-3.2,285.06,0,"医院   ↑",1.6)
	g.sign(473.95,-2.9,255,-90,"换乘",1.1)

func _east_freight(g) -> void:
	# The central core forces a choice between the public concourse and a
	# service lane that emerges in the daylight of the collapsed vehicle ramp.
	g.box(540,330,558,337,-6,-0.4,"slab")
	g.box(524,314,530,331,-6,-2.2,"glass")
	g.box(541,345,558,351,-6,-2.5,"concrete")
	g.box(565,314,577,322,-6,-0.4,"concrete")
	for x in [537,561]:
		for z in [320,343]:
			g.box(x,z,x+1.5,z+1.5,-6,-0.4,"slab")
	g.sign(549,-3.3,337.06,0,"行包通道",1.5)
	g.box(599,362,607,379,-6,-3.8,"deck")
	g.box(600,366,605,374,-3.8,-0.4,"concrete")
	g.box(617,346,623,370,-6,-0.4,"slab")

	# Staggered receiving bays along the back wall of the supermarket.
	g.box(687,363,699,370,-6,-2.8,"glass")
	g.box(712,360,742,369,-6,-4.6,"deck")
	g.box(712,360,723,365,-4.6,-0.4,"slab")
	g.box(729,360,738,365,-4.6,-2.4,"glass")
	g.box(699,380,720,395,-6,-0.4,"concrete")
	g.box(726,385,744,397,-6,-3,"glass")
	for x in [696,720,740]:
		g.box(x,378,x+2,380,-6,-0.4,"slab")
		g.box(x,368,x+2,370,-6,-0.4,"slab")
		g.box(x,368,x+2,380,-1.25,-0.4,"slab")
	g.sign(711,-3.3,379.9,180,"百货收货区",1.5)
	g.box(846,393,863,402,-6,-0.4,"slab")
	g.box(838,411,854,415,-6,-3,"glass")

	# Inspection lanes branch before the last freight lift. The two routes
	# merge at separate angles and share the original narrow terminal entrance.
	g.box(665,458,674,464,-6,-0.4,"slab")
	g.box(663,472,682,482,-6,-3.5,"deck")
	g.box(673,473,679,478,-3.5,-0.4,"concrete")
	g.box(692,465,699,480,-6,-2.2,"glass")
	g.box(616,483,630,503,-6,-0.4,"slab")
	g.box(643,490,657,511,-6,-4.3,"deck")
	g.box(646,494,655,507,-4.3,-2,"glass")
	g.box(620,529,643,537,-6,-0.4,"concrete")
	g.box(616,509,622,518,-6,-3.3,"glass")
	for z in [488,501,509]:
		g.box(631,z,633,z+1.5,-6,-0.4,"concrete")
		g.box(641,z,643,z+1.5,-6,-0.4,"concrete")
		g.box(631,z,643,z+1.5,-1.3,-0.4,"slab")
	g.sign(631,-3.2,528.9,180,"七号客运站   →",1.5)
