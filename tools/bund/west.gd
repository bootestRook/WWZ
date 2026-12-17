extends RefCounted
## Coordinates are in metres east and south of the north-west corner.

func build(g) -> void:
	g.zone("Shikumen")
	_lanes(g)
	_street_wall(g)
	g.zone("Mill")
	_mill(g)
	_power_house(g)
	g.zone("Depot")
	_depots(g)
	_sorting_garage(g)


func _lanes(g) -> void:
	# Three courts between two 7 m lanes. The barber shop joins the lanes at z=80.
	for x in [40, 87, 134]:
		g.box(x, 34, x + 40, 54, 0, 11 if x == 87 else 9)
		g.box(x, 54, x + 5, 58, 0, 6, "slab")
		g.box(x + 35, 60, x + 40, 64, 0, 6, "slab")
		if x != 87:
			g.box(x, 64, x + 18.25, 93, 0, 9)
			g.box(x + 21.75, 64, x + 40, 93, 0, 8, "slab")
			g.box(x + 18.25, 64, x + 21.75, 93, 3.5, 8, "roof")
	for x in [87, 110]:
		g.box(x, 64, x + 17, 75, 0, 8, "slab")
		g.box(x, 85, x + 17, 93, 0, 8)
	g.box(87, 75, 127, 85, 4, 8, "roof")
	g.box(104, 85, 110, 93, 4, 8, "roof")
	g.sign(107, 5.8, 93.06, 0, "理发店", 1.4)

	# The east end narrows toward the diagonal hospital street.
	g.box(22, 29, 34, 77, 0, 14, "slab")
	g.box(181, 32, 225, 52, 0, 16, "slab")
	g.box(181, 56, 214, 92, 0, 9)
	g.box(220, 65, 236, 92, 0, 7)
	g.box(243, 38, 268, 93, 0, 12, "slab")
	g.box(271.5, 38, 295, 78, 0, 17)
	g.box(278, 82, 295, 125, 0, 10)
	g.box(242, 112, 246, 142, 0, 9)
	g.box(246, 129, 259, 142, 0, 6, "slab")

	# South rows have a continuous 3.5 m cross passage. The rear kitchen has
	# a single-entry room on its east side and a second way out to the mill.
	for pair in [[24, 46.5], [53.5, 84.5], [91.5, 128.5], [135.5, 166.5], [208, 235]]:
		g.box(pair[0], 107, pair[1], 121, 0, 8)
		if pair[0] != 135.5:
			g.box(pair[0], 124.5, pair[1], 143, 0, 10, "slab")
	g.box(170, 107, 196, 121, 0, 8)
	g.box(170, 124.5, 178, 143, 0, 8)
	g.box(184, 124.5, 196, 126, 0, 8)
	g.box(184, 126, 185, 131, 0, 3.7)
	g.box(184, 135, 185, 141, 0, 3.7)
	g.box(184, 141, 196, 143, 0, 8)
	g.box(195, 126, 196, 141, 0, 8)
	g.box(178, 126, 195, 141, 3.7, 7.5, "roof")
	g.box(54, 156, 85, 164, 0, 7)
	g.box(92, 156, 125, 164, 0, 9)
	# The corner house has folded across the lane. Keep a passage under the
	# top floor and a second one through the missing end of the opposite row.
	g.box(135.5, 124.5, 150, 143, 0, 10, "slab")
	g.box(150, 124.5, 166.5, 131, 0, 8)
	g.box(139, 156, 150, 164, 0, 5, "slab")
	g.box(165, 156, 177, 164, 0, 4, "slab")
	# Span coordinates are the upper face. The slab's underside bears on
	# the two surviving party walls at +10 and +5 respectively.
	g.span(Vector3(141.5, 11.29, 143), Vector3(141.5, 6.1, 157), 7, 1.25, "break")
	g.span(Vector3(158, 9.55, 131), Vector3(158, 1.17, 146), 14, 1.4, "slab")
	g.span(Vector3(150, 6.23, 160), Vector3(166, 5.17, 160), 7, 1.25, "ash")
	g.block(Vector3(148, 0.76, 146), Vector3(5, 1.6, 3), "ash", Vector3(0.08, 0.12, -0.05))
	g.block(Vector3(168, 0.7, 145.5), Vector3(5, 1.5, 3), "break", Vector3(-0.09, 0.26, 0.04))
	g.block(Vector3(170, 0.9, 168.5), Vector3(10, 1.9, 5), "break", Vector3(0.04, -0.31, 0.03))
	g.box(185, 156, 198, 164, 0, 8)
	g.box(212, 156, 237, 164, 0, 8)
	g.box(198, 159, 212, 162, 5, 8, "concrete")
	g.sign(205, 6.5, 162.06, 0, "01  石库门", 1.8, "white")

	# Both ends of the roof walk have a ground bypass.
	g.ramp(132, 100, 0, 148, 100, 4, 4)
	g.box(148, 96.5, 205.5, 103.5, 3.5, 4, "deck")
	g.box(198.5, 103.5, 205.5, 134, 3.5, 4, "deck")
	g.ramp(202, 134, 4, 202, 150, 0, 4)
	for x in [149, 163, 177, 191, 204]:
		g.box(x, 96.8, x + 1, 97.8, 0, 3.1, "concrete")
		g.box(x, 96.5, x + 1, 103.5, 3.1, 3.5, "slab")
		# The street swings south around the foot of the ramp at x=149.
		if x != 149:
			g.box(x, 102.3, x + 1, 103.3, 0, 3.1, "concrete")
	for z in [116, 132]:
		g.box(198.5, z, 205.5, z + 1, 3.1, 3.5, "slab")
		for x in [199, 204]:
			g.box(x, z, x + 1, z + 1, 0, 3.1, "concrete")
	g.box(148, 96.5, 205.5, 97, 4, 4.9, "slab")
	g.box(205, 97, 205.5, 134, 4, 4.9, "slab")


