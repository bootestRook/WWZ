shader_type spatial;
render_mode diffuse_lambert, specular_disabled;
uniform vec4 tint : source_color = vec4(0.85,0.86,0.86,1.0);
uniform float strength = 0.12;
varying vec3 pos;
varying vec3 axis;
void vertex() {
	pos = (MODEL_MATRIX * vec4(VERTEX,1.0)).xyz;
	axis = abs(normalize(mat3(MODEL_MATRIX)*NORMAL));
}
float grid(vec2 xy,float size){
	vec2 uv = xy/size;
	vec2 width = max(fwidth(uv),vec2(.00001));
	vec2 edge = abs(fract(uv-.5)-.5)/width;
	vec2 line = (1.-smoothstep(vec2(0.),vec2(.95),edge))*(1.-smoothstep(vec2(.08),vec2(.44),width));
	return max(line.x,line.y);
}
void fragment(){
	vec2 xy = axis.y>.65 ? pos.xz : (axis.z>.65 ? pos.xy : pos.zy);
	float g = grid(xy,2.)*.70 + grid(xy,10.)*.65;
	float ao = .90 + .10*smoothstep(0.,3.,pos.y);
	ALBEDO = tint.rgb * (1.0-g*strength) * mix(ao,1.,axis.y);
}
