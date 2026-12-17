extends SceneTree
## Static screening, not a stress analysis. Start at the foundation slab, dock
## piles and ground tiles. Follow solid contacts through the whole structure.
## Independently list individual pieces without a direct underside bearing for
## manual inspection of cantilevers, suspended beams and diagonal contacts.
var blocks := {}
var edge := {}
var floating := 0
var report := PackedStringArray()

func _initialize() -> void:
	call_deferred("run")

func run() -> void:
	var city := preload("res://level/bund.tscn").instantiate()
	root.add_child(city)
	await physics_frame
	await physics_frame
	var space: PhysicsDirectSpaceState3D = city.get_world_3d().direct_space_state
	var pending: Array = []
	var grounded := {}
	for group in city.get_children():
		for m in group.get_children():
			var body := m.get_node_or_null("Body") as StaticBody3D
			if not body:
				continue
			var key := body.get_rid()
			blocks[key] = m
			edge[key] = []
			if group.name == &"Streets" or m.name.begins_with("Basement_") or (group.name == &"Quay" and m.global_position.y <= -2):
				pending.append(key)
				grounded[key] = true
	var q := PhysicsShapeQueryParameters3D.new()
	for rid in blocks:
		var item: MeshInstance3D = blocks[rid]
		if not item.mesh is BoxMesh:
			var ray := PhysicsRayQueryParameters3D.create(item.position+Vector3.UP*0.06,item.position-Vector3.UP*0.11,1,[rid])
			var floor_hit := space.intersect_ray(ray)
			if not floor_hit.is_empty():
				edge[floor_hit.rid].append(rid)
			continue
		var shape := BoxShape3D.new()
		shape.size = item.mesh.size+Vector3.ONE*0.05
		q.shape = shape
		q.transform = item.global_transform
		q.exclude = [rid]
		for hit in space.intersect_shape(q,512):
			edge[rid].append(hit.rid)
			edge[hit.rid].append(rid)
		if not grounded.has(rid):
			_audit(space,item,rid)
	while pending.size():
		var next = pending.pop_back()
		for other in edge[next]:
			if not grounded.has(other):
				grounded[other] = true
				pending.append(other)
	for rid in blocks:
		if grounded.has(rid):
			continue
		var item: MeshInstance3D = blocks[rid]
		floating += 1
		print("ISOLATED ",item.get_parent().name,"/",item.name," ",item.position+Vector3(480,0,560)," ",item.get_aabb().size)
	print("Static solids ",blocks.size()," | isolated ",floating)
	if "--audit" in OS.get_cmdline_user_args():
		for row in report:
			print(row)
	var braced := _tower_seats(city.get_node("ShearedFloors"),space,0.64,[&"Podium",&"WestAbutment"])
	braced = _tower_seats(city.get_node("Hospital"),space,-0.36,[&"Hospital"]) and braced
	braced = _tower_seats(city.get_node("Mall"),space,-0.26,[&"Mall"]) and braced
	quit(1 if floating or not braced else 0)

# Treat the connected tilted structure as one stiff piece. Sample the bottom
# of each floor in local coordinates, then project real contacts onto XZ.
# Volume weighting assumes equal density, ignoring reinforcement and voids.
func _tower_seats(tower: Node3D,space: PhysicsDirectSpaceState3D,tilt: float,bases: Array) -> bool:
	var parts: Array[MeshInstance3D] = []
	var ignore: Array[RID] = []
	var mass := 0.0
	var moment := Vector3.ZERO
	for m in tower.get_children():
		if not m is MeshInstance3D or not is_equal_approx(m.rotation.z,tilt):
			continue
		parts.append(m)
		var volume: float = m.mesh.size.x*m.mesh.size.y*m.mesh.size.z
		mass += volume
		moment += volume*m.global_position
		ignore.append(m.get_node("Body").get_rid())
	if parts.is_empty():
		push_error("No tilted pieces in "+str(tower.name))
		return false
	var center := moment/mass
	var seats := PackedVector2Array()
	var touched := {}
	for m in parts:
		if not m.name.begins_with("Slab_"):
			continue
		var s: Vector3 = m.mesh.size
		var samples := ceili(s.x/0.05)
		for x in range(samples+1):
			for z in range(16):
				var p := m.global_transform*Vector3((float(x)/samples-0.5)*s.x,-s.y/2,(z/15.0-0.5)*s.z)
				var ray := PhysicsRayQueryParameters3D.create(p+Vector3.UP*0.14,p-Vector3.UP*0.025,1,ignore)
				var hit := space.intersect_ray(ray)
				if hit.is_empty():
					continue
				var group: StringName = hit.collider.get_parent().get_parent().name
				if group in bases:
					touched[group] = true
					seats.append(Vector2(p.x,p.z))
	var hull := Geometry2D.convex_hull(seats)
	var stable := touched.size()==bases.size() and hull.size()>=4 and Geometry2D.is_point_in_polygon(Vector2(center.x,center.z),hull)
	print(tower.name," bearing groups ",touched.keys()," | centroid ",center+Vector3(480,0,560)," | inside support polygon ",stable)
	return stable

func _audit(space: PhysicsDirectSpaceState3D,m: MeshInstance3D,rid: RID) -> void:
	var near := 0
	var low := 1000.0
	var s: Vector3 = m.mesh.size
	for x in [-0.98,0,0.98]:
		for z in [-0.98,0,0.98]:
			var p := m.global_transform*(Vector3(s.x*x,-s.y,s.z*z)*0.5)
			var ray := PhysicsRayQueryParameters3D.create(p+Vector3.UP*0.03,p-Vector3.UP*300,1,[rid])
			ray.hit_from_inside = true
			var hit := space.intersect_ray(ray)
			if not hit.is_empty():
				var delta: float = p.y-hit.position.y
				low = minf(low,delta)
				if delta < 0.10:
					near += 1
	if near == 0:
		report.append("%s/%s  gap=%.2f  pos=%s size=%s"%[m.get_parent().name,m.name,low,m.position+Vector3(480,0,560),s])
