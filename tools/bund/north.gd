extends RefCounted


func build(g) -> void:
	g.zone("Hospital")
	_ward_towers(g)
	_hospital(g)
	_emergency_terrace(g)
	g.zone("Site")
	_unfinished_towers(g)
	_foundation(g)
	_parking_structure(g)
	_construction(g)
	_pit_crossings(g)
	_crane_collapse(g)


func _member(g, a: Vector3, b: Vector3, width: float, depth: float, mat: String) -> void:
	# span() takes the top surface. Truss joints are measured on the centreline.
	var axis := (b - a).normalized()
	var offset := (Vector3.UP - axis * axis.y).normalized() * (depth * 0.5)
	g.span(a + offset, b + offset, width, depth, mat)


func _ward_towers(g) -> void:
	# The visible cross lines up with the gap in the expressway. Set the
	# inpatient wings back from the courtyard in three progressively taller bays.
	g.box(358, 36, 436, 63, 0, 22, "slab")
	g.box(366, 37, 416, 60, 22, 26, "glass")
	g.box(362, 33, 420, 62, 26, 40)
	g.box(374, 33, 404, 57, 40, 64, "slab")
	g.box(394, 34, 403, 47, 64, 69, "concrete")
	g.box(365, 45, 374, 58, 40, 48, "concrete")
	g.box(367, 62, 374, 63, 22, 40, "concrete")
	# Torn link. The short leaf rests on the west roof, the longer one on
	# a broken lift shaft. Both retain a seat in their original floor.
	g.box(424, 42, 429, 56, 22, 26.4, "break")
	g.box(441, 42, 448, 56, 0, 16, "concrete")
	g.box(443, 43, 447, 55, 16, 19.7, "break")
	g.span(Vector3(421, 35.8, 49), Vector3(431, 30, 49), 12, 4.2, "glass")
	g.span(Vector3(420, 37.3, 49), Vector3(431, 30.9, 49), 14, 0.9, "slab")
	g.span(Vector3(450, 34.3, 49), Vector3(441, 22, 49), 14, 4, "break")
	g.span(Vector3(450, 35.9, 49), Vector3(441, 23.6, 49), 15, 1, "slab")

	g.box(458, 34, 504, 64, 0, 68)
	g.box(458, 64, 494, 70, 13, 17, "slab")
	g.box(452, 40, 458, 60, 0, 74, "slab")
	g.box(498, 64, 506, 65.4, 0, 71, "glass")
	g.box(461, 33, 500, 61, 68, 74, "glass")
	g.box(454, 30, 500, 63, 74, 108)
	g.box(460, 33, 491, 60, 108, 114, "glass")
	g.box(458, 31, 492, 61, 114, 126, "slab")
	g.box(470, 32, 478, 52, 126, 135, "concrete")
	g.box(460, 32, 467, 56, 126, 131)
	g.box(491, 63, 497, 64, 68, 108, "concrete")
	g.box(477, 64, 483, 65, 38, 60, "under")
	g.box(469, 64, 477, 65, 46, 52, "under")
	g.box(483, 64, 491, 65, 46, 52, "under")
	g.sign(480, 27, 64.15, 0, "仁济路医院", 5.5)

	g.box(504, 36, 563, 64, 0, 28, "slab")
	g.box(517, 38, 551, 55, 28, 31, "glass")
	g.box(515, 33, 557, 59, 31, 46)
	g.box(544, 59, 553, 61, 28, 50, "concrete")
	g.box(504, 42, 515, 54, 51, 58, "slab")
	g.box(568, 58, 585, 134, 0, 16, "concrete")
	g.box(585, 71, 596, 106, 0, 16, "concrete")
	g.box(572, 67, 597, 109, 16, 32)
	g.box(577, 74, 593, 97, 32, 46, "slab")
	g.box(589, 106, 607, 147, 0, 9)
	_collapsed_ward(g)


