extends RefCounted


func build(g) -> void:
	g.zone("Mall")
	_atrium(g)
	_rooftop_loop(g)
	_collapsed_ceiling(g)
	_market_streets(g)
	_commercial_skyline(g)
	g.zone("Park")
	_sunken_walk(g)
	_river_gardens(g)
	_riverside_walk(g)


func _atrium(g) -> void:
	# 72 × 56 m clear span, with the north gallery shared by both inbound bridges.
	g.box(692, 301, 700, 306, 5.4, 6, "deck")
	g.box(700, 301, 816, 311, 5.4, 6, "deck")
	g.box(712, 311, 722, 367, 5.4, 6, "deck")
	g.box(794, 311, 816, 367, 5.4, 6, "deck")
	g.box(712, 367, 816, 373, 5.4, 6, "deck")
	g.box(712, 373, 742, 379, 5.4, 6, "deck")
	g.box(770, 373, 816, 379, 5.4, 6, "deck")
	g.box(804, 379, 816, 387, 5.4, 6, "deck")
	for x: int in [721, 794]:
		g.box(x, 311, x + 1, 367, 6, 7.1, "slab")
	g.box(722, 310, 794, 311, 6, 7.1, "slab")
	g.box(722, 367, 752, 368, 6, 7.1, "slab")
	g.box(760, 367, 794, 368, 6, 7.1, "slab")

	# Raised plinth between the ground-floor through street and the basement well.
	g.ramp(756, 327, 0, 756, 339, 3, 8)
	g.box(746, 339, 766, 351, 0, 3, "slab")
	g.box(746, 342, 750, 351, 3, 5.2, "concrete")
	g.ramp(756, 351, 3, 756, 367, 6, 8)

	# Two opposed escalators. A third, recessed flight leads behind the cinema.
	g.ramp(696, 330, 0, 696, 306, 6, 8)
	g.ramp(796, 273, 0, 796, 284, 6, 8)
	g.box(792, 284, 800, 301, 5.4, 6, "deck")
	g.ramp(746, 376, 0, 770, 376, 6, 6)
	g.box(746, 372, 770, 373, 0, 5.4, "concrete")
	g.box(746, 379, 770, 380, 0, 10, "wall")
	g.sign(758, 5, 380.08, 0, "2F", 2.5)

	# Leave the two ground passages at X 736 and Z 318 open through the colonnade.
	g.box(692, 302, 833, 304, 4.6, 5.4, "concrete")
	g.box(712, 368, 816, 370, 4.6, 5.4, "concrete")
	for x: int in [695, 710, 722, 742, 762, 775, 787, 800, 812, 828]:
		g.box(x, 302, x + 2, 304, 0, 4.6, "concrete")
		if x >= 722 and x <= 812:
			g.box(x, 368, x + 2, 370, 0, 4.6, "concrete")
	g.box(792, 285, 794, 287, 0, 5.4, "concrete")
	g.box(714, 376, 716, 378, 0, 5.4, "concrete")
	g.box(730, 373, 732, 375, 0, 5.4, "concrete")
	g.box(812, 385, 814, 387, 0, 5.4, "concrete")
	for z: int in [331, 344, 352]:
		g.box(812, z, 814, z + 2, 0, 5.4, "concrete")
	# Upper piers line up with the walls flanking the ground-floor through aisles.
	for x: int in [713, 813]:
		g.box(x, 324, x + 2, 326, 0, 5.4)
		g.box(x, 324, x + 2, 326, 6, 17.2)
		g.box(x, 357, x + 2, 359, 6, 17.2)
	# The cinema spans the passage to the park.
	g.box(752, 366, 798, 388, 11, 24, "wall")
	g.box(752, 365, 798, 366, 11, 16, "glass")
	g.box(752, 365, 798, 367, 9, 11, "concrete")
	g.box(752, 377, 798, 380, 10, 11, "concrete")
	for x: int in [760, 773, 787]:
		g.box(x, 365, x + 2, 367, -6, 9, "concrete")
	for x: int in [772, 789]:
		g.box(x, 377, x + 2, 379, 0, 5.4, "concrete")
		g.box(x, 377, x + 2, 379, 6, 10, "concrete")
	g.sign(775, 17, 388.08, 0, "06  百货中庭", 4)
	g.sign(775, 13.5, 364.92, 180, "影院", 2.4, "white")

	# Supermarket daylight opening. Keep the B1 centreline east of the well clear.
	g.hole(775, 334, 792, 353)
	for x: int in [774, 792]:
		g.box(x, 333, x + 1, 354, 0, 1.1, "under")
	for z: int in [333, 353]:
		g.box(775, z, 792, z + 1, 0, 1.1, "under")


