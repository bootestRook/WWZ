extends RefCounted
## The south spinning annex, dye house, weigh yard and customs shed share
## entrances with the original mill, baggage store, car park and ferry hall.

func build(g) -> void:
	g.zone("DyeHouse")
	_mill_yard(g)
	g.zone("BaleExchange")
	_loading_bays(g)
	g.zone("CustomsShed")
	_customs(g)
	_quay_front(g)


func _mill_yard(g) -> void:
	# A street through the old boiler house splits the foot of the mill.
	# The loading door on the east opens onto a lower, roofed court.
	g.box(176,366,196,385,0,10,"wall")
	g.box(176,366,186,382,10,21,"slab")
	g.box(179,368,184,375,21,44,"concrete")
	g.box(160,367,176,375,5.7,10,"concrete")
	g.box(160,367,165,375,0,5.7,"wall")
	g.box(142,375,156,381,0,6,"slab")
	g.box(183,348,190,366,12.2,13.6,"slab")
	g.box(183,348,190,350,7,12.2,"concrete")
	g.box(183,365,186,366,0,12.2,"concrete")
	g.box(186,365,190,367,10,12.2,"slab")
	g.box(186,365,190,366,0,10,"concrete")
	g.box(194,353,204,357,0,7,"slab")
	g.box(196,366,228,367,6,7,"concrete")
	g.box(203,365,205,367,0,6,"concrete")
	g.box(226,365,228,367,0,6,"concrete")
	g.box(206,367,226,377,7,7.7,"roof")
	for x in [206,224]:
		g.box(x,367,x+2,377,5.9,7,"slab")
		g.box(x,375,x+2,377,0,5.9,"concrete")
	g.box(232,365,238,374,0,5,"concrete")
	g.box(239,351,247,366,0,11,"wall")

	# The old gatehouse faces the two warehouse portals. The north room
	# occupies the old road. The truck turn is outside, on the mill side.
	g.box(187,408,202,420,0,9,"slab")
	g.box(205,396,238,403,0,8,"wall")
	g.box(205,403,210,416,0,8,"slab")
	g.box(234,411,238,420,0,8,"slab")
	g.box(234,403,238,411,5,8,"slab")
	g.box(210,413,222,416,5.2,8,"concrete")
	g.box(222,409,234,420,0,8,"wall")
	g.box(222,401,234,415,8,17,"slab")
	g.box(205,396,230,402,8,11,"slab")
	g.box(195,398,205,402,0,2.2,"concrete")
	g.box(148,404,162,420,0,8,"wall")
	g.box(156,406,167,420,8,12,"slab")
	g.box(162,408,167,420,0,8,"concrete")
	g.box(142,410,148,420,0,3.6,"slab")

	# Dye house built into the two plots on the north side of the bend.
	# The collapsed apron climbs out of the alley onto the drying platform.
	g.box(253,365,263,381,0,8,"slab")
	g.box(266,362,278,378,15,26,"slab")
	g.box(293,355,313,372,11,22,"wall")
	g.box(294,355,302,367,22,33,"slab")
	g.box(278,362,293,375,7,11,"concrete")
	g.box(263,381,282,395,5.35,6,"slab")
	g.box(271,381,282,395,0,5.35,"concrete")
	g.box(263,381,266,385,0,5.35,"concrete")
	g.box(263,392,266,395,0,5.35,"concrete")
	g.span(Vector3(246,0,388),Vector3(263,6,388),5,1,"slab")
	g.box(266,395,273,417,5.2,6,"deck")
	for z in [394,415]:
		g.box(266,z,273,z+2,4.4,5.2,"slab")
		for x in [266,271]:
			g.box(x,z,x+2,z+2,0,4.4,"concrete")
	g.box(266,395,266.5,417,6,6.9,"concrete")
	g.box(272.5,395,273,417,6,6.9,"concrete")
	g.box(293,381,312,391,0,8,"wall")
	g.box(282,381,293,388,4.8,8,"concrete")
	g.box(280,381,282,388,6,8,"concrete")
	g.box(296,415,313,432,0,10,"wall")
	g.box(297,417,308,429,10,15,"slab")
	g.box(299,432,304,449,0,4,"concrete")
	g.box(315,410,329,418,0,6,"slab")
	g.box(322,411,329,417,6,9,"wall")
	g.box(343,419,354,432,12,28,"slab")
	g.box(345,421,353,431,28,36,"concrete")
	g.box(334,381,338,385,0,4.8,"concrete")
	g.box(348,381,355,385,0,4.8,"concrete")
	g.box(338,381,348,385,4,4.8,"slab")
	g.box(347,404,362,419,0,7,"wall")


func _loading_bays(g) -> void:
	# Inside the old warehouse, one roof bay has folded onto the sorting
	# platform. Ramps on the two sides lead to different sets of doors.
	g.span(Vector3(222,14.83,443),Vector3(222,6.82,456),8,1,"break")
	g.box(220,455,226,457,6,7,"ash")
	g.ramp(214,445,6,214,426,0,5)
	g.ramp(214,463,6,214,482,0,5)
	g.box(193,446,194.5,451,0,5.45,"concrete")
	g.box(193,457,194.5,462,0,5.45,"concrete")
	g.box(231.5,446,233,451,0,5.45,"concrete")
	g.box(231.5,457,233,462,0,5.45,"concrete")

	# Full-height freight lifts and a broken gallery edge on the fourth
	# warehouse. The west end opens into the parking garage on two floors.
	g.box(296,482,307,489,0,14,"wall")
	g.box(296,501,304,514,0,12,"slab")
	g.box(296,489,304,501,5.25,6,"deck")
	for z in [489,499]:
		g.box(296,z,304,z+2,4.6,5.25,"slab")
		g.box(298,z,300,z+2,0,4.6,"concrete")
	g.box(296,489,304,501,11,12,"roof")
	g.box(297,501,303,511,12,23,"concrete")
	g.box(298,482,304,488,14,18,"slab")
	g.box(304,490,319,498,5.25,6,"deck")
	g.box(318,480,325,493,5,5.25,"concrete")
	g.box(319,480,328,498,5.25,6,"slab")
	g.box(317,496,320,498,0,5.25,"concrete")
	g.box(305,490,306,498,4.4,5.25,"concrete")
	g.box(305,490,306,491,0,4.4,"slab")
	g.box(305,497,306,498,0,4.4,"slab")


