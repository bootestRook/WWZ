extends RefCounted
## The buckled transfer road, station apron and collapsed quarantine buildings.
## A walkable west ramp drops onto the broken parking decks. The east road
## disappears into a sunken interchange that exposes both subway lines.
func build(g) -> void:
	g.zone("NorthBalcony")
	_balcony(g)
	g.zone("TransferCut")
	_cut(g)
	g.zone("WestParking")
	_parking(g)
	g.zone("EastBreach")
	_leaning_tower(g)
	g.zone("Quarantine")
	_cordon(g)
	g.zone("CrashSites")
	_wrecks(g)

func _balcony(g) -> void:
	g.ramp(480,490,6,480,476,10,14)
	g.box(459,458,501,476,9.05,10,"deck")
	g.box(464,457.2,496,458,8.2,9.9,"dark")
	g.sign(480,9,457.1,180,"07     七号客运站",1.35,"white")
	for x in [459,497]:
		g.box(x,459,x+4,462,0,10.95,"concrete")
		g.box(x,472,x+4,476,0,10.95,"concrete")
	for x in [465,486]:
		g.box(x,458,x+9,458.6,10,10.88,"slab")
	g.box(474,458,486,458.55,10,10.45,"concrete")
	g.span(Vector3(459,10,467),Vector3(433,6,467),9,0.8,"deck")
	g.box(384,462.5,433,471.5,5.25,6,"deck")
	g.ramp(384,467,6,364,467,0,8,"ramp")
	for x in [387,401,415,430,540]:
		g.box(x,464,x+1.4,469,0,5.3,"slab")
	# Surviving entrance ramp and a torn canopy over the upper platform.
	g.span(Vector3(501,10,467),Vector3(527,6,467),9,0.7,"deck")
	g.box(527,462.5,543,471.5,5.3,6,"deck")
	g.ramp(543,467,6,565,467,0,8,"ramp")
	g.box(529,464,532,470,0,5.3,"concrete")
	for x in [445,513]:
		g.box(x,464,x+2,470,0,7.22,"concrete")
	for x in [463,481]:
		g.box(x,460,x+16,475,8.2,9.12,"slab")
	for x in [464,493]:
		g.box(x,465,x+2,469,0,8.3,"concrete")
	for x in [447,511]:
		g.box(x,476,x+3,487,0,25,"concrete")
		g.box(x-4,480,x+6,503,14,24,"wall")
	g.span(Vector3(447,24,484),Vector3(483,15,484),10,1.2,"slab")
	g.box(466,481,468,487,0,17.9,"slab")
	g.box(493,481,497,487,0,21.9,"slab")
	g.span(Vector3(497,23,484),Vector3(515,25,484),11,1.4,"slab")
	# The rear control wing steps down to the shattered ferry roof.
	g.box(529,552,568,597,14,28,"crown")
	g.box(546,559,568,584,28,43,"crown")
	g.box(549,561,564,573,43,56,"crown")
	g.box(388,564,423,604,14,20,"roof")

func _cut(g) -> void:
	g.hole(372,413,594,443)
	# Only the centre fork of the old raised roadway remains. Both side lanes
	# fall down to the B1 loading floor and open into the station tunnels.
	g.span(Vector3(446,0,400),Vector3(482,0,436),14,0.82,"road")
	g.span(Vector3(541,0,394.5),Vector3(477,0,436),13,0.82,"road")
	g.box(468,431,492,444,-0.86,0,"road")
	g.box(466,426,493,433,-0.88,-0.018,"road")
	for x in [459,488]:
		g.box(x,421,x+2,424,-6,-0.73,"concrete")
	g.box(475,437,485,439,-6,-0.85,"slab")
	g.ramp(372,428,0,394,428,-6,12,"under")
	g.ramp(594,428,0,572,428,-6,12,"under")
	g.sign(430,-3.3,413.18,0,"B1   转运车道",2.0)
	g.sign(551,-3.3,413.18,0,"隔离区",2.35)
	# Snapped slabs lean into the trench. The west one also rejoins the plaza.
	g.span(Vector3(425,0,413),Vector3(430,-6,434),9,1.1,"concrete")
	g.span(Vector3(535,-4.68,428),Vector3(550,0.8,412),10,1.4,"break")
	g.span(Vector3(552,-4.76,436),Vector3(560,0.65,444),6,1.5,"slab")
	for x in [376,427,496,553]:
		g.box(x,443,x+10,444,0,1,"concrete")
	for x in [372,409,434,516,558,576]:
		g.box(x,412,x+7,413,0,1.25,"slab")
	for x in [402,410,562,571]:
		g.box(x,413,x+1.5,415,-6,1.3,"concrete")

