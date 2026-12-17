extends RefCounted
## Each group in the plan describes one street incident or part of a block.
## Entries are [prop, east, south, yaw in degrees, optional floor height].
func build(g) -> void:
	var kit = preload("res://tools/bund/props/kit.gd").new()
	preload("res://tools/bund/props/traffic.gd").new().define(kit)
	preload("res://tools/bund/props/bus_shell.gd").new().define(kit)
	preload("res://tools/bund/props/relief.gd").new().define(kit)
	preload("res://tools/bund/props/freight.gd").new().define(kit)
	preload("res://tools/bund/props/street.gd").new().define(kit)
	kit.finish()
	var plan = JSON.parse_string(FileAccess.get_file_as_string("res://tools/bund/props/streets.json"))
	g.zone("StreetProps")
	for group in plan.values():
		for p in group:
			kit.place(g,p[0],p[1],p[2],p[3],p[4] if p.size()>4 else 0)
	print("Street props / ",kit.meshes.size()," forms / ",g.part.get_child_count()," placed")