func _street_wall(g) -> void:
	# Low courts stay in sunlight. Taller buildings step up along the outer
	# edges so the view from the drying terrace has several distinct horizons.
	g.box(22, 30, 34, 69, 14, 31)
	g.box(22, 31, 31, 54, 31, 49, "concrete")
	g.box(40, 34, 78, 48, 9, 17, "slab")
	g.box(41, 34, 62, 48, 17, 29)
	g.box(87, 34, 101, 52, 11, 17, "slab")
	g.box(107, 34, 127, 49, 11, 24)
	g.box(137, 37, 163, 51, 9, 12, "slab")
	g.box(181, 32, 214, 50, 16, 34)
	g.box(184, 32, 201, 47, 34, 44, "concrete")
	g.box(181, 56, 208, 76, 9, 18, "slab")
	g.box(184, 59, 200, 74, 18, 23)
	g.box(24, 124.5, 46, 143, 10, 22)
	g.box(24, 125, 40, 141, 22, 35, "concrete")
	g.box(55, 107, 77, 119, 8, 13, "slab")
	g.box(93, 126, 107, 140, 10, 16)
	g.box(144, 107, 163, 118, 8, 11, "slab")
	g.box(212, 127, 224, 141, 10, 15)

	# Split apartment tower above the east street corner. The side facing the
	# old town steps down from the high blade to the low street frontage.
	g.box(243, 38, 268, 80, 12, 28)
	g.box(243, 39, 268, 72, 28, 55, "slab")
	g.box(243, 42, 254, 72, 55, 77)
	g.box(259, 39, 268, 73, 55, 96, "concrete")
	g.box(243, 42, 259, 72, 77, 81, "slab")
	g.box(244, 44, 254, 72, 81, 96)
	g.box(244, 42, 268, 71, 96, 100, "slab")
	g.box(253, 43, 267, 60, 100, 106, "concrete")
	# The façade has peeled away from the recessed frame. Its toe is
	# pinned against the parapet on the surviving podium, not suspended.
	g.span(Vector3(251, 79.5, 74.36), Vector3(251, 12.55, 91), 14, 2.5, "break")
	g.span(Vector3(263, 58, 74.82), Vector3(263, 12.60, 91), 3, 2, "rust")
	g.box(244, 90.9, 266, 93, 12, 14.5, "ash")
	g.box(271.5, 38, 295, 71, 17, 41, "slab")
	g.box(277, 38, 294, 56, 41, 64)
	g.box(280, 82, 295, 110, 10, 23, "slab")


