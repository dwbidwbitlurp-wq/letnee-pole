/* Seamless, metric bark relief and epiphyte masks. Rendered once by
 * trees-bake.cjs so the player does not have to synthesize these at startup. */
'use strict';
const {floor,sqrt,cos,sin,abs,pow,min,max}=Math;
const sat=v=>v<0?0:v>1?1:v;
const smooth=(a,b,x)=>{let r=sat((x-a)/(b-a));return r*r*(3-2*r);};
const mix=(a,b,t)=>a+(b-a)*t;
function h(x,y,s){
  let a=(Math.imul(x,13111)+Math.imul(y,9763)+Math.imul(s,701))|0;
  a=(a^a>>>16)*0x45d9f3b|0;a=Math.imul(a^(a>>>13),0x6bb78d6b);
  return ((a^(a>>>16))>>>0)/2147483648-1;
}
function noise(x,z,rows,cols,seed){
  x=(x-floor(x))*rows;
  z=(z-floor(z))*cols;
  const i=floor(x),j=floor(z), k=(i+1)%rows,l=(j+1)%cols;
  const u=smooth(0,1,x-i),v=smooth(0,1,z-j);
  return mix(mix(h(i,j,seed),h(k,j,seed),u),mix(h(i,l,seed),h(k,l,seed),u),v);
}
function f(x,z,r,c,s=0){
  return .54*noise(x,z,r,c,s)+.27*noise(x,z,2*r,2*c,s+1)
      +.13*noise(x,z,4*r,4*c,s+2)+.06*noise(x,z,8*r,8*c,s+3);
}
module.exports=function bakeBark(size){
  const pixels=Buffer.alloc(4*size*size);
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    let u=i/size,v=j/size;
    const k=4*(i+j*size);
    const fine=noise(u,v,498,491,912);
    const grain=f(u,v,109,61,17);
    const g=f(u,v,4,7,67);
    const x=u+.068*g+.012*f(u,v,13,14,183)+.004*grain;
    const z=v+.083*f(u,v,3,7,175)+.023*grain;
    const cells=f(x,z,19,3,8)+.18*noise(u,v,57,33,81);
    const sap=smooth(.08,.51,f(x,z,42,18,87)+.27*grain);
    const fissure=1-smooth(.012,.19,abs(cells+.064*grain));
    const deep=smooth(-.23,.29,f(x,z,7,9,71));
    const crease=1-smooth(.012,.24,abs(f(x,z,32,8,7)));
    const scales=sat(1.02-abs(f(x,z,13,11,45)));
    const relief=.47+.12*noise(x,z,31,5,7)+.09*(scales-.55)+.13*sap
                  -.30*fissure*(.53+.67*deep)-.22*crease*deep+.095*grain+.044*fine;
    const lichen=smooth(.27,.53,f(u+.04*grain,v+.03*grain,9,12,227)+.21*grain+.067*fine);
    const moss=f(u,v,8,8,378)+.45*grain+.12*fine;
    const lit=.47+.48*moss;
    const lenticels=smooth(.24,.54,f(u,v,21,142,255)+.092*fine);
    pixels[k]=Math.round(255*sat(relief));
    pixels[k+1]=Math.round(255*sat(.28*lenticels+.72*lichen));
    pixels[k+2]=Math.round(255*sat(lit));
    pixels[k+3]=255;
  }
  return pixels;
};
