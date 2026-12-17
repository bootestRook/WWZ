extends Node2D
const FONT := preload("res://assets/signs.ttf")
const INK := Color("152b3be7")
const PAPER := Color("f7faf8")
const TEAL := Color("79ebd6")
const SUN := Color("ffbf66")
@onready var game := get_parent()

func _label(p: Vector2,caption: String,color := PAPER,center := false,sz := 21) -> void:
	var width := FONT.get_string_size(caption,HORIZONTAL_ALIGNMENT_LEFT,-1,sz).x+26
	var corner := Vector2(p.x-width*0.5 if center else p.x,p.y)
	draw_rect(Rect2(corner,Vector2(width,sz+17)),INK)
	draw_string(FONT,corner+Vector2(13,sz+5),caption,HORIZONTAL_ALIGNMENT_LEFT,-1,sz,color)

func _draw() -> void:
	var size := get_viewport_rect().size
	if game.is_map():
		_plan(size)
		return
	var flying: bool = game.view == game.View.FLY
	var pos: Vector3 = game.survey.position if flying else game.player.position
	var zone := "自由飞行"
	if not flying:
		var closest := INF
		for stop in game.STOPS:
			var dist := Vector2(pos.x+480,pos.z+560).distance_to(Vector2(stop[1],stop[2]))
			if dist < closest:
				closest = dist
				zone = stop[0]
		for corner in game.JUNCTIONS:
			var d := Vector2(pos.x+480,pos.z+560).distance_to(Vector2(corner[1],corner[2]))
			if d<36 and d<closest and absf(pos.y-corner[3])<7:
				closest = d
				zone = corner[0]
		if absf(pos.x)<54 and pos.z > -114 and pos.z < -70 and pos.y>4:
			zone = "北门高台"
		draw_circle(size*0.5,3.4,INK)
		draw_circle(size*0.5,2.2,PAPER)
	_label(Vector2(26,24),"%s    /    %+.1f m"%[zone,0.0 if absf(pos.y)<0.05 else pos.y],TEAL if pos.y < -0.5 else PAPER)
	var controls := "F  步行      Q / E  升降" if flying else "F  飞行      T  路口      R  回站"
	_label(Vector2(26,size.y-61),"M  总图      B  地下      "+controls,PAPER,false,19)
	if Input.mouse_mode != Input.MOUSE_MODE_CAPTURED:
		_label(Vector2(size.x*0.5,size.y-61),"点击画面控制视角",SUN,true,19)

func _plan(size: Vector2) -> void:
	var lower: bool = game.view == game.View.BELOW
	var keys: Array = game.B1 if lower else game.STOPS
	for i in keys.size():
		var item: Array = keys[i]
		var pt: Vector2 = game.plan.unproject_position(Vector3(item[1]-480,-5,item[2]-560))
		var title: String = item[0] if lower else str(i)+"   "+item[0]
		if lower and i in [8,9,10] and game.zoom > 0.65:
			continue
		if pt.x > 0 and pt.x < size.x and pt.y > 0 and pt.y < size.y:
			_label(pt-Vector2(0,42),title,TEAL if lower else (SUN if i==0 else PAPER),true,18)
	var pos: Vector2 = game.plan.unproject_position(game.player.position)
	var arrow := Vector2.UP.rotated(-game.player.rotation.y)
	var side := arrow.orthogonal()
	draw_circle(pos,13,INK)
	draw_colored_polygon(PackedVector2Array([pos+arrow*11,pos-arrow*7+side*7,pos-arrow*4,pos-arrow*7-side*7]),SUN)
	_label(Vector2(24,22),"B1    地下通道" if lower else "北外滩    /    街区总图",TEAL if lower else PAPER)
	_label(Vector2(24,size.y-62),"B  返回      M  地面" if lower else "M  返回      B  地下",PAPER,false,19)
	_label(Vector2(size.x*0.5,size.y-62),"0–8  跳转街区      9  站前高台      滚轮  缩放      WASD  平移",PAPER,true,19)
	_label(Vector2(size.x-100,22),"N  ↑")
	var unit: float = size.y/game.plan.size
	var length := 20 if game.zoom < 0.44 else 100
	var x: float = size.x-32-length*unit
	draw_rect(Rect2(x-8,size.y-65,length*unit+16,43),INK)
	draw_line(Vector2(x,size.y-32),Vector2(size.x-32,size.y-32),PAPER,3)
	draw_string(FONT,Vector2(x,size.y-40),str(length)+" m",HORIZONTAL_ALIGNMENT_CENTER,length*unit,16,PAPER)
