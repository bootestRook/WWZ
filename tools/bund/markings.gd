extends RefCounted
## Paint survives on the level approaches. Stop before the broken decks,
## the terminal forecourt and the starts of pedestrian ramps.
var surface := SurfaceTool.new()
var origin: Vector3

func build(g) -> void:
	origin = g.ORIGIN
	surface.begin(Mesh.PRIMITIVE_TRIANGLES)
	surface.set_material(g.material("slab"))
	surface.set_normal(Vector3.UP)
	# Centre of crossing, direction of traffic, number of stripes.
	for c in [[446,112,180,10],[446,159,180,10],[457,170,-90,8],
			[480,294,180,10],[442,352,180,11],[548,352,0,10],
			[431,396,-90,9],[558,390,90,10],[207,316,-90,8],
			[180,326,180,10],[106,396,90,10],[96,407,180,10],
			[96,525,180,10],[237,536,-90,10],[248,525,180,9],
			[736,327,0,10],[749,318,90,8],[736,396,180,10],
			[848,406,-90,10],[856,417,0,10],[735,498,0,9],
			[822,171,180,10],[822,110,180,10],[835,100,90,9]]:
		var basis := Basis(Vector3.UP,deg_to_rad(c[2]))
		var mid := Vector3(c[0],0.024,c[1])-origin
		for i in c[3]:
			var offset: float = i-(c[3]-1)*0.5
			_stripe(mid+basis.x*offset,basis.x*0.43,basis.z*3.2)
		_stripe(mid+basis.z*2.75+basis.x*c[3]*0.25,basis.x*(c[3]*0.5),basis.z*0.29)
	for section in [[446,81,446,105],[446,130,446,155],[480,251,480,290],
			[442,357,442,389],[548,357,548,381],[374,396,426,396],
			[564,390,630,390],[212,316,279,316],[108,396,171,396],
			[96,412,96,520],[105,536,143,536],[248,464,248,519],
			[736,333,736,390],[755,318,889,318],[747,406,843,406],
			[856,422,856,455],[844,510,745,510],[822,116,822,165],
			[692,100,814,100],[840,100,897,100],[904,109,904,176]]:
		var a := Vector3(section[0],0.024,section[1])-origin
		var b := Vector3(section[2],0.024,section[3])-origin
		var axis := a.direction_to(b)
		for i in range(2,int(a.distance_to(b))-1,7):
			_stripe(a+axis*i,Vector3.UP.cross(axis)*0.15,axis*2.85)
	var markings := MeshInstance3D.new()
	markings.mesh = surface.commit()
	markings.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	g.attach(g.part,markings,"Crossings")

func _stripe(p: Vector3,x: Vector3,z: Vector3) -> void:
	var a := p-(x+z)/2
	for delta in [Vector3.ZERO,x,x+z,Vector3.ZERO,x+z,z]:
		surface.add_vertex(a+delta)