func _collapsed_ward(g) -> void:
	# The tilted storeys share one pivot and one base plane. The remaining
	# floor packs step down to the plane, ending at a crushed eastern core.
	var hinge := Vector3(519, 64, 49)
	var tilt := Vector3(0, 0, -0.36)
	var east := Vector3(cos(0.36), -sin(0.36), 0)
	var up := Vector3(sin(0.36), cos(0.36), 0)
	g.block(hinge + east * 27 + up * 11, Vector3(54, 22, 30), "slab", tilt)
	g.block(hinge + east * 27 + up * 23.5, Vector3(55, 3, 33), "break", tilt)
	g.block(hinge + east * 29 + up * 30, Vector3(39, 10, 29), "wall", tilt)
	g.block(hinge + east * 29 + up * 36, Vector3(38, 2, 30), "concrete", tilt)
	for edge: int in [523, 531, 539, 547, 555]:
		var seat := 64.0 - (edge - 519) * tan(0.36)
		g.box(edge - 8, 35, edge, 59, 46, seat, "break" if edge == 539 else "concrete")
	g.box(563, 38, 576, 58, 0, 39, "concrete")
	g.box(565, 39, 572, 58, 39, 45, "break")
	g.box(570, 39, 572, 58, 45, 46.2, "ash")
	g.span(Vector3(550, 55, 64), Vector3(543, 14, 108), 10, 4, "break")
	g.box(539, 101, 546, 108, 0, 11.1, "concrete")
	g.box(539, 108, 546, 113, 0, 14, "break")
	# A detached floor is wedged between the low ward roof and the entrance
	# pier. The outermost fragment slopes down to a pile at street level.
	g.box(536, 132, 544, 135, 6, 11.35, "break")
	g.span(Vector3(573, 36, 107), Vector3(537, 15.2, 135), 14, 4.4, "concrete")
	g.span(Vector3(573, 37, 107), Vector3(537, 16.2, 135), 15, 1, "slab")
	g.box(549, 144, 557, 154, 0, 10, "concrete")
	g.box(553, 145, 557, 153, 10, 12.3, "break")
	g.span(Vector3(553, 16, 149), Vector3(515, 3.7, 155), 10, 4, "break")
	g.span(Vector3(553, 17, 149), Vector3(515, 4.7, 155), 11, 1, "slab")
	g.block(Vector3(511, 1.5, 154), Vector3(10, 4, 9), "concrete", Vector3(0.15, 0.35, 0.22))
	g.block(Vector3(501, 1, 155), Vector3(12, 4, 7), "break", Vector3(-0.32, -0.6, -0.24))


