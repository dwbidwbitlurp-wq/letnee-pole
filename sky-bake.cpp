// Offline atmospheric model for «Летнее поле». Rebuild from the project root:
//   mkdir -p .sky-build && cd .sky-build
//   c++ -std=c++17 -O3 -ffp-contract=off -fopenmp ../sky-bake.cpp -o sky-bake
//   c++ -std=c++17 -O3 -ffp-contract=off ../sky-pack.cpp -o sky-pack
//   ./sky-bake 768 24 && ./sky-pack && cp sky-atlas.js ../dist/
// No external textures or dependencies. -fopenmp is optional; the bake can
// run on one thread. GCC 14.2, fixed RNG seeds. The game itself needs no compiler.
//
#include <cstdio>
#include <cstdlib>
#include <cstdint>
#include <vector>
#include <algorithm>
#include <cmath>
#include <ctime>
#include <cstring>
#include <cassert>
#include <random>
#include <string>
#include <array>
using namespace std;
using u32=uint32_t;
using u8=uint8_t;
float mix(float a,float b,float t){return a+(b-a)*t;}
float sat(float x){return min(1.f,max(0.f,x));}
float ss(float x){x=sat(x);return x*x*(3-2*x);}
float smooth(float l,float h,float x){return ss((x-l)/(h-l));}
float sq(float x){return x*x;}
u32 hash32(u32 n){n^=n>>16;n*=0x7feb352dU;n^=n>>15;n*=0x846ca68bU;n^=n>>16;return n;}
float valueHash(int x,int y,int z){return hash32(u32(x)*0x56b1001fu+u32(y)*0xabbc4f45u+u32(z)*0xf3374babu)*(1.f/2147483648.f)-1.f;}
float ns(float x,float y,float z){
 int ix=int(floorf(x)),iy=int(floorf(y)),iz=int(floorf(z));
 float a=x-ix,b=y-iy,c=z-iz;
 a=a*a*(3-2*a);b=b*b*(3-2*b);c=c*c*(3-2*c);
 float n0=mix(mix(valueHash(ix,iy,iz),valueHash(ix+1,iy,iz),a),mix(valueHash(ix,iy+1,iz),valueHash(ix+1,iy+1,iz),a),b);
 float n1=mix(mix(valueHash(ix,iy,iz+1),valueHash(ix+1,iy,iz+1),a),mix(valueHash(ix,iy+1,iz+1),valueHash(ix+1,iy+1,iz+1),a),b);
 return mix(n0,n1,c);
}
struct Rnd {
 mt19937 gen;
 Rnd(unsigned seed):gen(seed){}
 float operator()(){return gen()*(1.f/4294967296.f);}
 float operator()(float lo,float hi){return lo+(hi-lo)*(*this)();}
} rnd(82907);
struct Puff{
 float cx,cy,cz,ix,iy,iz,scale;
};
struct Cloud{
 float x,z,r,h,heading,ex,ez,dx,dz,b,bound;
 float shear=0;
 vector<Puff> puffs;
 void Init(float X,float Z,float R,float H,float az,float ratio,float baseSlope=0.f){
   x=X;z=Z;r=R;h=H;heading=az;ex=cosf(az);ez=sinf(az);
   b=40+baseSlope+rnd(-14.f,14.f);
   dx=rnd(-.07f,.07f);dz=rnd(-.07f,.07f);
   auto puff=[&](float xx,float zz,float rr,float hh,float alt=0.f){
      float a=xx*r,bz=zz*r*ratio, rx=rr*r,rz=rr*r*ratio*rnd(.85f,1.3f);
      hh*=h; float cy=b+alt*h+hh*.30f;
      float ry=hh*.70f;
      puffs.push_back({a,cy,bz,1.f/rx,1.f/ry,1.f/rz,min(rx,min(ry,rz))});
   };
   // Draw explicitly before a function call: C++ does not specify the
   // order of evaluating independent arguments on all compilers.
   float baseH=rnd(.8,1.0),baseR=rnd(.42,.64);
   float baseZ=rnd(-.17,.17),baseX=rnd(-.20,.20);
   puff(baseX,baseZ,baseR,baseH);
   int n=10+int(rnd(2,7));
   for(int i=0;i<n;++i){
      float t=i*2.39996323f+rnd(-.41f,.41f);
      float rad=rnd(.25,.91);
      float rr=rnd(.23,.48)*(1.12-.33*rad);
      float xx=cosf(t)*rad,zz=sinf(t)*rad;
      float hh=(1.03f-rad*.56f)*rnd(.64,1.2);
      puff(xx,zz,rr,hh);
      if(rnd()<.77){
          float rise=hh*rnd(.15,.43),height=hh*rnd(.31,.77),radius=rr*rnd(.3,.72);
          float oz=zz+rnd(-.25,.25),ox=xx+rnd(-.21,.21);
          puff(ox,oz,radius,height,rise);
      }
   }
   for(int i=0;i<15;++i){
       float t=rnd(0,6.283), rad=rnd(.75,1.28);
       float rise=rnd(-.02,.08),height=rnd(.08,.33),radius=rnd(.09,.24);
       puff(cosf(t)*rad,sinf(t)*rad,radius,height,rise);
   }
   bound=1.6f*r+80;
 }
 float eval(float X,float Y,float Z,float humidity,float warp0,float warp1,float warp2,float erosion){
   // X,Z centered in the cloud. The well mixed condensation layer below each puff flattens its underside.
   float base=b+humidity*38+dx*X+dz*Z+.34*warp1;
   if(Y<base-24 || Y>b+1.4*h+110) return 0.f;
   if(shear!=0)X+=shear*Z*(1-smooth(-.15f*r,.91f*r,X));
   float x0=ex*X+ez*Z, z0=-ez*X+ex*Z;
   float scale=min(1.f,r*(1.f/320));
   x0+=warp0*scale; z0+=warp2*scale;
   float yy=Y+warp1*scale;
   float f=-1e9;
   for(auto &p:puffs) {
      float rr=sq((x0-p.cx)*p.ix)+sq((yy-p.cy)*p.iy)+sq((z0-p.cz)*p.iz);
      if(rr>4.5f) continue;
      float d=(1-sqrtf(rr))*p.scale;
      // soft union with a short join radius
      float k=min(16.f,p.scale*.52f);
      float add=max(0.f,k-fabsf(d-f));
      f=max(f,d)+.25f*add*add/k;
   }
   if(f< -86) return 0.f;
   f+=erosion*scale;
   float smoothD=smooth(-26.f,69.f,f);
   float cutoff=smooth(-22.f,31.f,Y-base+erosion*.24f);
   return smoothD*cutoff;
 }
};
vector<Cloud> clouds;
constexpr float L=9600, low=1120, high=1740;
int N=768,H=24;
float wrap(float a){return a-L*roundf(a/L);}
float norm(float a){return a-L*floorf(a/L);}
void spawn(){
 auto make=[&](float x,float z,float r,float h,float theta=0,float ratio=.75,float offset=0.f){
   Cloud c;
   c.Init(x,z,r,h,theta,ratio,offset);clouds.push_back(c);
 };
 // Seed partly cloudy conditions at the opening panorama. The scattered edge formations
 // clear the direct line to the sun, leaving lit broadleaf branches against a transparent sky.
 make(-430,-4170,468,404,-.21,1.26,-6);
 make(592,-4280,253,272,-.16,.88,37);
 make(117,-3450,61,83,.7,.84,0);
 make(172,-3060,99,124,.4,.82,13);
 make(-402,-2090,255,339,-.20,1.20,40);
 make(1870,-2550,968,453,-.28,.97,12);
 clouds.back().shear=.83f;clouds.back().bound*=1.73;
 make(4205,-5490,724,319,.27,.87,0);
 make(3480,-6310,626,270,.87,.84,22);
 make(-4570,-5510,291,190,.43,.63,36);
 make(-2040,-4430,55,72,.25,.78,15);
 make(-1260,-6350,152,180,-.6,.68,24);
 make(-1460,-1225,193,215,.15,.68,3);
 make(-2270,-346,856,439,1.1,.78,13);
 make(-49,132,373,289,.12,.8,0);
 make(-447,-3550,323,361,.29,.57,25);
 make(-103,-3300,143,303,-.24,.92,57);
 make(-715,-3450,215,282,-.52,.62,31);
 make(3090,-6230,242,306,.2,.9,27);
 make(4470,-6740,603,334,.2,.8,35);
 make(-360,-3930,113,282,.3,.5,34);
 make(-67,-3560,122,125,.4,.7,87);
 make(-736,-4490,305,216,.2,.55,15);
 make(-1806,-1570,186,128,.27,.68,12);
 for(int i=0;i<24;i++){
   for(int t=0;t<45;t++){
    float x=rnd(-.5,.5)*L,z=rnd(-.5,.5)*L;
    float r=92+powf(rnd(),2.f)*420;
    if((z< -1300 && fabsf(x)<-z*1.10+350) || z>1970)continue;
    if(z<1200 && fabsf(x)<1450)continue;
    if(hypotf(x+870,z+1100)<r*1.1+415)continue;
    bool ok=true;
    for(auto &c:clouds){
      if(hypotf(wrap(x-c.x),wrap(z-c.z))<(.97f*(c.r+r)+130)){ok=false;break;}
    }
    if(!ok)continue;
    float lift=rnd(-4,70),ratio=rnd(.5,.91),angle=rnd(-1.28,1.28);
    float height=min(476.f,r*rnd(.5,1.27)+35);
    make(x,z,r,height,angle,ratio,lift);
    if(r>235&&rnd()<.73){
      float a=rnd(0,6.28);
      float xx=wrap(x+r*1.51*cosf(a)),zz=wrap(z+r*1.31*sinf(a));
      float offset=rnd(0,40),h=min(170.f,r*rnd(.31,.57)),small=r*rnd(.21,.41);
      make(xx,zz,small,h,a,.63f,offset);
    }
    break;
   }
 }
 // Secondary turrets and small detaching remnants beneath the deeper puffs.
 make(2370,-3940,207,236,-.28,.78,15);
 make(-406,-2500,128,134,.52,.68,24);
 make(-581,-3370,185,304,-.59,.77,33);
 make(-728,-4790,180,136,-.17,.71,39);
 make(-15,-4780,106,156,.67,1.26,20);
 make(256,-4390,201,146,.52,.65,22);
 make(542,-3110,85,103,.42,.71,18);
 make(128,-5370,81,102,.46,.88,15);
 make(2870,-2150,368,313,.38,1.15,19);
 make(3415,-2075,259,386,.31,.89,46);
 make(3140,-2590,307,280,.32,.71,14);
 make(1985,-6160,136,137,.52,.77,12);
}
vector<float> vol;
vector<uint8_t> density_light;
int idx(int x,int z,int y){return (y*N+z)*N+x;}
float read(int x,int z,int y){x=x%N;z=z%N;if(x<0)x+=N;if(z<0)z+=N;return vol[idx(x,z,y)];}
float sample(float x,float z,int y){
 int ix=floorf(x),iz=floorf(z);
 return mix(mix(read(ix,iz,y),read(ix+1,iz,y),x-ix),mix(read(ix,iz+1,y),read(ix+1,iz+1,y),x-ix),z-iz);
}
float density(float y,const array<float,3>& pair){
 auto &c=clouds[(int)pair[2]];
 float X=pair[0],Z=pair[1];
 float x=c.x+X,z=c.z+Z;
 float warp0=ns(x/154+23.4,y/119+20.2,z/174-6.1)*70+ns(x/67-5.62,y/71,z/68+9.1)*30;
 float warp1=ns(x/150+122,y/159+1.54,z/139+4.4)*58+ns(x/61+2.42,y/52+23.2,z/69+22.4)*25;
 float warp2=ns(x/151+66,y/140+6.6,z/160-23.1)*62+ns(x/63+73.42,y/70+54.2,z/58-25.4)*28;
 float ct=ns(x/325+4.02,12.9,z/270+.777);
 float e=ns((x+warp0*.35)/91+23.4,y/78+19.2,(z+warp2*.33)/94-44.3)*53+
         ns(x/44+21.4,y/39-65.4,z/40-15.35)*30+
         ns(x/20-6.4,y/18+33.14,z/21+7.13)*17+
         ns(x/12+201.8,y/11+7.5,z/12-57.6)*8;
 return c.eval(X,y,Z,ct,warp0,warp1,warp2,e);
}
float sunX=-.44/.69,sunZ=-.57/.69;
void save(const char* fn,vector<u8> &data){
 FILE*f=fopen(fn,"wb");fwrite(data.data(),1,data.size(),f);fclose(f);
}
// Small, very distant cloud banks have their own population and angular scale.
// A radial light / density integral is sufficient at this distance. Its lookup
// is advected in the game separately from the near volumetric boundary layer.
const int BANK_W=2048, BANK_H=128;
struct Bank {
 float x, y, rx, ry, yaw, opacity, phase;
 vector<array<float,5>> lobes;
 void shape(float azimuth, float elevation, float halfWidth, float halfHeight, float tilt, float opacity0) {
   x=azimuth; y=elevation; float belt=azimuth>.29f&&azimuth<.81f&&elevation>.11f?1.18f:1.f;
   rx=halfWidth*belt;ry=halfHeight*belt; yaw=tilt; opacity=opacity0;
   phase=rnd(0,320);
   int n=int(rnd(8,15));
   for (int i=0;i<n;++i) {
      float u=rnd(-.9,.9),v=rnd(-.36,.3);
      float rad=rnd(.16,.42),h=rnd(.36,.86)*(1-.26*abs(u));
      lobes.push_back({u,v,1.f/rad,1.f/h,rnd(.5,1.35)});
      if(rnd()<.6) lobes.push_back({u+rnd(-.16,.16),v+.45f*h,1.8f/rad,2.f/h,rnd(.5,.8)});
   }
 }
 float column(float angle, float altitude, float &shade) const {
   float q=angle-x;
   if(q>3.14159265f) q-=6.2831853f;
   else if(q< -3.14159265f) q+=6.2831853f;
   if(abs(q)>1.65f*rx) return 0.f;
   float u=q/rx, v=(altitude-y)/ry-yaw*u;
   if(abs(v)>1.83f)return 0.f;
   float e=ns(u*4.8+phase,v*2.7+6,91.0f)*.21+ns(u*15.3+phase,v*8.9,19.5f)*.13;
   u+=e*.21f;v+=e*.68f;
   float depth=0,illum=0;
   for(const auto& l:lobes) {
     float a=(u-l[0])*l[2],b=(v-l[1])*l[3];
     float q=1.f-a*a-b*b+e*1.41f;
     if(q<-.25f)continue;
     float f=ss((q+.25)/.96)*l[4];
     depth+=f; illum+=f*sat(.5f+.31f*b-.17f*a);
   }
   if(depth<=0)return 0.f;
   shade=sat(illum/depth*.61+sat(v*.5f+.5f)*.36+e*.44f);
   float cutoff=smooth(-1.26f,-.41f,v+e*.82f);
   return (1-expf(-depth*1.35f))*cutoff*opacity;
 }
};
vector<Bank> banks;
void distantSky(){
 auto form=[&](float a,float y,float w,float h,float t,float opacity){
    Bank b;b.shape(a,y,w,h,t,opacity);banks.push_back(b);
 };
 // Directions of the broken bands in the opening mountain-view composition.
 auto plume=[&](float u,float v,float w,float h,float t,float opacity) {
   float angle=atanf(u), e=v/sqrtf(1+u*u+v*v);
   form(angle,e,w/(1+u*u),h/sqrtf(1+u*u),t,opacity);
 };
 plume(-.86,.221,.095,.037,-.14,.91);
 plume(-.80,.085,.081,.017,-.09,.76);
 plume(-.545,.064,.067,.017,.24,.71);
 plume(-.462,.292,.012,.008,-.53,.84);
 plume(-.389,.118,.043,.012,.20,.69);
 plume(-.295,.124,.036,.014,.17,.75);
 plume(-.148,.188,.024,.022,-.17,.92);
 plume(-.222,.088,.054,.013,.26,.81);
 plume(-.182,.063,.071,.013,-.27,.91);
 plume(.003,.133,.018,.009,.08,.91);
 plume(.072,.116,.026,.022,-.19,.86);
 plume(.102,.061,.041,.013,.15,.87);
 plume(.318,.143,.029,.010,.00,.66);
 plume(.425,.182,.098,.039,.41,.78);
 plume(.543,.208,.113,.044,.51,1.0);
 plume(.753,.203,.155,.053,.23,.90);
 plume(.885,.234,.117,.037,.13,.86);
 plume(.726,.167,.089,.034,.28,.96);
 plume(.897,.158,.114,.036,.17,.89);
 plume(.820,.141,.064,.021,-.15,.88);
 plume(.387,.153,.092,.024,.11,.73);
 plume(.940,.200,.087,.041,.19,.85);
 plume(-.714,.081,.043,.012,.16,.75);
 plume(.332,.042,.032,.020,.15,.78);
 plume(-.066,.068,.026,.008,.01,.65);
 plume(.604,.058,.094,.021,.41,.69);
 plume(-.471,.113,.035,.005,.12,.43);
 plume(-.906,.013,.047,.020,.25,.78);
 plume(-.748,.019,.083,.012,-.11,.70);
 plume(-.567,.021,.072,.020,.15,.61);
 plume(-.293,.021,.053,.018,-.22,.63);
 plume(.165,.010,.038,.020,-.2,.92);
 plume(.903,.107,.079,.047,-.11,.84);
 plume(.851,.204,.062,.047,.18,.82);
 plume(.620,.143,.063,.029,.21,.70);
 plume(.499,.200,.037,.033,.24,.68);
 plume(-.824,.218,.048,.026,.08,.84);
 plume(-.752,.088,.035,.012,.08,.63);
 plume(-.316,.108,.023,.013,-.27,.87);
 plume(-.405,.126,.024,.008,.00,.79);
 plume(-.281,.068,.015,.008,.00,.74);
 plume(-.322,.023,.048,.009,.05,.79);
 plume(.077,.127,.013,.008,-.15,.88);
 plume(.087,.054,.051,.018,-.22,.91);
 plume(.384,.135,.041,.018,-.51,.85);
 plume(.539,.077,.023,.014,.15,.68);
 plume(.922,.121,.023,.012,-.24,.78);
 plume(1.02,.185,.054,.025,-.03,.82);
 plume(1.175,.178,.099,.043,.19,.95);
 plume(1.412,.247,.233,.060,.18,.89);
 plume(1.260,.132,.065,.044,.18,.95);
 plume(1.66,.214,.185,.033,.08,.94);
 plume(.592,.082,.067,.018,.31,.92);
 plume(.469,.036,.023,.017,.31,.80);
 plume(.013,.029,.055,.011,-.11,.73);
 plume(-.291,.042,.044,.014,.15,.72);
 plume(-.496,.052,.025,.014,.24,.73);
 plume(-.712,.035,.038,.018,.01,.79);
 plume(-.934,.055,.050,.020,-.03,.82);
 // A far layer of fragmented warm-air convection. Avoid periodic rows.
 for(int i=0;i<384;i++){
    float a=rnd(-3.14159,3.14159),s=rnd(0,1);
    float e=.005f+.198f*s*s;
    if(abs(a)<.8 && e>.054)continue;
    float w=(.012+.24*e)*rnd(.65,1.85);
    float h=.006f+e*rnd(.032,.19);
    float opacity=rnd(.51,.91),azimuth=rnd(-.53,.53);
    form(a,e,w,h,azimuth,opacity);
 }
 vector<u8> img(BANK_W*BANK_H*2);
 #pragma omp parallel for schedule(dynamic,4)
 for(int j=0;j<BANK_H;++j)for(int i=0;i<BANK_W;++i){
   float a=((i+.5f)/BANK_W-.5f)*6.2831853f, e=(j+.5f)/BANK_H*.246f;
   float opacity=0,light=0;
   for(const Bank& b:banks) {
     float shade=0;
     float o=b.column(a,e,shade);
     light+=(1-opacity)*o*shade;
     opacity+=(1-opacity)*o;
   }
   int p=2*(j*BANK_W+i);
   img[p]=u8(sat(opacity)*255+.5f);img[p+1]=u8(sat(light)*255+.5f);
 }
 save("sky-distant.raw",img);
 fprintf(stderr,"Far deck: %zu bank clusters\n",banks.size());
}