func _mill(g) -> void:
	# Outbuildings frame the fork off the north gate and the old factory street.
	g.box(27, 215, 57, 284, 0, 19, "slab")
	g.box(34, 306, 57, 368, 0, 12)
	g.box(72, 247, 99, 297, 0, 11)
	g.box(78, 325, 96, 349, 0, 12, "slab")
	g.box(92, 354, 113, 376, 0, 8)
	g.box(110, 210, 181, 236, 0, 13)
	g.box(188, 210, 205, 236, 0, 8, "slab")
	g.box(229, 210, 275, 267, 0, 13)
	g.box(234, 212, 250, 230, 13, 40, "concrete")
	g.box(232, 210, 252, 232, 40, 44, "slab")
	g.sign(242, 33, 211.94, 180, "04", 7, "white")
	g.sign(242, 33, 230.06, 0, "04", 7, "white")
	g.box(205, 223, 229, 227, 7, 10.5, "slab")
	g.sign(216, 8.75, 222.94, 180, "旧纺织厂", 2.2)
	# North side of the mill road. The loading hall reopens into the
	# street beyond the accident, or west into the service alley.
	g.box(240,295,275,306,4.4,10)
	g.box(240,295,275,296,0,4.4,"slab")
	g.box(240,296,241,297.5,0,4.4,"wall")
	g.box(240,301.5,241,305,0,4.4,"wall")
	g.box(274,296,275,305,0,4.4,"wall")
	for x in [240,247,254,261,268,274]:
		g.box(x,305,x+1,306,0,4.4,"concrete")
	for x in [247,254,261,268]:
		g.box(x,299.4,x+1,300.4,0,4.4,"slab")
	g.box(241,305,254,306,0,4.4,"glass")
	g.box(262,305,268,306,0,4.4,"slab")
	g.box(254,305.7,275,307.6,3.75,4.4,"dark")
	g.box(255,300.6,260.3,301.5,0,1.3,"slab")
	g.box(244, 326, 260, 341, 0, 9)
	g.box(136, 352, 160, 375, 0, 10)
	g.box(204, 352, 238, 365, 0, 7, "slab")

	# Two 42 m bays. Roof loss above the crane well and a breach at the east wall.
	for x in [116, 158, 200]:
		for z in [261, 271 if x == 200 else 281, 308, 325, 340]:
			g.box(x - 1, z - 1, x + 1, z + 1, 0, 15, "concrete")
		g.box(x - 1, 258, x + 1, 346, 15, 17, "concrete")
	for z in [263, 282, 310, 330]:
		g.box(110, z, 115, z + 2, 15, 17, "concrete")
		g.box(117, z, 157, z + 2, 14, 17, "slab")
	for z in [263, 274]:
		g.box(159, z, 199, z + 2, 14, 17, "slab")
		g.box(201, z, 226, z + 2, 15, 17, "slab")
	g.box(175, 336, 177, 338, 0, 14, "concrete")
	g.box(175, 336, 199, 338, 14, 17, "slab")
	g.box(201, 336, 226, 338, 15, 17, "slab")
	for ends in [[108, 119], [133, 208], [224, 228]]:
		g.box(ends[0], 256, ends[1], 258, 0, 15)
	for ends in [[108, 119], [133, 171], [189, 228]]:
		g.box(ends[0], 346, ends[1], 348, 0, 15)
	g.box(108, 256, 228, 258, 15, 17, "slab")
	g.box(108, 346, 228, 348, 15, 17, "slab")
	g.box(108, 258, 110, 306, 0, 15)
	g.box(108, 326, 110, 346, 0, 15)
	g.box(226, 258, 228, 273, 0, 15)
	g.box(226, 297, 228, 306, 0, 5, "slab")
	g.box(226, 327, 228, 346, 0, 15)
	g.box(108, 256, 158, 286, 17, 18, "roof")
	g.box(108, 286, 115, 316, 17, 18, "roof")
	g.box(154, 286, 158, 316, 17, 18, "roof")
	g.box(108, 316, 158, 348, 17, 18, "roof")
	g.box(158, 256, 228, 277, 17, 18, "roof")
	g.box(158, 343, 228, 348, 17, 18, "roof")
	g.box(175, 332, 228, 343, 17, 18, "roof")
	# The steel frame has buckled into the western bay. The two falling
	# planes stop short of the cross aisle; both galleries still pass under.
	g.span(Vector3(117, 18.77, 295), Vector3(150, 1.35, 295), 17, 1.6, "slab")
	g.span(Vector3(117, 19.2, 306), Vector3(149, 1.68, 306), 2.4, 2, "rust")
	g.span(Vector3(157.56, 31, 307), Vector3(168, 0.54, 307), 9, 1.8, "break")
	g.span(Vector3(165, 19.67, 343), Vector3(165, 1.08, 318), 10, 1.4, "ash")
	g.block(Vector3(154.4, 1.12, 294), Vector3(8, 2.3, 8), "break", Vector3(0.03, -0.14, 0.03))
	g.block(Vector3(164, 0.76, 298), Vector3(9, 1.6, 5), "slab", Vector3(-0.04, 0.15, -0.03))
	g.block(Vector3(172.5, 0.76, 323), Vector3(5, 1.6, 5), "break", Vector3(0.04, -0.22, -0.04))
	g.box(171, 346, 189, 348, 7, 15, "concrete")
	g.sign(180, 11, 348.06, 0, "织机厅", 3.2, "white")

	# A narrow return stair and the main incline meet on opposite sides of the gallery.
	g.ramp(138, 316, 0, 138, 330, 6, 3.5)
	# Leave a flat landing at the diagonal junction (180, 316).
	g.ramp(180, 311, 0, 180, 292, 6, 7)
	g.box(121, 266, 166, 274, 5.4, 6, "deck")
	g.box(121, 274, 127, 330, 5.4, 6, "deck")
	g.box(121, 330, 219, 338, 5.4, 6, "deck")
	g.box(213, 292, 219, 330, 5.4, 6, "deck")
	g.box(166, 266, 182, 292, 5.4, 6, "deck")
	g.box(182, 270, 198, 292, 5.4, 6, "deck")
	g.box(198, 276, 216, 292, 5.4, 6, "deck")
	g.box(216, 290, 219, 292, 5.4, 6, "deck")
	g.ramp(216, 286, 6, 240, 286, 12, 8)
	# Transfer beams and paired piers leave the east-west aisle and the
	# pump-room stair unobstructed beneath the loading gallery.
	for x in [122, 139, 156, 173, 198, 215]:
		g.box(x, 330, x + 1.5, 338, 4.7, 5.4, "slab")
		g.box(x, 335, x + 1.5, 337, 0, 4.7, "concrete")
	for x in [122, 139, 156, 173]:
		g.box(x, 267, x + 1.5, 269, 0, 5.4, "concrete")
	for x in [121.5, 217]:
		for z in [297, 309, 324]:
			g.box(x, z, x + 1.5, z + 1.5, 0, 5.4, "concrete")
	for pt in [[122,282], [174,289], [187,273], [190,289], [210,277], [214,289]]:
		g.box(pt[0], pt[1], pt[0] + 1.5, pt[1] + 1.5, 0, 5.4, "concrete")
	g.span(Vector3(216, 5.61, 286), Vector3(240, 11.61, 286), 7, 1.05, "concrete")
	g.box(227, 287.5, 229, 289.5, 0, 7.35, "slab")
	g.box(239, 287.5, 241, 289.5, 0, 10.45, "slab")
	g.box(128, 330, 135, 330.6, 6, 7, "slab")
	g.box(141, 330, 171, 330.6, 6, 7, "slab")
	g.box(127, 275, 127.6, 307, 5.5, 7, "slab")