func _hospital(g) -> void:
	# West emergency hall at grade. Both ends lead into the courtyard.
	g.box(358, 63, 364, 113, 0, 5.5, "concrete")
	g.box(382, 70, 389, 84, 0, 5.5)
	g.box(382, 97, 389, 113, 0, 5.5)
	g.box(358, 63, 389, 113, 5.5, 6, "deck")
	g.box(371, 113, 385, 132, 5.5, 6, "deck")
	g.box(358, 63, 362, 113, 6, 15)
	g.box(362, 82, 375, 90, 6, 11, "slab")
	g.box(362, 109, 365, 113, 6, 11)
	g.sign(362.2, 8.25, 99, 90, "急诊", 2.2)

	# North gallery and imaging wing. Leave the two opposing ramps in open air.
	g.box(389, 63, 498, 71, 5.5, 6, "deck")
	g.box(389, 71, 402, 86, 5.5, 6, "deck")
	g.box(389, 70, 406, 71, 6, 7.25, "slab")
	g.box(411, 70, 430, 71, 6, 7.25, "slab")
	g.box(409, 63, 416, 70, 0, 5.5)
	g.box(426, 63, 430, 65, 6, 11)
	g.box(406, 68, 411, 71, 6, 11)
	g.box(389, 63, 430, 72, 11, 11.6, "roof")
	g.sign(409, 8.7, 71.14, 0, "影像科", 1.35)
	g.ramp(398, 110, 0, 398, 86, 6, 8)
	g.box(498, 63, 516, 132, 5.5, 6, "deck")
	g.box(516, 110, 524, 116, 5.5, 6, "deck")
	g.ramp(520, 86, 0, 520, 110, 6, 8)
	g.box(505, 84, 513, 94, 0, 5.5, "concrete")
	g.box(505, 104, 513, 114, 0, 5.5, "concrete")
	g.box(510, 71, 516, 78, 6, 11)
	g.box(498, 96, 506, 105, 6, 11)
	g.box(498, 65, 516, 115, 11, 11.6, "roof")
	g.box(461, 88, 478, 110, 0, 3, "slab")
	g.box(488, 88, 495, 98, 0, 2, "concrete")
	g.box(430, 70, 438, 71, 3.0, 5.5, "under")
	g.sign(434, 4.25, 71.1, 0, "B1", 1.9, "white")

	# Continuous +6 link between the two expressway stubs. The uphill lane
	# sits east of the main ground path, leaving X 446 clear under the deck.
	g.box(344, 132, 453, 136, 5.5, 6, "deck")
	g.box(459, 132, 566, 136, 5.5, 6, "deck")
	g.box(352, 136, 558, 140, 5.5, 6, "deck")
	g.ramp(456, 122, 0, 456, 136, 6, 6)
	g.box(352, 139.5, 430, 140, 6, 7.2, "slab")
	g.box(502, 139.5, 558, 140, 6, 7.2, "slab")
	g.box(364, 133, 370, 138, 0, 5.5)
	g.box(375, 132, 405, 140, 0, 5.5, "slab")
	g.box(420, 132, 430, 140, 0, 5.5, "concrete")
	g.box(466, 132, 494, 140, 0, 5.5, "slab")
	g.box(514, 132, 548, 140, 0, 5.5, "slab")
	g.sign(480, 3.0, 140.1, 0, "02   门诊", 3.4)
	g.sign(390, 3.0, 140.1, 0, "急诊", 2.8)
	# The grade-level exits and the basement ramp fit between the bays.
	g.box(389, 68, 516, 70, 4.6, 5.5, "concrete")
	for x: int in [390, 426, 450, 471, 493, 508]:
		g.box(x, 68, x + 1.8, 70, 0, 4.6, "concrete")
	g.box(391, 69, 393, 71, 6, 11, "concrete")
	g.box(397, 83, 399, 86, 0, 5.5, "concrete")
	g.box(520, 110, 522, 113, 0, 5.5, "concrete")
	for z: int in [82, 111]:
		g.box(512, z, 514, z + 2, 6, 11, "concrete")
	g.box(344, 133, 453, 135, 4.6, 5.5, "concrete")
	g.box(459, 133, 566, 135, 4.6, 5.5, "concrete")
	for x: int in [347, 435, 461, 503, 553]:
		g.box(x, 133, x + 2, 135, 0, 4.6, "concrete")


func _emergency_terrace(g) -> void:
	# A second walkable circuit climbs above the emergency wing, crosses
	# the west entrance and descends beside the main hospital approach.
	g.box(362, 69, 389, 108, 11.35, 12, "deck")
	g.box(365, 74, 383, 84, 12, 17, "slab")
	g.box(362, 74, 370, 95, 17, 25)
	g.box(362, 85, 366, 95, 12, 17, "concrete")
	g.box(388.3, 76, 389, 105, 12, 13.15, "slab")
	g.ramp(369, 132, 6, 369, 108, 12, 6)
	g.ramp(383, 108, 12, 383, 132, 18, 6)
	g.box(365, 105, 388, 108, 10.5, 11.35, "concrete")
	for x: int in [366, 385]:
		g.box(x, 105, x + 2, 107, 0, 10.5, "concrete")
	for z: int in [73, 91]:
		g.box(385, z, 387, z + 2, 6, 11.35, "concrete")
	g.span(Vector3(369, 5.64, 132), Vector3(369, 11.64, 108), 3, 1.1, "concrete")
	g.span(Vector3(383, 11.64, 108), Vector3(383, 17.64, 132), 3, 1.1, "concrete")
	g.box(367, 132, 397, 151, 17.25, 18, "deck")
	g.box(367, 132, 397, 134, 16.1, 17.25, "concrete")
	g.box(367, 146, 397, 148, 16.1, 17.25, "concrete")
	for x: int in [373, 394]:
		g.box(x, 133, x + 2, 134, 6, 17.25, "concrete")
		g.box(x, 146, x + 2, 148, 0, 17.25, "concrete")
	g.box(367, 150.4, 397, 151, 18, 19.1, "slab")
	g.box(367, 132, 367.6, 150.4, 18, 19.1, "slab")
	g.box(370, 132, 376, 143, 18, 23, "slab")
	g.box(371, 133, 374, 141, 23, 28, "concrete")
	g.ramp(397, 144, 18, 431, 144, 6, 6)
	g.span(Vector3(397, 17.62, 144), Vector3(431, 5.62, 144), 3, 1.1, "concrete")
	g.box(405, 142, 407, 146, 0, 13.5, "concrete")
	g.box(420, 142, 422, 146, 0, 8.2, "concrete")
	g.box(431, 140, 438, 150, 5.5, 6, "deck")
	g.box(435, 144, 437, 148, 0, 5.5, "slab")
	g.box(431, 149.4, 438, 150, 6, 7.2, "slab")


