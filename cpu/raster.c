// Small, freestanding CPU renderer. The only browser output is the RGBA frame.
// Scene coordinates use Godot's Y-up convention and clockwise mesh winding.
typedef unsigned int U;
typedef unsigned short H;
typedef struct { float x,y,z; } V;
typedef struct { U a,b,c,rgb; V normal; } Face;
typedef struct { int first,n,face,count; V mid,half; float radius; U avg; } Mesh;
typedef struct { int mesh,flags,moving; U color; V axis[3],p,size,mid; float r; } Obj;
// Screen coordinates cover the full view. Each worker stores just its own
// rows, including for a portrait or a 2560 x 1440 frame.
enum { MAXEDGE=2560, PIX=1280*1024, MAXOBJ=24000, SH=1536,
       MESH_LIMIT=768, VERTEX_LIMIT=360000, FACE_LIMIT=480000,
       PROP=1, GRID=2, BREAK=4, EFFECT=8, WINDOW=16, MOVING=32768 };
#define LIGHT_X (-0.64f)
#define LIGHT_Z 0.49f
#define NEAR 0.085f
#define MAXV 8192
#define API __attribute__((visibility("default")))
#define abs __builtin_fabsf
#define sqrt __builtin_sqrtf
#define min __builtin_fminf
#define max __builtin_fmaxf
#define floor __builtin_floorf
#define ceil __builtin_ceilf
static V points[VERTEX_LIMIT], camera[MAXV], projected[MAXV];
static Face faces[FACE_LIMIT];
static Mesh meshes[MESH_LIMIT];
static Obj items[MAXOBJ];
static int nv,nf,nitems,drawn;
static float stage[65536];
static float depth[PIX], shade[SH*SH], sx=1e8f,sz;
static U color[PIX];
// Once the camera stops, keep the street depth and raw surface data
// separate from the moving building. history is either the latest lit
// background (sample 0) or the static subpixel accumulator (samples 1..5).
static float streetDepth[PIX];
static H streetOwner[PIX];
static U streetInk[PIX],dependency[PIX];
static int cached,cacheTris;
static U history[PIX];
static float cx,cy;
static H owner[PIX];
static int W,B,firstRow,pastRow;
static int shadowLeft,shadowTop,shadowRight,shadowBottom,refresh;
static V eye,forward,right,up;
static float focal,tw,th;
static inline V v(float x,float y,float z){return (V){x,y,z};}
static inline V add(V a,V b){return v(a.x+b.x,a.y+b.y,a.z+b.z);}
static inline V sub(V a,V b){return v(a.x-b.x,a.y-b.y,a.z-b.z);}
static inline V mul(V a,float s){return v(a.x*s,a.y*s,a.z*s);}
static inline float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static inline V cross(V a,V b){return v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);}
static inline V transform(Obj *o,V a){
    return add(o->p,add(mul(o->axis[0],a.x),add(mul(o->axis[1],a.y),mul(o->axis[2],a.z))));
}
static inline V view(V a){V d=sub(a,eye);return v(dot(d,right),-dot(d,up),dot(d,forward));}
static inline U rgb(int r,int g,int b){return r|(g<<8)|(b<<16);}
static inline U tint(U c,int k){
    return (((c&0xff00ff)*k>>8)&0xff00ff)|(((c&0xff00)*k>>8)&0xff00);
}
static inline float repeat(float x){return x-floor(x);}
static inline int edge(float x){return abs(x-floor(x+.5f))<.011f;}
static inline U lerp(U a,U b,int k){
    U rg=(((a&0xff00ff)*(256-k)+(b&0xff00ff)*k)>>8)&0xff00ff;
    return rg|((((a&0xff00)*(256-k)+(b&0xff00)*k)>>8)&0xff00);
}

