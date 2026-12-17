extends Node3D
## The survey camera never moves the FPS body. Number keys are fixed entrances.
const STOPS := [
	["七号客运站",480,568,0], ["石库门里弄",132,100,-90], ["仁济路医院",446,164,-12],
	["停工塔楼",758,175,-18], ["旧纺织厂",180,316,0], ["断桥广场",480,307,-6],
	["百货中庭",736,318,-140], ["转运仓群",148,454,-90], ["下沉公园",784,435,180],
]
# Walkable inspection points for the cross-district routes.
# Each contains label, plan X, plan Z, floor elevation, yaw, pitch.
const JUNCTIONS := [
	["鱼市",750,420,6,116,-7],
	["海关货院",326,462,6,-93,-4],
	["分诊楼",446,172,0,-157,-2],
	["印刷厂",752,245,6,-26,9],
	["东平码头菜市",584,330,0,-69,-1],
	["售票厅",480,487,0,178,-2],
	["地铁站台",478,238,-6,136,0],
]
var junction := 0
const B1 := [
	["医院车库",446,109], ["设备间",398,205], ["地铁换乘",480,347], ["泵房",385,403],
	["货道",250,538], ["行包分拣",469,519], ["地下超市",796,346],
	["公园车库",763,465], ["冷库",882,356], ["票亭",704,424], ["失物库",555,489], ["基坑",769,133], ["织机厅",194,329], ["塌陷车道",480,427]
]
enum View { WALK, PLAN, BELOW, FLY }
var view := View.WALK
var zoom := 1.0
var jump := false
@onready var player := $Player
@onready var plan: Camera3D = $Overview
@onready var survey: Camera3D = $Survey
@onready var hud := $HUD

func set_view(next: View) -> void:
	var was_map := is_map()
	view = next
	jump = false
	$World.environment.fog_enabled = view == View.WALK
	$Sun.directional_shadow_max_distance = 1250 if is_map() else (900 if view == View.FLY else 255)
	match view:
		View.PLAN, View.BELOW:
			if not was_map:
				plan.position = Vector3(0,840,-223)
				zoom = 1.0
			plan.cull_mask = 1
			plan.near = 840.7 if view == View.BELOW else 0.5
			_update_scale()
			plan.make_current()
		View.FLY:
			survey.position = Vector3(78,406,358)
			survey.look_at(Vector3(0,0,-106))
			survey.make_current()
		View.WALK:
			player.eyes.make_current()
	hud.queue_redraw()

func is_map() -> bool:
	return view == View.PLAN or view == View.BELOW

func visit(index: int) -> void:
	set_view(View.WALK)
	player.reset()
	var stop: Array = STOPS[index]
	player.position = Vector3(stop[1]-480,0.035,stop[2]-560)
	player.rotation_degrees.y = stop[3]

func overlook() -> void:
	set_view(View.WALK)
	player.reset()
	player.position = Vector3(0,10.04,-100.1)
	player.eyes.rotation_degrees.x = -7
	player.rotation_degrees.y = -11

func next_junction() -> void:
	var stop: Array = JUNCTIONS[junction]
	set_view(View.WALK)
	player.reset()
	player.position = Vector3(stop[1]-480,stop[3]+0.035,stop[2]-560)
	player.rotation_degrees.y = stop[4]
	player.eyes.rotation_degrees.x = stop[5]
	junction = (junction+1)%JUNCTIONS.size()

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo:
		var key: Key = event.physical_keycode
		if key >= KEY_0 and key <= KEY_8:
			visit(key-KEY_0)
		match key:
			KEY_M: set_view(View.WALK if view == View.PLAN else View.PLAN)
			KEY_B: set_view(View.WALK if view == View.BELOW else View.BELOW)
			KEY_F: set_view(View.WALK if view == View.FLY else View.FLY)
			KEY_R: visit(0)
			KEY_9: overlook()
			KEY_T: next_junction()
			KEY_SPACE: jump = true
			KEY_H: hud.visible = not hud.visible
			KEY_ESCAPE:
				Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
				set_view(View.WALK)
	if event is InputEventMouseButton and event.pressed:
		if is_map():
			if event.button_index == MOUSE_BUTTON_WHEEL_UP:
				zoom = maxf(zoom*0.8,0.12)
			elif event.button_index == MOUSE_BUTTON_WHEEL_DOWN:
				zoom = minf(zoom/0.8,1.0)
		elif event.button_index == MOUSE_BUTTON_LEFT:
			Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	if event is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		var motion: Vector2 = event.screen_relative * 0.0022
		if view == View.WALK:
			player.turn(motion)
		elif view == View.FLY:
			survey.rotation.y -= motion.x
			survey.rotation.x = clampf(survey.rotation.x-motion.y,-1.56,1.56)

func _update_scale() -> void:
	var size := get_viewport().get_visible_rect().size
	plan.size = maxf(738,1020*size.y/size.x)*zoom

func _axis(a: Key,b: Key) -> float:
	return float(Input.is_physical_key_pressed(a))-float(Input.is_physical_key_pressed(b))

func _physics_process(delta: float) -> void:
	hud.queue_redraw()
	if view == View.WALK:
		player.step(delta,jump)
		jump = false
		return
	var move := Vector3(_axis(KEY_D,KEY_A),0,_axis(KEY_S,KEY_W))
	if is_map():
		_update_scale()
		plan.position += move.normalized()*delta*plan.size*0.65
		plan.position.x = clampf(plan.position.x,-480,480)
		plan.position.z = clampf(plan.position.z,-560,122)
	else:
		var speed := 100 if Input.is_key_pressed(KEY_SHIFT) else 36
		var direction := survey.basis*move+Vector3.UP*_axis(KEY_E,KEY_Q)
		survey.position += direction.normalized()*delta*speed
		survey.rotation.y += _axis(KEY_LEFT,KEY_RIGHT)*delta*1.5
		survey.rotation.x = clampf(survey.rotation.x+_axis(KEY_UP,KEY_DOWN)*delta*1.5,-1.56,1.56)
