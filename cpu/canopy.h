// Orthographic sunlight through the five plane trees. Their geometry is
// static, so reuse the main shadow depth buffer once before the first frame.
// The fine canopy field is separate from moving buildings and rubble.
static H canopy[SH*SH];
#define TREE_SCALE 26.f
#define TREE_X 401.f
#define TREE_Z (-289.f)

static inline int treeHeight(int i){
    return shade[i]>0?(int)(shade[i]*16+.5f):0;
}

static void bakeCanopy(void){
    for(int i=0;i<SH*SH;i++)shade[i]=0;
    shadowLeft=shadowTop=0;
    shadowRight=shadowBottom=SH;
    for(int j=0;j<nitems;j++){
        Obj *o=items+j;
        if(o->mesh<0||(o->flags>>10)!=SPRAY)continue;
        Mesh *m=meshes+o->mesh;
        for(int k=0;k<m->n;k++){
            V p=transform(o,points[m->first+k]);
            projected[k]=v((p.x-LIGHT_X*p.y-TREE_X)*TREE_SCALE,
                           (p.z-LIGHT_Z*p.y-TREE_Z)*TREE_SCALE,p.y);
        }
        for(int k=0;k<m->count;k++){
            Face *f=faces+m->face+k;
            raster(projected[f->a],projected[f->b],projected[f->c],f->rgb,0,1,1+(k&1));
        }
    }
    // Keep the sunward leaf height and a footprint filtered over the penumbra.
    for(int y=1;y<SH-1;y++)for(int x=1;x<SH-1;x++){
        int i=y*SH+x;
        int z=treeHeight(i);
        int sum=(z>0)*4;
        for(int k=-1;k<=1;k++){
            int j=i+k*SH;
            sum+=((shade[j-1]>0)+(shade[j+1]>0))*(k==0?2:1);
            if(k)sum+=2*(shade[j]>0);
        }
        canopy[i]=(int)min(z,255)|(sum<<8);
    }
}
static inline float foliageShadow(float x,float y,float z,int leaf){
    float u=(x-TREE_X)*TREE_SCALE-.5f,t=(z-TREE_Z)*TREE_SCALE-.5f;
    if(u<0||t<0||u>=SH-1||t>=SH-1)return 0;
    int i=(int)t*SH+(int)u;
    float fx=u-(int)u,fz=t-(int)t;
    int a=canopy[i],b=canopy[i+1],c=canopy[i+SH],d=canopy[i+SH+1];
    if(!(a|b|c|d))return 0;
    float h=(y+.078f)*16;
    float mask=((a>>8)*(1-fx)+(b>>8)*fx)*(1-fz)+((c>>8)*(1-fx)+(d>>8)*fx)*fz;
    if(y<1.4f)return mask*(.91f/16);
    // Light penetrates a shallow layer of the crown. The branches in
    // the core receive mostly skylight, without darkening the whole tree.
    float falloff=leaf?.094f:.48f;
    float ab=unit(((a&255)-h)*falloff)*(1-fx)+unit(((b&255)-h)*falloff)*fx;
    float cd=unit(((c&255)-h)*falloff)*(1-fx)+unit(((d&255)-h)*falloff)*fx;
    return (ab+(cd-ab)*fz)*(leaf?1:(.48f+mask*(.5f/16)));
}

// The normal changes on either side of the folded blade. Blue skylight
// reaches the shaded interior. Sun through a leaf is warmer on its underside.
static inline U leafLight(U c,V ray,float incidence,float cover,float solid){
    float toward=unit(dot(ray,v(LIGHT_X,1,LIGHT_Z))*.776f/sqrt(dot(ray,ray)));
    float through=toward*toward;
    float open=1-cover*.82f;
    float light=(.26f+.87f*incidence)*open*(1-.92f*solid);
    float scatter=unit((through-.89f)*9);
    float glow=through*light+scatter*scatter*(.11f+.26f*open)*(1-solid);
    int red=(int)((c&255)*(.44f+light*.8f+glow*.82f)+glow*18);
    int green=(int)(((c>>8)&255)*(.55f+light*.58f+glow*.30f)+glow*16);
    int blue=(int)(((c>>16)&255)*(.74f+light*.28f)+11+glow*4);
    return rgb(min(red,253),min(green,251),min(blue,221));
}