func _rooftop_loop(g) -> void:
	# West stair from the 6 m gallery. The second flight passes over the first ring.
	g.box(703, 311, 711, 314, 5.4, 6, "deck")
	g.box(708, 311, 710, 312.5, 0, 5.4, "concrete")
	g.ramp(707, 314, 6, 707, 334, 12, 8)
	g.box(698, 334, 712, 365, 11.25, 12, "deck")
	g.box(698, 356, 703, 365, 0, 11.25, "wall")
	g.box(699, 334, 702, 337, 0, 11.25, "concrete")
	g.box(711, 334, 713, 337, 5.4, 11.25, "concrete")
	g.box(711, 356, 713, 359, 5.4, 11.25, "concrete")
	g.box(698, 354, 701, 365, 12, 17, "concrete")
	g.ramp(708, 344, 12, 725, 344, 18, 7)
	g.box(709, 322, 725, 334, 17.2, 18, "slab")
	g.box(709, 354, 725, 362, 17.2, 18, "slab")
	g.box(725, 322, 734, 382, 17.2, 18, "deck")
	g.box(733, 322, 734, 364, 18, 19.1, "slab")
	g.box(726, 322, 728, 379, 16.3, 17.2, "concrete")
	for z: int in [324, 339, 355, 370]:
		g.box(726, z, 728, z + 2, 0, 16.3, "concrete")

	# A gap in the stepped south parapet frames the waterfront.
	g.ramp(734, 376, 18, 752, 376, 24, 8)
	g.box(752, 366, 798, 367, 24, 25, "slab")
	g.box(752, 387, 766, 388, 24, 25.3, "slab")
	g.box(778, 387, 798, 388, 24, 25.3, "slab")
	g.box(764, 388, 780, 393, 23, 24, "deck")
	g.box(764, 392.4, 780, 393, 24, 25.1, "slab")
	g.ramp(798, 376, 24, 819, 376, 18, 8)

	# Eastern balcony links the split parking podium and the two return flights.
	g.box(803, 323, 819, 365, 17.2, 18, "deck")
	g.box(798, 323, 803, 335, 17.2, 18, "deck")
	g.box(798, 323, 799, 335, 18, 19.1, "slab")
	g.box(819, 359, 833, 382, 17.2, 18, "deck")
	g.box(813, 341, 815, 347, 6, 17.2, "concrete")
	g.box(821, 360, 824, 363, -6, 17.2, "concrete")
	g.box(818, 375, 821, 378, -6, 17.2, "concrete")
	g.box(797, 324, 813, 326, 16.1, 17.2, "concrete")
	g.box(797, 324, 798.5, 326, 6, 16.1, "concrete")
	g.box(797, 324, 798.5, 326, -6, 5.4, "concrete")
	g.box(803, 340, 813, 347, 16, 17.2, "concrete")
	g.box(807, 341, 809, 346, 6, 16, "concrete")
	g.box(807, 341, 809, 346, -6, 5.4, "concrete")
	g.box(833, 364, 849, 373, 17.2, 18, "deck")
	g.box(833, 364, 849, 365, 18, 19.1, "slab")
	g.box(833, 372, 849, 373, 18, 19.1, "slab")
	g.ramp(825, 339, 12, 825, 359, 18, 8)
	g.box(819, 329, 833, 339, 11.25, 12, "deck")
	g.box(821, 332, 824, 336, -6, 11.25, "concrete")
	g.box(827, 332, 830, 336, -6, 11.25, "concrete")
	g.ramp(825, 310, 6, 825, 329, 12, 8)
	g.box(816, 303, 833, 310, 5.4, 6, "deck")