func _customs(g) -> void:
	# A tall customs hall instead of a bridge over the whole loading yard.
	# At the fork, the high path takes the roof of the previous block, the
	# low path crosses its dispatch room, then both overlook the quay.
	g.box(312,445,343,467,5.25,6,"slab")
	g.box(328,467,343,509,5.25,6,"slab")
	g.box(343,498,364,509,5.25,6,"slab")
	g.box(364,500,384,508,5.25,6,"deck")
	g.box(370,485,377,500,5.25,6,"slab")
	g.box(347,482,357,495,9.3,10,"slab")
	g.ramp(352,468,6,352,482,10,7)
	g.ramp(357,489,10,370,489,6,7)
	g.ramp(335,509,6,335,528,0,6)
	g.box(333,445,343,456,0,17,"wall")
	g.box(315,445,333,447,0,13,"concrete")
	g.box(319,447,325,450,6,13,"slab")
	g.box(316,464,327,467,0,13,"wall")
	g.box(316,447,317,452,0,13,"slab")
	g.box(315,445,333,467,13,14,"roof")
	g.box(333,456,343,467,13,14,"roof")
	g.box(342,458,343,460,6,13,"concrete")
	g.box(342,465,343,467,6,13,"concrete")
	g.box(333,446,342,455,17,23,"slab")
	g.box(317,457,331,458,12,13,"slab")
	g.box(317,457,319,458,0,12,"concrete")
	g.box(330,457,332,458,0,12,"concrete")
	g.box(318,457,320,465,4.5,5.25,"slab")
	g.box(318,462,320,464,0,4.5,"concrete")
	g.box(328,467,331,482,0,14,"wall")
	g.box(340,468,343,476,0,8,"slab")
	g.box(340,476,343,498,0,14,"wall")
	g.box(340,480,343,498,14,23,"concrete")
	g.box(344,492,347,496,0,10,"wall")
	g.box(343,487,347,492,0,5,"slab")
	g.box(328,472,340,476,13.2,14,"roof")
	g.box(340,472,343,476,8,14,"slab")
	g.box(328,486,330,499,10,14,"concrete")
	g.box(328,496,330,507,0,11,"concrete")
	g.box(319,480,330,482,6,11,"concrete")
	g.box(319,496,321,498,6,11,"concrete")
	g.box(328,486,330,488,6,10,"concrete")
	g.box(319,480,330,499,11,12,"roof")
	g.box(330,484,340,499,11,12,"roof")
	g.box(329,506,331,509,0,7,"slab")
	g.box(341,506,343,509,0,7,"slab")
	g.box(347,482,351,495,0,9.3,"slab")
	g.box(354,482,357,495,0,9.3,"concrete")
	g.box(348,481,356,482,0,8.92,"concrete")
	g.box(359,476,364,485,0,18,"wall")
	g.box(357,486,359,492,0,9,"concrete")
	g.box(355,494,365,498,0,5.25,"slab")
	g.box(370,485,377,487,0,5.25,"slab")
	g.box(370,495,377,498,0,5.25,"slab")
	g.box(376,485,377,500,6,7,"slab")
	for x in [347,361,378]:
		g.box(x,500,x+2,508,4.3,5.25,"concrete")
		for z in [500,506]:
			g.box(x,z,x+2,z+2,0,4.3,"concrete")
	g.box(344,507,361,509,6,7,"concrete")
	g.box(344,509,357,532,0,11,"wall")
	g.box(348,512,357,528,11,18,"slab")
	g.box(344,509,357,511,11,13,"concrete")
	g.box(318,508,328,522,0,5,"slab")
	g.box(318,502,323,508,0,8,"wall")
	g.box(378,480,384,496,0,8,"slab")
	g.box(374,513,384,531,0,6,"wall")


func _quay_front(g) -> void:
	# The river sheds turn their backs to the apron, except for an
	# offset portal through the bonded store to the back alley.
	g.box(149,518,171,534,0,7,"slab")
	g.box(153,520,167,530,7,13,"wall")
	g.box(190,518,206,534,0,5,"slab")
	g.box(190,518,195,526,5,9,"concrete")
	g.box(267,534,276,554,0,8,"wall")
	g.box(289,534,297,554,0,6,"concrete")
	g.box(276,534,289,539,4.5,6,"slab")
	g.box(278,539,289,554,0,6,"slab")
	g.box(267,534,276,546,8,13,"concrete")
	g.box(299,546,318,554,0,8,"wall")
	g.box(308,548,318,554,8,12,"slab")
	g.box(328,548,343,558,0,6,"slab")
	g.box(343,552,354,563,0,12,"wall")
	g.box(355,559,366,583,0,8,"slab")
	g.box(341,574,355,583,0,8,"wall")
