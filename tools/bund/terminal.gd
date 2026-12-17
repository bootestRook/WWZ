extends RefCounted
## Terminal 07. Coordinates are metres east and south of the district plan origin.

func build(g) -> void:
	_ground(g)
	_gallery(g)
	_concourse(g)
	_basement(g)
	_wing_ramps(g, 416, 408)
	_wing_ramps(g, 544, 552)


func _ground(g) -> void:
	# Portals face the forecourt (24 m), west warehouses (12 m), mall (16 m) and pier.
	g.box(384,480,420,481,0,5.4,"glass")
	g.box(420,480,468,481,0,5.4,"slab")
	g.box(492,480,540,481,0,5.4,"slab")
	g.box(540,480,576,481,0,5.4,"glass")
	g.box(384,481,385,546,0,5.4,"wall")
	g.box(384,558,385,607,0,5.4,"wall")
	g.box(575,481,576,528,0,5.4,"wall")
	g.box(575,544,576,607,0,5.4,"wall")
	g.box(384,607,468,608,0,5.4,"slab")
	g.box(492,607,576,608,0,5.4,"slab")
	g.paint(468,481,492,490,0,"deck")
	g.paint(384,546,400,558,0,"deck")
	g.paint(560,528,576,544,0,"deck")

	# Ticket offices and duty rooms open independently onto the atrium.
	for x: int in [419,540]:
		g.box(x,481,x+1,500,0,5.4,"wall")
		g.box(x,507,x+1,512,0,5.4,"wall")
	g.box(385,512,420,513,0,5.4,"slab")
	g.box(540,512,575,513,0,5.4,"slab")
	g.box(451,481,452,497,0,5.4,"wall")
	g.box(508,481,509,497,0,5.4,"wall")
	for x: int in [420,440,508,528]:
		g.box(x,497,x+12,498,0,5.4,"wall")
	g.box(385,539,402,540,0,5.4,"slab")
	g.box(401,513,402,523,0,5.4,"wall")
	g.box(401,529,402,539,0,5.4,"wall")
	for x: int in [438,512]:
		for z: int in [507,523]:
			g.box(x,z,x+10,z+7,0,3.2,"glass")

	# Two through rooms flank the boarding passage at the river end.
	g.box(385,565,402,566,0,5.4,"wall")
	g.box(414,565,432,566,0,5.4,"wall")
	g.box(431,566,432,578,0,5.4,"slab")
	g.box(431,588,432,607,0,5.4,"slab")
	g.box(528,562,553,563,0,5.4,"wall")
	g.box(563,562,575,563,0,5.4,"wall")
	g.box(528,563,529,579,0,5.4,"slab")
	g.box(528,590,529,607,0,5.4,"slab")
	for x: int in [441,505]:
		g.box(x,574,x+14,607,0,5.4,"concrete")


func _gallery(g) -> void:
	# North and south spans bound a 104 × 72 m void. Both side walks stay 8 m clear.
	g.box(384,480,452,490,5.4,6,"deck")
	g.box(508,480,576,490,5.4,6,"deck")
	g.box(384,490,576,498,5.4,6,"deck")
	g.box(384,570,576,608,5.4,6,"deck")
	for x: int in [384,532]:
		g.box(x,498,x+44,516,5.4,6,"deck")
		g.box(x,532,x+44,570,5.4,6,"deck")
	g.box(384,516,413,532,5.4,6,"deck")
	g.box(419,516,428,532,5.4,6,"deck")
	g.box(532,516,541,532,5.4,6,"deck")
	g.box(547,516,576,532,5.4,6,"deck")
	g.box(428,497.7,458,498,6,6.85,"dark")
	g.box(467,497.7,532,498,6,6.85,"dark")
	g.box(428,570,532,570.3,6,6.85,"dark")
	g.box(452,490,473,490.3,6,6.85,"dark")
	g.box(487,490,508,490.3,6,6.85,"dark")
	g.box(427.7,498,428,570,6,6.85,"dark")
	g.box(532,498,532.3,570,6,6.85,"dark")

	# Deep edge beams carry the two galleries across the four entry lanes.
	for z in [491,576,599]:
		g.box(420,z,540,z+1.7,4.4,5.4,"slab")
		for x in [423,438,452,465,493,506,520,534]:
			g.box(x,z,x+1.6,z+1.7,0,4.4,"concrete")
	for x in [424,534]:
		for z in [513,531,549,567]:
			g.box(x,z,x+1.7,z+1.7,0,5.4,"slab")
	# Two open bays above the ticket offices look back over the forecourt.
	g.box(384,480,420,481,6,13.4,"wall")
	g.box(540,480,576,481,6,13.4,"wall")
	g.box(420,480,451,481,6,6.9,"dark")
	g.box(509,480,540,481,6,6.9,"dark")
	for x: int in [451,508]:
		g.box(x,480,x+1,490,6,13.4,"wall")

	# Openings align with the independent west and east bridges.
	g.box(384,481,385,501,6,13.4,"slab")
	g.box(384,507,385,607,6,13.4,"slab")
	g.box(575,481,576,506,6,13.4,"slab")
	g.box(575,514,576,607,6,13.4,"slab")
	g.box(384,607,420,608,6,13.4,"wall")
	g.box(540,607,576,608,6,13.4,"wall")
	g.box(420,607.6,540,608,6,7,"dark")
	for x: int in [385,540]:
		g.box(x,481,x+35,494,6,13.4,"concrete")
		g.box(x,548,x+35,549,6,13.4,"wall")
	for x: int in [419,540]:
		g.box(x,549,x+1,569,6,13.4,"slab")
		g.box(x,577,x+1,607,6,13.4,"slab")
	g.sign(402,9,494.04,0,"西仓栈桥",1.7)
	g.sign(558,9,494.04,0,"百货连廊",1.7)