// A more diffuse altocumulus / stratiform deck sits above the lens-shaped
// thermals. The four height intervals are sampled independently in game,
// retaining the occlusion and relative motion of the higher layers.
void upperSky(){
 constexpr int S=512;
 constexpr float span=20480, step=span/S;
 clouds.clear();
 auto make=[](float x,float z,float r,float h,float a,float ratio,float slope=0.f){
    Cloud c;c.Init(x,z,r,h,a,ratio,slope);clouds.push_back(c);
 };
 make(-3060,-5400,1650,382,-.42,1.08,-1);
 make(-1690,-5000,1350,428,.41,1.15,20);
 make(-1700,-6450,849,332,.07,.87,23);
 make(-645,-3860,1280,380,.31,.76,51);
 make(511,-4750,1130,409,.15,1.38,1);
 make(1450,-5350,986,456,-.13,1.23,-4);
 make(1810,-4520,445,302,.02,.72,43);
 make(2207,-5030,320,250,.1,.78,11);
 make(1630,-6650,437,160,-.5,.75,33);
 make(-3500,-7610,510,195,.27,.87,28);
 make(-1064,-6820,280,203,.44,.78,85);
 make(-580,-6380,268,277,.97,1.04,21);
 make(257,-6540,190,230,.12,.97,12);
 make(2280,-6360,363,146,.82,.77,47);
 make(-1050,-7740,296,209,.04,.45,62);
 for(int i=0;i<38;i++){
    float a=rnd(.99,5.25),r=rnd(2750,9700);
    float offset=rnd(0,47),ratio=rnd(.51,1.07),angle=rnd(-1.4,1.4);
    float height=rnd(152,435),radius=rnd(250,1370);
    make(sinf(a)*r,-cosf(a)*r,radius,height,angle,ratio,offset);
 }
 vector<u8> img(S*S*4);
 #pragma omp parallel for schedule(dynamic,4)
 for(int k=0;k<S;k++)for(int j=0;j<S;j++){
    float x=(j+.5f)*step,z=(k+.5f)*step;
    float layer[4]={};
    for(int q=0;q<int(clouds.size());q++){
      auto& c=clouds[q];
      float X=x-c.x,Z=z-c.z;
      X-=span*roundf(X/span);Z-=span*roundf(Z/span);
      if(X*X+Z*Z>sq(c.bound))continue;
      for(int y=0;y<4;y++) {
        float d=0;
        for(int p=0;p<3;p++){
           float h=(y+(p+.5f)/3.f)*110;
           d+=density(h,{X,Z,float(q)})/3.f;
        }
        layer[y]=max(layer[y],d);
      }
    }
    for(int y=0;y<4;y++)img[(k*S+j)*4+y]=u8(sat(sqrtf(layer[y]))*255+.5f);
 }
 // Convolve the small-scale coverage before projection: the observed edge
 // is air between filaments, not a sharp opaque boundary at a texel.
 vector<u8> tmp(img.size());
 for(int axis=0;axis<2;axis++){
   int stride=axis?S:1;
   for(int z=0;z<S;z++)for(int x=0;x<S;x++)for(int k=0;k<4;k++){
     const int base=axis?x:S*z;
     const int t=axis?z:x;
     auto val=[&](int i){return int(img[4*(base+((t+i+S)%S)*stride)+k]);};
     tmp[4*(z*S+x)+k]=u8((val(-2)+4*val(-1)+6*val(0)+4*val(1)+val(2)+8)/16);
   }
   img.swap(tmp);
 }
 save("sky-upper.raw",img);
 fprintf(stderr,"Upper deck: %zu bank clusters\n",clouds.size());
}

