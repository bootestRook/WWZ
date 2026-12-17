extends RefCounted
## Temporary triage, check-in and abandoned passenger belongings.

func define(b) -> void:
	_tent(b)
	_beds(b)
	_overturned_gurney(b)
	_spilled_kit(b)
	_supplies(b)
	_registration(b)
	_rail(b, false)
	_rail(b, true)
	_booth(b)
	_baggage(b)
	_waiting_area(b)


func _tent(b) -> void:
	b.begin("aid_tent", 5, 6, 0)
	b.taper(0, 2.96, 0, 5, 5.97, 0.18, 5.97, 1.12, "white")
	for s: float in [-1.0, 1.0]:
		var x: float = 2.4 * s
		b.hit(x, 1.2, 0, 0.14, 2.4, 6)
		for z: float in [-2.92, 0.0, 2.92]:
			b.box(x, 1.2, z, 0.14, 2.4, 0.14, "dark")
		b.box(x, 1.27, 0, 0.06, 2.26, 5.84, "chalk")
		b.box(x, 1.68, 0, 0.08, 0.22, 5.84, "teal")
		b.box(x, 2.3, 0, 0.2, 0.2, 6, "white")
		b.box(0, 2.3, 2.93 * s, 4.6, 0.2, 0.14, "teal")
		b.box(0, 2.9, 2.985 * s, 0.24, 0.78, 0.026, "teal")
		b.box(0, 2.9, 2.985 * s, 0.78, 0.24, 0.03, "teal")


func _beds(b) -> void:
	b.begin("gurney", 0.8, 2, 1.05)
	for s: float in [-1.0, 1.0]:
		var x: float = 0.31 * s
		b.box(x, 0.19, 0, 0.07, 0.07, 1.66, "dark")
		for z: float in [-0.73, 0.73]:
			b.cyl(x, 0.1, z, 0.1, 0.085, "ink", "x")
			b.rod(x, 0.19, z, x, 0.85, -z, 0.065, 0.065, "concrete")
			b.box(0.375 * s, 0.98, z * 0.7, 0.05, 0.24, 0.05, "dark")
		b.box(0.375 * s, 1.1, 0, 0.05, 0.05, 1.08, "dark")
	b.box(0, 0.85, 0, 0.8, 0.1, 2, "slab")
	b.box(0, 0.97, 0, 0.69, 0.14, 1.94, "teal")
	b.taper(0, 1.095, 0.69, 0.54, 0.39, 0.46, 0.33, 0.11, "white")

	b.begin("cot", 0.85, 2, 0.59)
	for z: float in [-0.74, 0.74]:
		for x: float in [-0.36, 0.36]:
			b.box(x, 0.02, z, 0.1, 0.04, 0.1, "ink")
			b.rod(x, 0.036, z, -x, 0.48, z, 0.05, 0.05, "dark")
	for x: float in [-0.39, 0.39]:
		b.box(x, 0.48, 0, 0.07, 0.07, 2, "dark")
	b.box(0, 0.535, 0, 0.8, 0.11, 1.98, "chalk")
	b.box(0, 0.605, -0.38, 0.81, 0.03, 1.06, "olive")
	b.taper(0, 0.645, 0.69, 0.54, 0.39, 0.46, 0.33, 0.11, "white")


# The trolley rests on its lower pair of casters, deck edge and side rail.
# The far rail has folded inward and the pad has slid against the floor.
func _overturned_gurney(b) -> void:
	b.begin("fallen_gurney", 1.12, 2, 0)
	b.hit(-0.09,0.4,0,0.87,0.8,1.68)
	b.hit(0.34,0.4,0,0.33,0.8,2)
	for y: float in [0.045,0.755]:
		b.box(-0.365,y,0,0.07,0.07,1.66,"dark")
		for z: float in [-0.73,0.73]:
			b.cyl(-0.46,y,z,0.1,0.09,"ink")
			b.cyl(-0.46,y,z,0.045,0.096,"slab")
			b.rod(-0.365,y,z,0.29,y,-z,0.065,0.065,"slab")
		b.cyl(-0.04,y,0,0.063,0.084,"dark")
	for z: float in [-0.73,0.73]:
		b.box(-0.365,0.4,z,0.06,0.71,0.055,"dark")
	b.box(0.29,0.4,0,0.1,0.8,2,"dark")
	b.box(0.41,0.345,0.08,0.14,0.69,1.94,"teal")
	for z: float in [-0.51,0.51]:
		b.box(0.42,0.025,z,0.24,0.05,0.05,"dark")
		b.rod(0.29,0.775,z,0.51,0.65,z,0.05,0.05,"dark")
	b.box(0.54,0.025,0,0.05,0.05,1.08,"dark")
	b.box(0.51,0.65,0,0.05,0.05,1.08,"dark")