func _concourse(g) -> void:
	# Leave the axis from the spawn through the damaged flyover completely open.
	g.box(452,480,468,481,5.4,10,"slab")
	g.box(492,480,508,481,5.4,10,"slab")
	g.box(452,480,468,482,10,13.4,"dark")
	g.box(492,480,508,482,10,13.4,"dark")
	g.sign(499,11.7,479.93,180,"07",2.6,"white")
	for x: int in [452,504]:
		for z: int in [499,536,562]:
			g.box(x,z,x+4,z+4,0,13.4,"slab")
		g.box(x,498,x+4,570,12.3,13.4,"roof")
	for z: int in [499,536,562]:
		g.box(456,z,504,z+4,12.3,13.4,"roof")

	# A single portal and coloured floor mark the 28 × 24 m objective.
	g.paint(466,548,494,572,0,"core")
	for x: int in [460,496]:
		g.box(x,544,x+4,548,0,8.4,"core")
	g.box(460,544,500,548,8.4,11.4,"dark")
	g.sign(480,9.9,543.94,180,"07   登船闸厅",2.1,"white")
	g.sign(480,9.9,548.06,0,"↑   北门广场",1.9,"white")

	for z in [564,576,599]:
		g.box(428,z,532,z+2,11.3,13.4,"roof")
		if z>564:
			for x in [452,465,493,506]:
				g.box(x,z,x+1.6,z+1.7,6,11.3,"concrete")
	for x in [426,532,560,401]:
		for z in [492,513,531,549,567,599]:
			g.box(x,z,x+1.7,z+1.7,6,13.4,"slab")
	# A slotted roof over the hall keeps the route readable from above.
	g.box(384,480,468,498,13.4,14,"roof")
	g.box(492,480,576,498,13.4,14,"roof")
	g.box(384,498,428,608,13.4,14,"roof")
	g.box(532,498,576,608,13.4,14,"roof")
	g.box(428,560,532,604,13.4,14,"roof")
	g.box(456,560,504,604,14,19,"crown")
	g.box(462,560,498,573,19,24,"crown")


func _wing_ramps(g, upper: int, lower: int) -> void:
	# Two parallel runs, with a shared ground landing clear of the east entrance.
	g.ramp(upper,516,6,upper,532,0,6,"ramp")
	g.hole(lower-3,513,lower+3,530)
	g.ramp(lower,513,-6,lower,530,0,6,"under")
	for x: float in [upper-3.3,upper+3.0]:
		g.box(x,516,x+0.3,532,6,7,"dark")
	g.box(upper-3.3,532,upper+3.3,532.3,6,7,"dark")
	for x: float in [lower-3.3,lower+3.0]:
		g.box(x,513,x+0.3,530,0,1,"under")
	g.box(lower-3.3,512.7,lower+3.3,513,0,1,"under")


func _basement(g) -> void:
	# Five portals enter B1. Nothing beneath the objective opens into it.
	g.box(384,480,397,481,-6,-0.3,"concrete")
	g.box(403,480,517,481,-6,-0.3,"concrete")
	g.box(523,480,576,481,-6,-0.3,"concrete")
	g.box(384,481,385,515.5,-6,-0.3,"concrete")
	g.box(384,524.5,385,533,-6,-0.3,"concrete")
	g.box(384,539,385,545,-6,-0.3,"concrete")
	g.box(575,481,576,521.5,-6,-0.3,"concrete")
	g.box(575,526.5,576,545,-6,-0.3,"concrete")
	g.box(384,545,576,546,-6,-0.3,"concrete")

	# The cargo platform and sorter leave two east–west paths at z=510 and 536.
	g.box(409,487,425,500,-6,-3,"slab")
	g.box(437,493,457,505,-6,-0.3,"slab")
	g.box(466,481,504,504,-6,-0.3,"wall")
	g.box(454,517,498,528,-6,-0.3,"glass")
	g.box(420,517,428,529,-6,-0.3,"slab")
	g.box(526,519,534,529,-6,-0.3,"slab")
	g.sign(476,-3.1,528.04,0,"B1   行包分拣",1.8,"white")
	g.sign(476,-3.1,516.96,180,"B1   行包分拣",1.8,"white")

	# Single-entry lost property room, hidden beyond the east ramp.
	g.box(538,481,539,500,-6,-0.3,"wall")
	g.box(539,499,540,500,-6,-0.3,"wall")
	g.box(548,499,575,500,-6,-0.3,"wall")
	g.box(551,491,565,494,-6,-0.3,"slab")
	g.sign(558,-3.1,481.04,0,"失物库",1.6)
