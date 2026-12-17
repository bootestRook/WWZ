extends Node3D
## Keep editable meshes and their physics nodes. Draw repeated shapes
## together per district, so distant districts can still be culled.
func _ready() -> void:
	for district in get_children():
		var groups := {}
		for part in district.get_children():
			if not part is MeshInstance3D or not part.visible:
				continue
			var shared = part.mesh.material if part.mesh is BoxMesh else part.mesh
			var key := [shared,part.layers,part.cast_shadow]
			if not groups.has(key):
				groups[key] = []
			groups[key].append(part)
		for key in groups:
			var boxes: Array = groups[key]
			if boxes.size()<3:
				continue
			var batch := MultiMesh.new()
			batch.transform_format = MultiMesh.TRANSFORM_3D
			if key[0] is Mesh:
				batch.mesh = key[0]
			else:
				var cube := BoxMesh.new()
				cube.size = Vector3.ONE
				cube.material = key[0]
				batch.mesh = cube
			batch.instance_count = boxes.size()
			for i in boxes.size():
				var box: MeshInstance3D = boxes[i]
				batch.set_instance_transform(i,box.transform.scaled_local(box.mesh.size) if box.mesh is BoxMesh else box.transform)
				box.hide()
			var view := MultiMeshInstance3D.new()
			view.layers = key[1]
			view.cast_shadow = key[2]
			view.multimesh = batch
			district.add_child(view)