func _foundation(g) -> void:
	# Recessed yard. The retaining walls meet the slab from below so either
	# lip can be walked over without a jump.
	g.hole(734, 112, 800, 160)
	g.box(733, 112, 734, 160, -6, -0.04, "concrete")
	g.box(800, 112, 801, 160, -6, -0.04, "concrete")
	g.box(734, 111, 800, 112, -6, -0.04, "concrete")
	g.box(734, 160, 800, 161, -6, -0.04, "concrete")
	g.ramp(734, 127, 0, 758, 127, -6, 12)
	g.ramp(800, 149, 0, 784, 149, -6, 6)
	g.box(734, 111, 800, 112, 0, 1.3, "slab")
	g.box(734, 160, 800, 161, 0, 1.3, "slab")
	g.box(733, 112, 734, 119, 0, 1.3, "slab")
	g.box(733, 135, 734, 160, 0, 1.3, "slab")
	g.box(800, 112, 801, 144, 0, 1.3, "slab")
	g.box(800, 154, 801, 160, 0, 1.3, "slab")
	g.box(762, 132, 775, 140, -6, 0.8, "slab")
	for x: int in [761, 778, 792]:
		g.box(x, 117, x + 3, 120, -6, 3.5, "concrete")
	g.sign(769, -3.2, 112.1, 0, "B1", 3.2, "white")


