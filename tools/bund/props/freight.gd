extends RefCounted


func define(b) -> void:
	_container(b, false)
	_container(b, true)
	_forklift(b)
	b.begin("pallet", 1.2, 1.0, 0)
	_pallet(b)
	b.begin("freight", 1.2, 1.0, 1.25)
	_pallet(b)
	for x in [-0.29, 0.29]:
		for y in [0.42, 0.96]:
			b.box(x, y, 0, 0.57, 0.54, 0.96, "sand" if y < 0.5 else "chalk")
		b.box(x, 0.695, 0, 0.065, 1.11, 0.975, "dark")
	_spool(b)
	_pipes(b)
	_mixer(b)
	b.begin("barrel", 0.65, 0.65, 0.9)
	b.cyl(0, 0.45, 0, 0.305, 0.88, "slab")
	for y in [0.02, 0.31, 0.59, 0.88]:
		b.cyl(0, y, 0, 0.325, 0.04, "dark")
	b.cyl(0, 0.45, 0, 0.31, 0.22, "rust")
	_stall(b)
	_handcart(b)
	_fishbox(b)
	_spill(b)
	_shutter(b)
	_scooter(b)


func _container(b, opened: bool) -> void:
	# The folded door occupies the outer strip of the left wall.
	if opened:
		b.begin("open_hold", 2.44, 6.06, 0)
		b.hit(-1.12, 1.295, 0, 0.20, 2.59, 6.06)
		b.hit(1.16, 1.295, 0, 0.12, 2.59, 6.06)
		b.hit(0, 1.295, 2.97, 2.44, 2.59, 0.12)
		b.hit(0.59, 1.295, -2.97, 1.18, 2.59, 0.12)
		b.hit(0, 2.525, 0, 2.44, 0.13, 6.06)
		b.box(0, 0.015, 0, 2.44, 0.03, 6.06, "dark")
		b.box(0, 1.25, 2.97, 2.38, 2.5, 0.12, "concrete")
		b.box(-1.18, 1.25, -2.44, 0.08, 2.46, 1.18, "slab")
	else:
		b.begin("container", 2.44, 6.06, 2.59)
		b.box(0, 1.23, 0.05, 2.2, 2.46, 5.96, "dark")
		b.box(-0.58, 1.24, -2.96, 1.14, 2.44, 0.08, "slab")
		b.box(-0.26, 1.24, -3.01, 0.07, 2.46, 0.04, "dark")
	b.box(0, 2.525, 0, 2.44, 0.13, 6.06, "dark")
	b.box(0.58, 1.24, -2.96, 1.14, 2.44, 0.08, "slab")
	for x in [0.25, 0.88]:
		b.box(x, 1.24, -3.01, 0.07, 2.46, 0.04, "dark")
	b.box(0.6, 1.87, -3.005, 0.37, 0.26, 0.02, "amber")
	for side in [-1, 1]:
		var folded: bool = opened and side == -1
		var wall_x: float = -1.08 if folded else side * 1.14
		b.box(wall_x, 1.23, 0, 0.12, 2.46, 6.06, "concrete" if opened else "blue")
		for z in [-2.48, -1.49, -0.5, 0.5, 1.49, 2.48]:
			if not folded or z > -1.8:
				b.box(side * 1.18, 1.24, z, 0.08, 2.4, 0.13, "dark")


func _forklift(b) -> void:
	b.begin("forklift", 1.35, 3.5, 0)
	b.hit(0, 0.45, 0.54, 1.33, 0.9, 2.42)
	b.hit(0, 1.52, 0.14, 1.18, 1.46, 1.62)
	b.taper(0, 0.52, 0.62, 1.16, 2.0, 1.26, 2.26, 0.54, "slab")
	b.taper(0, 0.985, 1.29, 1.25, 0.89, 1.08, 0.65, 0.39, "amber")
	b.box(0, 0.89, 0.54, 0.62, 0.2, 0.56, "dark")
	b.box(0, 1.19, 0.81, 0.62, 0.55, 0.1, "ink", 8)
	for s in [-1, 1]:
		b.cyl(0.55 * s, 0.32, -0.15, 0.32, 0.25, "ink", "x")
		b.cyl(0.55 * s, 0.27, 1.3, 0.27, 0.25, "ink", "x")
		b.rod(0.56 * s, 0.76, -0.35, 0.56 * s, 2.11, -0.13, 0.08, 0.09, "dark")
		b.box(0.56 * s, 1.46, 0.91, 0.08, 1.36, 0.09, "dark")
		b.box(0.45 * s, 1.18, -0.55, 0.12, 2.14, 0.18, "dark")
		b.box(0.32 * s, 0.07, -1.15, 0.14, 0.08, 1.2, "soot")
		b.box(0.32 * s, 0.4, -0.64, 0.14, 0.68, 0.1, "soot")
	b.box(0, 0.64, -0.61, 1.18, 0.24, 0.12, "amber")
	b.box(0, 2.17, -0.55, 1.02, 0.16, 0.18, "dark")
	b.box(0, 2.145, 0.38, 1.29, 0.11, 1.32, "chalk")
	b.rod(0, 0.76, -0.31, 0, 1.2, 0.05, 0.08, 0.08, "ink")
	b.cyl(0, 1.2, 0.05, 0.2, 0.05, "ink")


