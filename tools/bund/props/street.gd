extends RefCounted
## Street furniture and loose remains. Only the things that can stop a
## person have collision. The underside of small scatter is at grade.
func define(b) -> void:
	_closure(b)
	_stop(b)
	_lights(b)
	_waste(b)
	_fragments(b)
	_aftermath(b)

func _closure(b) -> void:
	b.begin("divider",3.2,0.68,0.93)
	b.taper(0,0.18,0,3.2,0.68,3.16,0.34,0.36,"concrete")
	b.taper(0,0.65,0,3.16,0.34,3.1,0.25,0.58,"chalk")
	for x in [-1.2,-0.86,0.86,1.2]:
		b.taper(x,0.65,0,0.19,0.35,0.19,0.26,0.58,"rust",0.22 if x<0 else -0.22)
	b.begin("cone",0.44,0.44,0)
	b.box(0,0.04,0,0.44,0.08,0.44,"soot")
	b.taper(0,0.215,0,0.34,0.34,0.225,0.225,0.27,"rust")
	b.taper(0,0.43,0,0.225,0.225,0.157,0.157,0.16,"white")
	b.taper(0,0.625,0,0.157,0.157,0.06,0.06,0.23,"rust")
	# Temporary sheet hoardings braced by two concrete feet.
	b.begin("fence",3.4,0.92,0)
	b.hit(0,1.05,0,3.4,2.1,0.24)
	for x in [-1.5,1.5]:
		b.box(x,0.11,0,0.37,0.22,0.92,"concrete")
		b.box(x,1.22,0,0.11,2.0,0.11,"ink")
	b.box(0,1.18,0,3.4,1.78,0.09,"blue")
	for x in range(-4,5):
		b.box(x*0.35,1.18,0,0.08,1.78,0.115,"dark")
	b.box(0,1.64,0,3.42,0.18,0.13,"chalk")
	b.begin("gate",3.3,0.7,1.28)
	for x in [-1.44,1.44]:
		b.box(x,0.06,0,0.4,0.12,0.7,"ink")
		b.box(x,0.73,0,0.12,1.26,0.12,"dark")
	b.box(0,1.08,0,3.3,0.42,0.14,"amber")
	for i in range(-3,4):
		b.taper(i*0.43-0.1,1.08,0,0.24,0.15,0.24,0.15,0.42,"ink",0.2)

func _stop(b) -> void:
	b.begin("shelter",6.4,2.2,0)
	for x in [-2.98,0,2.98]:
		b.box(x,1.43,0.84,0.14,2.86,0.16,"dark")
	b.hit(0,1.43,0.84,6.1,2.86,0.16)
	b.box(0,1.56,0.84,5.96,1.84,0.1,"glass")
	for x in [-1.5,1.5]:
		b.box(x,1.66,0.77,2.52,1.3,0.075,"slab")
		for y in [1.5,1.85]:
			b.box(x,y,0.723,2.2,0.07,0.026,"blue" if y>1.6 else "teal")
	b.hit(0,2.88,0,6.4,0.22,2.2)
	b.box(0,2.88,0,6.4,0.22,2.2,"chalk")
	b.box(0,2.77,-1,6.4,0.22,0.21,"teal")
	for x in [-2.26,1.1]:
		b.box(x,0.24,0.4,0.22,0.48,0.44,"dark")
	b.hit(-0.58,0.27,0.4,4.1,0.54,0.54)
	b.box(-0.58,0.51,0.4,4.1,0.12,0.54,"chalk")
	b.begin("stop",0.52,0.52,0)
	b.hit(0,1.63,0,0.13,3.0,0.13)
	b.hit(0,1.78,0,0.48,1.23,0.12)
	b.hit(0,3.01,0,0.8,0.8,0.14)
	b.cyl(0,0.09,0,0.26,0.18,"concrete")
	b.cyl(0,1.63,0,0.065,3.0,"dark")
	b.cyl(0,3.01,0,0.45,0.14,"teal","z")
	b.box(0,3.01,0,0.56,0.14,0.155,"chalk")
	b.box(0,1.78,0,0.48,1.23,0.12,"chalk")
	b.box(0,2.31,0,0.5,0.18,0.14,"blue")

