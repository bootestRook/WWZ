extends RefCounted


func define(b) -> void:
	_car(b, "sedan", "slab")
	_car(b, "taxi", "chalk")
	_car(b, "open_car", "sand")
	_car(b, "crushed", "concrete")
	_wreck(b)
	_van(b, false)
	_van(b, true)
	_truck(b)
	_bus(b)


# Axle positions follow the body, not the bumpers. The thin outer discs stay
# within the quoted overall width, clear of the side panels.
func _axles(b, width: float, radius: float, front: float, rear: float) -> void:
	for z in [front, rear]:
		for side in [-1, 1]:
			b.cyl(side * (width / 2 - .14), radius, z, radius, .24, "ink", "x")
			b.cyl(side * (width / 2 - .016), radius, z, radius * .53, .032, "concrete", "x")


func _car(b, key: String, paint: String) -> void:
	var crushed := key == "crushed"
	var opened := key == "open_car"
	var taxi := key == "taxi"
	var half := 2.05 if crushed else 2.30
	var dz := half - 2.30 # Keep the undamaged rear overhang.
	b.begin(key, 1.90, half * 2, 0)
	b.hit(0, .44, 0, 1.86, .88, half * 2)
	b.hit(0, 1.17, .20 + dz, 1.60, .58, 2.10)
	_axles(b, 1.90, .33, -1.42, 1.39 + dz)
	b.box(0, .42, 0, 1.77, .32, half * 2 - .10, "teal" if taxi else paint)
	var nose := -1.46 if crushed else -2.22
	var tail := 1.57 if opened else half - .08
	b.taper(0, .73, (nose + tail) / 2, 1.79, tail - nose, 1.84, tail - nose - .05, .30, paint)
	b.taper(0, 1.135, .18 + dz, 1.78, 2.78, 1.51, 1.67, .51, "glass", 0, .08)
	b.box(0, 1.43, .26 + dz, 1.54, .08, 1.73, paint)
	b.taper(0, 1.135, .19 + dz, 1.81, .115, 1.54, .115, .51, "ink")
	b.box(0, .43, half - .055, 1.82, .18, .11, "dark")
	for side in [-1, 1]:
		b.box(side * .675, .725, half - .09, .40, .15, .18, "red")
		if not crushed:
			b.box(side * .65, .72, -2.22, .45, .145, .085, "white")
	if crushed:
		# Shortened crush zone with two opposed folds above the front axle.
		b.box(0, .77, -1.69, 1.75, .16, .70, "soot", -19)
		b.box(0, .945, -1.49, 1.65, .10, .50, paint, 24)
		b.box(0, .89, -1.87, 1.67, .10, .37, paint, -42)
		b.box(.04, .49, -1.934, 1.76, .23, .12, "dark", 12, 2, 4)
	else:
		b.box(0, .455, -2.24, 1.78, .17, .12, "dark")
		b.box(0, .71, -2.225, .83, .17, .07, "ink")
	if taxi:
		b.box(0, .63, 0, 1.86, .12, 4.38, "teal")
		b.taper(0, 1.565, .18, .57, .24, .46, .17, .19, "amber")
	if opened:
		# The boot floor bridges the rear axle. The lid pivots at its front edge.
		b.box(0, .60, 1.90, 1.58, .055, .69, "ink")
		for side in [-1, 1]:
			b.box(side * .802, .72, 1.885, .21, .31, .67, paint)
		b.box(0, 1.188, 1.711, 1.55, .085, .73, paint, -65)
		b.hit(0, 1.19, 1.71, 1.54, .67, .30)


func _wreck(b) -> void:
	# Resting on the passenger side. The two lower tyres and door sill share y=0.
	b.begin("wreck", 1.50, 4.60, 0)
	b.hit(-.26, .95, 0, .98, 1.90, 4.50)
	b.hit(.46, .95, .20, .58, 1.62, 2.22)
	for z in [-1.42, 1.39]:
		b.cyl(-.42, .12, z, .33, .24, "ink")
		b.cyl(-.42, 1.765, z, .33, .24, "ink")
		b.cyl(-.42, 1.89, z, .17, .02, "concrete")
		b.box(-.46, .95, z, .16, 1.55, .17, "soot")
	b.box(-.19, .95, 0, .64, 1.76, 4.48, "ash")
	b.box(-.5, .95, 0, .09, 1.43, 3.97, "soot")
	b.box(-.29, .05, 0, .23, .10, 2.24, "ash")
	b.box(.39, .95, .26, .52, 1.59, 1.86, "glass")
	b.box(.33, .95, -.86, .81, 1.58, .12, "glass", 0, -42)
	b.box(.33, .95, 1.30, .75, 1.57, .12, "ink", 0, 36)
	b.box(.39, .95, .19, .52, 1.64, .115, "ink")
	b.box(.68, .95, .26, .14, 1.55, 1.75, "ash")
	b.box(-.28, .95, -2.24, .23, 1.78, .12, "dark")
	b.box(-.28, .95, 2.24, .23, 1.78, .12, "dark")


