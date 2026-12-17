// The department store is surrounded by four different streets. Cache their
// static elevations once, using the same geometry, materials and leaf masks as
// the main view. Three planes keep nearby crowns and cars moving relative to
// the skyline, without rendering another camera every frame.
static const V normals[4]={{0,0,1},{0,0,-1},{-1,0,0},{1,0,0}};
static const float ranges[4][3]={{4.1f,10,38},{4,13,39},{4,14,30},{3,12,21}};
static const float scales[3]={17,12,5.25f};
static const float vertical[3]={14,12,4};
static inline U streetLayer(int side,int layer,float u,float y,float a,float b){
    float d=ranges[side][layer];
    float x=REF_W*.5f+(u+a*d)*(side&1?1:-1)*scales[layer];
    int h=layer==2?REF_H:FORE_H;
    float v=h-(y+b*d)*vertical[layer];
    x-=.5f;v-=.5f;
    if(x<0||v<0||x>=REF_W-1||v>=h-1)return 0;
    // Filter each plane separately. Empty texels reveal the next layer.
    U *p=street[side]+(layer*FORE_H+(int)v)*REF_W+(int)x;
    U tl=p[0],tr=p[1],bl=p[REF_W],br=p[REF_W+1];
    if(!(tl|tr|bl|br))return 0;
    int fx=(x-(int)x)*256,fy=(v-(int)v)*256;
    U ink=lerp(lerp(tl,tr,fx),lerp(bl,br,fx),fy);
    int top=(tl?256-fx:0)+(tr?fx:0);
    int bot=(bl?256-fx:0)+(br?fx:0);
    U alpha=(top*(256-fy)+bot*fy)*255>>16;
    return ink|(alpha<<24);
}
static inline U reflectedStreet(int side,float u,float y,float a,float b,V ray,int axis){
    U c=0;
    int remaining=256;
    for(int layer=0;layer<3;layer++){
        U sample=streetLayer(side,layer,u,y,a,b);
        if(!sample)continue;
        c+=tint(sample,remaining);
        int coverage=sample>>24;
        if(coverage==255)return c;
        remaining=(remaining*(255-coverage))>>8;
    }
    if(b<0){
        float t=y/max(.001f,-b);
        float cross=u+t*a;
        U paving=tile(STONE,cross*64,t*64,2);
        int lane=side==0&&t>6&&t<21;
        U road=lane?tint(rgb(105,115,124),(paving>>8)&255):tint(rgb(181,173,154),(paving>>16)&255);
        return c+tint(road,remaining);
    }
    if(axis==2)ray.x=-ray.x;else ray.z=-ray.z;
    return c+tint(skyColor(ray),remaining);
}

API void captureStreet(void){
    bakeCanopy();
    W=REF_W;firstRow=0;
    for(int side=0;side<4;side++){
        V n=normals[side],r=v(-n.z,0,n.x);
        V origin=add(v(436,0,-265),mul(n,10.4f));
        for(int layer=0;layer<3;layer++){
            pastRow=layer==2?REF_H:FORE_H;
            float su=scales[layer],sv=vertical[layer];
            for(int i=0;i<W*pastRow;i++){depth[i]=0;owner[i]=0;}
            for(int j=0;j<nitems;j++){
                Obj *o=items+j;
                if(o->mesh<0||(o->flags&(HERO|EFFECT)))continue;
                V rel=sub(o->mid,origin);
                float d=dot(rel,n);
                if(d<.6f||d>136||abs(dot(rel,r))>W*.5f/su+o->r||rel.y<.12f||rel.y>pastRow/sv+o->r)continue;
                float front=d-(o->mesh?0:(side<2?o->size.z:o->size.x)*.5f);
                if(front<.35f||layer!=(front<6.7f?0:front<(side==3?16:21)?1:2))continue;
                Mesh *m=meshes+o->mesh;
                int leaf=(o->flags>>10)==SPRAY;
                for(int k=0;k<m->n;k++){
                    V p=sub(transform(o,points[m->first+k]),origin);
                    projected[k]=v(W*.5f+su*dot(p,r),pastRow-sv*p.y,180-dot(p,n));
                }
                for(int k=0;k<m->count;k++){
                    Face *f=faces+m->face+k;
                    U ink=o->color?o->color:f->rgb;
                    if(leaf)raster(projected[f->a],projected[f->b],projected[f->c],ink,j+1,0,1+(k&1));
                    else raster(projected[f->a],projected[f->b],projected[f->c],ink,j+1,0,0);
                }
            }
            U *out=street[side]+layer*FORE_H*W;
            for(int y=0;y<pastRow;y++)for(int x=0;x<W;x++){
                int i=y*W+x;
                if(!owner[i])continue;
                Obj *o=items+owner[i]-1;
                U c=color[i];
                if(o->flags&FACADE){
                    V p=add(origin,mul(r,(x+.5f-W*.5f)/su));
                    p.y=(pastRow-y-.5f)/sv;
                    c=facadeColor(c,o,side<2?3:2,p,3);
                }
                out[i]=c|0xff000000;
            }
        }
    }
}