func _power_house(g) -> void:
	# The broken clerestory exposes two full bays and one sheared-off end.
	# Its east side is open to the freight ramp and the crane well below.
	for x in [111, 154]:
		for z in [261, 284, 307]:
			g.box(x, z, x + 2, z + 2, 18, 30, "slab")
		g.box(x, 329, x + 2, 331, 18, 24, "slab")
		g.box(x, 261, x + 2, 314, 30, 32, "concrete")
	g.box(113, 261, 154, 263, 18, 32)
	g.box(113, 284, 154, 286, 28.5, 32, "slab")
	g.box(113, 307, 154, 309, 28.5, 32, "slab")
	g.box(109, 259, 158, 286, 32, 33, "roof")
	g.box(111, 210, 169, 236, 13, 21, "slab")
	g.box(111, 210, 135, 234, 21, 34)
	g.box(112, 214, 126, 228, 34, 43, "concrete")
	g.box(138, 354, 158, 369, 10, 17, "slab")
	g.box(205, 353, 217, 364, 7, 13)

	# Tall paired exhaust stacks and the clock tower make the flyover junction
	# legible from ground level on both sides of the factory.
	g.box(230, 233, 275, 267, 13, 24, "slab")
	g.box(244, 235, 274, 261, 24, 39)
	g.box(256, 238, 273, 259, 39, 61, "concrete")
	g.box(246, 240, 252, 258, 39, 56, "slab")
	g.box(252, 242, 256, 256, 51, 55)
	g.box(257, 239, 271, 246, 61, 89, "slab")
	g.box(257, 253, 271, 259, 61, 76)
	g.box(260, 240, 269, 245, 89, 98, "concrete")
	g.box(27, 216, 57, 267, 19, 29)
	g.box(28, 221, 52, 242, 29, 53, "concrete")
	g.box(30, 225, 48, 237, 53, 69, "slab")
	g.box(72, 250, 87, 287, 11, 24, "slab")
	g.box(57, 255, 72, 262, 19, 23, "concrete")
	g.box(35, 310, 57, 365, 12, 24, "slab")
	g.box(35, 337, 56, 364, 24, 50)
	g.box(36, 341, 52, 350, 50, 56, "concrete")
	g.box(79, 326, 95, 342, 12, 18)