func _pallet(b) -> void:
	for x in [-0.52, 0, 0.52]:
		b.box(x, 0.05, 0, 0.16, 0.1, 1.0, "ash")
	for z in [-0.41, -0.205, 0, 0.205, 0.41]:
		b.box(0, 0.125, z, 1.2, 0.05, 0.18, "sand")


func _spool(b) -> void:
	b.begin("spool", 1.35, 1.55, 1.55)
	b.cyl(0, 0.775, 0, 0.59, 1.14, "soot", "x")
	for s in [-1, 1]:
		b.cyl(0.61 * s, 0.775, 0, 0.775, 0.09, "sand", "x")
		b.cyl(0.66 * s, 0.775, 0, 0.2, 0.03, "dark", "x")
		b.cyl(0.28 * s, 0.775, 0, 0.6, 0.055, "ash", "x")
		b.box(0, 0.065, 0.49 * s, 1.33, 0.13, 0.18, "ash")


func _pipes(b) -> void:
	b.begin("pipe", 2.0, 5.0, 1.25)
	for z in [-1.65, 1.65]:
		b.box(0, 0.065, z, 2.0, 0.13, 0.22, "ash")
		for x in [-0.92, 0.92]:
			b.box(x, 0.21, z, 0.16, 0.16, 0.22, "sand")
	# The second row sits in the valleys of the first.
	for p in [Vector2(-0.6, 0.43), Vector2(0, 0.43), Vector2(0.6, 0.43),
			Vector2(-0.3, 0.95), Vector2(0.3, 0.95)]:
		b.cyl(p.x, p.y, 0, 0.3, 4.98, "slab", "z")
		for z in [-2.49, 2.49]:
			b.cyl(p.x, p.y, z, 0.234, 0.02, "ink", "z")


func _mixer(b) -> void:
	b.begin("mixer", 1.3, 1.9, 0)
	b.hit(0, 0.72, 0, 1.02, 1.44, 1.63)
	b.box(0, 0.32, 0.08, 0.87, 0.13, 1.47, "dark")
	for s in [-1, 1]:
		b.cyl(0.51 * s, 0.25, 0.58, 0.25, 0.22, "ink", "x")
		b.rod(0.38 * s, 0.28, -0.45, 0.38 * s, 1.02, 0, 0.1, 0.1, "dark")
		b.box(0.38 * s, 0.14, -0.54, 0.11, 0.28, 0.12, "dark")
	b.box(0, 0.67, 0.64, 0.63, 0.57, 0.6, "slab")
	b.cyl(0, 1.05, -0.07, 0.47, 0.76, "concrete", "z")
	b.cyl(0, 1.05, -0.49, 0.39, 0.27, "amber", "z")
	b.cyl(0, 1.05, -0.7, 0.29, 0.36, "ash", "z")
	b.cyl(0, 1.05, -0.91, 0.32, 0.07, "chalk", "z")
	b.cyl(0, 1.05, -0.94, 0.25, 0.02, "ink", "z")
	b.cyl(0.49, 1.02, 0, 0.055, 0.26, "dark", "x")
	b.cyl(0.61, 1.02, 0, 0.25, 0.065, "amber", "x")


func _stall(b) -> void:
	b.begin("stall", 3.0, 2.0, 0)
	b.hit(0, 0.5, -0.46, 2.72, 1.0, 0.94)
	b.hit(0, 2.39, 0, 3.0, 0.3, 2.0)
	for x in [-1.28, 1.28]:
		for z in [-0.77, 0.77]:
			b.box(x, 1.145, z, 0.085, 2.29, 0.085, "dark")
			b.hit(x, 1.145, z, 0.085, 2.29, 0.085)
	b.taper(0, 2.41, 0, 3.0, 2.0, 2.78, 0.28, 0.26, "chalk")
	b.box(0, 2.25, 0, 2.88, 0.09, 1.83, "dark")
	b.box(0, 2.19, -0.95, 2.99, 0.2, 0.08, "teal")
	b.box(0, 0.39, -0.44, 2.57, 0.78, 0.75, "slab")
	b.box(0, 0.82, -0.46, 2.72, 0.08, 0.94, "white")
	for x in [-0.81, 0, 0.81]:
		b.box(x, 0.94, -0.47, 0.73, 0.16, 0.67, "ash")
		b.box(x, 1.02, -0.47, 0.65, 0.02, 0.59, "dark")
		if x != 0:
			b.taper(x, 1.07, -0.47, 0.6, 0.54, 0.38, 0.32, 0.1, "olive" if x < 0 else "sand")


