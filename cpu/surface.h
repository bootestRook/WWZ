// Daylight and architectural surfaces for the CPU rasterizer. No external images.
// The upper hemisphere maps onto a disk. Build it once so glass and sky can
// sample the same clouds, including when the player turns or looks up.
enum { SKY=1024, FACADE=32 };
static U dome[SKY][SKY];
static inline float unit(float x){return min(1,max(0,x));}
static inline int hash8(U x,U y){
    U z=x*0x5cafaacbU+y*0xcaf31245U;
    z=(z^(z>>16))*0x7feb352dU;
    return z>>24;
}
static void buildSky(void){
    if(dome[0][0])return;
    for(int size=64;size>=2;size/=2){
        float inv=1.f/size;
        for(int y=0;y<SKY;y++){
            int v=y/size;
            float fy=(y-v*size)*inv;
            fy*=fy*(3-2*fy);
            for(int x=0;x<SKY;x+=size){
                int u=x/size;
                float l=hash8(u,v)*(1-fy)+hash8(u,v+1)*fy;
                float r=hash8(u+1,v)*(1-fy)+hash8(u+1,v+1)*fy;
                for(int k=0;k<size;k++){
                    float fx=k*inv;
                    dome[y][x+k]+=(l+(r-l)*fx*fx*(3-2*fx))*(size+5);
                }
            }
        }
    }
    for(int y=0;y<SKY;y++)for(int x=0;x<SKY;x++){
        float a=(x-SKY/2)*(2.f/SKY),b=(y-SKY/2)*(2.f/SKY);
        float r2=a*a+b*b,h=unit((1-r2)/(1+r2));
        float gradient=unit(h*1.03f);
        U sky=lerp(rgb(237,239,233),rgb(40,112,191),256*(2-gradient)*gradient);
        // Turbulent edges with a slight warm rim facing the sun.
        float density=dome[y][x]/156.f;
        float cloud=unit((density-134)*.032f);
        float billow=unit((density-148)*.019f);
        int light=(int)(billow*28);
        U vapour=rgb(255-light,252-light,241-light/2);
        sky=lerp(sky,vapour,cloud*unit(h*4)*230);
        // Same sun direction as the shadow map. Make the bright part of
        // the sky visible through tiny openings between the leaves.
        float toward=unit((2*(a*LIGHT_X+b*LIGHT_Z)/(1+r2)+h)*.77648f);
        float haze=unit(1-(1-toward)*13);
        float disc=unit(1-(1-toward)*680);
        sky=lerp(sky,rgb(255,242,190),haze*haze*131);
        dome[y][x]=lerp(sky,rgb(255,253,232),disc*disc*256);
    }
}
static inline U skyColor(V ray){
    float s=(SKY/2-2)/(sqrt(dot(ray,ray))+max(0,ray.y));
    float u=SKY/2+s*ray.x,v=SKY/2+s*ray.z;
    int x=u,y=v,fx=(u-x)*256,fy=(v-y)*256;
    U a=lerp(dome[y][x],dome[y][x+1],fx),b=lerp(dome[y+1][x],dome[y+1][x+1],fx);
    return lerp(a,b,fy);
}

// Each layer holds a 512-square image followed by 256, 128 and 64-square
// versions. Work in texels, not screen pixels, to keep surfaces fixed in space.
enum { STONE=0, BRICK=1, LIME=2, OFFICE=3, BRONZE=4, RIBBON=5, JADE=6, CLAY=7,
       ROOM=8, SHOP=9, LEAVES=10, HERO=512,
       ASPHALT=1,PAVING=2,PAINT=3,METAL=4,EMISSIVE=5,MASONRY=6,RUBBER=7,FOLIAGE=8,SPRAY=9,
       STRIDE=512*512+256*256+128*128+64*64 };
static U surfaces[LEAVES+1][STRIDE];
API U *atlas(void){return surfaces[0];}

static inline U tile(int layer,float u,float v,int mip){
    static const int start[]={0,262144,327680,344064};
    U mask=511>>mip;
    U a=(U)(int)floor(u),b=(U)(int)floor(v);
    return surfaces[layer][start[mip]+(((b>>mip)&mask)<<(9-mip))+((a>>mip)&mask)];
}
static inline U faceColor(U c,float ny,float direct){
    float sun=unit(direct*1.82f);
    int r=(int)(149+31*ny+sun*(135-37*ny));
    int g=(int)(166+24*ny+sun*(103-25*ny));
    int b=(int)(189+15*ny+sun*(52-12*ny));
    return rgb(min(255,((c&255)*r)>>8),min(255,(((c>>8)&255)*g)>>8),
               min(255,(((c>>16)&255)*b)>>8));
}