# An open case on its side. The lid, packets and bandage rolls are walkable.
func _spilled_kit(b) -> void:
	b.begin("spilled_kit",1.82,1.32,0)
	b.box(-0.5,0.33,-0.42,0.37,0.66,0.05,"slab")
	for x: float in [-0.685,-0.315]:
		b.box(x,0.33,-0.13,0.045,0.66,0.59,"chalk")
	for y: float in [0.025,0.635]:
		b.box(-0.5,y,-0.13,0.34,0.05,0.59,"white")
	b.box(-0.5,0.334,-0.385,0.31,0.56,0.02,"dark")
	b.box(-0.51,0.114,-0.045,0.25,0.13,0.37,"sand")
	b.box(0.3,0.035,-0.2,0.68,0.07,0.79,"slab",0,21)
	b.box(0.3,0.077,-0.2,0.31,0.014,0.09,"teal",0,21)
	b.box(0.3,0.078,-0.2,0.09,0.015,0.31,"teal",0,21)
	b.box(-0.31,0.041,0.28,0.32,0.082,0.18,"white",0,-28)
	b.box(-0.31,0.043,0.28,0.11,0.085,0.18,"teal",0,-28)
	b.box(0.58,0.037,0.41,0.19,0.074,0.12,"sand",0,31)
	b.cyl(0.12,0.084,0.46,0.084,0.18,"white","x")
	b.cyl(0.12,0.084,0.46,0.036,0.184,"dark","x")
	b.cyl(-0.72,0.068,0.52,0.068,0.21,"chalk","z")


func _supplies(b) -> void:
	b.begin("aid_box", 1.2, 0.85, 0.85)
	for h: float in [0.0, 0.46]:
		b.box(-0.25, h + 0.19, 0, 0.66, 0.38, 0.81, "chalk")
		b.box(-0.25, h + 0.42, 0, 0.7, 0.08, 0.85, "slab")
		for z: float in [-0.405, 0.405]:
			b.box(-0.25, h + 0.19, z, 0.075, 0.24, 0.025, "teal")
			b.box(-0.25, h + 0.19, z, 0.24, 0.075, 0.03, "teal")
	b.box(0.36, 0.29, -0.04, 0.44, 0.58, 0.67, "dark")
	b.box(0.36, 0.54, -0.04, 0.48, 0.09, 0.71, "teal")
	b.box(0.36, 0.625, -0.04, 0.18, 0.08, 0.44, "concrete")

	b.begin("screen", 2.3, 0.6, 1.91)
	for x: float in [-1.09, 1.09]:
		b.box(x, 0.035, 0, 0.12, 0.07, 0.6, "dark")
		b.box(x, 0.98, 0, 0.06, 1.84, 0.06, "concrete")
	b.box(0, 1.88, 0, 2.25, 0.06, 0.06, "dark")
	for i: int in range(6):
		var angle: float = 16.0 if i % 2 == 0 else -16.0
		var x: float = (i - 2.5) * 0.36
		b.box(x, 1.02, 0, 0.38, 1.69, 0.045, "chalk", 0, angle)
		b.box(x, 1.59, 0, 0.38, 0.13, 0.055, "teal", 0, angle)


func _registration(b) -> void:
	b.begin("desk", 2, 0.8, 0.81)
	for x: float in [-0.8, 0.8]:
		b.box(x, 0.025, 0, 0.08, 0.05, 0.75, "dark")
		for z: float in [-0.31, 0.31]:
			b.rod(x, 0.025, z, x, 0.77, -z, 0.055, 0.055, "concrete")
	b.box(0, 0.77, 0, 2, 0.08, 0.8, "white")
	b.box(0, 0.56, -0.37, 1.85, 0.34, 0.03, "teal")
	b.box(-0.49, 0.832, 0.13, 0.49, 0.044, 0.34, "dark")
	b.box(-0.49, 1.005, -0.069, 0.49, 0.32, 0.035, "glass", -12)
	b.box(0.47, 0.85, 0.08, 0.32, 0.08, 0.43, "sand", 0, 9)
	b.box(0.48, 0.903, 0.078, 0.29, 0.026, 0.4, "white", 0, -6)


func _rail(b, fallen: bool) -> void:
	b.begin("down_rail" if fallen else "queue", 2.4, 1.2 if fallen else 0.5, 0 if fallen else 1.1)
	# Tip about the rear foot edge until the top bar also touches the ground.
	var pitch: float = PI / 2 + atan2(0.25 - 0.04, 1.1 - 0.06) if fallen else 0.0
	var basis: Basis = Basis(Vector3.RIGHT, pitch)
	var offset: Vector3 = Vector3.ZERO
	if fallen:
		var foot: Vector3 = basis * Vector3(0, 0.06, 0.25)
		var edge: Vector3 = basis * Vector3(0, 1.1, -0.04)
		offset = Vector3(0, -foot.y, -(edge.z + 0.25 * cos(pitch)) / 2)
	var bar: Callable = func(x: float, y: float, w: float, h: float, d: float, mat: String) -> void:
		var center: Vector3 = basis * Vector3(x, y, 0) + offset
		b.box(center.x, center.y, center.z, w, h, d, mat, rad_to_deg(pitch))
	for x: float in [-1.135, 1.135]:
		bar.call(x, 0.03, 0.13, 0.06, 0.5, "dark")
		bar.call(x, 0.54, 0.075, 0.96, 0.075, "slab")
	bar.call(0, 0.24, 2.25, 0.065, 0.065, "concrete")
	bar.call(0, 1.06, 2.4, 0.08, 0.08, "slab")
	for i: int in range(-4, 5):
		bar.call(i * 0.225, 0.64, 0.043, 0.76, 0.043, "concrete")
	bar.call(0, 0.81, 1.2, 0.23, 0.065, "amber")


