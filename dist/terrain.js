/*
 * Ближний луг / the upper meadow.
 *
 * World coordinates in metres (Y up). The height query evaluates precisely the
 * same triangle as the rendered mesh. This matters for the feet of each tuft,
 * tree buttress and walker. The near grid, valley and much coarser landscape
 * all share a single continuous, nonuniform lattice: no skirt or LOD seams.
 */
(function () {
  'use strict';
  const floor = Math.floor, min = Math.min, max = Math.max, abs = Math.abs;
  const sat = x => max(0, min(1, x));
  const cubic = t => t * t * (3 - 2 * t);
  const smooth = (a, b, x) => cubic(sat((x - a) / (b - a)));
  const lerp = (a, b, k) => a + (b - a) * k;

  // Signed lattice values. Seeds are stable across reloads and quality settings.
  function hash(x, y) {
    let v = Math.imul(x, 0x7feb352d) ^ Math.imul(y, 0x9e3779b1);
    v = Math.imul(v ^ (v >>> 16), 0x21f0aaad);
    v = Math.imul(v ^ (v >>> 15), 0x735a2d97);
    return (v ^ (v >>> 15)) * 4.656612873077393e-10;
  }
  function noise(x, y) {
    const i = floor(x), j = floor(y);
    const u = cubic(x-i), v = cubic(y-j);
    return lerp(lerp(hash(i,j), hash(i+1,j), u), lerp(hash(i,j+1), hash(i+1,j+1), u), v);
  }

  // Saturated ramp with continuous derivative for the watershed and valley.
  function shoulder(x, start, end) {
    if (x <= start) return x;
    if (x >= end) return (start + end) * 0.5;
    const t = (x - start) / (end - start);
    return x - t * t * (end - start) * 0.5;
  }
  // C2 falloff; locally elliptical but domain-warped at landscape scale.
  function mound(x,z,rx,rz) {
    x /= rx; z /= rz;
    const r = max(0, 1 - x*x - z*z);
    return r*r*(0.62 + 0.38*r);
  }
  function relief(x, z) {
    const d = 25-z;
    const r2 = x*x+d*d;
    // The grass bank rises toward the right, and folds away into a small combe.
    const rib = (d < 0 ? shoulder(-d, 70, 260) : -shoulder(d, 147, 319)) * 0.222;
    let h = rib + 0.066 * Math.sign(x) * shoulder(abs(x),112,275)
                  * (1-smooth(175,405,d));
    h += 2.45 * noise(0.0071*x+0.0016*d+33.47, 0.0071*d-0.0016*x+19.61)
       + 0.75 * noise(0.0097*x-0.0128*d+74.1, 0.0128*x+0.0097*d+3.46)
       + 0.247 * noise(0.032*x+0.018*d-8.85, 0.032*d-0.018*x+67.18)
       + 0.069 * noise(0.105*x-0.025*d+16.07, 0.105*d+0.025*x-4.1);
    h += 5.55 * mound(x-58, d-150, 112,151)
       - 1.77 * mound(x+96, d-145, 117,131)
       - 4.33 * mound(x-129,d-88,92,181)
       - 8.51 * mound(x-208,d-143,101,239);
    // A convex shoulder at the east copse. Looking west from the shade, this
    // bank falls away before the far wall; across the valley it reads as the
    // upper lip of the same descending meadow.
    h += 6.85*smooth(9,93,x)*smooth(-4,30,z+.61*x-22)
                 *(1-smooth(31,96,z))*(1-smooth(98,174,x));
    if(x<0) h -= .116*shoulder(-x,164,293)*smooth(.60,.965,-x/Math.sqrt(r2));
    // Two rounded shoulders form a little mountain combe above the brook.
    // These are playable landforms outside the narrow channel mesh, not a
    // camera-only backdrop. Their waning toes stop before the waterline.
    const streamReach=smooth(47,76,-z)*(1.-smooth(151,194,-z));
    const eastShoulder=mound(x+70.3,d-109,21.7,66.0)*smooth(-87.5,-81.4,x);
    const westShoulder=mound(x+114.5,d-131,35.8,88.0)*(1.-smooth(-104.,-93.8,x));
    const ledge=mound(x+71,d-99,18.3,30.7)*smooth(-86,-77,x);
    h+=streamReach*(5.2*eastShoulder+11.7*westShoulder+3.0*ledge);
    // A concealed spur raises the western woodland above the valley floor.
    const bench=25.9*mound(x+238,d-304+.10*(x+238),188,108)*smooth(-94,17,x+.956*d);
    if (r2 < 230*230) return h+bench;
    const r = Math.sqrt(r2);
    // Interlocking spurs. Roughness increases beyond the mown field; individual
    // shouldered summits prevent a repeating sinusoidal horizon.
    const u = x + 37 * noise(0.0026*x+14.9,0.0026*d-1.6)
                +  9 * noise(0.0113*x+9.1,0.0105*d+1.79);
    const v = d + 42 * noise(0.0021*x-7.3,0.0021*d+15.2)
                + 11 * noise(0.0097*x-6.0,0.0097*d-4.9);
    const lee = u * 0.00094 - v * 0.0011;
    const run = v * 0.00094 + u * 0.0011;
    let s = -50
        +  6.6 * noise(lee*3.1+14.2,run*3.1+9.0)
        +  2.9 * noise(0.008*u+6.6,0.012*v+29.7)
        +  1.4 * noise(0.021*u-1.2,0.025*v-15.81)
        +  0.5 * noise(0.049*u+67.4,0.043*v+0.71);
    if (v > 0) {
      // Open ridge on the left, a hidden saddle, and a wooded right escarpment.
      s += 45.5 * mound(u+321, v-589-0.21*(u+321), 368, 253)
        -  6 * mound(u+425,v-547,70,94)
        -  9.5 * mound(x+389,d-543,76,58)
        -  2.8 * mound(x+373,d-522,100,100)
        -  21 * mound(u+459, v-590, 191, 320)
        -  5.9 * mound(u+223,v-640,97,128)
        -  11 * mound(u+168, v-702, 164, 137)
        +  30 * mound(u+91, v-825+0.22*u, 355, 331)
        +   8 * mound(u+42, v-863, 157, 241)
        +  81 * mound(u-710, v-978-0.12*(u-710), 727, 537)
        +  9 * mound(u-390, v-778, 327, 387)
        +  10 * mound(u-930, v-910, 441, 453)
        +  19 * mound(u-165, v-519, 190, 245)
        +  7.3 * mound(x-162,d-521,48,97)
        -  2.85* mound(x-180,d-525,25,97)
        +  1.72* mound(x-165,d-530,19,66)
        -  2.45* mound(x-152,d-532,19,88)
        -  4.65* mound(x-126,d-424,56,81)
        -  1.70* mound(x-149,d-522,95,170)
        +  11 * mound(u+740, v-1144, 530, 511);
    }
    // Rolling hills continue behind the starting viewpoint and around the west.
    const flank = max(smooth(0.731,0.962, abs(x)/r), smooth(-0.02,0.43,-d/r));
    const west=smooth(.68,.872,-x/r);
    s += (flank*(1.-west)) * (60 + 38 * noise(lee*1.35+15.8,run*1.35-38.4)
                          + 22 * noise(lee*2.7-7.1,run*2.8+14));
    const blue = smooth(880,1580,r);
    s += blue * (-7 + 17 * noise(lee*1.3,run*1.3+42.7)
                    + 18 * noise(lee*2.7+13.8,run*2.6+7.61)
                    + 14 * noise(0.00052*u+27.64,0.00044*v+33.29));
    s += blue * (77 * mound(u-1680,v-1800,1270,876)
               + 62 * mound(u+2050,v-1750,1390,771)
               + 8 * mound(u+214,v-2870,1620,682));
    // The eastern shoulder folds back into the valley, in front of a
    // separate, hazier summit. Both are actual slopes: walking or turning
    // reveals different overlaps instead of a fixed line above the skyline.
    if(x>45 && d>360 && d<2190){
      s -= 8.6*mound(x-311,d-960+.18*(x-311),266,345)
         + 12.7*mound(x-911,d-931+.14*(x-911),254,273);
      const spurX=x-821,spurD=d-638;
      s += 35.6*mound(.61*spurX-.79*spurD,.79*spurX+.61*spurD,167,203)
         + 1.3*mound(x-1096,d-839-.16*(x-1096),281,312)
         + 82.3*mound(x-1197,d-1288+.19*(x-1197),350,306);
    }
    if(x<0 && d>385 && d<990) s -= 4.5*mound(x+267,d-698-.23*(x+267),175,190);
    // The hollow between the main wooded ridges reveals two bluer summits.
    // These are separate spurs several hundred metres apart, not a backdrop.
    if(d>621 && d<2292 && x> -114 && x<473){
      const cross=x+4.4*noise(.008*x-.013*d-13,.011*x+.009*d+4.5);
      s -= 12.7*mound(cross-97, d-859+.35*(cross-97),132,231);
      s += 35.5*mound(cross-95,d-1752-.31*(cross-95),116,177)
         + 26.2*mound(cross-228,d-1902+.09*(cross-228),131,161)
         + 14.8*mound(cross-224,d-1190+.28*(cross-224),134,162);
    }
    s -= 27 * smooth(1460,2900,r);
    if(x<0){
      s -= 27*west;
      s += west*(61*mound(u+700,v-392,352,311)+65*mound(u+1914,v-132,1300,672)
                  +51*mound(u+1805,v-216,868,1510)*(1-smooth(420,539,v)));
      // The old cut meadows climb the fingers of a lower wooded ridge.
      // Let those crowns overlap the blue peak behind instead of leaving
      // an angular exposed tabletop at the coarsest grid interval.
      if(x< -532 && d<672) {
        s += 44.6*mound(u+1008,v-151+.20*(u+1008),333,291)
           + 23.8*mound(u+1088,v+89-.16*(u+1088),349,228)
           + 19.2*mound(u+911,v-304-.18*(u+911),216,155);
      }
      s -= 107*smooth(.684,.773,-x/r)*smooth(1310,2660,r);
      if(x< -1120 && z> -770 && z< -10) {
        // A wooded escarpment with two eroded saddles. Keep the lobes
        // broader than the far mesh pitch so the ridge does not step across
        // horizontal plateaux or turn into a triangular spike from the side.
        const strike=-z+.224*(x+1560)+3.6*noise(.008*x+25.67,.013*z-8.44);
        const shelf=8.9*mound(strike-363,0,111,1)-8.8*mound(strike-454,0,94,1);
        const breaks=6.9*mound(strike-133,0,79,1)
                    -5.1*mound(strike-251,0,83,1)
                    +3.7*mound(strike-213,0,62,1);
        s+=(shelf+breaks)*(1-smooth(122,411,abs(x+1550)));
      }
    }
    return bench+lerp(h,s,smooth(230,540,r));
  }
  const origin = relief(0,25);

  // Tree lines are described in world units so tree placement and the ground
  // agree, including at the broken margins of isolated copses.
  function grove(x,z,rx,rz) {
    x /= rx; z /= rz;
    return (1-x*x-z*z) * min(rx,rz) * 0.51;
  }
  function growth(x, z) {
    const shake = 7.3*noise(x*0.056+12.6,z*0.056+20.1)
              + 3.2*noise(x*0.147-51.2,z*0.147-17.5);
    let margin = max(-z - 139 + .067*x + 24*noise(x*.011+19.7,z*.008-83.7),
                      z - 171 + 34*noise(z*.017+9.2,x*.014-47.6),
                      abs(x) - 235 + 31*noise(z*.014-2.6,x*.009+31.7));
    margin = max(margin, grove(x-112, z+18+.4*(x-112),23,18),
                         grove(x-151, z+34,17,13),
                         grove(x+138, z-33-.22*(x+138),32,24),
                         grove(x-75, z-89,18,26),
                         grove(x+177, z+88,27,19));
    if(x>-139&&x<-47&&z<-105&&z>-187){
      // A low wet meadow opens behind the brook, enclosed by layered forest,
      // not a wall planted across the water. Retain two scattered tree
      // groups at the S-bend so the banks never read as shaved lawn.
      const fan=max(grove(x+71+.19*(z+151),z+153,38,27),
                    grove(x+89,z+157+.16*(x+89),27,18));
      const remnants=max(grove(x+106,z+155,8,12),grove(x+54,z+162,10,9));
      const open=1.-.87*smooth(-.8,2.4,remnants);
      margin=min(margin,17.-max(0,fan)*open*2.58);
    }
    if (margin+shake < -10) return 0;
    if (z<-300 || z>180 || abs(x)>276) {
      // Old pasture fingers cut irregular bright notches into the distant woods.
      const k = 18*noise(.008*x+22.1,.008*z-2.8);
      const bend = -428-52*smooth(240,377,-x) - 66*smooth(339,421,-x)
                       +45*mound(x+175,0,72,1)+21*mound(x+85,0,63,1)
                       -13*mound(x+239,0,83,1);
      const lip = -592-145*smooth(205,319,-x)+26*smooth(-124,-64,x);
      const field = min(bend-z, z-lip, x+444, -66-x);
      const clearing = max(field,
                   grove(x-153, z+526-.49*(x-153),44,94),
                   grove(x+690, z-186-.45*(x+690),135,280),
                   grove(x-519,z-318+.27*(x-519),173,123));
      margin = min(margin,-clearing+k);

      // Broken, sun-facing pasture fingers on the western flank. The small
      // intervening hedges remain actual trees down to the valley floor.
      if(x< -456 && x> -1490 && z> -508 && z< -36){
        // Wider grazing ground below the thin uphill cuts. Its long edge
        // bends around wooded gullies; narrow fingers of regrowth separate
        // the pasture from the older clearings halfway up the slope.
        const drift=10*noise(.008*x-.01*z+18.4,.011*z+.005*x+1.9);
        const edge=smooth(-502,-456,x);
        const apron=max(grove(x+566,z+309+.51*(x+566)+drift,106,65),
                        grove(x+525,z+367+.78*(x+525)+.62*drift,69,39))-39*edge;
        const ridge=max(apron,grove(x+1220,z+256+.16*(x+1220),156,28),
                        grove(x+784,z+178+.39*(x+784),146,31),
                        grove(x+693,z+251+.31*(x+693),95,29),
                        grove(x+645,z+154+.26*(x+645),69,20),
                        grove(x+622,z+281+.58*(x+622),56,20),
                        grove(x+601,z+199+.41*(x+601),63,20),
                        // A broad lower pasture meets two thin uphill cuts;
                        // real woodland remains along the gullies between.
                        grove(x+646,z+201+.32*(x+646)+9*noise(.008*x,.014*z),149,56),
                        grove(x+777,z+126+.22*(x+777),121,32));
        const hedges=5.8*noise(.030*x+14.2,.031*z+84.7)
                     +5.3*noise(.021*x-.014*z+39.1,.017*z+61.0);
        const fingers=max(grove(x+678,z+241+.54*(x+678),91,12),
                          grove(x+739,z+145+.13*(x+739),80,13),
                          grove(x+574,z+290-.71*(x+574)+.32*drift,46,16),
                          grove(x+533,z+356-.55*(x+533),31,14),
                          grove(x+555,z+351+.31*(x+555),13,18),
                          grove(x+526,z+398-.22*(x+526),12,18),
                          grove(x+511,z+379,10,14));
        margin=min(margin,-min(ridge,-fingers)+hedges);
      }
      if (abs(x)>960 || abs(z)>1280) {
        const a = noise(x*.002+15.7,z*.002-33.8)+.39*noise(x*.006+6,z*.006-3.1);
        margin = min(margin,(a+0.79)*52);
      }
    }
    return smooth(-8.5,8.5,margin+shake);
  }
  // This open saddle is screened after seedling placement so its ragged
  // edge can change without altering a single tree in the near woodland.
  function clearing(x,z) {
    if(z> -356||z< -663||x<55||x>396)return 0;
    // A thin, isolated break on the hillside above the nearer crowns.
    // Use the same mask for seeded crowns and the ground beneath them.
    if(x>241) {
      if(x<299||z> -551)return 0;
      const bend=4.8*noise(.039*x+31.7,.052*z-23.6);
      const lip=grove(x-341+.49*(z+606)+bend,z+606,11.8,45);
      return smooth(-2,4.2,lip);
    }
    if(z< -643)return 0;
    const uneven=4.2*noise(.061*x-8.5,.047*z+1.6);
    const lip=max(grove(x-151+.24*(z+496)+uneven,z+496,45,116),
                  grove(x-171+.32*(z+523),z+523,34,51));
    const hedge=6.1*noise(.008*x+22.1,.008*z-2.8)
               +7.3*noise(x*.056+12.6,z*.056+20.1)
               +3.2*noise(x*.147-51.2,z*.147-17.5);
    // Two wooded fingers break up the far lip. They restore seedlings
    // suppressed by this clearing rather than reseeding the distant forest.
    const scrub=max(mound(x-149.7,z+439,4.6,15),.78*mound(x-119.3,z+472,8,27),
                    .71*mound(x-181.6,z+598,5.7,9));
    const apron=mound(x-114.7,z+384.4,11,26);
    return max(smooth(.20,.64,apron),smooth(-8.5,8.5,lip-hedge)
               *smooth(384,402,-z)*(1.-smooth(.17,.61,scrub)));
  }
  function visibleForest(x,z) { return forest(x,z)*(1-clearing(x,z)); }

  function moisture(x,z) {
    return sat(.49 + .295*noise(.018*x+.006*z+8.31,.018*z-.006*x-6.2)
              + .245*noise(.051*x-.042*z+5.88,.051*z+.042*x+11.7)
              + .144*noise(.148*x+.067*z+25.8,.148*z-.067*x+17.6)
              - .37*mound(x-13,z+83,81,91)
              + .29*mound(x-56,z+28,76,64));
  }
  function worn(x,z) {
    // Eroded patches are rare, irregular and small. No imposed path or hard edge.
    const v = .37*noise(x*.066+z*.051-6.3,z*.066-x*.051-18.74)
             +.63*noise(x*.216-z*.072+13.8,z*.216+x*.072+5.1);
    return smooth(.29,.83,v);
  }

  // Two single-file woodland treads through the existing east copse. The
  // second branches off and rejoins the first before its worn trace fades at
  // the far edge. Knots stay between the seeded trunks; the land is not cut.
  const pathBounds=Object.freeze({x:86,z:-34,xEnd:146,zEnd:4});
  const treadKnots=[
    [[91.65,.32,.28],[92.10,-4.50,.43],[93.42,-8.40,.40],
     [96.24,-10.73,.54],[101.04,-13.80,.47],[105.19,-14.89,.44],
     [109.63,-15.31,.53],[113.87,-13.99,.53],[117.55,-11.67,.43],
     [121.68,-11.08,.46],[126.23,-11.94,.39],[130.12,-14.23,.52],
     [134.14,-15.23,.48],[138.59,-15.05,.43],[142.75,-12.49,.31]],
    [[101.04,-13.80,.28],[101.78,-17.59,.36],[101.09,-21.58,.41],
     [102.75,-25.68,.37],[105.25,-28.43,.44],[109.46,-29.47,.40],
     [113.50,-28.63,.43],[117.24,-25.10,.42],[121.08,-22.12,.39],
     [126.08,-21.22,.37],[129.57,-18.96,.42],[132.43,-16.31,.31],
     [134.14,-15.23,.25]]
  ];
  // Exposed ends of established hornbeam and young hardwood roots. Their
  // full geometry conforms to height(), with the rest of the root buried.
  const treadRoots=[
    [[88,-5],[89.52,-4.99],[90.89,-4.71],[92.53,-5.20],[93.09,-5.29]],
    [[102.23,-10.76],[102.16,-11.71],[101.65,-12.49],[101.41,-13.48],[100.88,-14.09]],
    [[98.79,-19.07],[99.73,-19.56],[100.29,-20.47],[101.02,-20.96],[101.52,-21.17]],
    [[119.56,-15.72],[119.03,-14.73],[118.82,-13.81],[117.97,-12.70],[117.58,-12.00]],
    [[131.42,-18.85],[131.43,-18.08],[131.67,-17.52],[132.08,-16.94],[132.61,-16.13]]
  ];
  const pathTexW=1024,pathTexH=512;
  const pathScaleX=pathTexW/(pathBounds.xEnd-pathBounds.x);
  const pathScaleZ=pathTexH/(pathBounds.zEnd-pathBounds.z);
  const vergeCell=3;
  const vergeCols=Math.ceil((pathBounds.xEnd-pathBounds.x)/vergeCell);
  const vergeRows=Math.ceil((pathBounds.zEnd-pathBounds.z)/vergeCell);
  const vergeTiles=new Uint8Array(vergeCols*vergeRows);
  let treadPixels;
  function treadSpline(knots) {
    const points=[];
    for(let i=0;i<knots.length-1;i++){
      const a=knots[max(0,i-1)], b=knots[i], c=knots[i+1], d=knots[min(i+2,knots.length-1)];
      const n=Math.ceil(Math.hypot(c[0]-b[0],c[1]-b[1])*4.8);
      for(let j=0;j<n;j++){
        const t=j/n, t2=t*t, t3=t2*t;
        points.push([
          .5*(2*b[0]+(c[0]-a[0])*t+(2*a[0]-5*b[0]+4*c[0]-d[0])*t2+
             (3*(b[0]-c[0])+d[0]-a[0])*t3),
          .5*(2*b[1]+(c[1]-a[1])*t+(2*a[1]-5*b[1]+4*c[1]-d[1])*t2+
             (3*(b[1]-c[1])+d[1]-a[1])*t3),
          lerp(b[2],c[2],smooth(0,1,t))
        ]);
      }
    }
    points.push(knots[knots.length-1]);
    return points;
  }
  function treadAtlas() {
    if(treadPixels)return treadPixels;
    const rgba=new Uint8Array(pathTexW*pathTexH*4);
    for(const route of treadKnots) {
      const curve=treadSpline(route);
      let walked=0;
      for(let n=1;n<curve.length;n++){
        const [ax,az,aw]=curve[n-1],[bx,bz,bw]=curve[n];
        const dx=bx-ax,dz=bz-az,len=Math.sqrt(dx*dx+dz*dz),inv=1/(len*len);
        const left=max(0,floor((min(ax,bx)-1.44-pathBounds.x)*pathScaleX));
        const right=min(pathTexW-1,Math.ceil((max(ax,bx)+1.44-pathBounds.x)*pathScaleX));
        const top=max(0,floor((min(az,bz)-1.44-pathBounds.z)*pathScaleZ));
        const bottom=min(pathTexH-1,Math.ceil((max(az,bz)+1.44-pathBounds.z)*pathScaleZ));
        for(let iz=top;iz<=bottom;iz++)for(let ix=left;ix<=right;ix++) {
          const x=pathBounds.x+(ix+.5)/pathScaleX, z=pathBounds.z+(iz+.5)/pathScaleZ;
          const q=sat(((x-ax)*dx+(z-az)*dz)*inv);
          const u=x-ax-dx*q,v=z-az-dz*q;
          const dist=Math.sqrt(u*u+v*v);
          if(dist>1.41)continue;
          const across=(u*dz-v*dx)/len;
          const broad=noise(.83*x+.61*z-2,1.12*z-.17*x+28.1);
          const breaks=noise(x*3.23-z*.96+1.1,z*4.34+x*.67-51.2);
          const narrow=noise(x*8.15+1.3,z*7.7+6.32);
          const width=lerp(aw,bw,q)+.144*broad+.104*breaks+.041*narrow;
          const fade=smooth(0,(route===treadKnots[0]?24:9),n+q)*
                     smooth(0,(route===treadKnots[0]?29:9),curve.length-1-n+1-q);
          // Paint a long, light outer feather with irregular re-entry of
          // roots, rather than a single high-contrast cut down the woods.
          const inner=max(.077,width-.283);
          const edge=1.-smooth(inner,width+.34+.159*max(0.,broad),dist);
          const fringe=fade*(1.-smooth(width+.08,width+.70+.16*broad,dist));
          const k=(ix+iz*pathTexW)*4;
          const worn=fade*edge;
          // Individual foot pressure marks are slight, overlapping scuffs,
          // not repeated clear bootprints. Ancient litter stays between them.
          const step=(walked+q*len)*1.31+noise(x*.72,z*.43)*.19;
          const foot=floor(step), ease=step-foot;
          const sidestep=(foot&1?.087:-.087)+.037*hash(foot+17,21);
          const press=(1.-smooth(.04,.31,abs(ease-.48)))*
                      (1.-smooth(.028,.148,abs(across-sidestep)))*
                      smooth(-.72,.35,hash(foot+33,148));
          const grit=.45+.46*noise(x*2.15+.37*z+8.29,z*3.47-.43*x-12.14);
          const patch=smooth(.20,.75,.49+.34*noise(x*.92+41.2,z*.83-83.6)
                                         +.33*noise(x*3.48+12.1,z*2.85-4.38)
                                         -.13*press);
          const r=Math.round(worn*255), a=Math.round(fringe*255);
          if(r>=rgba[k]&&a>=rgba[k+3]) {
            rgba[k+1]=Math.round(255*sat(grit+.12*press));
            rgba[k+2]=Math.round(255*patch);
          }
          rgba[k]=max(rgba[k],r);rgba[k+3]=max(rgba[k+3],a);
          if(a>=12)vergeTiles[floor((x-pathBounds.x)/vergeCell)+
                               floor((z-pathBounds.z)/vergeCell)*vergeCols]=1;
        }
        walked+=len;
      }
    }
    return treadPixels=rgba;
  }
  function treadSample(x,z,channel) {
    if(x<=pathBounds.x||x>=pathBounds.xEnd||z<=pathBounds.z||z>=pathBounds.zEnd)return 0;
    const a=max(0,min(pathTexW-1.00001,(x-pathBounds.x)*pathScaleX-.5));
    const b=max(0,min(pathTexH-1.00001,(z-pathBounds.z)*pathScaleZ-.5));
    const i=a|0,j=b|0,d=treadPixels||treadAtlas();
    const p=(i+j*pathTexW)*4+channel,stride=pathTexW*4;
    return lerp(lerp(d[p],d[p+4],a-i),lerp(d[p+stride],d[p+stride+4],a-i),b-j)/255;
  }
  function pathCore(x,z) { return treadSample(x,z,0); }
  function pathVerge(x,z) { return treadSample(x,z,3); }
  function pathPatch(x,z,size) {
    if(x>=pathBounds.xEnd||x+size<=pathBounds.x||z>=pathBounds.zEnd||z+size<=pathBounds.z)return false;
    if(!treadPixels)treadAtlas();
    const a=max(0,floor((x-pathBounds.x)/vergeCell)),b=min(vergeCols-1,floor((x+size-pathBounds.x)/vergeCell));
    const c=max(0,floor((z-pathBounds.z)/vergeCell)),d=min(vergeRows-1,floor((z+size-pathBounds.z)/vergeCell));
    for(let j=c;j<=d;j++)for(let i=a;i<=b;i++)if(vergeTiles[i+j*vergeCols])return true;
    return false;
  }

  // The small brook follows the west combe. A monotone longitudinal water
  // profile is shared by the authored banks, water ribbon and positional audio.
  // The cut itself has a fine local strip; the skyline and far terrain are unchanged.
  const streamStart=28, streamEnd=-222, streamStride=6, streamWidth=.64;
  const streamKnots=[
    [28,-92.1,.94],[14,-89.0,1.42],[3,-91.7,1.67],[-10,-93.2,1.49],
    [-24,-90.5,1.81],[-38,-88.4,1.54],[-51,-92.9,1.40],[-63,-94.5,1.77],
    [-75,-90.1,1.54],[-88,-88.2,1.69],[-102,-92.8,1.63],
    [-116,-89.7,1.87],[-130,-94.1,1.61],[-147,-96.8,1.85],
    [-166,-101.8,1.72],[-185,-105.6,1.88],[-202,-105.1,1.80],[-222,-103.7,1.03]
  ];
  const streamStep=.5, streamCount=1+(streamStart-streamEnd)/streamStep;
  const streamGuide=new Float32Array(streamCount*streamStride);
  for(let i=0,k=0;i<streamCount;i++){
    const z=streamStart-i*streamStep;
    while(k+2<streamKnots.length && z<streamKnots[k+1][0])k++;
    const [za,xa,wa]=streamKnots[k], [zb,xb,wb]=streamKnots[k+1];
    const t=(za-z)/(za-zb), t2=t*t, t3=t2*t;
    const prev=streamKnots[max(0,k-1)], next=streamKnots[min(streamKnots.length-1,k+2)];
    const ma=(xb-prev[1])/(prev[0]-zb)*(za-zb), mb=(next[1]-xa)/(za-next[0])*(za-zb);
    const x=(2*t3-3*t2+1)*xa+(t3-2*t2+t)*ma+(-2*t3+3*t2)*xb+(t3-t2)*mb;
    const width=streamWidth*lerp(wa,wb,smooth(0,1,t))*
      (1.+.18*noise(z*.39,z*.19+27)+.08*noise(z*.91+17,z*.64-7));
    const gate=smooth(0,8,streamStart-z)*smooth(0,13,z-streamEnd);
    const base=relief(x,z)-origin;
    const eased=.56*base+.22*(relief(x,z-3.1)+relief(x,z+3.1)-2*origin);
    const j=i*streamStride;
    streamGuide[j]=x;streamGuide[j+1]=width;streamGuide[j+2]=i?min(eased-.135,streamGuide[j-streamStride+2]-.009):eased-.135;
    streamGuide[j+3]=gate;
    // Signed curvature selects the inside of a bend: depositing gravel on
    // one bank leaves the other bank steeper, rather than mirroring a ditch.
    const curve=((12*t-6)*xa+(6*t-4)*ma+(6-12*t)*xb+(6*t-2)*mb)/((za-zb)*(za-zb));
    streamGuide[j+4]=max(-1,min(1,curve*10.+.62*noise(z*.105,25.9)));
    streamGuide[j+5]=.5+.5*noise(z*.215+9.3,z*.051);

  }
  function streamRows(z) { return (streamStart-z)/streamStep; }
  function streamPick(idx,column) {
    const row=min(streamCount-2,max(0,floor(idx)));
    const o=row*streamStride+column;
    return lerp(streamGuide[o],streamGuide[o+streamStride],sat(idx-row));
  }
  // Summer low water exposes shelves without changing the solid
  // channel, the vegetation boundary, or the two surrounding hills.
  function streamStage(i) {
    return streamPick(i,2)-.041-.056*streamPick(i,3);
  }
  function streamBed(x,z,padding=0) {
    if(x<-116||x>-79||z>=streamStart-2||z<=streamEnd+3)return false;
    const i=streamRows(z);
    const across=x-streamPick(i,0), gate=streamPick(i,3),width=streamPick(i,1);
    const bar=streamPick(i,4)*(across<0?-1:1);
    // Protect the submerged thread and the reasonably bare inside bars;
    // on cut banks cover may hang to the edge. Never key the mask to the eye.
    const reach=width*(.75+.39*bar+.23*streamPick(i,5))*gate;
    return abs(across)<reach+padding && height(x,z)<streamStage(i)+.123+padding*.17;

  }
  function streamAt(z) {
    if(!Number.isFinite(z)||z<streamEnd||z>streamStart)return null;
    const i=streamRows(z);
    return {x:streamPick(i,0),z,half:streamPick(i,1),y:streamStage(i),gate:streamPick(i,3),
      tilt:(streamPick(i+1,0)-streamPick(i-1,0))/(2*streamStep),
      grade:(streamStage(i-1)-streamStage(i+1))/(2*streamStep)};
  }
  function streamNear(x,z) {
    if(x<-157||x>-43||z<streamEnd-32||z>streamStart+32)return null;
    const at=max(streamEnd+4,min(streamStart-4,z)), i=streamRows(at);
    const left=streamPick(i-1,0),right=streamPick(i+1,0);
    const slope=(right-left)/(2*streamStep);
    // Project towards the local tangent, then read the actual curving line.
    const delta=(x-streamPick(i,0))*slope/(1+slope*slope);
    const flow=streamAt(max(streamEnd+4,min(streamStart-4,at-max(-13,min(13,delta)))));
    flow.distance=Math.hypot(flow.x-x,flow.z-z);
    return flow;
  }
  function incised(x,z,base) {
    if(x<-116||x>-79||z>=streamStart||z<=streamEnd)return base;
    const i=streamRows(z), gate=streamPick(i,3), width=streamPick(i,1);
    const across=x-streamPick(i,0), sign=across<0?-1:1;
    if(abs(across)>=width*3.46 || !gate)return base;
    const broken=1.+.185*noise(z*.34+sign*11.1,1.7+x*.11)
                    +.102*noise(z*.94-7.9*sign,x*.26+5.33);
    const q=abs(across)/(width*broken);
    const bend=streamPick(i,4)*sign,shoal=streamPick(i,5);
    const depos=smooth(-.59,.77,bend), cut=1.-depos;
    // A continuous narrow thalweg. In the slow inside of each bend the
    // cross-section rises early then runs nearly flat as an exposed bar;
    // the opposite bank is more abrupt, with an irregular raised turf lip.
    const floor=-(.057+.039*shoal+.012*cut);
    const bar=.049+.032*shoal;
    const toe=.52+.19*shoal+.38*cut;
    const apron=.78+.89*depos+.18*shoal;
    const grit=.018*noise(x*1.34+.87*z,z*.81-2.1);
    const shelf=floor+(bar-floor)*smooth(.115,toe,q)+.74*grit;
    const head=.147+.19*cut+.052*noise(z*.37+14.2,x*.34);
    const turf=head*smooth(apron,apron+.64+.21*depos,q);
    const bed=streamStage(i)+shelf+turf;
    return lerp(base,bed,gate*(1.-smooth(apron+.56,apron+1.23,q)));
  }
  function streamBankMask(x,z,h,i) {
    const gate=streamPick(i,3), dx=x-streamPick(i,0), w=streamPick(i,1);
    const bar=streamPick(i,4)*(dx<0?-1:1),shoal=streamPick(i,5);
    const q=abs(dx)/w;
    const reach=.79+.41*bar+.23*shoal+.14*noise(x*.83,z*.61+6.11);
    const grazed=1.-smooth(reach-.34,reach+.22,q);
    const high=1.-smooth(.081,.24,h-streamStage(i));
    return gate*grazed*high;
  }

  const STEP=2, x0=-288, z0=-480, x1=288, z1=224;
  const nx=(x1-x0)/STEP+1, nz=(z1-z0)/STEP+1;
  const H=new Float32Array(nx*nz), F=new Float32Array(nx*nz),
        W=new Float32Array(nx*nz), B=new Float32Array(nx*nz);
  for (let j=0, p=0; j<nz; j++) for(let i=0; i<nx; i++,p++){
    const x=x0+i*STEP, z=z0+j*STEP;
    H[p]=relief(x,z)-origin;
    F[p]=growth(x,z);
    W[p]=moisture(x,z);
    B[p]=worn(x,z);
  }
  // Procedural wear used to make metre-scale holes even in completely open
  // pasture. It gates both rooted grass and the rasterized soil paint, so
  // repair it on the shared, world-fixed grid rather than hiding it with
  // a tint or filling it with camera-following geometry. Light wear stays.
  function mendOpenSward() {
    // At 2 m resolution the samples supporting a tread can lie beside it.
    // Preserve all four surrounding corners, not merely the exact centre.
    const trails=treadKnots.map(treadSpline);
    const treadGuard=3.70,guard=treadGuard*treadGuard;
    for(let j=1;j<nz-1;j++){
      const z=z0+j*STEP;
      if(z<=-419||z>=143)continue;
      const apron=smooth(-419,-396,z)*(1.-smooth(117,143,z));
      for(let i=1;i<nx-1;i++){
        const p=j*nx+i, x=x0+i*STEP, scar=B[p];
        if(scar<=.235||F[p]>=.36||abs(x)>=256)continue;
        if(x>pathBounds.x-treadGuard&&x<pathBounds.xEnd+treadGuard&&
           z>pathBounds.z-treadGuard&&z<pathBounds.zEnd+treadGuard&&
           trails.some(route=>route.some(([a,b])=>(x-a)**2+(z-b)**2<guard)))continue;
        if(z>streamEnd-4&&z<streamStart+4&&x>-121&&x<-75){
          const row=streamRows(max(streamEnd,min(streamStart,z)));
          // Include the corner supports of the gravel band and steep lip.
          if(abs(x-streamPick(row,0))<2.64+streamPick(row,1)*1.80)continue;
        }
        const dx=(H[p+1]-H[p-1])/(2*STEP), dz=(H[p+nx]-H[p-nx])/(2*STEP);
        const rock=smooth(.68,.92,Math.sqrt(dx*dx+dz*dz));
        // A cell touching the deep woods still contributes to the same
        // sampled woodland triangle from the pasture side of its boundary.
        const crown=max(F[p-1],F[p+1],F[p-nx-1],F[p-nx],F[p-nx+1],F[p+nx-1],F[p+nx],F[p+nx+1]);
        const meadow=(1.-smooth(.054,.36,F[p]))*(1.-smooth(.38,.70,crown));
        const recovery=.95*apron*(1.-smooth(224,256,abs(x)))*meadow*(1.-rock)
                      *smooth(.235,.56,scar);
        B[p]=lerp(scar,.130+.040*(1.-W[p]),recovery);
      }
    }
  }
  mendOpenSward();
  function sample(field,x,z) {
    const a=(x-x0)/STEP,b=(z-z0)/STEP;
    const i=a|0,j=b|0;
    const off=j*nx+i, u=a-i, v=b-j;
    const tr=field[off+1], bl=field[off+nx];
    return u+v<=1 ? field[off]*(1-u-v)+tr*u+bl*v
                  : field[off+nx+1]*(u+v-1)+tr*(1-v)+bl*(1-u);
  }
  // Replacement rectangle sits completely outside the cut at its
  // boundaries. Its half-metre vertices on each edge lie on the exact
  // coarse linear edge, so neither the collision mesh nor raster has seams.
  const fine={x:-112,z:-224,xEnd:-82,zEnd:30,pitch:.5};
  fine.cols=1+(fine.xEnd-fine.x)/fine.pitch;
  fine.rows=1+(fine.zEnd-fine.z)/fine.pitch;
  const fineH=new Float32Array(fine.cols*fine.rows);
  const horizonH=H.slice();
  const fineContains=(x,z)=>x>=fine.x&&x<fine.xEnd&&z>=fine.z&&z<fine.zEnd;
  for(let j=0,k=0;j<fine.rows;j++)for(let i=0;i<fine.cols;i++,k++){
    const x=fine.x+i*fine.pitch,z=fine.z+j*fine.pitch;
    const base=sample(H,x,z);
    fineH[k]=incised(x,z,base);
    if(fineH[k]<base) {
      // For each surrounding coarse edge, both endpoints are below the
      // lowest fine sample on it. Occlusion can become less aggressive here,
      // but it never mistakes the old filled-in terrain for a real bank.
      const u=(x-x0)/STEP,v=(z-z0)/STEP;
      for(let zi=floor(v);zi<=Math.ceil(v);zi++) for(let xi=floor(u);xi<=Math.ceil(u);xi++){
        const q=zi*nx+xi;
        horizonH[q]=min(horizonH[q],fineH[k]);
      }
    }
  }
  function fineAt(x,z) {
    const a=(x-fine.x)/fine.pitch,b=(z-fine.z)/fine.pitch;
    const i=floor(a),j=floor(b),off=j*fine.cols+i,u=a-i,v=b-j;
    const tr=fineH[off+1],bl=fineH[off+fine.cols];
    return u+v<=1?fineH[off]*(1-u-v)+tr*u+bl*v: fineH[off+fine.cols+1]*(u+v-1)+tr*(1-v)+bl*(1-u);
  }
  const near = (x,z) => (x>=x0 && x<x1 && z>=z0 && z<z1);
  let landform = null;
  function ground(x,z) { return fineContains(x,z)?fineAt(x,z):(near(x,z)?sample(H,x,z):relief(x,z)-origin); }
  function height(x,z) {
    if (fineContains(x,z)) return fineAt(x,z);
    if (near(x,z)) return sample(H,x,z);
    if (landform) {
      for (let k=1; k<landform.length; ++k) {
        const r = landform[k];
        if (x>=r.x && x<r.xEnd && z>=r.z && z<r.zEnd) return heightOnStrip(r,x,z);
      }
    }
    return relief(x,z)-origin;
  }
  function forest(x,z) { return near(x,z)?sample(F,x,z):growth(x,z); }
  function humidity(x,z) { return near(x,z)?sample(W,x,z):moisture(x,z); }
  function bare(x,z) { return near(x,z)?sample(B,x,z):worn(x,z); }
  function isForest(x,z) { return forest(x,z) >= .5; }

  // The cut exposes both steep combe faces almost head-on to a walker on
  // the brook. Build a small world-space map for replacing their large
  // panels with actual rooted blades. Flat turf and the wet cut are not
  // part of this map; neither the relief nor the brook masks are changed.
  const creekFaceBounds=Object.freeze({x:-127,z:-164,xEnd:-59,zEnd:-57});
  const facePitch=.75;
  const faceCols=1+Math.ceil((creekFaceBounds.xEnd-creekFaceBounds.x)/facePitch);
  const faceRows=1+Math.ceil((creekFaceBounds.zEnd-creekFaceBounds.z)/facePitch);
  let creekFaceValues;
  function creekFaceMap() {
    if(creekFaceValues)return creekFaceValues;
    const field=new Uint8Array(faceCols*faceRows);
    for(let j=0,k=0;j<faceRows;j++) {
      const z=creekFaceBounds.z+j*facePitch;
      const end=smooth(-164,-139,z)*(1.-smooth(-76,-57,z));
      const brook=streamAt(z);
      if(!brook||end<.002){k+=faceCols;continue;}
      for(let i=0;i<faceCols;i++,k++) {
        const x=creekFaceBounds.x+i*facePitch;
        const across=x-brook.x,side=across<0?-1:1,dist=abs(across);
        const toe=dist-brook.half;
        const reach=(1.-smooth(20.,32.,toe))*smooth(-.19,2.38,toe);
        if(reach<.005)continue;
        const y=height(x,z),above=y-brook.y;
        const dry=smooth(.18,.69,above);
        if(above<.17||streamBed(x,z,.26))continue;
        // The narrow turf toe can be level before rising into the face.
        // On that ledge use blades too, without planting the exposed bars.
        const turfToe=smooth(-.15,.84,toe)*(1.-smooth(3.2,7.7,toe))*smooth(.17,.48,above);
        const rise=side*(height(x+1.4,z)-height(x-1.4,z))/2.8;
        const next=(height(x+2.56*side,z)-y)/2.56;
        // A broad sample spans both triangles of the ground, so narrow
        // changes of slope cannot draw rows of missing or restored cards.
        const slope=max(rise,.89*next);
        const steep=smooth(.16,.59,slope);
        const woodland=1.-.84*smooth(.52,.98,forest(x,z))*smooth(6.,16.,dist);
        const texture=.92+.08*noise(x*.18+z*.051,z*.216-39.2);
        field[k]=Math.round(255*sat(end*max(reach*dry*steep,.94*turfToe)*woodland*texture));
      }
    }
    return creekFaceValues=field;
  }
  function creekFace(x,z) {
    const b=creekFaceBounds;
    if(x<=b.x||x>=b.xEnd||z<=b.z||z>=b.zEnd)return 0;
    const a=(x-b.x)/facePitch,v=(z-b.z)/facePitch;
    const i=a|0,j=v|0,p=i+j*faceCols, field=creekFaceValues||creekFaceMap();
    const mask=lerp(lerp(field[p],field[p+1],a-i),lerp(field[p+faceCols],field[p+faceCols+1],a-i),v-j);
    // Bilinear sampling must not bridge across the exact, curving boundary
    // of exposed stones or the low-water thread.
    return mask>0.&&!streamBed(x,z,.28)?mask/255:0.;
  }
  function creekFacePatch(x,z,size) {
    const b=creekFaceBounds;
    if(x>=b.xEnd||z>=b.zEnd||x+size<=b.x||z+size<=b.z)return false;
    const a=max(0,floor((x-b.x)/facePitch)), r=min(faceCols-1,Math.ceil((x+size-b.x)/facePitch));
    const q=max(0,floor((z-b.z)/facePitch)), bottom=min(faceRows-1,Math.ceil((z+size-b.z)/facePitch));
    const field=creekFaceValues||creekFaceMap();
    for(let j=q;j<=bottom;j++)for(let i=a;i<=r;i++)if(field[i+j*faceCols]>13)return true;
    return false;
  }



  // Ground far from a visitor steps out 2, 4, 8, 16, 32, 64 m. The
  // transition strip has a real extra vertex on each coarse triangle touching
  // the finer ring. Unlike skirts this never opens a crack against the sky.
  const NORTH=1, WEST=2, SOUTH=3, EAST=4;
  function heightOnStrip(r,x,z) {
    const du=(x-r.x)/r.pitch, dv=(z-r.z)/r.pitch;
    const i=du|0, j=dv|0, u=du-i, v=dv-j, k=j*r.cols+i;
    const P=r.elev;
    const a=P[k], b=P[k+r.cols], c=P[k+1], d=P[k+r.cols+1];
    let h = u+v<=1 ? a*(1-u-v)+b*v+c*u : b*(1-u)+c*(1-v)+d*(u+v-1);
    const idx=((r.edge===NORTH || r.edge===SOUTH)?i:j) - r.first;
    if (idx<0 || idx>=r.count) return h;
    const m=P[r.mid+idx];
    if (u+v<=1) {
      if (j===0 && r.edge===NORTH) return h+min(1-u-v,u)*(2*m-a-c);
      if (i===0 && r.edge===WEST)  return h+min(1-u-v,v)*(2*m-a-b);
    } else {
      if (j===r.rows-2 && r.edge===SOUTH) return h+min(u+v-1,1-u)*(2*m-b-d);
      if (i===r.cols-2 && r.edge===EAST)  return h+min(u+v-1,1-v)*(2*m-c-d);
    }
    return h;
  }

  // Geometry is immutable across changes of graphics quality. Keep only the
  // typed surface data and the compact CPU directory, never a scene or GPU
  // object. Every rebuilt view gets independent indices, occlusion state and
  // tree shade, so a context reset cannot inherit stale draw ranges.
  function strips() {
    if(!landform)landform=createStrips().map(sampleStrip);
    return landform.map(r=>({...r}));
  }
  function createStrips() {
    const result=[];
    function strip(x,z,xEnd,zEnd,pitch,edge=0,first=0,count=0) {
      const cols=1+(xEnd-x)/pitch, rows=1+(zEnd-z)/pitch;
      const mid=cols*rows;
      result.push({ x,z,xEnd,zEnd,pitch,edge,first,count,cols,rows,mid,
                    elev:new Float32Array(mid+count) });
    }
    strip(x0,z0,x1,z1,STEP);
    let pad=0, pitch=STEP;
    for(const to of [208,528,960,1728,4864]) {
      pitch *= 2;
      const n=(to-pad)/pitch, w=(x1-x0+2*pad)/pitch, h=(z1-z0+2*pad)/pitch;
      strip(x0-to,z0-to,x1+to,z0-pad,pitch,SOUTH,n,w);
      strip(x0-to,z1+pad,x1+to,z1+to,pitch,NORTH,n,w);
      strip(x0-to,z0-pad,x0-pad,z1+pad,pitch,EAST,0,h);
      strip(x1+pad,z0-pad,x1+to,z1+pad,pitch,WEST,0,h);
      pad=to;
    }
    strip(fine.x,fine.z,fine.xEnd,fine.zEnd,fine.pitch);
    result[result.length-1].brook=true;
    return result;
  }

  // A single, stable record shared by terrain, sward and swept subplots.
  // Caching a conservative visibility decision never changes its layout.
  function prism(x,y,z,dx,dz,hx,hy,hz) {
    return {x,y,z,dx,dz,hx,hy,hz,occlusionEpoch:0,occluded:false,data:null,end:0};
  }
  function sampleStrip(r) {
    const {cols, rows, pitch, count, mid, first, edge, elev} = r;
    const n=mid+count, pos=new Float32Array(n*3),parts=[];
    const biome=new Uint8Array(n*4), creek=new Uint8Array(n*2), normal=new Int16Array(n*3);
    // One byte of biome data each for woodland, humidity, erosion and shadows.
    function emit(k,x,z) {
      const core=pitch===STEP&&x<x1&&z<z1;
      const h=r.brook?fineH[k]:(core?H[k]:ground(x,z));
      const f=core?F[k]*(1-clearing(x,z)):visibleForest(x,z);
      const wm=core?W[k]:humidity(x,z);
      const j=k*3, t=k*4;
      pos[j]=x; pos[j+2]=z;
      elev[k]=h;
      const r2 = x*x+z*z;
      // Beyond the last individual trees the same shaded canopy forms a soft,
      // irregular skyline. It is not the ground used for planting trees.
      const far = r2>720*720 && f>.015;
      const crown=far ? f*smooth(720,1130,Math.sqrt(r2))
                    *(11.2 + 3.2*noise(.073*x,.073*z) + 2.8*noise(.174*x,.174*z)) : 0;
      pos[j+1]=h+crown;
      biome[t] = Math.round(f*255);
      biome[t+1] = Math.round(wm*255);
      if(r.brook && z>streamEnd && z<streamStart) {
        const row=streamRows(z);
        creek[k*2]=Math.round(255*streamBankMask(x,z,h,row));
        // Encoded fixed dampness, not a camera or simulated wave effect.
        creek[k*2+1]=Math.round(255*(1.-smooth(-.061,.068,h-streamStage(row))));
      }
      biome[t+2] = r2<650*650 ? Math.round((core?B[k]:bare(x,z))*255) : 0;
      let canopyShadow=0;
      if(f<.95 && r2>315*315 && r2<1290*1290) {
        // Approximate penumbrae for the grassy openings beyond the live
        // PCF map. Test the directional light ray against a coarse treeline.
        for(let l=7;l<=26;l+=9) {
          const ax=x-.611*l, az=z-.792*l;
          const tree=visibleForest(ax,az);
          if(tree<.2)continue;
          const obstruction=ground(ax,az)+tree*16-h-.958*l;
          canopyShadow=max(canopyShadow,smooth(-5,5,obstruction));
        }
      }
      biome[t+3]=Math.round(max(164*f,120*canopyShadow));
    }
    for (let j=0,k=0; j<rows; j++) for(let i=0; i<cols; i++,k++) {
      emit(k, r.x+i*pitch, r.z+j*pitch);
    }
    function encode(k,dx,dz) {
      const inv=32767/Math.sqrt(1+dx*dx+dz*dz);
      normal[k*3]=Math.round(-dx*inv);
      normal[k*3+1]=Math.round(inv);
      normal[k*3+2]=Math.round(-dz*inv);
    }
    for (let j=0,k=0; j<rows; j++) for(let i=0; i<cols; i++,k++){
      const lo=k-(i>0?1:0), hi=k+(i+1<cols?1:0),
            top=k-(j>0?cols:0), bottom=k+(j+1<rows?cols:0);
      const dx=(elev[hi]-elev[lo])/((hi-lo)*pitch);
      const dz=(elev[bottom]-elev[top])*cols/((bottom-top)*pitch);
      encode(k,dx,dz);
    }
    const horizontal=edge===NORTH||edge===SOUTH;
    for(let i=0; i<count; i++){
      const t=first+i, k=mid+i;
      const p=horizontal ? t+(edge===SOUTH?(rows-1)*cols:0)
                         : t*cols+(edge===EAST?cols-1:0);
      const q=p+(horizontal?1:cols);
      emit(k,(pos[p*3]+pos[q*3])*.5,(pos[p*3+2]+pos[q*3+2])*.5);
      for(let d=0; d<3; d++) normal[k*3+d]=(normal[p*3+d]+normal[q*3+d])/2;
    }
    // Partition for independent frustum rejection without repeating vertices.
    const removed=pitch===STEP ? (fine.xEnd-fine.x)*(fine.zEnd-fine.z)/(STEP*STEP) : 0;
    const corners=((cols-1)*(rows-1)-removed)*6 + count*3;
    const obj=n>65535 ? new Uint32Array(corners) : new Uint16Array(corners);
    const step=64,sub=8;
    let at=0;
    for(let iz=0; iz<rows-1; iz+=step) for(let ix=0; ix<cols-1; ix+=step) {
      const left=max(0,ix), top=max(0,iz), right=min(cols-1,ix+step), bottom=min(rows-1,iz+step);
      const start=at;
      let y0=Infinity, y1=-Infinity;
      const tiles=[];
      for(let tZ=top;tZ<bottom;tZ+=sub) for(let tX=left;tX<right;tX+=sub) {
        const aX=min(right,tX+sub),aZ=min(bottom,tZ+sub);
        const firstIndex=at;
          for(let j=tZ;j<aZ;j++)for(let i=tX;i<aX;i++){
            if(removed&&fineContains(r.x+i*pitch,r.z+j*pitch))continue;
            const a=i+j*cols, b=a+cols, c=a+1, d=b+1;
            const t=(horizontal?i:j)-first;
            const split = t>=0 && t<count;
            const m=mid+t;
            if(split && edge===NORTH && j===0) {
              obj[at++]=a;obj[at++]=b;obj[at++]=m;
              obj[at++]=m;obj[at++]=b;obj[at++]=c;
            } else if(split && edge===WEST && i===0) {
              obj[at++]=a;obj[at++]=m;obj[at++]=c;
              obj[at++]=m;obj[at++]=b;obj[at++]=c;
            } else {
              obj[at++]=a;obj[at++]=b;obj[at++]=c;
            }
            if(split && edge===SOUTH && j===rows-2) {
              obj[at++]=b;obj[at++]=m;obj[at++]=c;
              obj[at++]=m;obj[at++]=d;obj[at++]=c;
            } else if(split && edge===EAST && i===cols-2) {
              obj[at++]=b;obj[at++]=d;obj[at++]=m;
              obj[at++]=b;obj[at++]=m;obj[at++]=c;
            } else {
              obj[at++]=b;obj[at++]=d;obj[at++]=c;
            }
          }
        if(firstIndex===at)continue;
        const hx=(aX-tX)*pitch*.5,hz=(aZ-tZ)*pitch*.5;
        const x=r.x+tX*pitch+hx,z=r.z+tZ*pitch+hz;
        const tl=pos[(tZ*cols+tX)*3+1],tr=pos[(tZ*cols+aX)*3+1];
        const bl=pos[(aZ*cols+tX)*3+1],br=pos[(aZ*cols+aX)*3+1];
        const dx=(tr-tl+br-bl)/(hx*4),dz=(bl-tl+br-tr)/(hz*4);
        let lo=Infinity,hi=-Infinity;
        for(let id=firstIndex;id<at;id++){
          const v=obj[id]*3;
          const y=pos[v+1], a=y-dx*(pos[v]-x)-dz*(pos[v+2]-z);
          lo=min(lo,a);hi=max(hi,a);
          y0=min(y0,y);y1=max(y1,y);
        }
        const tile=prism(x,(lo+hi)*.5,z,dx,dz,hx+.04,(hi-lo)*.5+.04,hz+.04);
        tile.data=obj.subarray(firstIndex,at);
        tiles.push(tile);
      }
      const leftX=r.x+left*pitch,topZ=r.z+top*pitch;
      const rightX=r.x+right*pitch,bottomZ=r.z+bottom*pitch;
      if(start!==at)parts.push({start,count:at-start,tiles,leftX,topZ,rightX,bottomZ,y0,y1});
    }
    if(at!==corners)throw new Error('Unclosed terrain transition');
    r.shape={pos,normal,biome,creek,obj,parts};
    return r;
  }

  function meshStrip(T,r,parent,material) {
    const {pos,normal,biome,creek,obj,parts}=r.shape;
    const axes=r.positions=new T.BufferAttribute(pos,3);
    const normals=new T.BufferAttribute(normal,3,true);
    const environment=r.environment=new T.BufferAttribute(biome.slice(),4,true);
    const brook=new T.BufferAttribute(creek,2,true);
    const indices=new T.BufferAttribute(obj.slice(),1).setUsage(T.DynamicDrawUsage);
    // All parts in a strip share a GPU index buffer but pack into disjoint
    // ranges. Until Three confirms submission, accumulate outstanding writes
    // instead of losing them when a part is offscreen for several updates.
    const writes={epoch:1};
    indices.onUpload(()=>{
      indices.clearUpdateRanges();
      writes.epoch++;
    });
    for(const block of parts) {
      let original=block.start;
      const tiles=block.tiles.map(s=>{
        const tile=prism(s.x,s.y,s.z,s.dx,s.dz,s.hx,s.hy,s.hz);
        tile.data=s.data;
        tile.packedAt=original;
        original+=s.data.length;
        return tile;
      });
      const g=new T.BufferGeometry();
      g.setAttribute('position',axes);
      g.setAttribute('normal',normals);
      g.setAttribute('groundClass',environment);
      g.setAttribute('groundCreek',brook);
      g.setIndex(indices);
      g.setDrawRange(block.start,block.count);
      const pad=.04;
      g.boundingBox=new T.Box3(
        new T.Vector3(block.leftX,block.y0-pad,block.topZ),
        new T.Vector3(block.rightX,block.y1+pad,block.bottomZ));
      g.boundingSphere=g.boundingBox.getBoundingSphere(new T.Sphere());
      const part=new T.Mesh(g,material);
      part.name='Field / '+r.pitch+' m';
      part.fieldBlock={start:block.start,tiles,a:0,b:0,writes,epoch:0,pending:{start:0,count:0}};
      part.receiveShadow=true;
      part.matrixAutoUpdate=false;
      parent.add(part);
    }
  }

  // Test the plane support function of an inclined box, not just its AABB.
  // Every indexed vertex lies inside this conservative prism, including
  // junction vertices on coarse strip boundaries.
  function prismPlane(plane,p) {
    const n=plane.normal;
    const d=n.x*p.x+n.y*p.y+n.z*p.z+plane.constant;
    const r=abs(n.x+n.y*p.dx)*p.hx+abs(n.z+n.y*p.dz)*p.hz+abs(n.y)*p.hy;
    return d+r;
  }
  function prismInView(planes,p,mask=63) {
    // A broad part wholly inside a camera plane certifies every contained
    // vertex for that plane. Only test faces cutting the parent footprint.
    while(mask) {
      const lowest=mask&-mask;
      if(prismPlane(planes[31-Math.clz32(lowest)],p)<0)return false;
      mask^=lowest;
    }
    return true;
  }
  function boxPlaneMask(planes,box) {
    const lo=box.min,hi=box.max;
    let mask=0;
    for(let i=0;i<6;i++) {
      const p=planes[i],n=p.normal;
      const x=n.x>0,y=n.y>0,z=n.z>0;
      const high=n.x*(x?hi.x:lo.x)+n.y*(y?hi.y:lo.y)+n.z*(z?hi.z:lo.z)+p.constant;
      if(high<0)return -1;
      const low=n.x*(x?lo.x:hi.x)+n.y*(y?lo.y:hi.y)+n.z*(z?lo.z:hi.z)+p.constant;
      if(low<0)mask|=1<<i;
    }
    return mask;
  }
  // A conservative horizon from the real, opaque ground in the walking area.
  // For each world axis (both signs), store the *lowest* elevation visible
  // across a short interval on a grid line. A candidate is rejected only if
  // every ray toward its entire swept box passes below an earlier ground row.
  // This is geometry, not feedback from the previous frame: rapid turns and
  // jumps cannot reveal stale tiles. No leaf, trunk or alpha card occludes.
  function landHorizon(grid,ctx) {
    const half=36, scale=24, bins=half*2;
    const steps=[10,20,38,72,126,207,313,440];
    // Run cuts along genuine mesh edges. Never use a split seam itself;
    // a line one cell away is linear between the regular vertices again.
    const extra=[[],[],[],[]];
    function rowAt(r,east,coord,save,first) {
      const along=east?(coord-r.x)/r.pitch:(coord-r.z)/r.pitch;
      const start=east?along:along*r.cols;
      const inc=east?r.cols:1;
      const n=east?r.rows:r.cols;
      const vertices=r.positions.array;
      for(let j=0;j<n;j++)
        save[first+j]=vertices[3*(start+j*inc)+1];
    }
    for(let i=1;i+3<grid.length;i+=4) {
      const a=grid[i],b=grid[i+1],w=grid[i+2],e=grid[i+3];
      const width=a.rows-1, pitch=a.pitch;
      for(const ratio of [.16,.46,.78]) {
        const d=max(1,min(width-1,Math.round(ratio*width)))*pitch;
        for(let face=0;face<4;face++){
          const EW=face<2, s=face===0?e:face===1?w:face===2?b:a;
          const coord=face===0?e.x+d:face===1?w.xEnd-d:face===2?b.z+d:a.zEnd-d;
          const line=new Float32Array(EW?w.rows+width*2:a.cols);
          rowAt(s,EW,coord,line,EW?width:0);
          if(EW) {
            rowAt(a,true,coord,line,0);
            rowAt(b,true,coord,line,width+w.rows-1);
          }
          extra[face].push({coord,pitch,from:EW?a.z:a.x,line});
        }
      }
    }
    const levels=steps.length+extra[0].length;
    const walls=Array.from({length:4},()=>({
      count:0,depth:new Float32Array(levels),
      slope:new Float32Array(levels*bins)
    }));
    // Reuse a conservative range across tiny steps, head bob and turns.
    // The projected observer rectangle widens every sampled row on both
    // sides and lowers its slope. The test prism expands by the same amounts.
    const motion=0.39, bob=0.13;
    let epoch=0, homeX=Infinity,homeY=Infinity,homeZ=Infinity;
    let ex=Infinity,ey=Infinity,ez=Infinity,active=false;
    function write(wall,level,d,across,pitch,heights,base,width,inc) {
      // The ground is exactly linear between adjacent vertices of each row.
      // Bounding each interval therefore needs only its two endpoints and the
      // intermediate vertices, even at shallow viewing angles.
      wall.depth[level]=d+motion;
      const angles=wall.slope,first=level*bins;
      const up=1/(d+motion),down=1/(d-motion),stride=d/(pitch*scale);
      const stretch=motion*(1.+half/scale)/pitch;
      let x=across-half*stride;
      for(let i=0;i<bins;i++) {
        const left=x-stretch,end=x+stride+stretch;
        let slope=level?angles[first+i-bins]:-999;
        if(left>=0&&end<width-1) {
          const a=left|0,b=end|0;
          const start=base+a*inc, stop=base+b*inc;
          const l=lerp(heights[start],heights[start+inc],left-a);
          const r=lerp(heights[stop],heights[stop+inc],end-b);
          let low=min(l,r);
          for(let k=start+inc;k<=stop;k+=inc)low=min(low,heights[k]);
          const dy=low-ey-bob-.055;
          slope=max(slope,dy*(dy<0?down:up));
        }
        angles[first+i]=slope;
        x+=stride;
      }
    }
    function scan(face,along,across,sign,length,width,alongStride,sideStride) {
      const wall=walls[face];
      let level=0;
      for(let j=0;j<steps.length;j++) {
        const row=floor(along+.5+sign*steps[j]/STEP);
        if(row<0||row>=length)break;
        const d=(row-along)*STEP*sign;
        write(wall,level++,d,across,STEP,horizonH,row*alongStride,width,sideStride);
      }
      const profiles=extra[face];
      for(let i=0;i<profiles.length;i++){
        const a=profiles[i],d=(a.coord-(face<2?ex:ez))*sign;
        const side=((face<2?ez:ex)-a.from)/a.pitch;
        write(wall,level++,d,side,a.pitch,a.line,0,a.line.length,1);
      }
      wall.count=level;
    }
    function refresh(eye) {
      if(eye.x===ex&&eye.y===ey&&eye.z===ez)return;
      ex=eye.x;ey=eye.y;ez=eye.z;
      active=near(ex,ez)&&ey>height(ex,ez)+.36;
      if(!active)return;
      if(abs(ex-homeX)<=motion&&abs(ey-homeY)<=bob&&abs(ez-homeZ)<=motion)return;
      homeX=ex;homeY=ey;homeZ=ez;epoch++;
      const a=(ex-x0)/STEP,b=(ez-z0)/STEP;
      scan(0,a,b, 1,nx,nz,1,nx);
      scan(1,a,b,-1,nx,nz,1,nx);
      scan(2,b,a, 1,nz,nx,nx,1);
      scan(3,b,a,-1,nz,nx,nx,1);
    }
    function buried(p) {
      if(!active)return false;
      if(p.occlusionEpoch!==epoch) {
        p.occlusionEpoch=epoch; p.occluded=test(p);
      }
      return p.occluded;
    }
    function test(p) {
      const rx=p.x-homeX,rz=p.z-homeZ;
      const east=abs(rx)>abs(rz),axial=east?rx:rz,side=east?rz:rx;
      const ha=(east?p.hx:p.hz)+motion, hs=(east?p.hz:p.hx)+motion;
      const d=abs(axial),front=d-ha,back=d+ha;
      if(front<9)return false;
      const side0=side-hs,side1=side+hs;
      const lo=floor(half+scale*side0/(side0<0?front:back));
      const hi=floor(half+scale*side1/(side1>0?front:back));
      if(lo<0||hi>=bins)return false;
      const wall=walls[(east?0:2)+(axial<0?1:0)];
      let level=wall.count-1;
      while(level>=0&&wall.depth[level]>=front-.06)level--;
      if(level<0)return false;
      const y=p.y-homeY+p.hy+bob+abs(east?p.dz:p.dx)*hs;
      const tilt=(east?p.dx:p.dz)*(axial<0?-ha:ha);
      const above=max((y-tilt)/front,(y+tilt)/back)+.00003;
      const start=bins*level;
      for(let k=start+lo;k<=start+hi;k++)
        if(above>=wall.slope[k])return false;
      return true;
    }
    // Main-camera only. A complete world-space swept box is required.
    // A changed pose before update, an invalid bound or an uninitialised
    // horizon is treated as visible, not as evidence of occlusion.
    const bounds=prism(0,0,0,0,0,0,0,0);
    function occluded(center,halfExtent) {
      const eye=ctx.camera?.position;
      if(!active||!eye||eye.x!==ex||eye.y!==ey||eye.z!==ez)return false;
      if(!center||!halfExtent||!(halfExtent.x>=0&&halfExtent.y>=0&&halfExtent.z>=0)
           ||!Number.isFinite(center.x+center.y+center.z+
              halfExtent.x+halfExtent.y+halfExtent.z))return false;
      bounds.x=center.x; bounds.y=center.y; bounds.z=center.z;
      bounds.hx=halfExtent.x; bounds.hy=halfExtent.y; bounds.hz=halfExtent.z;
      return test(bounds);
    }
    return {refresh,buried,occluded};
  }
  function clipGround(mesh,clip,horizon) {
    const g=mesh.geometry, block=mesh.fieldBlock;
    const broad=boxPlaneMask(clip.planes,g.boundingBox);
    if(broad<0) { mesh.visible=false;return; }
    let mask0=0,mask1=0;
    const tiles=block.tiles;
    for(let j=0;j<tiles.length;j++){
      if((broad&&!prismInView(clip.planes,tiles[j],broad))||horizon.buried(tiles[j]))continue;
      if(j<32)mask0|=1<<j;else mask1|=1<<(j-32);
    }
    mesh.visible=!!(mask0||mask1);
    if(!mesh.visible || (mask0===block.a&&mask1===block.b))return;
    block.a=mask0;block.b=mask1;
    const target=g.index.array;
    let at=block.start,first=Infinity,last=0;
    for(let j=0;j<tiles.length;j++){
      const tile=tiles[j];
      if(j<32 ? !(mask0&(1<<j)) : !(mask1&(1<<(j-32)))){
        // Its old address may be overwritten by a later tile.
        tile.packedAt=-1;
        continue;
      }
      const end=at+tile.data.length;
      if(tile.packedAt!==at) {
        target.set(tile.data,at);
        if(first===Infinity)first=at;
        last=end; tile.packedAt=at;
      }
      at=end;
    }
    if(first<last) {
      const dirty=block.pending;
      if(block.epoch===block.writes.epoch) {
        last=max(last,dirty.start+dirty.count);
        first=min(first,dirty.start);
      } else {
        block.epoch=block.writes.epoch;
        g.index.updateRanges.push(dirty);
      }
      dirty.start=first; dirty.count=last-first;
      g.index.needsUpdate=true;
    }
    g.setDrawRange(block.start,at-block.start);
  }

  function addTreeShade(rings, shade) {
    for(const r of rings) {
      if(r.pitch>8) continue;
      const c=r.environment.array, v=r.positions.array;
      for(let i=0,p=0; i<v.length; i+=3,p+=4) {
        const x=v[i], z=v[i+2];
        if(x*x+z*z>570*570) continue;
        const mask=sat(shade(x,z)||0);
        c[p+3]=Math.round(max(mask*255,c[p]*.31,c[p+3]*smooth(325,555,Math.sqrt(x*x+z*z))));
      }
      r.environment.needsUpdate=true;
    }
  }


  // A seamless four-channel detail tile. Red: soil moisture, green: clumps,
  // blue: self-shadowed deciduous tree tops, alpha: a mat of fallen stems.
  // This is a material, not a photograph of the view or a horizon backdrop.
  let atlasBytes = null;
  function groundAtlas() {
    if (atlasBytes) return atlasBytes;
    const N=512, mask=N-1;
    const id=(x,z) => (x&mask)+N*(z&mask);
    const data=new Uint8Array(N*N*4);
    let s=0x9bba62;
    function unit() {
      s ^= s<<13; s ^= s>>>17; s ^= s<<5;
      return (s>>>0)*2.3283064365386963e-10;
    }
    function tile(x,z,period,seed) {
      const px=x/period, pz=z/period;
      const i=px|0, j=pz|0, border=(N/period)-1;
      const ii=((i+1)&border)+seed, jj=((j+1)&border)+seed;
      const u=cubic(px-i), v=cubic(pz-j);
      return lerp(lerp(hash(i+seed,j+seed),hash(ii,j+seed),u),
                  lerp(hash(i+seed,jj),hash(ii,jj),u),v);
    }
    const peaks=new Float32Array(N*N), albedo=new Float32Array(N*N);
    const straw=new Float32Array(N*N);
    // Each crown is the envelope of uneven, overlapping boughs. Occlusion is
    // computed from the surrounding canopy in the direction of the sun.
    for(let k=0;k<4800;k++) {
      const x=unit()*N,z=unit()*N,r=3.7+unit()*5.15, base=2.7+unit()*5.9;
      const tint=.74+.48*unit();
      for(let j=0;j<7;j++) {
        const a=unit()*6.2831853;
        const bx=x+Math.sin(a)*r*.58,bz=z+Math.cos(a)*r*.64;
        const br=r*(.33+.36*unit()), inv=1/(br*br);
        const threshold=base+r*(.61+unit()*.51);
        for(let v=floor(bz-br);v<=bz+br;v++)for(let u=floor(bx-br);u<=bx+br;u++){
          const dx=bx-u,dz=bz-v,d=1-(dx*dx+dz*dz)*inv;
          if(d<=0)continue;
          const p=id(u,v), h=threshold+br*(.34+.67*d)*Math.sqrt(d);
          if(h>peaks[p]){peaks[p]=h; albedo[p]=tint;}
        }
      }
    }
    // Cured blades and their fine shadows break the smoothness of the land
    // between physical clumps. The tile is sampled at two incommensurate scales.
    for(let k=0;k<6900;k++) {
      const x=unit()*N, z=unit()*N, angle=unit()*6.2831853;
      for(let j=0;j<6;j++){
        const a=angle+(unit()-.5)*2.91, l=3+floor(unit()*10);
        const tx=x+unit()*4, tz=z+unit()*4;
        const dx=Math.cos(a), dz=Math.sin(a);
        const over=(unit()-.28)*.56, under=unit()*.26;
        for(let m=0;m<l;m++) {
          const p=tx+dx*m, q=tz+dz*m;
          straw[id(p,q)]+=over;
          straw[id(p+1,q+1)]-=under;
        }
      }
    }
    for(let z=0;z<N;z++) for(let x=0;x<N;x++){
      const k=id(x,z), stamp=k*4;
      const low=tile(x,z,64,116), a=tile(x,z,16,5), b=tile(x,z,8,198), c=tile(x,z,2,32);
      const gradX=(peaks[id(x+1,z)]-peaks[id(x-1,z)])*.35;
      const gradZ=(peaks[id(x,z+1)]-peaks[id(x,z-1)])*.35;
      const ndl=sat((.69+.44*gradX+.57*gradZ)/Math.sqrt(1+gradX*gradX+gradZ*gradZ));
      const blocker=max(0,peaks[id(x-2,z-3)]-peaks[k]-2.47,
                          peaks[id(x-4,z-6)]-peaks[k]-5.82);
      const sh=.18+.16*sat((peaks[k]-6)*.09)+ndl*.57/(1+blocker);
      const fleck=unit()-.5;
      data[stamp]  =Math.round(255*sat(.5+.309*low+.164*a+.077*b));
      data[stamp+1]=Math.round(255*sat(.5+.166*a+.162*b+.281*c+.36*fleck));
      data[stamp+2]=Math.round(255*sat(sh*albedo[k]+.22*fleck+.050*c));
      data[stamp+3]=Math.round(255*sat(.47+.80*straw[k]+.154*c+.17*fleck));
    }
    return atlasBytes=data;
  }

  // Seed-bearing patches on the exposed shoulder dry out before the small
  // hollows on either side. The same tint follows both the earth and the
  // clumps on it. It stays put when the observer walks across the field.
  const summerColour=`
    vec3 seasonTint(vec2 p,float humidity) {
      p+=vec2(3.6,5.1)*(humidity-.5);
      vec2 ridge=(p-vec2(11.,-56.))/vec2(53.,39.);
      ridge.y-=.53*ridge.x;
      float sun=(1.-smoothstep(.15,.93,dot(ridge,ridge)))
                 *(1.-smoothstep(27.,38.,p.x+.23*(p.y+49.)));
      vec2 lee=(p-vec2(46.,-26.))/vec2(27.,38.);
      vec2 low=(p-vec2(-52.,-103.))/vec2(56.,59.);
      float pocket=(1.-smoothstep(.08,1.05,dot(lee,lee)))
                  + 1.36*(1.-smoothstep(.08,1.12,dot(low,low)));
      return vec3(1.)+vec3(.337,.197,.332)*sun-vec3(.219,.2,.207)*pocket;
    }
  `;

  // Fine captured ground and stochastic moor grass share the same world UVs.
  // Exposure and palette are linear. The dry soil poking through a tuft and the
  // broad sunlit meadow are the same material at different viewing distances.
  let creekDust;
  function gravelMap() {
    if(creekDust)return creekDust;
    const N=256, rgba=new Uint8Array(N*N*4), tops=new Float32Array(N*N);
    let s=21724487;
    const toss=()=>{
      s^=s<<13;s^=s>>>17;s^=s<<5;
      return (s>>>0)*2.3283064365386963e-10;
    };
    const clampByte=n=>max(0,min(255,n+.5));
    const at=(x,z)=>((z%N+N)%N)*N+(x%N+N)%N;
    for(let i=0;i<tops.length;i++){
      const gray=toss();
      rgba[i*4]=70+27*gray;rgba[i*4+1]=105+10*gray;
      rgba[i*4+2]=92+48*toss();rgba[i*4+3]=255;
    }
    for(let i=0;i<2600;i++){
      const x=toss()*N,z=toss()*N, r=.95+5.25*toss()**2.05;
      const aspect=.49+.47*toss(),angle=toss()*6.2831853;
      const ca=Math.cos(angle),sa=Math.sin(angle);
      const gray=toss(), hue=toss(), profile=.24+.57*toss();
      for(let j=floor(z-r);j<=z+r;j++)for(let k=floor(x-r);k<=x+r;k++){
        const dx=(k-x)/r,dz=(j-z)/r, u=ca*dx+sa*dz,v=(ca*dz-sa*dx)/aspect;
        const q=u*u+v*v+.14*abs(u*v)+.06*u;
        if(q>1.)continue;
        const y=(1.-q)**.71*r*profile,p=at(k,j);
        if(y<=tops[p])continue;
        tops[p]=y;
        rgba[p*4]=clampByte((83+111*gray)*(.67+.34*smooth(.0,.68,1-q))+(toss()-.5)*23);
        rgba[p*4+2]=clampByte(65+154*hue);
      }
    }
    for(let z=0;z<N;z++)for(let x=0;x<N;x++){
      const h=tops[at(x-1,z-1)]-tops[at(x+1,z+1)];
      rgba[(z*N+x)*4+1]=clampByte(125+42*h);
    }
    return creekDust=rgba;
  }

  const bodyHeader = summerColour+`
    varying vec3 vGroundP;
    varying vec4 vGroundHabitat;
    varying vec2 vGroundCreek;
    uniform sampler2D gWeather;
    uniform sampler2D gPattern;
    uniform sampler2D gLeaf;
    uniform sampler2D gSoil;
    uniform sampler2D gTuftShade;
    uniform sampler2D gGravel;
    uniform sampler2D gFootpath;
    uniform vec4 gPathRegion;
    uniform vec3 gShadeStart;
    uniform vec2 gSunProject;
    uniform float gInvSpan;
    uniform float gClock;
    uniform float gScans;
    #ifdef RELIEF_NORMALS
      varying vec3 vGroundUp;
      uniform sampler2D gLeafD;
      uniform sampler2D gSoilD;
      uniform float gReliefReady;
      uniform sampler2D gLeafN;
      uniform sampler2D gSoilN;
    #endif
  `;
  const soilPaint = `
    #include <color_fragment>
    vec2 gp=vGroundP.xz;
    float gd=distance(vGroundP,cameraPosition);
    float gHorizon=smoothstep(118.,481.,gd);
    float gClear=1.0-smoothstep(9.0,33.0,gd);
    float gSoilBlend=0.;
    vec2 gFineNormal=vec2(0.);
    vec4 farBands=texture2D(gPattern, gp*(1./407.0)+vec2(.18,.67));
    vec4 earth=texture2D(gPattern, gp*(1./103.8)-vec2(.303,.432));
    vec4 tufts=texture2D(gPattern, gp*(1./36.71)+.011*earth.rg);
    float patchTone=clamp(vGroundHabitat.y+.22*(earth.r-.5)+.28*(tufts.r-.5),0.,1.);
    float gForest=smoothstep(.04,.96,vGroundHabitat.r+(tufts.g-.5)*.24);
    float gBare=smoothstep(.1,.77,vGroundHabitat.z+(tufts.r-.5)*.26);
    // Exposed earth vanishes behind the intervening blades at grazing angles.
    gBare*=1.-.98*smoothstep(8.,59.,gd);
    float gUnder=vGroundHabitat.a;
    vec3 gPale=vec3(.108,.147,.021);
    vec3 gFresh=vec3(.054,.107,.012);
    vec3 gColour=mix(gPale,gFresh,patchTone);
    vec3 gFaint=mix(vec3(.151,.244,.056),vec3(.099,.199,.037),patchTone);
    // Lower pockets collect cool ambient light, while the sunny crown keeps
    // the brighter colour of drying stems.
    float hollow=1.-smoothstep(-35.,-15.,vGroundP.y);
    gFaint*=vec3(1.)-vec3(.20,.17,.13)*hollow;
    // The lee end of the long hayfield ripens earlier than its exposed
    // shoulder. Preserve its light, yellow-green tip in the wooded valley.
    float hayfield=smoothstep(-462.,-404.,gp.x)*(1.-smoothstep(-91.,-41.,gp.x))
                   *smoothstep(335.,405.,-gp.y)*(1.-smoothstep(708.,784.,-gp.y));
    float season=smoothstep(-301.,-147.,gp.x+31.*(farBands.r-.5));
    vec3 bleach=mix(vec3(.783,.812,.811),vec3(1.386,1.225,1.113),season);
    gFaint*=mix(vec3(1.),bleach,hayfield);
    vec2 gap=(gp-vec2(151.,-506.))/vec2(121.,193.);
    // This isolated saddle faces away from the dry hayfield. It catches
    // cooler, diffuse skylight while the exposed western ridge stays warm.
    gFaint*=vec3(1.)-vec3(.081,.203,-.29)*(1.-smoothstep(.06,.68,dot(gap,gap)));
    gColour=mix(gColour,gFaint,gHorizon);
    float grain=dot(tufts.rga-vec3(.50,.50,.47),vec3(.41,.44,.49))
                  + dot(earth.rg-vec2(.5),vec2(.33,.21));
    float sweep=texture2D(gPattern,(gp-vec2(1.9,.65)*gClock)*.0123+.13*farBands.r).r;
    float gWaves=(sweep-.5)*smoothstep(3.,21.,gd)*.14;
    // Clumps on the remote cut meadow are subpixel; a quiet variation
    // remains in the direction of the bank instead of a perfectly flat fill.
    // Reuse two independently scaled, mipfiltered samples of the same turf.
    float fieldFibre=(.165*(earth.r-.5)+.20*(tufts.r-.5))*hayfield*gHorizon;
    gColour *= max(.19,1.+mix(grain,.39*(farBands.r-.5),gHorizon)+gWaves+fieldFibre);
    #ifdef SMALL_GROUND
      float turf=.45+.35*smoothstep(1.5,15.,gd)+.20*smoothstep(14.,42.,gd);
    #else
      float turf=.34+.44*smoothstep(2.,20.,gd)+.22*smoothstep(16.,50.,gd);
    #endif
    gColour*=turf*seasonTint(gp,vGroundHabitat.y);
    float leafLitter=clamp(gForest+.26*gUnder+.83*gBare + .38*(earth.g-.5),0.,1.);
    vec3 gLoam=mix(vec3(.095,.064,.034),vec3(.045,.037,.021),gForest);
    gLoam*=.75+.43*earth.r+.32*(tufts.g-.5);
    float gPatch=smoothstep(.16,.84,leafLitter);
    gColour=mix(gColour,gLoam,gPatch*(1.-gHorizon*.32));
    // At this footprint individual stems cannot resolve, but mats of matted
    // leaves and young grassy drifts still can. Thread that surface through
    // the mid-field so isolated grass cards never sit on single-tone earth.
    // The textures are filtered, stable in world space, and neutral in hue.
    float pasture=smoothstep(42.,105.,gd)*(1.-smoothstep(1040.,1800.,gd))
      *(1.-smoothstep(.055,.375,gForest))*(1.-.69*smoothstep(.10,.74,gUnder))
      *(1.-smoothstep(.19,.62,vGroundHabitat.z))*(1.-vGroundCreek.x);
    if(pasture>.003) {
      vec2 bank=mat2(.947,.321,-.321,.947)*gp;
      vec2 curl=(farBands.rg-.5)*.51+(earth.rg-.5)*.125;
      vec4 sward=texture2D(gPattern,bank*vec2(.0147,.0239)+curl+vec2(.36,.17));
      vec2 nap=mat2(.791,-.612,.612,.791)*bank;
      vec4 thatch=texture2D(gPattern,nap*vec2(.0373,.0581)+.67*curl+vec2(.71,.34));
      float weave=dot(sward.rga-vec3(.50,.50,.467),vec3(.71,.51,.51))+
                  dot(thatch.rga-vec3(.50,.50,.467),vec3(.29,.48,.35))+
                  .30*(tufts.g-.5);
      // Less than a fifth of the meadow's original brightness, regardless
      // of slope; lighting, the green pigments and aerial haze remain intact.
      gColour*=1.+pasture*clamp(weave,-.19,.19);
    }
    if(gd<34.0) {
      // Trigonometric bases are constants to keep tangent conversion exact.
      // A and B have unrelated pitches, origins and rotations.
      mat2 A=mat2(.9171,.3987,-.3987,.9171);
      mat2 B=mat2(.5891,-.8081,.8081,.5891);
      vec2 uv0=A*vec2(gp.x,-gp.y)*.6531+vec2(.37,.16);
      vec2 uv1=B*vec2(gp.x,-gp.y)*.7159+vec2(.74,.59);
      // Four filtered height slices approximate a short ray through the scan.
      // Fading the physical excursion, instead of switching to a new texture,
      // lets embedded grass roots and the soil meet at walking speed.
      float pLight=1.;
      gSoilBlend=clamp(.17+.71*gPatch+.46*(tufts.r-.5)+.53*(earth.r-.5),0.,1.);
      #ifdef RELIEF_NORMALS
        if(gd<3.75 && gReliefReady>.5) {
          float strength=1.-smoothstep(1.48,3.75,gd);
          vec3 toEye=(cameraPosition-vGroundP)/max(gd,.01);
          vec2 shore=toEye.xz/max(.49,dot(toEye,normalize(vGroundUp)));
          vec2 ray=vec2(shore.x,-shore.y)*(.025*strength);
          vec2 rg=A*ray*.6531, rs=B*ray*.7159;
          float slab=.0775;
          for(int layer=0;layer<4;layer++){
            float slice=.15+.145*float(layer);
            float rayH=slice-.37;
            float leafH=texture2D(gLeafD,uv0+rg*rayH).r;
            float soilH=texture2D(gSoilD,uv1+rs*rayH).r;
            float level=mix(leafH,soilH,gSoilBlend);
            slab+=.145*smoothstep(slice-.0725,slice+.0725,level);
          }
          uv0+=rg*(slab-.37);
          uv1+=rs*(slab-.37);
          vec2 incident=vec2(gSunProject.x,-gSunProject.y)*.00345;
          float ahead=mix(texture2D(gLeafD,uv0+A*incident*.6531).r,
                          texture2D(gSoilD,uv1+B*incident*.7159).r,gSoilBlend);
          float occluded=smoothstep(.108,.263,ahead-slab);
          pLight=1.+strength*((slab-.37)*.86-.43*occluded);
        }
      #endif
      vec3 scan0=texture2D(gLeaf,uv0).rgb;
      vec3 scan1=texture2D(gSoil,uv1).rgb;
      vec3 al0=scan0*vec3(1.687,1.941,2.845);
      vec3 al1=scan1*vec3(1.938,2.144,3.051);
      // Coloured leaf litter, short ground plants, twigs and mineral soil.
      float leafOnDirt=smoothstep(.015,.188,scan0.r-scan0.g);
      float veins=texture2D(gPattern,(B*gp)*.3934).a;
      vec4 pores=texture2D(gPattern,(A*gp)*1.937+.13*earth.rg);
      float micro=(pores.g-.5)*.49+(pores.a-.47)*.76;
      float grit=smoothstep(.72,.93,pores.g+.18*pores.r);
      vec3 albedo=mix(al0,al1,gSoilBlend);
      vec3 textureGain=clamp(albedo*albedo,vec3(.12),vec3(2.78));
      textureGain*=mix(vec3(.83,1.06,.83),vec3(1.24,.86,1.04),leafOnDirt);
      gColour*=mix(vec3(1.),textureGain,gScans*gClear)*pLight;
      gColour*=1.+(.53*(veins-.47)+micro)*gClear;
      gColour+=vec3(.029,.021,.013)*grit*gClear*(.33+.67*gPatch);
      // In shade the scan reads as damp umber rather than red chalk.
      // Keep the fine variation between moss and exposed mineral grains.
      vec3 humus=gColour*vec3(.987,1.048,.762);
      humus.g+=max(0.,humus.r-humus.g)*.242;
      humus.b-=max(0.,humus.b-.61*humus.g)*.67;
      gColour=mix(gColour,humus,gPatch*(1.-smoothstep(3.,11.,gd)));
      #ifdef RELIEF_NORMALS
        vec2 n0=texture2D(gLeafN,uv0).xy*2.-vec2(1.);
        vec2 n1=texture2D(gSoilN,uv1).xy*2.-vec2(1.079,1.072);
        gFineNormal=mix(n0*A,n1*B,gSoilBlend)*(gClear*gScans*.93);
        gFineNormal+=(pores.ag-vec2(.47,.5))*gClear*.18;
      #endif
      // The grass is projected along sun rays, not vertically, so its root can
      // remain lit while a second tuft catches the tip's occlusion.
      vec2 shadowUV=(gp-gSunProject*vGroundP.y-gShadeStart.xz)*gInvSpan;
      float edgeDist=max(abs(shadowUV.x),abs(shadowUV.y));
      float shade=texture2D(gTuftShade,shadowUV+.5).r
                  *(1.0-smoothstep(.455,.495,edgeDist))
                  *(1.0-smoothstep(.19,.328,length(gp-cameraPosition.xz)*gInvSpan));
      gColour*=1.-.39*shade*gClear;
    }
    // Projected foliage occlusion persists behind the live shadow frustum;
    // a lower weight at the viewer leaves high-frequency PCF light shafts.
    float forestDepth=smoothstep(25.,174.,gd);
    gColour*=1.-gUnder*(.32+.36*forestDepth);
    float canopyFade=smoothstep(206.,566.,gd)*gForest;
    float detail=farBands.b*1.35+.48*earth.b+.31*(farBands.r-.5);
    vec3 forestColour=mix(vec3(.026,.039,.013),vec3(.005,.017,.024),
                           smoothstep(410.,1115.,gd));
    float canopyDensity=.73+.54*smoothstep(.19,.81,farBands.r*.73+earth.g*.27);
    forestColour*=max(.15,detail)*(.83+.32*patchTone)*canopyDensity;
    #ifdef RELIEF_NORMALS
      // A tree can disappear into a single texel long before its copse does.
      // Keep that broad, self-shaded layer as individual impostors thin out.
      // The crown map is mip-filtered; nothing flashes at grazing angles.
      vec2 standUV=mat2(.92,.392,-.392,.92)*gp/949.+(farBands.rg-.5)*.021;
      float cluster=texture2D(gPattern,standUV).b;
      float lee=smoothstep(-.065,.27,dot(vGroundUp.xz,vec2(.611,.792)));
      float groupLight=clamp(.65+.72*cluster-.22*lee,.56,1.28);
      forestColour*=mix(1.,groupLight,smoothstep(480.,1030.,gd));
    #endif
    // The north-facing crowns on the high saddle pick up more skylight.
    float blueSpur=smoothstep(1140.,1510.,-gp.y)
                  *(1.-smoothstep(281.,596.,abs(gp.x-178.)))
                  *smoothstep(-52.,-21.,vGroundP.y);
    forestColour+=vec3(.0027,.009,.048)*blueSpur;
    // Keep the tint of the west-facing stands where individual cards fade.
    // The mask belongs to the terrain; turning the camera never recolors it.
    float westCanopy=smoothstep(389.,631.,-gp.x)*(1.-smoothstep(291.,624.,-gp.y));
    forestColour+=vec3(.010,.019,.004)*westCanopy;
    gColour=mix(gColour,forestColour,canopyFade);
    // Thin reclaimed breaks high on the western slope carry low scrub.
    // They are cooler than the broad, exposed hayfield in the foreground.
    float brush=smoothstep(478.,640.,-gp.x)*smoothstep(64.,141.,-gp.y)
               *(1.-smoothstep(442.,510.,-gp.y));
    // Darken the actual regrowth at the margins, not the entire clearing.
    // Mixing a flat 57% of blue forest into open pasture erased its light.
    float regrowth=smoothstep(.015,.39,gForest);
    gColour=mix(gColour,forestColour,brush*(.055+.29*regrowth)*(1.-gForest)*gHorizon);
    gColour*=mix(vec3(1.),vec3(1.59,1.47,.79),brush*(1.-gForest)*gHorizon);
    float cloud=texture2D(gWeather,(gp-vec2(5.2,1.77)*gClock)/9600.).r;
    if(vGroundCreek.x>.001) {
      // Neutral wet silt, sandstone and resolvable fine quartz in the cut.
      // Keep newly exposed gravel stationary, not part of the current.
      // Moving highlights belong to the shallower water ribbon itself.
      vec3 pebble=texture2D(gGravel,mat2(.84,-.54,.54,.84)*gp*.47).rgb;
      float stony=smoothstep(.22,.72,.90*pebble.r+.10*tufts.g);
      float sorted=smoothstep(.25,.73,earth.r*.54+tufts.g*.46);
      vec3 silt=mix(vec3(.079,.067,.046),vec3(.147,.126,.089),sorted);
      vec3 chalk=mix(vec3(.224,.211,.174),vec3(.492,.464,.387),pebble.b);
      vec3 mineral=mix(silt,chalk,stony);
      mineral+=vec3(.089,.089,.084)*stony*smoothstep(.64,.83,pebble.b);
      mineral*= (.84+.28*earth.g)*(.76+.56*pebble.g);
      // A moist waterline darkens individual grains. Bars just above it
      // dry to irregular pale flecks, broken by soil pockets and sedges.
      mineral*=mix(vec3(1.09,1.065,1.02),vec3(.68,.713,.74),vGroundCreek.y);
      float moss=smoothstep(.48,.75,tufts.r)*smoothstep(.19,.81,1.-vGroundCreek.x);
      mineral=mix(mineral,vec3(.075,.106,.030),moss*.52);
      float edge=clamp(vGroundCreek.x+(tufts.r-.5)*.16+(pebble.r-.5)*.12,0.,1.);
      gColour=mix(gColour,mineral,smoothstep(.08,.85,edge));
    }
    float outsideTread=1.;
    vec2 pathUV=(gp-gPathRegion.xy)*gPathRegion.zw;
    if(all(greaterThan(pathUV,vec2(0.))) && all(lessThan(pathUV,vec2(1.)))) {
      vec4 tread=texture2D(gFootpath,pathUV);
      if(tread.a>.005) {
        outsideTread=1.-smoothstep(.005,.19,tread.a);
        float compaction=smoothstep(.28,.92,tread.r);
        vec2 mulchUV=mat2(.92,.39,-.39,.92)*gp*.66;
        vec3 chips=texture2D(gGravel,mulchUV*.59).rgb;
        vec3 quartz=texture2D(gGravel,vec2(-mulchUV.y,mulchUV.x)*1.54+vec2(.37,.79)).rgb;
        vec4 grit=texture2D(gPattern,mulchUV*2.5);
        vec4 chaff=texture2D(gPattern,mat2(.58,-.81,.81,.58)*mulchUV*.70+vec2(.21,.57));
        vec3 soil=texture2D(gSoil,mulchUV+vec2(.34,.63)).rgb;
        vec3 fallen=texture2D(gLeaf,mulchUV*.64+vec2(.68,.23)).rgb;
        float stones=smoothstep(.47,.67,chips.r)*(.31+tread.g*.62);
        float splinter=smoothstep(.075,.28,(grit.a-.47)*1.7+(grit.g-.5)*.62);
        float fibre=(grit.a-.47)*(.54-.19*compaction);
        vec3 humus=mix(vec3(.068,.048,.025),vec3(.119,.086,.049),tread.b);
        float earthGain=max(.36,.56+.42*tread.g+fibre+.83*(grit.g-.5)
                                 +1.23*(chips.g-.47)+.25*(chaff.a-.47));
        vec3 mineral=mix(vec3(.118,.100,.072),vec3(.252,.222,.168),chips.b);
        float dryLeaf=max(smoothstep(.045,.24,fallen.r-fallen.g),splinter*.58)*
                            (1.-.57*compaction);
        vec3 treadAlbedo=humus*earthGain+gScans*vec3(.12,.078,.045)*
                        max(-.18,soil.r*1.65+soil.g*.68-.42);
        treadAlbedo=mix(treadAlbedo,vec3(.166,.108,.046),dryLeaf*.67);
        float leafMat=smoothstep(.20,.68,chaff.r*.61+grit.a*.39)*(1.-.52*compaction);
        vec3 litter=mix(vec3(.048,.038,.019),vec3(.121,.083,.045),
                        clamp(.34+.68*splinter+.22*(chips.g-.5),0.,1.));
        treadAlbedo=mix(treadAlbedo,litter,.37*leafMat);
        treadAlbedo=mix(treadAlbedo,mineral,stones*(.27+.38*compaction));
        treadAlbedo+=vec3(.087,.073,.052)*smoothstep(.59,.78,quartz.r)*
                      (.28+.44*compaction);
        float moss=smoothstep(.54,.77,.44*tread.b+.56*grit.r)*(1.-compaction);
        treadAlbedo=mix(treadAlbedo,vec3(.061,.079,.023),.63*moss);
        treadAlbedo*=1.-gUnder*(.32+.36*forestDepth);
        float splits=(grit.a-.47)*.52+(grit.r-.5)*.29+(chaff.r-.5)*.84;
        float spread=tread.a*(1.-tread.r);
        float scuffed=smoothstep(-.02,.93,tread.r+splits*spread)*smoothstep(.0,.32,tread.a);
        float verge=(.090+.28*leafMat)*spread*smoothstep(.007,.38,tread.a);
        gColour=mix(gColour,mix(treadAlbedo,litter,.63),verge);
        gColour=mix(gColour,treadAlbedo,scuffed*.94);
        // Flatten the taller leaf-scan bump, not the underlying terrain
        // normal. Grains remain matte while root geometry catches real light.
        gFineNormal*=1.-.64*scuffed;
      }
    }
    // Sunlit grass on the open combe shoulders is a little warmer than
    // the long meadow. Woodland occlusion and wet stones keep their shade.
    float combe=smoothstep(-147.,-121.,gp.x)*(1.-smoothstep(-61.,-43.,gp.x))*
                 smoothstep(53.,77.,-gp.y)*(1.-smoothstep(148.,173.,-gp.y));
    float openCombe=combe*(1.-gForest)*(1.-vGroundCreek.x)*(1.-gUnder);
    float litKnolls=smoothstep(.22,.80,.62*earth.g+.38*tufts.r);
    gColour*=1.+(vec3(.139,.175,.064)+vec3(.047,.064,.035)*litKnolls)*openCombe;
    // Under a real woodland canopy, weathered leaves read as umber
    // and damp hollows as olive moss, not grey dust. Reuse the stationary
    // wetness and litter channels; the scans still own the fine texture.
    float forestFloor=smoothstep(.16,.68,gForest)*
      smoothstep(.13,.50,gUnder+.27*gForest)*(1.-smoothstep(48.,111.,gd));
    forestFloor*=outsideTread*(1.-smoothstep(0.,.064,vGroundCreek.x))*(1.-combe);
    if(forestFloor>.001) {
      float duff=smoothstep(.28,.70,.52*earth.r+.48*tufts.a);
      float mossBed=smoothstep(.38,.655,.46*patchTone+.34*earth.g+.20*tufts.r);
      mossBed*=.44+.56*smoothstep(.27,.75,.66*tufts.g+.34*farBands.r);
      vec3 humusHue=mix(vec3(1.27,.970,.68),vec3(1.48,.930,.53),duff);
      vec3 mossHue=mix(vec3(1.02,1.139,.47),vec3(.85,1.24,.46),mossBed);
      vec3 floorHue=mix(humusHue,mossHue,mossBed);
      // Reassign albedo chroma, not illumination. Preserve the existing
      // scan contrasts, tree shade and daylight, even in the darkest hollows.
      const vec3 luma=vec3(.2126,.7152,.0722);
      vec3 floorColour=gColour*floorHue;
      floorColour*=dot(gColour,luma)/max(.00001,dot(floorColour,luma));
      gColour=mix(gColour,floorColour,.91*forestFloor);
    }
    diffuseColor.rgb=gColour*(1.02-.18*cloud);
  `;

  function surface(ctx) {
    const T=ctx.THREE;
    const small=ctx.quality==='low'||ctx.mobile||(ctx.renderer?.capabilities?.maxTextures||16)<11;
    const pending=[], owned=[];
    const aniso=min(small?2:6,ctx.renderer?.capabilities?.getMaxAnisotropy?.()||1);
    const repeat=(map,label)=>{
      map.name=label;
      map.wrapS=map.wrapT=T.RepeatWrapping;
      map.magFilter=T.LinearFilter;
      map.minFilter=T.LinearMipmapLinearFilter;
      map.generateMipmaps=true;
      map.colorSpace=T.NoColorSpace;
      map.needsUpdate=true;
      owned.push(map);
      return map;
    };
    const tile=repeat(new T.DataTexture(groundAtlas(),512,512,T.RGBAFormat),'Canopy / turf');
    tile.anisotropy=aniso;
    const gravel=repeat(new T.DataTexture(gravelMap(),256,256,T.RGBAFormat),'Brook / gravel and wet silt');
    gravel.anisotropy=min(4,aniso);
    const footpath=repeat(new T.DataTexture(treadAtlas(),pathTexW,pathTexH,T.RGBAFormat),
                          'Woodland / trampled tread');
    footpath.wrapS=footpath.wrapT=T.ClampToEdgeWrapping;
    footpath.anisotropy=aniso;
    const black=repeat(new T.DataTexture(new Uint8Array([0,0,0,255]),1,1,T.RGBAFormat),'Neutral shade');
    const light=ctx.sunDirection||new T.Vector3(-.44,.69,-.57);
    const assets=window.MeadowTerrainAssets;
    const uniforms={
      gGravel:{value:gravel}, gFootpath:{value:footpath},
      gPathRegion:{value:new T.Vector4(pathBounds.x,pathBounds.z,
                       1/(pathBounds.xEnd-pathBounds.x),1/(pathBounds.zEnd-pathBounds.z))},
      gWeather:{value:window.MeadowSky?.getCloudPattern?.(T)||black},
      gPattern:{value:tile},
      gLeaf:{value:black}, gLeafN:{value:black}, gSoil:{value:black}, gSoilN:{value:black},
      gLeafD:{value:black},gSoilD:{value:black},gReliefReady:{value:0},
      gTuftShade:{value:black},
      gShadeStart:{value:new T.Vector3()},
      gSunProject:{value:new T.Vector2(light.x/light.y,light.z/light.y)},
      gInvSpan:{value:0}, gClock:{value:0}, gScans:{value:0}
    };
    if(assets && typeof document!=='undefined' && T.TextureLoader) {
      const loader=new T.TextureLoader();
      const names={gLeaf:'grass',gSoil:'soil'};
      if(!small){
        names.gLeafN='grassNormal'; names.gSoilN='soilNormal';
        names.gLeafD='grassDepth'; names.gSoilD='soilDepth';
      }
      for(const u in names){
        const src=assets[names[u]];
        if(!src) continue;
        pending.push(new Promise(resolve=>{
          const tex=loader.load(src,()=>{uniforms[u].value=tex;resolve(true);},
            undefined,()=>resolve(false));
          repeat(tex,'Ground / '+names[u]).anisotropy=aniso;
        }));
      }
    }
    const ready=Promise.all(pending).then(ok=>{
      const required=small?2:4;
      if(ok.length>=required && ok.slice(0,required).every(Boolean)) uniforms.gScans.value=1;
      if(ok.length===6 && ok.every(Boolean)) uniforms.gReliefReady.value=1;
    });
    const m=new T.MeshLambertMaterial({color:0xffffff,dithering:!small});
    m.name='Ground / sunlit pasture & humus';
    m.defines=small ? { SMALL_GROUND:1 } : { RELIEF_NORMALS:1 };
    m.customProgramCacheKey=()=>small?'pasture-low':'pasture-detail';
    m.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,uniforms);
      shader.vertexShader=shader.vertexShader.replace('#include <common>',`
        #include <common>
        attribute vec4 groundClass;
        attribute vec2 groundCreek;
        varying vec2 vGroundCreek;
        #ifdef RELIEF_NORMALS
          varying vec3 vGroundUp;
        #endif
        varying vec4 vGroundHabitat;
        varying vec3 vGroundP;
      `).replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vGroundHabitat=groundClass;
        vGroundCreek=groundCreek;
        vGroundP=position;
        #ifdef RELIEF_NORMALS
          vGroundUp=normal;
        #endif
      `);
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <common>','#include <common>\n'+bodyHeader)
        .replace('#include <color_fragment>',soilPaint)
        .replace('#include <normal_fragment_maps>',`
          #include <normal_fragment_maps>
          #ifdef RELIEF_NORMALS
            vec3 alongGround=vec3(gFineNormal.x,0.,-gFineNormal.y);
            normal=normalize(normal+mat3(viewMatrix)*alongGround);
          #endif
        `);
    };
    function update(t) {
      uniforms.gClock.value=t;
      const st=ctx.grassOcclusion;
      if(st?.texture && st.origin && st.span>0) {
        uniforms.gTuftShade.value=st.texture;
        uniforms.gShadeStart.value=st.origin;
        uniforms.gInvSpan.value=1/st.span;
      } else {
        uniforms.gTuftShade.value=black;
        uniforms.gInvSpan.value=0;
      }
    }
    function dispose(){
      m.dispose();
      for(const tex of owned) tex.dispose();
    }
    return {material:m,uniforms,ready,update,dispose};
  }

  // A low-angle sward beyond the last close grass. Each tiny cluster is a
  // cutout made from bent strokes rather than a solid alpha ramp. It persists
  // at one spot in the meadow as the close, individually rooted plants fade.
  function makeFringeTexture(T) {
    const cw=128, ch=64, w=cw*8, h=ch*4;
    const pixels=new Uint8Array(w*h*4);
    let s=0x5bb4f129;
    function R() {
      s=(Math.imul(s,1664525)+1013904223)|0;
      return (s>>>0)*2.3283064365386963e-10;
    }
    for(let card=0;card<32;card++) {
      const px=(card%8)*cw, py=(card>>3)*ch;
      const wind=R()*13-6;
      const bouquet=R();
      function mark(x,y,r,light,gold,hue) {
        const j=floor(y);
        if(j<2||j>=ch-2)return;
        for(let i=max(3,floor(x-r));i<=min(cw-4,floor(x+r));i++) {
          const k=4*((j+py)*w+i+px);
          pixels[k]=min(255,60*light);
          pixels[k+1]=gold;
          pixels[k+2]=hue;
          pixels[k+3]=255;
        }
      }
      const dry=R()<.33;
      const count=5+floor(4*R());
      for(let bunch=0;bunch<count;bunch++) {
        const root=9+(cw-18)*(bunch+.35*R()+.27)/count+(R()-.5)*8;
        const height=26+22*R(), tilt=wind+(R()-.5)*16;
        const value=.46+.97*R(), hue=20+208*R();
        const n=9+floor(12*R());
        for(let i=0;i<n;++i) {
          const base=root+(R()-.5)*13;
          const fall=R();
          const tall=height*(.45+.63*R())*(1.-.24*fall);
          const lean=tilt+(R()-.5)*36*fall;
          const sweep=(R()-.5)*19;
          const radius=.5+1.6*R();
          const strength=value*(.48+1.13*R())*(R()<.07?2.16:1.);
          const straw=(dry?29:9)*R();
          // Stagger the real blade feet within the tuft: one continuous,
          // fully opaque root row mip-filtered into a dark horizontal dash.
          const phase=base*.139+fall*7.31,seat=2+5*(phase-floor(phase));
          for(let j=0;j<=tall;j++) {
            const t=j/tall;
            const x=base+lean*t+sweep*(t-t*t);
            const width=radius*(.54+.46*smooth(.0,.30,t))*(1.-t*t);
            mark(x,j+seat,width,strength*(.78+.44*t),straw,hue);
          }
        }
        // Stray flowering stalks and narrow seed heads catching light.
        if(R()<.72) {
          const tall=min(ch-9,height*(1.+.33*R()));
          const x=root+tilt;
          for(let j=0;j<tall;j++) mark(root+tilt*j/tall,j+2,.45,1.08,26,95);
          if(bouquet>.76 && R()<.67) {
            for(let j=-1;j<3;j++)mark(x,tall+j+2,2.1-.27*j*j,2.8,218,122);
          } else {
            const length=3+floor(7*R());
            for(let j=1;j<=length;j++)mark(x-tilt*j/tall,tall+3-j,.93+R()*.7,1.7+R(),43,136);
          }
        }
      }
    }
    const tex=new T.DataTexture(pixels,w,h,T.RGBAFormat);
    tex.name='Pasture / distant seed heads';
    tex.minFilter=T.LinearMipmapLinearFilter; tex.magFilter=T.LinearFilter;
    tex.generateMipmaps=true; tex.needsUpdate=true;
    return tex;
  }

  const fringeVertex=summerColour+`
    #include <common>
    #include <fog_pars_vertex>
    uniform float gClock;
    uniform vec3 gLight;
    uniform vec4 gBand;
    attribute vec4 shoot;
    attribute vec4 blade;
    attribute vec4 tone;
    varying vec2 vCellUV;
    varying vec3 vTurf;
    varying vec2 vSlope;
    varying float vRise;
    varying float vBladeV;
    #ifdef TRUE_RIBBONS
      uniform float gViewPixels;
      varying float vBladeSeed;
    #endif
    void main() {
      vec3 eye=cameraPosition-shoot.xyz;
      float d=length(eye);
      // The per-clump smoothstep below is staggered across a *linear*
      // envelope, avoiding synchronised mid-band growth and recession.
      float energy=min(clamp((d-gBand.x)/(gBand.y-gBand.x),0.,1.),
                       clamp((gBand.w-d)/(gBand.w-gBand.z),0.,1.));
      if(energy<.015) {
        gl_Position=vec4(-2.,-2.,0.,1.);
        return;
      }
      #ifdef TRUE_RIBBONS
        // The shared cluster is only an instancing origin. Each blade has
        // its own seat, direction, width, length and two-segment bent profile.
        // None of those bases depends on the viewer or the wind.
        float id=position.z, t=position.y;
        float seed=fract(.669*blade.w+.514*tone.b+.61803399*(id+1.));
        float reach=fract(5.41*seed+.79*tone.g);
        float habit=fract(15.79*seed+.46*tone.r);
        float angle=6.2831853*fract(tone.b+.38196601*id+.067*habit);
        vec2 axis=vec2(cos(angle),sin(angle)), side=vec2(-axis.y,axis.x);
        vec2 seat=(.07+.47*sqrt(reach))*blade.z*(axis*.94+side*(habit-.5)*.51);
        vec2 xz=shoot.xz+seat;
        float tall=shoot.w*(.72+.28*habit);
        float pixels=tall*projectionMatrix[1][1]*gViewPixels*.5/max(1.,d);
        float aperture=smoothstep(.56,1.56,pixels);
        float arrive=smoothstep(.065+.19*seed,.78+.19*seed,energy)*aperture;
        if(arrive<.012){gl_Position=vec4(-2.,-2.,0.,1.);return;}
        float gust=sin(.43*xz.x+.145*xz.y-1.08*gClock)
                  +.31*sin(.82*xz.x-.54*xz.y-1.69*gClock);
        // A small screen-coverage allowance keeps the narrow ribbons from
        // flickering out at normal FOV, without making broad alpha quads.
        float halfWidth=(.021+.033*reach)*mix(1.34,1.,smoothstep(1.,3.,pixels));
        float lean=tall*(.21+.53*reach)*t*t;
        vec2 offset=seat+axis*lean+side*(position.x*halfWidth*(1.-.53*t))
                    +vec2(1.,.34)*(.031*gust*t*t);
        float h=shoot.y+dot(seat,blade.xy)-.026+t*tall*(1.-.09*reach*t*t);
        vec4 mvPosition=modelViewMatrix*vec4(shoot.x+offset.x,h,shoot.z+offset.y,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
        vSlope=xz;
        vRise=arrive;
        vBladeV=t;
        vBladeSeed=fract(5.3*habit+.27*seed);
        float lambert=max(0.,dot(gLight,normalize(vec3(-blade.x,1.,-blade.y))));
        float light=(.54+.77*lambert)*(.781+.434*tone.g)*(1.-.745*tone.a);
        vec3 pigment=mix(vec3(.098,.143,.024),vec3(.043,.089,.009),tone.r);
        pigment=mix(pigment,vec3(.107,.129,.027),.45*smoothstep(.85,1.,seed));
        // Stable narrow-leaf illumination. The tips catch diffuse daylight;
        // no eye-facing atlas colour or baked black silhouette is involved.
        float leafSide=.95+.12*abs(dot(side,gLight.xz));
        vTurf=pigment*light*leafSide*(.77+.75*t+.20*(habit-.5))*seasonTint(xz,tone.r);
      #else
      // The line across the root follows the real slope, not a level plane.
      vec2 side=vec2(eye.z,-eye.x)/max(.1,length(eye.xz));
      vec2 spread=side*blade.z*position.x;
      vec2 xz=shoot.xz;
      float gust=.50+.26*sin(.43*xz.x+.145*xz.y-1.08*gClock)
                   +.17*sin(.15*xz.x-.074*xz.y-.48*gClock)
                   +.10*sin(.84*xz.x+.41*xz.y-1.95*gClock);
      vec2 tip=vec2(1.,.34)*gust*.075*position.y;
      float factor=smoothstep(.49*tone.b,.49*tone.b+.51,energy);
      // Fade a thin silhouette into the adjacent sward without compressing
      // it into a strip just above the ground at either end of the band.
      float h=shoot.y+dot(spread,blade.xy)-.026+position.y*shoot.w*(.76+.24*factor);
      vec4 mvPosition=modelViewMatrix*vec4(shoot.x+spread.x+tip.x,h,shoot.z+spread.y+tip.y,1.);
      gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
      float variant=floor(31.99*blade.w);
      vec2 uv=vec2(position.x+.5,position.y);
      if(tone.b<.5)uv.x=1.-uv.x;
      vCellUV=(vec2(mod(variant,8.),floor(variant/8.))+uv)*vec2(.125,.25);
      vSlope=xz;
      vRise=factor;
      vBladeV=uv.y;
      float lambert=max(.0,dot(gLight,normalize(vec3(-blade.x,1.,-blade.y))));
      float light=(.54+.77*lambert)*(.781+.434*tone.g)*(1.-.745*tone.a);
      vTurf=mix(vec3(.098,.143,.024),vec3(.043,.089,.009),tone.r)*light*seasonTint(xz,tone.r);
      #endif
    }
  `;
  const fringeFragment=`
    #include <common>
    #include <fog_pars_fragment>
    uniform sampler2D gWeather;
    uniform sampler2D strokes;
    uniform float gClock;
    varying vec2 vCellUV;
    varying vec3 vTurf;
    varying vec2 vSlope;
    varying float vRise;
    varying float vBladeV;
    #ifdef TRUE_RIBBONS
      varying float vBladeSeed;
    #endif
    void main() {
      #ifdef TRUE_RIBBONS
        #ifdef RIBBON_AA
          float surfaceAlpha=vRise;
        #else
          // A stable threshold belongs to a blade, not a screen pixel.
          if(vRise<.07+.91*vBladeSeed)discard;
          float surfaceAlpha=1.;
        #endif
        float cloud=texture2D(gWeather,(vSlope-vec2(5.2,1.77)*gClock)/9600.).r;
        gl_FragColor=vec4(vTurf*(1.02-.18*cloud),surfaceAlpha);
      #else
      vec4 p=texture2D(strokes,vCellUV);
      float stalk=smoothstep(.025,.20,vBladeV);
      float fade=1.-vRise;
      if(p.a*(.28+.72*stalk)<.26+.76*fade*fade)discard;
      vec3 traits=p.rgb/p.a;
      float sun=texture2D(gWeather,(vSlope-vec2(5.2,1.77)*gClock)/9600.).r;
      float edge=smoothstep(.285,.749,p.a);
      float sheen=mix(.916,.153+traits.r*3.20,.71+.29*edge);
      // A subpixel bundle mixes with nearby blades, not black leaf edges.
      // Keep the hill's shade in vTurf but retire the dark strokes produced
      // by the stand-alone atlas contrast, especially low in each tuft.
      sheen=mix(.92,clamp(sheen,.70,1.42),.50+.10*smoothstep(.13,.41,vBladeV));
      float warm=traits.b-.5;
      vec3 colour=vTurf*vec3(1.+warm*.52,1.,1.-warm*.36);
      colour+=vec3(.24,.119,.003)*traits.g*(.22+.78*smoothstep(.14,.55,traits.g));
      gl_FragColor=vec4(colour*sheen*(1.02-.18*sun),1.);
      #endif
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }
  `;

  function fringe(ctx,land) {
    const T=ctx.THREE, small=ctx.quality==='low'||ctx.mobile;
    // Match the footprint of the individual grass layer at every quality.
    const low=ctx.quality==='low'||(!ctx.quality&&ctx.mobile);
    const mid=!low&&(ctx.quality==='medium'||ctx.mobile);
    const scale=ctx.grassBudget?.outerScale;
    const reach=Number.isFinite(scale)?max(.8,min(1.25,scale)):1;
    const thick=!low&&!mid;
    const start=(low?28:mid?34:38)*reach,full=(low?48:mid?58:71)*reach;
    const aa=thick&&!!ctx.renderer?.getContext?.()?.getContextAttributes?.()?.antialias;
    const strokes=thick?null:makeFringeTexture(T);
    if(strokes)strokes.anisotropy=min(3,ctx.renderer?.capabilities?.getMaxAnisotropy?.()||1);
    const group=new T.Group();
    group.name='Bent seed heads / outer pasture';
    const mat=new T.ShaderMaterial({
      name:'Distant meadow / backlit clumps',
      defines:thick?{TRUE_RIBBONS:1,...(aa?{RIBBON_AA:1}:{})}:{},
      alphaToCoverage:aa,
      uniforms:{
        ...T.UniformsUtils.clone(T.UniformsLib.fog),
        strokes:{value:strokes},
        gViewPixels:{value:ctx.renderer?.domElement?.height||720},
        gClock:land.uniforms.gClock, gWeather:land.uniforms.gWeather,
        gBand:{value:new T.Vector4(start,full,thick?210:small?141:181,thick?258:small?175:223)},
        gLight:{value:ctx.sunDirection||new T.Vector3(-.44,.69,-.57).normalize()}
      },
      vertexShader:fringeVertex,fragmentShader:fringeFragment,
      fog:true, side:T.DoubleSide
    });
    const blocks=[], n=48, span=80;
    const step=span/n;
    // One fixed root order, two conservative bounds on the submitted span.
    // The first and last potentially visible plots are found independently;
    // a camera turn never regenerates, shuffles or dither-swaps the stems.
    const sectorN=8, sectorSize=span/sectorN;
    function sectors(X,Z,source,blade,membership,count) {
      const result=new Array(sectorN*sectorN);
      const half=sectorSize*.5;
      for(let j=0;j<count;j++){
        const i=membership[j],k=j*4;
        let s=result[i];
        if(!s){
          const x=X+sectorSize*(i%sectorN)+half;
          const z=Z+sectorSize*floor(i/sectorN)+half;
          result[i]=s={x,z,dx:0,dz:0,hx:half+1.6,hz:half+1.6,n:0,
              lo:Infinity,hi:-Infinity,y:0,hy:0,first:j,end:0};
        }
        s.n++;s.end=j+1;s.dx+=blade[k];s.dz+=blade[k+1];
      }
      const list=result.filter(Boolean).sort((a,b)=>b.end-a.end);
      for(const s of list) { s.dx/=s.n;s.dz/=s.n; }
      for(let j=0;j<count;j++){
        const s=result[membership[j]],k=j*4;
        const u=blade[k]-s.dx,v=blade[k+1]-s.dz;
        const y=source[k+1]-s.dx*(source[k]-s.x)-s.dz*(source[k+2]-s.z);
        const pad=blade[k+2]*(thick?.61:.5)*Math.sqrt(u*u+v*v)+abs(s.dx+.34*s.dz)*.09+.041;
        s.lo=min(s.lo,y-pad);s.hi=max(s.hi,y+source[k+3]+pad);
      }
      for(let j=0;j<list.length;j++){
        const s=list[j];
        const p=prism(s.x,(s.lo+s.hi)*.5,s.z,s.dx,s.dz,s.hx,(s.hi-s.lo)*.5,s.hz);
        p.first=s.first;p.end=s.end;list[j]=p;
      }
      return list;
    }
    const minRoot=mat.uniforms.gBand.value.x-.05,maxRoot=mat.uniforms.gBand.value.w+.05;
    function extent(eye,frustum,horizon,list,first) {
      const half=sectorSize*.5+.32;
      for(let k=0;k<list.length;k++){
        const s=list[k], u=abs(eye.x-s.x),v=abs(eye.z-s.z);
        const a=max(0,u-half),b=max(0,v-half);
        if(a*a+b*b>maxRoot*maxRoot)continue;
        if(u<minRoot&&v<minRoot){
          const h=abs(eye.y-s.y)+s.hy+half*(abs(s.dx)+abs(s.dz));
          if((u+half)*(u+half)+(v+half)*(v+half)+h*h<minRoot*minRoot)continue;
        }
        if(!frustum||(prismInView(frustum.planes,s)&&!horizon.buried(s)))
          return first?s.first:s.end;
      }
      return 0;
    }
    const capacity=n*n*(thick?2:1);
    const membership=new Uint8Array(capacity);
    const ribbonPositions=[],ribbonIndices=[];
    if(thick)for(let k=0;k<10;k++){
      const o=k*5;
      ribbonPositions.push(-1,0,k,1,0,k,-1,.54,k,1,.54,k,0,1,k);
      ribbonIndices.push(o,o+1,o+2,o+1,o+3,o+2,o+2,o+3,o+4);
    }
    const qa=new T.Float32BufferAttribute(thick?ribbonPositions:[-.5,0,0,.5,0,0,.5,1,0,-.5,1,0],3);
    const qi=new T.Uint16BufferAttribute(thick?ribbonIndices:[0,1,2,2,3,0],1);
    // A jittered, stable field in compact culling groups. Far-frustum clumps
    // cost no rasterisation even while looking back across the whole valley.
    for(let j=-3;j<3;j++)for(let i=-4;i<4;i++) {
      const X=i*span, Z=j*span;
      const origins=new Float32Array(4*capacity), blades=new Float32Array(4*capacity);
      const pigments=new Uint8Array(4*capacity);
      let count=0,yMin=Infinity,yMax=-Infinity;
      for(let v=0;v<n;v++)for(let u=0;u<n;u++)for(let extra=0;extra<=(thick?1:0);extra++) {
        let a=i*n+u,b=j*n+v;
        if(small&&hash(a-719,b-628)<.09)continue;
        let fx=.5+.66*hash(a+571,b-628),fz=.5+.66*hash(a+251,b+819);
        let openFill=false;
        if(extra){
          // Keep the existing pasture untouched. Drop a second group only
          // into the gaps between four original cells, never directly onto
          // a standing tuft. The roots stay fixed if grass detail changes.
          const chance=hash(a-1051,b+923);
          if(chance<-.43)continue;
          openFill=chance<-.22;
          fx=.99+.22*hash(a+839,b-517);fz=.99+.22*hash(a-361,b+647);
          let crowded=false;
          for(let zz=0;zz<=1&&!crowded;zz++)for(let xx=0;xx<=1;xx++){
            const du=fx-(xx+.5+.66*hash(a+xx+571,b+zz-628));
            const dv=fz-(zz+.5+.66*hash(a+xx+251,b+zz+819));
            if(du*du+dv*dv<.1225){crowded=true;break;}
          }
          if(crowded)continue;
          a+=1739;b-=1103;
        }
        const x=X+step*(u+fx),z=Z+step*(v+fz);
        if(!near(x,z)||streamBed(x,z,.08)||(extra&&bare(x,z)>.42)||pathVerge(x,z)>.042)continue;
        const combe=creekFace(x,z);
        if(combe>.13 && .5+.5*hash(a+1799,b-223)>1.-smooth(.13,.74,combe))continue;
        const f=forest(x,z);
        if(f>.57+.23*hash(a+977,b+263)||(openFill&&(f>.27||bare(x,z)>.30)))continue;
        const r=count*4, y=height(x,z), wet=humidity(x,z);
        const vigor=sat(.36+.24*wet+.44*hash(a+720,b-529));
        yMin=min(yMin,y); yMax=max(yMax,y);
        origins[r]=x;origins[r+1]=y;origins[r+2]=z;
        origins[r+3]=.277+.372*vigor+.052*smooth(.82,.98,vigor);
        blades[r]=(height(x+.65,z)-height(x-.65,z))/1.3;
        blades[r+1]=(height(x,z+.65)-height(x,z-.65))/1.3;
        blades[r+2]=(small?1.74:1.31)+.39*hash(a-481,b-791);
        blades[r+3]=.5+.5*hash(a-247,b-523);
        pigments[r]=Math.round(255*wet);
        pigments[r+1]=Math.round(127.5+127.5*hash(a-202,b+221));
        pigments[r+2]=Math.round(127.5+127.5*hash(a+49,b+317));
        pigments[r+3]=Math.round(141*f);
        membership[count]=floor(v*sectorN/n)*sectorN+floor(u*sectorN/n);
        count++;
      }
      if(!count)continue;
      const shoot=new T.InstancedInterleavedBuffer(origins.slice(0,4*count),4);
      const blade=new T.InstancedInterleavedBuffer(blades.slice(0,4*count),4);
      const tint=new T.InstancedInterleavedBuffer(pigments.slice(0,4*count),4);
      const bounds=new T.Box3(new T.Vector3(X-3,yMin-3,Z-3),
                              new T.Vector3(X+span+3,yMax+3,Z+span+3));
      const sphere=bounds.getBoundingSphere(new T.Sphere());
      const batch=max(48,Math.ceil(count/12)),variants=[];
      // A geometry view changes only the three attribute-pointer offsets.
      // All offsets bind the same immutable root/blade buffers and mutable
      // shade bytes; no extra VBO data, shader or draw call is introduced.
      function geometry(bin) {
        let g=variants[bin];
        if(g)return g;
        const base=bin*batch,ofs=base*4;
        g=variants[bin]=new T.InstancedBufferGeometry();
        g.setAttribute('position',qa);g.setIndex(qi);
        g.setAttribute('shoot',new T.InterleavedBufferAttribute(shoot,4,ofs));
        g.setAttribute('blade',new T.InterleavedBufferAttribute(blade,4,ofs));
        g.setAttribute('tone',new T.InterleavedBufferAttribute(tint,4,ofs,true));
        g.userData.swardBase=base;g.instanceCount=count-base;
        g.boundingBox=bounds;g.boundingSphere=sphere;
        return g;
      }
      const mesh=new T.Mesh(geometry(0),mat);
      mesh.name='Sward / '+i+','+j;
      mesh.matrixAutoUpdate=false;
      group.add(mesh);
      // Bound the swept silhouette, including root tilt and the strongest
      // animated gust. At grazing views a level box includes whole fields that
      // are actually below the lens.
      const cx=X+span*.5,cz=Z+span*.5;
      const dx=(height(X+span,cz)-height(X,cz))/span;
      const dz=(height(cx,Z+span)-height(cx,Z))/span;
      let lo=Infinity,hi=-Infinity;
      for(let f=0;f<count*4;f+=4) {
        const y=origins[f+1]-dx*(origins[f]-cx)-dz*(origins[f+2]-cz);
        const u=blades[f]-dx,v=blades[f+1]-dz;
        const pad=blades[f+2]*(thick?.61:.5)*Math.sqrt(u*u+v*v)+abs(dx+.34*dz)*.09+.04;
        lo=min(lo,y-pad);hi=max(hi,y+origins[f+3]+pad);
      }
      const box=prism(cx,(lo+hi)*.5,cz,dx,dz,span*.5+3,(hi-lo)*.5,span*.5+3);
      const list=sectors(X,Z,origins,blades,membership,count);
      blocks.push({mesh,shoot,tint,x:cx,z:cz,prism:box,list,front:list.slice().sort((a,b)=>a.first-b.first),
                   batch,geometry,variants});
    }
    ctx.scene.add(group);
    let lit=false;
    const radius=mat.uniforms.gBand.value.w+span*.71+2;
    function update(frustum,horizon,changed) {
      if(!ctx.camera)return;
      const eye=ctx.camera.position;
      mat.uniforms.gViewPixels.value=ctx.renderer?.domElement?.height||720;
      const relight=!lit&&typeof ctx.treeShade==='function';
      if(!changed&&!relight)return;
      for(const{mesh,shoot,tint,x,z,prism,list,front,batch,geometry} of blocks) {
        const dx=eye.x-x,dz=eye.z-z;
        mesh.visible=dx*dx+dz*dz<radius*radius &&
                    (!frustum||(prismInView(frustum.planes,prism)&&!horizon.buried(prism)));
        if(mesh.visible){
          const limit=extent(eye,frustum,horizon,list,false);
          mesh.visible=limit>0;
          if(limit) {
            const start=extent(eye,frustum,horizon,front,true);
            const bin=floor(start/batch),g=geometry(bin);
            g.instanceCount=limit-g.userData.swardBase;
            mesh.geometry=g;
          }
        }
        if(!relight)continue;
        const p=shoot.array,c=tint.array;
        for(let j=0;j<p.length;j+=4)
          c[j+3]=Math.round(255*sat(ctx.treeShade(p[j],p[j+2])||0));
        tint.needsUpdate=true;
      }
      if(relight)lit=true;
    }
    function dispose(){
      ctx.scene.remove(group);
      for(const {variants} of blocks)for(const g of variants)if(g)g.dispose();
      strokes?.dispose(); mat.dispose();
    }
    return {update,dispose};
  }

  // Debris drawn only within a few steps of the eye. Everything is anchored
  // with the exact same triangle query as the walker. A cell can be discarded,
  // revisited in the opposite direction and reconstructed identically.
  function driftMaterials(ctx,land) {
    const {THREE:T}=ctx;
    const sunlit=new T.MeshLambertMaterial({
      vertexColors:true,side:T.DoubleSide,dithering:ctx.quality==='high'
    });
    sunlit.name='Fine litter / blade veins, bark grain, broken stone';
    sunlit.customProgramCacheKey=()=>'soil-litter-2';
    sunlit.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,land.uniforms);
      shader.vertexShader=shader.vertexShader
        .replace('#include <common>',`
          #include <common>
          attribute vec4 litter;
          varying vec4 vScuff;
          varying vec3 vCrumb;
        `).replace('#include <begin_vertex>',`
          #include <begin_vertex>
          vScuff=litter;
          vCrumb=position;
          float burial=smoothstep(3.84,5.92,distance(cameraPosition,position));
          transformed.y-=burial*.085;
        `);
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <common>',`
          #include <common>
          varying vec4 vScuff;
          varying vec3 vCrumb;
          uniform sampler2D gWeather;
          uniform sampler2D gPattern;
          uniform sampler2D gTuftShade;
          uniform vec3 gShadeStart;
          uniform vec2 gSunProject;
          uniform float gInvSpan;
          uniform float gClock;
        `).replace('#include <color_fragment>',`
          #include <color_fragment>
          vec2 pos=vCrumb.xz;
          vec4 mottles=texture2D(gPattern,pos*.952+vScuff.w);
          vec3 flecks=texture2D(gPattern,pos*.246-vScuff.w).rgb;
          float grain=(mottles.g-.5)*.51+(flecks.r-.5)*.53+(mottles.a-.5)*.38;
          float phase=vScuff.w*4.8;
          float nearVein=1.-smoothstep(.59,1.72,distance(vCrumb,cameraPosition));
          if(vScuff.z<.5) {
            // Alternating curved veins and a pale, folded midrib.
            float side=abs(vScuff.x), t=vScuff.y;
            float lateral=t*7.7-side*(.91+.5*t)-side*side*.17+phase;
            float rib=abs(fract(lateral)-.5);
            float highlight=(1.-smoothstep(.009,.051,side))*.55
                           +(1.-smoothstep(.02,.076,rib))*(1.-side)*.46;
            float dryEdge=smoothstep(.72,.99,side);
            float speck=smoothstep(.47,.85,mottles.r+.19*mottles.g);
            diffuseColor.rgb*=1.+grain+highlight*nearVein*.78+dryEdge*.12;
            diffuseColor.rgb*=mix(vec3(1.),vec3(.56,.38,.26),speck);
            float tooth=abs(fract(t*13.72+phase+side*.37)-.5);
            if(side>1.-nearVein*(.019+.115*tooth))discard;
            if(side>.61 && mottles.r+flecks.r*.23>.895)discard;
          } else if(vScuff.z<1.5) {
            vec2 seam=vec2(vScuff.x*.175,vScuff.y*.031);
            float bark=texture2D(gPattern,seam+phase).g;
            diffuseColor.rgb*=.81+grain+.48*bark;
          } else {
            diffuseColor.rgb*=1.+grain*1.14;
            diffuseColor.rgb+=vec3(.028,.024,.021)*smoothstep(.71,.96,mottles.g)*nearVein;
          }
          vec2 gUV=(pos-gSunProject*vCrumb.y-gShadeStart.xz)*gInvSpan;
          float gEdge=max(abs(gUV.x),abs(gUV.y));
          float occlusion=texture2D(gTuftShade,gUV+.5).r
                        *(1.-smoothstep(.455,.495,gEdge))
                        *(1.-smoothstep(.19,.328,length(pos-cameraPosition.xz)*gInvSpan));
          float overcast=texture2D(gWeather,(pos-vec2(5.2,1.77)*gClock)/9600.).r;
          diffuseColor.rgb*=(1.-.39*occlusion)*(1.02-.18*overcast);
        `);
    };

    // Soft, small contact shadows below the sun shadow map's texel size.
    const soft=new T.MeshBasicMaterial({
      color:0x0c0906,transparent:true,opacity:.71,depthWrite:false,
      side:T.DoubleSide, polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
    });
    soft.name='Fine litter / soil contact';
    soft.forceSinglePass=true;
    soft.customProgramCacheKey=()=>'soil-blot-1';
    soft.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader
        .replace('#include <common>',`
          #include <common>
          varying vec3 vImprint;
        `).replace('#include <begin_vertex>',`
          #include <begin_vertex>
          vImprint=vec3(uv, 1.-smoothstep(3.55,5.14,distance(position,cameraPosition)));
        `);
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <common>',`
          #include <common>
          varying vec3 vImprint;
        `).replace('#include <color_fragment>',`
          #include <color_fragment>
          float contact=max(0.,1.0-dot(vImprint.xy,vImprint.xy));
          diffuseColor.a*=contact*(.57+.43*contact)*vImprint.z;
        `);
    };
    return {sunlit,soft};
  }

  const litterSize=3.1;
  // Geometry memory is bounded by the active cell ring and its small warm
  // cache. New plots overwrite invisible buffers; they do not allocate another
  // lit mesh and another contact mesh every few steps.
  function driftBuffer(T,small,n,materials,old) {
    const g=new T.BufferGeometry(), h=new T.BufferGeometry();
    const capacity=n*(small?25:61);
    const dynamic=(array,size,normalized=false)=>
      new T.BufferAttribute(array,size,normalized).setUsage(T.DynamicDrawUsage);
    g.setAttribute('position',dynamic(new Float32Array(3*capacity),3));
    g.setAttribute('normal',dynamic(new Float32Array(3*capacity),3));
    g.setAttribute('color',dynamic(new Uint16Array(3*capacity),3,true));
    g.setAttribute('litter',dynamic(new Float32Array(4*capacity),4));
    g.setIndex(dynamic(new Uint16Array(n*(small?84:222)),1));
    const uv=new Int8Array(n*8),indices=new Uint16Array(n*6);
    for(let i=0;i<n;++i) {
      const row=i*4;
      uv.set([-1,-1,1,-1,-1,1,1,1],i*8);
      indices.set([row,row+2,row+1,row+1,row+2,row+3],i*6);
    }
    h.setAttribute('position',dynamic(new Float32Array(n*12),3));
    h.setAttribute('uv',new T.BufferAttribute(uv,2));
    h.setIndex(dynamic(indices,1));
    g.boundingSphere=h.boundingSphere=new T.Sphere();
    g.boundingBox=h.boundingBox=new T.Box3();
    const solid=old?old.solid:new T.Mesh(g,materials.sunlit);
    if(old){solid.geometry.dispose();solid.geometry=g;}
    solid.name='Loose twigs / turned leaves';
    solid.receiveShadow=true; solid.matrixAutoUpdate=false;
    const shade=old?old.shade:new T.Mesh(h,materials.soft);
    if(old){shade.geometry.dispose();shade.geometry=h;}
    shade.name='Soil penumbra';shade.matrixAutoUpdate=false;
    return {solid,shade,capacity:n,items:new Float32Array(n*8),count:0,
            source:new Uint16Array(g.index.count),retain:new Uint8Array(n),sinks:new Uint8Array(n),dirty:true};
  }

  function windfallNormals(p,i,N,vertices,indices){
    N.fill(0,0,vertices*3);
    for(let j=0;j<indices;j+=3) {
      const a=i[j]*3,b=i[j+1]*3,c=i[j+2]*3;
      const ux=p[b]-p[a], uy=p[b+1]-p[a+1], uz=p[b+2]-p[a+2];
      const vx=p[c]-p[a], vy=p[c+1]-p[a+1], vz=p[c+2]-p[a+2];
      const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;
      N[a]+=x;N[a+1]+=y;N[a+2]+=z;
      N[b]+=x;N[b+1]+=y;N[b+2]+=z;
      N[c]+=x;N[c+1]+=y;N[c+2]+=z;
    }
    for(let k=0;k<vertices*3;k+=3) {
      const x=N[k],y=N[k+1],z=N[k+2];
      const inv=1/Math.sqrt(x*x+y*y+z*z+1e-22);
      N[k]=x*inv;N[k+1]=y*inv;N[k+2]=z*inv;
    }
  }

  function dirtyPrefix(attribute,used){
    attribute.clearUpdateRanges?.();
    if(used>0)attribute.addUpdateRange?.(0,used);
    attribute.needsUpdate=true;
  }

  // A leaf triangle may straddle a diagonal in the terrain. Its height over
  // that crease is bounded by the range of the two surface derivatives.
  // Subtracting the mid-slope plane leaves a residual Lipschitz bound in X
  // and Z. The same bound holds for every convex blend of its three vertices.
  function creaseBound(a,c,d,f) {
    if(!near(a,c)||!near(d,f))return Infinity;
    const left=floor((a-x0)/STEP),right=floor((d-x0)/STEP);
    const top=floor((c-z0)/STEP),bottom=floor((f-z0)/STEP);
    let u0=Infinity,u1=-Infinity,v0=Infinity,v1=-Infinity;
    for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++) {
      const k=j*nx+i,h0=H[k],h1=H[k+1],h2=H[k+nx],h3=H[k+nx+1];
      u0=min(u0,h1-h0,h3-h2);u1=max(u1,h1-h0,h3-h2);
      v0=min(v0,h2-h0,h3-h1);v1=max(v1,h2-h0,h3-h1);
    }
    return ((u1-u0)*(d-a)+(v1-v0)*(f-c))*.5/STEP;
  }

  // A leaf and its faint contact imprint always travel as one indivisible
  // item. Keep the original index order, pruning only off-screen pairs.
  function windfallBound(cell,k,first,last,p,begin,end,ao,shadow,peak) {
    let a=Infinity,b=Infinity,c=Infinity,d=-Infinity,e=-Infinity,f=-Infinity;
    for(let i=begin*3;i<end*3;i+=3) {
      const x=p[i],y=p[i+1],z=p[i+2];
      a=min(a,x);b=min(b,y);c=min(c,z);d=max(d,x);e=max(e,y);f=max(f,z);
    }
    for(let i=shadow-12;i<shadow;i+=3) {
      const x=ao[i],y=ao[i+1],z=ao[i+2];
      a=min(a,x);b=min(b,y);c=min(c,z);d=max(d,x);e=max(e,y);f=max(f,z);
    }
    // At 5.32 m the shader moves solid fragments down >67 mm and the
    // contact has fully faded. Never assume a buried object if the crease
    // or the raised tip could still place it within 4 mm of the surface.
    cell.sinks[k]=peak+creaseBound(a,c,d,f)<.063?1:0;
    // Include the complete vertex shader's vertical burial excursion.
    b-=.085;
    const t=cell.items,k8=k*8;
    t[k8]=(a+d)*.5;t[k8+1]=(b+e)*.5;t[k8+2]=(c+f)*.5;
    t[k8+3]=(d-a)*.5+.004;t[k8+4]=(e-b)*.5+.004;t[k8+5]=(f-c)*.5+.004;
    t[k8+6]=first;t[k8+7]=last;
  }

  function windfallClip(cell,clip,eye) {
    const bounds=cell.items,show=cell.retain, count=cell.count;
    const planes=clip?.planes;
    let changed=false, mask=0;
    for(let j=0,k=0;j<count;j++,k+=8) {
      let inside=1;
      if(planes) {
        const x=bounds[k],y=bounds[k+1],z=bounds[k+2];
        const hx=bounds[k+3],hy=bounds[k+4],hz=bounds[k+5];
        if(cell.sinks[j]){
          const u=max(0,abs(eye.x-x)-hx),v=max(0,abs(eye.y-y)-hy);
          const w=max(0,abs(eye.z-z)-hz);
          if(u*u+v*v+w*w>5.32*5.32)inside=0;
        }
        for(let l=0;inside&&l<6;l++){
          const plane=planes[l],n=plane.normal;
          const margin=abs(n.x)*hx+abs(n.y)*hy+abs(n.z)*hz;
          if(n.x*x+n.y*y+n.z*z+plane.constant+margin<0){inside=0;break;}
        }
      }
      if(show[j]!==inside){changed=true;show[j]=inside;}
      mask+=inside;
    }
    if(!mask)return false;
    if(!changed&&!cell.dirty)return true;
    const g=cell.solid.geometry,h=cell.shade.geometry;
    const full=cell.source,target=g.index.array,shadow=h.index.array;
    let at=0,st=0;
    for(let j=0;j<count;j++) {
      if(!show[j])continue;
      const start=bounds[j*8+6],stop=bounds[j*8+7];
      for(let k=start;k<stop;k++)target[at++]=full[k];
      const id=j*4;
      shadow[st++]=id;shadow[st++]=id+2;shadow[st++]=id+1;
      shadow[st++]=id+1;shadow[st++]=id+2;shadow[st++]=id+3;
    }
    dirtyPrefix(g.index,at);dirtyPrefix(h.index,st);
    g.setDrawRange(0,at);h.setDrawRange(0,st);cell.dirty=false;
    return true;
  }
  function driftCell(ctx,ix,iz,materials,reuse,samples) {
    const T=ctx.THREE, small=ctx.quality==='low'||ctx.mobile;
    const plot=(hash(ix+5201,iz-3357)*2147483647)|0;
    let seed=plot;
    function R(){
      seed=(Math.imul(seed,1664525)+1013904223)|0;
      return (seed>>>0)*2.3283064365386963e-10;
    }
    const n=small?57:122;
    // Each candidate has its own seed. Keep only rooted items that actually
    // survive the local ground and shade tests, preserving full precision
    // and the RNG state for the original shape in the second pass. An open
    // meadow needs a fraction of a forest floor's vertex and index storage.
    let used=0;
    for(let k=0;k<n;k++) {
      seed=(hash(plot,k+1191)*2147483647)|0;
      const X=(ix+R())*litterSize,Z=(iz+R())*litterSize;
      if(streamBed(X,Z,-.12))continue;
      const tread=pathCore(X,Z),verge=pathVerge(X,Z);
      const woods=forest(X,Z),scar=max(bare(X,Z),tread*.66);
      const shade=typeof ctx.treeShade==='function' ? sat(ctx.treeShade(X,Z)||0) : .6*woods;
      if(R()>.036+woods*.54+shade*.36+scar*.38+.18*tread+.21*verge*(1.-tread))continue;
      const j=used++*5;
      samples[j]=X;samples[j+1]=Z;samples[j+2]=scar;samples[j+3]=shade;samples[j+4]=seed;
    }
    // Small open-meadow buffers grow at most twice. Do not churn buffer
    // allocations while crossing back and forth at an ecotone. A large
    // buffer is eligible to shrink only after *many* sparse reuses.
    const sparse=small?12:20,medium=small?32:64;
    const capacity=used<=sparse?sparse:used<=medium?medium:n;
    const thin=reuse&&reuse.capacity>sparse&&used<=sparse ? (reuse.thin||0)+1 : 0;
    const cell=reuse&&reuse.capacity>=used&&thin<18
      ?reuse:driftBuffer(T,small,capacity,materials,reuse);
    cell.thin=cell===reuse?thin:0;
    const g=cell.solid.geometry,h=cell.shade.geometry;
    const a=g.attributes;
    const p=a.position.array, c=a.color.array, t=a.litter.array;
    const i=cell.source,ao=h.attributes.position.array;
    cell.count=0;cell.dirty=true;
    let vertices=0,indices=0,shadows=0;
    function face(a,b,c,d,e,f,g,h,j) {
      i[indices++]=a;i[indices++]=b;i[indices++]=c;
      if(d!==undefined) {
        i[indices++]=d;i[indices++]=e;i[indices++]=f;
        if(g!==undefined){i[indices++]=g;i[indices++]=h;i[indices++]=j;}
      }
    }
    const rgb=new T.Color();
    let x,z,co,si,tone,kind,salt,peak,tread;
    const pt=(a,b,h,s,u,v)=>{
      peak=max(peak,h);
      const X=x+a*co-b*si, Z=z+a*si+b*co;
      const n=vertices++,b3=3*n,b4=4*n;
      p[b3]=X;p[b3+1]=height(X,Z)+h;p[b3+2]=Z;
      t[b4]=u;t[b4+1]=v;t[b4+2]=kind;t[b4+3]=salt;
      const gain=65535*tone*s;
      c[b3]=min(65535,rgb.r*gain);c[b3+1]=min(65535,rgb.g*gain);c[b3+2]=min(65535,rgb.b*gain);
      return n;
    };
    const light=ctx.sunDirection;
    const projX=light?-light.x/max(.1,light.y):.638;
    const projZ=light?-light.z/max(.1,light.y):.826;
    function imprint(xr,zr,bias) {
      const lifted=max(.003,peak*.54);
      for(let j=0;j<4;j++) {
        const u=(j&1)?1:-1, v=(j&2)?1:-1;
        const a=u*xr,b=v*zr+bias;
        const X=x+a*co-b*si+lifted*projX, Z=z+a*si+b*co+lifted*projZ;
        ao[shadows++]=X;ao[shadows++]=height(X,Z)+.00085;ao[shadows++]=Z;
      }
    }
    function leaf() {
      // Young beech, curled russet oak and slender willow leaves.
      const oak=R()<.31,narrow=!oak&&R()<.36;
      const length=(.042+.076*R())*(narrow?1.13:1)*(1.+.21*tread);
      const radius=length*(narrow?.095:oak?.242:.219)*(.76+.56*R());
      const curl=length*(.019+.127*R());
      const skew=(R()-.5)*radius*.85;
      const split=R()<.21?floor(1+R()*5):-1;
      const tilt=(R()-.5)*.003;
      const fading=.78+.38*R();
      rgb.setHex([0x775235,0x673c21,0x80562e,0x745d32,0x62452a,
                  0x7b5c29,0x52402a,0x6b5027,0x505825,0x4c5520][floor(R()*10)]);
      const n=small?6:oak?18:13;
      let first=-1;
      for(let j=0;j<=n;j++) {
        const u=j/n;
        const arch=Math.sin(Math.PI*u);
        const b=length*(u-.48), center=skew*arch;
        const lobes=oak ? .93+.12*Math.sin(29*u+salt)-.17*Math.pow(Math.sin(17.2*u),4) : 1;
        const width=radius*(.018+Math.pow(arch,.72))*(.82+.42*u)*lobes;
        const base=.0008+curl*(u*u*u+.26*(1.-u)*(1.-u));
        const rim=.0013+.42*curl*(.4+arch*.6);
        const l=center-width*(.9+.16*R())*(j===split?.65:1);
        const r=center+width*(.88+.20*R());
        const here=pt(l,b,base+rim+tilt,1.01*fading,-1,u);
        pt(center,b,base,.86,0,u);
        pt(r,b,base+rim-tilt,.98/fading,1,u);
        if(first!==-1)for(let k=0;k<2;k++) {
          face(first+k,here+k,first+k+1,first+k+1,here+k,here+k+1);
        }
        first=here;
      }
      // A broken petiole. The dark lower edge cups the ground.
      const b=-length*.48;
      const stem=pt(-.001,b-.013,.0017,.63,-.03,-.12);
      pt(.001,b-.013,.0017,.63,.03,-.12);
      pt(-.001,b+.012,.0014+curl*.2,.75,-.03,.12);
      pt(.001,b+.012,.0014+curl*.2,.75,.03,.12);
      face(stem,stem+2,stem+1,stem+1,stem+2,stem+3);
      imprint(radius*1.52+.006,length*.65,0);
    }
    function twig(){
      const length=.059+.226*R(),thick=.0017+.005*R();
      const sway=length*(R()-.5)*.19;
      const up=length*R()*.037;
      const n=small?4:5;
      rgb.setHex([0x64513c,0x857663,0x5c4d37,0x65523b,0x493321][floor(R()*5)]);
      const phase=R()*.7;
      function tube(len,r,side,offset,drift,h0,lift) {
        let start=0;
        for(let v=0;v<=3;v++) {
          const u=v/3,b=offset+len*u;
          const a=side+drift*u+.0025*Math.sin(5.3*u);
          const center=h0+lift*u;
          const size=r*(1.-.42*u)*(.9+.21*R());
          const row=vertices;
          for(let k=0;k<n;k++) {
            const angle=phase+k*Math.PI*2/n;
            const y=Math.sin(angle);
            pt(a+Math.cos(angle)*size,b,center+y*size,.74+y*.19+.22*R(),k/n,u);
          }
          if(v>0)for(let k=0;k<n;k++) {
            const q=(k+1)%n;
            face(start+k,row+k,start+q,start+q,row+k,row+q);
          }
          start=row;
        }
        const end=pt(side+drift+.0025*Math.sin(5.3),offset+len,h0+lift,2.4,.5,1);
        for(let k=0;k<n;k++)face(end,start+k,start+(k+1)%n);
      }
      tube(length,thick,-sway*.46,-length*.5,sway,thick*.83,up);
      if(!small&&R()<.41)tube(length*.26,thick*.56,0,0,(R()<.5?1:-1)*length*.16,thick+up*.5,thick*.68);
      imprint(thick*2.15+.003+abs(sway)*.31,length*.68,0);
    }
    function pebble(){
      const r=.006+.022*R(),long=r*(.86+1.26*R()), h=r*(.31+.64*R());
      // A few partly exposed larger stones in the beaten soil; the rest
      // are small planted grit, not an even layer of loose creek gravel.
      const roundness=1.+1.06*tread*smooth(.018,.028,r);
      const n=small?6:9;
      rgb.setHex([0x565249,0x67543f,0x524c3e,0x49453f,0x7d7367,0x54402e][floor(R()*6)]);
      const first=vertices;
      for(let j=0;j<n;j++){
        const angle=(j+.26*R())*6.2831853/n;
        const length=.76+.36*R();
        const a=Math.cos(angle)*r*length*roundness,b=Math.sin(angle)*long*length*roundness;
        pt(a,b,-.002,.57,j/n,0.);
        pt(a*.83,b*.75,h*(.26+.48*R())*roundness,.76+.31*R(),j/n,.65);
      }
      const top=pt((R()-.5)*r*.69,(R()-.5)*long*.61,h*roundness,1.15+.18*tread,.5,1.);
      for(let j=0;j<n;j++){
        const a=first+j*2,b=first+(j+1)%n*2;
        face(a,a+1,b,a+1,b+1,b,a+1,top,b+1);
      }
      imprint(r*roundness*1.67+.005,long*roundness*1.46+.006,0);
    }
    for(let k=0;k<used;k++) {
      const j=k*5;
      x=samples[j]; z=samples[j+1]; tread=pathCore(x,z);
      const scar=samples[j+2], shade=samples[j+3];
      seed=samples[j+4];
      const angle=R()*Math.PI*2;si=Math.sin(angle);co=Math.cos(angle);
      tone=(.65+R()*.64)*(1.-.34*shade);
      salt=R();
      const value=R();
      kind=value<.11+.42*scar ? 2 : value>.84 ? 1 : 0;
      const first=indices,begin=vertices;peak=0;
      if(kind===1)twig();else if(kind===2)pebble();else leaf();
      windfallBound(cell,cell.count++,first,indices,p,begin,vertices,ao,shadows,peak);
    }
    windfallNormals(p,i,a.normal.array,vertices,indices);
    dirtyPrefix(a.position,3*vertices);
    dirtyPrefix(a.normal,3*vertices);
    dirtyPrefix(a.color,3*vertices);
    dirtyPrefix(a.litter,4*vertices);
    dirtyPrefix(h.attributes.position,shadows);
    g.setDrawRange(0,0);h.setDrawRange(0,0);
    const cx=(ix+.5)*litterSize,cz=(iz+.5)*litterSize;
    let low=height(cx,cz),high=low;
    for(let k=1;k<3*vertices;k+=3){low=min(low,p[k]);high=max(high,p[k]);}
    const pad=litterSize*.5+.24;
    g.boundingBox.min.set(cx-pad,low-.125,cz-pad);
    g.boundingBox.max.set(cx+pad,high+.075,cz+pad);
    g.boundingBox.getBoundingSphere(g.boundingSphere);
    return cell;
  }

  function debris(ctx,land) {
    const mats=driftMaterials(ctx,land);
    const group=new ctx.THREE.Group();
    group.name='Near ground / windfall';
    const cells=new Map(),warm=new Map(),jobs=[],pool=[];
    const samples=new Float64Array(5*(ctx.quality==='low'||ctx.mobile?57:122));
    ctx.scene.add(group);
    let lastX=Infinity,lastZ=Infinity;
    function drop(item) {
      if(!item.cell)return;
      const {solid,shade}=item.cell;
      group.remove(solid,shade);
      solid.geometry.dispose();shade.geometry.dispose();
    }
    function distanceSq(item,eye){
      const dx=max(0,abs(eye.x-item.midX)-litterSize*.5);
      const dz=max(0,abs(eye.z-item.midZ)-litterSize*.5);
      return dx*dx+dz*dz;
    }
    function update(frustum,changed){
      if(!ctx.camera)return;
      const eye=ctx.camera.position;
      const X=floor(eye.x/litterSize),Z=floor(eye.z/litterSize);
      if(!changed&&!jobs.length&&lastX===X&&lastZ===Z)return;
      if(lastX!==X||lastZ!==Z){
        jobs.length=0;
        for(const [key,item] of cells) {
          if(abs(item.x-X)>2||abs(item.z-Z)>2) {
            if(item.cell)group.remove(item.cell.solid,item.cell.shade);
            cells.delete(key);
            warm.set(key,item);
          }
        }
        // Keep a narrow inactive buffer to avoid churn while stepping back
        // and forth across a cell boundary.
        for(let z=Z-2;z<=Z+2;z++)for(let x=X-2;x<=X+2;x++) {
          const key=x*8192+z;
          if(cells.has(key))continue;
          if(warm.has(key)){
            const back=warm.get(key);warm.delete(key);
            cells.set(key,back);
            if(back.cell)group.add(back.cell.solid,back.cell.shade);
          } else {
            const item={key,x,z,midX:(x+.5)*litterSize,midZ:(z+.5)*litterSize};
            item.rank=distanceSq(item,eye);
            jobs.push(item);
          }
        }
        while(warm.size>10) {
          const key=warm.keys().next().value;
          pool.push(warm.get(key).cell);warm.delete(key);
        }
        lastX=X;lastZ=Z;
      }
      if(jobs.length){
        // Near a jump, build everything that can be seen this frame. While
        // walking, fetch the nearest hidden plot in advance, one per frame.
        for(const job of jobs)job.rank=distanceSq(job,eye);
        jobs.sort((a,b)=>b.rank-a.rank);
        let built=0;
        while(jobs.length && (!built||jobs[jobs.length-1].rank<30.25)){
          const item=jobs.pop();
          const cell=item.cell=driftCell(ctx,item.x,item.z,mats,pool.pop(),samples);
          cells.set(item.key,item);
          if(cell)group.add(cell.solid,cell.shade);
          built++;
        }
      }
      for(const item of cells.values())if(item.cell) {
        const d=distanceSq(item,eye);
        const geom=item.cell.solid.geometry;
        const seen=d<33.7 && item.cell.count>0 && (!frustum||frustum.intersectsBox(geom.boundingBox))
                   && windfallClip(item.cell,frustum,eye);
        item.cell.solid.visible=seen;
        item.cell.shade.visible=seen&&d<29.3;
      }
    }
    function dispose(){
      ctx.scene.remove(group);
      for(const item of cells.values())drop(item);
      for(const item of warm.values())drop(item);
      for(const cell of pool)drop({cell});
      cells.clear();warm.clear();jobs.length=pool.length=0;
      mats.sunlit.dispose();mats.soft.dispose();
    }
    return {update,dispose};
  }


  function exposedRoots(ctx,land) {
    const {THREE:T}=ctx, group=new T.Group();
    group.name='Woodland / exposed roots';
    const material=new T.MeshLambertMaterial({vertexColors:true});
    material.name='Root bark / ochre and damp umber';
    material.customProgramCacheKey=()=>'footpath-roots';
    material.onBeforeCompile=shader=>{
      shader.uniforms.gPattern=land.uniforms.gPattern;
      shader.vertexShader=shader.vertexShader
        .replace('#include <common>','#include <common>\nvarying vec2 vRootBark;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\nvRootBark=uv;');
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <common>','#include <common>\nuniform sampler2D gPattern;\nvarying vec2 vRootBark;')
        .replace('#include <color_fragment>',`
          #include <color_fragment>
          vec4 crack=texture2D(gPattern,vRootBark*vec2(.34,2.1));
          vec4 grain=texture2D(gPattern,vRootBark*vec2(.91,4.7)+crack.rg*.18);
          diffuseColor.rgb*=.79+.27*crack.a+.37*grain.g;
          diffuseColor.rgb+=vec3(.014,.011,.007)*smoothstep(.65,.84,grain.g);
        `);
    };
    const colours=[new T.Color(0x684d34),new T.Color(0x6a563c),new T.Color(0x514333)];
    for(let k=0;k<treadRoots.length;k++){
      const rows=treadSpline(treadRoots[k].map(a=>[...a,0]));
      const N=7, P=[],C=[],UV=[],I=[], n=rows.length;
      for(let j=0;j<n;j++){
        const [x,z]=rows[j], a=rows[max(0,j-1)], b=rows[min(n-1,j+1)];
        const dx=b[0]-a[0], dz=b[1]-a[1], normal=1/Math.hypot(dx,dz);
        const t=j/(n-1), end=1.-smooth(.76,1.,t);
        const width=((k===0?.146:.118)*(1.-.62*t)+.014*noise(j*.31,29+k))*end+.005;
        const above=(.065-.029*smooth(.28,.92,t))*end*
                    (.84+.16*noise(j*.27+3.1,k*11.4)+.09*(1.-pathCore(x,z)));
        const bark=colours[k%3];
        for(let i=0;i<N;i++){
          const u=i/(N-1),v=2*u-1;
          const X=x-dz*normal*width*v, Z=z+dx*normal*width*v;
          const amp=max(0,1.-v*v);
          P.push(X,height(X,Z)-.011+above*Math.pow(amp,.69),Z);
          const light=.63+.31*amp+.12*noise(j*.63+i*.24,k*4.32+i*.91);
          const soil=(1.-amp)*.023+.008*noise(X*4.6,Z*3.2);
          C.push(bark.r*light+soil,bark.g*light+soil*.73,bark.b*light+soil*.49);
          UV.push(u+.071*noise(j*.28,k+i*.35),t*(k===0?2.45:1.55));
          if(i&&j) {
            const c=j*N+i;
            I.push(c-N-1,c,c-1,c-N-1,c-N,c);
          }
        }
      }
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(P,3));
      g.setAttribute('color',new T.Float32BufferAttribute(C,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(UV,2));
      g.setIndex(I);g.computeVertexNormals();g.computeBoundingSphere();
      const mesh=new T.Mesh(g,material);
      mesh.name='Woodland / root '+(k+1);
      mesh.receiveShadow=true;mesh.matrixAutoUpdate=false;
      group.add(mesh);
    }
    ctx.scene.add(group);
    return {dispose(){
      ctx.scene.remove(group);
      for(const mesh of group.children)mesh.geometry.dispose();
      material.dispose();
    }};
  }

  function build(ctx) {
    const {THREE:T,scene}=ctx;
    const ground=new T.Group();
    ground.name='Pasture / hillside contours';
    const land=surface(ctx), grid=strips();
    for(const strip of grid) meshStrip(T,strip,ground,land.material);
    scene.add(ground);
    const sward=fringe(ctx,land), litter=debris(ctx,land), roots=exposedRoots(ctx,land);
    const clip=new T.Frustum(),vp=new T.Matrix4(),lastVP=new T.Matrix4();
    const horizon=landHorizon(grid,ctx);
    ctx.groundOccluded=horizon.occluded;
    let clipped=false;
    let elapsed=0, baked=false;
    function update(dt=0,t) {
      elapsed=Number.isFinite(t)?t:elapsed+dt;
      if(!baked && typeof ctx.treeShade==='function') {
        addTreeShade(grid,ctx.treeShade);
        baked=true;
      }
      land.update(elapsed);
      let frustum=null,changed=true;
      const cam=ctx.camera;
      if(cam?.projectionMatrix&&cam.matrixWorldInverse&&cam.updateMatrixWorld) {
        cam.updateMatrixWorld();
        vp.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
        changed=!clipped||!vp.equals(lastVP);
        if(changed){
          clip.setFromProjectionMatrix(vp);lastVP.copy(vp);clipped=true;
          horizon.refresh(cam.position);
          for(const m of ground.children)clipGround(m,clip,horizon);
        }
        frustum=clip;
      }
      sward.update(frustum,horizon,changed);
      litter.update(frustum,changed);
    }
    function dispose() {
      scene.remove(ground);
      if(ctx.groundOccluded===horizon.occluded)delete ctx.groundOccluded;
      for(const m of ground.children)m.geometry.dispose();
      sward.dispose();
      litter.dispose();
      roots.dispose();
      land.dispose();
    }
    return {ready:land.ready,update,dispose};
  }


  window.MeadowTerrain={height, forest, clearing, isForest, humidity, bare, pathCore, pathVerge, pathPatch, pathBounds, creekFace, creekFacePatch, creekFaceBounds, streamStart, streamEnd, streamAt, streamNear, streamBed, build};
})();