// A small local occlusion field grounds props, trees and fallen masonry. Rebuild
// it on shadow updates, so the removed floor doesn't darken an empty street.
static unsigned char contacts[512][512],fixedContacts[512][512];
static int rebuildContacts=1;
static void drawContacts(int dynamic){
    for(int k=0;k<nitems;k++){
        Obj *o=items+k;
        if(o->mesh<0||!!o->moving!=dynamic||(o->flags&EFFECT)||(o->flags>>10)==SPRAY||o->p.x<355||o->p.x>514||o->p.z< -360||o->p.z> -180)continue;
        float u,v,h;
        if(!o->mesh){
            h=(abs(o->axis[0].y)+abs(o->axis[1].y)+abs(o->axis[2].y))*.5f;
            if(h<.095f||o->p.y-h>.6f||o->p.y+h<.18f)continue;
            u=(abs(o->axis[0].x)+abs(o->axis[1].x)+abs(o->axis[2].x))*2;
            v=(abs(o->axis[0].z)+abs(o->axis[1].z)+abs(o->axis[2].z))*2;
        }else{
            Mesh *m=meshes+o->mesh;
            if(o->p.y>.5f||m->half.y<.11f)continue;
            h=m->half.y;
            u=h>2?1.1f:(abs(o->axis[0].x)*m->half.x+abs(o->axis[2].x)*m->half.z)*3.65f;
            v=h>2?1.1f:(abs(o->axis[0].z)*m->half.x+abs(o->axis[2].z)*m->half.z)*3.65f;
        }
        float x=(o->p.x-372)*4,z=(o->p.z+320)*4;
        float r=min(16,3+h*2),strength=min(118,54+61*h);
        int x0=max(0,x-u-r),x1=min(512,x+u+r+1);
        int z0=max(0,z-v-r),z1=min(512,z+v+r+1);
        for(int j=z0;j<z1;j++)for(int i=x0;i<x1;i++){
            float dx=max(0,abs(i-x)-u),dz=max(0,abs(j-z)-v);
            float k=1-unit(sqrt(dx*dx+dz*dz)/r);
            contacts[j][i]=max(contacts[j][i],strength*k*k);
        }
    }
}
// Contact intensity is the maximum from all nearby objects. Keep the
// fixed contribution and overlay only the falling pieces on each update.
static unsigned char changedContact[1+64*64];
static void contactMap(void){
    static unsigned char previous[512][512];
    if(rebuildContacts){
        __builtin_memset(contacts,0,sizeof contacts);
        drawContacts(0);
        __builtin_memcpy(fixedContacts,contacts,sizeof contacts);
        rebuildContacts=0;
    }
    __builtin_memcpy(contacts,fixedContacts,sizeof contacts);
    drawContacts(1);
    __builtin_memset(changedContact,0,sizeof changedContact);
    for(int j=0;j<512;j++)for(int i=0;i<512;i+=8){
        unsigned long long a,b;
        __builtin_memcpy(&a,contacts[j]+i,8);
        __builtin_memcpy(&b,previous[j]+i,8);
        if(a==b)continue;
        __builtin_memcpy(previous[j]+i,&a,8);
        // Mark the preceding footprint too. A bilinear tap can straddle a tile.
        int key=1+(j>>3)*64+(i>>3);
        changedContact[key]=1;
        if(i)changedContact[key-1]=1;
        if(j&&!(j&7)){
            changedContact[key-64]=1;
            if(i)changedContact[key-65]=1;
        }
    }
}
static inline int contact(V p){
    float x=(p.x-372)*4,z=(p.z+320)*4;
    if(x<0||z<0||x>=511||z>=511)return 0;
    int i=x,j=z;
    float fx=x-i,fz=z-j;
    float a=contacts[j][i]*(1-fx)+contacts[j][i+1]*fx;
    float b=contacts[j+1][i]*(1-fx)+contacts[j+1][i+1]*fx;
    return (int)(a+(b-a)*fz);
}