func _collapsed_ceiling(g) -> void:
	# The fallen eastern slab can be climbed directly from the centre plinth.
	g.span(Vector3(766, 3, 344), Vector3(803, 18, 344), 9, 1.25, "ash")
	g.span(Vector3(766, 1.66, 340.5), Vector3(803, 16.66, 340.5), 1, 1.2, "rust")
	g.span(Vector3(766, 1.66, 347.5), Vector3(803, 16.66, 347.5), 1, 1.2, "break")
	g.box(766, 339, 770, 349, 0, 1.7, "break")
	g.box(771, 341, 774, 347, -6, 3.7, "concrete")
	g.box(771, 340, 774, 348, 3.7, 4.1, "ash")
	g.box(799, 340, 803, 348, 13.7, 15, "break")
	g.span(Vector3(799, 14, 344), Vector3(808, 10, 344), 3, 1, "concrete")
	g.span(Vector3(765, 1, 357), Vector3(803, 17.8, 352), 5.5, 1.5, "break")
	g.block(Vector3(769, 1.18, 359), Vector3(9, 1.4, 6), "ash", Vector3(0, 0.6, 0.12))
	g.span(Vector3(777, 0, 360), Vector3(780, 6.15, 355), 2.3, 1.4, "rust")
	g.box(775, 358, 779, 361, 0, 1.1, "break")
	# The opposite span hangs above the street on its last buckled pier.
	g.span(Vector3(722, 17.9, 323), Vector3(743, 5.8, 336), 10, 1.6, "break")
	g.box(741, 334, 744, 338, 0, 4.5, "ash")
	g.span(Vector3(719, 17.5, 329), Vector3(744, 1, 342), 1.2, 1.1, "rust")
	g.box(742, 340, 745, 343, 0, 1.25, "break")


func _market_streets(g) -> void:
	# Northern approach. The construction bridge threads the gap between blocks.
	g.box(679, 201, 729, 241, 0, 17)
	g.box(682, 203, 724, 238, 17, 32, "slab")
	g.box(767, 233, 786, 248, 0, 12, "slab")
	g.box(815, 193, 874, 232, 0, 19)
	g.box(818, 196, 868, 230, 19, 43, "concrete")
	g.box(899, 210, 929, 268, 0, 23, "slab")
	g.box(902, 218, 924, 245, 23, 64)
	g.box(701, 267, 725, 298, 0, 15)
	g.box(701, 267, 720, 287, 15, 31, "slab")
	g.box(701, 267, 713, 277, 31, 39)
	g.box(746, 270, 765, 283, 0, 7, "slab")
	g.box(748, 272, 757, 282, 7, 15, "concrete")
	g.box(762, 272, 765, 283, 7, 15, "concrete")
	g.box(746, 270, 768, 288, 15, 25)
	g.box(817, 274, 834, 303, 0, 13)
	g.box(817, 281, 834, 298, 13, 36, "slab")
	g.sign(816.92, 6, 287, -90, "B1  超市", 2.6)

	# West entry splits into two lanes around the low side wing.
	g.box(666, 339, 698, 371, 0, 18)
	g.box(669, 342, 694, 368, 18, 42, "slab")
	g.box(673, 343, 692, 357, 42, 68, "wall")
	g.box(698, 339, 700, 354, 0, 6, "glass")
	# Two shop shutters are open to the colonnade. The former stockroom
	# has a loading entrance in the back and a second exit by the escalator.
	g.box(711,332,720,359,3.8,5.4)
	g.box(711,332,712,342,0,3.8,"concrete")
	g.box(711,346,712,359,0,3.8,"concrete")
	g.box(712,332,714.7,332.6,0,3.8,"glass")
	g.box(711,358.4,715,359,0,3.8,"slab")
	for z in [332,339,347,354,358]:
		g.box(719,z,720,z+1,0,3.8,"concrete")
	g.box(719.3,340,720,347,0,3.8,"glass")
	g.box(719.3,355,720,358,0,1.2,"slab")
	g.box(712,338.1,715.5,339,0,3.8,"slab")
	g.box(716.1,348,719,349.2,0,1.2,"dark")
	g.box(719.7,332,722.2,359,3.42,3.8,"slab")
	g.box(722,332,722.2,359,3.38,3.96,"rust")
	g.sign(665.92, 11, 355, -90, "百货", 3)

	# Loading arcade on the east, with an opening midway onto the outer street.
	g.box(852, 262, 876, 302, 0, 22)
	g.box(854, 268, 875, 297, 22, 57, "slab")
	g.box(857, 268, 875, 282, 57, 72)
	g.box(849, 333, 868, 346, 0, 17.2, "slab")
	g.box(849, 358, 862, 374, 0, 17.2)
	g.box(849, 346, 862, 358, 8, 17.2)
	g.box(849, 331, 869, 376, 17.2, 18, "deck")
	g.box(862, 331, 869, 376, 18, 36, "concrete")
	for z: int in [332, 350, 370]:
		g.box(850, z, 852, z + 2, 18, 25)
		g.box(850, z, 852, z + 2, 26, 32)
	for y: int in [25, 32]:
		g.box(848, 330, 862, 376, y, y + 1, "slab")
	g.box(850, 334, 866, 356, 33, 47)
	g.box(814, 331, 819, 361, 0, 5.4, "concrete")
	g.box(894, 343, 933, 386, 0, 18, "slab")
	g.box(905, 284, 927, 306, 0, 19)


