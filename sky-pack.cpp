#include <cstdio>
#include <cmath>
#include <cstdint>
#include <cstdlib>
#include <vector>
#include <array>
#include <string>
#include <algorithm>
#include <fstream>
#include <cassert>
#include <iostream>
using namespace std;
using u8=uint8_t;
using u32=uint32_t;
using Bytes=vector<u8>;
Bytes read(const char* path){ifstream f(path,ios::binary|ios::ate);auto size=f.tellg();Bytes data(size);f.seekg(0,ios::beg);f.read((char*)data.data(),size);return data;}
void save(const char* path,Bytes&v){ofstream f(path,ios::binary);f.write((char*)v.data(),v.size());}
void var(Bytes&a,size_t k){while(k>127){a.push_back((k&127)|128);k>>=7;}a.push_back((u8)k);}
string base64(Bytes const &v){
 constexpr char map[]="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
 string r;r.reserve((v.size()+2)/3*4);
 for(size_t i=0;i<v.size();i+=3){
   unsigned val=(v[i]<<16)|((i+1<v.size()?v[i+1]:0)<<8)|(i+2<v.size()?v[i+2]:0);
   r+=map[(val>>18)&63];r+=map[(val>>12)&63];
   r+=i+1<v.size()?map[(val>>6)&63]:'=';r+=i+2<v.size()?map[(val)&63]:'=';
 }
 return r;
}
float sat(float v){return min(1.f,max(0.f,v));}
float lerp(float a,float b,float t){return a+(b-a)*t;}
u32 hash32(u32 n){n^=n>>16;n*=0x7feb352dU;n^=n>>15;n*=0x846ca68bU;n^=n>>16;return n;}
float fbm(float x,float z,int seed,int octaves,int base=4,float gain=.565f){
 float sum=0,w=1,power=0;
 for(int k=0;k<octaves;k++){
    int grid=base<<k;
    float xx=x*grid,zz=z*grid;
    int a=floorf(xx),b=floorf(zz);
    float tx=xx-a,tz=zz-b;tx=tx*tx*(3-2*tx);tz=tz*tz*(3-2*tz);
    auto h=[&](int i,int j){return float(hash32(u32((i+16*grid)%grid)*0xa1f7e433u+u32((j+16*grid)%grid)*0x4d13a29bu+seed*0xf721bd1u+u32(k)*0x3f11282bu))*(1.f/2147483648.f)-1.f;};
    sum+=w*lerp(lerp(h(a,b),h(a+1,b),tx),lerp(h(a,b+1),h(a+1,b+1),tx),tz);
    power+=w*w;w*=gain;
 }
 return sum*.70f/sqrtf(power);
}
// Cirrus uncinus: long wind-combed fallstreaks with gently curling tails.
// Their moisture excess/deficit is defined in a large periodic horizontal
// layer, not in camera space. Two gutter rows keep linear sampling seamless.
Bytes makeIceStrands() {
 constexpr int W=1024,H=128;constexpr double span=65536.;
 static constexpr double fields[][8]={
    {9028, -19351, 2900, 848, +0.001, +0.372, +0.678, +0.11749},
    {-12162, -8053, 7846, 805, -0.194, +0.013, +0.577, +0.20864},
    {-8206, -17641, 5783, 839, +0.127, +0.338, +5.678, +0.0738},
    {1892, -28057, 3437, 854, -0.036, +0.389, +2.022, +0.21025},
    {-7268, -2391, 3246, 604, -0.066, +0.599, +1.772, -0.09637},
    {3375, -14127, 4415, 831, -0.307, -0.041, +5.325, +0.05419},
    {-7807, -2430, 2373, 643, +0.107, +0.712, +0.775, -0.05852},
    {16520, -17367, 7777, 803, +0.158, -0.747, +1.041, +0.07806},
    {-6873, -2351, 7447, 417, +0.074, +0.164, +3.635, +0.03071},
    {-8072, -2467, 6544, 823, -0.094, -0.667, +1.709, +0.03157},
    {-7960, -1806, 2790, 486, -0.258, +0.194, +4.369, -0.02734},
    {-5288, -2722, 6192, 575, -0.13, +0.23, +3.307, +0.08161},
    {-3017, -12988, 3039, 758, +0.297, -0.717, +3.491, +0.1102},
    {-23773, -5435, 5227, 817, +0.111, +0.559, +0.504, +0.15692},
    {3604, -23706, 2288, 580, -0.069, +0.36, +1.329, -0.15043},
    {3019, -26325, 1653, 206, -0.196, +0.532, +2.862, +0.18605},
    {-10799, -16339, 1001, 187, +0.197, +0.484, +5.321, -0.14},
    {-9153, -21567, 2201, 167, +0.156, -0.2, +0.484, -0.09188},
    {546, -10004, 1287, 131, -0.225, -0.476, +1.24, +0.17851},
    {-7784, -2683, 2687, 293, +0.081, +0.543, +4.311, -0.01},
    {2161, -21806, 2875, 221, -0.224, +0.239, +5.368, +0.11957},
    {4788, -22735, 1946, 156, +0.117, -0.455, +6.156, -0.12289},
    {-10701, -14965, 2932, 139, -0.1, -0.675, +5.913, +0.11395},
    {-12313, -17639, 2085, 238, +0.023, -0.513, +4.97, +0.09592},
 };
 Bytes result(W*H);
 for(int j=0;j<H;j++)for(int i=0;i<W;i++){
   double x=((j+125)%126+.5)*span/126.,z=(i+.5)*span/W,water=0.;
   for(const auto& e:fields){
     double dx=remainder(x-e[0],span),dz=remainder(z-e[1],span);
     const double scale=1./sqrt(1.+e[4]*e[4]);
     double u=(dx+e[4]*dz)*scale/e[2];
     if(abs(u)>2.43)continue;
     double v=(dz-e[4]*dx)*scale/e[3]-e[5]*(u*u-.25)-.13*sin(2.35*u+e[6]);
     double r=u*u+v*v;if(r>=5.9)continue;
     double t=clamp((r-2.2)/3.7,0.,1.);
     water+=e[7]*exp(-1.25*r)*(1.-t*t*(3.-2.*t));
   }
   int q=int(round(clamp(water/.28,-1.,1.)*127.));
   result[j*W+i]=u8(q<0?256+q:q);
 }
 return result;
}
int main(int argc,char**argv){
 const int N=argc>1?atoi(argv[1]):768,H=argc>2?atoi(argv[2]):24,S=256;
 const float step=620.f/H;
 Bytes data=read("sky-volume.raw"),ground=read("sky-ground.raw"),small,packed;
 assert(data.size()==size_t(N*N*H*2));
 Bytes cirrus(S*S),sky(S*S*4),distant=read("sky-distant.raw"),bank;
 // Seedless, tileable wind shear in the thin, high cloud deck.
 for(int i=0;i<S;i++)for(int j=0;j<S;j++){
    float x=(j+.5f)/S,z=(i+.5f)/S;
    float qx=.078f*fbm(x,z,204,5,4,.65),qz=.102f*fbm(x,z,-40,4,3);
    float u=x+qx,v=z+qz;
    float n=fbm(u,v,73,7,5,.59);
    float w=fbm(x+qx*.55f,z+qz*.48f,153,5,3);
    float f=.5f+.50f*n+.30f*w;
    cirrus[i*S+j]=int(sat(f)*255+.5f);
    int sx=int((j+.5f)*N/S),sz=int((i+.5f)*N/S);
    float v1=0,v2=0,l=0,occ=0;
    for(int k=0;k<H;k++){
      int at=((k*N+sz)*N+sx)*2;
      if(data[at]==0) continue;
      float amp=data[at]/255.f,density=amp*amp,light=(float)data[at+1]/data[at];
      float a=1-expf(-density*step*.021);
      if(k*2<H) v1+=(1-v1)*a;else v2+=(1-v2)*a;
      l+=(1-occ)*a*light;occ+=(1-occ)*a;
    }
    int a=(i*S+j)*4;
    sky[a]=ground[i*S+j];
    sky[a+1]=u8(sat(v1)*255+.5f);
    sky[a+2]=u8(sat(v2)*255+.5f);
    sky[a+3]=u8(sat(l)*255+.5f);
 }
 // One bit per 37.5 m column. A clear column must be empty at every
 // height; a maximum, rather than a filtered average, is essential.
 const int bytesPerMap=S*S/8;
 Bytes occupied(3*bytesPerMap);
 for(int k=0;k<H;k++)for(int z=0;z<N;z++)for(int x=0;x<N;x++){
    if(data[((k*N+z)*N+x)*2]==0)continue;
    int slot=(z*S/N)*S+(x*S/N);
    occupied[slot>>3]|=1<<(slot&7);
    if(k>=8)occupied[bytesPerMap+(slot>>3)]|=1<<(slot&7);
    if(k>=14)occupied[2*bytesPerMap+(slot>>3)]|=1<<(slot&7);
 }
 auto encode=[](Bytes &src,Bytes &dst,int stride){
   size_t n=src.size()/stride;
   auto empty=[&](size_t k){for(int c=0;c<stride;++c)if(src[k*stride+c])return false;return true;};
   for(size_t i=0;i<n;){
     size_t j=i;
     while(j<n&&empty(j))++j;
     if(j==n)break;
     var(dst,j-i);i=j;
     while(j<n&&!empty(j))++j;
     var(dst,j-i);
     dst.insert(dst.end(),src.begin()+i*stride,src.begin()+j*stride);
     i=j;
   }
 };
 Bytes strands=makeIceStrands(),fibres;encode(strands,fibres,1);
 Bytes upper=read("sky-upper.raw"),high;
 encode(upper,high,4);
 encode(distant,bank,2);encode(data,packed,2);encode(sky,small,4);
 save("sky-cirrus.raw",cirrus);save("sky-pattern.raw",sky);
 ofstream f("sky-atlas.js",ios::binary);
 f<<"/* Upper meadow: offline-baked cloud medium.\n"
    " * Density and premultiplied daylight in 3D; direct solar coverage in 2D.\n"
    " * Sparse varint runs over row-major voxels, embedded for offline play.\n"
    " */\nwindow.MeadowSkyAtlas = {\n  size: "<<N<<", depth: "<<H<<",\n";
 f<<"  occupied: '"<<base64(occupied)<<"',\n";
 f<<"  fibres: '"<<base64(fibres)<<"',\n";
 f<<"  upper: '"<<base64(high)<<"',\n";
 f<<"  distant: '"<<base64(bank)<<"',\n";
 f<<"  pattern: '"<<base64(small)<<"',\n";
 f<<"  cirrus: '"<<base64(cirrus)<<"',\n";
 f<<"  volume: '"<<base64(packed)<<"'\n};\n";
 fprintf(stderr,"%.2f MiB compressed; %.2f MiB atlas js\n",(small.size()+packed.size()+cirrus.size()+bank.size()+high.size()+occupied.size()+fibres.size())/1048576.,double(f.tellp())/1048576.);
}