func _parking(g) -> void:
	# A former interchange with three exposed floors over the subsidence.
	for x in [380,394,414]:
		for z in [389,410,437]:
			g.box(x,z,x+1.8,z+1.8,-6 if z>413 else 0,20.5 if x<414 else 13,"concrete")
	for y in [6,13]:
		g.box(377,387,417,441,y-0.8,y,"slab")
	g.box(377,387,399,421,19.1,20,"slab")
	g.box(377,421,391,440,19.1,20,"slab")
	g.box(377,399,388,410,6,33,"dark")
	g.box(377,389,382,407,20,39,"slab")
	for z in [351,366,384,441]:
		g.box(401,z,405,z+1.6,0 if z<413 else -6,12.33,"slab")
	g.box(411,349,414,352,0,12.25,"concrete")
	g.box(401,460,405,462.5,0,5.36,"concrete")
	g.span(Vector3(403,13,441),Vector3(403,6,462.5),8,0.94,"concrete")
	g.span(Vector3(403,13,387),Vector3(403,13,351),8,0.7,"deck")
	g.box(397,348,418,354,12.2,13,"slab")
	g.span(Vector3(412,13,348),Vector3(412,0,311),9,1.0,"concrete")
	g.box(408,340,416,343,0,9.15,"slab")
	g.box(408,322,416,324,0,2.96,"concrete")
	g.box(406,329,418,330,4,4.98,"slab")
	g.box(406,328,408,331,0,4.02,"slab")
	g.box(416,328,418,331,0,4.02,"slab")
	g.span(Vector3(388,13,440),Vector3(388,1.0,453),5,1.4,"break")
	g.span(Vector3(415,14.14,404),Vector3(396,21.1,408),7,1.2,"concrete")
	g.span(Vector3(414,13,432),Vector3(424,1.1,407),8,1.2,"break")
	g.box(412,431,416,433,-6,12,"concrete")
	g.box(360,352,383,376,13,36,"slab")
	g.box(363,353,380,369,36,59,"wall")
	g.box(352,355,364,378,13,27,"dark")
	g.box(373,371,379,389,18,21,"concrete")

func _leaning_tower(g) -> void:
	# One broken high-rise pivots across the street. The intact service core,
	# the sheared floor plates and the fallen top all share a single hinge.
	var hinge := Vector3(583,18,364)
	var basis := Basis(Vector3.BACK,0.64)
	var rot := basis.get_euler()
	# The lower fracture runs up a stepped podium. The far lip of the
	# ninth floor bears on the neighbouring lift core across the street.
	g.box(598,348,610,372,18,65,"concrete")
	g.box(599,350,609,366,65,78,"slab")
	g.zone("Podium")
	for dx in [-15,-10,-4,3,10]:
		var seat := hinge+basis*Vector3(dx,-0.575,0)
		for z in [350,363,374]:
			g.box(seat.x-0.08,z,seat.x+2.25,z+4,8,seat.y+0.08,"concrete")
	# Surviving shear wall between the crushed front and rear column lines.
	g.box(583,355,593,363,8,17.55,"slab")
	g.zone("WestAbutment")
	g.box(525,348,541,361,8,32,"wall")
	g.box(538,349,543,363,0,33,"slab")
	var lip := hinge+basis*Vector3(-17.2,45.825,0)
	for depth in [-10,-3.5]:
		g.box(538,lip.z+depth-2,lip.x+1.05,lip.z+depth+2,32,lip.y+0.1,"break")
	# A broken cap is trapped between the two exposed walls and the slab.
	g.block(hinge+basis*Vector3(-14.6,46.625,-6.5),Vector3(5.2,1.6,11),"concrete",rot)
	g.zone("ShearedFloors")
	g.block(hinge+basis*Vector3(0,35,-4),Vector3(18,70,19),"glass",rot)
	for i in 11:
		var h := 6.0*i
		var w := 30.0 if i<9 else 21.0
		g.block(hinge+basis*Vector3(0,h,0),Vector3(w,1.15,31-i%3*2),"slab",rot)
		if i in [1,2,5,9]:
			g.block(hinge+basis*Vector3(-5,h+2.6,10),Vector3(11,5.5,6),"wall",rot)
	for dx in [-13,-6,8,13]:
		var length: float = 51+dx*0.4
		g.block(hinge+basis*Vector3(dx,length*0.5,12),Vector3(1.4,length,1.4),"concrete",rot)
	g.block(hinge+basis*Vector3(3,61,-3),Vector3(13,19,11),"break",rot)
	g.block(hinge+basis*Vector3(-10.25,34,-11),Vector3(3.5,54,9),"wall",rot)
	g.zone("BreachArcade")
	# Fallen end of the tower forms an asymmetric arcade and an uphill detour.
	g.box(524,348,538,370,0,8,"break")
	g.box(538,362,541,370,0,8,"slab")
	g.box(565,363,570,371,0,14.68,"break")
	g.box(556,363,559,372,6,12.2,"slab")
	g.span(Vector3(534,8,366),Vector3(570,17.5,367),9,1.6,"concrete")
	g.span(Vector3(530,0,392),Vector3(530,8,370),9,1.4,"slab")
	g.span(Vector3(562,1.7,347),Vector3(576,10.4,351),7,2.2,"dark")
	for x in [510,540]:
		g.box(x,368,x+2,375,0,4,"concrete")
	# Broken office slabs frame the far side of the entrance.
	g.box(379,281,416,298,8,16,"wall")
	g.box(387,281,412,293,16,36,"slab")
	g.box(391,282,402,291,36,48,"glass")
	g.box(538,278,579,296,6,13,"slab")
	g.box(540,278,554,296,13,37,"concrete")
	g.box(557,278,572,295,13,19,"wall")
	g.box(596,353,607,364,78,99,"glass")
	g.box(595,352,610,366,99,106,"slab")
	g.box(598,354,604,366,106,124,"concrete")
	g.span(Vector3(365,38,368),Vector3(385,17,389),10,1.1,"break")
	# An isolated office shaft rises behind the split overpass.
	g.box(376,220,399,237,32,82,"glass")
	g.box(372,222,390,241,32,59,"wall")
	g.box(380,221,396,234,82,103,"slab")
	g.box(492,193,505,206,24,112,"glass")
	g.box(497,199,519,206,42,123,"wall")