func _unfinished_towers(g) -> void:
	# The short west wing peels back from a concrete core. A deep truss
	# spans the opening between it and the high-rise construction frame.
	g.box(656, 40, 728, 78, 0, 16, "slab")
	g.box(678, 40, 701, 69, 16, 32)
	g.box(659, 50, 676, 75, 16, 22, "concrete")
	g.box(750, 35, 796, 84, 0, 28)
	g.box(754, 39, 769, 68, 28, 85, "concrete")
	g.box(769, 43, 790, 72, 28, 49, "slab")
	for h: int in [34, 42, 50, 58, 66, 74]:
		g.box(750, 36, 796 if h < 60 else 781, 84, h - 1, h, "wall")
	for x: int in [752, 778, 792]:
		for z: int in [39, 78]:
			g.box(x, z, x + 2, z + 2, 28, 77 if x < 792 else 61, "slab")
	g.box(791, 64, 796, 77, 28, 58, "concrete")
	g.box(846, 64, 850, 77, 13, 58, "concrete")
	g.box(796, 64, 846, 77, 48, 50, "slab")
	g.box(796, 65, 846, 76, 55, 56.5, "dark")
	for z: int in [66, 75]:
		for x: int in [795, 812, 829]:
			_member(g, Vector3(x, 49.5, z), Vector3(x + 8.5, 55.5, z), 1.7, 1.3, "concrete")
			_member(g, Vector3(x + 8.5, 55.5, z), Vector3(x + 17, 49.5, z), 1.7, 1.3, "concrete")

	# Two unequal shafts remain visible through three gaps between floor packs.
	# The last storeys are an open frame, with the eastern lift core protruding.
	g.box(842, 37, 917, 89, 0, 13, "slab")
	g.box(850, 43, 857, 76, 13, 38, "concrete")
	g.box(850, 43, 865, 76, 38, 58, "concrete")
	g.box(850, 43, 866, 76, 82, 94, "concrete")
	g.box(850, 43, 858, 76, 94, 121, "concrete")
	g.box(850, 43, 866, 76, 121, 145, "concrete")
	g.box(882, 45, 898, 73, 82, 94, "dark")
	g.box(882, 45, 898, 73, 121, 133, "dark")
	g.box(882, 45, 898, 73, 157, 188, "dark")
	g.box(857, 37, 912, 81, 13, 38)
	g.box(865, 45, 904, 73, 38, 58, "glass")
	g.box(846, 34, 908, 86, 58, 82, "slab")
	g.box(858, 39, 898, 79, 94, 121)
	g.box(872, 43, 904, 77, 133, 157, "slab")
	for h: int in [20, 28, 36, 44, 52, 58]:
		g.box(842, 38, 917, 89, h - 1.5, h)
	for h: int in [88, 94, 127, 133]:
		g.box(846 if h < 100 else 850, 37, 907, 84, h - 1.7, h, "slab")
	for h: int in [157, 163, 169, 175]:
		g.box(871, 41, 906 if h < 175 else 897, 80, h - 1.2, h)
	for x: int in [846, 912]:
		g.box(x, 85, x + 3, 88, 13, 58, "concrete")
		g.box(x, 41, x + 3, 44, 13, 58, "concrete")
	for z: int in [41, 75]:
		g.box(900, z, 904, z + 4, 82, 133, "concrete")
		g.box(869, z, 873, z + 4, 82, 133, "concrete")
	for x: int in [873, 901]:
		for z: int in [43, 77]:
			g.box(x, z, x + 2, z + 2, 156, 178 if x == 873 else 172, "concrete")
	g.box(844, 89, 851, 94, 0, 13, "concrete")
	g.box(879, 78, 885, 93, 57, 61, "break")
	g.box(853, 75, 859, 93, 92, 96, "break")
	g.box(877, 75, 883, 93, 131, 135, "break")
	_member(g, Vector3(847, 13, 91), Vector3(882, 59, 91), 4, 4, "concrete")
	_member(g, Vector3(882, 59, 91), Vector3(856, 94, 91), 4, 4, "concrete")
	_member(g, Vector3(856, 94, 91), Vector3(880, 133, 91), 4, 4, "concrete")
	g.box(885, 48, 894, 67, 188, 193, "slab")
	g.box(643, 86, 654, 146, 0, 10, "slab")
	g.box(914, 117, 935, 156, 0, 8, "concrete")


func _parking_structure(g) -> void:
	# Each slab omits the slot used by the ramp below. Successive flights
	# turn alternately at the north and south edges, overlooking the pit.
	for i: int in 4:
		var x := 690 + i * 10
		var y := 6 + i * 6
		var start := 151 if i % 2 == 0 else 121
		var end := 121 if i % 2 == 0 else 151
		g.ramp(x, start, y - 6, x, end, y, 6)
		g.box(684, 109, 728, 121, y - 0.7, y, "deck")
		g.box(684, 151, 728, 161, y - 0.7, y, "deck")
		g.box(684, 121, x - 3, 151, y - 0.7, y, "deck")
		g.box(x + 3, 121, 728, 151, y - 0.7, y, "deck")
		g.box(685, 160.3, 728, 161, y, y + 1.15, "slab")
		g.box(684, 110, 684.7, 161, y, y + 1.15, "slab")
		g.box(727.3, 116, 728, 134, y, y + 1.15, "slab")
		g.box(685, 116, 727, 118, y - 1.65, y - 0.7, "concrete")
		g.box(685, 154, 727, 156, y - 1.65, y - 0.7, "concrete")
		g.span(Vector3(x, y - 6.37, start), Vector3(x, y - 0.37, end), 3, 0.92, "concrete")
	for x: int in [685, 704, 726]:
		for z: int in [110, 158]:
			g.box(x, z, x + 1.5, z + 1.5, 0, 24.9, "slab")
	for x: int in [685, 694, 704, 714, 725]:
		g.box(x, 133, x + 1.5, 136, 0, 24.4, "concrete")
	g.box(686, 126, 693, 144, 24, 30, "concrete")
	g.box(687, 132, 691, 139, 30, 34, "slab")
	g.box(699, 130, 704, 139, 0, 5.3)
	g.box(705.5, 130, 713, 139, 0, 5.3)
	g.sign(706, 2.6, 139.08, 0, "P", 3.6)