func _booth(b) -> void:
	b.begin("booth", 2, 2, 2.8)
	b.box(0, 0.08, 0, 1.92, 0.16, 1.92, "dark")
	b.box(0, 0.62, 0, 1.84, 0.92, 1.84, "chalk")
	b.box(0, 0.86, 0, 1.86, 0.13, 1.86, "blue")
	b.box(0, 1.79, 0, 1.8, 1.42, 1.8, "glass")
	for x: float in [-0.9, 0.9]:
		for z: float in [-0.9, 0.9]:
			b.box(x, 1.79, z, 0.09, 1.42, 0.09, "white")
	b.box(0, 1.1, -0.87, 1.84, 0.08, 0.26, "concrete")
	b.box(-0.28, 1.8, -0.91, 0.055, 1.4, 0.05, "chalk")
	b.box(0, 1.27, 0.92, 0.92, 2.22, 0.08, "slab")
	b.box(0, 1.79, 0.96, 0.75, 0.98, 0.04, "glass")
	b.box(0, 2.58, 0, 2, 0.16, 2, "blue")
	b.box(0, 2.73, 0, 2, 0.14, 2, "white")


func _baggage(b) -> void:
	b.begin("case", 0.55, 0.36, 0.75)
	for x: float in [-0.19, 0.19]:
		for z: float in [-0.115, 0.115]:
			b.cyl(x, 0.05, z, 0.05, 0.06, "ink", "x")
		b.box(x * 0.64, 0.9, 0.12, 0.027, 0.33, 0.027, "concrete")
	b.box(0, 0.42, 0, 0.53, 0.68, 0.34, "blue")
	b.box(0, 0.42, -0.03, 0.55, 0.68, 0.037, "ink")
	b.box(0, 1.06, 0.12, 0.29, 0.05, 0.054, "dark")

	b.begin("lost", 1.7, 1.1, 0)
	b.box(-0.39, 0.14, -0.15, 0.76, 0.28, 0.49, "ash", 0, 16)
	b.box(-0.39, 0.15, -0.15, 0.78, 0.04, 0.51, "ink", 0, 16)
	b.box(-0.32, 0.285, 0.09, 0.18, 0.05, 0.06, "dark", 0, 16)
	b.taper(0.43, 0.15, 0.26, 0.73, 0.4, 0.55, 0.28, 0.3, "olive")
	for x: float in [0.28, 0.58]:
		b.taper(x, 0.154, 0.26, 0.065, 0.417, 0.065, 0.297, 0.308, "dark")
	b.box(0.47, 0.026, -0.26, 0.27, 0.052, 0.34, "sand", 0, -21)
	b.box(0.51, 0.057, -0.26, 0.23, 0.01, 0.31, "white", 0, -7)
	b.cyl(-0.35, 0.053, 0.4, 0.053, 0.29, "slab", "x")
	b.cyl(-0.19, 0.053, 0.4, 0.03, 0.04, "teal", "x")


func _waiting_area(b) -> void:
	b.begin("seats", 2.15, 0.75, 0.9)
	for x: float in [-0.8, 0.8]:
		b.box(x, 0.04, 0, 0.13, 0.08, 0.7, "dark")
		b.box(x, 0.22, 0, 0.085, 0.32, 0.12, "concrete")
	b.box(0, 0.37, 0, 2.15, 0.1, 0.13, "dark")
	for x: float in [-0.715, 0.0, 0.715]:
		b.box(x, 0.46, -0.065, 0.65, 0.08, 0.57, "slab")
		b.box(x, 0.71, 0.254, 0.65, 0.53, 0.08, "blue", 12)

	b.begin("trolley", 0.8, 1.4, 0.73)
	for x: float in [-0.34, 0.34]:
		for z: float in [-0.54, 0.54]:
			b.cyl(x, 0.102, z, 0.102, 0.075, "ink", "x")
		b.rod(x, 0.21, 0.4, x, 1.08, 0.65, 0.052, 0.052, "slab")
	b.box(0, 0.22, -0.03, 0.8, 0.09, 1.34, "dark")
	b.box(0, 1.08, 0.65, 0.77, 0.065, 0.065, "ink")
	b.box(0, 0.85, 0.49, 0.74, 0.23, 0.24, "slab")
	b.box(0, 0.86, 0.366, 0.55, 0.14, 0.02, "blue")
	b.box(0, 0.445, -0.14, 0.62, 0.36, 0.85, "sand")
	b.box(0, 0.45, -0.14, 0.63, 0.043, 0.86, "ash")
	b.taper(0, 0.765, -0.05, 0.5, 0.62, 0.41, 0.45, 0.28, "chalk")
