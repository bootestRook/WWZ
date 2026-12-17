extends CharacterBody3D
const SPAWN := Vector3(0,0.035,8)
@onready var eyes: Camera3D = $Eyes

func reset() -> void:
	global_position = SPAWN
	velocity = Vector3.ZERO
	rotation.y = 0
	eyes.rotation.x = deg_to_rad(-4.0)

func turn(motion: Vector2) -> void:
	rotation.y -= motion.x
	eyes.rotation.x = clampf(eyes.rotation.x-motion.y, -1.47,1.47)

func step(delta: float,jump: bool) -> void:
	turn(delta*Vector2(_key(KEY_RIGHT)-_key(KEY_LEFT),_key(KEY_DOWN)-_key(KEY_UP))*1.85)
	var move := Vector3(_key(KEY_D)-_key(KEY_A),0,_key(KEY_S)-_key(KEY_W))
	var speed := 9.75 if Input.is_key_pressed(KEY_SHIFT) else 6.0
	var horizontal := Vector3(velocity.x,0,velocity.z).move_toward(basis*move.normalized()*speed,delta*47.0)
	velocity.x = horizontal.x
	velocity.z = horizontal.z
	velocity.y = 6.6 if is_on_floor() and jump else velocity.y-19.5*delta
	move_and_slide()
	if global_position.y < -10.0:
		reset()

func _key(key: Key) -> float:
	return float(Input.is_physical_key_pressed(key))