func _construction(g) -> void:
	# The long void stacks three exposed slabs beside the pit. The first
	# landing gives access to either side of the frame before the next rise.
	g.box(802, 108, 810, 160, 5.45, 6, "deck")
	g.box(818, 108, 881, 160, 5.45, 6, "deck")
	g.box(810, 122, 818, 160, 5.45, 6, "deck")
	g.ramp(814, 100, 0, 814, 122, 6, 8)
	g.ramp(814, 126, 6, 814, 148, 12, 8)
	g.box(802, 108, 810, 160, 11.45, 12, "deck")
	g.box(810, 148, 822, 160, 11.45, 12, "deck")
	g.box(818, 108, 822, 148, 11.45, 12, "deck")
	g.box(822, 108, 881, 160, 11.45, 12, "deck")
	g.box(852, 114, 881, 156, 17.45, 18, "deck")
	g.box(831, 114, 852, 137, 17.45, 18, "deck")
	g.ramp(822, 148, 12, 852, 148, 18, 8)
	g.ramp(815, 159, 12.025, 786, 204, 12, 8, "deck")
	# The transfer span clears the street. Its far pier also picks up
	# the head of the ramp towards the mall.
	g.span(Vector3(815, 11.66, 159), Vector3(786, 11.64, 204), 5, 1.85, "concrete")
	for x: int in [811, 786]:
		var z := 165 if x == 811 else 204
		g.box(x - 1.4, z - 1.4, x + 1.4, z + 1.4, 0, 9.82, "slab")
	g.span(Vector3(822, 11.64, 148), Vector3(852, 17.64, 148), 4, 1.2, "concrete")

	# Shear core and interrupted upper platform identify the unfinished tower.
	g.box(837, 117, 847, 132, 0, 45, "concrete")
	g.box(832, 116, 852, 137, 23.35, 24, "deck")
	g.box(831, 114, 861, 136, 29, 30, "slab")
	g.box(833, 114, 857, 130, 35, 36)
	g.box(837, 118, 842, 126, 45, 51, "slab")
	for x: int in [805, 832, 855, 878]:
		var height := 23.35 if x in [805, 878] else 38.0
		for z: int in [116, 135]:
			var side := 29 if x in [832, 855] else 17
			g.box(x - 1, z - 1, x + 1, z + 1, 0, height if z == 116 else side, "slab")
	for x: int in [805, 855, 878]:
		g.box(x - 1, 154, x + 1, 156, 0, 19 if x >= 855 else 14, "slab")
	g.box(831, 154, 834, 157, 0, 11.45, "concrete")
	for y: int in [6, 12]:
		g.box(805, 154, 878, 156, y - 1.6, y - 0.55, "concrete")
		g.box(831, 115, 833, 156, y - 1.6, y - 0.55, "concrete")
	g.box(859, 108, 873, 114, 0, 5.45, "concrete")
	g.box(864, 144, 874, 151, 0, 5.45, "concrete")
	g.box(863, 143, 875, 153, 6, 11.45, "concrete")
	g.box(863, 144, 874, 151, 12, 17.45)
	g.sign(842, 26.8, 132.1, 0, "03", 4.2, "white")
	g.sign(866, 2.7, 107.9, 180, "03   工地", 2.1, "white")