func _depots(g) -> void:
	# Parallel halls face the river. Two clear 12 m lanes run between them.
	# z=454 is the main cross aisle. z=484 leads through an offset row of bays.
	for row in [[36, 90, 63, 12], [102, 174, 138, 16], [186, 242, 214, 13]]:
		var left: int = row[0]
		var right: int = row[1]
		var mid: int = row[2]
		var h: int = row[3]
		# Portal frames carry the roof and aligned shafts. The final bay
		# stops at the sheared edge, with a surviving post below the lintel.
		for z in [427, 443, 463, 476, 490, 510]:
			var end: int = 221 if left == 186 and z == 510 else right - 2
			g.box(left + 2, z, end, z + 2, h - 1.3, h, "slab")
			for x in [left + 10, mid - 5, end - 7]:
				g.box(x, z, x + 2, z + 2, 0, h - 1.3, "concrete")
		for z in [420, 516]:
			g.box(left, z, mid - 7, z + 2, 0, h)
			if left != 186 or z == 420:
				g.box(mid + 7, z, right, z + 2, 0, h)
			g.box(mid - 7, z, mid + 7, z + 2, 7, h, "concrete")
		for x in [left, right - 2]:
			g.box(x, 422, x + 2, 446, 0, h, "slab")
			g.box(x, 462, x + 2, 479, 0, h, "slab")
			g.box(x, 489, x + 2, 496 if x == 240 else 516, 0, h, "slab")
			g.box(x, 446, x + 2, 462, 10, h, "concrete")
			g.box(x, 479, x + 2, 489, 6, h, "concrete")
		g.box(left, 420, right, 445, h, h + 1, "roof")
		if left == 186:
			g.box(left, 462, 221, 518, h, h + 1, "roof")
			g.box(221, 462, right, 506, h, h + 1, "roof")
		else:
			g.box(left, 462, right, 518, h, h + 1, "roof")
			g.box(left, 445, left + 8, 462, h, h + 1, "roof")
		g.box(right - 8, 445, right, 462, h, h + 1, "roof")
		g.box(left + 2, 433, mid - 6, 442, 0, 7, "concrete")
		g.box(mid + 6, 468, right - 2, 475, 0, 5, "concrete")
		g.box(left + 2, 493, mid - 7, 506, 0, 7, "slab")
		if left != 186:
			g.box(mid + 11, 498, mid + 13, 516, 0, 7)
	# A canopy rests on the neighbouring warehouse over the +6 bridge. The
	# missing river-facing corner has come down onto the truck apron.
	g.box(219, 516, 221, 518, 0, 7, "concrete")
	g.box(221, 503, 242, 506, 11.6, 13, "concrete")
	for x in [221, 239]:
		g.box(x, 503, x + 2, 506, 0, 11.6, "slab")
	g.span(Vector3(174, 18.25, 454), Vector3(187, 14.1, 454), 12, 1.25, "break")
	g.span(Vector3(230, 15.96, 506), Vector3(230, 1.24, 525), 16, 1.6, "slab")
	g.span(Vector3(239.5, 16.07, 506), Vector3(239.5, 1.33, 526), 2.4, 1.7, "rust")
	g.block(Vector3(218, 1.26, 524), Vector3(7, 2.6, 6), "ash", Vector3(-0.03, -0.11, 0.03))
	g.block(Vector3(232, 1.36, 527.6), Vector3(10, 2.8, 5), "break", Vector3(0.04, 0.04, 0.03))
	g.block(Vector3(240.3, 0.76, 528), Vector3(6, 1.6, 3.5), "slab", Vector3(-0.04, 0.14, 0.03))
	g.sign(138, 11.4, 419.94, 180, "07  转运仓", 2.3, "white")
	g.sign(138, 11.4, 518.06, 0, "07  转运仓", 2.3, "white")

	# Sorting platform and the 6 m wide baggage bridge to the terminal.
	g.ramp(148, 454, 0, 172, 454, 6, 6)
	g.box(172, 451, 312, 457, 5.45, 6, "deck")
	g.box(193, 445, 235, 451, 5.45, 6, "deck")
	g.box(193, 457, 235, 463, 5.45, 6, "deck")
	for x in [172, 194, 213, 233, 255, 270, 293, 306]:
		g.box(x, 451, x + 2, 457, 4.65, 5.45, "slab")
		for z in [451, 456]:
			g.box(x, z, x + 2, z + 1, 0, 4.65, "concrete")
	for z in [451, 456.5]:
		g.box(242, z, 254, z + 0.5, 6, 6.8, "slab")
		g.box(296, z, 312, z + 0.5, 6, 6.8, "slab")

	# Four single-entry stores on the quay. Their backs close off the river side.
	for x in [42, 109, 194, 265]:
		g.box(x, 554, x + 4, 585, 0, 9)
		g.box(x + 29, 554, x + 36, 585, 0, 9)
		g.box(x + 4, 580, x + 29, 585, 0, 9, "concrete")
		g.box(x + 4, 554, x + 12, 558, 0, 9, "slab")
		g.box(x + 20, 554, x + 29, 558, 0, 9, "slab")
		g.box(x, 554, x + 36, 585, 9, 10, "roof")
	g.box(145, 554, 186, 585, 0, 10)
	g.box(145, 554, 182, 585, 10, 18, "slab")
	g.box(147, 554, 167, 575, 18, 28)
	g.box(44, 555, 74, 577, 10, 17, "slab")

	# The westernmost shed carries the port's tall service shaft. The lower
	# sorting sheds keep the lanes and terminal bridge in view from the quay.
	g.box(36, 462, 90, 507, 13, 22, "slab")
	g.box(36, 462, 79, 492, 22, 34)
	g.box(39, 463, 64, 490, 34, 65, "concrete")
	g.box(40, 465, 63, 486, 65, 79)
	g.box(42, 466, 54, 486, 79, 86, "slab")
	g.box(103, 421, 135, 445, 17, 23, "slab")
	g.box(103, 422, 124, 444, 23, 37)
	g.span(Vector3(118, 35.5, 420.25), Vector3(118, 0.8, 404), 11, 2, "break")
	g.span(Vector3(108, 31, 419.9), Vector3(108, 0.72, 409), 4, 2.3, "rust")
	g.block(Vector3(128.4, 0.96, 405), Vector3(9, 2, 7), "ash", Vector3(0.03, -0.17, 0.03))
	g.box(146, 471, 174, 508, 17, 22, "slab")
	g.box(152, 474, 174, 491, 22, 31)