func _van(b, medical: bool) -> void:
	var width := 2.25 if medical else 2.10
	var half := 2.85 if medical else 2.70
	var height := 2.57 if medical else 2.15
	var paint := "white" if medical else "chalk"
	b.begin("ambulance" if medical else "van", width, half * 2, height)
	_axles(b, width, .37, .98 - half, half - 1.07)
	b.box(0, .715, 0, width - .14, .81, half * 2 - .16, paint)
	b.box(0, .47, -half + .08, width - .10, .19, .16, "dark")
	b.box(0, .47, half - .08, width - .10, .19, .16, "dark")
	b.taper(0, 1.545, 1.42 - half, width - .17, 1.93, width - .25, 1.34, .85, "glass", 0, .295)
	b.box(0, (height + 1.10) / 2, 1.12, width - .12, height - 1.10, half * 2 - 2.42, paint)
	b.box(0, (height + 1.97) / 2, 1.68 - half, width - .21, height - 1.97, 1.39, paint)
	b.box(0, .79, -half + .08, 1.06, .34, .07, "ink")
	b.box(0, 1.51, half - .083, width - .44, .54, .048, "glass")
	b.box(0, (height + .45) / 2, half - .07, .065, height - .59, .06, "concrete")
	for side in [-1, 1]:
		b.box(.72 * side, .93, -half + .066, .34, .18, .08, "white")
		b.box((width / 2 - .16) * side, .88, half - .08, .13, .52, .07, "red")
	if medical:
		b.box(0, 1.04, 0, width - .085, .13, half * 2 - .135, "red")
		b.box(0, 1.79, 1.13, width - .085, .215, .78, "red")
		b.box(0, 1.79, 1.13, width - .08, .78, .215, "red")
		b.box(0, height + .08, -1.60, 1.57, .16, .34, "blue")
	else:
		b.box(0, 1.56, .45, width - .10, .62, 1.48, "glass")


func _truck(b) -> void:
	b.begin("truck", 2.50, 7.60, 0)
	b.hit(0, 1.75, 1.10, 2.48, 3.50, 5.40)
	b.hit(0, 1.315, -2.70, 2.34, 2.63, 2.20)
	_axles(b, 2.50, .465, -2.64, 2.35)
	b.box(0, .705, 0, 2.09, .47, 7.36, "dark")
	b.box(0, .98, -2.71, 2.33, 1.06, 2.04, "slab")
	b.box(0, .58, -3.69, 2.34, .23, .22, "dark")
	b.box(0, 1.07, -3.73, 1.27, .45, .06, "ink")
	b.taper(0, 1.96, -2.73, 2.28, 1.91, 2.20, 1.57, .90, "glass", 0, .17)
	b.box(0, 2.52, -2.56, 2.28, .22, 1.67, "slab")
	b.box(0, 1.95, -1.86, 2.34, 1.04, .31, "slab")
	# Partly unloaded box with a recessed tail, no door projecting into the lane.
	b.box(0, 1.01, 1.10, 2.50, .14, 5.40, "concrete")
	b.box(0, 2.29, .54, 2.48, 2.42, 4.28, "chalk")
	b.box(0, 2.24, 2.68, 2.36, 2.32, .04, "dark")
	b.box(0, 3.435, 3.24, 2.48, .13, 1.12, "chalk")
	for side in [-1, 1]:
		b.box(side * 1.185, 2.225, 3.24, .11, 2.29, 1.12, "chalk")
		b.box(side * .91, .82, -3.73, .32, .22, .09, "white")
	b.box(-.58, 1.525, 3.17, .96, .89, .86, "sand")
	b.box(.49, 1.31, 3.03, .84, .46, .64, "ash")


func _bus(b) -> void:
	b.begin("bus", 2.55, 11.60, 3.08)
	_axles(b, 2.55, .48, -3.05, 3.24)
	b.box(0, .80, 0, 2.40, .92, 11.44, "chalk")
	b.box(0, .93, 0, 2.45, .29, 11.48, "blue")
	b.taper(0, 1.985, 0, 2.41, 11.43, 2.38, 11.19, 1.45, "glass", 0, .12)
	b.box(0, 2.895, .12, 2.45, .37, 11.32, "chalk")
	b.box(0, 3.185, 1.82, 1.89, .21, 3.47, "slab")
	b.box(0, 2.885, -5.45, 1.94, .25, .05, "ink")
	b.box(0, .51, -5.71, 2.42, .19, .18, "dark")
	b.box(0, .51, 5.71, 2.42, .19, .18, "dark")
	for z in [-3.90, -2.08, -.23, 1.43, 3.07, 4.68]:
		b.box(0, 1.985, z, 2.425, 1.45, .125, "chalk")
	for z in [-4.72, .60]:
		b.box(1.216, 1.51, z, .065, 2.38, 1.36, "ink")
		b.box(1.249, 1.51, z, .035, 2.38, .066, "concrete")
	for side in [-1, 1]:
		b.box(side * .86, .755, -5.74, .43, .175, .075, "white")