func _cordon(g) -> void:
	# The processing line was breached from the plaza side. Two openings remain,
	# aligned with the two surviving halves of the road.
	for x in [428,449,502,528]:
		g.box(x,397,x+2,401,0,7.6,"dark")
	g.box(427,397,451,401,6,7.6,"rust")
	g.sign(439,6.85,401.08,0,"封控区   01",1.28,"white")
	g.box(456,399,465,408,0,4,"slab")
	g.box(457,404,464,409,4,5,"break")
	g.span(Vector3(459,6,401),Vector3(477,1.2,411),3.1,1.1,"rust")
	g.span(Vector3(502,7.5,400),Vector3(519,4.2,400),4,1.6,"rust")
	g.box(517,397,520,401,0,2.85,"concrete")
	g.span(Vector3(513,1,396),Vector3(525,5,403),3,1.4,"dark")
	g.box(509,402,516,406,0,1.6,"concrete")
	g.box(472,403,478,411,0,2.4,"dark")
	g.box(430,400,433,410,0,2.6,"concrete")
	g.box(504,380,512,395,0,4,"slab")
	g.sign(508,2,395.09,0,"检疫",1.5,"ink")
	g.box(500,402,502,412,0,2.6,"concrete")

func _wrecks(g) -> void:
	# Buses and ambulances abandoned in a broken queue at the quarantine gates.
	# Whole silhouettes only. Their orientation follows the failure of the road.
	_vehicle(g,Vector3(457,0,419),Vector3(0,0.61,0),true)
	_vehicle(g,Vector3(446,-3.23,417.82),Vector3(asin(6.0/11.6),0,0),true)
	_vehicle(g,Vector3(467,0,428),Vector3(0,1.8,PI/2),false)
	_vehicle(g,Vector3(492,0,430),Vector3(0,-0.73,0),false)
	_vehicle(g,Vector3(508,0,422),Vector3(0,-0.88,0),true)
	_vehicle(g,Vector3(498,0,408),Vector3(0,0.24,0),false)
	_vehicle(g,Vector3(485,0,401),Vector3(0,-0.75,PI/2),true)
	_vehicle(g,Vector3(475,0,391),Vector3(0,0.4,0),false)
	_vehicle(g,Vector3(456,0,383),Vector3(0,0.28,0),false)
	_vehicle(g,Vector3(432,0,362),Vector3(0,-0.15,0),true)
	_vehicle(g,Vector3(517,0,354),Vector3(0,-0.36,PI/2),false)
	_vehicle(g,Vector3(484,-6,423),Vector3(0,1.7,0),false)
	_vehicle(g,Vector3(449,0,251),Vector3(0,0.76,0),true)
	_vehicle(g,Vector3(488,0,275),Vector3(0,0.22,0),true)
	_vehicle(g,Vector3(493,0,283),Vector3(0,-0.38,0),false)
	_vehicle(g,Vector3(467,0,292),Vector3(0,-0.25,0),false)
	_vehicle(g,Vector3(580,0,313),Vector3(0,1.2,0),true)
	_vehicle(g,Vector3(326,0,399),Vector3(0,1.47,0),false)
	# The stalled queues leave changing gaps on either carriageway.
	_vehicle(g,Vector3(279,12,287),Vector3(0,1.41,0),true)
	_vehicle(g,Vector3(302,12,279),Vector3(0,-1.08,PI/2),true)
	_vehicle(g,Vector3(294,12,276),Vector3(0,0.55,0),false)
	_vehicle(g,Vector3(317,12,277),Vector3(0,1.54,0),false)
	_vehicle(g,Vector3(364,12,266),Vector3(0,1.68,0),true)
	_vehicle(g,Vector3(399,12,272),Vector3(0,1.1,0),false)
	_vehicle(g,Vector3(410,12,269),Vector3(0,-0.95,PI/2),true)
	_vehicle(g,Vector3(524,12,259),Vector3(0,1.01,PI/2),true)
	_vehicle(g,Vector3(539,12,269),Vector3(0,1.37,0),false)
	_vehicle(g,Vector3(555,12,267),Vector3(0,0.91,0),false)
	_vehicle(g,Vector3(584,12,263),Vector3(0,1.27,0),true)
	_vehicle(g,Vector3(575,12,261),Vector3(0,1.55,0),false)
	# Sections of the highway still attached to each end, split along the span.
	g.span(Vector3(430,11.8,259),Vector3(456,0,273),9,1.8,"break")
	g.span(Vector3(429,11,267),Vector3(447,1,279),6,1.3,"concrete")
	g.span(Vector3(510,10.5,271),Vector3(497,0.2,288),8,1.9,"break")
	g.span(Vector3(432,11,269),Vector3(454,2,285),1.6,1.3,"rust")
	g.span(Vector3(473,0.6,276),Vector3(451,5,275),7,1.1,"concrete")
	# A collapsed quarantine hall on the west side of the open cut.
	g.box(449,354,458,378,0,4,"slab")
	g.box(451,352,457,358,4,16,"break")
	g.box(448,349,459,354,0,10,"concrete")
	g.span(Vector3(451,16,356),Vector3(470,1,383),7,1.4,"slab")
	g.span(Vector3(456,15,358),Vector3(451,1.4,384),6,1.5,"concrete")
	g.span(Vector3(453,9,353),Vector3(467,1,365),4,0.9,"rust")
	g.span(Vector3(504,1,388),Vector3(530,9,379),8,1.2,"break")
	g.span(Vector3(528,0,377),Vector3(550,13,361),4,1,"concrete")
	# A second, crumpled row of lane dividers on the surviving deck.
	for p in [[466,431,472,436],[488,436,498,430],[497,412,502,407],
			[467,411,469,400],[483,389,489,386],[453,405,467,399]]:
		g.span(Vector3(p[0],1.25,p[1]),Vector3(p[2],1.25,p[3]),0.9,1.25,"slab")
	# Debris is concentrated beneath structural failures, not spread all over town.
	var rng := RandomNumberGenerator.new()
	rng.seed = 71106
	for p in [
		[475,408,7,4,3.4],[463,405,6,5,3],[454,402,4,4,2],[454,376,7,10,5],
		[465,385,8,5,2.8],[452,361,4,7,2.7],[497,400,4,6,2.3],[510,390,6,7,4.5],
		[521,382,6,8,3],[561,373,10,11,8],[539,355,6,6,6],[519,364,6,8,2.2],
		[429,280,14,11,7],[453,273,12,10,4.8],[505,280,10,11,5.5],
		[534,285,9,7,5],[423,251,9,8,3],[451,414,2,2,1.2],[493,421,3,3,1.4],
		[486,439,4,2,1.2],[472,440,3,3,1.6],[437,411,4,2,2],[515,406,3,2,1.6],
		[420,404,7,4,4],[387,373,8,8,5.6],[411,391,7,3,2.8],
		[438,440,4,2,2,-6],[506,417,10,4,4,-6],[449,418,9,6,3.4,-6],
		[535,419,10,5,5,-6],[566,439,10,3,2.7,-6],[414,436,6,6,3.6,-6],
		[186,326,3,3,1.5],[163,295,8,8,4.2],[762,153,8,5,3.2,-6],
		[879,599,7,5,4],[804,386,10,4,2.7],[639,259,7,7,3.6],[314,287,7,9,4],
		[576,376,6,3.6,4,8],[586,375,7,3,8,8],[592,355,6,6,6,8],
		[556,379,4,3,1.7],[406,472,9,4,2.4],[524,477,7,3,1.9],[485,460,1.5,1.2,0.6,10],
	]:
		var foot := Vector3(p[0],p[5] if p.size() > 5 else 0,p[1])
		_rubble(g,rng,foot,Vector3(p[2],p[4],p[3]))