func _commercial_skyline(g) -> void:
	# The upper half of the north-west slab has folded toward the viaduct.
	g.box(687, 204, 723, 234, 32, 72)
	# East edge is still bearing on the core. Crushed floors shore up the lifted
	# edge. The centre of the tilted mass projects inside the surviving footprint.
	g.box(690, 206, 697, 232, 72, 77.3, "break")
	g.box(697, 206, 704, 232, 72, 75.4, "ash")
	g.box(704, 206, 714, 232, 72, 72.75, "break")
	g.span(Vector3(690, 80.51, 219), Vector3(722, 72, 219), 28, 1.35, "concrete")
	var tilt := Vector3(0, 0, -0.26)
	var frame := Basis.from_euler(tilt)
	var stump := Vector3(722, 72, 219) + frame * Vector3(-16.5, 35, 0)
	g.block(stump, Vector3(33, 70, 28), "slab", tilt)
	g.block(stump + frame * Vector3(-7, 39, 1), Vector3(19, 8, 22), "break", tilt)
	g.block(stump + frame * Vector3(10, 36, -4), Vector3(14, 2, 19), "concrete", tilt)
	g.block(stump + frame * Vector3(12, -20, 14.9), Vector3(5, 30, 1.8), "rust", tilt)

	# Paired cores form a slot in the tallest tower above the rear street.
	g.box(822, 198, 864, 228, 43, 112, "slab")
	g.box(822, 198, 840, 228, 112, 186, "wall")
	g.box(846, 198, 864, 225, 112, 204, "concrete")
	g.box(840, 198, 846, 202, 112, 159, "concrete")
	g.box(840, 198, 846, 225, 159, 185, "slab")
	g.box(848, 199, 863, 216, 204, 215, "slab")

	# Low, broad near face, with the final tower set behind the delivery passage.
	g.box(895, 347, 929, 385, 18, 49)
	g.box(898, 351, 928, 382, 49, 142, "concrete")
	g.box(898, 351, 928, 369, 142, 174, "slab")
	g.box(912, 369, 928, 382, 142, 158)


func _sunken_walk(g) -> void:
	# North entry, clockwise descent around a daylight court, west exit into B1.
	g.hole(761, 440, 823, 500)
	g.box(779, 440, 788, 452, -0.5, 0, "deck")
	g.box(780, 447, 786, 450, -6, -0.5, "concrete")
	for x: int in [760, 823]:
		g.box(x, 439, x + 1, 501, 0, 1.05, "concrete")
	g.box(761, 439, 779, 440, 0, 1.05, "concrete")
	g.box(788, 439, 823, 440, 0, 1.05, "concrete")
	g.box(761, 500, 823, 501, 0, 1.05, "concrete")

	# Overlap the chord ends to close the outside seam of each turn.
	var centre := Vector2(792, 470)
	var step := PI / 8.0
	var angle := -PI / 2.0 - step * 0.5
	var overlap := 4.0 * tan(step * 0.5) + 0.05
	for i: int in 12:
		var a := centre + 23.0 * Vector2.from_angle(angle + i * step)
		var b := centre + 23.0 * Vector2.from_angle(angle + (i + 1) * step)
		var margin := overlap / a.distance_to(b)
		var p := a.lerp(b, -margin if i > 0 else 0.0)
		var q := b.lerp(a, -margin if i < 11 else 0.0)
		var top := -0.5 * (i - margin) if i > 0 else 0.0
		var bottom := -0.5 * (i + 1 + margin) if i < 11 else -6.0
		g.ramp(p.x, p.y, top, q.x, q.y, bottom, 8, "ramp")
		if i < 11:
			var foot := (a + b) * 0.5
			g.box(foot.x - 1, foot.y - 1, foot.x + 1, foot.y + 1, -6, -0.62 - 0.5 * i, "concrete")
	g.box(785, 463, 799, 477, -6, -4.4, "concrete")
	g.box(787, 465, 797, 475, -4.4, -3.7, "lawn")