func _handcart(b) -> void:
	b.begin("handcart", 1.0, 1.9, 0)
	b.hit(0, 0.165, -0.11, 1.0, 0.33, 1.68)
	b.hit(0, 0.62, 0.76, 0.95, 0.64, 0.23)
	b.box(0, 0.285, -0.11, 1.0, 0.09, 1.68, "ash")
	for s in [-1, 1]:
		for z in [-0.7, 0.48]:
			b.cyl(0.39 * s, 0.125, z, 0.125, 0.09, "ink", "x")
		b.rod(0.42 * s, 0.28, 0.63, 0.42 * s, 0.9, 0.90, 0.05, 0.05, "dark")
		b.box(0.47 * s, 0.38, -0.11, 0.05, 0.1, 1.68, "slab")
	b.box(0, 0.90, 0.90, 0.96, 0.08, 0.09, "teal")


func _fishbox(b) -> void:
	b.begin("fishbox", 1.2, 0.8, 0.84)
	for i in 3:
		var y: float = i * 0.28
		b.taper(0, y + 0.115, 0, 1.1, 0.71, 1.18, 0.78, 0.23, "chalk")
		b.box(0, y + 0.255, 0, 1.2, 0.05, 0.8, "white")
		b.box(0, y + 0.16, 0, 0.23, 0.055, 0.79, "ash")
	for x in [-0.39, 0.39]:
		b.box(x, 0.415, 0, 0.052, 0.83, 0.81, "teal")


func _spill(b) -> void:
	b.begin("spill", 2.3, 1.4, 0)
	# A crate on its side, open to the right, with the load rolling away.
	b.box(-1.08, 0.26, 0.12, 0.06, 0.52, 0.82, "olive")
	for z in [-0.265, 0.505]:
		b.box(-0.84, 0.26, z, 0.45, 0.52, 0.05, "olive")
	for y in [0.03, 0.49]:
		b.box(-0.84, y, 0.12, 0.45, 0.06, 0.73, "olive")
		b.box(-0.61, y, 0.12, 0.06, 0.06, 0.84, "ash")
	for p in [Vector2(-0.48, -0.1), Vector2(-0.34, 0.33), Vector2(-0.24, 0.04),
			Vector2(0.1, -0.13), Vector2(0.26, 0.48), Vector2(0.62, -0.52), Vector2(1.02, -0.21)]:
		b.taper(p.x, 0.085, p.y, 0.19, 0.19, 0.13, 0.13, 0.17, "sand" if p.y < 0 else "slab")


func _shutter(b) -> void:
	b.begin("shutter", 3.0, 2.0, 0)
	# The fallen edge bears on a pair of crates. The right posts remain upright.
	for z in [-0.77, 0.77]:
		b.box(1.39, 1.125, z, 0.1, 2.25, 0.1, "dark")
		b.hit(1.39, 1.125, z, 0.1, 2.25, 0.1)
		b.box(-1.19, 0.31, z, 0.58, 0.62, 0.45, "ash")
		b.box(-1.19, 0.66, z, 0.6, 0.08, 0.46, "sand")
		b.rod(-1.42, 0.72, z, 1.39, 2.25, z, 0.09, 0.09, "dark")
		b.rod(-0.64, 0.009, z, -0.86, 1.02, z, 0.08, 0.08, "dark")
	b.box(0, 1.55, 0, 3.33, 0.10, 2.0, "slab", 0, 0, 28.57)
	b.box(0, 1.48, -0.96, 3.30, 0.19, 0.07, "rust", 0, 0, 28.57)
	for i in 5:
		var x: float = -1.2 + 0.6 * i
		b.hit(x, 1.55 + x * 0.545, 0, 0.6, 0.34, 2.0)
	b.hit(-1.02, 0.43, 0, 0.95, 0.86, 2.0)


func _scooter(b) -> void:
	b.begin("scooter", 0.7, 1.8, 0)
	b.hit(0, 0.42, 0, 0.46, 0.84, 1.68)
	for z in [-0.67, 0.67]:
		b.cyl(0, 0.23, z, 0.23, 0.13, "ink", "x")
		b.cyl(0, 0.23, z, 0.13, 0.145, "slab", "x")
	b.box(0, 0.27, 0.03, 0.39, 0.12, 0.98, "soot")
	b.taper(0, 0.515, 0.43, 0.34, 0.62, 0.48, 0.76, 0.42, "slab", 0, 0.03)
	b.box(0, 0.75, 0.45, 0.43, 0.1, 0.76, "ink")
	b.box(0, 0.65, 0.834, 0.25, 0.08, 0.04, "red")
	b.rod(0, 0.24, -0.67, 0, 1.06, -0.37, 0.11, 0.11, "dark")
	b.taper(0, 0.57, -0.4, 0.35, 0.22, 0.46, 0.29, 0.59, "chalk", 0, -0.07)
	b.box(0, 1.04, -0.37, 0.7, 0.06, 0.07, "ink")
	b.box(0, 1.06, -0.41, 0.32, 0.22, 0.2, "slab")
	b.cyl(0, 1.07, -0.515, 0.09, 0.04, "white", "z")
	b.rod(-0.28, 0.016, 0.21, -0.1, 0.29, 0.27, 0.045, 0.045, "dark")