func _lights(b) -> void:
	# The arm projects over the traffic lane, local -Z.
	b.begin("lamp",0.48,0.48,0)
	b.hit(0,3.7,0,0.27,7.4,0.27)
	b.cyl(0,0.4,0,0.24,0.8,"dark")
	b.cyl(0,4.1,0,0.11,6.9,"concrete")
	b.rod(0,7.45,0,0,8.16,-1.95,0.12,0.14,"dark")
	b.box(0,8.15,-2.12,0.42,0.18,1.18,"glass")
	b.box(0,8.04,-2.23,0.34,0.06,0.9,"white")
	b.begin("bent",0.6,6.5,0)
	b.cyl(0,0.39,2.96,0.27,0.78,"dark")
	b.rod(0,0.72,2.96,0,0.16,-2.53,0.18,0.18,"concrete")
	b.box(0,0.13,-2.68,0.47,0.26,1.14,"glass")
	b.box(0,0.16,-2.68,0.48,0.12,0.87,"chalk")

func _waste(b) -> void:
	b.begin("bin",1.65,0.98,1.28)
	for x in [-0.57,0.57]:
		for z in [-0.28,0.28]:
			b.cyl(x,0.13,z,0.13,0.1,"soot","x")
	b.taper(0,0.73,0,1.28,0.76,1.61,0.95,1,"olive")
	b.box(0,1.25,0,1.65,0.1,0.98,"ink")
	b.box(0,1.35,0.15,1.63,0.1,0.68,"dark")
	b.begin("bags",1.84,1.2,0)
	for a in [[-0.53,-0.18,0.69,"soot"],[0.08,0.18,0.75,"dark"],[0.55,-0.24,0.6,"ash"]]:
		var h: float = a[2]
		b.taper(a[0],h*0.24,a[1],h*0.77,h*0.76,h,h,h*0.48,a[3])
		b.taper(a[0],h*0.72,a[1],h,h,h*0.16,h*0.15,h*0.48,a[3],0.08)
		b.box(a[0]+0.08,h,a[1],0.17,0.12,0.12,"soot",0,26,-14)
	b.begin("papers",2.7,1.8,0)
	for a in [[-1,0.1,23],[0.86,0.62,27],[-0.4,-0.61,22],[0.31,0.16,68],[1.14,-0.38,43],[-0.78,0.56,-18]]:
		b.box(a[0],0.019,a[1],0.22,0.012,0.31,"chalk" if a[0]<0.5 else "sand",0,a[2])

func _fragments(b) -> void:
	# Material at the foot of a failure. Heavy pieces stay by the source,
	# shallow broken tiles and concrete chips can spill into the street.
	b.begin("scree",3.8,2.1,0)
	for a in [[-1.5,0.08,0.52,0.35],[-1.1,0.73,0.24,0.17],[-0.82,-0.16,0.78,0.38],
			[-0.1,0.26,0.68,0.22],[0.52,-0.54,0.63,0.18],[0.92,0.4,0.33,0.16],
			[1.45,0.07,0.59,0.3],[1.6,-0.58,0.21,0.13],[0.28,0.85,0.23,0.08],[-0.83,-0.83,0.28,0.13]]:
		var w: float = a[2]
		var h: float = a[3]
		b.taper(a[0],h/2,a[1],w,w*0.85,w*0.67,w*0.57,h,["concrete","ash","dark","slab"][int(w*19)%4],w*0.18,-w*0.15)
	b.begin("rubble",4.6,2.6,0)
	b.hit(-0.34,0.49,0.1,3.3,0.98,1.9)
	b.taper(-0.2,0.38,0,4.2,2.6,2.65,1.55,0.76,"ash",-0.36,0.31)
	b.taper(-0.61,1.02,0.27,2.72,1.58,1.3,0.9,0.55,"concrete",-0.37,0.06)
	b.box(0.6,0.87,-0.21,3.4,0.29,1.29,"slab",12,-14,-21)
	b.box(-1.29,1.14,0.15,1.57,0.36,1.54,"chalk",23,13,18)
	b.taper(-1.38,0.28,-0.92,1.56,0.72,0.97,0.47,0.56,"dark",0.16)
	b.box(-0.85,0.88,-0.69,0.19,2.51,0.21,"rust",17,0,-48)

