extends RefCounted
## The rear wheel on the torn side is gone. The failed suspension leaves
## the low deck resting at grade. Both ends of the aisle open to the street.

func define(b) -> void:
	b.begin("bus_shell", 2.70, 11.60, 0)
	b.box(0, 0.022, 0, 2.60, 0.044, 11.32, "dark")
	b.box(0, 2.88, 0, 2.66, 0.36, 11.36, "chalk")
	b.box(0, 3.175, 1.82, 1.89, 0.23, 3.47, "slab")
	b.hit(0, 2.88, 0, 2.66, 0.36, 11.36)
	for s: float in [-1.0, 1.0]:
		_end(b, s)
		_side(b, s)
		_wheel(b, s, -1.74)
	_wheel(b, 1.0, 3.58)
	# Folded leaves flank the open front door.
	for z: float in [-4.94, -2.36]:
		b.box(1.18, 1.372, z, 0.34, 2.656, 0.22, "ink")
		b.box(1.18, 1.43, z, 0.35, 2.32, 0.07, "concrete")
	b.box(1.18, 2.59, -3.65, 0.30, 0.22, 2.36, "ink")
	b.hit(1.18, 2.59, -3.65, 0.30, 0.22, 2.36)
	# The roof rail is still tied into both pillars above the rear breach.
	b.rod(-1.17, 0.038, 2.38, -1.17, 2.70, 2.29, 0.31, 0.17, "rust")
	b.rod(-1.17, 2.70, 5.04, -1.17, 0.038, 4.91, 0.32, 0.16, "concrete")
	b.rod(-1.18, 2.69, 2.34, -1.18, 2.50, 3.83, 0.26, 0.16, "dark")
	b.rod(-1.18, 2.50, 3.83, -1.18, 2.69, 5.01, 0.26, 0.16, "dark")
	b.hit(-1.18, 2.555, 3.65, 0.30, 0.29, 2.36)
	for s: float in [-1.0, 1.0]:
		b.box(s * 1.13, 0.053, -s * 3.65, 0.25, 0.018, 2.30, "amber")


func _end(b, s: float) -> void:
	b.hit(0, 1.35, s * 5.61, 2.60, 2.70, 0.38)
	b.box(0, 0.632, s * 5.57, 2.60, 1.176, 0.30, "chalk")
	b.box(0, 0.92, s * 5.72, 2.60, 0.27, 0.035, "blue")
	b.box(0, 0.39, s * 5.70, 2.60, 0.19, 0.20, "dark")
	b.taper(0, 1.96, s * 5.57, 2.56, 0.30, 2.56, 0.30, 1.48, "glass", 0, -s * 0.14)
	for x: float in [-0.89, 0.89]:
		b.box(x, 0.71, s * 5.73, 0.40, 0.16, 0.08, "white" if s < 0 else "red")
	if s < 0:
		b.box(0, 2.87, -5.69, 1.94, 0.26, 0.055, "ink")


func _side(b, s: float) -> void:
	# The opposite sides have mirrored openings. Short corner panels and
	# the long window bays leave z = 2.47 to 4.83 open on the torn side.
	b.hit(s * 1.165, 1.35, s * 1.535, 0.37, 2.70, 8.01)
	b.hit(s * 1.165, 1.35, -s * 5.185, 0.37, 2.70, 0.71)
	b.box(s * 1.15, 0.632, s * 1.57, 0.28, 1.176, 7.72, "chalk")
	# Two blown-out window bays reveal the other approach. The lower
	# panel and the continuous structural rail are still in place.
	for z: float in [-1.31,0.61,2.53,4.45]:
		if z == -1.31 or z == 2.53:
			b.box(s * 1.15, 1.96, s*z, 0.21, 1.48, 1.91, "glass")
		else:
			b.box(s * 1.15, 2.61, s*z, 0.21, 0.18, 1.91, "glass")
			b.box(s * 1.15, 1.25, s*z, 0.25, 0.09, 1.91, "dark")
	# Low benches sit clear of the two open bays and of the turning space.
	for z: float in [-0.84,0.62]:
		b.box(s*0.86,0.275,s*z,0.35,0.47,0.92,"dark")
		b.box(s*0.86,0.555,s*z,0.38,0.09,0.92,"blue")
	b.hit(s*0.86,0.30,0,0.36,0.60,2.7)
	b.rod(s*0.94,2.48,-2.2,s*0.94,2.48,2.2,0.06,0.07,"amber")
	for z: float in [-2.22,2.22]:
		b.cyl(s*0.94,1.368,z,0.041,2.66,"amber")
	b.box(s*0.67,0.051,0,0.055,0.012,3.24,"sand")
	b.box(s * 1.15, 1.372, -s * 5.23, 0.28, 2.656, 0.52, "chalk")
	b.box(s * 1.29, 0.92, s * 1.57, 0.03, 0.27, 7.72, "blue")
	for z: float in [-2.27, -0.35, 1.57, 3.49, 5.41]:
		b.box(s * 1.15, 1.96, s * z, 0.27, 1.48, 0.13, "chalk")


func _wheel(b, s: float, z: float) -> void:
	b.cyl(s * 1.16, 0.455, z, 0.455, 0.34, "ink", "x")
	b.cyl(s * 1.34, 0.455, z, 0.24, 0.02, "concrete", "x")
