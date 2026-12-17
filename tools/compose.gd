extends SceneTree
## Source geometry is measured in metres east and south from the plan's NW corner.
## Bake once for the editor and Web. There is no runtime generation.
const ORIGIN := Vector3(480,0,560)
const COLORS := {
	"wall":"deded8", "slab":"c5ced5", "concrete":"a4afb6", "roof":"d4dce1",
	"dark":"647685", "glass":"728ea0", "ink":"263e50", "white":"ffffff",
	"deck":"b1c4ca", "ramp":"e0b87b", "core":"f05a42", "edge":"ff9d37",
	"under":"57b3a5", "road":"84939a", "ground":"abb5b8", "lawn":"aabfb3",
	"break":"6b6864", "rust":"b05236", "ash":"a29484", "river":"6195a8", "crown":"afbec7", "basement":"506473", "guide":"f5e9be",
}
var scene := Node3D.new()
var part: Node3D
var mats := {}
var holes: Array[Rect2] = []
var count := 0

func _initialize() -> void:
	scene.name = "Bund"
	zone("Terminal")
	preload("res://tools/bund/terminal.gd").new().build(self)
	preload("res://tools/bund/west.gd").new().build(self)
	preload("res://tools/bund/north.gd").new().build(self)
	preload("res://tools/bund/east.gd").new().build(self)
	preload("res://tools/bund/crossings.gd").new().build(self)
	preload("res://tools/bund/north_frontage.gd").new().build(self)
	preload("res://tools/bund/interchange.gd").new().build(self)
	preload("res://tools/bund/east_blocks.gd").new().build(self)
	preload("res://tools/bund/west_blocks.gd").new().build(self)
	preload("res://tools/bund/forecourt.gd").new().build(self)
	preload("res://tools/bund/rupture.gd").new().build(self)
	preload("res://tools/bund/subway.gd").new().build(self)
	preload("res://tools/bund/streets.gd").new().build(self)
	preload("res://tools/bund/props/places.gd").new().build(self)
	var packed := PackedScene.new()
	var err := packed.pack(scene)
	if err == OK:
		err = ResourceSaver.save(packed,"res://level/bund.tscn")
	print("Bund / ",count," blocks / ", holes.size()," cuts / ",scene.get_child_count()," groups")
	scene.free()
	quit(err)

func attach(parent: Node, child: Node, label: String) -> void:
	child.name = label
	parent.add_child(child)
	child.owner = scene

func zone(label: String) -> void:
	part = Node3D.new()
	attach(scene,part,label)

func material(key: String) -> ShaderMaterial:
	if not mats.has(key):
		var mat := ShaderMaterial.new()
		mat.resource_name = key
		mat.shader = preload("res://level/grid.gdshader")
		mat.set_shader_parameter("tint",Color(COLORS[key]))
		mat.set_shader_parameter("strength",0.135 if key in ["concrete","wall","slab","ground","road","deck","ramp","basement","core","roof","lawn"] else 0.0)
		mats[key] = mat
	return mats[key]

func block(p: Vector3, size: Vector3, mat: String, angles := Vector3.ZERO, solid := true) -> MeshInstance3D:
	assert(size.x > 0 and size.y > 0 and size.z > 0, str([part.name,p,size]))
	count += 1
	var node := MeshInstance3D.new()
	var mesh := BoxMesh.new()
	mesh.size = size
	mesh.material = material(mat)
	node.mesh = mesh
	node.rotation = angles
	node.position = p - ORIGIN
	node.layers = 2 if mat in ["roof","crown"] else 1
	attach(part,node,mat.capitalize()+"_%04d"%count)
	if solid:
		var body := StaticBody3D.new()
		var collider := CollisionShape3D.new()
		var shape := BoxShape3D.new()
		shape.size = size
		collider.shape = shape
		attach(node,body,"Body")
		attach(body,collider,"Box")
	else:
		node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return node

func box(x1: float,z1: float,x2: float,z2: float,lo: float,hi: float,mat := "wall") -> void:
	block(Vector3(x1+x2,lo+hi,z1+z2)*0.5,Vector3(absf(x2-x1),hi-lo,absf(z2-z1)),mat)

func paint(x1: float,z1: float,x2: float,z2: float,y: float,mat: String) -> void:
	block(Vector3((x1+x2)*0.5,y+0.024,(z1+z2)*0.5),Vector3(absf(x2-x1),0.014,absf(z2-z1)),mat,Vector3.ZERO,false)

func hole(x1: float,z1: float,x2: float,z2: float) -> void:
	holes.append(Rect2(x1,z1,x2-x1,z2-z1).abs())

func ramp(x1: float,z1: float,y1: float,x2: float,z2: float,y2: float,width: float,mat := "ramp") -> void:
	span(Vector3(x1,y1,z1),Vector3(x2,y2,z2),width,0.38,mat)

func span(a: Vector3,b: Vector3,width: float,thickness: float,mat: String,solid := true) -> void:
	var v := b-a
	var rot := Vector3(-asin(v.normalized().y),atan2(v.x,v.z),0)
	var center := (a+b)*0.5-Basis.from_euler(rot).y*(thickness*0.5)
	block(center,Vector3(width,thickness,v.length()),mat,rot,solid)

func sign(x: float,y: float,z: float,yaw: float,caption: String,height: float,mat := "ink") -> void:
	var label := Label3D.new()
	label.position = Vector3(x,y,z)-ORIGIN
	label.rotation_degrees.y = yaw
	label.font = preload("res://assets/signs.ttf")
	label.text = caption
	label.font_size = 96
	label.pixel_size = height/96.0
	label.outline_size = 0
	label.double_sided = false
	label.modulate = Color(COLORS[mat])
	label.layers = 4
	attach(part,label,"Sign_%04d"%part.get_child_count())
