/*
 * Offline broadleaf impostor baker. Independent tiny ray tracer, metres, Y up.
 * Renders the identical wood and leaf geometry supplied by trees-bake.cjs.
 * No external geometry, images or proprietary runtime.
 */
#include <algorithm>
#include <array>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <limits>
#include <numeric>
#include <vector>
#include <string>
using namespace std;

static constexpr float pi=3.141592653589793f;
static constexpr int kinds=8, resolution=4096;
inline float sat(float x){return min(1.f,max(0.f,x));}
inline float mixf(float a,float b,float t){return a+(b-a)*t;}
inline float square(float x){return x*x;}
inline float ease(float a,float b,float x){const float t=sat((x-a)/(b-a)); return t*t*(3.f-2.f*t);}
inline float fract(float a){return a-floorf(a);}
inline float fracSin(float v){return .5f*sinf(v)+.5f;}
inline uint32_t hash32(uint32_t x){
  x=((x>>16)^x)*0x7feb352dU; x=((x>>15)^x)*0x846ca68bU; return (x>>16)^x;
}
struct RNG{
  uint32_t seed;
  inline float operator()(){seed=hash32(seed+0x9e3779b9U); return float(seed>>8)/16777216.f;}
};
struct V {
  float x=0,y=0,z=0;
  V(){} explicit V(float a): x(a),y(a),z(a) {}
  V(float a,float b,float c):x(a),y(b),z(c) {}
  inline float &operator[](int i){return (&x)[i];}
  inline float operator[](int i)const{return (&x)[i];}
  V operator-(V b)const{return {x-b.x,y-b.y,z-b.z};}
  V operator+(V b)const{return {x+b.x,y+b.y,z+b.z};}
  V operator*(float t)const{return {x*t,y*t,z*t};}
  V operator*(V b)const{return {x*b.x,y*b.y,z*b.z};}
  V& operator+=(V b){x+=b.x;y+=b.y;z+=b.z;return *this;}
  V& operator*=(float s){x*=s;y*=s;z*=s;return *this;}
};
inline V vmin(V a,V b){return {min(a.x,b.x),min(a.y,b.y),min(a.z,b.z)};}
inline V vmax(V a,V b){return {max(a.x,b.x),max(a.y,b.y),max(a.z,b.z)};}
inline V absv(V a){return {abs(a.x),abs(a.y),abs(a.z)};}
inline V mixv(V a,V b,float t){return a+(b-a)*t;}
inline float dot(V a,V b){ return a.x*b.x+a.y*b.y+a.z*b.z; }
inline V cross(V a,V b){return {a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
inline float len(V v){return sqrtf(dot(v,v));}
inline V unit(V a){return a*(1.f/max(1e-10f,len(a)));}
const V UP(0,1,0), FRONT(0,0,1), SUN=unit(V(-.44f,.69f,-.57f));
// Cross sections are sampled much more finely than a leaf can become on
// screen, preserving margin teeth without evaluating trigonometry per ray.
struct Slice{float lo,hi,c,k;};
Slice shapes[kinds][resolution+1];
void initShapes(){
  for(int type=0;type<kinds;type++)for(int s=0;s<=resolution;s++){
    float y=s/(float)resolution;
    float petiole=(type==5?.10f:(type==6||type==3?.19f:.12f));
    float t=sat((y-petiole)/(1-petiole));
    float f=max(0.f,sinf(t*pi)),w=0,serr=.034f,teeth=26;
    switch(type){
      case 0: w=powf(f,.575f)*powf(1-t,.18f)*(1.08f+.046f*sinf(t*8.f));teeth=28;serr=.078f;break;
      case 1: w=powf(f,.71f)*powf(1-t,.36f)*(1.34f-.11f*t);serr=.044f;break;
      case 2: w=powf(f,.64f)*(.89f+.20f*t);serr=.013f;teeth=13;break;
      case 3: w=powf(f,.39f)*powf(1-t,.77f)*1.51f;serr=.04f;teeth=29;break;
      case 4: w=powf(f,.46f)*(.54f+.71f*t)*(.57f+.49f*powf(fracSin(t*26.f+.68f*sinf(9.f*t)),.43f));serr=.009f;teeth=11;break;
      case 5: w=powf(f,.79f);teeth=25;serr=.052f;break;
      case 6: w=powf(f,.44f)*(.70f+.32f*fracSin(t*17.f+1.97f))*(1.51f-1.42f*t);teeth=13;serr=.065f;break;
      default:w=powf(f,.48f)*powf(1-t,.66f)*(1.56f-.41f*t);teeth=22;serr=.066f;
    }
    const float c=.024f*sinf(t*5.f)*(1-t);
    auto edge=[&](float a){
      float sw=sat(fract(t*teeth+a+.18f*sinf(t*23.f+a))*1.16f);
      return min(1.02f,w*(1-serr*(sw+.31f*fract(t*teeth*2.7f+a))+.023f*sinf(t*24+a*9.1f)+.031f*sinf(t*9.6f+a*6.28f)));
    };
    float widthL=edge(0.f), widthR=edge(.37f);
    shapes[type][s]={-max(.019f,widthL)+c,max(.019f,widthR)+c,c,t};
  }
}
struct Ray {
  V o,d,inv;
  Ray(V a,V b):o(a),d(b){
    inv=V(1.f/(d.x+1e-14f),1.f/(d.y+1e-14f),1.f/(d.z+1e-14f));
  }
};
struct Box{
  V lo=V(1.e20f),hi=V(-1.e20f);
  void grow(V p){lo=vmin(lo,p); hi=vmax(hi,p);}
  void grow(Box other){lo=vmin(lo,other.lo);hi=vmax(hi,other.hi);}
  bool hit(const Ray &r,float t) const {
    const V a=(lo-r.o)*r.inv, b=(hi-r.o)*r.inv, p=vmin(a,b), q=vmax(a,b);
    return max(0.f,max(p.x,max(p.y,p.z)))<=min(t,min(q.x,min(q.y,q.z)));
  }
};
struct Item{
  V a,b,c; float param0,param1,param2,param3,param4;
  // Leaf: origin, axial vector, width vector, type, tint, curl, tilt, phase.
  // Wood: origin, axial vector, zero, -1, tint, start/end radius, depth.
};
static_assert(sizeof(Item)==14*sizeof(float),"binary struct differs");
struct Hit {
  float dist=1.e7f,u=0,v=0;
  int prim=-1;
};
struct Primitive{
  Item m;
  Box bbox;
  V center,n,s,t;
  float ell,invlen2;
  Primitive(const Item&i):m(i){
    ell=len(i.b); invlen2=1.f/max(dot(i.b,i.b),1e-16f);center=i.a+i.b*.5f;
    if(m.param0>=0){
      n=unit(cross(i.c,i.b));
      const V p=unit(cross(i.b,n)),q=unit(cross(n,i.c));
      s=p*(2.f/max(1e-8f,dot(p,i.c)));
      t=q*(1.f/max(1e-8f,dot(q,i.b)));
      V half=(absv(i.b)+absv(i.c)*1.08f)*.5f+V(.00015f);
      bbox.grow(center-half);bbox.grow(center+half);
    } else {
      n=unit(m.b);
      V half=absv(m.b)*.5f+V(max(m.param2,m.param3));
      bbox.grow(center-half);bbox.grow(center+half);
    }
  }
  bool hit(const Ray&r,Hit&h,int k,float eps) const {
    const V o=r.o-m.a;
    if(m.param0>=0) {
      const float dn=dot(r.d,n);
      if(abs(dn)<1.e-6f)return false;
      const float z=-dot(o,n)/dn;
      if(z<=eps||z>=h.dist)return false;
      const V p=o+r.d*z;
      float v=dot(p,t); if(v<0||v>=1)return false;
      float u=dot(p,s);
      auto sh=shapes[(int)m.param0][int(v*resolution)];
      if(u<sh.lo||u>sh.hi)return false;
      h={z,u,v,k};return true;
    }
    // Finite tapered cylinder with a soft end cap. Width follows the
    // cambium rather than changing in discrete steps at every fork.
    float b=dot(r.d,n),e=dot(o,n),f=dot(o,r.d);
    float v=sat((e-b*f)/(ell*max(1e-8f,1-b*b)));
    const V c=o-m.b*v;
    float z=-dot(c,r.d),rad=mixf(m.param2,m.param3,v);
    if(z+rad<=eps||z-rad>=h.dist)return false;
    const V miss=c+r.d*z;
    float delta=rad*rad-dot(miss,miss);
    if(delta<0)return false;
    z-=sqrtf(delta)/max(.4f,sqrtf(max(0.f,1.f-b*b)));
    if(z<=eps||z>=h.dist)return false;
    v=sat((e+z*b)/ell);
    h={z,0,v,k}; return true;
  }
};
struct Node{Box b;int begin=0,count=0,axis=0,l=-1,r=-1;};
struct Scene{
  vector<Primitive> geom;
  vector<int> order;
  vector<Node> nodes;
  int build(int begin,int end){
    int idx=nodes.size();
    Node N;
    Box c;
    for(int k=begin;k<end;k++){
      auto& p=geom[order[k]];
      N.b.grow(p.bbox);c.grow(p.center);
    }
    nodes.push_back(N);
    if(end-begin<=6){
      nodes[idx].begin=begin;nodes[idx].count=end-begin;
      return idx;
    }
    V r=c.hi-c.lo;int a=(r.x>r.y?0:1); if(r.z>r[a])a=2;
    int m=(end+begin)/2;
    nth_element(order.begin()+begin,order.begin()+m,order.begin()+end,[&](int i,int j){return geom[i].center[a]<geom[j].center[a];});
    nodes[idx].axis=a;
    int left=build(begin,m),right=build(m,end);
    nodes[idx].l=left; nodes[idx].r=right;return idx;
  }
  void load(const char *file){
    ifstream in(file,ios::binary);Item p;
    while(in.read((char*)&p,sizeof(p))) if(len(p.b)>.00001f) geom.emplace_back(p);
    order.resize(geom.size());iota(order.begin(),order.end(),0);
    nodes.reserve(geom.size());build(0,geom.size());
  }
  bool trace(const Ray&r, Hit& h, int avoid=-1, bool test=false, float eps=.0001f)const{
    int stack[64],head=1;stack[0]=0;
    while(head){
      auto& node=nodes[stack[--head]];
      if(!node.b.hit(r,h.dist))continue;
      if(node.count){
        for(int i=node.begin;i<node.begin+node.count;i++){
          int id=order[i];
          if(id!=avoid&&geom[id].hit(r,h,id,eps)&&test)return true;
        }
      } else {
        const bool flip=r.d[node.axis]<0;
        stack[head++]=flip?node.l:node.r;
        stack[head++]=flip?node.r:node.l;
      }
    }
    return h.prim>=0;
  }
};
static const V pigments[8]={
  V(.118,.192,.032),V(.116,.172,.037),V(.13,.21,.048),V(.143,.214,.045),
  V(.112,.182,.027),V(.091,.165,.029),V(.13,.188,.03),V(.111,.198,.046)
};
float fineNoise(float x,float y) {
  int i=floorf(x),j=floorf(y);
  float u=fract(x),v=fract(y);
  u=u*u*(3.f-2.f*u);v=v*v*(3.f-2.f*v);
  auto h=[](int x,int y){return (hash32(19199u*x+77777u*y)>>8)/16777216.f;};
  return mixf(mixf(h(i,j),h(i+1,j),u),mixf(h(i,j+1),h(i+1,j+1),u),v);
}
struct Surface{V albedo,n; float translucence=1.f,cuticle=1.f;};
Surface surface(const Primitive&g,Hit h,const Ray&r,int detail){
  const Item&m=g.m;
  if(m.param0<0){
    V p=r.o+r.d*h.dist-m.a;
    V n=unit(p-m.b*h.v);
    float v=.86f+.23f*fracSin(dot(n,V(9,17,14))+h.v*5.4f);
    V c=m.param4>2?V(.139f,.113f,.048f):V(.09f,.074f,.052f);
    return {c*(v*m.param1),n,0,.1f};
  }
  auto sh=shapes[int(m.param0)][int(h.v*resolution)];
  const float v=sh.k,u=h.u-sh.c,x=abs(u),seed=m.param4;
  V n=g.n;
  const float tilt=m.param3, curl=m.param2;
  float albedo=m.param1;
  float len=(.81f+.38f*seed),q=(v-.32f)*len;
  const float ribPhase=v*(11.22f+.63f*sinf(2.4f*v))-x*(2.5f+1.8f*v)+1.2f*x*x+(u>0?.16f:-.16f)+.11f*sinf(v*18.f+seed)+.38f*seed;
  const float ridges=cosf(ribPhase*2.f*pi);
  const float slopeU=(u>0?1.f:-1.f)*(.21f+.092f*ridges)+tilt*2.f*q;
  const float slopeV=curl*5.f*q+u*tilt+.049f*sinf(ribPhase*2.f*pi);
  n=unit(n-unit(m.c)*slopeU-unit(m.b)*slopeV);
  V base=pigments[int(m.param0)];
  float translucence=.76f+.17f*seed;
  if(v<.001f){
    base=V(.202f,.206f,.058f);translucence=.1f;
  } else {
    float rib=1-ease(.007f,.039f,x*(.5f+v));
    float sideRib=(1-ease(.009f,.051f,abs(fract(ribPhase)-.5f)))*(1-.54f*x);
    albedo*=1+.074f*ridges+.14f*sideRib;
    if(detail>0){
      float grain=(fineNoise(411*u+73*seed,639*v)-.5f);
      float venules=abs(sinf(145*u+cosf(ribPhase*4)+v*47+seed*3.f));
      float mottle=fineNoise(9*u+52*seed,24*v);
      float damage=ease(.78f,.98f,fineNoise(25*u+91*seed,53*v));
      float cells=1-ease(.01f,.57f,venules);
      float blemish=ease(.64f,.9f,fineNoise(63*u+seed,87*v))*damage;
      albedo*=.875f+.257f*mottle+.098f*cells+.141f*grain-.46f*blemish;
      base=mixv(base,V(.24f,.16f,.034f),sat(blemish+damage*.38f));
    }
    base=mixv(base,V(.32f,.351f,.092f),sat(.64f*rib+.24f*sideRib));
    translucence*=1.f-.35f*rib;
  }
  return {base*albedo,n,translucence,.4f+.6f*seed};
}
float exposure(const Scene&scene,V p,V dir,int avoid,float limit) {
  Hit h;h.dist=limit;
  return scene.trace(Ray(p,dir),h,avoid,true)?0.f:1.f;
}
V light(const Scene&scene,const Ray&r,Hit h,int mode,int rays,RNG&rng){
  const auto& g=scene.geom[h.prim];
  V p=r.o+r.d*h.dist;
  auto s=surface(g,h,r,mode>=2?1:0);
  V n=s.n;
  if(dot(n,r.d)>0)n*= -1.f;
  const bool leaf=g.m.param0>=0;
  if(mode==6){
    // Isolated lamina normals in the sprig tangent frame. These remain
    // relightable from either side as a player walks around a crown.
    if(n.z<0)n*= -1.f;
    float ao=.66f;
    if(rays>0){
      const float phase=rng()*2.f*pi;
      float vis=0.f;
      for(int k=0;k<rays;k++) {
        float a=phase+k*2.39996323f;
        V d=unit(V(cosf(a),sinf(a),.41f+rng()*.92f));
        vis+=exposure(scene,p,d,h.prim,.36f);
      }
      ao=.69f+.31f*vis/rays;
    }
    const float chlorophyll=leaf?sat(.593f*s.albedo.y/.18f)*ao:.048f;
    return V(.5f+.5f*n.x,.5f+.5f*n.y,chlorophyll);
  }
  if(mode==3){
    return s.albedo*(1.41f+.11f*n.y-.19f*n.x);
  }
  if(mode==2){
    float lam=abs(dot(n,unit(V(-.32f,.5f,.77f))));
    float gain=.26f+.9f*lam;
    if(rays>0){
      V d=unit(V(rng()-.5f,.48f+rng()*.31f,.12f+rng()*.74f));
      gain*=.71f+.33f*exposure(scene,p,d,h.prim,.44f);
    }
    return s.albedo*gain+V(.22f,.23f,.16f)*powf(lam,38.f)*s.cuticle;
  }
  float skyvis=0.f;
  const float offAngle=rng()*6.2831853f;
  for(int i=0;i<rays;i++){
    const float nY=sqrtf((i+rng())/rays);
    const float len=sqrtf(max(0.f,1.f-nY*nY));
    const float a=offAngle+i*2.39996323f;
    const V d(len*cosf(a),nY,len*sinf(a));
    skyvis+=exposure(scene,p,d,h.prim,9.f);
  }
  skyvis=rays?skyvis/rays:sat(.48f+p.y*.021f);
  float level=(mode==1?.204f:.012f)+(mode==1?.722f:.357f)*skyvis;
  V ambient=V(.78f,.91f,1.22f)*(level*(.65f+.26f*n.y));
  ambient+=V(.002f,.005f,.0015f)*sat(1.f-n.y);
  const V sun=mode==1?unit(V(-.68f,.78f,.42f)):SUN;
  const float direct=exposure(scene,p,unit(sun+V(rng()-.5f,rng()-.5f,rng()-.5f)*.0093f),h.prim,45.f);
  const float cosL=dot(n,sun);
  const float trans=max(0.f,-cosL)*s.translucence;
  const float diff=max(0.f,cosL);
  const float forward=square(max(0.f,dot(r.d,sun)));
  V out=ambient*s.albedo;
  out+=s.albedo*(V(1.11f,1.03f,.88f)*diff+V(.93f,1.05f,.72f)*(trans*(.71f+.58f*forward)))*(direct*1.12f);
  if(leaf){
    V halfv=unit(sun-r.d);
    float glint=powf(sat(dot(n,halfv)),68.f);
    float sheen=square(1.f-sat(-dot(r.d,n)));
    out+=(mode==1?V(1.05f,1.02f,.86f):V(.78f,.85f,.86f))*((.41f+.54f*sheen)*glint*direct*s.cuticle);
    out+=V(.011f,.025f,.039f)*(skyvis*sheen);
  }
  return out;
}
inline unsigned char encode(float x){
  const float a=x<.0031308f?x*12.92f:1.055f*powf(max(0.f,x),1.f/2.4f)-.055f;
  return (unsigned char)(sat(a)*255.f+.5f);
}
struct Probe {V origin,dir,side;};
int probes(const Scene&scene,const char*input,const char*output,int samples,int threads){
  vector<Probe> sites; ifstream in(input,ios::binary); Probe pr;
  while(in.read((char*)&pr,sizeof(pr))) sites.push_back(pr);
  vector<unsigned char> data(5*sites.size());
  const V sun[4]={SUN,V(-SUN.z,SUN.y,SUN.x),V(-SUN.x,SUN.y,-SUN.z),V(SUN.z,SUN.y,-SUN.x)};
  #pragma omp parallel for schedule(dynamic,32) num_threads(threads)
  for(int i=0;i<int(sites.size());i++){
    RNG R{hash32(34523u+i)};
    Probe p=sites[i];
    float sum[5]={};
    for(int k=0;k<samples;k++){
      V q=p.origin+p.dir*(.15f+.8f*R())+p.side*((R()-.5f)*.76f);
      float az=2*pi*R(),y=sqrtf(R()),r=sqrtf(1-y*y);
      V sky(cosf(az)*r,y,sinf(az)*r);
      sum[0]+=exposure(scene,q+sky*.087f,sky,-1,18.f);
      for(int j=0;j<4;j++){
        V dir=unit(sun[j]+V(R()-.5f,R()-.5f,R()-.5f)*.063f);
        sum[j+1]+=exposure(scene,q+dir*.076f,dir,-1,19.f);
      }
    }
    for(int j=0;j<5;j++)data[5*i+j]=(unsigned char)(255.f*sum[j]/samples+.5f);
  }
  ofstream out(output,ios::binary);out.write((char*)data.data(),data.size());
  return out.good()?0:1;
}

int main(int argc,char**argv){
  if(argc<13){fprintf(stderr,"usage: ray in out side spp shadowRays mode ox oy oz spanX spanY threads [yaw pitch fov]\n");return 2;}
  initShapes();
  Scene scene;scene.load(argv[1]);
  int side=atoi(argv[3]),spp=atoi(argv[4]),rays=atoi(argv[5]),mode=atoi(argv[6]);
  V center(atof(argv[7]),atof(argv[8]),atof(argv[9]));
  float w=atof(argv[10]),h=atof(argv[11]); int threads=atoi(argv[12]);
  if(mode==5&&argc>13) return probes(scene,argv[13],argv[2],spp,threads);
  int sy=side, sx=side;
  bool perspective=argc>=16;
  float yaw=perspective?atof(argv[13]):0, pitch=perspective?atof(argv[14]):0;
  if(perspective){sx=(int)(side*1.78f); h=tanf(atof(argv[15])*.5f)*2.f;w=h*sx/sy;}
  V F=unit(V(-sinf(yaw)*cosf(pitch),sinf(pitch),-cosf(yaw)*cosf(pitch)));
  V R=unit(cross(F,UP)),U=unit(cross(R,F));
  vector<unsigned char> data(sx*sy*4);
  #pragma omp parallel for schedule(dynamic,4) num_threads(threads)
  for(int y=0;y<sy;y++){
    for(int x=0;x<sx;x++){
      const int i=y*sx+x;
      RNG rand{hash32(43217u+i)};
      V colour;
      float total=0;
      for(int sm=0;sm<spp;sm++){
        float u=((x+(sm+rand())/spp)/sx-.5f)*w;
        float v=(.5f-(y+fract((sm*.618033988f)+rand()*.31f))/sy)*h;
        V offset=R*u+U*v;
        Ray ray(perspective?center:center+offset-F*36.f,perspective?unit(F+offset):F);
        Hit q;
        if(scene.trace(ray,q)){
          colour+=light(scene,ray,q,mode,rays,rand);
          total++;
        } else if(perspective){
          float cosS=sat(dot(ray.d,SUN));
          V sky=mixv(V(.72f,.81f,.89f),V(.12f,.31f,.68f),sat(ray.d.y));
          sky+=V(1,.93f,.74f)*(6.f*powf(cosS,1000.f)+.13f*powf(cosS,10.f));
          colour+=sky;total++;
        }
      }
      if(total>0){
        colour*=1.f/total;
        if(mode==6){
          data[i*4]=int(255.f*sat(colour.x)+.5f);
          data[i*4+1]=int(255.f*sat(colour.y)+.5f);
          data[i*4+2]=int(255.f*sat(colour.z)+.5f);
        } else {
          data[i*4]=encode(colour.x);data[i*4+1]=encode(colour.y);data[i*4+2]=encode(colour.z);
        }
        data[i*4+3]=int(255.f*total/spp+.5f);
      }
    }
  }
  ofstream out(argv[2],ios::binary);out.write((char*)data.data(),data.size());
  return out.good()?0:1;
}