func _vehicle(g,base: Vector3,angles: Vector3,bus: bool) -> void:
	var pose := Basis.from_euler(angles)
	var length := 11.6 if bus else 5.3
	var width := 2.62 if bus else 2.1
	var height := 3.35 if bus else 2.05
	if angles.z > 1:
		base.y += width*0.5+0.08
		base -= pose.y*height*0.5
	var body_len := length if bus else length-1.0
	var offset := 0.0 if bus else 0.5
	g.block(base+pose.y*0.88,Vector3(width,1.22,length),"slab",angles)
	g.block(base+pose*Vector3(0,(height+1.42)*0.5,offset),Vector3(width-0.12,height-1.42,body_len-0.09),"ink",angles)
	g.block(base+pose*Vector3(0,height,offset),Vector3(width,0.2,body_len),"concrete" if bus else "slab",angles)
	if bus:
		g.block(base+pose.y*1.43,Vector3(width+0.04,0.43,length+0.05),"rust",angles)
		for z in [-4.7,-1.3,2.5,5.25]:
			g.block(base+pose*Vector3(0,2.5,z),Vector3(width,1.7,0.29),"slab",angles)
	for side in [-1,1]:
		g.block(base+pose*Vector3(0,0.42,length*0.329*side),Vector3(width+0.16,0.86,1),"ink",angles)