func _pit_crossings(g) -> void:
	# Mid-level crossing leads straight to the mall ramp. The longer high
	# route passes over the excavation and has a projecting southern lookout.
	g.box(728, 141, 802, 147, 11.15, 12, "deck")
	g.box(725, 142, 806, 146, 9.95, 11.15, "concrete")
	g.box(730, 143, 732, 145, 0, 9.95, "slab")
	for x: int in [750, 772, 792]:
		g.box(x, 142, x + 2, 145, -6, 9.95, "concrete")
	for z: int in [141, 146.45]:
		g.box(728, z, 802, z + 0.55, 12, 13.1, "slab")
	g.ramp(868, 148, 18, 868, 120, 24, 8)
	g.box(852, 108, 881, 120, 23.35, 24, "deck")
	g.box(728, 108, 852, 116, 23.35, 24, "deck")
	g.box(730, 108, 874, 108.6, 24, 25.1, "slab")
	g.box(729, 115.4, 774, 116, 24, 25.1, "slab")
	g.box(793, 115.4, 830, 116, 24, 25.1, "slab")
	g.box(775, 116, 793, 164, 23.35, 24, "deck")
	g.box(775, 116, 775.6, 164, 24, 25.1, "slab")
	g.box(792.4, 116, 793, 164, 24, 25.1, "slab")
	g.box(775.6, 163.4, 792.4, 164, 24, 25.1, "slab")
	g.box(725, 109, 880, 115, 22.15, 23.35, "concrete")
	for x: int in [739, 752, 768, 790, 807, 832, 855, 876]:
		g.box(x, 109, x + 2, 111.8, 0, 22.15, "concrete")
	for x: int in [777, 790]:
		g.box(x, 133, x + 2, 135, -6, 22.15, "concrete")
		g.box(x, 156, x + 2, 159, -6, 22.15, "concrete")
		g.box(x, 112, x + 2, 163, 22.15, 23.35, "concrete")
		_member(g, Vector3(x + 1, 16, 134), Vector3(x + 1, 22.6, 156), 1.8, 1.45, "slab")
	g.span(Vector3(868, 17.64, 148), Vector3(868, 23.64, 120), 4, 1.05, "concrete")


func _crane_collapse(g) -> void:
	# The upper frame fell across the road onto a broken pier. Its torn-off
	# lower section leans against the pit abutment and is buried at the toe.
	g.box(739, 106, 746, 109, 0, 26, "concrete")
	g.box(741, 105.7, 745, 109, 26, 29.85, "break")
	g.span(Vector3(753, 76, 82), Vector3(742, 32, 109), 9, 4, "break")
	g.box(756, 110, 762, 112, 0, 22.15, "concrete")
	g.span(Vector3(759, 21, 114.7), Vector3(759, -3.25, 139), 6, 4, "break")
	g.block(Vector3(759, -4.4, 142), Vector3(6, 4, 6), "slab", Vector3(0.26, 0.1, -0.19))
	g.span(Vector3(702, 29.9, 68), Vector3(720, 19.4, 68), 12, 4, "break")

	# The tower-side bracket is tied back into the core. The collapsed jib
	# now bears on a second building and a stop at the western impact scar.
	g.box(878, 70, 897, 94, 121, 126, "break")
	for x: int in [882, 893]:
		_member(g, Vector3(x, 102, 78), Vector3(x, 122, 91), 3.5, 3.5, "concrete")
	g.box(757, 84, 766, 92, 0, 58, "concrete")
	g.box(760, 84, 765, 92, 58, 75.8, "break")
	g.box(664, 78, 685, 93, 0, 14, "concrete")
	g.box(673, 81, 683, 93, 14, 17.55, "break")
	g.box(668, 83, 674, 92, 14, 21.5, "ash")
	var heel := Vector3(868, 151, 88)
	var tip := Vector3(674, 18.5, 88)
	var apex := Vector3(881, 178, 88)
	_member(g, Vector3(893, 126, 88), heel, 9, 9, "rust")
	_member(g, Vector3(879, 126, 88), heel, 5, 5, "rust")
	_member(g, heel, apex, 6, 5, "rust")
	_member(g, heel, Vector3(904, 151, 88), 7, 6, "rust")
	g.box(892, 83, 904, 93, 139, 148, "break")
	var spine := Vector3(-5.5, 7.6, 0)
	_member(g, heel, tip, 6, 2.5, "rust")
	_member(g, heel + spine, tip + spine, 4, 2.5, "rust")
	_member(g, tip, tip + spine, 4, 2.5, "rust")
	_member(g, heel, heel + spine, 4, 2.5, "rust")
	for i: int in 12:
		var a := heel.lerp(tip, float(i) / 12.0)
		var b := heel.lerp(tip, float(i + 1) / 12.0)
		_member(g, a + spine if i % 2 else a, b if i % 2 else b + spine, 2.5, 1.65, "rust")
	_member(g, apex, heel.lerp(tip, 1.0 / 3.0) + spine, 1.2, 1.2, "break")
	_member(g, apex, Vector3(902, 151, 88), 1.2, 1.2, "break")