func _sorting_garage(g) -> void:
	# The through bridge at +6 is also the start of a loop. Follow
	# either bank of ramps up to +18, or continue to the +24 riverside terrace.
	for x in [255, 293]:
		for z in [418, 424, 448, 458, 482, 497, 512]:
			g.box(x, z, x + 2, z + 2, 0, 24 if z >= 447 else 18, "concrete")
	for z in [418, 448, 458, 482, 512]:
		g.box(270, z, 272, z + 2, 0, 24 if z >= 447 else 18, "slab")
	g.box(255, 436, 257, 438, 0, 18, "concrete")
	g.box(255, 470, 257, 472, 0, 24, "concrete")
	g.box(254, 447, 296, 451, 5.45, 6, "deck")
	g.box(254, 457, 296, 461, 5.45, 6, "deck")
	g.box(254, 447, 296, 461, 11.3, 12, "slab")
	g.box(254, 447, 296, 461, 17.3, 18, "deck")
	g.box(254, 447, 296, 461, 23.3, 24, "slab")
	g.box(254, 417, 296, 427, 5.3, 6, "slab")
	g.box(254, 417, 296, 427, 11.3, 12, "deck")
	g.box(254, 417, 296, 427, 17.3, 18, "slab")
	for y in [6, 12, 18, 24]:
		g.box(254, 481, 296, 515, y - 0.7, y, "deck" if y in [12, 24] else "slab")
		# Keep the ramp wells open through every intermediate slab.
		g.box(254, 461, 260, 481, y - 0.7, y, "slab")
		if y < 24:
			g.box(254, 427, 260, 447, y - 0.7, y, "slab")
	g.ramp(264, 461, 6, 264, 481, 12, 6)
	g.ramp(277, 481, 12, 277, 461, 18, 6)
	g.ramp(277, 447, 18, 277, 427, 12, 6)
	g.ramp(264, 427, 12, 264, 447, 6, 6)
	g.ramp(288, 461, 18, 288, 481, 24, 6)
	g.box(253, 447, 254, 461, 9.4, 12, "concrete")
	g.sign(252.94, 10.7, 454, -90, "行包栈桥", 1.65, "white")
	g.box(280, 497, 292, 511, 0, 32, "concrete")
	g.box(282, 498, 292, 506, 32, 39)
	g.box(254, 514, 296, 515, 24, 24.9, "slab")