int main(int argc,char**argv){
 if(argc>1)N=atoi(argv[1]);
 if(argc>2)H=atoi(argv[2]);
 spawn();
 fprintf(stderr,"cloud count %zu grid %dx%dx%d\n",clouds.size(),N,N,H);
 vol.resize(N*N*H); density_light.resize(2*N*N*H);
 float dxy=L/N,dy=(high-low)/H;
 long nonzero=0,col=0;
 #pragma omp parallel for schedule(dynamic,8) reduction(+:nonzero,col)
 for(int k=0;k<N;k++){
    float z=(k+.5f)*dxy;
    vector<array<float,3>> local;
    for(int j=0;j<N;j++){
      float x=(j+.5f)*dxy;
      local.clear(); float hmax=0;
      for(int q=0;q<int(clouds.size());q++){
        Cloud&c=clouds[q];
        float X=wrap(x-c.x),Z=wrap(z-c.z);
        if(X*X+Z*Z<sq(c.bound)){
          local.push_back({X,Z,float(q)});
          hmax=max(c.b+c.h*1.4f+80,hmax);
        }
      }
      if(local.empty())continue;
      bool hit=false;
      for(int i=0;i<H;i++){
        float y=(i+.5f)*dy;
        if(y>hmax)break;
        float d=0; for(auto &pair:local) d=max(d,density(y,pair));
        vol[idx(j,k,i)]=d;if(d>0.004)++nonzero;
        hit=hit||d>.1f;
      }
      if(hit)col++;
    }
 }
 fprintf(stderr,"volume fraction %.2f%%, coverage %.2f%%\n",100.*nonzero/(N*N*H),100.*col/(N*N));
 #pragma omp parallel for schedule(dynamic,8)
 for(int k=0;k<N;k++) for(int j=0;j<N;j++){
   for(int i=0;i<H;++i){
      int a=idx(j,k,i);
      float d=vol[a];
      if(d<.0039f)continue;
      float tau=d*dy*.38f, sky=d*dy*.50f;
      for(int n=i+1;n<H;++n){
        float st=(n-i)*dy/dxy;
        float v=sample(j+sunX*st,k+sunZ*st,n);
        tau+=v*dy; sky+=vol[idx(j,k,n)]*dy;
      }
      float direct=expf(-tau*.028f);
      float multiple=expf(-.007f*tau);
      float ambient=expf(-.0052f*sky);
      float underside=.052f*ns(j*dxy/114.f, i*.25f, k*dxy/128.f)+.043f*ns(j*dxy/64.f,i*.42f+3.1,k*dxy/55.f);
      // Angular visibility of the diffuse sky at eight directions. This
      // admits soft skylight underneath breaks between adjacent turrets.
      static constexpr float dx[8]={1,.7071,0,-.7071,-1,-.7071,0,.7071};
      static constexpr float dz[8]={0,.7071,1,.7071,0,-.7071,-1,-.7071};
      float skyExposure=0;
      for(int q=0;q<8;q++){
        float fog=d*dy*.38f;
        for(int p=i+1;p<H;p+=2){
           float l=(p-i)*dy/dxy*1.24f;
           fog+=sample(j+dx[q]*l,k+dz[q]*l,p)*dy*2.f;
        }
        skyExposure+=expf(-.0093f*fog);
      }
      skyExposure*=.125f;
      // Directional gradients at the free boundary pick out sunward
      // scallops. The interior retains broad, cooler ambient variations.
      float gx=read(j-1,k,i)-read(j+1,k,i);
      float gz=read(j,k-1,i)-read(j,k+1,i);
      float gy=(read(j,k,max(0,i-1))-read(j,k,min(H-1,i+1)))*dxy/dy;
      float sunward=sat((-.44*gx+.69*gy-.57*gz)/sqrtf(.006+gx*gx+gy*gy+gz*gz));
      float broad=ns(j*dxy/267.f, i*.12f+4.f, k*dxy/289.f)*.089;
      float shoulder=direct*sunward*(1-expf(-d*11.f));
      float lighting=.056+.26*direct+.136*multiple+.114*ambient+.455*skyExposure+.092*(i+.5)/H
                    +underside*1.57f+broad+shoulder*.155f;
      // Premultiplied response; interpolate extinction and scatter, not a hollow object boundary.
      density_light[2*a]=u8(sat(sqrtf(d))*255+.5);
      density_light[2*a+1]=u8(sat(lighting*sqrtf(d))*255+.5);
   }
 }
 save("sky-volume.raw",density_light);
 vector<u8> shadow(256*256);
 for(int k=0;k<256;k++)for(int j=0;j<256;j++){
   float sum=0;
   for(int o=-2;o<=2;o++)for(int p=-2;p<=2;p++){
    float x=(j+.5f+o*.65f)*(N/256.f)-.5f,z=(k+.5f+p*.65f)*(N/256.f)-.5f,tau=0;
    for(int i=0;i<H;++i){
       float st=(low+(i+.5f)*dy)/dxy;
       tau+=dy*sample(x+sunX*st,z+sunZ*st,i);
    }
    sum+=1-expf(-tau*.019f);
   }
   shadow[k*256+j]=u8(sat(sum/25.f)*255+.5);
 }
 save("sky-ground.raw",shadow);
 distantSky();
 upperSky();
}
