struct LightGrid {
    origin:vec4f, size:vec4f,
}
@group(0) @binding(15) var<uniform> grid:LightGrid;
@group(0) @binding(16) var probes:texture_3d<f32>;
@group(0) @binding(17) var<storage,read_write> voxelWrites:array<atomic<u32>>;
@group(0) @binding(18) var<storage,read> reflectors:array<vec2u>;
@group(0) @binding(19) var probeWrites:texture_storage_3d<rgba16float,write>;

fn gridPoint(p:vec3f)->vec3f {
    return (p-grid.origin.xyz)*grid.origin.w;
}
fn voxelIndex(c:vec3u)->u32 {
    return c.x+u32(grid.size.x)*(c.y+u32(grid.size.y)*c.z);
}
struct VoxelTriangle {
    @builtin(position) pos:vec4f,
    @location(0) p:vec3f,
    @location(1) @interpolate(flat) n:vec3f,
    @location(2) @interpolate(flat) rgb:u32,
    @location(3) @interpolate(flat) axis:u32,
}
// Project each triangle once, looking along its dominant normal. The front
// and rear of a thin surface can coexist even when both land in one cell.
@vertex fn projectVoxel(a:Model)->VoxelTriangle {
    let v=corner(a);
    let o=items[a.id];
    let n=basis(o)*faces[a.index/3u].xyz;
    let w=abs(n);
    let axis=select(select(2u,0u,w.x>w.z),1u,w.y>=max(w.x,w.z));
    let q=gridPoint(v.point)/grid.size.xyz;
    let uv=select(select(q.xy,q.zy,axis==0u),q.xz,axis==1u);
    let lamp=((u32(o.x.w)>>10u)&15u)==5u;
    return VoxelTriangle(vec4f(uv*2.-1.,.5,1.),v.point,n,(v.rgb&0xffffffu)|select(0u,1u<<24u,lamp),axis);
}
@fragment fn injectVoxel(v:VoxelTriangle)->@location(0) f32 {
    let c=vec3i(floor(gridPoint(v.p)));
    if(any(c<vec3i(0))||any(c>=vec3i(grid.size.xyz))){discard;}
    let base=unpack4x8unorm(v.rgb).rgb;
    let sky=vec3f(.108,.141,.192)*(.75+.25*v.n.y);
    let incident=sky+vec3f(1.,.786,.521)*max(dot(v.n,SUN),0.)*sunlight(v.p,v.n);
    let lamp=(v.rgb>>24u)!=0u;
    let outgoing=select(base*base*incident,base*vec3f(1.,.79,.50),lamp);
    // Highest energy sample wins deterministically; low two bits of the
    // priority byte identify the normal. Emissive strips are two-sided.
    let energy=1u+u32(62.*saturate(dot(outgoing,vec3f(.30,.58,.12))));
    let code=pack4x8unorm(vec4f(outgoing,0.))|(energy<<26u)|(select(v.axis,3u,lamp)<<24u);
    let side=select(0u,1u,v.n[v.axis]>0.);
    atomicMax(&voxelWrites[2u*voxelIndex(vec3u(c))+side],code);
    return 0.;
}

fn receive(code:u32,dir:vec3i)->vec3f {
    let axis=(code>>24u)&3u;
    let visible=vec4i(dir,1)[axis]>0;
    return select(vec3f(0.),unpack4x8unorm(code).rgb,visible);
}
// First-hit hemisphere quadrature. A clear upper ray carries sky visibility
// in alpha. A blocked ray can only deliver light from the facing surface.
fn traceProbe(start:vec3i,dir:vec3i,steps:i32)->vec4f {
    for(var i=1;i<=steps;i++){
        let c=start+i*dir;
        if(any(c<vec3i(0))||any(c>=vec3i(grid.size.xyz))){break;}
        let hit=reflectors[voxelIndex(vec3u(c))];
        if((hit.x|hit.y)!=0u){
            let incoming=max(receive(hit.x,dir),receive(hit.y,-dir));
            return vec4f(incoming/(1.+.04*f32(i*i)),0.);
        }
    }
    return vec4f(0.,0.,0.,select(0.,1.,dir.y>0));
}
@compute @workgroup_size(8,4,4)
fn gatherProbes(@builtin(global_invocation_id) index:vec3u){
    let c=vec3i(index);
    if(any(reflectors[voxelIndex(index)]!=vec2u(0))){
        textureStore(probeWrites,c,vec4f(0.));
        return;
    }
    var total=traceProbe(c,vec3i(0,1,0),16)+traceProbe(c,vec3i(0,-1,0),8);
    var x=1;
    var z=0;
    for(var j=0;j<4;j++){
        total+=traceProbe(c,vec3i(x,1,z),12);
        total+=traceProbe(c,vec3i(x-z,1,x+z),10);
        total+=traceProbe(c,vec3i(x,0,z),8);
        total+=traceProbe(c,vec3i(x,-1,z),8);
        let oldX=x;x=-z;z=oldX;
    }
    // Express bounce in units of the mean ambient colour. Alpha now tracks
    // usable air volume, so interpolation can reject samples inside masonry.
    let bounce=(1.28/18.)*total.rgb/vec3f(.56,.64,.74);
    textureStore(probeWrites,c,vec4f(bounce+(.51/9.)*total.a,1.));
}

// Only mix air cells sharing a face. Diagonal samples would allow light
// around sealed corners and a wide spatial filter would erase small holes.
@compute @workgroup_size(8,4,4)
fn filterProbes(@builtin(global_invocation_id) index:vec3u){
    let c=vec3i(index);
    var sum=3.*textureLoad(probes,c,0);
    if(sum.a>0.){
        for(var axis=0u;axis<3u;axis++){
            var delta=vec3i(0);
            delta[axis]=1;
            sum+=textureLoad(probes,c+delta,0)+textureLoad(probes,c-delta,0);
        }
        sum/=sum.a;
    }
    textureStore(probeWrites,c,sum);
}

fn indirectLight(p:vec3f,n:vec3f,openSky:vec3f)->vec3f {
    let uv=(gridPoint(p)+1.14*n)/grid.size.xyz;
    let edge=min(uv,1.-uv)*grid.size.xyz;
    let weight=smoothstep(1.,13.,min(edge.x,min(edge.y,edge.z)));
    if(weight==0.){return openSky;}
    let sampleLight=textureSampleLevel(probes,linearClamp,uv,0.);
    let indirect=openSky*(.37+sampleLight.rgb/max(.62,sampleLight.a));
    return mix(openSky,indirect,weight);
}