#include "surface.h"
API float *input(void){return stage;}
API U *pixels(void){return color;}
API float *distances(void){return depth;}
API int pick(void){return owner[(B/2-firstRow)*W+W/2]-1;}
API int tris(void){return drawn;}
API void dirty(void){refresh=1;}
// Orthographic sun projection. A moving or disappearing piece changes only
// its old and new footprint, including any previously hidden surface below.
static inline void markShadow(Obj *o){
    if(o->mesh<0||(o->flags&EFFECT)||sx==1e8f)return;
    float x=(o->mid.x-sx-LIGHT_X*o->mid.y)*8+SH/2;
    float y=(o->mid.z-sz-LIGHT_Z*o->mid.y)*8+SH/2;
    float r=o->r*1.4f*8+2;
    if(x+r<0||x-r>=SH||y+r<0||y-r>=SH)return;
    shadowLeft=max(0,min(shadowLeft,x-r));
    shadowTop=max(0,min(shadowTop,y-r));
    shadowRight=min(SH,max(shadowRight,x+r));
    shadowBottom=min(SH,max(shadowBottom,y+r));
}
API int geometry(int key,int n,int f){
    if(!key)buildSky();
    if(key>=MESH_LIMIT||nv+n>VERTEX_LIMIT||nf+f>FACE_LIMIT||n>MAXV||3*n+4*f>65536)return 0;
    Mesh *m=meshes+key;
    m->first=nv;m->face=nf;m->n=n;m->count=f;
    V lo=v(1e8f,1e8f,1e8f),hi=mul(lo,-1);
    float *s=stage;
    for(int j=0;j<n;j++,s+=3){
        V p=points[nv++]=v(s[0],s[1],s[2]);
        lo=v(min(lo.x,p.x),min(lo.y,p.y),min(lo.z,p.z));
        hi=v(max(hi.x,p.x),max(hi.y,p.y),max(hi.z,p.z));
    }
    m->mid=mul(add(lo,hi),.5f);
    m->half=mul(sub(hi,lo),.5f);
    m->radius=sqrt(dot(m->half,m->half));
    int r=0,g=0,b=0;
    for(int j=0;j<f;j++,s+=4){
        Face *q=faces+nf++;
        q->a=s[0];q->b=s[1];q->c=s[2];q->rgb=s[3];
        if(q->a>=n||q->b>=n||q->c>=n)return 0;
        V *t=points+m->first;
        V a=t[q->a],normal=cross(sub(t[q->c],a),sub(t[q->b],a));
        q->normal=mul(normal,1/max(1e-10f,sqrt(dot(normal,normal))));
        r+=q->rgb&255;g+=(q->rgb>>8)&255;b+=q->rgb>>16;
    }
    m->avg=rgb(r/f,g/f,b/f);
    return 1;
}
static int place(int id,int mesh,int flags,U c,const float *matrix){
    if(id<0||id>=MAXOBJ||mesh>=MESH_LIMIT)return 0;
    while(nitems<=id)items[nitems++].mesh=-1;
    Obj *o=items+id;
    int moving=flags&(MOVING|EFFECT);
    if(!moving||(o->mesh>=0&&!o->moving)){cached=0;rebuildContacts=1;}
    o->moving=moving;
    flags&=~MOVING;
    markShadow(o);
    o->mesh=mesh;o->flags=flags;o->color=c;
    for(int k=0;k<3;k++)o->axis[k]=mul(v(matrix[k],matrix[k+3],matrix[k+6]),matrix[12+k]);
    o->p=v(matrix[9],matrix[10],matrix[11]);
    o->mid=transform(o,meshes[mesh].mid);
    o->size=v(matrix[12],matrix[13],matrix[14]);
    if(!mesh&&flags==GRID&&o->size.y>10&&o->size.x>6&&o->size.z>6&&o->axis[1].y>.998f*o->size.y){
        int type=1+hash8((int)o->mid.x,(int)o->mid.z)%7;
        o->flags|=FACADE|(type<<6);
    }
    o->r=mesh?meshes[mesh].radius:.5f*sqrt(dot(o->size,o->size));
    markShadow(o);
    return 1;
}
static void hide(int id){
    if(id<0||id>=nitems)return;
    if(!items[id].moving){cached=0;rebuildContacts=1;}
    markShadow(items+id);
    items[id].mesh=-1;
}