static inline U facadeColor(U c,Obj *o,int axis,V p,int mip){
    float w=axis==2?o->size.z:o->size.x;
    float u=axis==2?p.z-o->mid.z:p.x-o->mid.x;
    float h=p.y-o->mid.y+o->size.y*.5f;
    float border=min(w*.5f-abs(u),o->size.y-h);
    if(border<.42f)return tint(c,border<.11f?246:213);
    int type=(o->flags>>6)&7;
    // Match the existing pilasters on the podium and hotel.
    static const float pitch[]={0,2.4f,2.75f,2,2.5f,2.2f,1.65f,3.1f};
    float tx=(u+w*.5f)*128/pitch[type];
    float ty=h*(type==LIME?32:128/3.8f);
    // Rotate the 4x4 set of curtains between groups of complete storeys.
    int level=(int)ty>>9;
    float offset=128*(hash8(level,(int)(o->mid.x+o->mid.z))&3);
    U panel=tile(type,tx+offset,ty,mip);
    int strength=panel>>24;
    // Daylight varies with orientation. Covered windows retain a little sky.
    int light=109+((c>>8)&255)*150/218;
    U ink=tint(panel,min(256,light));
    if(type==OFFICE){
        int block=hash8((int)o->mid.x,(int)o->mid.z);
        U tone=block&1?rgb(44,82,106):rgb(162,154,129);
        ink=lerp(ink,tone,19+((block&2)*7));
    }
    if(strength){
        // Each group of panes catches a different amount of daylight.
        int bay=hash8((int)(tx*.0078125f)+(int)o->mid.x,(int)(ty*.0078125f)+(int)o->mid.z);
        float height=unit(.07f+p.y*.005f);
        int k=(int)(strength*(height*.76f+bay*.00062f));
        ink=lerp(ink,rgb(160,205,242),k);
    }

    return ink;
}

// Fixed views of static geometry, split into three depth ranges.
enum { REF_W=896, REF_H=416, FORE_H=192, REF_LEN=REF_W*(REF_H+2*FORE_H) };
static U street[4][REF_LEN];
static inline U reflectedStreet(int side,float u,float y,float a,float b,V ray,int axis);

// Project a mirrored streetscape outside and a separate recessed plane
// behind each window. Two different depths keep the reflection off the blinds.
static inline U glassColor(U c,Obj *o,int axis,V p,V ray,int mip){
    float width=axis==2?o->size.z:o->size.x;
    float u=axis==2?p.z-o->mid.z:p.x-o->mid.x;
    float t=p.y-o->mid.y,edge=min(width*.5f-abs(u),o->size.y*.5f-abs(t));
    float seam=abs(repeat(u*.86f+.5f)-.5f);
    if(edge<.047f||seam<.014f)return rgb(22,29,34);
    if(edge<.066f||seam<.022f)return lerp(c,rgb(234,227,205),135);
    float across=axis==2?ray.z:ray.x;
    float inv=1/max(.24f,abs(axis==2?ray.x:ray.z));
    float a=across*inv,b=ray.y*inv;
    int seed=hash8((int)(o->mid.x*5+o->mid.z*7),(int)(o->mid.y*4));
    int shop=o->mid.y<2.15f && width>1.6f && o->size.y>1.5f;
    U back=shop?tile(SHOP,(u+a*.57f)*68+(seed&3)*128+64,(t+b*.45f)*82+128+(seed&4)*64,mip)
        :tile(ROOM,(u+a*.42f)*50+(seed&3)*128+64,(t+b*.42f)*52+(seed&12)*32+62,mip);
    float lateral=axis==2?p.z:p.x;
    float slope=axis==2?ray.x:ray.z;
    int side=(axis==2?2:0)+(slope>0);
    float grazing=unit((a*a+b*b)*.29f);
    U reflection;
    if(o->flags&HERO){
        float bend=(repeat(u*.86f+.5f)-.5f)*.008f;
        float drift=(seed-128)*.000075f+bend;
        reflection=reflectedStreet(side,lateral-(axis==2?-265:436),p.y,a+drift,b+drift*.43f,ray,axis);
    }else{
        float rx=lateral+a*32,ry=p.y+b*32;
        int block=hash8((int)floor(rx*.041f),axis);
        float height=13+(block&31);
        if(ry<0)reflection=rgb(78,90,104);
        else if(ry<height)reflection=tile((block&64)?LIME:RIBBON,rx*49,ry*32,min(3,mip+1));
        else reflection=skyColor(ray);
    }
    reflection=lerp(reflection,rgb(62,109,144),42);
    int k=(int)((back>>24)*(shop?.94f:1.17f)+grazing*52);
    U window=lerp(lerp(back,c,30),reflection,k);
    float reveal=unit((.16f-edge)*7.3f);
    // A pale band at a grazing angle and a narrow shadow below the reveal.
    float glint=unit(1-abs(.42f-a*.73f-b*.39f)*6);
    window=lerp(window,rgb(216,239,251),grazing*19+glint*glint*12);
    return tint(window,(int)(255-reveal*77));
}

