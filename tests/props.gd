extends SceneTree
## Check the footprint, including corners. A rotated deck's bounding box
## can include open air. Use real floor contacts, ignoring other props.
func _initialize() -> void:
	call_deferred("run")

func run() -> void:
	var city := preload("res://level/bund.tscn").instantiate()
	root.add_child(city)
	await physics_frame
	await physics_frame
	var space: PhysicsDirectSpaceState3D = city.get_world_3d().direct_space_state
	var props := city.get_node("StreetProps")
	var ignore: Array[RID] = []
	for item in props.get_children():
		var body := item.get_node_or_null("Body") as StaticBody3D
		if body:
			ignore.append(body.get_rid())
	var ray := PhysicsRayQueryParameters3D.new()
	ray.exclude = ignore
	var failed := 0
	for item in props.get_children():
		var vertices: PackedVector3Array = item.mesh.surface_get_arrays(0)[Mesh.ARRAY_VERTEX]
		var box := AABB(vertices[0],Vector3.ZERO)
		for v in vertices:
			box = box.expand(v)
		var bad := 0
		for i in 9:
			var p: Vector3 = item.global_transform * Vector3(
				lerpf(box.position.x,box.end.x,0.04+(i%3)*0.46),0,
				lerpf(box.position.z,box.end.z,0.04+floorf(i/3.0)*0.46))
			ray.from = p+Vector3.UP*0.055
			ray.to = p-Vector3.UP*0.055
			var hit := space.intersect_ray(ray)
			if hit.is_empty() or hit.normal.y<0.99:
				bad += 1
		if bad:
			print("GAP ",item.name," ",item.position+Vector3(480,0,560)," @",item.rotation_degrees.y," samples ",bad)
			failed += 1
	print("Footprints ",props.get_child_count()," | failed ",failed)
	quit(1 if failed else 0)