// One bulk copy per worker for an entire frame of moving parts. Keep
// intermediate edits in order: old positions also affect the shadow bounds.
API int apply(int n){
    if(n<0||n>65536||n%19)return 0;
    for(int j=0;j<n;j+=19){
        const float *s=stage+j;
        if(s[1]<0)hide(s[0]);
        else if(!place(s[0],s[1],s[2],s[3],s+4))return 0;
    }
    return 1;
}

// The same scan converter writes orthographic sun depths or 1/z and flat colors.
// Specialization lets the color pass skip any per-pixel shadow or light work
// until we know which surface is actually visible.
static inline __attribute__((always_inline)) void raster(V a,V b,V c,U ink,H id,int light,int leaf){
    float area=(b.x-a.x)*(c.y-a.y)-(c.x-a.x)*(b.y-a.y);
    if((leaf?abs(area):area)<=.00001f)return;
    // Two facets of a single leaf meet along the diagonal midrib.
    // Reciprocal-depth interpolation pins the cutout to both faces.
    float ux=0,uy=0,vx=0,vy=0;
    float ox=a.x-.5f,oy=a.y-.5f;
    int mip=0;
    if(leaf){
        float u=255*(light?1:b.z)/area,v=255*(light?1:c.z)/area;
        float bx=b.x-a.x,by=b.y-a.y,cx=c.x-a.x,cy=c.y-a.y;
        ux=cy*u-(leaf==1?by*v:0);
        uy=-cx*u+(leaf==1?bx*v:0);
        vx=(leaf==2?cy*u:0)-by*v;
        vy=-(leaf==2?cx*u:0)+bx*v;
        float span=abs(area);
        mip=(span<32000)+(span<8000)+(span<1850);
    }
    int w=light?SH:W, top=light?shadowTop:firstRow, h=light?shadowBottom:pastRow;
    int left=light?shadowLeft:0, right=light?shadowRight:W;
    if(a.y>b.y){V t=a;a=b;b=t;area=-area;}
    if(b.y>c.y){V t=b;b=c;c=t;area=-area;}
    if(a.y>b.y){V t=a;a=b;b=t;area=-area;}
    if(a.y>=h||c.y<=top||(a.x>=right&&b.x>=right&&c.x>=right)||
        (a.x<=left&&b.x<=left&&c.x<=left))return;
    int y0=(int)ceil(a.y-.5f),y1=(int)ceil(c.y-.5f);
    if(y0<top)y0=top;
    if(y1>h)y1=h;
    if(y1<=y0)return;
    float dx=((b.z-a.z)*(c.y-a.y)-(c.z-a.z)*(b.y-a.y))/area;
    float dy=((b.x-a.x)*(c.z-a.z)-(c.x-a.x)*(b.z-a.z))/area;
    float ab=(b.x-a.x)/(b.y-a.y),bc=(c.x-b.x)/(c.y-b.y),ac=(c.x-a.x)/(c.y-a.y);
    for(int y=y0;y<y1;y++){
        float py=y+.5f;
        float u=a.x+(py-a.y)*ac;
        float r=py<b.y?a.x+(py-a.y)*ab:b.x+(py-b.y)*bc;
        int l=(int)ceil(u-.5f),q=(int)ceil(r-.5f);
        int x0=l<q?l:q,x1=l>q?l:q;
        if(x0<left)x0=left;
        if(x1>right)x1=right;
        if(x0>=x1)continue;
        float z=a.z+(py-a.y)*dy+(x0+.5f-a.x)*dx;
        const int start=(light?y:y-firstRow)*w;
        for(int i=start+x0,end=start+x1;i<end;i++,z+=dx){
            if(leaf){
                if(light?z<=shade[i]:z<=depth[i])continue;
                float px=i-start-ox,py=y-oy;
                float w=light?1:1/z;
                float u=(ux*px+uy*py)*w, t=(vx*px+vy*py)*w;
                U texel=tile(LEAVES,u+((ink&1)<<8),t+((ink&2)<<7),mip);
                if((texel>>24)<(light?134:109))continue;
                if(light){shade[i]=z;continue;}
                depth[i]=z;
                color[i]=tint(texel,(ink>>8)&255)|(ink&0xff000000);
                owner[i]=id;
            }else if(light){if(z>shade[i])shade[i]=z;}
            else if(z>depth[i]){depth[i]=z;color[i]=ink;owner[i]=id;}
        }
    }
}
#include "canopy.h"