static inline U finishSurface(U c,Obj *o,int axis,int flags,V p,V ray,float d,int mip){
    int mat=flags>>10;
    if(mat==FOLIAGE){
        if(((c>>8)&255)>(c&255)){
            // Broken sun through the canopy, with much finer detail than
            // the silhouettes. Sample a different slice at each height.
            U pattern=tile(STONE,(p.x+p.z)*52,(p.y-p.z*.31f)*85,0);
            int tone=(pattern>>8)&255;
            return lerp(tint(c,94+(tone*158>>8)),rgb(199,213,98),tone>226?(tone-226)*2:0);
        }
        // Long, broken flakes of plane-tree bark, fixed in world space.
        float u=(axis==2?p.z:p.x)*167+p.y*11;
        int fleck=(tile(STONE,u,p.y*58,mip)>>8)&255;
        U bark=tint(c,136+(fleck*118>>8));
        if(p.y>1.14f&&fleck>218)bark=lerp(bark,rgb(189,174,134),(fleck-218)*2);
        return bark;
    }
    if(mat==EMISSIVE)return lerp(o->color,rgb(255,248,201),58);
    if((flags&WINDOW)&&axis!=1)return glassColor(c,o,axis,p,ray,mip);
    float u=axis==2?p.z:p.x,v=axis==1?p.z:p.y;
    if(mat>=ASPHALT&&mat<=PAINT){
        U sample=tile(STONE,u*64,v*64,mip);
        int value=(sample>>(mat==PAVING?16:8))&255;
        if(mat==ASPHALT){
            // A pair of tyre paths in each lane, with a pale sheared edge.
            float stripe=abs(repeat((v+247.5f)/3.91f+.5f)-.5f);
            float tyre=unit(1-abs(stripe-.245f)*8);
            value-=tyre*21;
            c=lerp(tint(c,value),rgb(156,180,195),(int)(unit((d-7)*.048f)*50));
        }else if(mat==PAINT)c=tint(c,146+(value*107>>8));
        else c=tint(c,39+(value*209>>8));
    }else if(mat==METAL){
        int value=(tile(STONE,u*84,v*84,mip)>>24);
        c=tint(c,value);
        if(!o->mesh){
            float edge=min((axis==2?o->size.z:o->size.x)*.5f-abs(u-(axis==2?o->mid.z:o->mid.x)),
                           o->size.y*.5f-abs(v-o->mid.y));
            if(edge<.021f&&axis!=1)c=lerp(c,rgb(254,240,198),49);
            if(axis==1)c=lerp(c,rgb(174,201,228),33);
            else if((flags&HERO)&&o->size.y>.21f){
                float u=(axis==2?p.z-o->mid.z:p.x-o->mid.x);
                // Vertical glaze catches the changing reflection at a low angle.
                float drift=abs(repeat(u*.5f+ray.x*.37f+ray.z*.18f)-.5f);
                c=lerp(c,rgb(218,240,228),unit(1-drift*6)*21);
                float top=o->mid.y+o->size.y*.5f-p.y;
                c=tint(c,(int)(256-64*unit(1-top*5)));
            }
        }
    }else if(mat==MASONRY){
        int row=(int)floor(v*12.5f);
        float s=repeat(u*4.3f+row*.5f);
        c=tint(c,209+hash8(row,(int)(u*4.3f+row*.5f))/6);
        if(s<.04f||repeat(v*12.5f)<.11f)c=lerp(c,rgb(198,177,142),100);
    }else if(flags&GRID){
        int grain=tile(STONE,u*95,v*95,mip)&255;
        c=tint(c,grain);
        if(flags&HERO){
            if(axis!=1){
                float s=repeat(v/.54f),joint=abs(s-.5f);
                if(joint>.47f)c=joint>.49f?tint(c,171):lerp(c,rgb(255,244,211),54);
                float height=repeat(v/3.8f);
                float ao=unit((height-.68f)*4)+unit((.095f-height)*9);
                c=tint(c,(int)(256-ao*48));
                if(p.y<.8f)c=tint(c,(int)(195+p.y*75));
            }
        }else if(edge(u*.5f)||edge(v*.5f))c=tint(c,239);
    }
    if(axis==1&&p.y<.28f&&p.y>-.15f)c=tint(c,256-contact(p));
    return c;
}