func _aftermath(b) -> void:
	# Fallen formwork, propped on a broken concrete pier. Running under
	# the low end would clip the player, so use two stepped volumes.
	b.begin("frame",6.4,2.7,0)
	b.hit(-1.39,1.42,0,3.3,2.84,2.18)
	b.hit(1.6,0.75,0,2.78,1.5,2.18)
	b.taper(-2.15,1.27,0,1.72,2.39,1.29,2.15,2.54,"concrete",-0.23)
	b.taper(-2.12,2.71,0,1.86,2.5,1.65,2.33,0.34,"slab")
	b.taper(-0.75,0.48,0,2.96,2.64,2.1,1.58,0.96,"ash",-0.54,0.15)
	b.box(-0.85,1.035,0.6,2.8,0.35,1.1,"chalk",23,16,-32)
	for s in [-1,1]:
		var z: float = 1.08*s
		b.rod(-1.58,2.96,z,3.1,0.09,z,0.17,0.17,"rust")
		b.rod(-1.12,3.72,z,3.56,0.85,z,0.14,0.14,"dark")
		for j in 5:
			var x := -1.58+1.17*j
			var y := 2.96-0.7175*j
			b.rod(x,y,z,x+0.46,y+0.76,z,0.12,0.12,"dark")
			if j<4:
				b.rod(x+0.46,y+0.76,z,x+1.17,y-0.7175,z,0.08,0.08,"ash")
	for j in 5:
		b.box(-1.58+1.17*j,2.96-0.7175*j,0,0.15,0.15,2.3,"dark")
	b.box(0.84,1.65,0,5.37,0.12,2.06,"concrete",0,0,-31.5)
	b.rod(-2.8,2.76,-0.41,-2.96,3.49,-0.47,0.07,0.07,"rust")
	b.rod(-2.43,2.76,-0.41,-2.45,3.85,-0.47,0.07,0.07,"rust")
	b.begin("panel",3.54,2.22,0)
	b.box(0,0.08,-0.85,3.4,0.16,0.24,"dark")
	b.box(0,0.08,0.85,3.4,0.16,0.24,"dark")
	b.box(-0.52,0.21,0,2.43,0.1,2.18,"blue")
	b.rod(0.71,0.24,0,1.67,0.61,0,0.12,2.18,"concrete")
	b.box(0.1,0.27,0.42,1.13,0.04,0.22,"chalk")
	b.begin("smash",3.45,2.4,0)
	# A torn bumper, a loose tyre and shards spreading from the impact.
	b.cyl(0.62,0.115,-0.68,0.345,0.23,"ink")
	b.cyl(0.62,0.119,-0.68,0.186,0.243,"concrete")
	b.box(-0.5,0.095,0.42,1.72,0.19,0.21,"dark",0,22)
	b.box(-1.25,0.094,0.57,0.25,0.18,0.41,"slab",0,12)
	for a in [[-1.34,-0.62],[-0.74,-0.24],[0.83,0.79],[1.42,0.48],[0.23,0.39],[0.57,0.12],[-0.84,-0.7],[1.17,-0.36]]:
		b.taper(a[0],0.049,a[1],0.24,0.2,0.13,0.07,0.098,"glass" if a[1]>0 else "soot",a[0]*0.09,-0.08)
	b.begin("cartons",3.1,1.95,0)
	for a in [[-1.1,0.18,0.62,21],[-0.55,-0.65,0.41,-28],[0.09,0.35,0.32,14],[0.98,-0.08,0.61,-9],[1.24,0.64,0.3,26]]:
		var w: float = a[2]
		b.box(a[0],w*0.38,a[1],w,w*0.76,w,"sand" if w>0.5 else "ash",0,a[3])
		b.box(a[0],w*0.38,a[1],w*0.21,w*0.77,w*1.02,"chalk",0,a[3])
	b.box(-0.23,0.04,0.77,0.54,0.08,0.31,"slab",0,-19)
	# Dark signals on a cantilever projecting over the road, from its right.
	b.begin("signal",0.8,0.8,0)
	b.hit(0,3.3,0,0.32,6.6,0.32)
	b.box(0,0.24,0,0.8,0.48,0.8,"concrete")
	b.cyl(0,3.51,0,0.155,6.46,"dark")
	b.box(-2.65,6.42,0,5.43,0.19,0.19,"concrete")
	b.rod(0,5.34,0,-2.64,6.42,0,0.13,0.13,"dark")
	for x in [-4.9,-2.78]:
		b.box(x,6.2,0.16,0.53,1.59,0.23,"ink")
		for h in [5.74,6.2,6.66]:
			b.cyl(x,h,0.305,0.175,0.09,"soot","z")
	b.box(-0.05,3.76,0.2,0.94,0.94,0.14,"blue")
	b.box(-0.05,3.82,0.3,0.09,0.59,0.06,"white")
	for side in [-1,1]:
		b.box(-0.05+0.107*side,3.99,0.3,0.09,0.34,0.06,"white",0,0,side*44)
