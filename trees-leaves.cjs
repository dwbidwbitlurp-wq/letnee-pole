/*
 * The blade data are anatomical signals, not a photograph or a lit sprite.
 * Eight growth habits × four specimens. Petioles meet a curving midrib; veins
 * taper and fork toward marginal teeth. Minor veins loop around the islands
 * of mesophyll. A few edges have frost scars or tiny insect bites.
 *
 * Channels: red chlorophyll concentration, green vascular tissue thickness,
 * blue microscopic relief, alpha silhouette. The walking renderer reconstructs
 * front reflectance and transmission independently under its actual sunlight.
 */
'use strict';
const {floor,sqrt,sin,cos,min,max,abs,pow,PI,exp}=Math;
const sat=x=>x<0?0:x>1?1:x;
function smooth(a,b,x){const q=sat((x-a)/(b-a));return q*q*(3-2*q);}
function hash(x,y,k){
  let h=(Math.imul(x,0x68e31da4)^Math.imul(y,0xb5297a4d)^Math.imul(k,0x1b56c4e9))|0;
  h=Math.imul(h^(h>>>16),0x7feb352d);h=Math.imul(h^(h>>>15),0x846ca68b);
  return ((h^(h>>>16))>>>0)/4294967296;
}
function noise(x,y,k){
  const u=floor(x),v=floor(y);
  const a=smooth(0,1,x-u),b=smooth(0,1,y-v);
  return (1-b)*((1-a)*hash(u,v,k)+a*hash(u+1,v,k))+b*((1-a)*hash(u,v+1,k)+a*hash(u+1,v+1,k));
}
function widthAt(type,t){
  const f=max(0,sin(PI*t));
  switch(type) {
    case 0:return pow(f,.575)*pow(1-t,.18)*(1.08+.046*sin(8*t));
    case 1:return pow(f,.71)*pow(1-t,.3)*(1.24-.08*t);
    case 2:return pow(f,.61)*(.91+.14*t);
    case 3:return pow(f,.372)*pow(1-t,.537)*1.393;
    case 4:return pow(f,.437)*(.52+.705*t)*(.66+.39*pow(.5+.5*sin(t*26+.68*sin(9*t)),.36));
    case 5:return pow(f,.798);
    case 6:return pow(f,.417)*(.8+.24*sin(t*17+1.97))*(1.482-1.312*t);
    default:return pow(f,.46)*pow(1-t,.6)*(1.44-.286*t);
  }
}
function blade(tileW,tileH,type,variant,pixels,stride,ox,oy) {
  const seed=4171+type*41+variant*17;
  const rand=(n,a=0,b=1)=>a+hash(n,4,seed)*(b-a);
  const pet=[.115,.139,.129,.19,.12,.085,.189,.146][type]*rand(4,.91,1.08);
  const warp=rand(7,-.082,.082), lean=rand(6,-.143,.164);
  const tooth=[.078,.047,.015,.048,.009,.057,.066,.074][type];
  const ribs=[11,10,8,7,5,13,7,9][type]+floor(rand(14,-1,1.9));
  const baseline=rand(13,.438,.621), broad=rand(12,.931,1.038);
  const serration=[2.6,2.25,2.05,3.8,2,2.25,3,2.13][type]*ribs;
  // Irregular punctures on the thin outer part of an occasional leaf.
  const nibs=variant===0?0:variant===1?1:variant===2?3:6;
  const marks=[];
  for(let n=0;n<nibs;n++){
    const t=rand(n*31+21,.08,.91), s=rand(n*53+7)>.5?1:-1;
    const r=rand(n*11+23,.014,.096);
    marks.push({t,x:widthAt(type,t)*broad*s*rand(n*37+42,.68,1.043),r,aspect:rand(n+173,.62,1.47)});
  }
  for(let j=0;j<tileH;j++) {
    const v=((tileH-.5-j)/tileH-.034)/.93;
    if(v<0||v>1)continue;
    const t=sat((v-pet)/(1-pet));
    const a=warp*sin(t*5.8)+lean*t*t+.013*sin(9*t+seed)*sin(2.7*t);
    const ww=widthAt(type,t)*broad;
    const c=t*serration+.26*sin(t*13+seed)+.12*sin(t*37+.2*seed);
    for(let i=0;i<tileW;i++) {
      const u=((i+.5)/tileW-.5)/.435;
      const x=u-a, side=x<0?-1:1, d=abs(x);
      const sw=c+.254*side+.09*sin(t*47+seed+side);
      const f=sw-floor(sw);
      const saw=sat(f*1.081)*(.71+.42*hash(floor(sw),side,seed));
      const asym=.964+side*.046*sin(4*t+seed*.37)+.016*sin(19*t+.48*seed+side);
      const end=max(.012*(1-v)+.002,min(1.013,ww*asym*(1-tooth*saw)+.005*sin(93*t)));
      if(d>end+.007)continue;
      let alpha=smooth(-.005,.006,end-d);
      const edge=1-smooth(.008,.066,end-d);
      const stress=smooth(.75,.99,d/max(.002,end));
      const mottled=noise(6*x,20*t,seed+7)-.5;
      const grain=hash(i,j,seed+13)-.5;
      const cell=noise(82*x,183*t,seed+61)-.5;
      let damaged=0;
      for(const mark of marks) {
        const yy=(t-mark.t)*3.42;
        if(abs(yy)>1.64*mark.r)continue;
        const dx=(x-mark.x)*mark.aspect;
        const q=sqrt(dx*dx+yy*yy)/mark.r+cell*.42;
        damaged=max(damaged,1-smooth(1,1.58,q));
        if(q<1.17)alpha*=smooth(.92,1.07,q);
      }
      if(alpha<.001)continue;
      // The side veins fan from their nodes. Neighbouring ribs are not
      // mirrored: their emergence on opposite sides is slightly alternate.
      const bend=d*(.176+.14*t)-d*d*(.060+.025*cos(t*5.5));
      const root=(t-bend)*ribs;
      const path=root+.169*side+.23*sin(root*.76+side+seed*.51)+.035*sin(d*12+t*7+seed);
      const ribD=abs(path-Math.round(path));
      const margin=sat(d/max(.001,end));
      const lateral=(1-smooth(.009,.058,ribD))*(1-.38*margin);
      const central=1-smooth(.004,.041-.023*t,d);
      const skeleton=max(central,lateral*.79);
      const flutter=.12*noise(d*17,t*33,seed-5);
      const fork=(d+.29*t)*17+(.62+.33*sin(path*1.54))*sin(path*5.85)+flutter;
      const f2=abs(fork-Math.round(fork));
      const network=(1-smooth(.018,.125,f2))*(1-smooth(.29,.571,ribD));
      const ridge=cos(path*PI*2);
      const patch=noise(18*x+1.6*mottled,47*t,seed+93);
      const speck=smooth(.724,.928,patch+.12*grain);
      let chl=baseline-.23*skeleton-.053*network-.071*edge-.065*stress-
        .12*t+.151*mottled+.078*cell+.054*grain-.34*damaged-.16*speck;
      let thickness=.065+.845*central+.538*lateral+.178*network+.09*cell+.092*speck+.18*damaged;
      let height=.402+.233*central+.158*lateral+.049*network+.068*ridge+
        .068*mottled+.052*grain+.059*cell+.071*stress+.057*speck+.158*damaged;
      if(t<.001){chl=.165;thickness=.91;height=.55;}
      const k=4*((oy+j)*stride+ox+i);
      pixels[k]=Math.round(255*sat(chl));
      pixels[k+1]=Math.round(255*sat(thickness));
      pixels[k+2]=Math.round(255*sat(height));
      pixels[k+3]=Math.round(255*alpha);
    }
  }
}
module.exports=function bakeBlades(tileW,tileH){
  const width=tileW*8,height=tileH*4;
  const pixels=Buffer.alloc(width*height*4);
  for(let v=0;v<4;v++)for(let type=0;type<8;type++)
    blade(tileW,tileH,type,v,pixels,width,tileW*type,tileH*v);
  return {pixels,width,height};
};
