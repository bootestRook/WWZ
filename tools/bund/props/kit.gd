extends RefCounted
## Bake one flat-shaded mesh per silhouette. Positions in the kit are relative
## to the centre of the footprint, in metres. Front is local -Z.
const PALETTE := {
	"white":"f1f1eb","chalk":"deded8","slab":"c5ced5","concrete":"a4afb6",
	"dark":"647685","glass":"465d6d","ink":"283945","ash":"a29484",
	"sand":"d8c3a3","rust":"b05236","amber":"e0a551","teal":"418f89",
	"blue":"527f9a","red":"ba4840","soot":"434449","olive":"888d7b"
}
var meshes := {}
var hits := {}
var sizes := {}
var paint := StandardMaterial3D.new()
var shade := StandardMaterial3D.new()
var surface: SurfaceTool
var kind: String

func _init() -> void:
	paint.vertex_color_use_as_albedo = true
	paint.vertex_color_is_srgb = true
	paint.roughness = 1.0
	shade.vertex_color_use_as_albedo = true
	shade.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	shade.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED

func begin(id: String, width: float, depth: float, height: float) -> void:
	finish()
	assert(not meshes.has(id),id)
	kind = id
	surface = SurfaceTool.new()
	surface.begin(Mesh.PRIMITIVE_TRIANGLES)
	surface.set_material(paint)
	hits[id] = []
	sizes[id] = Vector2(width,depth)
	if height > 0:
		hit(0,height/2,0,width,height,depth)

func finish() -> void:
	if surface:
		surface.index()
		var mesh := surface.commit()
		if kind not in ["papers","scree","down_rail","panel","bent","smash","spilled_kit"]:
			_contact(mesh,sizes[kind])
		mesh.resource_name = kind
		meshes[kind] = mesh
		surface = null

# A short contact gradient keeps objects grounded inside roof shadows.
# Surface two shares the same instance and transform as the silhouette.
func _contact(mesh: ArrayMesh, size: Vector2) -> void:
	var half := size*0.5
	var edge := minf(half.x,half.y)*0.34 + 0.095
	var tile := SurfaceTool.new()
	tile.begin(Mesh.PRIMITIVE_TRIANGLES)
	tile.set_material(shade)
	tile.set_normal(Vector3.UP)
	var center := Vector3(0,0.019,0)
	var corners := [Vector2(-1,-1),Vector2(1,-1),Vector2(1,1),Vector2(-1,1)]
	for i in 4:
		var a: Vector2 = corners[i]
		var b: Vector2 = corners[(i+1)%4]
		for v in [Vector3.ZERO,Vector3(a.x,0,a.y),Vector3(b.x,0,b.y),
				Vector3(a.x,0,a.y),Vector3(a.x,1,a.y),Vector3(b.x,1,b.y),
				Vector3(a.x,0,a.y),Vector3(b.x,1,b.y),Vector3(b.x,0,b.y)]:
			var extent := half*0.85+Vector2.ONE*edge*float(v.y)
			var alpha := 0.32 if v==Vector3.ZERO else (0.16 if v.y==0 else 0.0)
			tile.set_color(Color(0.06,0.09,0.11,alpha))
			tile.add_vertex(center+Vector3(extent.x*v.x,0,extent.y*v.z))
	tile.index()
	tile.commit(mesh)

func hit(x,y,z,w,h,d) -> void:
	var shape := BoxShape3D.new()
	shape.size = Vector3(w,h,d)
	hits[kind].append([Vector3(x,y,z),shape])

func _face(a: Vector3,b: Vector3,c: Vector3,d = null) -> void:
	surface.set_normal((c-a).cross(b-a).normalized())
	surface.add_vertex(a)
	surface.add_vertex(b)
	surface.add_vertex(c)
	if d != null:
		surface.add_vertex(a)
		surface.add_vertex(c)
		surface.add_vertex(d)

func _prism(base: Array,top: Array,color: String) -> void:
	surface.set_color(Color(PALETTE[color]))
	var n := top.size()
	for i in n:
		var j := (i+1)%n
		_face(base[i],base[j],top[j],top[i])
	for i in range(1,n-1):
		_face(top[0],top[i],top[i+1])
		_face(base[0],base[i+1],base[i])

func _ring(center: Vector3, u: Vector3, v: Vector3) -> Array:
	return [center-u-v,center+u-v,center+u+v,center-u+v]

func _solid(p: Vector3,u: Vector3,v: Vector3,w: Vector3,color: String) -> void:
	_prism(_ring(p-v/2,u/2,w/2),_ring(p+v/2,u/2,w/2),color)

func box(x,y,z,w,h,d,color,rx=0,ry=0,rz=0) -> void:
	var basis := Basis.from_euler(Vector3(rx,ry,rz)*PI/180.0)
	_solid(Vector3(x,y,z),basis.x*w,basis.y*h,basis.z*d,color)

func taper(x,y,z,bw,bd,tw,td,h,color,dx=0,dz=0) -> void:
	var low := _ring(Vector3(x,y-h*0.5,z),Vector3.RIGHT*bw/2,Vector3.BACK*bd/2)
	var high := _ring(Vector3(x+dx,y+h*0.5,z+dz),Vector3.RIGHT*tw/2,Vector3.BACK*td/2)
	_prism(low,high,color)

func rod(x1,y1,z1,x2,y2,z2,w,d,color) -> void:
	var a := Vector3(x1,y1,z1)
	var b := Vector3(x2,y2,z2)
	var axis := (b-a).normalized()
	var u := axis.cross(Vector3.BACK if absf(axis.z)<0.99 else Vector3.LEFT).normalized()
	_solid((a+b)/2,u*w,b-a,u.cross(axis)*d,color)

func cyl(x,y,z,radius,height,color,axis="y") -> void:
	var basis := Basis.IDENTITY
	if axis=="x":
		basis = Basis(Vector3.BACK,-PI/2)
	elif axis=="z":
		basis = Basis(Vector3.RIGHT,PI/2)
	var low := []
	var high := []
	for i in 12:
		var a := i*TAU/12.0
		var p: Vector3 = Vector3(x,y,z) + (basis.x*cos(a)+basis.z*sin(a))*radius
		low.append(p-basis.y*height*0.5)
		high.append(p+basis.y*height*0.5)
	_prism(low,high,color)

func place(g, id: String, x: float, z: float, yaw: float, y: float) -> void:
	var node := MeshInstance3D.new()
	node.mesh = meshes[id]
	node.position = Vector3(x,y,z)-g.ORIGIN
	node.rotation_degrees.y = yaw
	g.attach(g.part,node,"%s_%04d"%[id,g.part.get_child_count()])
	if hits[id].is_empty():
		return
	var body := StaticBody3D.new()
	g.attach(node,body,"Body")
	for piece in hits[id]:
		var collider := CollisionShape3D.new()
		collider.position = piece[0]
		collider.shape = piece[1]
		g.attach(body,collider,"Box%d"%body.get_child_count())
