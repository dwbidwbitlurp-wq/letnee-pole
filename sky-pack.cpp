// Offline atmospheric model for «Летнее поле». Rebuild from the project root:
//   mkdir -p .sky-build && cd .sky-build
//   c++ -std=c++17 -O3 -ffp-contract=off -fopenmp ../sky-bake.cpp -o sky-bake
//   c++ -std=c++17 -O3 -ffp-contract=off ../sky-pack.cpp -o sky-pack
//   ./sky-bake 768 24 && ./sky-pack && cp sky-atlas.js ../dist/
// No external textures or dependencies. -fopenmp is optional; the bake can
// run on one thread. GCC 14.2, fixed RNG seeds. The game itself needs no compiler.
//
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
 f<<"  upper: '"<<base64(high)<<"',\n";
 f<<"  distant: '"<<base64(bank)<<"',\n";
 f<<"  pattern: '"<<base64(small)<<"',\n";
 f<<"  cirrus: '"<<base64(cirrus)<<"',\n";
 f<<"  volume: '"<<base64(packed)<<"'\n};\n";
 fprintf(stderr,"%.2f MiB compressed; %.2f MiB atlas js\n",(small.size()+packed.size()+cirrus.size()+bank.size()+high.size()+occupied.size())/1048576.,double(f.tellp())/1048576.);
}