static void shadows(void){
    refresh=0;
    contactMap();
    if(shadowRight<=shadowLeft||shadowBottom<=shadowTop)return;
    for(int y=shadowTop;y<shadowBottom;y++){
        for(int x=shadowLeft;x<shadowRight;x++)shade[y*SH+x]=-10000;
    }
    for(int j=0;j<nitems;j++){
        Obj *o=items+j;
        if(o->mesh<0||(o->flags&EFFECT)||(o->flags>>10)==SPRAY)continue;
        // Twig tips are below one texel in the coarse dynamic depth map.
        if((o->flags>>10)==FOLIAGE&&o->p.y>2)continue;
        float a=(o->mid.x-sx-LIGHT_X*o->mid.y)*8+SH/2;
        float b=(o->mid.z-sz-LIGHT_Z*o->mid.y)*8+SH/2;
        float r=1.4f*o->r*8;
        if(a+r<shadowLeft||a-r>=shadowRight||b+r<shadowTop||b-r>=shadowBottom)continue;
        Mesh *m=meshes+o->mesh;
        for(int i=0;i<m->n;i++){
            V p=transform(o,points[m->first+i]);
            projected[i]=v(SH/2+(p.x-sx-LIGHT_X*p.y)*8,SH/2+(p.z-sz-LIGHT_Z*p.y)*8,p.y);
        }
        for(int i=0;i<m->count;i++){
            Face *f=faces+m->face+i;
            raster(projected[f->a],projected[f->b],projected[f->c],0,0,1,0);
        }
    }
    shadowLeft=shadowTop=SH;
    shadowRight=shadowBottom=0;
}
static inline V project(V a){
    float z=1/a.z;
    return v(cx+a.x*focal*z,cy+a.y*focal*z,z);
}
static void clip(V a,V b,V c,U ink,H id){
    V t[4],p=c;int k=0;
    for(int j=0;j<3;j++){
        V q=j==0?a:(j==1?b:c);
        if((q.z>=NEAR)!=(p.z>=NEAR))t[k++]=project(add(p,mul(sub(q,p),(NEAR-p.z)/(q.z-p.z))));
        if(q.z>=NEAR)t[k++]=project(q);
        p=q;
    }
    for(int j=2;j<k;j++)raster(t[0],t[j-1],t[j],ink,id,0,0);
}
static void draw(Obj *o,int j,int proxy){
    Mesh *m=meshes+o->mesh;
    U base=o->color;
    V half=m->half;
    if(proxy){base=m->avg;m=meshes;}
    // Transform a mesh only once per camera basis, in local coordinates.
    V origin=view(o->p),basis[3];
    for(int i=0;i<3;i++){
        V b=o->axis[i];
        basis[i]=v(dot(b,right),-dot(b,up),dot(b,forward));
    }
    for(int i=0;i<m->n;i++){
        V p=points[m->first+i];
        if(proxy)p=add(meshes[o->mesh].mid,v(2*half.x*p.x,2*half.y*p.y,2*half.z*p.z));
        V a=camera[i]=add(origin,add(mul(basis[0],p.x),add(mul(basis[1],p.y),mul(basis[2],p.z))));
        if(a.z>=NEAR)projected[i]=project(a);
    }
    V light=v(LIGHT_X,1,LIGHT_Z);
    V sun=v(dot(light,o->axis[0])/o->size.x,dot(light,o->axis[1])/o->size.y,dot(light,o->axis[2])/o->size.z);
    drawn+=m->count;
    for(int i=0;i<m->count;i++){
        Face *f=faces+m->face+i;
        V a=camera[f->a],b=camera[f->b],c=camera[f->c];
        if(a.z<NEAR&&b.z<NEAR&&c.z<NEAR)continue;
        int front=a.z>=NEAR&&b.z>=NEAR&&c.z>=NEAR;
        if(front){
            float ay=projected[f->a].y,by=projected[f->b].y,cy=projected[f->c].y;
            if((ay<=firstRow&&by<=firstRow&&cy<=firstRow)||
               (ay>=pastRow&&by>=pastRow&&cy>=pastRow))continue;
        }
        if((o->flags>>10)==SPRAY){
            if(front){
                U exposure=(U)(abs(dot(sun,f->normal))*197);
                raster(projected[f->a],projected[f->b],projected[f->c],f->rgb|(exposure<<24),j+1,0,1+(i&1));
            }
            continue;
        }
        V n=f->normal;
        float ny=o->axis[0].y*n.x/o->size.x+o->axis[1].y*n.y/o->size.y+o->axis[2].y*n.z/o->size.z;
        U ink=faceColor(base?base:f->rgb,ny,dot(sun,n));
        // Top byte holds the face axis (for grid projection) and sky contribution.
        int axis=abs(ny)>.64f?1:(abs(o->axis[0].x*n.x/o->size.x+o->axis[2].x*n.z/o->size.z)>.65f?2:3);
        ink|=(U)axis<<24;
        if(!front)clip(a,b,c,ink,j+1);
        else raster(projected[f->a],projected[f->b],projected[f->c],ink,j+1,0,0);
    }
}