func _rubble(g,rng: RandomNumberGenerator,foot: Vector3,extent: Vector3) -> void:
	# Broken concrete has a ragged silhouette even without any textures. Bake
	# the whole pile into one static concave collision and one draw per colour.
	var mesh := ArrayMesh.new()
	for tone in ["break","ash","concrete"]:
		var s := SurfaceTool.new()
		s.begin(Mesh.PRIMITIVE_TRIANGLES)
		s.set_material(g.material(tone))
		for j in 5:
			var offset := Vector2.from_angle(rng.randf()*TAU)*rng.randf_range(0.22,0.88)
			if j==0 and tone=="break":
				offset = Vector2.ZERO
			var center := Vector3(offset.x*extent.x,0,offset.y*extent.z)
			var h := extent.y*(1.0-offset.length())*rng.randf_range(0.65,1.1)
			var top := PackedVector3Array()
			var low := PackedVector3Array()
			var rot := rng.randf()*TAU
			var size := rng.randf_range(0.27,0.67)
			for k in 5:
				var v := Vector2.from_angle(rot+TAU*k/5.0)*size*rng.randf_range(0.8,1.2)
				var corner := Vector3(v.x*extent.x,0,v.y*extent.z)
				low.append(center+corner-Vector3.UP*0.18)
				top.append(center+corner*0.72+Vector3.UP*h*rng.randf_range(0.28,1.22))
			for k in 5:
				var n := (k+1)%5
				for pt in [low[k],low[n],top[n],low[k],top[n],top[k]]:
					s.add_vertex(pt)
				if k>0 and k<4:
					for pt in [top[0],top[k],top[n]]:
						s.add_vertex(pt)
		s.generate_normals()
		s.commit(mesh)
	var node := MeshInstance3D.new()
	node.mesh = mesh
	node.position = foot-g.ORIGIN
	g.attach(g.part,node,"Spall_"+str(g.part.get_child_count()))
	var body := StaticBody3D.new()
	var collider := CollisionShape3D.new()
	collider.shape = mesh.create_trimesh_shape()
	g.attach(node,body,"Body")
	g.attach(body,collider,"Rubble")