func _river_gardens(g) -> void:
	# Clear axes along X 736 and Z 510, with low garden terraces toward the river.
	g.paint(692, 451, 726, 497, 0, "lawn")
	g.paint(753, 520, 807, 568, 0, "lawn")
	g.paint(847, 535, 891, 555, 0, "lawn")
	g.box(692, 482, 711, 487, 0, 1.1, "slab")
	g.box(697, 462, 706, 482, 0, 1.9, "lawn")
	g.box(764, 530, 797, 543, 0, 1.2, "concrete")
	g.box(768, 533, 797, 543, 1.2, 2, "lawn")
	g.box(662, 547, 704, 555, 0, 3.5, "wall")
	g.box(675, 555, 719, 560, 0, 1.4, "concrete")


func _riverside_walk(g) -> void:
	# Long shallow terraces, with two grade changes before the river.
	g.ramp(875, 435, 0, 875, 459, 6, 9)
	g.box(872, 446, 878, 448, 0, 2.55, "concrete")
	g.box(867, 459, 891, 493, 0, 6)
	g.box(867, 511, 891, 535, 0, 6, "slab")
	g.box(867, 493, 891, 511, 5.2, 6, "deck")
	g.sign(866.92, 3.2, 476, -90, "08  下沉公园", 3)
	g.sign(866.92, 3, 523, -90, "B1  车库", 2)
	g.ramp(875, 535, 6, 875, 549, 3, 10)
	g.box(844, 549, 887, 558, 0, 3, "concrete")
	g.ramp(849, 527, 0, 849, 549, 3, 10)
	g.box(846, 537, 852, 539, 0, 1, "concrete")
	g.ramp(849, 558, 3, 849, 577, 6, 10)
	g.box(846, 559, 852, 561, 0, 2.83, "concrete")
	for x: int in [769, 849]:
		g.box(x - 2, 582, x + 2, 585, 0, 5.35, "concrete")
	g.ramp(849, 587, 6, 849, 602, 2.5, 10)
	g.box(706, 602, 891, 620, 0, 2.5, "slab")
	g.ramp(690, 610, 0, 706, 610, 2.5, 12)
	g.box(768, 620, 808, 627, -3.5, 2.5, "concrete")
	g.ramp(769, 587, 6, 769, 602, 2.5, 8)

	# The bow rests on the quay corner. Its lower chine bears on two receding
	# ledges below the promenade and the stern sits below the waterline.
	g.box(891, 620, 906, 630, -8, 0.34, "concrete")
	g.box(906, 620, 923, 641, -8, -2.11, "break")
	var roll := Vector3(0.32, -0.58, -0.13)
	var frame := Basis.from_euler(roll)
	var hull := Vector3(891, 2.5, 616) + frame * Vector3(42, 4.5, -11.5)
	g.block(hull, Vector3(84, 9, 23), "break", roll)
	g.block(hull + frame * Vector3(0, 5.15, 0), Vector3(84, 1.3, 23), "rust", roll)
	g.block(hull + frame * Vector3(20, 9.8, 0), Vector3(20, 8, 18), "wall", roll)
	g.block(hull + frame * Vector3(20, 15.8, 0), Vector3(14, 4, 12), "slab", roll)
	g.block(Vector3(878, 5.5, 610), Vector3(15, 6, 7), "rust", Vector3(0, 0.36, 0))
	g.block(Vector3(904, 1.9, 594), Vector3(16, 3.8, 9), "ash", Vector3(0, -0.33, 0))