#include "reflection.h"

// Reconstruct position just once per visible pixel, independent of overdraw.
static void resolve(void){
    const float lod=focal/74;
    for(int y=firstRow;y<pastRow;y++){
        V row=add(forward,mul(up,(cy-y-.5f)/focal));
        for(int x=0;x<W;x++){
            int i=(y-firstRow)*W+x;
            int background=cached&&owner[i]==streetOwner[i];
            if(background&&history[i]){color[i]=history[i];continue;}
            U region=0;
            V ray=add(row,mul(right,(x+.5f-cx)/focal));
            if(!owner[i]){
                color[i]=skyColor(ray)|0xff000000;
                if(background){history[i]=color[i];dependency[i]=0;}
                continue;
            }
            float d=1/depth[i];
            V p=add(eye,mul(ray,d));
            U c=color[i]&0xffffff;
            Obj *o=items+owner[i]-1;
            int axis=color[i]>>24,flags=o->flags;
            int mip=(d>lod)+(d>lod*2)+(d>lod*4);
            if((flags&FACADE)&&axis!=1)c=facadeColor(c,o,axis,p,mip);
            else if(d<82&&flags&&(flags>>10)!=SPRAY)c=finishSurface(c,o,axis,flags,p,ray,d,mip);
            if(d<90&&(flags>>10)!=EMISSIVE){
                float u=(p.x-sx-LIGHT_X*p.y)*8+SH/2-.5f;
                float z=(p.z-sz-LIGHT_Z*p.y)*8+SH/2-.5f;
                if(u>0&&z>0&&u<SH-1&&z<SH-1){
                    if(background)region=1+((int)z>>5)*48+((int)u>>5);
                    int a=(int)z*SH+(int)u;
                    float ht=p.y+(axis==1?.16f:.31f), fx=u-(int)u,fy=z-(int)z;
                    float near=(shade[a]>ht)*(1-fx)+(shade[a+1]>ht)*fx;
                    float far=(shade[a+SH]>ht)*(1-fx)+(shade[a+SH+1]>ht)*fx;
                    float k=(near+(far-near)*fy)*min(1,(90-d)*.035f);
                    int leaf=(flags>>10)==SPRAY;
                    float cover=0;
                    if(p.y>=-.25f&&p.y<14&&k<.999f){
                        cover=foliageShadow(p.x-LIGHT_X*p.y,p.y,p.z-LIGHT_Z*p.y,leaf);
                    }
                    if(leaf)c=leafLight(c,ray,axis*(1.f/255),cover,k);
                    else c=lerp(c,tint(c,153)+rgb(3,10,21),max(k,cover)*256);
                }
                if((flags&BREAK)&&d<36){
                    float u=axis==2?p.z:p.x,t=axis==1?p.z:p.y;
                    int k=(int)min(256,(36-d)*18);
                    int band=(flags&PROP)?
                        (axis!=1&&abs(t-o->mid.y)<min(.092f,meshes[o->mesh].half.y*.22f)):
                        repeat((t-.84f)*.39f)<.065f;
                    U paint=repeat((u-t)*2.6f)>.58f?rgb(50,55,52):rgb(255,183,53);
                    c=lerp(c,band?paint:rgb(255,175,60),band?k:k/(flags&WINDOW?24:9));
                }
            }
            if(d>33)c=lerp(c,rgb(202,215,229),min(228,256*(d-33)/(d+171)));
            color[i]=c|0xff000000;
            if(background){
                // Ground contacts can change independently of the sun map.
                if(axis==1&&p.y<.28f&&p.y>-.15f&&d<82){
                    float x=(p.x-372)*4,z=(p.z+320)*4;
                    if(x>=0&&z>=0&&x<511&&z<511)
                        region|=(1+((int)z>>3)*64+((int)x>>3))<<16;
                }
                dependency[i]=region;
                history[i]=color[i];
            }
        }
    }
}
// Long branches can overlap several worker strips by their bounding sphere
// alone. Test the actual box against both sloping frustum planes.
static inline float extent(Obj *o,V normal){
    V h=meshes[o->mesh].half;
    return abs(dot(normal,o->axis[0]))*h.x+abs(dot(normal,o->axis[1]))*h.y+
           abs(dot(normal,o->axis[2]))*h.z+.002f;
}
API int render(int width,int height,float x,float y,float z,float sa,float ca,float sp,float cp,float tanY,int first,int past,int sample){
    if(width>MAXEDGE||height>MAXEDGE||width<1||height<1||first<0||past>height||
       past<=first||width*(past-first)>PIX)return 0;
    int reuse=sample==0&&width==W&&height==B&&first==firstRow&&past==pastRow&&
        x==eye.x&&y==eye.y&&z==eye.z&&sa==-right.z&&ca==right.x&&sp==forward.y&&tanY==th;
    if(!reuse)cached=0;
    firstRow=first;pastRow=past;
    W=width;B=height;eye=v(x,y,z);
    static const float dx[]={0,0,.15f,-.15f,.38f,-.38f},dy[]={0,0,.38f,-.38f,-.15f,.15f};
    cx=W*.5f+dx[sample];cy=B*.5f+dy[sample];
    forward=v(-sa*cp,sp,-ca*cp);right=v(ca,0,-sa);up=v(sa*sp,cp,ca*sp);
    focal=B*.5f/tanY;th=tanY;tw=tanY*W/B;
    if(max(abs(x-sx),abs(z-sz))>27){
        sx=x;sz=z;
        shadowLeft=shadowTop=0;
        shadowRight=shadowBottom=SH;
        refresh=1;
    }
    int length=W*(past-first);
    if(reuse&&!cached)__builtin_memset(history,0,length*sizeof(U));
    if(refresh){
        // Each cached pixel remembers the sun and contact tiles it sampled.
        // Invalidate invisible pixels too: debris can uncover them later.
        int l=shadowLeft-1,t=shadowTop-1,r=shadowRight,b=shadowBottom;
        shadows();
        if(cached){
            unsigned char stale[1+48*48]={0};
            for(int z=0;z<48;z++)for(int x=0;x<48;x++){
                stale[1+z*48+x]=32*x<r&&32*(x+1)>l&&32*z<b&&32*(z+1)>t;
            }
            for(int i=0;i<length;i++){
                U dep=dependency[i];
                if(stale[dep&65535]|changedContact[dep>>16])history[i]=0;
            }
        }
    }
    float k0=(first-cy)/focal,k1=(past-cy)/focal;
    V lo=add(up,mul(forward,k0)),hi=add(up,mul(forward,k1));
    float rw=sqrt(1+tw*tw),r0=sqrt(1+k0*k0),r1=sqrt(1+k1*k1);
    if(cached){
        __builtin_memcpy(depth,streetDepth,length*sizeof(float));
        __builtin_memcpy(owner,streetOwner,length*sizeof(H));
        __builtin_memcpy(color,streetInk,length*sizeof(U));
    }else{
        __builtin_memset(depth,0,length*sizeof(float));
        __builtin_memset(owner,0,length*sizeof(H));
    }
    // Visit the closest shoots first. Their opaque pixels can reject
    // hidden leaves before reading a texel. The scene uses the same depth.
    static H next[MAXOBJ];
    H bins[64]={0};
    drawn=cached?cacheTris:0;
    static H active[MAXOBJ];
    // Draw fixed parts of the annex after the leaves, as in the original
    // view. Detached parts keep their own material and bypass the street cache.
    int fixed=0,moving=MAXOBJ;
    for(int j=0;j<nitems;j++){
        Obj *o=items+j;
        if(o->mesh<0)continue;
        int dynamic=o->moving;
        if(cached&&!dynamic)continue;
        V p=view(o->mid);
        if(p.z+o->r<NEAR || abs(p.x)>tw*p.z+o->r*rw ||
           p.y<k0*p.z-o->r*r0 || p.y>k1*p.z+o->r*r1)continue;
        if(o->mesh&&(p.y<k0*p.z-extent(o,lo)||p.y>k1*p.z+extent(o,hi)))continue;
        if(dynamic){active[--moving]=j;continue;}
        if(o->flags&HERO){active[fixed++]=j;continue;}
        float d2=dot(p,p);
        if((o->flags>>10)==SPRAY){
            int bin=(int)min(63,max(0,p.z*2));
            next[j]=bins[bin];bins[bin]=j+1;
            continue;
        }
        if((o->flags>>10)==FOLIAGE&&o->p.y>2&&d2>21*21)continue;
        int proxy=0;
        if(o->flags&PROP){
            if(d2>155*155||(o->r<1&&d2>79*79))continue;
            proxy=o->mesh&&d2>54*54;
        }
        draw(o,j,proxy);
    }
    for(int b=0;b<64;b++){
        for(int id=bins[b];id;id=next[id-1])draw(items+id-1,id-1,0);
    }
    for(int i=0;i<fixed;i++)draw(items+active[i],active[i],0);
    if(reuse&&!cached){
        __builtin_memcpy(streetDepth,depth,length*sizeof(float));
        __builtin_memcpy(streetOwner,owner,length*sizeof(H));
        __builtin_memcpy(streetInk,color,length*sizeof(U));
        cacheTris=drawn;cached=1;
    }
    for(int i=MAXOBJ-1;i>=moving;i--)draw(items+active[i],active[i],0);
    resolve();
    if(sample==1){
        for(int i=0;i<W*(past-first);i++)history[i]=color[i];
    }else if(sample>1){
        int k=256/sample;
        for(int i=0;i<W*(past-first);i++)
            history[i]=color[i]=lerp(history[i],color[i],k)|0xff000000;
    }
    return 1;
}
