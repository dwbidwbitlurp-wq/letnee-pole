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
float ns(float x,float y,float z,int wrapX=0,int wrapZ=0){
 int ix=int(floorf(x)),iy=int(floorf(y)),iz=int(floorf(z));
 float a=x-ix,b=y-iy,c=z-iz;
 a=a*a*(3-2*a);b=b*b*(3-2*b);c=c*c*(3-2*c);
 // In world-aligned lighting fields the interpolation corners, as
 // well as the sample positions, must repeat over the weather tile.
 if(wrapX)ix=(ix%wrapX+wrapX)%wrapX;
 if(wrapZ)iz=(iz%wrapZ+wrapZ)%wrapZ;
 int x1=wrapX&&ix+1==wrapX?0:ix+1;
 int z1=wrapZ&&iz+1==wrapZ?0:iz+1;
 float n0=mix(mix(valueHash(ix,iy,iz),valueHash(x1,iy,iz),a),mix(valueHash(ix,iy+1,iz),valueHash(x1,iy+1,iz),a),b);
 float n1=mix(mix(valueHash(ix,iy,z1),valueHash(x1,iy,z1),a),mix(valueHash(ix,iy+1,z1),valueHash(x1,iy+1,z1),a),b);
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
 float shear=0,fray=1;
 // World-space wind drift and inverse deformation of this thermal.
 float driftX=0,driftZ=0,lift=0,stretch=1;
 float xx=1,xz=0,zx=0,zz=1;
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
   f+=erosion*scale*fray;
   float smoothD=smooth(-29.f,74.f,f);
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
 // The condensation cells are carried and stretched by local winds.
 // Arguments: cell, horizontal drift in metres, lift, three stretches,
 // and the two components of lateral wind shear. These shape real
 // volumes, including their projected shadows, in every direction.
 auto wind=[](int id,float x,float z,float y,float sx,float sz,float sy,float hx,float hz){
   Cloud& c=clouds.at(id-1);
   c.driftX=x;c.driftZ=z;c.lift=y;c.stretch=sy;
   float det=sx*sz-hx*hz;
   c.xx=sz/det;c.xz=-hx/det;c.zx=-hz/det;c.zz=sx/det;
   c.bound*=max(sx,sz)+max(abs(hx),abs(hz));
 };
 // High overhead billows break up the band of low puffs as one turns
 // and looks upward. Give them a separate seeded sequence so they
 // can evolve independently of both other decks.
 for(int i:{1,5,6,12,13,15,16,17,22,53})clouds[i-1].fray=1.16f;
 const Rnd skyState=rnd;
 rnd=Rnd(920451);
 make(-746,839,317,359,.29,.88,46);
 make(-432,841,138,178,.32,.78,11);
 make(121,1553,322,318,-.28,1.13,41);
 make(1154,1096,351,291,.47,.77,24);
 make(972,964,156,135,.67,1.14,9);
 make(1110,-249,239,311,-.53,.81,64);
 make(427,-745,203,273,-.91,1.22,52);
 make(-192,-497,153,190,.43,.72,23);
 make(118,-4253,117,129,-.45,.94,-5);
 make(1170,-2808,126,133,.48,.96,31);
 make(-301,-2194,134,144,.18,1.05,19);
 // Individual thermals, still connected by a lighter cloud street,
 // fringe the western bank and leave a channel of sunlight overhead.
 make(-1819,-721,184,202,.29,.82,35);
 make(-2041,-973,174,257,.14,.80,18);
 make(-2156,-1033,128,169,.36,.91,30);
 make(-3190,-471,202,199,.11,1.14,31);
 make(-1487,-245,142,210,.43,.75,41);
 make(-3698,-1804,118,173,.34,.81,26);
 // Thin side branches lift and boil off along the meadow-facing ridge.
 make(-867,-3307,107,223,.41,.83,52);
 make(-708,-3272,117,185,.09,1.02,36);
 make(-43,-3335,103,232,.57,.73,55);
 make(612,-3899,141,205,.27,.87,18);
 make(344,-4547,98,133,.18,.91,19);
 make(2113,-3418,126,126,.19,.82,21);
 make(1018,-2481,94,189,.34,.81,14);
 rnd=skyState;
 wind(1,-130,-85,-10,1.049f,0.711f,0.787f,0.164f,0.003f);
 wind(2,-20,30,-12,0.933f,1.272f,1.058f,-0.072f,-0.226f);
 wind(3,181,-216,-38,1.160f,0.975f,0.837f,-0.032f,-0.044f);
 wind(4,-23,45,10,0.725f,0.886f,0.818f,0.078f,0.224f);
 wind(5,91,78,52,1.216f,0.953f,0.887f,0.315f,-0.103f);
 wind(6,21,39,28,1.018f,0.663f,1.383f,0.247f,-0.025f);
 wind(7,140,388,0,0.984f,0.998f,1.001f,-0.107f,0.063f);
 wind(8,-42,22,-2,1.000f,1.000f,1.001f,0.009f,0.013f);
 wind(9,97,111,12,0.967f,0.994f,1.084f,-0.010f,0.021f);
 wind(10,49,130,10,1.001f,1.007f,1.178f,-0.029f,-0.050f);
 wind(11,233,-177,-19,0.995f,1.000f,0.987f,0.033f,0.018f);
 wind(12,-59,-19,-27,0.798f,0.773f,1.093f,-0.261f,-0.306f);
 wind(13,-162,286,-34,1.309f,1.286f,0.734f,0.181f,-0.278f);
 wind(15,85,-171,8,0.964f,1.125f,0.975f,0.019f,-0.073f);
 wind(16,-3,27,9,1.102f,0.930f,0.921f,-0.132f,0.114f);
 wind(17,116,98,46,1.020f,0.654f,0.802f,0.269f,-0.089f);
 wind(18,-184,-128,21,0.927f,0.980f,1.114f,-0.018f,-0.076f);
 wind(19,-146,71,-2,0.996f,1.004f,0.978f,0.000f,0.000f);
 wind(20,3,-15,-7,1.006f,1.000f,0.976f,0.000f,0.014f);
 wind(21,-92,45,-1,0.969f,1.016f,1.020f,-0.015f,-0.004f);
 wind(22,27,-237,-11,1.035f,1.151f,1.052f,-0.154f,0.145f);
 wind(23,-250,302,-53,1.628f,1.601f,1.050f,-0.318f,-0.415f);
 wind(24,-124,-114,-34,1.040f,1.298f,0.779f,0.021f,-0.203f);
 wind(25,0,68,0,1.000f,0.970f,1.000f,0.000f,0.000f);
 wind(26,153,-288,-9,0.794f,0.821f,0.991f,0.088f,0.054f);
 wind(28,31,148,-24,1.033f,1.052f,1.285f,-0.063f,0.047f);
 wind(29,-132,273,-29,1.122f,1.258f,1.094f,-0.339f,-0.053f);
 wind(31,-157,-223,-14,0.730f,0.598f,0.539f,0.152f,-0.184f);
 wind(32,124,1,33,0.989f,0.988f,1.270f,0.000f,0.000f);
 wind(34,-153,-141,7,1.008f,1.063f,1.083f,-0.022f,-0.127f);
 wind(35,63,117,11,1.000f,1.030f,1.107f,0.000f,0.000f);
 wind(36,6,0,1,1.000f,1.000f,1.008f,0.000f,0.000f);
 wind(41,31,276,0,0.956f,0.845f,1.043f,-0.075f,-0.060f);
 wind(42,-101,-113,-19,1.086f,1.033f,0.956f,0.062f,0.107f);
 wind(43,0,-20,-3,1.000f,1.000f,0.978f,0.000f,0.000f);
 wind(44,-220,-113,-34,0.709f,0.643f,0.612f,0.153f,0.169f);
 wind(47,-167,126,-40,1.004f,1.043f,0.737f,0.000f,-0.052f);
 wind(48,-4,-6,0,1.000f,1.000f,0.995f,0.000f,0.000f);
 wind(50,32,-162,-16,1.000f,1.008f,0.883f,0.000f,0.000f);
 wind(51,0,0,0,1.000f,1.000f,1.006f,0.000f,0.000f);
 wind(52,-41,-5,-1,1.000f,1.000f,0.994f,0.000f,0.000f);
 wind(53,111,198,-3,1.085f,1.294f,1.383f,0.100f,0.341f);
 wind(54,23,44,-17,1.472f,1.605f,1.221f,-0.056f,-0.071f);
 wind(55,92,-90,-4,1.256f,1.089f,1.096f,-0.277f,-0.045f);
 wind(56,-95,-134,-13,1.014f,1.030f,0.995f,-0.005f,0.058f);
 wind(57,-67,-74,-17,1.185f,1.296f,1.340f,0.264f,0.089f);
 wind(58,54,-87,-42,1.509f,1.362f,1.340f,0.297f,-0.251f);
 wind(59,-5,74,30,0.785f,0.927f,0.829f,-0.138f,-0.202f);
 wind(60,122,-90,-16,1.209f,0.958f,1.005f,-0.020f,-0.052f);
 wind(61,-294,179,36,0.939f,0.993f,1.148f,0.237f,-0.108f);
 wind(62,89,127,-38,1.100f,0.955f,0.771f,0.099f,0.092f);
 wind(63,-261,207,46,0.639f,0.711f,0.986f,-0.266f,-0.062f);
 wind(64,216,26,-34,0.964f,1.013f,0.822f,-0.020f,-0.019f);
 wind(65,7,-41,-5,1.008f,1.009f,0.925f,0.000f,0.000f);
 wind(67,-8,-85,-12,1.000f,1.012f,0.884f,0.000f,-0.007f);
 wind(68,12,127,15,0.997f,0.988f,1.121f,0.000f,0.000f);
 wind(73,-103,126,9,1.172f,0.958f,1.131f,0.035f,0.018f);
 wind(74,21,46,-7,1.067f,1.361f,1.063f,-0.016f,-0.234f);
 wind(75,-106,-40,-8,0.968f,0.998f,0.955f,-0.001f,-0.050f);
 wind(76,-40,-13,-18,1.074f,1.063f,0.942f,-0.047f,-0.064f);
 wind(77,5,-34,-1,1.033f,1.022f,0.969f,0.025f,-0.059f);
 wind(78,-43,78,-19,1.055f,1.062f,0.976f,-0.023f,-0.077f);
 wind(79,-53,17,-20,1.024f,1.042f,0.965f,0.034f,0.028f);
 wind(80,14,55,1,0.986f,1.062f,1.004f,-0.119f,-0.024f);
 wind(81,24,-72,-18,0.996f,1.108f,1.000f,-0.060f,-0.047f);
 wind(82,48,-48,5,0.896f,0.917f,0.793f,0.052f,0.013f);
 wind(83,12,-8,4,0.942f,1.000f,0.976f,-0.004f,0.020f);
 wind(84,-40,-17,-2,0.948f,1.003f,1.000f,0.010f,0.000f);
 wind(85,14,-29,-3,1.043f,1.003f,0.988f,0.024f,0.009f);
 wind(86,37,-69,-12,1.016f,1.018f,1.004f,0.005f,0.000f);
 wind(87,-6,78,17,0.977f,0.987f,1.065f,-0.005f,-0.023f);
 wind(88,31,39,-4,0.952f,0.992f,0.957f,-0.018f,-0.013f);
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
 float x,y,rx,ry,yaw,opacity,phase;
 float sunEdge,towers;
 vector<array<float,5>> lobes;
 void shape(float azimuth, float elevation, float halfWidth, float halfHeight, float tilt, float opacity0) {
   x=azimuth; y=elevation; rx=halfWidth;ry=halfHeight; yaw=tilt; opacity=opacity0;
   phase=rnd(0,320);
   // A narrow or tall plume still consists of round turbulent parcels,
   // not the horizontally compressed spires of a stretched texture.
   towers=1.f-smooth(.83f,2.52f,rx/ry);
   sunEdge=-.44f*cosf(x)-.57f*sinf(x);
   int n=int(rnd(8,15));
   for (int i=0;i<n;++i) {
      float u=rnd(-.9,.9),v=rnd(-.36,.3);
      float rad=rnd(.16,.42),h=rnd(.36,.86)*(1-.26*abs(u));
      float shape=rnd(.5,1.35);
      // The broad lower body and the taller central turrets are
      // independent, with a shallower condensation line under both.
      if(i<3){
        u=.64f*(i-1)+u*.21f;rad=.29f+rad*.47f;
        h=.64f*h+.21f+(i==1?.17f:.02f);v=-.25f+h*.27f;
      }else{
        v=.71f*v+.16f*(h-.43f);
      }
      rad*=1.f+.49f*towers; h*=1.f-.27f*towers;
      v+=.044f*towers;
      lobes.push_back({u,v,1.f/rad,1.f/h,shape});
      if(rnd()<.6) {
        float a=u+rnd(-.16,.16);
        float b=v+.45f*h;
        lobes.push_back({a,b,1.8f/rad,2.f/h,rnd(.5,.8)});
      }
   }
   for(int i=0;i<8;i++){
      float r=ns(phase*1.63f,7.56f*i,4.27f);
      const auto l=lobes[i%lobes.size()];
      lobes.push_back({l[0]+(.2f+.39f*r)/l[2],l[1]+(.74f+.22f*r)/l[3],
                       l[2]*2.09f,l[3]*2.45f,.68f+.13f*r});
   }
 }
 float column(float angle, float altitude, float &shade) const {
   float q=angle-x;
   if(q>3.14159265f) q-=6.2831853f;
   else if(q< -3.14159265f) q+=6.2831853f;
   if(abs(q)>1.65f*rx) return 0.f;
   float u=q/rx, v=(altitude-y)/ry-yaw*u;
   if(abs(v)>1.83f)return 0.f;
   float width=u*(1-.38f*towers),height=v*(1+.29f*towers);
   float e=ns(width*3.1+phase,height*2.7+6,91.0f)*.21+ns(width*8.3+phase,height*5.9,19.5f)*.12;
   e+=ns(width*19.31f+phase,height*11.54f,39.7f)*.076f;
   u+=e*(.31f+.24f*towers);
   v+=e*(.68f-.36f*towers);
   float depth=0,illum=0;
   for(const auto& l:lobes) {
     float a=(u-l[0])*l[2],b=(v-l[1])*l[3];
     float q=1.f-a*a-b*b+e*1.26f;
     if(q<-.25f)continue;
     float f=ss((q+.25)/1.08)*l[4];
     depth+=f; illum+=f*sat(.5f+.31f*b+.24f*sunEdge*a);
   }
   if(depth<=0)return 0.f;
   float density=1-expf(-depth*1.09f);
   float cutoff=smooth(-1.22f,-.41f,v+e*.72f);
   float crest=sat(.51f+v*.47f);
   float glow=illum/depth*.64f + crest*.37f;
   shade=sat(glow+e*.45f+.118f*(.81f-density));
   return min(.9997f,density*cutoff*opacity);
 }
};
vector<Bank> banks;
void distantSky(){
 auto form=[&](float a,float y,float w,float h,float t,float opacity){
    Bank b;b.shape(a,y,w,h,t,opacity);banks.push_back(b);
 };
 // Broken bands, using azimuth and sine of elevation in world space.
 form(-0.70766,0.15919,0.05199,0.02823,-0.154,0.735);
 form(-0.68569,0.05669,0.11804,0.02663,-0.224,0.470);
 form(-0.48913,0.05555,0.02628,0.01969,0.076,0.669);
 form(-0.43279,0.25623,0.00989,0.00726,-0.530,0.840);
 form(-0.35830,0.10855,0.02443,0.02181,0.076,0.538);
 form(-0.28879,0.11913,0.01723,0.01997,0.166,0.663);
 form(-0.14103,0.17613,0.03003,0.02876,-0.381,0.697);
 form(-0.19028,0.08663,0.05486,0.01398,0.067,0.443);
 form(-0.18734,0.06856,0.05221,0.02034,0.222,0.507);
 form(0.00381,0.13813,0.01667,0.01311,0.071,0.528);
 form(0.07043,0.12112,0.02827,0.03191,-0.138,0.626);
 form(0.09182,0.07049,0.03619,0.02565,-0.082,0.835);
 form(0.28869,0.11752,0.03578,0.02544,0.616,0.308);
 form(0.40187,0.16992,0.08206,0.04754,0.518,0.808);
 form(0.52638,0.19149,0.10198,0.05466,0.763,0.804);
 form(0.55387,0.17313,0.17152,0.05472,0.167,0.474);
 form(0.69770,0.16675,0.11548,0.04777,0.106,0.783);
 form(0.63602,0.13245,0.06824,0.03307,-0.212,0.550);
 form(0.70115,0.12891,0.05115,0.03146,0.423,0.535);
 form(0.66107,0.10554,0.06027,0.02015,0.121,0.292);
 form(0.44645,0.14425,0.07931,0.03341,0.071,0.868);
 form(0.77278,0.15216,0.07112,0.03726,0.473,0.445);
 form(-0.64107,0.06457,0.03867,0.01478,0.207,0.536);
 form(0.33842,0.03451,0.03470,0.02588,-0.348,0.598);
 form(-0.05295,0.06663,0.03153,0.00945,-0.080,0.262);
 form(0.51096,0.04212,0.13277,0.02953,0.401,0.474);
 form(-0.38652,0.08796,0.03939,0.00852,0.253,0.261);
 form(-0.73604,0.00242,0.02528,0.01347,0.174,0.760);
 form(-0.62959,0.01601,0.06144,0.01016,-0.191,0.487);
 form(-0.49918,0.02621,0.05725,0.02027,-0.077,0.331);
 form(-0.23194,0.02395,0.06976,0.01847,-0.110,0.319);
 form(0.16253,-0.00201,0.03699,0.01759,-0.183,0.906);
 form(0.70337,0.06265,0.06287,0.06139,-0.350,0.664);
 form(0.69610,0.14757,0.05791,0.03547,0.072,0.480);
 form(0.55566,0.12526,0.06726,0.02586,-0.076,0.444);
 form(0.46198,0.17302,0.04292,0.03020,0.108,0.472);
 form(-0.70279,0.18087,0.03550,0.02438,0.231,0.928);
 form(-0.67376,0.07034,0.02706,0.01431,-0.141,0.583);
 form(-0.30062,0.10372,0.02661,0.02389,-0.153,0.329);
 form(-0.36262,0.11330,0.03091,0.01287,-0.299,0.358);
 form(-0.23262,0.06032,0.01406,0.00738,0.027,0.458);
 form(-0.34891,0.03192,0.03763,0.01954,-0.102,0.742);
 form(0.06362,0.13243,0.01451,0.01496,0.214,0.828);
 form(0.09283,0.05600,0.04950,0.02562,0.045,0.512);
 form(0.39455,0.13007,0.05057,0.01564,-0.027,0.674);
 form(0.44077,0.07297,0.04837,0.02000,0.004,0.688);
 form(0.75040,0.07931,0.01737,0.01074,0.175,0.537);
 form(0.75478,0.13813,0.02141,0.01414,-0.008,0.591);
 form(0.90811,0.13987,0.04333,0.02581,-0.162,0.589);
 form(0.98124,0.15065,0.08412,0.04925,0.093,0.534);
 form(0.94115,0.11279,0.03809,0.04001,0.372,0.527);
 form(1.07101,0.10951,0.03717,0.01667,0.070,0.925);
 form(0.50134,0.06200,0.04830,0.01998,0.246,0.414);
 form(0.40899,0.06224,0.03384,0.03282,-0.198,0.344);
 form(-0.01534,0.01800,0.04494,0.01091,-0.110,0.605);
 form(-0.32335,0.04436,0.05057,0.01896,0.085,0.283);
 form(-0.47770,0.04442,0.02240,0.01816,-0.173,0.485);
 form(-0.63163,0.03835,0.02913,0.01924,-0.498,0.637);
 form(-0.77981,0.03953,0.05631,0.02177,-0.273,0.534);
 const Rnd bankState = rnd;
 rnd=Rnd(870381);
 form(-1.48330,0.18708,0.08576,0.05889,-0.320,0.822);
 form(-1.25951,0.14759,0.07976,0.02608,-0.047,0.812);
 form(-1.23829,0.13733,0.06422,0.03510,0.319,0.532);
 form(-1.07422,0.18557,0.06815,0.05104,-0.198,0.795);
 form(-1.08637,0.15322,0.07020,0.04734,0.113,0.667);
 form(-0.91591,0.12115,0.13818,0.03823,-0.604,0.754);
 form(-1.10540,0.09387,0.04906,0.03083,0.173,0.721);
 form(-1.00647,0.08736,0.10380,0.03409,0.256,0.764);
 form(-0.99489,0.05394,0.18954,0.03112,0.727,0.600);
 form(-0.92182,0.20120,0.08264,0.05254,0.315,0.958);
 form(0.84928,0.06433,0.10296,0.03833,-0.128,0.595);
 form(0.95495,0.03547,0.07457,0.03303,0.158,0.791);
 form(0.98914,0.07340,0.07920,0.04395,-0.190,0.622);
 form(1.04487,0.07119,0.03893,0.02419,0.121,0.655);
 form(0.49849,0.09496,0.03714,0.02904,-0.145,0.261);
 form(0.51055,0.07296,0.03138,0.02509,0.163,0.631);
 form(0.31403,0.05990,0.07894,0.01888,-0.014,0.264);
 form(0.20547,0.07105,0.06665,0.02421,0.007,0.265);
 form(-0.10729,0.06447,0.03067,0.02823,-0.026,0.295);
 form(-0.19078,0.05331,0.04890,0.03013,0.244,0.348);
 form(-0.67642,0.03361,0.05466,0.01960,-0.372,0.648);
 form(-0.54558,0.03988,0.02878,0.02149,0.083,0.627);
 form(-0.38678,0.06482,0.07280,0.02720,0.222,0.301);
 form(-0.24502,0.23948,0.06803,0.02036,-0.578,0.655);
 rnd=bankState;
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

// A higher condensation level groups neighbouring thermals into broader
// turrets. Larger eddies shape their rounded edges; fine turbulence is
// inherited only in part from the faster, lower convection.
float aloft(float h,float u,float v,int q){
 auto &c=clouds[q];
 float x=c.x+u,z=c.z+v;
 float a=ns(x/342.f+47.1f,h/198.f+1.6f,z/635.f-6.f);
 float b=ns(x/219.f+83.4f,h/216.f,z/488.f+48.f);
 float m=ns(x/438.f+3.1f,h/515.f,z/663.f+9.4f);
 float e=ns((x+87*a)/171.f,h/108.f+9.2f,(z+113*b)/326.f)*43+
         ns(x/75.f+4.3f,h/71.f-2.7f,z/141.f)*16;
 float coarse=c.eval(u,h,v,.88f*m,91*a,38*m+e*.16f,146*b,e);
 float fine=density(h,{u,v,float(q)});
 return mix(coarse,fine,.52f);
}

// A more diffuse altocumulus / stratiform deck sits above the lens-shaped
// thermals. The four height intervals are sampled independently in game,
// retaining the occlusion and relative motion of the higher layers.

// A tilted, coherent parcel is sampled at four heights. The blue openings
// between thermals come from dry intrusions; independent crosswinds also
// bend the maturing turrets. Both fields repeat exactly across the tile.
static void upperParcels(vector<u8>& img) {
 constexpr int S=512;
 constexpr double span=20480, step=span/S;
 struct Parcel {double x,z,rx,rz,shear,amp;};
 struct Wind {double x,z,rx,rz,shear,axis,velocity;};
 static constexpr Parcel parcels[]={
     {621, -4321, 323, 280, +0.226, -0.22589},
     {1063, -4798, 243, 310, +0.195, +0.27073},
     {-2127, -4777, 157, 1046, +0.202, -0.3758},
     {1302, -9752, 383, 542, -0.068, +0.08679},
     {-105, -5202, 146, 581, +0.119, -0.40162},
     {1369, -4372, 169, 1041, +0.325, -0.08383},
     {-672, -6703, 302, 328, -0.259, -0.38443},
     {-4225, -7157, 423, 739, -0.268, +0.03712},
     {-6007, -10594, 234, 817, +0.05, +0.29837},
     {499, -9877, 494, 595, -0.283, +0.06532},
     {1582, -5738, 224, 415, +0.296, +0.09576},
     {2488, -9562, 271, 478, +0.043, +0.09611},
     {123, -11871, 435, 322, +0.15, +0.44541},
     {-1089, -5053, 177, 940, -0.31, +0.39575},
 };
 static constexpr Wind winds[]={
     {1500, -5110, 339, 980, +0.185, 1, +48.85179},
     {-1797, -4943, 284, 1205, -0.219, 0, -84.68691},
     {1669, -5709, 289, 1264, -0.341, 1, +84.6866},
     {908, -4385, 366, 1094, +0.056, 0, +20.04813},
     {2016, -6491, 356, 471, +0.013, 1, -50.65837},
     {-2033, -5426, 364, 461, -0.27, 1, +36.87581},
     {169, -6152, 408, 1190, -0.233, 0, +88.31802},
     {2526, -6684, 891, 814, -0.017, 1, -42.59245},
     {-570, -6374, 320, 737, -0.331, 0, -56.66518},
     {1915, -4519, 333, 486, -0.228, 0, -29.2549},
 };
 constexpr double water[4]={.56,1.,.93,.58};
 auto weight=[](double x,double z,const auto& e){
    double dx=remainder(x-e.x,span),dz=remainder(z-e.z,span);
    double u=(dx+e.shear*dz)/e.rx,v=dz/e.rz, r=u*u+v*v;
    if(r>=6.2) return 0.;
    double t=clamp((r-2.4)/3.8,0.,1.);
    return exp(-1.15*r)*(1.-t*t*(3.-2.*t));
 };
 // Adjust water content, not baked pixel brightness. The runtime still
 // integrates thickness, sunlight and parallax along every viewing ray.
 #pragma omp parallel for schedule(static)
 for(int z=0;z<S;z++)for(int x=0;x<S;x++)for(int k=0;k<4;k++){
    double px=(x+.5)*step+11.5*(k-1.4),pz=(z+.5)*step+43.1*(k-1.4);
    double wet=0.;
    for(const auto& e:parcels)wet+=e.amp*weight(px,pz,e);
    int i=(z*S+x)*4+k;double a=img[i]/255.;
    img[i]=u8(sqrt(clamp(a*a+water[k]*wet,0.,1.))*255.+.5);
 }
 const vector<u8> before=img;
 #pragma omp parallel for schedule(static)
 for(int z=0;z<S;z++)for(int x=0;x<S;x++)for(int k=0;k<4;k++){
    double px=(x+.5)*step+11.5*(k-1.4),pz=(z+.5)*step+43.1*(k-1.4);
    double dx=0.,dz=0.;
    for(const auto& e:winds){
      double shift=e.velocity*weight(px,pz,e);
      if(e.axis==0)dx+=shift;else dz+=shift;
    }
    double vx=x+dx/step,vz=z+dz/step;
    int ix=int(floor(vx)),iz=int(floor(vz));
    double fx=vx-ix,fz=vz-iz;
    auto read=[&](int a,int b){return before[(((b+S)%S)*S+(a+S)%S)*4+k];};
    double lo=(1.-fx)*read(ix,iz)+fx*read(ix+1,iz);
    double hi=(1.-fx)*read(ix,iz+1)+fx*read(ix+1,iz+1);
    img[(z*S+x)*4+k]=u8((1.-fz)*lo+fz*hi+.5);
 }
}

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
 // Thin broken turrets over the lower flank of the high bank.
 const Rnd upperState=rnd;
 rnd=Rnd(80165);
 make(-2585,-7844,626,246,.11,.73,19);
 make(-3120,-8450,521,182,.15,1.08,37);
 make(-1478,-8112,534,212,.19,1.20,13);
 make(362,-7666,552,287,.69,.65,61);
 make(723,-6757,312,268,.51,1.11,17);
 make(1977,-7166,496,217,.46,.91,21);
 make(-4602,-8441,647,261,-.29,.83,19);
 make(1283,-7531,318,229,.24,1.17,31);
 rnd=upperState;
 // The wind field at 2.5–2.9 km stretches and shears individual
 // convection columns differently from those beneath it. The last
 // parameter sets the scale of their condensed water content.
 vector<float> water(clouds.size(),1.f);
 auto shape=[&](int id,float x,float z,float sx,float sz,float hx,float hz,float wet){
   Cloud& c=clouds.at(id-1);
   c.driftX=x;c.driftZ=z;water[id-1]=wet;
   float det=sx*sz-hx*hz;
   c.xx=sz/det;c.xz=-hx/det;c.zx=-hz/det;c.zz=sx/det;
 };
 shape(1,611,0,1.018f,1.115f,-0.275f,-0.192f,0.886f);
 shape(2,-638,125,1.295f,0.786f,0.113f,-0.068f,0.622f);
 shape(3,-179,-12,1.315f,1.063f,-0.070f,-0.126f,0.786f);
 shape(4,-512,45,0.831f,1.104f,-0.029f,-0.157f,0.724f);
 shape(5,-450,-153,1.482f,0.884f,-0.076f,-0.259f,0.650f);
 shape(6,-120,-535,1.262f,0.691f,-0.469f,0.442f,0.350f);
 shape(7,-416,186,1.392f,1.247f,0.530f,-0.229f,0.506f);
 shape(8,-156,-152,1.370f,1.886f,-0.585f,-0.352f,1.057f);
 shape(9,331,211,1.064f,1.516f,-0.150f,-0.206f,0.745f);
 shape(10,-42,375,1.084f,1.180f,-0.077f,0.020f,0.449f);
 shape(11,-59,205,1.051f,1.238f,-0.194f,0.009f,1.317f);
 shape(12,-335,-255,0.892f,0.819f,0.107f,0.082f,0.794f);
 shape(13,0,-195,1.569f,1.477f,-0.121f,-0.048f,0.594f);
 shape(14,139,572,1.768f,1.333f,0.431f,0.522f,1.652f);
 shape(15,68,102,1.306f,1.181f,-0.046f,0.104f,0.491f);
 shape(54,362,590,1.273f,1.111f,-0.182f,0.082f,0.977f);
 shape(55,-366,368,0.732f,0.948f,0.137f,0.101f,0.385f);
 shape(56,-372,-204,1.436f,0.989f,-0.373f,-0.170f,0.313f);
 shape(57,485,587,1.154f,0.769f,0.273f,0.080f,0.278f);
 shape(58,236,296,1.159f,1.587f,-0.558f,0.079f,0.822f);
 shape(59,-585,349,1.002f,0.720f,-0.238f,-0.176f,0.317f);
 shape(60,382,-246,0.925f,0.885f,-0.092f,-0.178f,0.384f);
 shape(61,-297,245,0.983f,1.088f,0.008f,0.268f,0.810f);
 vector<u8> img(S*S*4);
 #pragma omp parallel for schedule(dynamic,4)
 for(int k=0;k<S;k++)for(int j=0;j<S;j++){
    float x=(j+.5f)*step,z=(k+.5f)*step;
    float layer[4]={};
    for(int q=0;q<int(clouds.size());q++){
      auto& c=clouds[q];
      float X=x-c.x-c.driftX,Z=z-c.z-c.driftZ;
      X-=span*roundf(X/span);Z-=span*roundf(Z/span);
      float U=c.xx*X+c.xz*Z,V=c.zx*X+c.zz*Z;
      if(U*U+V*V>sq(c.bound+125))continue;
      // Moisture ribbons run through a whole group of updrafts, not an
      // independent random opacity per slice. The gently sheared upper
      // turrets sit over deeper, darker condensate on the lee side.
      float moist=ns(X/398.f,19.7f+q*3.47f,Z/718.f)+
                  .43f*ns(X/163.f+81.4f,29.3f+q*2.7f,Z/342.f);
      float lift=clamp(323.f/max(110.f,c.h),1.f,1.44f);
      float wet=water[q]*exp2f(1.14f*moist)/sqrtf(lift);
      for(int y=0;y<4;y++) {
        float d=0;
        for(int p=0;p<3;p++){
           float h=(y+(p+.5f)/3.f)*110;
           float rise=h-165.f;
           float u=U+.072f*rise;
           float v=V+.43f*rise;
           d+=aloft((h-moist*28.f-54.f)/lift+54.f,u,v,q)/3.f;
        }
        layer[y]=max(layer[y],d*wet);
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
 upperParcels(img);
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
        float X=wrap(x-c.x-c.driftX),Z=wrap(z-c.z-c.driftZ);
        if(X*X+Z*Z<sq(c.bound)){
          local.push_back({c.xx*X+c.xz*Z,c.zx*X+c.zz*Z,float(q)});
          hmax=max((c.b+c.h*1.4f+80)*c.stretch+c.lift,hmax);
        }
      }
      if(local.empty())continue;
      bool hit=false;
      for(int i=0;i<H;i++){
        float y=(i+.5f)*dy;
        if(y>hmax)break;
        // The inversion slows rising warm air before the top of the
        // sampled medium. Do not cut the tallest turrets at a flat plane.
        float cap=max(0.f,(y-429.f)/176.f);
        float altitude=y+251.f*cap*cap*cap;
        float d=0;
        for(auto &pair:local){
          const Cloud& c=clouds[int(pair[2])];
          float localHeight=(altitude-c.lift)/c.stretch;
          if(localHeight>=0 && localHeight<620)
            d=max(d,density(localHeight,pair));
        }
        d*=smooth(-6.f,29.f,y)*(1-smooth(541.f,607.f,y));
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
      auto scattering=[&](int nx,int nz,float y,float px=0.f,float pz=0.f){
         return ns((j+.5f)*nx/N+px,y,(k+.5f)*nz/N+pz,nx,nz);
      };
      float underside=.052f*scattering(84,75,i*.25f)+.043f*scattering(150,175,i*.42f+3.1f);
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
      float broad=scattering(36,33,i*.12f+4.f)*.109f;
      float shade=(1.f-skyExposure)*(1.f-direct);
      float pockets=scattering(209,185,i*.47f,3.1f,7.61f)*.037f;
      float shoulder=direct*sunward*(1-expf(-d*11.f));
      float lighting=.056+.26*direct+.136*multiple+.114*ambient+.455*skyExposure+.092*(i+.5)/H
                    +underside*(1.32f+.56f*shade)+pockets*shade+broad+shoulder*.138f+.056f*skyExposure*(1-skyExposure);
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
 return 0;
}
