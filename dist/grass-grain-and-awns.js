/*
 * Meadow vegetation: stable, world-locked patches, no per-frame regeneration.
 * Near the eye these are independently curling ribbons, folded dock leaves,
 * flowering stems and velvet-grass ears. Farther away, two smaller mesh sets
 * carry painted stands. Both take their height, colour and lodging from the
 * same patch of ground. All lengths are in metres.
 */
(function (world) {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = x => Math.max(0, Math.min(1, x));
  const mix = (a,b,f) => a+(b-a)*f;
  const smooth = x => x*x*(3-2*x);
  const cubic = (a,b,x) => smooth(clamp((x-a)/(b-a)));
  const fract = x => x-Math.floor(x);

  function hash(x,z,s) {
    let v = Math.imul(x,0x1f1f1f1f)^Math.imul(z,0x59595959)^s;
    v=Math.imul(v^(v>>>16),0x7feb352d);
    v=Math.imul(v^(v>>>15),0x846ca68b);
    return (v^(v>>>16))>>>0;
  }
  function random(seed) {
    let n=seed|0;
    return function () {
      n=(n+0x9e3779b9)|0;
      let h=Math.imul(n^(n>>>16),0x21f0aaad);
      h=Math.imul(h^(h>>>15),0x735a2d97);
      return ((h^(h>>>15))>>>0)*2.3283064365386963e-10;
    };
  }
  function noise(x,z,seed) {
    const i=Math.floor(x),j=Math.floor(z);
    const u=smooth(x-i),v=smooth(z-j);
    return mix(mix(hash(i,j,seed),hash(i+1,j,seed),u),
               mix(hash(i,j+1,seed),hash(i+1,j+1,seed),u),v)*2.3283064365386963e-10;
  }
  // The hay meadow has scattered single flowers as well as standing drifts.
  // This long, gently wandering field is sampled on the two-metre site grid
  // (not per blade). Geometry and flowered distance cards agree on colonies;
  // walking towards a yellow patch never swaps it for a different species.
  function bloomDrift(x,z) {
    const bend=noise(x*.032+z*.014,z*.027-x*.019,71042);
    const band=noise(.069*x+.045*z+1.6*bend,.105*z-.057*x,64921);
    const opening=noise(.027*x-.017*z+4.,.045*z+.026*x+.72*bend,27415);
    // A local clump in an otherwise quiet opening stays modest. Dense
    // ribbons occur where the local hummock and broad field agree.
    return cubic(.425,.754,.67*band+.33*opening)*(.42+.58*cubic(.34,.60,opening));
  }

  // Cream buttercups collect in interrupted, downslope colonies on the
  // open side of the west grove. The darker meadow keeps its leaner mix.
  const westColonies=[
    [-35.7,-79.75,2.35,1.19,.95],
    [-34.2,-80.30,2.47,1.38,1.],
    [-32.0,-78.76,1.46,1.32,.93],
    [-33.7,-83.9,3.83,1.50,.90],
    [-32.2,-78.1,2.17,1.56,1.],
    [-31.65,-82.15,2.94,1.66,.94],
    [-30.10,-79.70,3.6,1.65,1.],
    [-26.65,-82.60,3.51,1.86,.97],
    [-23.45,-87.10,4.84,1.80,.92],
    [-20.95,-92.00,4.54,1.91,.73],
    [-29.05,-87.20,2.70,1.47,.66]
  ];
  function vergeBlooms(x,z) {
    if(x< -39 || x> -14 || z> -76 || z< -97)return 0.;
    let bed=0;
    for(const [cx,cz,long,wide,weight] of westColonies) {
      const dx=x-cx,dz=z-cz;
      const u=(.456*dx+.89*dz)/long,v=(-.89*dx+.456*dz)/wide;
      bed=Math.max(bed,weight*(1.-cubic(.31,1.2,u*u+v*v)));
    }
    const pockets=.55*noise(1.09*x+.24*z,.91*z-.30*x,7261)+.45*noise(.51*x,.48*z,21794);
    return bed*(.51+.49*cubic(.23,.71,pockets));
  }

  function grassPocket(x,z,cx,cz,rx,rz) {
    const dx=(x-cx)/rx,dz=(z-cz)/rz;
    return 1.-cubic(.24,1.,dx*dx+dz*dz);
  }

  // The closest ivory heads form several small, rooted knots instead
  // of placing a continuous fan of flowers across the front of the view.
  function foregroundIvory(x,z) {
    if(x< -39 || x> -29 || z< -87 || z> -76)return 0.;
    const buds=Math.max(grassPocket(x,z,-35.33,-79.7,1.89,1.05),
      grassPocket(x,z,-34.56,-78.8,1.57,.96),
      grassPocket(x,z,-34.2,-81.15,1.44,1.53),
      .88*grassPocket(x,z,-32.09,-78.67,1.37,.96),
      .90*grassPocket(x,z,-31.25,-79.64,1.18,1.16),
      .79*grassPocket(x,z,-33.5,-84.4,1.54,1.86));
    return buds*(.68+.32*noise(1.69*x,1.89*z,754212));
  }

  // The sunny verge behind the closest ivory colonies grows taller leaves.
  // This is a fixed, feathered patch, not a camera-distance or camera-view boost.
  function foregroundVergeRise(x,z,wood) {
    if(x< -40 || x> -25 || z< -91 || z> -72 || wood>=.45)return 0.;
    return .177*grassPocket(x,z,-32.8,-80.9,7.15,8.75)*(1.-cubic(.20,.45,wood));
  }

  // Distinct denser colonies in two woodland openings and along the open
  // stream shoulders. The varied cream tones share the same small head.
  // Irregular bright colonies on the stream-facing slope, not a row along
  // its shore. A flat shelf or a wet bend still uses the exact root mask.
  const brookCups=[
    [-88,-1,2.1,3.8,2.1,.91],[-91.6,-1,4.25,4.0,2.8,.99],
    [-95.2,-1,6.1,4.8,2.15,.88],[-94,1,3.0,4.7,2.6,.94],
    [-99,-1,4.7,4.0,3.2,.83],[-106,1,2.4,4.8,2.6,.93],
    [-116,-1,3.3,4.9,3.,.84],[-124,1,4.9,6.6,4.4,.84],
    [-134,1,2.4,5.1,3.3,.80],[-147,-1,4.7,4.7,3.2,.74]
  ];
  function brookBlooms(dx,z) {
    let bed=0;
    for(const [cz,side,offset,along,cross,weight] of brookCups) {
      const dz=z-cz, across=dx-side*offset+.11*dz;
      if(Math.abs(dz)>=along || Math.abs(across)>=cross)continue;
      bed=Math.max(bed,weight*(1.-cubic(.14,1.,(dz/along)**2+(across/cross)**2)));
    }
    if(!bed)return 0.;
    const flecks=.52*noise(.57*dx+.10*z,.48*z,59511)+.48*noise(1.11*dx,1.42*z,43599);
    return bed*(.48+.52*cubic(.23,.72,flecks));
  }
  const sunnyCups=[
    [-34.2,-79.2,3.7,2.7,.97],[-31.4,-83.9,3.5,3.6,.81],
    [-24.9,-88.4,5.1,4.1,.85],[-17.9,-89.9,4.7,3.9,.97],
    [-14.7,-95.7,5.4,4.2,.89],[-17.6,-102,3.8,4.7,.79],
    [-103.0,-98.55,3.6,3.3,1.],[-100.3,-102.7,3.8,4.4,.91],
    [-101.5,-109.6,4.9,4.6,.84],[-84.4,-107.6,5.2,4.4,.83],
    [-83.2,-118.4,5.4,5.2,.80]
  ];
  function goldenDrift(x,z) {
    let bed=0;
    for(const [cx,cz,rx,rz,weight] of sunnyCups) {
      if(Math.abs(x-cx)>=rx||Math.abs(z-cz)>=rz)continue;
      bed=Math.max(bed,weight*grassPocket(x,z,cx,cz,rx,rz));
    }
    if(!bed)return 0.;
    const flecks=.56*noise(.57*x,.66*z,258149)+.44*noise(1.43*x,1.21*z,610285);
    return bed*(.53+.47*cubic(.24,.70,flecks));
  }

  // Also sampled by the soundscape for the local intensity of the breeze.
  function gust(x,z,t) {
    return clamp(0.5+0.26*Math.sin(0.43*x+0.145*z-1.08*t)
                    +0.17*Math.sin(0.15*x-0.074*z-0.48*t)
                    +0.10*Math.sin(0.84*x+0.41*z-1.95*t));
  }

  // The cutout atlas is made once from tapered, curved strokes. There is no
  // image load or network dependency, including when opened as a local file.
  function makeAtlas(T, compact, distant=false, thick=false) {
    const tile=compact ? 128 : 256;
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=tile*4;
    const c=canvas.getContext('2d',{alpha:true});
    const rng=random(distant?0x88420fc2:0xd810c573);
    const choose=(a,b)=>a+(b-a)*rng();
    function rgb(r,g,b) { return 'rgb('+Math.round(r)+','+Math.round(g)+','+Math.round(b)+')'; }
    // Each blade is a rippled, folded ribbon, not a vertical dash. The
    // profile is sampled along the arc; a bowed dry tip can point down.
    function ribbon(x,y,dx,rise,curl,width,sun,straw,broad) {
      const centre=[],left=[],right=[];
      const lean=choose(-.12,.12)*rise;
      const twist=choose(-2.2,2.2);
      const n=broad?9:7;
      let startFlare=choose(.52,.9);
      const base=distant?[39,57,11]:(straw?[39,41,14]:[20,31,7]);
      const half=distant?(broad?[41,64,14]:[54,76,15]):
                 (straw?[76,77,32]:(broad?[39,65,17]:[52,75,18]));
      const tip=distant?(straw?[108,110,52]:(broad?[70,93,26]:[78,105,31])):
                (straw?[130,130,63]:(broad?[77,109,38]:[105,129,45]));
      for(let j=0;j<=n;j++) {
        const t=j/n,q=t*t,arch=t-q;
        const u=x+dx*(.38*t+.62*q)+lean*arch;
        const v=y-rise*(t-curl*t*q);
        // Keep the side vector perpendicular to the blade at its tip.
        const du=dx*(.38+1.24*t)+lean*(1.-2.*t);
        const dv=rise*(1.-3.*curl*q);
        const peak=broad ? .12*Math.min(1.,t*6.)+.88*Math.sin(t*Math.PI) : startFlare+.39*Math.sin(4.*t);
        const edge=broad ? .93+.13*Math.cos(j*2.7+twist) : 1.;
        const bend=.26+.74*Math.abs(Math.cos(t*twist));
        const slender=distant?1.:(broad?.94:.92);
        const w=(j===n?0:.53*width*peak*bend*edge*slender)/Math.max(1.,Math.hypot(du,dv));
        centre.push([u,v]); left.push([u-w*dv,v-w*du]); right.push([u+w*dv,v+w*du]);
      }
      function halfLeaf(A,B,brightness) {
        const g=c.createLinearGradient(x,y,x+dx,y-rise*(1.-curl*.78));
        const colour=p=>rgb(p[0]*brightness,p[1]*brightness,p[2]*brightness);
        g.addColorStop(0,colour(base));
        g.addColorStop(.51,colour(half));
        g.addColorStop(1,colour(tip));
        c.fillStyle=g;
        c.beginPath();c.moveTo(A[0][0],A[0][1]);
        for(let j=1;j<=n;j++) c.lineTo(A[j][0],A[j][1]);
        for(let j=n;j>=0;j--) c.lineTo(B[j][0],B[j][1]);
        c.closePath();c.fill();
      }
      halfLeaf(left,right,sun);
      if(broad || width>8.5) {
        halfLeaf(twist>.0?left:right,centre,sun*(broad?1.18:1.13));
        if(broad || rng()<.45) {
          c.strokeStyle='rgba(156,163,72,.25)';
          c.lineWidth=broad?1.3:.87;
          c.beginPath(); c.moveTo(x,y);
          for(let j=1;j<n;j++) c.lineTo(centre[j][0],centre[j][1]);
          c.stroke();
        }
      }
    }
    // A broad, folding plantain leaf seen at grazing incidence. Its two
    // halves catch light separately, with an off-axis tip and a pale rib.
    function plantain(cx,cy,l,r,bank,sun) {
      const curve=(herbs()-.5)*.24, roll=.57+.57*herbs();
      c.save(); c.translate(cx,cy);
      const points=[[0,.05],[.16,.11],[.31,.57],[.52,.98],[.75,.91],[.91,.54],[1,0]];
      const ca=Math.cos(bank),sa=Math.sin(bank);
      for(const orient of [-1,1]) {
        const gain=(orient>0?.89:1.13)*sun;
        const g=c.createLinearGradient(0,0,ca*l,sa*l);
        g.addColorStop(0,rgb(20*gain,32*gain,10*gain));
        g.addColorStop(.58,rgb(43*gain,66*gain,24*gain));
        g.addColorStop(1,rgb(68*gain,86*gain,37*gain));
        c.fillStyle=g;
        c.beginPath();c.moveTo(0,0);
        for(const [t,w] of points) {
          const y=orient*r*w*(orient>0?roll:1.1)+curve*l*t*(1.-t);
          c.lineTo(ca*l*t-sa*y,sa*l*t+ca*y);
        }
        c.closePath();c.fill();
      }
      c.lineWidth=1.55;
      c.strokeStyle='rgba(151,168,75,.39)';
      c.beginPath(); c.moveTo(0,0); c.lineTo(ca*l*.95,sa*l*.95); c.stroke();
      c.restore();
    }
    const strand=random(0xb7389321);
    // Fine, separated lengths swept across the upper level, including
    // a few sun-bleached lengths which have lost their soft green tip.
    function filaments(direction,dry) {
      const count=dry?11:Math.round(4+9*strand());
      for(let j=0;j<count;j++) {
        const x=17+222*strand(),y=115+127*strand();
        const a=direction+(.14+.97*strand())*(strand()<.5?-1:1);
        const dx=Math.max(9-x,Math.min(247-x,169*a));
        const rise=y*(.23+.72*strand());
        const tail=strand()*.62;
        const isDry=strand()<(dry?.31:.057);
        const glow=.49+.56*strand();
        const g=c.createLinearGradient(x,y,x+dx,y-rise*(1.-tail*.8));
        g.addColorStop(0,'rgba(24,44,12,.16)');
        g.addColorStop(.51,isDry?'rgba(93,92,42,.61)':'rgba(57,78,19,.78)');
        g.addColorStop(.86,isDry?rgb(177*glow,164*glow,106*glow):rgb(139*glow,156*glow,78*glow));
        g.addColorStop(1,'rgba(188,190,126,0)');
        c.strokeStyle=g;
        c.lineWidth=1.32+1.67*strand();
        c.beginPath();c.moveTo(x,y);
        c.bezierCurveTo(x+.34*dx,y-.57*rise,x+.49*dx,y-1.10*rise,
                        x+dx,y-rise*(1.-tail));
        c.stroke();
      }
    }

    // The part visible over neighbouring tufts is rarely a row of upright
    // points. Spent blades keel over onto green stems and form incomplete
    // shallow arches. Keep this weave in the same cutout: no added draw.
    const warp=random(0x10f3ac87);
    function bridge(cx,base,span,height,drop,thickness,dry,gain,kink) {
      const centre=[],left=[],right=[];
      for(let j=0;j<=13;j++) {
        const t=j/13, phase=t*t;
        // Steep at the sheath, then almost sideways; the last third
        // folds back down. Change the plane slightly at an old crease.
        const lean=.19+.81*t;
        const x=cx+span*t*lean;
        const y=base-height*t*(1.97-.97*t)+drop*Math.pow(t,2.7)
                +kink*Math.max(0.,t-.47)*height*.33;
        const tx=span*(.19+1.62*t);
        const ty=-height*(1.97-1.94*t)+2.7*drop*Math.pow(t,1.7)
                 +(t>.47?kink*height*.33:0.);
        const w=thickness*(.44+.56*Math.sin(Math.PI*(.11+.78*t)))*(1.-t*t*t)
               /Math.max(1.,Math.hypot(tx,ty));
        centre.push([x,y]);left.push([x-ty*w,y+tx*w]);right.push([x+ty*w,y-tx*w]);
      }
      const g=c.createLinearGradient(cx,base,cx+span*.71,base-height*.79);
      const palette=dry?[[64,66,34],[100,99,54],[141,134,83]]:[[37,51,17],[69,89,35],[114,134,61]];
      for(let k=0;k<3;k++) {
        const p=palette[k];
        g.addColorStop(k===1?.54:k*.5,rgb(p[0]*gain,p[1]*gain,p[2]*gain));
      }
      function section(a,b,fill) {
        c.fillStyle=fill;c.beginPath();c.moveTo(...a[0]);
        for(let j=1;j<a.length;j++)c.lineTo(...a[j]);
        for(let j=b.length-1;j>=0;j--)c.lineTo(...b[j]);
        c.closePath();c.fill();
      }
      section(left,right,g);
      if(thickness>1.45) section(span>0?left:right,centre,'rgba(39,53,24,.25)');
    }
    function weave(dry,k) {
      const n=k%5===1?10:4+Math.floor(4*warp());
      const shear=(warp()-.50)*.46, side=warp()<.5?1:-1;
      for(let i=0;i<n;i++) {
        const dir=i<2?side:(warp()<.5?1:-1);
        const span=dir*(42+108*warp());
        const x=span>0?11+warp()*(227-span):244-warp()*(226+span);
        const bottom=97+124*warp();
        const rise=bottom*(.64+.30*warp());
        const drop=rise*(.10+.56*warp());
        const width=.80+1.35*warp();
        bridge(x,bottom,span,rise,drop,width,warp()<(dry?.31:.078),.80+.42*warp(),shear+(warp()-.5)*.81);
      }
    }
    const herbs=random(0xe4c638a1);
    for(let k=0;k<16;k++) {
      c.save(); c.translate(k%4*tile,Math.floor(k/4)*tile); c.scale(tile/256,tile/256);
      c.beginPath(); c.rect(3,3,250,250); c.clip();
      const direction=choose(-.51,.51)*(distant?.35:1.04);
      const dry=k===7 || k===10, broadMix=(k%3===0)?.245:.091;
      const tops=choose(.83,1.08);
      // In the foreground, a staggered mix of flat mats, broad rosettes,
      // arched fescue, tufted rushes and broken dry filaments. Uprights and
      // curling strands interlock at different levels instead of a flat rim.
      if(!distant) {
        for(let j=0;j<13;j++) {
          const cluster=choose(20,236);
          const base=choose(210,266);
          const habit=rng(),brush=direction+choose(-.57,.57);
          const flat=habit<.31;
          const rosette=habit>.89;
          const tall=!rosette && !flat && habit>.677;
          const blades=rosette?5:tall?6:flat?10:8;
          const lum=choose(.73,1.13);
          const growth=tops*choose(.76,1.08);
          for(let i=0;i<blades;i++) {
            const broad=rosette || (!tall && !flat && rng()<.086);
            const straw=rng()<(dry?.138:.032);
            const x=cluster+choose(-19,19);
            const axial=(i/(blades-1)-.5)*1.83;
            let sweep=.88*brush+.51*axial+choose(-.27,.27);
            if(tall)sweep*=.65;
            if(flat)sweep+=sweep<0?-.63:.63;
            const h=choose(156,262)*growth*(broad?.84:tall?1.13:1.);
            const dx=Math.max(8-x,Math.min(248-x,sweep*h*.91));
            const curl=flat?choose(.46,.93):tall?choose(.022,.206):choose(.08,.51);
            const width=broad?choose(13,25.9):tall?choose(4.7,9.4):choose(5.3,11.3);
            ribbon(x,base,dx,Math.min(h,(base-8)*(1.+curl*.73)),curl,width,
                   lum*choose(.77,1.22),straw,broad);
          }
        }
        if(k%3!==0 || k===9) {
          const cx=84+89*herbs(),cy=145+53*herbs();
          for(let i=0;i<7;i++) {
            const angle=-3.14+.518*i+.50*(herbs()-.5);
            plantain(cx+22*(herbs()-.5),cy+19*(herbs()-.5),46+48*herbs(),
                     6.7+10*herbs(),angle,.76+.42*herbs());
          }
        }
        // Wind-folded lengths extend across successive clumps and soften the
        // change from individual tips to a continuous bed of younger leaves.
        for(let i=0;i<18;i++) {
          const x=choose(19,237),y=choose(137,256);
          const dx=Math.max(7-x,Math.min(249-x,choose(-219,219)));
          const curl=choose(.17,.70);
          const straw=rng()<(dry?.26:.107);
          ribbon(x,y,dx,choose(.58,1.06)*y,curl,choose(2.6,6.1),choose(.79,1.42),straw,false);
        }
        filaments(direction,dry);
        weave(dry,k);
        c.restore();
        continue;
      }
      if(thick) {
        // A low interwoven body between the tall shoots. Painted underneath
        // with a separate seed: panel crests, flower colours and locations
        // stay the same. Several leaves collapse into a coherent area at mip.
        const stitch=random(0xa61ed11+k*3511);
        for(let j=0;j<13;j++) {
          const x=16+(j+stitch())*(223/13);
          const base=202+55*stitch(),right=stitch()<.5?1:-1;
          const span=Math.max(9-x,Math.min(247-x,right*(33+79*stitch())));
          bridge(x,base,span,70+87*stitch(),13+35*stitch(),
                 1.65+2.25*stitch(),false,.68+.35*stitch(),stitch()*.65-.32);
        }
      }
      // Distant groups carry more of the arched foreground silhouette.
      // Keep several independently rooted fans (and a few low crossing
      // blades), not the thick, almost vertical cones of the coarse LOD.
      for(let j=0;j<8;j++) {
        const cluster=choose(27,229);
        const scale=choose(.71,1.0)*tops;
        const base=choose(215,269);
        const lean=direction+choose(-.44,.44);
        const lum=choose(.63,1.28);
        const tall=j===0||j===5;
        for(let i=0;i<4;i++) {
          const broad=!tall && rng()<broadMix;
          const straw=rng()<(dry?.194:.049);
          const x=cluster+choose(-18,18);
          const sweep=lean+choose(-.86,.81)*.71;
          const h=choose(139,262)*scale*(broad?.72:tall?1.15:1.);
          const dx=Math.max(9-x,Math.min(247-x,sweep*h*.81));
          const curl=tall?choose(.01,.13):Math.max(.018,Math.abs(sweep)*.45+choose(-.23,.25));
          const width=broad?choose(23,43):tall?choose(8,15):choose(12,27);
          const brightness=lum*choose(.72,1.27);
          ribbon(x,base,dx,Math.min(h,(base-8)*(1.+curl*.73)),curl,width,brightness,straw,broad);
        }
      }
      for(let i=0;i<8;i++) {
        const x=choose(20,236),y=choose(160,244),span=choose(-135,135);
        bridge(x,y,Math.max(7-x,Math.min(249-x,span)),y*choose(.43,.82),
               y*choose(.11,.35),choose(2.0,4.8),false,choose(.75,1.14),choose(-.48,.5));
      }
      if(k>=12) {
        // Tiny domed ivory heads in the crest of a colony. The cap and
        // overlaid round lobes survive the baked mip chain as pale flecks.
        const cream=k%2===0;
        for(let i=0;i<3+k%3;i++) {
          const x=choose(19,235),y=choose(13,86),curl=choose(-19,18);
          c.strokeStyle='rgb(73,90,27)';c.lineWidth=choose(1.7,3.0);
          c.beginPath();c.moveTo(x+curl,y+choose(78,141));c.quadraticCurveTo(x+curl*.52,y+13,x,y);c.stroke();
          c.fillStyle=cream?'rgb(198,180,90)':'rgb(191,169,72)';
          const r=choose(4.5,7.3)*.89;
          c.beginPath();c.ellipse(x,y,r,.82*r,choose(-.59,.67),0,TAU);c.fill();
          c.fillStyle=cream?'rgb(229,211,119)':'rgb(222,198,100)';
          c.beginPath();c.ellipse(x-r*.27,y-r*.24,r*.54,r*.52,-.30,0,TAU);c.fill();
          c.beginPath();c.ellipse(x+r*.27,y-r*.23,r*.41,r*.43,.24,0,TAU);c.fill();
        }
      }
      c.restore();
    }
    const tex=new T.CanvasTexture(canvas);
    tex.premultiplyAlpha=true;
    tex.minFilter=T.LinearMipmapLinearFilter;
    tex.magFilter=T.LinearFilter;
    tex.generateMipmaps=true;
    tex.colorSpace=T.NoColorSpace;
    tex.name=distant?'Meadow / distant foliage groups':'Meadow / sixteen mixed swards';
    return tex;
  }

  // At grazing angles a cell covers only a handful of pixels. Reduce the
  // silhouette to bundles, rather than a row of averaged subpixel strokes.
  // This is a true premultiplied mip pyramid: transitions remain continuous
  // and a patch requires only one texture lookup at any distance.
  function bundleMips(tex,far) {
    const chain=[tex.image];
    function reduce(source,n) {
      if(source.width===n)return source;
      const c=document.createElement('canvas');
      c.width=c.height=n;
      const paint=c.getContext('2d',{alpha:true});
      paint.imageSmoothingEnabled=true;
      paint.drawImage(source,0,0,n,n);
      return c;
    }
    let blades=tex.image,bundles=document.createElement('canvas');
    bundles.width=bundles.height=far.image.width;
    const d=bundles.getContext('2d',{alpha:true}),row=bundles.height/4;
    d.drawImage(far.image,0,0);
    // Fine sward panels do not select a flower habitat. Keep their coarsest
    // mips plain; only genuinely flowered outer cards get blossom flecks.
    d.clearRect(0,3*row,bundles.width,row);
    d.drawImage(far.image,0,0,bundles.width,row,0,3*row,bundles.width,row);
    for(let n=tex.image.width>>1;n;n>>=1) {
      // Only switch to simplified bundles when a whole panel occupies
      // very few texels. The old 8–24 band threw away legible arched
      // leaves, especially on oblique cards running across the hillside.
      const factor=1.-cubic(6.,18.,n*.25);
      bundles=reduce(bundles,n);
      if(factor>=1.)chain.push(bundles);
      else {
        blades=reduce(blades,n);
        if(factor<=0.)chain.push(blades);
        else {
          const c=document.createElement('canvas');
          c.width=c.height=n;
          const q=c.getContext('2d',{alpha:true});
          q.globalAlpha=1.-factor;
          q.drawImage(blades,0,0);
          q.globalCompositeOperation='lighter';
          q.globalAlpha=factor;
          q.drawImage(bundles,0,0);
          chain.push(c);
        }
      }
    }
    tex.mipmaps=chain;
    tex.generateMipmaps=false;
    tex.needsUpdate=true;
  }

  // Lay fallen stems along the terrain rather than a horizontal plane.
  // Gradients are sampled from the same two-metre ground grid as the walk.
  function groundGrade(T,terrain) {
    // Only trodden or lodged leaves within six metres sample this slope.
    // Keep an aligned window into the original two-metre lattice instead
    // of sampling the ground under the entire world before the first frame.
    const n=16,origin=new T.Vector2(),y=terrain.height;
    let front=new Uint8Array(n*n*4),spare=new Uint8Array(n*n*4);
    let read=new Uint32Array(front.buffer),write=new Uint32Array(spare.buffer);
    let lastX=Infinity,lastZ=Infinity;
    const texture=new T.DataTexture(front,n,n,T.RGBAFormat);
    texture.name='Meadow / local ground grade';
    texture.minFilter=texture.magFilter=T.LinearFilter;
    function update(x,z) {
      // The window moves only eight metres at a time; even in its least
      // favourable position all six metres of visible samples lie inside.
      // A walker swaying either side of one quantisation boundary must
      // not repeatedly upload the same strip. A two-metre guard remains.
      if(Number.isFinite(lastX) && Math.abs(x-(2*lastX+15))<6.5 &&
         Math.abs(z-(2*lastZ+15))<6.5)return;
      const ax=4*Math.round(x/8)-8,az=4*Math.round(z/8)-8;
      if(ax===lastX && az===lastZ)return;
      const dx=ax-lastX,dz=az-lastZ;
      for(let j=0;j<n;j++)for(let i=0;i<n;i++) {
        const k=i+n*j,oi=i+dx,oj=j+dz;
        if(oi>=0 && oi<n && oj>=0 && oj<n) {
          write[k]=read[oi+n*oj];continue;
        }
        // Repeat the edge sample exactly as the full clamped texture did.
        const X=2*Math.min(159,Math.max(-160,ax+i));
        const Z=2*Math.min(111,Math.max(-240,az+j));
        const q=k<<2;
        spare[q]=Math.round(255*clamp(.5+(y(X+1,Z)-y(X-1,Z))*.25));
        spare[q+1]=Math.round(255*clamp(.5+(y(X,Z+1)-y(X,Z-1))*.25));
        spare[q+3]=255;
      }
      lastX=ax;lastZ=az;origin.set(2*ax,2*az);
      const old=front;front=spare;spare=old;
      const cache=read;read=write;write=cache;
      texture.image.data=front;texture.needsUpdate=true;
    }
    return {texture,origin,update};
  }

  // Position.x describes the distance across a ribbon; y follows the stem;
  // z stores a local width or a lateral coordinate for bud geometry.
  function ribbon(broad,detail=false) {
    const positions=[],indices=[];
    let shape;
    if(broad) {
      shape=detail ? [[0,.05],[.21,.11],[.36,.74],[.55,1],[.77,.82],[.91,.45],[1,0]]
                   : [[0,.06],[.24,.17],[.53,1],[.79,.784],[1,0]];
    } else {
      shape=detail ? [[0,.74],[.15,.88],[.3,1],[.45,.95],[.59,.78],[.715,.65],
                      [.82,.48],[.92,.261],[1,0]]
                   : [[0,.74],[.3,1],[.59,.78],[.82,.48],[1,0]];
    }
    const count=broad?3:2;
    for(let j=0;j<shape.length-1;j++) {
      const [y,w]=shape[j];
      for(let i=0;i<count;i++) positions.push(2*i/(count-1)-1,y,w);
      if(j>0) for(let i=0;i<count-1;i++) {
        const a=(j-1)*count+i;
        indices.push(a,a+1,a+count,a+count,a+1,a+count+1);
      }
    }
    const apex=positions.length/3;
    positions.push(0,1,0);
    for(let i=0;i<count-1;i++) indices.push(apex-count+i,apex-count+i+1,apex);
    if(!detail) return {positions,indices};
    // Every extra pair of vertices folds all the way onto a matching pair
    // of the coarser ribbon. Only then may the CPU swap the shared topology.
    const sparse=ribbon(broad).positions;
    const rows=broad?[0,1,1,2,3,3]:[0,0,1,1,2,2,3,3];
    const collapse=[];
    for(const row of rows) {
      for(let k=0;k<count*3;k++) collapse.push(sparse[row*count*3+k]);
    }
    collapse.push(0,1,0);
    return {positions,indices,collapse};
  }
  // Upright broadleaf herbs between the grasses. Opposite pairs on a bent
  // stem; each blade has a thin petiole and a rippled, pointed lamina.
  function forb() {
    const positions=[],indices=[];
    const stalk=[0,.24,.46,.68,.89,1.];
    for(let i=0;i<stalk.length;i++) {
      const t=stalk[i];
      positions.push(-1,t,1.-.49*t,1,t,1.-.49*t);
      if(i) {
        const a=i*2-2;
        indices.push(a,a+1,a+2,a+2,a+1,a+3);
      }
    }
    const leaves=[[0,.05],[.21,.13],[.44,.86],[.68,1.],[.86,.64]];
    for(let n=0;n<6;n++) {
      const first=positions.length/3;
      for(let j=0;j<leaves.length;j++) {
        const [u,w]=leaves[j];
        positions.push(-1,2+n+u*.5,w,1,2+n+u*.5,w);
        if(j) {
          const a=first+j*2-2;
          indices.push(a,a+1,a+2,a+2,a+1,a+3);
        }
      }
      const a=positions.length/3;
      positions.push(0,2+n+.5,0);
      indices.push(a-2,a-1,a);
    }
    return {positions,indices};
  }

  // At grazing distance three curved segments give a coherent edge.
  // Extra arc samples near the walker collapse exactly onto these pairs.
  function archRibbon(fine=false) {
    const coarse=[[0,.56],[.38,1.],[.70,.69]];
    const shape=fine?[coarse[0],[.19,.84],coarse[1],[.54,.87],coarse[2],[.86,.39]]:coarse;
    const positions=[],indices=[],collapse=[];
    for(let i=0;i<shape.length;i++) {
      const row=shape[i],to=coarse[fine?i>>1:i];
      for(const side of [-1,1]) {
        positions.push(side,row[0],row[1]);collapse.push(side,to[0],to[1]);
      }
      if(i) {const a=2*i-2;indices.push(a,a+1,a+2,a+2,a+1,a+3);}
    }
    const last=positions.length/3;
    positions.push(0,1,0);collapse.push(0,1,0);indices.push(last-2,last-1,last);
    return fine?{positions,indices,collapse}:{positions,indices};
  }
  // Pins sit on the same curved, wind-driven scaffold as a flag leaf.
  // Outlines and gaps are geometric: no alpha sheet or camera-facing card.
  function trailFrond() {
    const positions=[],indices=[];
    const put=(x,y)=>{const i=positions.length/3;positions.push(x,y,1);return i;};
    const pairs=8;
    for(let i=0;i<=pairs;i++) {
      const t=i/pairs, w=.026-.022*t;
      put(-w,t);put(w,t);
      if(i) {
        const a=i*2-2;
        indices.push(a,a+1,a+2,a+1,a+3,a+2);
      }
    }
    for(let j=0;j<pairs;j++)for(const side of [-1,1]) {
      const t=.12+.098*j, span=Math.sin(Math.PI*t)*(.93-.25*t), tip=.083+.041*span;
      const a=put(side*.008,t-.015), b=put(side*.28*span,t-.034);
      const c=put(side*.17*span,t+.066), d=put(side*.69*span,t+.012);
      const e=put(side*.61*span,t+.079), f=put(side*span,t+tip);
      indices.push(a,b,c,b,d,c,c,d,e,d,f,e);
    }
    return {positions,indices};
  }

  function undergrass() {
    return {positions:[-1,0,.68,1,0,.68,-1,.56,.78,1,.56,.78,0,1,0],
            indices:[0,1,2,2,1,3,2,3,4]};
  }
  function woodlandRibbon() {
    // Seven faces nearby, three faces once the extra sections coincide.
    // These are single blades, not sheets with a pictured clump of grass.
    const positions=[],indices=[],collapse=[],sparse=undergrass().positions;
    const profile=[[0,.68,0],[.26,.81,0],[.56,.78,1],[.80,.42,1]];
    for(let i=0;i<profile.length;i++) {
      const [y,w,target]=profile[i];
      for(const side of [-1,1]) {
        positions.push(side,y,w);
        const j=target*6+(side===1?3:0);
        collapse.push(sparse[j],sparse[j+1],sparse[j+2]);
      }
      if(i) {
        const a=i*2-2;
        indices.push(a,a+1,a+2,a+2,a+1,a+3);
      }
    }
    const apex=positions.length/3;
    positions.push(0,1,0);collapse.push(0,1,0);
    indices.push(apex-2,apex-1,apex);
    return {positions,indices,collapse};
  }
  function mat() {
    return {positions:[-1,0,1,1,0,1,-1,1,1,1,1,1,0,1,1],
            indices:[0,1,4,0,4,2,4,1,3]};
  }
  // Occasional ripe cylindrical seedheads above bronze-green edge herbs.
  // Continuous sides keep the heads solid when individual glumes get small.
  // The stalk, three leaves and head still share one instanced draw.
  function seedSpike(detail=false) {
    const positions=[],indices=[];
    const row=(x,y,z)=>{positions.push(x,y,z);return positions.length/3-1;};
    function ribbon(rows) {
      let prev=-1;
      for(const [w,y,z] of rows) {
        const a=row(-w,y,z),b=row(w,y,z);
        if(prev>=0)indices.push(prev,prev+1,a,a,prev+1,b);
        prev=a;
      }
    }
    ribbon([[1,0,1],[1,.40,.82],[1,.65,.66],[1,.81,.55]]);
    const rings=[[0,.09],[.10,.69],[.23,.99],[.70,1.],[.92,.81],[.982,.43],[1.,.07]];
    const sides=8;let prev=-1,firstRing=-1;
    for(const [u,w] of rings) {
      const first=positions.length/3;
      if(firstRing<0)firstRing=first;
      for(let j=0;j<sides;j++) {
        const a=TAU*j/sides+.20*u;
        const crown=.61*w*(1.+.044*Math.sin(13.*u+4.43*j));
        row(Math.cos(a)*crown,2+u,Math.sin(a)*crown);
      }
      if(prev>=0)for(let k=0;k<sides;k++) {
        const j=(k+1)%sides;indices.push(prev+k,prev+j,first+k,first+k,prev+j,first+j);
      }
      prev=first;
    }
    const foot=row(0,2,0),cap=row(0,3,0);
    for(let k=0;k<sides;k++) {
      const j=(k+1)%sides;
      indices.push(firstRing+k,foot,firstRing+j,prev+k,prev+j,cap);
    }
    for(let i=0;i<3;i++) {
      const y=4+i;
      ribbon([[.04,y,0],[.19,y+.105,0],[.98,y+.24,0],[.67,y+.39,0],[.025,y+.50,0]]);
    }
    const collapse=detail?positions.slice():null,R=random(0x5b62a53);
    function shell(t) {
      for(let j=1;j<rings.length;j++){
        const [u,w]=rings[j],[v,r]=rings[j-1];
        if(t<=u)return mix(r,w,clamp((t-v)/(u-v)));
      }
      return rings[rings.length-1][1];
    }
    // The muted core is only a support. Around it, grain shoulders
    // overlap in staggered whorls and rise distinctly above the surface.
    // Every extra detailed face collapses to a point for the coarse handoff.
    function scale(t,a,width,height,extra,hairs) {
      const w=shell(t);
      const at=(u,az,r)=>{
        const x=r*Math.cos(az),z=r*Math.sin(az);
        if(collapse)collapse.push(...(extra?[0,2+t,0]:[x,2+u,z]));
        return row(x,2+u,z);
      };
      const curl=(R()-.5)*.24;
      const neck=at(t-.046*height,a,.50*w);
      const tip=at(t+.076*height,a+curl,.94*shell(t+.048*height));
      const edge=width*(.23+.085*R()),belly=t+.015*height;
      const shoulder=[
        at(belly,a,(1.10+.090*R())*w),
        at(belly+.009,a+edge,.86*w),
        at(belly-.002,a,.49*w),
        at(belly+.011,a-edge,.84*w)
      ];
      for(let k=0;k<4;k++){
        const u=shoulder[k],v=shoulder[(k+1)%4];
        indices.push(neck,v,u,u,v,tip);
      }
      if(hairs){
        // Fine non-facing tapered awns, swept upwards and slightly to one
        // side. They have two planes and disappear naturally below a pixel.
        const tilt=a+curl*.47, base=at(t+.039*height,tilt,.98*w);
        const mid=[at(t+.077*height,tilt+.026,1.12*w),
                   at(t+.074*height,tilt-.033,1.12*w),
                   at(t+.074*height,tilt,1.065*w)];
        const end=at(t+.127*height,a+curl*1.22,(1.22+.055*R())*w);
        for(let i=0;i<3;i++){const j=(i+1)%3;indices.push(base,mid[i],mid[j],mid[j],mid[i],end);}
      }
    }
    // Real overlapping grains remain visible in Smooth as well. A second
    // layer of occasional smaller husks enriches the nearest High shot.
    for(let j=0;j<8;j++){
      const n=j===7?3:4, phase=j*1.54+.34*R();
      for(let k=0;k<n;k++){
        const t=.044+.855*(j+.16+.58*R())/8;
        scale(t,phase+TAU*(k+.19*(R()-.5))/n,1.,.84,false,(k+j)%2===0);
      }
    }
    if(detail)for(let j=0;j<19;j++)scale(.087+.80*(j+.22+.51*R())/19,
      j*2.39996323+.87+.17*(R()-.5),.72,.69,true,true);
    return {positions,indices,collapse};
  }

  // Ivory meadow heads: a rounded corolla with a tucked bottom, small
  // green sepals and shallow overlapping florets. A second shared-edge
  // subdivision gives the rim small soft lobes without growing new petals,
  // changing their pigment, or changing the exact 33-face coarse target.
  function ivoryCrown(detail) {
    const positions=[-1,0,1,1,0,1,-1,.39,.87,1,.39,.87,-1,.72,.68,1,.72,.68,-1,1,.46,1,1,.46];
    const indices=[0,1,2,2,1,3,2,3,4,4,3,5,4,5,6,6,5,7];
    const collapse=detail?positions.slice():null;
    function add(x,y,z,target) {
      positions.push(x,y,z);
      if(collapse)collapse.push(...(target||[x,y,z]));
      return positions.length/3-1;
    }
    const root=add(0,2.015,0), rings=[];
    for(const [u,w] of [[.28,.75],[.69,1.]]) {
      const row=[];
      for(let j=0;j<6;j++) {
        const a=TAU*j/6+.13*u;
        const r=w*(.94+.073*Math.cos(j*2.39+u*5.2));
        row.push(add(r*Math.cos(a),2+u+.055*Math.sin(j*2.61),r*Math.sin(a)));
      }
      rings.push(row);
    }
    const top=add(.08,3.02,-.05);
    let shell=[];
    for(let i=0;i<6;i++) {
      const j=(i+1)%6,L=rings[0],H=rings[1];
      shell.push(root,L[i],L[j], L[j],L[i],H[i], L[j],H[i],H[j], H[j],H[i],top);
    }
    if(detail) for(let pass=0;pass<2;pass++) {
      const edges=new Map(), refined=[];
      function midpoint(a,b) {
        const first=3*Math.min(a,b),second=3*Math.max(a,b);
        const key=first*1024+second;
        if(edges.has(key))return edges.get(key);
        const x=.5*(positions[first]+positions[second]),y=.5*(positions[first+1]+positions[second+1]);
        const z=.5*(positions[first+2]+positions[second+2]),turn=Math.atan2(z,x);
        let rim,rise;
        if(!pass) {
          rim=1.10+.050*Math.cos(5*turn+8.8*y);
          rise=.041*Math.max(0.,y-2.36)*Math.cos(6*turn);
        } else {
          // Rounded shoulders and a shallow irregular roll on the corolla,
          // not spikes, detached petals, or geometry on the supporting stem.
          const u=y-2,shoulder=cubic(.24,.56,u)*(1.-cubic(.79,.99,u));
          const curl=Math.cos(9*turn+.52*Math.sin(3*turn)+6.3*u);
          rim=1.012+.027*shoulder*curl;
          rise=.024*shoulder*(.72*curl+.28*Math.cos(5*turn-7.5*u));
        }
        // Every edge collapses to the same endpoint in both adjoining faces.
        // At the handoff the only surviving faces are the original triangles
        // with original vertex positions, winding and shader interpolation.
        const v=add(x*rim,y+rise,z*rim,collapse.slice(first,first+3));
        edges.set(key,v);
        return v;
      }
      for(let i=0;i<shell.length;i+=3) {
        const a=shell[i],b=shell[i+1],c=shell[i+2];
        const p=midpoint(a,b),q=midpoint(b,c),r=midpoint(c,a);
        refined.push(a,p,r,p,b,q,r,q,c,p,q,r);
      }
      shell=refined;
    }
    indices.push(...shell);
    for(let j=0;j<3;j++) {
      const a=TAU*j/3,A=Math.cos(a),B=Math.sin(a);
      indices.push(add(-.16*B,4.03,.16*A),add(.16*B,4.03,-.16*A),add(.59*A,4.27,.59*B));
    }
    if(detail) {
      // Small flag leaves have a continuous rounded outline; shrink them
      // onto the existing stalk node before the instance batch swaps.
      for(let f=0;f<2;f++) {
        const first=positions.length/3;
        const steps=[[0,.09],[.39,.49],[.68,.74],[.88,.37],[1,0]];
        const target=[0,20+f,0];
        for(let i=0;i<steps.length;i++) {
          const [u,w]=steps[i];
          add(-w,20+f+.50*u,0,target);add(w,20+f+.50*u,0,target);
          if(i) {
            const a=first+(i-1)*2;
            indices.push(a,a+1,a+2,a+2,a+1,a+3);
          }
        }
      }
    }
    return collapse?{positions,indices,collapse}:{positions,indices};
  }

  function crown(seed,detail=false) {
    if(!seed)return ivoryCrown(detail);
    const positions=[-1,0,1,1,0,1,-1,.39,.87,1,.39,.87,-1,.72,.68,1,.72,.68,-1,1,.46,1,1,.46];
    const indices=[0,1,2,2,1,3,2,3,4,4,3,5,4,5,6,6,5,7];
    function add(x,y,z) {positions.push(x,y,z);return positions.length/3-1;}
    if(detail) {
      // Paired flag leaves emerge at actual stem nodes. The encoded heights
      // occupy a different range to the stalk, petals and seed heads.
      for(let f=0;f<2;f++) {
        const first=positions.length/3;
        const steps=[[0,.096],[.22,.91],[.53,.85],[.77,.49],[1,0]];
        for(let i=0;i<steps.length;i++) {
          const [u,w]=steps[i];
          add(-w,20+f+u*.5,0);add(w,20+f+u*.5,0);
          if(i) {
            const a=first+(i-1)*2;
            indices.push(a,a+1,a+2,a+2,a+1,a+3);
          }
        }
      }
    }
    // A set of spikelets on short pedicels. A tapered canopy of close
    // spikes and a loose spreading panicle use the same stem, but their
    // reach, node spacing, awns and weight vary with the local species.
    for(let i=0;i<13;i++) {
      const angle=i*2.39996+.146*Math.sin(i*3.79);
      const ax=Math.cos(angle),az=Math.sin(angle);
      const part=k=>add(ax,2+k+i/16,az);
      if(detail) {
        const a=part(0),b=part(1),c=part(2),d=part(3);
        const e=part(4),f=part(5),g=part(6),h=part(7),j=part(8);
        indices.push(a,b,c,c,b,d,c,d,g,c,g,e,d,f,g,e,g,h,f,h,g,g,h,j);
      } else {
        // Four endpoint groups exactly match the simplified high model:
        // [0,1] base, [2,4] left, [3,5] right, [6,7,8] tip.
        const a=part(0),b=part(2),c=part(3),d=part(6);
        indices.push(b,a,c,b,c,d);
      }
    }
    return {positions,indices};
  }

  // A low trifoliate layer. Each of the three leaflets has its own hinge,
  // flared shoulders, notched tip and raised midrib; no view-facing stamps.
  function clover() {
    const positions=[-1,0,1,1,0,1,-1,.54,.8,1,.54,.8,-1,1,.63,1,1,.63];
    const indices=[0,1,2,2,1,3,2,3,4,4,3,5];
    const pattern=[[0,.032],[.32,.30],[.66,.40],[.92,.293],[1,.145]];
    for(let mark=0;mark<3;mark++) {
      const first=positions.length/3;
      for(let j=0;j<pattern.length;j++) {
        const [along,across]=pattern[j];
        for(let i=-1;i<=1;i++) {
          const tip=j===4 && i===0 ? -.076 : 0;
          positions.push(i*across,2+mark,along+tip);
        }
        if(j>0) for(let i=0;i<2;i++) {
          const a=first+(j-1)*3+i;
          indices.push(a,a+1,a+3,a+3,a+1,a+4);
        }
      }
    }
    return {positions,indices};
  }

  // A tileable cuticle lookup. The red channel is fine longitudinal fibre;
  // green carries mottled pigment, blue holds paler flecks and small scars.
  // This is surface detail on geometry rather than a photographed billboard.
  function cuticle(T) {
    const n=128;
    const px=new Uint8Array(n*n*4);
    const R=random(0xd21a4af0);
    const grain=new Float32Array(n);
    for(let i=0;i<n;i++) grain[i]=.33*R()+.67*R();
    for(let j=0;j<n;j++) {
      const y=TAU*j/n;
      for(let i=0;i<n;i++) {
        const x=TAU*i/n,k=4*(i+n*j);
        const strand=grain[(i+Math.round(.88*Math.sin(y+Math.sin(2*y+x)))+n)%n];
        const node=Math.sin(x*3+Math.sin(y*2))+Math.cos(8*y+3*x+.43*Math.cos(y*5-x));
        const tissue=.5+.091*node+.062*Math.cos(21*x-13*y)+.18*(R()-.5);
        const pore=R();
        px[k]=Math.round(255*clamp(.65*strand+.19*(.5+.5*Math.sin(29*x-1.3*Math.sin(y*3)))+.16*R()));
        px[k+1]=Math.round(255*clamp(tissue));
        px[k+2]=Math.round(255*(pore>.965?.5+.5*R():.05*R()));
        px[k+3]=255;
      }
    }
    const tex=new T.DataTexture(px,n,n,T.RGBAFormat);
    tex.name='Meadow / ribbing and foliage cuticles';
    tex.wrapS=tex.wrapT=T.RepeatWrapping;
    tex.magFilter=T.LinearFilter;
    tex.minFilter=T.LinearMipmapLinearFilter;
    tex.generateMipmaps=true;
    tex.needsUpdate=true;
    return tex;
  }

  // Light-space occupancy of the real, nearby shoots. A single projected
  // canopy cache serves the ground and the leaves; it does not duplicate
  // the entire blade batch in the general directional shadow pass.
  // R = intercepted light, GB = canopy elevation, A = depth validity.
  function makeCanopy(T,terrain,sun,low,mid) {
    const n=low?256:mid?480:640;
    const span=low?8:10;
    const ppm=n/span;
    let pixels=new Uint8Array(n*n*4);
    const origin=new T.Vector3(),pendingOrigin=new T.Vector3();
    const texture=new T.DataTexture(new Uint8Array(n*n*4),n,n,T.RGBAFormat);
    texture.minFilter=texture.magFilter=T.LinearFilter;
    texture.needsUpdate=true;
    texture.name='Meadow / near leaf shadows';
    const ux=sun.x/sun.y,uz=sun.z/sun.y;
    const map={texture,origin,span};
    let lastX=Infinity,lastZ=Infinity;
    let eyeX=Infinity,eyeZ=Infinity;
    const queue=[];
    let cursor=0;
    let xMin=0,xMax=0,zMin=0,zMax=0;
    const projectX0=Math.min(-ux,0),projectX1=Math.max(-ux,0)+.049;
    const projectZ0=Math.min(-uz,0),projectZ1=Math.max(-uz,0)+.017;
    function startMap(qx,qz,y,jump) {
      // Only new strips need new shadows. Origins are snapped to the same
      // world lattice so the overlap is a byte-for-byte copy, never filtered.
      const centreX=Math.round(qx*ppm)/ppm,centreZ=Math.round(qz*ppm)/ppm;
      const dx=Math.round((centreX-origin.x)*ppm);
      const dz=Math.round((centreZ-origin.z)*ppm);
      const keep=!jump && Math.abs(dx)<n*.47 && Math.abs(dz)<n*.47;
      // The packed elevation's high byte advances by exactly 1/16 m. A
      // vertical rebase can therefore preserve all overlapping measurements.
      const rebase=keep && Math.abs(y-origin.y)>2.7?Math.round((origin.y-y)*16):0;
      pendingOrigin.set(centreX,keep?origin.y-rebase/16:y,centreZ);
      pixels.fill(0);
      if(!keep) {xMin=xMax=zMin=zMax=0;return;}
      xMin=Math.max(0,-dx);xMax=Math.min(n,n-dx);
      zMin=Math.max(0,-dz);zMax=Math.min(n,n-dz);
      const old=texture.image.data;
      if(dx===0) {
        pixels.set(old.subarray(4*n*(zMin+dz),4*n*(zMax+dz)),4*n*zMin);
      } else {
        for(let z=zMin;z<zMax;z++) {
          const i=4*((z+dz)*n+dx);
          pixels.set(old.subarray(i+4*xMin,i+4*xMax),4*(z*n+xMin));
        }
      }
      if(rebase) {
        for(let i=1;i<pixels.length;i+=4) if(pixels[i+2]) {
          pixels[i]=Math.max(0,Math.min(255,pixels[i]+rebase));
        }
      }
    }
    function put(ix,iy,depth,alpha) {
      if(ix<0||iy<0||ix>=n||iy>=n) return;
      if(ix>=xMin && ix<xMax && iy>=zMin && iy<zMax) return;
      const i=(ix+iy*n)*4;
      const a=pixels[i];
      pixels[i]=a+(((255-a)*alpha+128)>>8);
      if(depth>((pixels[i+1]<<8)|pixels[i+2])){
        pixels[i+1]=depth>>8;
        pixels[i+2]=depth&255;
        pixels[i+3]=255;
      }
    }
    function raster(cell,broad,first,count) {
      const arr=cell.data.array;
      const step=broad?16:32;
      for(let row=first;row<count;row+=step) {
        const j=cell.order?cell.order[row>>4]<<4:row;
        const y=arr[j+1];
        const ax=(arr[j]-ux*y-pendingOrigin.x)*ppm+n*.5;
        const az=(arr[j+2]-uz*y-pendingOrigin.z)*ppm+n*.5;
        if(ax<-2.4*ppm||az<-2.4*ppm||ax>n+2.4*ppm||az>n+2.4*ppm) continue;
        const h=arr[j+3];
        const c=arr[j+4],s=arr[j+5],w=arr[j+6]*ppm,lean=arr[j+7];
        const wide=broad?Math.min(3,Math.max(1,Math.round(w*.4))):0;
        const reach=h*ppm;
        const x0=ax+reach*(Math.min(0,c*lean)+projectX0)-wide;
        const x1=ax+reach*(Math.max(0,c*lean)+projectX1)+wide;
        const z0=az+reach*(Math.min(0,s*lean)+projectZ0)-wide;
        const z1=az+reach*(Math.max(0,s*lean)+projectZ1)+wide;
        if(x0>=n || x1<0 || z0>=n || z1<0) continue;
        if(x0>=xMin && x1<xMax && z0>=zMin && z1<zMax) continue;
        const strength=broad?94:Math.min(149,Math.round(58+72*w));
        const countSamples=Math.max(3,Math.ceil(h*ppm*.74));
        const y0=y-pendingOrigin.y;
        for(let l=0;l<countSamples;l++) {
          const t=(l+.32)/countSamples;
          const bend=h*lean*t*(.35+.65*t);
          const ht=h*t*(1.-.112*lean-.49*lean*lean*t*t);
          const x=ax+(c*bend+.049*h*t*t-ux*ht)*ppm;
          const z=az+(s*bend+.017*h*t*t-uz*ht)*ppm;
          const yCode=Math.max(1,Math.min(65535,Math.round((y0+ht)*4096+32768)));
          const alpha=strength*(1.-.56*t*t);
          put(Math.floor(x),Math.floor(z),yCode,alpha);
          if(broad && t>.22 && t<.96) {
            const span=Math.min(wide,Math.ceil(wide*3.2*t*(1.-t)));
            for(let k=1;k<=span;k++) {
              put(Math.floor(x-s*k),Math.floor(z+c*k),yCode,alpha);
              put(Math.floor(x+s*k),Math.floor(z-c*k),yCode,alpha);
            }
          }
        }
      }
    }
    function update(x,z,layers,jump) {
      const y=terrain.height(x,z);
      const qx=x-y*ux,qz=z-y*uz;
      const step=Math.hypot(eyeX-x,eyeZ-z);
      eyeX=x;eyeZ=z;
      if(jump || cursor>=queue.length) {
        if(!jump && (lastX-qx)**2+(lastZ-qz)**2<.44) return;
        lastX=qx;lastZ=qz;
        startMap(qx,qz,y,jump);
        queue.length=0; cursor=0;
        for(const layer of layers) {
          if(layer.kind!=='BLADE' && layer.kind!=='LEAF') continue;
          const broad=layer.kind==='LEAF';
          for(const cell of layer.cells.values()) {
            if(!cell.total) continue;
            const b=cell.shadow;
            const x0=(b[0]-pendingOrigin.x)*ppm+n*.5;
            const x1=(b[1]-pendingOrigin.x)*ppm+n*.5;
            const z0=(b[2]-pendingOrigin.z)*ppm+n*.5;
            const z1=(b[3]-pendingOrigin.z)*ppm+n*.5;
            if(x0>=n||x1<0||z0>=n||z1<0) continue;
            if(x0>=xMin && x1<xMax && z0>=zMin && z1<zMax) continue;
            const stride=broad?768:3700;
            for(let first=0;first<cell.total;first+=stride) {
              queue.push({cell,broad,first:first*16,tx:cell.tx,tz:cell.tz,
                count:Math.min(cell.total,first+stride)*16});
            }
          }
        }
      }
      // Build into a second buffer in small batches while walking. Consumers
      // see only complete fields, never a half-replaced swath of shadows.
      const lag=(lastX-qx)**2+(lastZ-qz)**2;
      let budget=jump||lag>1.44?Infinity:Math.max(low?2:3,Math.ceil(queue.length*step/.79));
      while(cursor<queue.length && budget-->0) {
        const job=queue[cursor++];
        if(job.tx===job.cell.tx && job.tz===job.cell.tz)
          raster(job.cell,job.broad,job.first,job.count);
      }
      if(cursor>=queue.length) {
        const old=texture.image.data;
        texture.image.data=pixels; pixels=old;
        origin.copy(pendingOrigin); texture.needsUpdate=true;
      }
    }
    return {map,update};
  }

  const detailDistance = /* glsl */ `
#ifdef EXTENDED_GRASS_DETAIL
  #define DETAIL_DISTANCE(d) ((d)*.5)
#else
  #define DETAIL_DISTANCE(d) (d)
#endif
`;

  const vertexSource = /* glsl */ `${detailDistance}
#include <common>
#include <packing>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
  uniform sampler2D directionalShadowMap[NUM_DIR_LIGHT_SHADOWS];
#endif
uniform float uTime;
uniform vec3 uSun;
uniform vec4 uRange;
uniform sampler2D uGrade;
uniform vec2 uGradeOrigin;
uniform sampler2D uCanopy;
uniform vec3 uCanopyOrigin;
uniform float uCanopySpan;
#ifdef CLOUD_VEIL
  uniform sampler2D uClouds;
#elif defined(CLOUD_FRAGMENT)
  varying vec2 vWeather;
#endif
// xyz root + shoot length. azimuth, maximum width & bend. tint + phase.
// site records the ambient shadow, density, and two species-specific values.
attribute vec4 aRoot, aForm, aTint, aSite;
#ifdef RIBBON_MORPH
  attribute vec3 aCollapse;
#endif
#if defined(RIBBON_MORPH) || defined(CULM_MORPH)
  uniform vec2 uFocus;
#endif
varying vec3 vColour;
varying vec2 vUV;
#if defined(LEAF) || defined(BLADE) || defined(CLOVER) || defined(THATCH) || defined(FORB)
varying vec2 vHabit;
#endif
varying float vDistance;
#if defined(BLADE) || defined(ARCH) || defined(LEAF) || defined(FORB) || defined(SWARD)
varying float vWoodOlive;
#endif
#if defined(SWARD) && !defined(DISTANT_STEMS)
varying float vStandHandoff;
#endif
#ifdef BLADE
// Signed lighting of the two faces of a V-shaped grass blade.
varying float vFoldLight;
#endif
#ifdef SPIKE
varying vec3 vSpikePoint;
#endif

float sunlight(vec3 p) {
  float shade=1.0;
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    vec4 projected=directionalShadowMatrix[0]*vec4(p+uSun*.019,1.0);
    vec3 q=projected.xyz/projected.w;
    float edge=max(abs(q.x-.5),abs(q.y-.5));
    if(edge<.5 && q.z<1.) {
      float limit=q.z+directionalLightShadows[0].shadowBias;
      vec2 texel=0.37/directionalLightShadows[0].shadowMapSize;
      float left=unpackRGBAToDepth(texture2D(directionalShadowMap[0],q.xy-texel));
      float right=unpackRGBAToDepth(texture2D(directionalShadowMap[0],q.xy+texel));
      float light=.5*(step(limit,left)+step(limit,right));
      shade=mix(light,1.,smoothstep(.42,.50,edge));
    }
  #endif
  return shade;
}
float cloudCover(vec2 p) {
  #ifdef CLOUD_VEIL
    return texture2D(uClouds,(p-vec2(5.2,1.77)*uTime)/9600.0).r;
  #else
    return 0.1;
  #endif
}
void main() {
  vec3 root=aRoot.xyz;
  vec3 eye=cameraPosition-root;
  float d=length(eye.xz);
  vDistance=d;
  vColour=vec3(0.);
  vUV=vec2(0.);
  #if defined(LEAF) || defined(BLADE) || defined(CLOVER) || defined(THATCH) || defined(FORB)
    vHabit=vec2(aTint.w,aSite.w);
  #endif
  float phase=aTint.w;
  float distanceJitter=d*(.945+.11*phase);
  #ifdef SWARD
    distanceJitter*=.95+.10*fract(17.37*phase);
  #endif
  float gate=1.0-smoothstep(uRange.x,uRange.y,distanceJitter);
  #if defined(SWARD) && !defined(DISTANT_STEMS)
    // Retain a continuous rooted understory while the individual blades
    // resolve over it. Only soften the cutout edges nearby; do not lower
    // the stand or remove it when the eye passes over its world position.
    vStandHandoff=mix(.84,1.,smoothstep(uRange.z,uRange.w,distanceJitter));
  #elif defined(SWARD)
    gate*=smoothstep(uRange.z,uRange.w,distanceJitter);
  #endif
  // The crossing flag leaves are physical geometry, not an impostor;
  // keep their basal coverage through the close view too.
  // Software and mobile GPUs should not pay for wind and lighting behind them.
  vec3 baseView=(viewMatrix*vec4(root,1.0)).xyz;
  vec2 slope=vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
  vec2 clip=baseView.xy*slope+baseView.z*projectionMatrix[2].xy;
  #ifdef SWARD
    const float extent=1.86;
  #else
    const float extent=1.43;
  #endif
  vec2 cut=abs(clip)-extent*abs(slope)+baseView.z-extent;
  if (gate<.006 || max(cut.x,cut.y)>0.) {
    gl_Position=vec4(0.,0.,2.,1.);
    return;
  }
  vec3 samplePoint=position;
  #ifdef RIBBON_MORPH
    float focus=d+.095*phase;
    if(focus>=uFocus.y) samplePoint=aCollapse;
    else if(focus>uFocus.x) {
      samplePoint=mix(position,aCollapse,smoothstep(uFocus.x,uFocus.y,focus));
    }
  #endif
  vec2 p=root.xz;
  #if defined(BLADE) || defined(ARCH) || defined(LEAF) || defined(FORB) || defined(SWARD)
    vec2 verge=(p-vec2(-31.,-86.))/vec2(28.,28.);
    float edgeLight=1.-smoothstep(.19,1.,dot(verge,verge));
    vWoodOlive=edgeLight*(1.-smoothstep(.20,.75,aSite.x));
  #endif
  float gust=clamp(.5+.26*sin(dot(p,vec2(.43,.145))-1.08*uTime)
                      +.17*sin(dot(p,vec2(.15,-.074))-.48*uTime)
                      +.10*sin(dot(p,vec2(.84,.41))-1.95*uTime),0.,1.);
  float ripple=sin(dot(p,vec2(3.42,1.35))-3.55*uTime+phase*.93);
  float quiver=sin(phase*36.7+uTime*4.06+dot(p,vec2(.77,-.32)));
  float sheltered=1.-.52*aSite.x;
  vec2 breeze=vec2(.947,.322)*(.026+.109*gust*gust+.024*ripple+.014*quiver)*sheltered;
  breeze+=vec2(-.008,.021)*sin(dot(p,vec2(.23,.82))-uTime*1.54);
  // Walking no longer flattens vegetation. Retain the unpressed wind,
  // slope contact and distance handoffs, independent of movement history.
  const vec3 press=vec3(0.);
  const vec2 pressed=vec2(0.);
  float h=aRoot.w;
  vec2 dir=aForm.xy;
  vec2 side=vec2(-dir.y,dir.x);
  float t=min(1.,samplePoint.y);
  float width=aForm.z;
  float lean=aForm.w;
  vec3 pos=root;
  vec3 col=aTint.rgb;
  vec3 halfRay=normalize(eye+length(eye)*uSun+vec3(.0001));
  float highlight=0.;
  float transmission=0.;
  #if defined(BLADE) || defined(LEAF)
    float lateral=samplePoint.x;
    float q=t*t;
    float arch=t*(1.-t);
    vec2 dx=dir*lean*(.35*t+.65*q);
    float upright=t*(1.-.112*lean-.49*lean*lean*q);
    // Opposite edges of a blade twist past the midrib as it grows.
    float turn=(phase-.50)*1.56*t+(phase-.40)*.07*quiver*q;
    #ifdef BLADE
      // The soft end bows downstream; a kink in lodged stems breaks the
      // otherwise smooth curl. The youngest leaves are seldom symmetrical.
      float bend=(aSite.w-.5);
      dx+=side*(bend*.70*arch)+vec2(.105,.028)*q;
      dx+=dir*(.10+.18*aSite.z)*arch;
      upright+=.085*bend*arch-.032*aSite.z*t;
      turn+=.63*bend*q;
    #endif
    vec2 across=side*(1.-.44*turn*turn)+dir*turn;
    vec2 tangent=dir*(lean*(.35+1.30*t))+breeze*2.*t;
    float rise=1.-.112*lean-1.47*lean*lean*q;
    #ifdef BLADE
      tangent+=side*bend*.70*(1.-2.*t)+vec2(.21,.056)*t;
      tangent+=dir*(.10+.18*aSite.z)*(1.-2.*t);
      // A trodden stem lies sideways. Its lighting normal follows the
      // flattened curve, not the former position of the standing leaf.
      float resolved=1.-smoothstep(1.05,3.55,DETAIL_DISTANCE(d));
      float flatten=press.r*resolved;
      tangent=tangent*(1.-.56*flatten)+pressed*(.32+.98*t)*resolved;
      rise=(rise+resolved*(.085*bend*(1.-2.*t)-.032*aSite.z))*(1.-.83*flatten);
    #endif
    vec3 normal=normalize(cross(vec3(across.x,0.,across.y),
                                vec3(tangent.x,rise,tangent.y))+vec3(.001));
    float edge=abs(lateral);
    float softness=1.;
    #ifdef LEAF
      float asym=1.+(.5-phase)*.40*lateral;
      asym*=.77+.40*aSite.z+.12*aSite.x+.22*sin(t*9.4+phase*6.)*arch;
      dx+=side*((phase-.39)*.55*arch+.045*aSite.w*q);
      upright+=.12*arch*(aSite.z-.5)+.028*lateral*sin(phase*6.28+12.*t)*t;
      vHabit=vec2(phase,aSite.z);
      width*=asym;
      upright+=.085*arch-.055*edge*samplePoint.z;
      normal=normalize(normal+vec3(across.x,.085,across.y)*lateral*.44);
      vUV=vec2(lateral,t);
      softness=.71;
    #else
      // The more tightly rolled young sheaths have a stronger crease.
      // Reverse the brighter half when the lamina twists past the sun.
      // Subpixel blades revert continuously to their original mean light.
      float incidence=dot(normal,uSun);
      float handed=clamp(incidence*4.,-1.,1.);
      float foldDepth=(.19+.13*aSite.w)*(1.-.57*t*t);
      vFoldLight=dot(across,uSun.xz)*handed*foldDepth*resolved;
      normal=normalize(normal+vec3(across.x,0.,across.y)*lateral*.19);
      vUV=vec2(lateral,t);
    #endif
    dx+=breeze*q*softness+across*lateral*width*samplePoint.z*(.5/max(.01,h));
    dx=dx*(1.-.56*press.r)+pressed*(.32*t+.49*q);
    upright*=1.-.83*press.r;
    pos.xz+=h*dx*gate;
    pos.y+=h*upright*gate;
    // Basal occlusion, mottled reflected light and brighter translucent tips.
    float open=smoothstep(.04,.96,t);
    float facing=abs(dot(normal,uSun));
    float sideLight=.817+.328*facing;
    float eyeLight=clamp(dot(normal,halfRay),-1.,1.);
    float shiny=pow(abs(eyeLight),17.);
    float shadeMid=mix(.514,1.051,open);
    col*=shadeMid*sideLight;
    col*=mix(vec3(.82,.93,.91),vec3(1.,1.,.98),t);
    col+=vec3(.032,.024,.004)*t*t;
    // Waxy blades catch a broad sky reflection. Needle-sized white
    // glints would blink at grazing angles and are absent from the photos.
    highlight=(.013+.113*shiny)*open;
    float against=max(0.,dot(normalize(-eye),uSun));
    transmission=.087*open*against*against*against*(.41+.59*facing);
  #elif defined(ARCH)
    // An individually lit old blade above an interlocked tuft. Its arc
    // rises at the sheath, then bends across the upper meadow in a shallow
    // arc. The density is small enough to keep it real geometry
    // across the handover to the distant stands.
    float q=t*t;
    float arch=t*(1.-t);
    vec2 across=side*(1.-.22*q)+dir*(aSite.w-.5)*.81*t;
    float hinge=(aSite.w-.51)*.47;
    float roll=1.-.65*abs(hinge)*t;
    float widthAt=width*samplePoint.z*roll;
    vec2 path=dir*lean*(.27*t+.79*q)+side*(hinge*arch)+breeze*q;
    float crest=t*(2.14-(1.26+.54*aSite.z)*t)+hinge*.16*arch;
    path=path*(1.-.56*press.r)+pressed*(.32*t+.49*q);
    pos.xz+=gate*(h*path+across*widthAt*.5*samplePoint.x);
    pos.y+=gate*h*crest*(1.-.83*press.r);
    vec2 course=dir*lean*(.27+1.58*t)+side*hinge*(1.-2.*t)+breeze*2.*t;
    course=course*(1.-.56*press.r)+pressed*(.32+.98*t);
    float dy=(2.14-(2.52+1.08*aSite.z)*t+hinge*.16*(1.-2.*t))*(1.-.83*press.r);
    vec3 n=normalize(cross(vec3(across.x,0.,across.y),vec3(course.x,dy,course.y))+vec3(.0001));
    float face=abs(dot(n,uSun));
    float sideLit=dot(across,uSun.xz)*clamp(dot(n,uSun)*3.1,-1.,1.);
    float open=smoothstep(.03,.86,t);
    col*=(.48+.65*open)*(.68+.56*face+sideLit*samplePoint.x*.17);
    col+=vec3(.027,.024,.009)*q;
    highlight=(.007+.083*pow(abs(dot(n,halfRay)),16.))*open;
    transmission=.037*open*pow(max(0.,dot(normalize(-eye),uSun)),3.);
    vUV=vec2(samplePoint.x,t);
  #elif defined(FORB)
    bool blade=samplePoint.y>1.5;
    float mark=blade?floor(samplePoint.y)-2.:0.;
    float along=fract(samplePoint.y)*2.;
    if(blade) t=.24+.22*floor(mark*.5);
    float base=t*t;
    vec2 stemDir=dir*lean+breeze*1.23;
    pos.xz+=gate*h*(stemDir*base*(1.-press.r)+.83*pressed*t);
    pos.y+=gate*h*t*(1.-.26*lean*lean*base)*(1.-.81*press.r);
    vHabit=vec2(phase,aSite.z);
    if(!blade) {
      vec2 facing=normalize(eye.xz+vec2(.0001));
      pos.xz+=gate*vec2(-facing.y,facing.x)*samplePoint.x*samplePoint.z*.00207;
      col*=.52+.42*t;
      vUV=vec2(0.,-.1);
    } else {
      float pairAngle=floor(mark*.5)*1.58+mod(mark,2.)*3.0+.71*phase;
      vec2 axis=dir*cos(pairAngle)+side*sin(pairAngle);
      vec2 across=vec2(-axis.y,axis.x);
      float sideCoord=samplePoint.x;
      float w=samplePoint.z;
      float size=width*(1.15-.072*mark);
      float bend=along*along;
      float breadth=sideCoord*w*(.094+.10*aSite.z);
      pos.xz+=size*gate*(axis*(.61*along+.39*bend)+across*breadth+
                          .73*breeze*bend);
      float arch=(.68+.72*aSite.w)*along-(.81-.059*mark)*bend;
      arch+=.069*sideCoord*w*sin(phase*6.+7.2*along+mark);
      pos.y+=size*gate*arch*(1.-.80*press.r);
      vUV=vec2(sideCoord,along);
      float face=.52+.35*dot(axis,uSun.xz)+.18*sideCoord;
      col*=.61+.28*t+.19*along+.27*face;
      float gloss=pow(max(0.,face),8.);
      highlight=.011+.16*gloss;
      transmission=.034*along;
    }
  #elif defined(SPIKE)
    bool plumed=samplePoint.y>=1.5 && samplePoint.y<3.5;
    bool leaf=samplePoint.y>=3.5;
    float along=plumed ? samplePoint.y-2. : fract(samplePoint.y)*2.;
    float level=leaf?floor(samplePoint.y)-4.:0.;
    const float neck=.81;
    if(plumed)t=neck+.19*along;
    if(leaf)t=.22+.19*level;
    float q=t*t;
    vec2 shift=(dir*lean+breeze*1.27)*q+side*.065*(phase-.5)*t;
    float bend=(1.-.32*lean*lean*q);
    pos.xz+=gate*h*(shift*(1.-.70*press.r)+.72*pressed*t);
    pos.y+=gate*h*t*bend*(1.-.82*press.r);
    float ripe=aSite.z;
    if(plumed) {
      vec2 normal=dir*samplePoint.x+side*samplePoint.z;
      float radius=width*(.79+.29*ripe);
      pos.xz+=gate*(normal*radius+dir*(along*along*h*.037));
      float sideLight=.80+.22*dot(normal,uSun.xz)+.12*along;
      col*=sideLight;
      highlight=(.010+.019*max(0.,dot(normal,halfRay.xz)))*along;
      vUV=vec2(samplePoint.x+.29*phase,2.+along);
    } else if(leaf) {
      float angle=2.39996*level+1.6*aSite.w;
      vec2 axis=dir*cos(angle)+side*sin(angle),crosswise=vec2(-axis.y,axis.x);
      float reach=h*(.36-.050*level), rim=samplePoint.x;
      float arch=along*(.70+.18*level)-along*along*(.91+.22*phase);
      pos.xz+=gate*reach*(axis*along+crosswise*rim*(.116+.067*ripe)+.60*breeze*along*along);
      pos.y+=gate*reach*(arch-.072*abs(rim)+rim*(aSite.w-.5)*.11)*(1.-.8*press.r);
      col=mix(vec3(.258,.365,.122),vec3(.399,.351,.163),ripe*(.43+.4*phase));
      col*=.81+.24*along+.15*dot(axis,uSun.xz)+.10*rim;
      vUV=vec2(rim,along);
    } else {
      vec2 facing=normalize(eye.xz+vec2(.0001));
      pos.xz+=gate*vec2(-facing.y,facing.x)*samplePoint.x*samplePoint.z*.0032;
      col=mix(vec3(.204,.304,.085),vec3(.461,.431,.198),ripe*(.43+.50*t));
      vUV=vec2(0.,-1.);
    }
  #elif defined(THATCH)
    float arch=4.*t*(1.-t);
    vec2 spread=dir*h*t+side*(aSite.w*arch+samplePoint.x*width*samplePoint.z*.5);
    spread+=.022*breeze*t;
    pos.xz+=spread*gate;
    pos.y+=gate*(lean*t+aSite.z*arch+.003*samplePoint.x*arch);
    vUV=vec2(samplePoint.x,t);
    col*=.84+.23*arch+.053*samplePoint.x;
  #elif defined(CLOVER)
    vec2 facing=normalize(eye.xz+vec2(.0001));
    float stemScale=1.-.78*press.r;
    pos.xz+=h*gate*((dir*lean+breeze*.47)*t+pressed*.51*t);
    pos.y+=gate*h*t*(1.-.39*lean*lean*t)*stemScale;
    if(samplePoint.y<1.5) {
      pos.xz+=vec2(-facing.y,facing.x)*samplePoint.x*samplePoint.z*.00113*gate;
      col*=.61+.28*t;
      vUV=vec2(0.,-1.);
    } else {
      float mark=samplePoint.y-2.;
      vec2 turn=mark<.5 ? vec2(1.,0.):vec2(-.5,mark<1.5?.8660254:-.8660254);
      vec2 axial=turn.x*dir+turn.y*side;
      vec2 lateral=vec2(-axial.y,axial.x);
      float along=samplePoint.z;
      float crosswise=samplePoint.x;
      float lift=.14+.36*aSite.z+.19*turn.x+.13*phase;
      float size=width*gate*(1.+.11*turn.y);
      pos.xz+=size*(axial*along+lateral*crosswise);
      pos.y+=size*(lift*along-.16*along*along+.39*abs(crosswise)
                    +crosswise*(aSite.w-.5)*.49)*stemScale;
      col*=.89+.15*dot(axial,uSun.xz)+.21*along+.11*crosswise;
      vUV=vec2(crosswise,along);
    }
  #elif defined(SWARD)
    float sideFactor=samplePoint.x*.5;
    float tip=t*t;
    float lodging=col.b;
    col.b=col.r-.03*col.g;
    #ifdef DISTANT_STEMS
      // At walking distances the gaps between whole tufts still read as
      // dark, even when individual stems are subpixel. Keep the mean
      // illumination of the hillside and fade this before the last cards.
      float grouped=smoothstep(24.,42.,d)*smoothstep(.055,.56,gate);
      float illum=aTint.g-1.;
      // Gaps between clumps are cooled and shadowed more than the sunlit
      // blades brighten; pasture in the distance should not sparkle.
      // Adjacent cards share the broader patch lighting; per-card
      // variation is weaker so individual billboards do not flash yellow.
      float sunpatch=.77*min(0.,illum)+.28*max(0.,illum)+.035*dot(dir,uSun.xz)
                    +.34*(aSite.y-.97);
      col+=vec3(.985,1.,.959)*sunpatch*grouped;
    #endif
    vec2 swept=vec2(cos(aSite.w),sin(aSite.w));
    float splay=(fract(24.67*phase)-.5)*.77*h;
    // The top half bows across the wind as a single stand, while the
    // width stays anchored to the slope even when its height fades.
    vec2 xz=dir*sideFactor*width+side*splay*t;
    xz+=dir*((phase-.44)*.71*tip*h);
    xz+=h*swept*(.057+.63*lodging)*(.35*t+.65*tip);
    xz+=h*(breeze*tip+.71*pressed*t);
    pos.xz+=xz*(.28+.72*gate);
    pos.y+=t*h*(1.-.75*press.r)*gate+lean*sideFactor*(.28+.72*gate);
    #ifdef DISTANT_STEMS
      float crest=(1.-abs(samplePoint.x))*(fract(13.612*phase)-.49)*.53;
      pos.y+=t*h*((phase-.5)*.73*samplePoint.x+crest)*gate;
    #else
      float crest=(1.-abs(samplePoint.x))*(fract(13.612*phase)-.38)*.33;
      pos.y+=t*h*((phase-.5)*.51*samplePoint.x+crest)*gate;
    #endif
    float value=aSite.z;
    vec2 panel=vec2(mod(value,4.),3.-floor(value*.25));
    vUV=(panel+vec2(sideFactor+.5,t)*.986+.007)*.25;
    col*=.979+.054*gust+.021*ripple;
    col*=.992+.142*(aSite.y-.91);
    col*=1.+.42*samplePoint.x*(phase-.5)*t+.19*crest;
  #else
    // A ribbon stem, with a folded ear of grass or a real cupped blossom.
    bool flag=samplePoint.y>=20.;
    bool head=samplePoint.y>1.5 && !flag;
    bool upper=samplePoint.y>=21.;
    if(flag) t=upper?.72:.39;
    #ifdef EAR
      vec3 offset=vec3(0.);
      #ifdef CULM_MORPH
        float merged=smoothstep(uFocus.x,uFocus.y,d+.079*phase);
      #else
        const float merged=1.;
      #endif
      if(head) {
        float race=aSite.z;
        float spread=smoothstep(.22,.85,race);
        float node=fract(samplePoint.y)*(16./12.);
        float part=floor(samplePoint.y)-2.;
        float taper=1.-.81*abs(2.*node-1.);
        float lengthwise=.80+.33*node;
        vec2 axis=dir*samplePoint.x+side*samplePoint.z;
        vec2 right=vec2(-axis.y,axis.x);
        t=mix(.829,.685,spread)+node*mix(.156,.30,spread);
        float reach=width*(.31+1.62*spread)*taper;
        float spike=(.014+.015*phase+.009*spread)*lengthwise;
        float lateral=0.,rise=0.,radial=0.;
        float rim=.0;
        if(part<1.5) {
          lateral=(part-.5)*.00120;
        } else {
          float fall=smoothstep(.66,.95,race)*taper;
          radial=reach*.57;
          rise=spike*.225+reach*(.42-.26*fall);
          lateral=(part-2.5)*.00116;
          if(part>3.5) {
            radial+=reach*.275+spike*.25*fall;
            rise+=spike*(.41-.33*fall);
            lateral=(part-4.5)*(.00296+.0022*(1.-spread));
            rim=part<4.5?-.14:.11;
            if(part>5.5) {
              radial+=spike*.079;
              lateral=0.;
              rim=.17;
              if(part>6.5) {
                radial+=reach*.20+spike*.38*fall;
                rise+=spike*(.36-.61*fall);
                lateral=-.00049;
                rim=.074;
                if(part>7.5) {
                  radial+=spike*.14;
                  rise+=spike*(.55-.48*fall);
                  lateral=.00018;
                  rim=.195;
                }
              }
            }
          }
        }
        // A pedicel is a real branching spray close to the eye. Collapse
        // all of its whiskers on four common points before switching indices,
        // without changing the angle, length, node location or motion.
        if(merged>0.) {
          float fall=smoothstep(.66,.95,race)*taper;
          vec4 target=vec4(0.,0.,0.,-.13);
          if(part>1.5) {
            if(part<5.5) {
              float edge=2.*mod(part,2.)-1.;
              target=vec4(reach*.71+spike*.17*fall,
                          spike*(.42-.26*fall)+reach*(.42-.26*fall),
                          edge*(.00185+.00112*(1.-spread)),.067*edge);
            } else {
              target=vec4(reach*.87+spike*(.23+.40*fall),
                          spike*(1.21-.92*fall)+reach*(.42-.26*fall),0.,.11);
            }
          }
          vec4 nodeForm=merged>=1.?target:mix(vec4(radial,rise,lateral,rim),target,merged);
          radial=nodeForm.x;rise=nodeForm.y;lateral=nodeForm.z;rim=nodeForm.w;
        }
        // Once the individual husks are fraction-of-a-pixel highlights,
        // trade their brightness for coverage. A breeze then moves an ear
        // rather than blinking a handful of bright sub-pixel grains.
        float fine=smoothstep(2.12,10.,DETAIL_DISTANCE(d));
        offset.xz=axis*radial+right*lateral*(1.+.87*fine);
        offset.y=rise;
        col*=.83+.18*node+rim;
        // Distant green ears quieten into the canopy; straw-coloured
        // seedheads remain visibly warm in coherent patches.
        float ripe=smoothstep(.43,.62,aTint.r);
        col=mix(col,mix(vec3(.29,.348,.12),vec3(.56,.52,.225),ripe),.54*fine);
        highlight=(.013+.035*max(0.,samplePoint.z))*(1.-.72*fine);
      }
    #endif
    vec2 facing=normalize(eye.xz+vec2(.0001));
    float tall=t*(1.-.29*lean*lean*t*t);
    pos.xz+=gate*h*((dir*lean+1.38*breeze)*t*t*(1.-press.r)+.80*pressed*t);
    pos.y+=gate*h*tall*(1.-.82*press.r);
    if(flag) {
      float u=fract(samplePoint.y)*2.;
      vec2 axis=upper?-.894*dir+.448*side:.896*dir+.444*side;
      vec2 right=vec2(-axis.y,axis.x);
      float flared=u*u;
      #ifdef EAR
        float span=h*(upper?.225:.34)*(1.-merged);
        float w=(.004+.003*phase)*(1.-merged);
      #else
        float span=h*(upper?.17:.22);
        float w=.008+.006*phase;
      #endif
      pos.xz+=gate*(axis*span*(.54*u+.46*flared)+right*samplePoint.x*w+breeze*span*flared);
      pos.y+=gate*span*(.95*u-.78*flared-.07*abs(samplePoint.x))*(1.-.74*press.r);
      col=vec3(.247,.369,.109)*(.74+.43*u+.18*samplePoint.x);
      highlight=.024*u;
    } else if(!head) {
      #ifdef BLOOM
        float stem=max(.00236*samplePoint.z,.00039*d);
      #else
        float stem=max(.00171*samplePoint.z,.000242*d);
      #endif
      pos.xz+=gate*vec2(-facing.y,facing.x)*samplePoint.x*stem;
      col=vec3(.263,.371,.114)*(.51+.54*t)*(.81+.37*phase);
      col*=1.+.113*samplePoint.x;
    } else {
      #ifdef EAR
        pos+=gate*offset;
      #else
        bool sepal=samplePoint.y>=4.;
        float relief=samplePoint.y-(sepal?4.:2.);
        float nod=.46*aSite.w+.035*quiver;
        float up=sqrt(clamp(1.-nod*nod,0.,1.));
        float r=.79*width*gate*(1.+.88*smoothstep(3.9,10.4,d)+.41*smoothstep(12.,22.,d));
        vec2 face=samplePoint.xz;
        float aperture=dot(face,vec2(2.*phase-1.,2.*fract(19.73*phase)-1.));
        face*=1.+.083*aperture;
        float crown=relief*(1.09+.22*aSite.z+.13*phase);
        pos.xz+=r*(dir*(face.x*up+nod*crown)+side*face.y);
        pos.y+=r*(crown*up-face.x*nod);
        vec3 n=normalize(vec3(dir.x*(face.x*up+nod*(relief-.46))+side.x*face.y,
                             (relief-.46)*up-face.x*nod,
                             dir.y*(face.x*up+nod*(relief-.46))+side.y*face.y)+vec3(.001));
        float direct=max(0.,dot(n,uSun)),sky=max(0.,n.y);
        col*=.77+.22*direct+.21*sky+.11*relief;
        if(sepal)col=vec3(.375,.441,.186)*(.75+.25*direct);
        vUV=vec2(face.x, sepal?0.:1.+.75*relief);
        highlight=sepal?.006:.025*sky;
      #endif
    }
  #endif
  #ifndef THATCH
    float follow=press.r;
    #if defined(BLADE) || defined(LEAF)
      follow=max(follow,smoothstep(.94,1.198,lean)*smoothstep(.34,.97,t));
    #endif
    if(follow>.004 && d<6.) {
      vec2 grade=texture2D(uGrade,(p-uGradeOrigin+vec2(1.))/32.).rg*2.-1.;
      #ifdef SWARD
        pos.y+=dot(grade,h*.71*pressed*t)*gate;
      #else
        float rest=.012+.014*press.r;
        float contact=dot(grade,pos.xz-root.xz)+rest*t*gate;
        pos.y+=follow*contact*(1.-smoothstep(4.45,6.,d));
      #endif
    }
  #endif
  #if !defined(SWARD)
    if(d<uCanopySpan*.65) {
      vec2 uv=(pos.xz-pos.y*uSun.xz/uSun.y-uCanopyOrigin.xz)/uCanopySpan;
      // Feather around the continuously moving eye, never around a snapped
      // texture centre. A rolling cache refresh must not cast a moving band.
      float lim=1.-smoothstep(.19,.328,length(pos.xz-cameraPosition.xz)/uCanopySpan);
      lim*=1.-smoothstep(.455,.495,max(abs(uv.x),abs(uv.y)));
      vec4 mask=texture2D(uCanopy,uv+.5);
      float yData=(mask.g+mask.b/256.)*(255./256.)/max(.001,mask.a);
      float above=uCanopyOrigin.y+16.*(yData-.5)-pos.y;
      float blocked=mask.r*smoothstep(.018,.105,above)*lim;
      float canopy=blocked*(1.-.72*press.r);
      col*=1.-.54*canopy;
      #ifdef BLADE
        // A covering leaf also intercepts the direct sun on the waxy
        // surface. Keep ambient light instead of blackening its shadow.
        float intercept=canopy*resolved;
        highlight*=1.-.82*intercept;
        transmission*=1.-.68*intercept;
        vFoldLight*=1.-.75*intercept;
      #endif
    }
  #endif
  float sun=sunlight(pos);
  #ifdef BLADE
    vFoldLight*=.22+.78*sun;
  #endif
  #ifdef CLOUD_FRAGMENT
    vWeather=(p-vec2(5.2,1.77)*uTime)/9600.;
  #else
    float veil=cloudCover(p);
  #endif
  col*=aSite.y;
  #ifdef BLOOM
    if(head&&samplePoint.y<4.) {
      // Resolve the outer florets and stem shadows into a matte pale head
      // at a few metres; don't switch to a different gold blossom at range.
      vec3 buttercup=mix(vec3(.936,.870,.485),vec3(.978,.924,.558),aSite.z);
      float gaze=smoothstep(2.10,5.25,d)*(1.-smoothstep(12.,22.,d));
      col=mix(col,buttercup*mix(.86,1.,aSite.y),gaze*.37);
    }
  #endif
  col+=sun*highlight*vec3(1.,.981,.79)+transmission*vec3(1.,.85,.26);
  col*=mix(vec3(.51,.58,.67),vec3(1.),sun);
  col*=1.-.22*aSite.x;
  #ifndef CLOUD_FRAGMENT
    col*=sqrt(max(.08,1.02-.18*veil));
  #endif
  col*=1.-.085*press.r;
  vColour=col;
  #ifdef SPIKE
    vSpikePoint=pos;
  #endif
  gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
  #include <logdepthbuf_vertex>
}`;

  const fragmentSource = /* glsl */ `${detailDistance}
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vColour;
varying vec2 vUV;
#if defined(LEAF) || defined(BLADE) || defined(CLOVER) || defined(THATCH) || defined(FORB)
varying vec2 vHabit;
#endif
varying float vDistance;
#if defined(BLADE) || defined(ARCH) || defined(LEAF) || defined(FORB) || defined(SWARD)
varying float vWoodOlive;
#endif
#if defined(SWARD) && !defined(DISTANT_STEMS)
varying float vStandHandoff;
#endif
#ifdef BLADE
// Signed lighting of the two faces of a V-shaped grass blade.
varying float vFoldLight;
#endif
#ifdef SPIKE
uniform vec3 uSun;
varying vec3 vSpikePoint;
#endif
#ifdef SWARD
  uniform sampler2D uLeaves;
#endif
#if defined(LEAF) || defined(BLADE) || defined(CLOVER) || defined(THATCH) || defined(FORB)
uniform sampler2D uCuticle;
#endif
#ifdef CLOUD_FRAGMENT
  varying vec2 vWeather;
  uniform sampler2D uClouds;
#endif
void main() {
  vec3 c=vColour;
  #ifdef CLOUD_FRAGMENT
    c*=sqrt(max(.08,1.02-.18*texture2D(uClouds,vWeather).r));
  #endif
  float covered=1.;
  #ifdef SWARD
    #ifdef DISTANT_STEMS
      vec4 s=texture2D(uLeaves,vUV,.32);
    #else
      vec4 s=texture2D(uLeaves,vUV,.04+.24*smoothstep(9.,24.,DETAIL_DISTANCE(vDistance)));
    #endif
    #ifdef SOFT_COVERAGE
      #ifndef DISTANT_STEMS
        float erosion=.50*(1.-vStandHandoff);
        if(s.a<.056+erosion) discard;
        covered=smoothstep(.065+erosion,max(.82,.09+erosion),s.a);
      #else
        if(s.a<.056) discard;
        covered=smoothstep(.065,.82,s.a);
      #endif
    #else
      float cutoff=mix(.43,.29,smoothstep(3.,49.,vDistance));
      #ifndef DISTANT_STEMS
        cutoff+=.38*(1.-vStandHandoff);
      #endif
      if(s.a<cutoff) discard;
    #endif
    c*=s.rgb/max(.001,s.a);
    #ifndef DISTANT_STEMS
      // The lit crests persist when the foreground ribbon layer fades;
      // replace its missing basal shade inside the overlapping tuft bed.
      // No new shadow lookup, and no dark band at the far handover.
      float base=1.-smoothstep(.07,.89,fract(vUV.y*4.));
      #ifdef EXTENDED_GRASS_DETAIL
        float handoff=smoothstep(5.5,11.8,DETAIL_DISTANCE(vDistance))*(1.-smoothstep(28.,43.,vDistance));
      #else
        float handoff=smoothstep(5.5,11.8,vDistance)*(1.-smoothstep(20.,32.,vDistance));
      #endif
      c-=vec3(.034,.028,.030)*handoff*(.62+.38*base);
    #endif
    float distanceLift=smoothstep(14.,55.,vDistance);
    c=mix(c,c*.76+vec3(.111,.140,.038),distanceLift);
    float density=1.-smoothstep(10.,30.,vDistance);
    c-=vec3(.038,.042,.006)*density;
    c-=vec3(.009,.004,.009)*(1.-distanceLift);
    // Interlocking green leaves catch a little cool hemispheric daylight
    // at their edges even where direct sun does not reach the base.
    float cup=(1.-smoothstep(20.,46.,vDistance))*(1.-.52*smoothstep(.22,.62,c.g));
    c+=vec3(.006,.009,.007)*cup;
    c+=vec3(.009,.007,.004);
    c-=vec3(.010,.018,.002)*smoothstep(5.,11.,vDistance);
    c+=(c-vec3(.26,.35,.093))*.111*(1.-smoothstep(8.,17.,vDistance));
  #elif defined(LEAF) || defined(FORB)
    // Slender centre vein, angled secondary veins and a puckered outer edge.
    float u=abs(vUV.x),v=vUV.y;
    float family=vHabit.y;
    float phase=vHabit.x;
    float curl=sin(21.*v+phase*6.5)+.5*sin(46.*v+3.1*phase);
    float teeth=abs(fract(v*(9.+9.*family)+phase)-.5);
    float border=(.024+.076*family)*(.6*teeth+.38+.25*curl);
    if(u>1.-border) discard;
    float vein=1.-smoothstep(.017,.068,u);
    float ridges=abs(fract(v*(6.3+4.*family)-u*.64+.49*v*v-.28*u*u+phase*.57)-.5);
    float fine=(1.-smoothstep(.018,.093,ridges))*(1.-u);
    float details=1.-smoothstep(1.3,4.7,vDistance);
    float fascia=sin(v*76.-u*9.+phase*17.)*sin(u*37.+v*64.);
    float fleck=.5+.5*sin(u*22.+phase*16.+3.*curl)*sin(v*39.+phase*17.);
    c*=1.+.069*vein+(.128*vein+.094*fine+.036*fascia+.116*(fleck-.5))*details;
    c+=vec3(.025,.011,.003)*smoothstep(.72,.98,u);
    c+=vec3(.023,.016,.005)*vein;
  #elif defined(CLOVER)
    if(vUV.y>.0) {
      float u=abs(vUV.x),v=vUV.y;
      float chevron=1.-smoothstep(.007,.112,abs(v-.68+u*.36));
      float fine=1.-smoothstep(.006,.026,u);
      c*=1.+.093*fine;
      c+=vec3(.078,.082,.054)*chevron*(.25+.75*vHabit.x);
    }
  #elif defined(BLADE)
    float transverse=abs(vUV.x);
    float ridge=1.-smoothstep(.04,.186,transverse);
    float fold=(.97+.045*transverse+.043*ridge);
    // A soft crease through the middle, not a painted bright strip on
    // the same side of every leaf. No new texture read or geometry.
    fold+=vFoldLight*clamp(3.2*vUV.x,-1.,1.);
    c*=fold;
    if(DETAIL_DISTANCE(vDistance)<3.) {
      float amber=smoothstep(.71,.96,vHabit.x)*smoothstep(.65,.97,vUV.y);
      // Fade the tinge of a dry tip before skipping its fine detail.
      c+=vec3(.093,.042,.016)*amber*(1.-smoothstep(1.68,3.,DETAIL_DISTANCE(vDistance)));
    }
  #elif defined(SPIKE)
    if(vUV.y>1.5 && DETAIL_DISTANCE(vDistance)<6.2) {
      // Fine achromatic relief follows the actual geometry's light-facing
      // slopes; there is no painted-on change of pigment at the LOD border.
      #if __VERSION__ >= 300 || defined(GL_OES_standard_derivatives)
        vec3 n=cross(dFdx(vSpikePoint),dFdy(vSpikePoint));
        float facing=abs(dot(n,uSun))*inversesqrt(max(1.e-19,dot(n,n)));
        c*=1.+.31*(facing-.44)*(1.-smoothstep(3.,7.,vDistance));
      #endif
      float glumes=.72*sin((vUV.y-2.)*64.+3.7*vUV.x)+.28*sin((vUV.y-2.)*113.-8.1*vUV.x);
      c*=1.+mix(.024,.061,smoothstep(3.,7.,vDistance))
         *glumes*(1.-smoothstep(2.6,6.2,DETAIL_DISTANCE(vDistance)));
    } else if(vUV.y>=0. && vUV.y<=1.) {
      c+=vec3(.029,.031,.011)*(1.-smoothstep(.0,.13,abs(vUV.x)))*(1.-smoothstep(3.,7.,DETAIL_DISTANCE(vDistance)));
    }
  #elif defined(BLOOM)
    if(vDistance<5.2&&vUV.y>1.015) {
      // Very small flute-like creases between florets, only when resolved.
      float ridges=sin(21.*vUV.x+17.*vUV.y)*sin(20.*vUV.y-4.*vUV.x);
      float detail=1.-smoothstep(1.5,5.2,vDistance);
      c*=1.+.053*detail*ridges;
      if(vDistance<3.6) {
        // Paired dark fold and lit shoulder on the existing corolla.
        // Taper both at the rim and into the center; no silhouette, opacity
        // or pigment change, and the distant flower keeps its old shading.
        float petal=clamp((vUV.y-1.)/.75,0.,1.);
        float sweep=14.5*vUV.x+4.4*petal*petal+.44*sin(9.7*petal+3.1*vUV.x);
        float fold=smoothstep(.48,.965,cos(sweep));
        float lip=smoothstep(.48,.965,cos(sweep-.69));
        float surface=smoothstep(.06,.24,petal)*(1.-.56*smoothstep(.68,.99,petal));
        float fibre=sin(38.*vUV.x+31.*petal)*sin(39.*petal-12.*vUV.x);
        float relief=(1.-smoothstep(.87,3.6,vDistance))*surface
                     *(.090*(lip-fold)+.012*fibre*(1.-smoothstep(.72,1.8,vDistance)));
        float room=1./max(.01,max(c.r,max(c.g,c.b)))-1.;
        c*=1.+min(relief,max(0.,room));
      }
    }
  #endif
  #if defined(LEAF) || defined(BLADE) || defined(CLOVER) || defined(THATCH) || defined(FORB)
    if(DETAIL_DISTANCE(vDistance)<5.4) {
      vec2 local=vec2(.27*vUV.x,.92*vUV.y)+vHabit;
      vec3 tissue=texture2D(uCuticle,local).rgb;
      float detail=1.-smoothstep(1.0,5.4,DETAIL_DISTANCE(vDistance));
      #if defined(LEAF) || defined(FORB)
        float structure=.16*(tissue.r-.5)+.64*(tissue.g-.5);
      #else
        float structure=.46*(tissue.r-.5)+.22*(tissue.g-.5);
      #endif
      c*=1.+detail*structure;
      c+=vec3(.102,.079,.031)*clamp(tissue.b-.04,0.,1.)*detail;
    }
  #endif
  #if !defined(BLOOM) && !defined(SPIKE)
    float close=1.-smoothstep(4.,17.,vDistance);
    c=c*vec3(1.06,.997,1.15)-vec3(.014,.011,.021);
    c-=vec3(.059,.069,.023)*close;
    c-=vec3(.021,.017,.007)*(1.-smoothstep(4.,8.,vDistance));
    c-=vec3(.008,.010,.005)*(1.-smoothstep(5.,11.,vDistance));
    #if !defined(SWARD)
      c+=vec3(.013,.015,.008)*(1.-smoothstep(2.,11.,vDistance));
      // Retain a little diffuse bounce from the surrounding turf in deep shade.
      c=mix(max(c,vec3(.033,.050,.009)),c,smoothstep(0.,.115,c.g));
    #endif
    // The bright side of a blade reflects some blue daylight above
    // the pigment. Blue falls away quickly under the green canopy.
    float sheen=smoothstep(.25,.54,c.g);
    float wax=1.-smoothstep(10.,34.,vDistance);
    c+=vec3(.019,.007,.063)*sheen;
    c+=wax*(vec3(.029,.002,.073)*sheen-
            vec3(.003,0.,.024)*(1.-smoothstep(.085,.288,c.g)));
    #if defined(BLADE) || defined(ARCH) || defined(LEAF) || defined(FORB) || defined(SWARD)
      // Warm afternoon light in the west opening retains its olive cast:
      // attenuate blue wax glare preferentially, rather than dulling shade.
      float minted=smoothstep(.22,.51,c.g)*smoothstep(.045,.182,c.b);
      float glare=smoothstep(.39,.66,dot(c,vec3(.213,.715,.072)));
      c+=vWoodOlive*vec3(.002+.006*minted,-.006-.030*minted,-.013-.097*minted);
      c-=vWoodOlive*glare*vec3(.025,.081,.013);
    #endif
  #endif
  c=clamp(c,0.,1.);
  // Approximate sRGB to linear, then respect the renderer's output transfer.
  vec3 linear=c*(c*(c*.305306011+.682171111)+.012522878);
  gl_FragColor=vec4(linear,covered);
  #include <logdepthbuf_fragment>
  #include <colorspace_fragment>
}`;

  // Soil is sampled once per plant or at small intervals, never per vertex.
  // Patch-scale fields tie together the different representations in space:
  // a swath of pale or flattened grass remains the same swath when approached.
  function createSite(terrain,ctx) {
    const humidity=terrain.humidity || (()=>.55);
    const bare=terrain.bare || (()=>0);
    const forest=terrain.forest || ((x,z)=>Number(terrain.isForest(x,z)));
    // The woodland fringe is measured from the real canopy, including
    // planted groves which are not part of the terrain's forest mask. A
    // shared world-grid sample keeps the tall sunlit verge continuous
    // when nearby fescues hand over to the grass cards.
    const treeShade=typeof ctx.treeShade==='function'?ctx.treeShade:forest;
    const edgeOffsets=[[7,0],[-7,0],[0,7],[0,-7],
                       [14,0],[-14,0],[0,14],[0,-14],
                       [11,11],[-11,11],[11,-11],[-11,-11],
                       [20,0],[-20,0],[0,20],[0,-20]];
    const edgeCache=new Map();
    function vergeAt(i,j) {
      const key=i+':'+j;
      const saved=edgeCache.get(key);
      if(saved!==undefined)return saved;
      const x=2*i,z=2*j;
      const cover=clamp(treeShade(x,z)||0);
      let nearest=0, surrounding=0;
      for(let o=0;o<edgeOffsets.length;o++) {
        const [dx,dz]=edgeOffsets[o];
        const shade=clamp(treeShade(x+dx,z+dz)||0);
        nearest=Math.max(nearest,shade*(o<4?1.:o<12?.95:.76));
        surrounding+=shade;
      }
      const border=cubic(.20,.73,nearest)*(.48+.52*cubic(.050,.252,surrounding/edgeOffsets.length));
      const lit=border*(1.-cubic(.13,.74,cover));
      // Retain a working set, not a second map of the whole terrain.
      if(edgeCache.size>=12288)edgeCache.delete(edgeCache.keys().next().value);
      edgeCache.set(key,lit);
      return lit;
    }
    return function prepare(x0,z0,size,flowerField,bladeField=false,edgeFlowerField=false,tintField=bladeField) {
      const n=Math.max(2,Math.ceil(size/2));
      const count=n+1;
      const shade=new Float32Array(count*count);
      // Near and far tile widths are not multiples of each other. Anchor
      // habitat nodes to one global 2 m lattice so the same patch is *the
      // same patch* in every LOD, even right on a tile or creek-bank edge.
      const hx=Math.floor(x0*.5),hz=Math.floor(z0*.5);
      const lattice=flowerField||bladeField||tintField;
      const cols=lattice?Math.ceil((x0+size)*.5)-hx+1:0;
      const rows=lattice?Math.ceil((z0+size)*.5)-hz+1:0;
      const drifts=flowerField?new Float32Array(cols*rows):null;
      const edgeFlowers=edgeFlowerField && x0+size> -41 && x0< -12 && z0+size> -99 && z0< -74
        ?new Float32Array(cols*rows):null;
      const inWestOpening=x0+size> -63 && x0<32 && z0+size> -139 && z0< -54;
      const inBrook=x0+size> -141 && x0< -49 && z0+size> -161 && z0< -61;
      const greens=tintField&&(inWestOpening||inBrook)?new Float32Array(cols*rows):null;
      const golden=edgeFlowerField&&(inWestOpening||inBrook)?new Float32Array(cols*rows):null;
      if(greens||golden)for(let j=0;j<rows;j++) {
        const z=2*(hz+j);
        const brook=inBrook&&terrain.streamAt&&z> -159&&z< -63?terrain.streamAt(z):null;
        const bend=brook?cubic(-158,-130,z)*(1.-cubic(-85,-62,z))*(brook.gate??1.):0.;
        for(let i=0;i<cols;i++) {
          const x=2*(hx+i), k=i+cols*j;
          const lip=brook?Math.abs(x-brook.x)-brook.half:Infinity;
          // Keep the humid, brighter green off the stony bed and under the
          // darkest tree crowns. These are world regions, not camera effects.
          const daylight=1.-cubic(.14,.81,clamp(treeShade(x,z)||0));
          if(greens) {
            const west=inWestOpening?Math.max(grassPocket(x,z,-34,-83,25,26),
                         grassPocket(x,z,-13,-93,35,34)):0.;
            const valley=bend*cubic(-.39,1.63,lip)*(1.-cubic(15,32,lip));
            const variation=.76+.24*noise(.091*x-.022*z,.074*z+.018*x,672983);
            // The shoulders are ordinary meadow, not an independently
            // graded neon strip. Retain a smaller, moist-green variation.
            greens[k]=Math.max(.94*west,.75*valley)*variation*daylight;
          }
          if(golden) {
            const sunlit=goldenDrift(x,z)*(brook?cubic(.48,2.1,lip):1.);
            const clusters=brook?brookBlooms(x-brook.x,z)*cubic(-.26,.95,lip):0.;
            golden[k]=Math.max(sunlit,clusters)*(.19+.81*daylight);
          }
        }
      }
      const verges=bladeField?new Float32Array(cols*rows):null;
      const creekMeadow=bladeField && terrain.streamAt &&
        x0+size> -155 && x0< -42 && z0+size> (terrain.streamEnd??-222) &&
        z0< (terrain.streamStart??28);
      const shoulders=creekMeadow?new Float32Array(cols*rows):null;
      if(verges)for(let j=0;j<rows;j++) {
        const z=2*(hz+j);
        const brook=shoulders ? terrain.streamAt(z):null;
        const reach=brook?(brook.gate??1.):0.;
        for(let i=0;i<cols;i++) {
          const k=i+cols*j;
          verges[k]=vergeAt(hx+i,hz+j);
          if(reach>0.) {
            // Sunlit grass walks along the combe just above both banks.
            // Widen into the shoulders, never flatten to a lime-green stripe.
            const x=2*(hx+i), bank=Math.abs(x-brook.x)-brook.half;
            // The exact mineral/water exclusion is still tested per root.
            // Dry-side toes carry turf too; there is no bald setback stripe.
            shoulders[k]=reach*cubic(-.67,.88,bank)*(1.-cubic(15.,29.,bank))
                         *(.70+.30*noise(.14*x+.06*z,.10*z,28304))
                         *(1.-cubic(.24,.87,clamp(treeShade(x,z)||0)));
          }
        }
      }
      const hasBank=drifts && terrain.streamAt && x0+size> -108 && x0< -66 && z0+size> -64 && z0< -25;
      const banks=hasBank?new Float32Array(cols*rows):null;
      if(drifts) for(let j=0;j<rows;j++) {
        const z=2*(hz+j);
        const bend=banks && z> -64 && z< -25 ? terrain.streamAt(z):null;
        for(let i=0;i<cols;i++) {
          const x=2*(hx+i),k=i+j*cols;
          let bank=0;
          if(bend) {
            // A broken cream-flowered margin on the sunny side of this
            // bend. Position relative to the real waterline, not a stripe
            // across the world; the wet channel itself remains clear.
            const lip=x-bend.x-bend.half;
            bank=cubic(1.,3.1,lip)*(1.-cubic(7.,10.4,lip))
                *cubic(-64,-53,z)*(1.-cubic(-36,-25,z))*(.54+.46*noise(.23*x,.19*z,14205));
            banks[k]=bank;
          }
          drifts[k]=Math.max(bloomDrift(x,z),.94*bank);
          if(edgeFlowers)edgeFlowers[k]=vergeBlooms(x,z);
        }
      }
      if (typeof ctx.treeShade==='function') {
        for(let j=0;j<=n;j++) for(let i=0;i<=n;i++) {
          const x=x0+i*size/n,z=z0+j*size/n;
          shade[j*count+i]=clamp(ctx.treeShade(x,z)||0);
        }
      }
      const site={};
      return function sample(x,z) {
        const a=clamp((x-x0)/size)*n,b=clamp((z-z0)/size)*n;
        const i=Math.min(n-1,a|0),j=Math.min(n-1,b|0),k=i+j*count;
        const uv=mix(mix(shade[k],shade[k+1],a-i),mix(shade[k+count],shade[k+count+1],a-i),b-j);
        const wood=forest(x,z), wet=humidity(x,z);
        const eroded=bare(x,z);
        const hummock=noise(.77*x+.32*z,.59*z-.22*x,539);
        const tufts=noise(2.92*x-.41*z,2.1*z+.92*x,4118);
        const grain=noise(.53*x+.28*z,.15*z-.11*x,675);
        const brushed=noise(1.38*x+.53*z,.66*z-.71*x,119);
        // Lodging favours coherent patches. Their direction is biased
        // downwind rather than perfectly radial about each individual root.
        const laid=cubic(.51,.845,.56*grain+.44*brushed);
        site.drift=site.bank=site.verge=site.shoulder=site.edgeFlowers=site.fresh=site.goldFlowers=0;
        if(lattice) {
          const sx=x*.5-hx,sz=z*.5-hz;
          const cx=Math.min(cols-2,Math.max(0,Math.floor(sx)));
          const cz=Math.min(rows-2,Math.max(0,Math.floor(sz)));
          const q=cx+cz*cols,fx=clamp(sx-cx),fz=clamp(sz-cz);
          if(drifts)site.drift=mix(mix(drifts[q],drifts[q+1],fx),mix(drifts[q+cols],drifts[q+cols+1],fx),fz);
          if(banks)site.bank=mix(mix(banks[q],banks[q+1],fx),mix(banks[q+cols],banks[q+cols+1],fx),fz);
          if(verges)site.verge=mix(mix(verges[q],verges[q+1],fx),mix(verges[q+cols],verges[q+cols+1],fx),fz);
          if(shoulders)site.shoulder=mix(mix(shoulders[q],shoulders[q+1],fx),mix(shoulders[q+cols],shoulders[q+cols+1],fx),fz);
          if(edgeFlowers)site.edgeFlowers=mix(mix(edgeFlowers[q],edgeFlowers[q+1],fx),mix(edgeFlowers[q+cols],edgeFlowers[q+cols+1],fx),fz);
          if(greens)site.fresh=mix(mix(greens[q],greens[q+1],fx),mix(greens[q+cols],greens[q+cols+1],fx),fz);
          if(golden)site.goldFlowers=mix(mix(golden[q],golden[q+1],fx),mix(golden[q+cols],golden[q+cols+1],fx),fz);
        }
        site.fresh*=(1.-.91*cubic(.11,.76,wood))*(1.-.61*eroded);
        site.moist=wet;
        site.wood=wood;
        site.occlusion=Math.max(.35*wood,uv);
        site.bare=eroded;
        // The meadow reads as dense, not uniformly tall. A few wet pockets
        // carry flowering culms above a lower, interwoven layer of leaves.
        const tall=cubic(.755,.956,.74*hummock+.26*grain);
        const brushedBed=cubic(.21,.80,.52*hummock+.29*brushed+.19*grain);
        site.growth=Math.min(.568,.223+.142*wet+.125*(hummock-.45)+.086*(tufts-.52)
                             +.068*tall)*(.86+.30*brushedBed)*(1.-.48*eroded)*(1.-.39*wood);
        site.vigour=clamp((1.-.97*eroded)*(1.-.82*wood)*(.86+.26*tufts));
        if(bladeField) {
          const open=(1.-.86*cubic(.20,.76,wood))*(1.-.67*eroded);
          const edge=site.verge*open;
          // Damp brows share the same high fescue, crossing flag leaves
          // and young fans as the meadow. A tree-density mask alone is not
          // evidence of bare litter on a brightly exposed bank.
          const creek=site.shoulder*(1.-.53*eroded)*(1.-.54*wood);
          // The woodland mask describes tree density, not unbroken shade.
          // Let light pockets and broken margins carry short grassy drifts;
          // leave the darker crown interiors and exposed litter patchy.
          const sunflecks=1.-cubic(.35,.90,uv);
          const colonies=.34+.66*cubic(.25,.74,.56*hummock+.44*tufts);
          const woodGap=cubic(.14,.81,wood)*sunflecks*colonies*(1.-.95*eroded);
          // Medium wear used to reduce number, width AND height together.
          // Keep the most eroded ground legible; allow grass to knit back
          // into partially worn ground instead of making metre-sized holes.
          const knit=cubic(.055,.43,eroded)*(1.-cubic(.55,.93,eroded))*
                     (1.-.86*wood+.54*woodGap);
          site.vigour=clamp(site.vigour+.19*knit+.15*woodGap+.215*creek);
          site.growth*=1.+.085*knit+.115*woodGap+.172*creek;
          site.woodGap=woodGap;
          // Lengthen the standing leaves, not the height of every plant.
          // Preserve the short hollows, worn grass and shaded forest floor.
          site.bladeHeight=1.+open*(.123+.104*brushedBed)+edge*(.207+.064*tall)+.173*creek+.095*woodGap;
          site.bladeWidth=1.+open*(.082+.113*brushedBed)+.112*edge+.091*creek+.073*woodGap;
          site.bladeSun=clamp(edge*(.69+.38*brushedBed)+.54*creek);
        }
        site.laid=laid;
        site.heading=1.96*(noise(.31*x-.16*z,.22*z+.12*x,699)-.49)
                     +.56*(grain-.48)+.48*(brushed-.5)+.185;
        // Longer sweeps of lit blades and darker hollows, rather than a
        // change of brightness for every little root in the same tuft.
        site.light=(.59+.42*hummock+.22*tufts+.14*grain)*(1.-.21*laid);
        if(site.shoulder>0.)site.light*=1.+.128*site.shoulder*(1.-.80*uv);
        if(site.goldFlowers>0. && x< -49)site.light*=1.+.047*site.goldFlowers*(1.-uv);
        site.dry=clamp(.15+.80*(1.-wet)+.26*(grain-.5)+.6*eroded);
        return site;
      };
    };
  }

  // Prewarm complete world patches outside the largest per-instance reach.
  // Jobs are prioritized by metres to the visible fringe, not by orientation;
  // turning around therefore never needs to fetch an empty half of the field.
  // A camera jump or an imminent tile ignores the normal CPU time budget.
  function makeStream(milliseconds) {
    const queue=[];
    const clock=typeof performance==='undefined'?()=>Date.now():()=>performance.now();
    const stats={pending:0,loaded:0,urgent:0};
    function stage(cell,tx,tz,size,reach,fill) {
      cell.tx=tx; cell.tz=tz;
      cell.mesh.visible=false;
      cell.geo.instanceCount=0;
      cell.total=0; cell.mask=0;
      const job={cell,tx,tz,size,reach,fill,d:0};
      cell.pending=job;
      queue.push(job);
    }
    function run(x,z,jump) {
      stats.loaded=stats.urgent=0;
      if(!queue.length) return;
      let count=0;
      for(const job of queue) {
        if(job.cell.pending!==job) continue;
        const {tx,tz,size}=job;
        const u=Math.max(0,Math.abs((tx+.5)*size-x)-size*.5);
        const v=Math.max(0,Math.abs((tz+.5)*size-z)-size*.5);
        job.d=Math.sqrt(u*u+v*v)-job.reach;
        queue[count++]=job;
      }
      queue.length=count;
      queue.sort((a,b)=>b.d-a.d);
      const stop=clock()+milliseconds;
      while(queue.length) {
        const job=queue[queue.length-1];
        const urgent=job.d<=.06;
        if(!jump && !urgent && stats.loaded && clock()>=stop) break;
        queue.pop();
        job.fill(job.cell,job.tx,job.tz);
        job.cell.pending=null;
        stats.loaded++;
        if(urgent && !jump) stats.urgent++;
      }
      stats.pending=queue.length;
    }
    function clear() {queue.length=0;stats.pending=0;}
    return {stage,run,clear,stats};
  }

  // Interleaved GPU records are kept in a bounded patch pool. At a tile
  // boundary only entering strips are rewritten, with stable integer seeds.
  // A small trunk-footprint index, built once with the scene. Clear litter
  // collars are intentional, not failed shade planting, and must stay open
  // even where several crown shadows overlap.
  function woodlandCover(x,z,woods,shade) {
    // Seeded groves on the east incline also throw deep shadows where
    // the broad terrain woodland signal is quite low. Leave open meadow
    // and flower lookouts outside both the shade habit and this local spur.
    const east=cubic(89,101,x)*(1.-cubic(140,160,x))*
      cubic(-46,-34,z)*(1.-cubic(2,14,z));
    const tree=cubic(.20,.64,woods);
    const canopy=cubic(.24,.74,shade);
    return Math.max(tree*canopy,.86*east*cubic(.61,.91,shade));
  }
  function woodlandMargin(woods,shade) {
    // At a dappled edge the taller blades weave into the meadow before
    // they shorten into shade grass. Tight canopy and bare trunks are
    // still their own habitat, not an extension of the exposed field.
    return cubic(.14,.43,woods)*(1.-cubic(.62,.95,woods))*
      cubic(.12,.38,shade)*(1.-cubic(.66,.93,shade));
  }
  function woodlandFloor(terrain,ctx) {
    const bins=new Map(),cell=4;
    for(const tree of (ctx.trees?.trees||world.MeadowTreePositions||[])){
      const {x,z,trunk}=tree;
      if(x< -295||x>295||z< -454||z>168||!(trunk>0.))continue;
      const r=Math.min(1.46,.325+1.12*trunk);
      const key=Math.floor(x/cell)+1024*Math.floor(z/cell);
      let b=bins.get(key);if(!b)bins.set(key,b=[]);
      b.push([x,z,r*r]);
    }
    const intact=(x,z)=>{
      if((terrain.pathVerge?.(x,z)??0)>.034||(terrain.pathCore?.(x,z)??0)>.026)return true;
      for(let j=Math.floor((z-1.46)/cell);j<=Math.floor((z+1.46)/cell);j++)
        for(let i=Math.floor((x-1.46)/cell);i<=Math.floor((x+1.46)/cell);i++){
          const b=bins.get(i+1024*j);if(!b)continue;
          for(const [a,c,r2] of b)if((x-a)**2+(z-c)**2<r2)return true;
        }
      return false;
    };
    const shade=typeof ctx.treeShade==='function'?ctx.treeShade:terrain.forest;
    const seedPatch=new Map();
    intact.seedPatch=(x,z,size)=>{
      const key=x+':'+z+':'+size;
      const found=seedPatch.get(key);
      if(found!==undefined)return found;
      let eligible=false;
      for(let j=0;j<3&&!eligible;j++)for(let i=0;i<3;i++) {
        const X=x+(i*.5)*size,Z=z+(j*.5)*size;
        const f=terrain.forest?.(X,Z)??0, s=shade?.(X,Z)??0;
        if(Math.max(woodlandCover(X,Z,f,s),.68*woodlandMargin(f,s))>.056) {
          eligible=true;break;
        }
      }
      if(seedPatch.size>=4800)seedPatch.delete(seedPatch.keys().next().value);
      seedPatch.set(key,eligible);
      return eligible;
    };
    intact.bank=(x,z)=>{
      if(x< -127||x> -64||z< -196||z> -42)return false;
      if((terrain.creekFace?.(x,z)??0)>.025)return true;
      const water=terrain.streamAt?.(z);
      return !!(water?.gate>.12&&Math.abs(x-water.x)<water.half+7.2);
    };
    return intact;
  }

  function makeLayer(T, group, terrain, setup, shared, stream, config, model, protectedFloor) {
    const {kind,size:tile,density,inner,outer,salt,max,scale=1,start=0,end=0,batch=1}=config;
    const size=tile*batch;
    const scattered=Math.ceil(tile*tile*density);
    const count=scattered+Math.ceil(tile*tile*(config.infill||0));
    // Supplement weak parts of the outer sward rather than stacking a global
    // multiplier on already dense clumps. No mask, ground tint or near root
    // is changed; holes from trails, rocks and stream beds remain protected.
    const fillBins=config.infill?Math.max(4,Math.round(tile/.78)):0;
    const binScale=fillBins/tile;
    const extraFront=kind==='BLOOM'?Math.ceil(1.03*tile*tile):0;
    const capacity=(count+extraFront)*max*batch*batch;
    // Keep established plants exactly where they are. Search for empty
    // pockets in just the two supporting layers, *after* normal seeding.
    // These are occupancy bins in a world tile, never in the player's view.
    const fillSide=!config.trailVerge&&(config.lowWeave||kind==='ARCH') ? Math.max(2,Math.round(tile*Math.sqrt(density/2.35))) : 0;
    const seated=fillSide ? new Uint8Array(fillSide*fillSide) : null;
    const woodSide=config.woodFill ? Math.max(2,Math.round(tile/config.woodFill)) : 0;
    const woodSeats=woodSide?new Uint8Array(woodSide*woodSide):null;
    const forest=terrain.forest||(woodSide?((x,z)=>+terrain.isForest(x,z)):null);
    const woodScale=woodSide/tile;
    const defines={[kind]:1};
    if(config.extendedDetail) defines.EXTENDED_GRASS_DETAIL=1;
    // Older WebGL 1 cards sometimes have four vertex samplers but many
    // fragment samplers. A plant has one root coordinate at every vertex,
    // so the slow cloud sample can move stages without moving its shadow.
    if(shared.uClouds.value) {
      if(config.fragmentWeather) defines.CLOUD_FRAGMENT=1;
      else defines.CLOUD_VEIL=1;
    }
    if(config.coverage && kind==='SWARD') defines.SOFT_COVERAGE=1;
    const uniforms=Object.assign(T.UniformsUtils.clone(T.UniformsLib.lights),shared,
      {uRange:{value:new T.Vector4(inner,outer,start,end)}});
    if(config.texture) {
      uniforms.uLeaves={value:config.texture};
      defines.DISTANT_STEMS=1;
    }
    if(config.detail) {
      if(kind==='EAR')defines.CULM_MORPH=1;
      else defines.RIBBON_MORPH=1;
      const tail=config.focusTail??(kind==='EAR'?.45:.21);
      // The late vertex morph ends while the nearer tile still uses the
      // fine topology, so changing the tile mesh cannot pop the silhouette.
      uniforms.uFocus={value:new T.Vector2(config.fullDetail??config.focus*.42,config.focus-tail)};
    }
    const material=new T.ShaderMaterial({
      name:'Meadow / '+config.label,alphaToCoverage:!!defines.SOFT_COVERAGE,
      defines,uniforms,lights:true,side:T.DoubleSide,
      vertexShader:vertexSource, fragmentShader:fragmentSource,
      depthWrite:true, depthTest:true, transparent:false, toneMapped:false
    });
    if(kind==='SPIKE')material.extensions.derivatives=true;
    const proto=new T.Float32BufferAttribute(model.positions,3);
    const indices=new T.Uint16BufferAttribute(model.indices,1);
    const close=config.detail;
    const fine=close?new T.Float32BufferAttribute(close.positions,3):null;
    const fineIndices=close?new T.Uint16BufferAttribute(close.indices,1):null;
    const collapse=close&&close.collapse?new T.Float32BufferAttribute(close.collapse,3):null;
    const cells=new Map(), spare=[];
    let ox=Infinity,oz=Infinity;
    // A tall axis-aligned box across a sloping meadow is a very loose
    // approximation. Retain the local roof and floor in small bins within
    // each draw. These are CPU bounds only; they add no meshes or draw calls.
    const bins=config.compact?5:size<3?5:size<7?6:8;
    const binUnit=size/bins;
    const compact=!!config.compact && bins*bins<=30 && capacity<65535;
    const radiusFactor=kind==='BLADE'?new Float64Array(6):null;
    const extentFactor=new Float64Array(6);
    const fringe=Math.min(.57,.125+.115*binUnit);
    const stride=5;
    const padRoot=kind==='SWARD'?0:kind==='BLADE'?.087:kind==='FORB'?.23:.184;
    const farJitter=kind==='SWARD'?.8977:.94498;
    const side=binUnit*.5+padRoot;
    const dx=new Float32Array(bins*bins),dz=new Float32Array(bins*bins);
    for(let i=0;i<bins*bins;i++) {
      dx[i]=(i%bins+.5)*binUnit;dz[i]=((i/bins|0)+.5)*binUnit;
    }
    function bounds(cell,x0,z0) {
      const b=cell.bounds,a=cell.data.array;
      cell.occupied=0;
      for(let i=0;i<b.length;i+=stride) {
        b[i]=Infinity;b[i+1]=b[i+2]=-Infinity;b[i+3]=b[i+4]=0;
      }
      for(let j=0;j<cell.geo.instanceCount*16;j+=16) {
        const col=Math.max(0,Math.min(bins-1,(a[j]-x0)/binUnit|0));
        const row=Math.max(0,Math.min(bins-1,(a[j+2]-z0)/binUnit|0));
        const k=(col+row*bins)*stride;
        if(compact) {
          const id=j>>4;
          cell.order[id]=id;
          cell.item[id]=id;
          cell.bin[id]=col+row*bins;
          cell.occupied|=1<<(col+row*bins);
        }
        const y=a[j+1],h=a[j+3],w=a[j+6],lean=a[j+7];
        let roof=h+.07,r=h*1.32+.076,base=0;
        if(kind==='BLADE') {
          const arc=lean+.48;
          r=h*Math.max(arc,.44*arc+.83)+.025;
          roof=h*(lean<.61?1.022:.97)+.053;
        } else if(kind==='LEAF') {
          r=h*1.69+w;
        } else if(kind==='FORB') {
          r=h*1.67+w*1.45;
          roof=h+w*.51+.086;
        } else if(kind==='ARCH') {
          r=h*Math.max(1.07*lean+.27,.48*lean+.96)+w*.67+.036;
          roof=h*(1.05+.12*a[j+14])+.05;
        } else if(kind==='CLOVER') {
          r=h*1.47+w*1.24;
          roof=h+w*1.17+.056;
        } else if(kind==='THATCH') {
          roof=Math.abs(lean)+Math.abs(a[j+14])+.025;
          r=h*1.18+.04;
        } else if(kind==='SWARD') {
          const slope=Math.abs(lean)*.5;
          roof=h*1.58+slope+.055;
          r=h*(1.025+.75*a[j+10])+w*.56+.07;
          base=.29*r;
        }
        if(y<b[k]) b[k]=y;
        if(y>b[k+1]) b[k+1]=y;
        if(y+roof>b[k+2]) b[k+2]=y+roof;
        if(r>b[k+3]) b[k+3]=r;
        if(base>b[k+4]) b[k+4]=base;
      }
    }
    // Only the planes actually intersecting a whole patch can cut through
    // one of its smaller bins. A patch entirely inside tests no planes.
    function crossing(box,planes) {
      let bits=0;
      const a=box.min,b=box.max;
      for(let j=0;j<6;j++) {
        const p=planes[j],n=p.normal;
        const max=(n.x>0?b.x:a.x)*n.x+(n.y>0?b.y:a.y)*n.y+(n.z>0?b.z:a.z)*n.z+p.constant;
        if(max<0)return -1;
        const min=(n.x>0?a.x:b.x)*n.x+(n.y>0?a.y:b.y)*n.y+(n.z>0?a.z:b.z)*n.z+p.constant;
        if(min<.002)bits|=1<<j;
      }
      return bits;
    }
    function mayDraw(cell,x,z,planes,cuts,guard=0) {
      const b=cell.bounds,bx=cell.tx*size,bz=cell.tz*size;
      let mask=0;
      let pending=cell.occupied;
      for(let index=0;index<bins*bins;index++) {
        let i=index;
        if(compact) {
          if(!pending)break;
          i=31-Math.clz32(pending);
          pending^=1<<i;
        }
        const k=i*stride;
        if(b[k]===Infinity)continue;
        const cx=bx+dx[i],cz=bz+dz[i];
        const u=Math.max(0,Math.abs(cx-x)-side),v=Math.max(0,Math.abs(cz-z)-side);
        const dist=(Math.sqrt(u*u+v*v)-guard)*farJitter;
        if(dist>=outer)continue;
        const gate=dist<=inner?1:1.-cubic(inner,outer,dist);
        if(gate<.005) continue;
        const extent=mix(b[k+4],b[k+3],gate);
        const lo=b[k]-.49,hi=mix(b[k+1],b[k+2],gate)+.025+b[k+4]*.28;
        let inside=true,left=cuts;
        while(left) {
          const j=31-Math.clz32(left);left^=1<<j;
          const p=planes[j],n=p.normal;
          const flat=extentFactor[j];
          const spread=radiusFactor?flat*side+extent*radiusFactor[j]:flat*(side+extent);
          const support=cx*n.x+cz*n.z+(n.y>0?hi:lo)*n.y+spread+p.constant;
          if(support<-.008-guard){inside=false;break;}
        }
        if(inside) {
          if(!compact)return 1;
          mask|=1<<i;
        }
      }
      return mask;
    }
    // Each patch keeps every stem, including the ones beyond the eye.
    // The stems to draw form a compact prefix, in the original seed order
    // even after many camera turns. Two small index arrays keep this an
    // in-place operation and the canopy independent of camera direction.
    function gather(cell,mask) {
      if(mask===cell.mask)return;
      const data=cell.data,rows=data.array,order=cell.order,bin=cell.bin;
      const n=cell.total;
      let active=0,first=cell.geo.instanceCount;
      const item=cell.item;
      for(let j=0;j<n;j++) {
        if(!(mask&(1<<bin[j])))continue;
        const to=active++,from=order[j];
        if(to===from)continue;
        if(to<first)first=to;
        const dst=to<<4,src=from<<4;
        for(let k=0;k<16;k++) {
          const temp=rows[dst+k];
          rows[dst+k]=rows[src+k];
          rows[src+k]=temp;
        }
        const displaced=item[to];
        order[displaced]=from;item[from]=displaced;
        order[j]=to;item[to]=j;
      }
      cell.mask=mask;
      cell.geo.instanceCount=active;
      if(first>=active)return;
      if(packed) {data.version++;return;}
      for(const range of data.updateRanges) first=Math.min(first,range.start>>4);
      data.clearUpdateRanges();
      data.addUpdateRange(first<<4,(active-first)<<4);
      data.needsUpdate=true;
    }
    const cast=!config.trailVerge&&!config.creekFaces&&!config.woodlandBlades&&((kind==='BLADE' && !config.lowWeave)||kind==='LEAF');
    const sun=shared.uSun.value;
    const projectX=-sun.x/sun.y,projectZ=-sun.z/sun.y;
    // The logical area and its stable seed stay small. A few contiguous
    // uploads collect distant stands and the sparser near species. The
    // dense inner ribbons retain their own direct buffers.
    const packed=!!config.packed;
    // Larger distant stands use wider pages. Small plants are kept in
    // shorter runs to limit transfers while turning or moving quickly.
    const packetSize=kind==='SWARD'?capacity*(config.texture?5:4):Math.max(capacity,2048);
    const pages=[[],[]];
    let generation=0;
    function drawable(page) {
      const data=new T.InstancedInterleavedBuffer(new Float32Array((page?packetSize:capacity)*16),16,1);
      data.setUsage(T.DynamicDrawUsage);
      const geo=new T.InstancedBufferGeometry();
      geo.setAttribute('position',proto);
      if(collapse) geo.setAttribute('aCollapse',proto);
      geo.setIndex(indices);
      ['aRoot','aForm','aTint','aSite'].forEach((name,i)=>{
        geo.setAttribute(name,new T.InterleavedBufferAttribute(data,4,i*4));
      });
      geo.boundingSphere=new T.Sphere(new T.Vector3(),size);
      geo.boundingBox=new T.Box3();
      geo.instanceCount=0;
      const mesh=new T.Mesh(geo,material);
      mesh.name='Meadow / '+config.label;
      mesh.receiveShadow=true;
      mesh.castShadow=false;
      mesh.matrixAutoUpdate=false;
      mesh.renderOrder=config.order;
      // Packed pages contain only the subcells already accepted by the
      // analytic frustum test, never a plot's historical bounding sphere.
      mesh.frustumCulled=!page;
      group.add(mesh);
      return {mesh,geo,data};
    }
    function createCell() {
      const {mesh,geo,data}=packed ? {
        mesh:{name:material.name,visible:false},
        geo:{instanceCount:0,boundingSphere:new T.Sphere(),boundingBox:new T.Box3()},
        data:{array:new Float32Array(capacity*16),version:0}
      } : drawable(false);
      return {data,geo,mesh,tx:0,tz:0,detailed:false,total:0,mask:0,
              page:null,bucket:null,generation:-1,published:-1,start:-1,length:0,
              order:compact?new Uint16Array(capacity):null,
              bin:compact?new Uint8Array(capacity):null,
              item:compact?new Uint16Array(capacity):null,
              bounds:new Float32Array(bins*bins*stride),shadow:cast?new Float32Array(4):null};
    }
    // Each admitted cell occupies a contiguous run in a page. Upload a
    // run only when its index range, placement or contents changed. The
    // generation check also catches a slot reused while a patch was hidden.
    function flush() {
      generation++;
      for(let detail=0;detail<(close?2:1);detail++) {
        const batch=pages[detail];
        // Keep the relative order of surviving plants. A disappearing
        // stand cannot shift the contents of all the pages that follow it.
        for(const page of batch) {
          let count=0,booked=0;
          for(const cell of page.plots) {
            const n=cell.geo.instanceCount;
            if(cell.mesh.visible && (cell.detailed?1:0)===detail && booked+n<=packetSize) {
              page.plots[count++]=cell;
              booked+=n;
            } else if(cell.bucket===page) cell.bucket=null;
          }
          page.plots.length=count;
          page.booked=booked;
        }
        for(const cell of cells.values()) {
          if(!cell.mesh.visible || (cell.detailed?1:0)!==detail)continue;
          if(cell.bucket && cell.bucket.detail===detail)continue;
          let index=0;
          const n=cell.geo.instanceCount;
          while(index<batch.length && batch[index].booked+n>packetSize)index++;
          let page=batch[index];
          if(!page) {
            page=drawable(true);
            page.plots=[];
            page.detail=detail;
            page.booked=0;
            if(detail) {
              page.geo.setAttribute('position',fine);
              if(collapse) page.geo.setAttribute('aCollapse',collapse);
              page.geo.setIndex(fineIndices);
            }
            batch.push(page);
          }
          page.plots.push(cell);
          page.booked+=n;
          cell.bucket=page;
        }
        for(const page of batch) {
          page.first=packetSize;
          page.last=page.used=0;
          const box=page.geo.boundingBox;
          box.makeEmpty();
          for(const cell of page.plots) {
            box.union(cell.geo.boundingBox);
            const n=cell.geo.instanceCount;
            if(cell.generation!==generation-1 || cell.page!==page ||
               cell.start!==page.used || cell.published!==cell.data.version ||
               cell.length<n) {
              const start=page.used;
              page.data.array.set(cell.data.array.subarray(0,n*16),start*16);
              page.first=Math.min(page.first,start);
              page.last=page.used+n;
              cell.page=page;
              cell.start=start;
              cell.published=cell.data.version;
            }
            cell.length=n;
            cell.generation=generation;
            page.used+=n;
          }
          page.geo.instanceCount=page.used;
          page.mesh.visible=page.used>0;
          if(page.used)box.getBoundingSphere(page.geo.boundingSphere);
          if(page.first>=page.last)continue;
          const data=page.data;
          for(const range of data.updateRanges) {
            page.first=Math.min(page.first,range.start>>4);
            page.last=Math.max(page.last,(range.start+range.count)>>4);
          }
          data.clearUpdateRanges();
          data.addUpdateRange(page.first*16,(page.last-page.first)*16);
          data.needsUpdate=true;
        }
      }
    }
    function fill(cell,tx,tz) {
      cell.tx=tx; cell.tz=tz;
      const x0=tx*size,z0=tz*size;
      const buffer=cell.data.array;
      const height=terrain.height, path=terrain.pathBounds, faceBounds=terrain.creekFaceBounds;
      let ptr=0,lo=Infinity,hi=-Infinity,peak=0;
      let treadTile=false, faceTile=false, suppressed=0;
      function emit(x,y,z,h,c,s,width,lean,r,g,b,phase,shade,light,u,v) {
        if(kind==='SWARD'&&faceTile) {
          const face=terrain.creekFace;
          const radius=.68*width+.075;
          const across=Math.max(face(x,z),.87*face(x-c*radius,z-s*radius),
                               .87*face(x+s*radius,z-c*radius));
          // Replace the plane's footprint, not just its seed, on the steep
          // cut. Fixed per-root thinning leaves a long, stable overlap.
          const cut=config.texture?cubic(.16,.83,across):cubic(.062,.66,across);
          if(cut>0. && hash(x*17093|0,z*15289|0,9157)*2.3283064365386963e-10<cut) {
            suppressed+=16;return;
          }
        }
        if(treadTile && !config.trailVerge) {
          const tread=terrain.pathCore(x,z), shoulder=terrain.pathVerge?.(x,z)??tread;
          if(kind==='SWARD') {
            // Do not exchange a real plant for cardboard at the threshold.
            // Test the footprint too: the outer panels are wider than roots.
            const extent=.78*width+.10, verge=terrain.pathVerge;
            if(shoulder>.031 || verge&&(
                verge(x+c*extent,z+s*extent)>.074||verge(x-c*extent,z-s*extent)>.074||
                verge(x-s*extent,z+c*extent)>.074||verge(x+s*extent,z-c*extent)>.074)) {
              suppressed+=16;return;
            }
          } else if(tread>.04||shoulder>.10) {
            // Suppress emitted stems, not candidate RNG draws. Moving the
            // mask therefore never reshuffles the extant plants.
            const blades=kind==='BLADE'||kind==='ARCH';
            const flattened=kind==='THATCH';
            const pin=hash(x*10493|0,z*12573|0,8753)*2.3283064365386963e-10;
            const margin=cubic(.17,.91,shoulder);
            const crush=cubic(.033,.69,tread);
            const cut=blades?cubic(.12,.70,tread):
                     flattened?.88*cubic(.24,.91,tread):cubic(.062,.47,tread);
            if(pin<cut){suppressed+=16;return;}
            if(blades || kind==='CLOVER') {
              h*=(1.-.86*crush)*(1.-(.31+.21*pin)*margin);
              width*=1.-.36*crush;
              if(blades)lean=Math.min(1.34,lean+.27*crush+.13*margin);
            } else if(!flattened) {
              h*=1.-.45*margin;
              width*=1.-.32*margin;
            }
          }
        }
        buffer[ptr++]=x;buffer[ptr++]=y;buffer[ptr++]=z;buffer[ptr++]=h;
        buffer[ptr++]=c;buffer[ptr++]=s;buffer[ptr++]=width;buffer[ptr++]=lean;
        buffer[ptr++]=r;buffer[ptr++]=g;buffer[ptr++]=b;buffer[ptr++]=phase;
        buffer[ptr++]=shade;buffer[ptr++]=light;buffer[ptr++]=u;buffer[ptr++]=v;
        if(y>hi) hi=y;
        if(y<lo) lo=y;
        if(h>peak) peak=h;
      }

      // Batching groups immutable, world-seeded blocks without replanting them.
      for(let iz=tz*batch;iz<(tz+1)*batch;iz++) for(let ix=tx*batch;ix<(tx+1)*batch;ix++) {
        const bx=ix*tile,bz=iz*tile;
        const trim=kind==='SWARD'?1.22:.42;
        treadTile=!!path&&bx+tile+trim>path.x&&bx-trim<path.xEnd&&bz+tile+trim>path.z&&bz-trim<path.zEnd;
        const normalRng=random(hash(ix,iz,salt));
        faceTile=!!faceBounds&&bx+tile+1.12>faceBounds.x&&bx-1.12<faceBounds.xEnd&&
                               bz+tile+1.12>faceBounds.z&&bz-1.12<faceBounds.zEnd;
        if(config.woodlandBlades) {
          if(!protectedFloor.seedPatch(bx,bz,tile))continue;
          const local=setup(bx,bz,tile,false,true,false,true), rng=normalRng;
          for(let i=0;i<count;i++){
            const x=bx+tile*rng(), z=bz+tile*rng(), q=local(x,z);
            const margin=woodlandMargin(q.wood,q.occlusion);
            const cover=Math.max(woodlandCover(x,z,q.wood,q.occlusion),.68*margin);
            if(cover<.045||protectedFloor(x,z)||protectedFloor.bank(x,z)||
               terrain.streamBed?.(x,z,.30))continue;
            const score=Math.hypot(height(x+.65,z)-height(x-.65,z),
                                   height(x,z+.65)-height(x,z-.65))/1.3;
            const worn=cubic(.15,.83,q.bare),moist=cubic(.21,.60,q.moist);
            const tuft=noise(.81*x+.41*z,.74*z-.33*x,716173);
            const drift=noise(.205*x-.104*z,.176*z+.11*x,76317);
            const host=cubic(.044,.69,cover)*(.78+.18*moist+.13*worn)*
                       (.52+.48*cubic(.12,.79,.60*tuft+.40*drift))*
                       (1.-.88*cubic(.53,.98,score));
            if(rng()>host)continue;
            const longer=.5+.5*cubic(.28,.83,.47*drift+.53*tuft);
            const tuftLength=(.225+.233*longer+.092*rng())*(.62+.48*rng())*
                             (1.+.32*margin);
            const spread=.078+.091*tuft;
            const yaw=q.heading+(rng()-.5)*3.58;
            const shoots=3+Math.floor((max-2)*rng());
            for(let j=0;j<shoots;j++){
              const az=yaw+2.39996323*j+(rng()-.5)*.51,c=Math.cos(az),s=Math.sin(az);
              const offset=spread*(.17+.83*rng()),px=x+c*offset,pz=z+s*offset;
              if(protectedFloor(px,pz)||protectedFloor.bank(px,pz)||terrain.streamBed?.(px,pz,.30))continue;
              const h=tuftLength*(.50+.70*rng()),w=.0078+.0174*rng();
              const lean=.47+.61*rng()+.15*moist;
              const age=(rng()<.10?.53:.27*rng())*(.64+.36*q.dry);
              const tone=.65+.56*rng();
              emit(px,height(px,pz)-.013,pz,h,c,s,w,lean,
                   tone*(.232+.231*age),tone*(.412+.082*age),tone*(.101+.113*age),
                   rng(),q.occlusion,q.light,.49*q.laid+.51*rng(),rng());
            }
          }
          continue;
        }
        if(config.creekFaces) {
          if(!faceTile||!terrain.creekFacePatch(bx,bz,tile))continue;
          const rng=normalRng, local=setup(bx,bz,tile,false,true,false,true);
          for(let i=0;i<count;i++){
            const x=bx+tile*rng(), z=bz+tile*rng(), face=terrain.creekFace(x,z);
            if(face<.045||terrain.streamBed(x,z,.28))continue;
            const knot=noise(.79*x+.46*z,.66*z-.39*x,684289);
            const nap=noise(1.38*x-.37*z,1.98*z+.28*x,224767);
            const q=local(x,z);
            // Fill sun and shade alike. Canopy changes the growth and leaf
            // colours, not whether the whole slope gets a planted surface.
            const mineral=cubic(.43,.88,q.bare);
            const coverage=cubic(.037,.63,face)*(.62+.37*knot)*(1.-.54*mineral);
            if(rng()>coverage)continue;
            const spread=.074+.073*nap, heading=q.heading+2.84*(rng()-.5);
            const gain=(.70+.54*rng())*(.87+.22*q.bladeHeight);
            const length=(.238+.274*knot+.095*rng())*(1.-.21*q.occlusion)*gain;
            const count=3+Math.floor((max-2)*rng());
            for(let j=0;j<count;j++){
              const az=heading+2.39996323*j+(rng()-.5)*.81;
              const c=Math.cos(az),s=Math.sin(az);
              const offset=spread*(.14+.86*rng()),px=x+c*offset,pz=z+s*offset;
              if(terrain.streamBed(px,pz,.28)||terrain.creekFace(px,pz)<.023) continue;
              const loose=rng(), taller=.60+.54*loose+.15*rng();
              const h=Math.min(.76,length*taller);
              const w=(.0068+.0128*rng())*(.86+.25*q.bladeWidth);
              const lean=.34+.68*rng()+.19*q.laid;
              // Same meadow pigment, allowing the warm young mids and
              // olive shade to interweave instead of baking lime patches.
              const dry=clamp(.24*q.dry+.27*rng()-.11)+(loose<.047?.23:0.);
              const fresh=q.fresh*(1.-.62*dry);
              const tone=.62+.58*rng(), sun=q.bladeSun*(1.-.52*dry);
              const r=(.264+.299*dry+.054*sun+.069*fresh)*tone;
              const g=(.383+.133*dry+.083*sun+.131*fresh)*tone;
              const b=(.091+.184*dry+.013*sun-.046*fresh)*tone;
              emit(px,height(px,pz)-.013,pz,h,c,s,w,lean,r,g,b,rng(),q.occlusion,q.light,
                   .69*q.laid+.31*rng(),rng());
            }
          }
          continue;
        }
        if(config.trailVerge) {
          if(!treadTile||!terrain.pathPatch(bx,bz,tile))continue;
          const fern=config.trailVerge==='fern', rng=normalRng;
          const local=setup(bx,bz,tile,false,true,false,true);
          for(let i=0;i<count;i++) {
            const x=bx+tile*rng(), z=bz+tile*rng();
            const shoulder=terrain.pathVerge(x,z), tread=terrain.pathCore(x,z);
            if(shoulder<.046||tread>.84||(fern&&(tread>.27||shoulder<.24)))continue;
            const fleck=noise(1.61*x+.37*z,1.27*z-.25*x,31);
            const clusters=noise(.76*x-.32*z,.84*z+.31*x,873);
            // Low, irregular fans in gaps between toes and out along the
            // litter margin. A few old fern crowns thread through them.
            const habit=cubic(.028,.29,shoulder)*(1.-cubic(.24,.88,tread));
            const chance=fern?(habit*.28*cubic(.20,.78,clusters)):
                   habit*(.18+.65*cubic(.19,.83,.57*clusters+.43*fleck));
            if(rng()>chance)continue;
            const q=local(x,z);
            const heading=rng()*TAU;
            const youthful=(1.-cubic(.20,.77,tread))*(.48+.52*cubic(.19,.77,clusters));
            const tuft=fern ? .20+.34*youthful : (.051+.238*youthful)*(.68+.55*rng());
            const spread=fern?.058:.087;
            const shoots=(fern?3:2)+Math.floor(rng()*(max-(fern?2:1)));
            for(let j=0;j<shoots;j++){
              const az=heading+2.39996323*j+(rng()-.5)*.51;
              const c=Math.cos(az),s=Math.sin(az);
              const offset=spread*rng(),px=x+c*offset,pz=z+s*offset;
              const work=terrain.pathCore(px,pz);
              if(work>=.855||(fern&&work>.30))continue;
              const factor=(1.-(fern?.20:.78)*cubic(.29,.855,work));
              const reached=tuft*(.53+.67*rng())*factor;
              // A fan anchored at the verge can reach back into an old
              // footprint, but any shoot rooted there is genuinely short.
              const h=fern?reached:Math.min(reached,.042+.258*(1.-cubic(.16,.78,work)));
              const w=fern?(.139+.143*rng())*(.62+.38*youthful):
                      (.0066+.0155*rng())*(.65+.35*youthful);
              const lean=fern?1.07+.38*rng():.58+.59*rng()+.17*tread;
              const tone=.65+.59*rng(), old=cubic(.42,.81,tread)*.53+(rng()<.22?.29:0.);
              emit(px,height(px,pz)-(fern?.013:.011),pz,h,c,s,w,lean,
                   tone*((fern?.225:.277)+.210*old),tone*((fern?.38:.423)+.051*old),
                   tone*((fern?.096:.098)+.119*old),rng(),q.occlusion,q.light,.28+.60*rng(),rng());
            }
          }
          continue;
        }
        // Only woodland tiles need the second pass. Sample interior and
        // corners so the edges of a clearing join up across tile boundaries.
        const woods=woodSeats&&(forest(bx+.5*tile,bz+.5*tile)>.27||
          forest(bx,bz)>.27||forest(bx+tile,bz)>.27||forest(bx,bz+tile)>.27||forest(bx+tile,bz+tile)>.27);
        const woodRng=woods?random(hash(ix,iz,salt^0x53c183)):null;
        if(woods)woodSeats.fill(0);
        const flowerCards=kind==='SWARD'&&!!config.texture;
        const blades=kind==='BLADE'||kind==='ARCH'||kind==='SWARD';
        const sample=setup(bx,bz,tile,kind==='BLOOM'||kind==='SPIKE'||flowerCards,
            blades,kind==='BLOOM'||flowerCards,blades||kind==='LEAF'||kind==='FORB');
        const occupancy=fillBins?new Uint8Array(fillBins*fillBins):null;
        const frontCount=extraFront&&bx+tile> -39&&bx< -29&&bz+tile> -87&&bz< -76?extraFront:0;
        if(seated)seated.fill(0);
        const regular=count+frontCount, usual=regular+(seated?seated.length:0);
        const naturalPass=usual+(woods?woodSeats.length:0);
        const shaded=woods&&protectedFloor&&config.lowWeave;
        const shadeRng=shaded?random(hash(ix,iz,salt^0x46d5f30)):null;
        const attempts=naturalPass+(shaded?woodSeats.length:0),tileEnd=ptr+suppressed+count*max*16;
        for(let i=0;i<attempts;i++) {
          const deep=i>=naturalPass;
          const woodSlot=i-(deep?naturalPass:usual),infill=woodSlot>=0;
          const rng=deep?shadeRng:infill?woodRng:normalRng,slot=infill?-1:i-regular;
          if(infill?(woodSeats[woodSlot]>=2||ptr+suppressed+max*16>tileEnd):
                   (slot>=0&&(seated[slot]||ptr+suppressed+max*16>tileEnd)))continue;
          // A separate seed supplements thin woodland pockets without
          // moving any existing roots or changing relatively full cells.
          let x=infill?bx+((woodSlot%woodSide)+.18+.64*rng())/woodScale:
                slot<0?bx+tile*rng():bx+tile*((slot%fillSide)+.15+.70*rng())/fillSide;
          let z=infill?bz+((woodSlot/woodSide|0)+.18+.64*rng())/woodScale:
                slot<0?bz+tile*rng():bz+tile*((slot/fillSide|0)+.15+.70*rng())/fillSide;
          if(occupancy && slot<0 && i>=scattered) {
            let least=occupancy[Math.floor((x-bx)*binScale)+fillBins*Math.floor((z-bz)*binScale)];
            for(let probe=0;least>0 && probe<2;probe++) {
              const xx=bx+tile*rng(),zz=bz+tile*rng();
              const used=occupancy[Math.floor((xx-bx)*binScale)+fillBins*Math.floor((zz-bz)*binScale)];
              if(used<least){x=xx;z=zz;least=used;}
            }
          }
          if(terrain.streamBed?.(x,z,.28))continue;
          const front=kind==='BLOOM'?foregroundIvory(x,z):0.;
          if(kind==='BLOOM'&&i>=count&&front<.24)continue;
          const q=sample(x,z);
          const woodIndex=woods?((x-bx)*woodScale|0)+woodSide*((z-bz)*woodScale|0):-1;
          if(deep){
            // A second, independent seed only occupies genuinely thin and
            // dark woodland cells. Existing dapple, flowers and blades stay
            // exactly where they were; the new species tolerates shade.
            if(q.wood<.32||q.occlusion<.49||protectedFloor(x,z))continue;
            if(x>-121&&x< -73&&terrain.streamAt) {
              const water=terrain.streamAt(z);
              if(water?.gate>.12&&Math.abs(x-water.x)<water.half+5.25)continue;
            }
            const rock=Math.hypot(height(x+.55,z)-height(x-.55,z),
                                  height(x,z+.55)-height(x,z-.55))/1.1;
            const moisture=.60+.40*cubic(.17,.56,q.moist);
            const wear=cubic(.12,.62,q.bare),dark=cubic(.48,.82,q.occlusion);
            const drift=.50+.50*cubic(.23,.77,noise(.61*x+.14*z,.54*z-.17*x,819731));
            const habitat=cubic(.30,.75,q.wood)*dark*moisture*drift*(1.-cubic(.73,1.04,rock));
            const chance=habitat*(.56+.77*wear);
            if(rng()>chance)continue;
            const shadeHeading=q.heading+(rng()-.5)*2.1;
            const n=4+Math.floor(rng()*(max-3)),tuft=(.080+.120*rng())*(.90+.30*moisture);
            const fan=.89+.44*rng();
            for(let j=0;j<n;j++){
              const a=shadeHeading+(j-.5*n)*.81+.45*rng();
              const c=Math.cos(a),s=Math.sin(a),reach=.022+.075*rng();
              const px=x+c*reach,pz=z+s*reach;
              if(protectedFloor(px,pz)||terrain.streamBed?.(px,pz,.30))continue;
              const brown=rng()<.20, tone=fan*(.68+.54*rng());
              const h=tuft*(.71+.52*rng()),w=.010+.017*rng();
              emit(px,height(px,pz)-.01,pz,h,c,s,w,.42+.76*rng(),
                  (brown?.302:.232)*tone,(brown?.376:.454)*tone,(brown?.113:.099)*tone,
                  rng(),q.occlusion,q.light,q.laid,rng());
            }
            continue;
          }
          if(infill) {
            // Short sedge/fescue follows light and moisture: unbroken crown
            // shade, trodden paths and the stony brook retain exposed earth.
            if(q.wood<.29||q.occlusion>.81||q.bare>.69||(terrain.pathCore?.(x,z)??0)>.17)continue;
            if(x>-121&&x< -73&&terrain.streamAt) {
              const water=terrain.streamAt(z);
              if(water?.gate>.12&&Math.abs(x-water.x)<water.half+5.25)continue;
            }
            const shade=1.-cubic(.38,.82,q.occlusion);
            const colony=cubic(.14,.66,q.light);
            const recovery=cubic(.29,.64,q.wood)*shade*(.52+.48*cubic(.27,.65,q.moist))
              *(.42+.58*colony)*(1.-cubic(.33,.69,q.bare));
            if(rng()>recovery)continue;
          }
          if(slot>=0) {
            // No infill into deep canopy litter, strongly eroded earth, or
            // the stony brook. Cool dapple and both grassy shoulders qualify.
            if(q.bare>=.86 || (q.wood>.58&&q.occlusion>.81))continue;
            const recovery=(.43+.46*q.woodGap+.48*q.shoulder+.28*cubic(.09,.50,q.bare))*
                           (1.-cubic(.56,.86,q.bare));
            if(rng()>recovery)continue;
          }
          const vergeRise=!infill&&(kind==='BLADE'||kind==='ARCH') ? foregroundVergeRise(x,z,q.wood) : 0.;
          if(config.lowWeave) {
            // A separate fan of younger, shorter, tangled leaves around the
            // roots. The upper canopy can bend without opening a hole to soil.
            if(!infill&&rng()>Math.min(1.,q.vigour*.968+.49*q.woodGap+.075*q.shoulder)) continue;
            if(woodIndex>=0)woodSeats[woodIndex]++;
            if(slot<0&&!infill)seated[((x-bx)*fillSide/tile|0)+fillSide*((z-bz)*fillSide/tile|0)]=1;
            const n=3+Math.floor((max-2)*rng());
            const a0=q.heading+2.55*(rng()-.5);
            const tone=.61+.37*rng();
            const baseLength=q.growth*(.354+.342*rng())*mix(1.,q.bladeHeight,.56)*(infill?.87:1.);
            for(let j=0;j<n;j++) {
              const a=a0+(.26+.74*(1.-q.laid))*(j-n*.5)*1.01+.5*rng();
              const c=Math.cos(a),s=Math.sin(a);
              const reach=.011+.069*rng(),px=x+c*reach,pz=z+s*reach;
              const h=baseLength*(.72+.65*rng())*(1.+.47*vergeRise);
              const w=(.0057+.0118*rng())*scale*mix(1.,q.bladeWidth,.67);
              const lean=.34+.78*rng()+.13*q.laid;
              const v=tone*(.72+.53*rng());
              const dry=q.dry*.37+(rng()<.066?.51:0);
              const fresh=q.fresh*(1.-.62*dry);
              emit(px,height(px,pz)-.01,pz,h,c,s,w,lean,(.254+.315*dry+.030*q.bladeSun+.071*fresh)*v,
                  (.383+.14*dry+.049*q.bladeSun+.144*fresh)*v,(.083+.187*dry+.010*q.bladeSun-.047*fresh)*v,
                  rng(),q.occlusion,q.light,q.laid,rng());
            }
          } else if(kind==='BLADE') {
            if(rng()>Math.min(1.,q.vigour+.43*q.woodGap)) continue;
            const n=4+Math.floor(rng()*(max-3));
            const size=q.growth*(.69+.66*rng());
            const golden=clamp(q.dry*.31+.31*rng()-.18);
            const variety=noise(.81*x+.41*z,.64*z-.23*x,997);
            const fine=cubic(.55,.91,variety);
            const curl=1.-cubic(.16,.47,variety);
            const base=rng()*TAU;
            const bending=(.19+.78*q.laid+.10*curl)*(.77+.21*rng());
            const strength=.78+.44*rng();
            for(let j=0;j<n;j++) {
              const a=base+2.39996323*j+(rng()-.5)*1.01;
              const d=q.heading-a-TAU*Math.floor((q.heading-a)/TAU+.5);
              const theta=a+d*bending;
              const c=Math.cos(theta),s=Math.sin(theta);
              const reach=.010+.043*rng(),px=x+c*reach,pz=z+s*reach;
              // Taller, soft blades share a wider ribbon in lush hummocks;
              // tightly rolled fescue remains fine instead of thickening all grass.
              const w=(.0070+.0142*rng())*scale*(1.-fine*.43+.34*curl)*q.bladeWidth;
              const phase=rng();
              const loose=rng();
              const fallen=loose<.071;
              const straw=rng()<(.022+.085*q.dry) || (fallen && rng()<.56);
              const raw=Math.min(1.22,(.18+.96*Math.pow(rng(),1.03))*(1.-.42*fine)+.165*curl);
              const lean=fallen ? 1.21+.068*rng() : mix(raw,1.14+.15*rng(),bending);
              const vigor=mix(q.bladeHeight,1.,fallen?.71:.13*q.laid);
              const h=Math.min(.90,Math.max(.085,size*(.69+.66*rng())*(1.-.115*lean)*(1.+.21*fine-.083*curl)*vigor))*(1.+vergeRise);
              const t=straw ? .76+.20*rng() : golden;
              const gain=(.66+.54*rng())*strength;
              const light=q.bladeSun*(straw?.40:1.);
              const fresh=q.fresh*(straw?.27:1.);
              const r=(.269+.297*t+.060*light+.073*fresh)*gain;
              const g=(.388+.133*t+.092*light+.145*fresh)*gain;
              const b=(.092+.197*t+.017*light-.054*fresh)*gain;
              emit(px,height(px,pz)-.016,pz,h,c,s,w,lean,r,g,b,phase,q.occlusion,
                   q.light*(fallen?.75:1.),q.laid,fract(phase*17.81+golden*4.12));
            }
          } else if (kind==='ARCH') {
            if(rng()>q.vigour*(1.-.67*q.wood)+.28*q.woodGap) continue;
            if(slot<0)seated[((x-bx)*fillSide/tile|0)+fillSide*((z-bz)*fillSide/tile|0)]=1;
            // The crest of a real tussock carries two or three blades
            // swept in the same direction. Keep this sparse physical
            // layer between 3–18 m so the intermediate field does not
            // collapse into stitched planes once the full fescue fades.
            const a=rng()*TAU,d=q.heading-a-TAU*Math.floor((q.heading-a)/TAU+.5);
            const base=a+d*(.13+.59*q.laid),fan=max===1?1:1+Math.floor(max*rng());
            const growth=q.growth*(1.17+.59*rng())*(1.-.21*q.laid)*mix(1.,q.bladeHeight,.93);
            const pale=rng()<(.034+.116*q.dry),tone=.69+.46*rng();
            for(let j=0;j<fan;j++) {
              const theta=base+(j-.5*(fan-1))*(.36+.30*rng());
              const c=Math.cos(theta),s=Math.sin(theta),offset=fan===1?0:.014+.052*rng();
              const px=x+c*offset,pz=z+s*offset;
              const h=Math.min(.86,growth*(.84+.32*rng()))*(1.+.83*vergeRise);
              const w=(.009+.0115*rng())*scale*q.bladeWidth;
              const light=tone*(.86+.25*rng()),over=.72*q.laid+.28*rng();
              emit(px,height(px,pz)-.011,pz,h,c,s,w,.76+.64*rng(),
                   ((pale?.396:.248)+.048*q.bladeSun+(pale?.025:.075)*q.fresh)*light,
                   ((pale?.428:.352)+.082*q.bladeSun+(pale?.051:.146)*q.fresh)*light,
                   ((pale?.182:.101)+.016*q.bladeSun-.048*q.fresh)*light,
                   rng(),q.occlusion,q.light,over,rng());
            }
          } else if (kind==='LEAF') {
            const family=noise(.83*x+.21*z,.78*z-.39*x,3745);
            const odds=(.21+.80*cubic(.18,.77,family))*(1.-.87*q.bare);
            if(rng()>odds) continue;
            const n=3+Math.floor(rng()*(max-2));
            const first=rng()*TAU;
            // Sprouting rosettes sit low; larger mature leaves thread through
            // the sward and read as broad laminae in the reference foreground.
            const mature=cubic(.43,.84,family);
            const size=(.75+.48*rng())*(.196+.106*q.moist)*(1.+.42*q.wood+.34*mature);
            const width=(.029+.052*rng())*(1.+.57*mature)*scale;
            const bright=.60+.54*rng();
            const older=rng()<.08;
            for(let j=0;j<n;j++) {
              const theta=first+2.39996323*j+.43*rng();
              const c=Math.cos(theta),s=Math.sin(theta),reach=.006+.027*rng();
              const px=x+c*reach,pz=z+s*reach;
              const a=j/n;
              const h=size*(.73+.50*rng())*(1.-.19*q.laid);
              const w=width*(.63+.59*rng());
              const lean=Math.min(1.27,.32+.65*a+.30*rng()+.34*q.laid);
              const tone=(.78+.48*rng())*bright;
              const warm=older?.66:q.dry*.36;
              emit(px,height(px,pz)-.015,pz,h,c,s,w,lean,
                (.185+.214*warm+.024*q.fresh)*tone,(.324+.085*warm+.074*q.fresh)*tone,
                (.102+.067*warm-.029*q.fresh)*tone,
                rng(),q.occlusion,q.light,family,a);
            }
          } else if(kind==='FORB') {
            const colony=noise(.94*x+.39*z,.78*z-.38*x,548);
            const odds=(.12+.87*cubic(.23,.71,colony))*q.vigour*(1.-.51*q.laid);
            if(rng()>odds) continue;
            const n=1+Math.floor(max*rng()),a0=rng()*TAU;
            const stemH=q.growth*(.76+.47*rng());
            const spread=(.095+.121*rng())*scale;
            const bright=.78+.49*rng();
            for(let j=0;j<n;j++) {
              const a=a0+2.38*j+.7*rng(),c=Math.cos(a),s=Math.sin(a);
              const reach=.028+.198*rng(),px=x+c*reach,pz=z+s*reach;
              const size=stemH*(.74+.45*rng())*(1.-.39*q.laid);
              const w=spread*(.77+.39*rng());
              const lean=.067+.42*rng()+.23*q.laid;
              const tone=(.77+.41*rng())*bright;
              const dry=.38*q.dry;
              emit(px,height(px,pz)-.013,pz,size,c,s,w,lean,(.211+.19*dry+.031*q.fresh)*tone,
                (.345+.11*dry+.077*q.fresh)*tone,(.118+.078*dry-.028*q.fresh)*tone,rng(),q.occlusion,q.light,
                colony,rng());
            }
          } else if(kind==='CLOVER') {
            const colony=noise(1.81*x+.39*z,1.56*z-.58*x,492);
            const odds=(.21+.78*cubic(.26,.65,colony))*(1.-.91*q.bare);
            if(rng()>odds) continue;
            const n=2+Math.floor((max-1)*rng()),base=rng()*TAU;
            const heightClass=.059+.082*rng()+.041*colony;
            const length=(.026+.037*rng())*(1.+.25*q.moist);
            const tint=.78+.40*rng();
            for(let j=0;j<n;j++) {
              const a=base+2.39996323*j+.57*rng();
              const c=Math.cos(a),s=Math.sin(a);
              const reach=.03+.115*rng(),px=x+c*reach,pz=z+s*reach;
              const h=heightClass*(.62+.81*rng())*(1.-.4*q.laid);
              const w=length*(.77+.39*rng());
              const t=tint*(.81+.40*rng());
              emit(px,height(px,pz)-.008,pz,h,c,s,w,.10+.59*rng(),
                .232*t,.348*t,.139*t,rng(),q.occlusion,q.light,rng(),rng());
            }
          } else if(kind==='THATCH') {
            if(rng()>.45+.39*q.dry+.41*q.laid) continue;
            const n=1+Math.floor(rng()*max);
            for(let j=0;j<n;j++) {
              const a=q.heading+.96*(rng()-.5)+(rng()<.22?TAU*rng():0);
              const c=Math.cos(a),s=Math.sin(a);
              const px=x+.32*(rng()-.5),pz=z+.32*(rng()-.5);
              const h=.085+.33*rng(),w=.0038+.011*rng();
              const y=height(px,pz)+.0065;
              const slope=height(px+c*h,pz+s*h)+.006-y;
              const curve=h*.251*(rng()-.5);
              const arch=height(px+c*h*.5-s*curve,pz+s*h*.5+c*curve)-y-slope*.5+.011+.018*rng();
              const t=.69+.54*rng(),dry=rng();
              emit(px,y,pz,h,c,s,w,slope,(.24+.17*dry)*t,(.32+.061*dry)*t,
                (.106+.096*dry)*t,rng(),q.occlusion,q.light,arch,curve);
            }
          } else if(kind==='SPIKE') {
            const damp=noise(x*.177+.084*z,z*.141-.091*x,7513);
            // Spent heads gather along open woodland margins and in a few
            // wetter swathes, rather than appearing throughout the whole field.
            const ecotone=cubic(.04,.40,q.wood)*(1.-cubic(.48,.82,q.wood));
            const habitat=(.032+.21*q.drift+.75*ecotone+.19*q.bank)*q.vigour
                          *(.14+.86*cubic(.34,.81,damp))*(1.-q.bare);
            if(rng()>habitat)continue;
            const n=2+Math.floor((max-1)*rng()),first=rng()*TAU;
            const harvest=.36+.55*rng(),size=.60+.27*rng()+.15*ecotone;
            for(let j=0;j<n;j++) {
              const a=first+j*2.39996+.51*rng(),c=Math.cos(a),s=Math.sin(a);
              const spread=.018+.152*rng(),px=x+c*spread,pz=z+s*spread;
              const h=size*(.81+.39*rng()),w=.013+.012*rng();
              const ripe=clamp(harvest+.24*(rng()-.5));
              const gain=.87+.21*rng();
              emit(px,height(px,pz)-.014,pz,h,c,s,w,.10+.29*rng(),
                   (.508+.307*ripe)*gain,(.505+.245*ripe)*gain,(.252+.17*ripe)*gain,
                   rng(),q.occlusion,q.light,ripe,rng());
            }
          } else if (kind==='SWARD') {
            if(!infill&&rng()>Math.min(1.,q.vigour*1.07+(config.texture?.28:.42)*q.woodGap)) continue;
            if(woodIndex>=0)woodSeats[woodIndex]++;
            const a=rng()*TAU, c=Math.cos(a),s=Math.sin(a);
            const distant=!!config.texture;
            const w=(.39+.32*rng())*scale*mix(1.,q.bladeWidth,distant?.29:.48);
            const heightGain=mix(1.,q.bladeHeight,distant?.58:.93);
            const h=Math.min(.87,(.88+.52*rng())*q.growth*(1.-.23*q.laid)*heightGain)*(infill?.91:1.);
            const slope=height(x+c*w*.5,z+s*w*.5)-height(x-c*w*.5,z-s*w*.5);
            const tone=.79+.41*rng();
            const bright=q.bladeSun*(distant?.093:.235);
            // Last four far panels are flowering drifts. Use the same
            // world-space supply as the real stems, not a random yellow tint
            // on every distant plant. Other layers keep all sixteen panels.
            const pick=rng(),level=Math.max(q.drift,.94*q.edgeFlowers,.88*q.goldFlowers)*(1.-q.wood*.91)*(1.-q.bare);
            const flowerCard=config.texture && level>.12 && fract(pick*127.1)<.53*level;
            const crownPanel=q.goldFlowers>.38?13+2*Math.floor(pick*2):
                (q.bank>.4||q.edgeFlowers>.38?12+2*Math.floor(pick*2):12+Math.floor(pick*4));
            const panel=config.texture ? (flowerCard?crownPanel:Math.floor(pick*12))
                                       : Math.floor(pick*16);
            const fresh=q.fresh*(distant?.31:1.);
            const phase=rng(), azimuth=q.heading+(rng()-.5)*1.32;
            // Do not emit dark sheet clumps underneath the real shade
            // stand. Both seed draws remain unconditional so no meadow
            // stem or surviving woodland card moves when it is removed.
            const woods=protectedFloor&&!distant?woodlandCover(x,z,q.wood,q.occlusion):0.;
            const sheetCut=.993*cubic(.12,.72,woods);
            if(sheetCut>0. && hash(x*10391|0,z*18773|0,53459)*2.3283064365386963e-10<sheetCut) {
              suppressed+=16;
            } else {
              emit(x,height(x,z)-.026,z,h,c,s,w,slope,tone*(.92+.19*q.dry+.65*bright+.192*fresh),
                   tone*(1.+bright+.419*fresh),q.laid,phase,q.occlusion,
                   .22+.78*q.light,panel,azimuth);
            }
            if(occupancy)occupancy[Math.floor((x-bx)*binScale)+fillBins*Math.floor((z-bz)*binScale)]++;
          } else {
            const flower=kind==='BLOOM';
            const abundance=flower
              ? noise(x*.52+z*.13,z*.47-x*.21,6720)
              : noise(x*.26-z*.17,z*.48+x*.28,524);
            // Colonies extend several metres, with individual stems outside
            // the larger drift. Bloom patches can be warm gold or pale cream.
            const local=cubic(.25,.78,abundance);
            const edge=flower?q.edgeFlowers:0.,gold=flower?q.goldFlowers:0.;
            const colony=Math.max(edge,gold);
            const drift=Math.max(q.drift,.97*colony);
            const supply=flower ? (.078+.23*local+drift*(.32+.54*local)+edge*(.68+.21*local)
                                   +gold*(1.12+.32*local)+1.85*front)
                                : (.14+.84*local);
            const vigour=Math.max(q.vigour,.67*front*(1.-.73*q.bare));
            const probability=supply*vigour*(1.-q.laid*(flower?.58:.86))*(1.-q.wood*.88);
            if(rng()>(colony>0.?Math.min(.999,probability):probability)) continue;
            const extra=flower ? Math.min(max-1,1+Math.floor(drift*(max-1))) : max-1;
            const n=Math.min(max,1+Math.floor((1+extra)*rng()+1.43*edge+2.34*gold+2.13*front));
            const a=rng()*TAU;
            const pale=rng()<(flower?Math.max(.065,.15+.40*q.drift*cubic(.47,.78,abundance)
                +.29*q.wood+.56*q.bank+.80*edge-.27*gold):.31+.13*q.dry);
            const race=flower?0:noise(x*.58+z*.21,z*.46-x*.38,3017);
            // Along the grove, some cream flowers lift clear of the taller
            // blades while their shorter neighbours remain tucked into them.
            const size=q.growth*(flower?1.27+.32*drift:1.34+.23*race+.23*local*q.dry)
                      +Math.max(edge*(.12+.09*local)+gold*(.135+.105*local),front*(.158+.091*local));
            for(let j=0;j<n;j++) {
              const theta=a+2.39996323*j+.52*rng();
              const c=Math.cos(theta),s=Math.sin(theta),reach=.016+(flower?.24:.155)*rng();
              const px=x+c*reach,pz=z+s*reach;
              const h=Math.min(1.09,size*(.82+.48*rng()));
              const lean=flower?.08+.31*rng():.09+.37*rng()+.19*q.laid;
              const warm=rng();
              const w=flower ? (.016+.0128*rng())*(1.+.42*drift+.13*edge+.11*gold)*scale
                             : (.008+.018*rng())*(1.+.18*local*q.dry)*scale;
              let r,g,b;
              if(flower) {
                r=.966+.026*warm;
                g=(pale?.925:.897)+.030*warm;
                b=(pale?.529:.464)+.069*warm;
              } else {
                r=pale?.643:.436+.201*warm;
                g=pale?.611:.485+.124*warm;
                b=pale?.302:.215+.080*warm;
              }
              emit(px,height(px,pz)-.014,pz,h,c,s,w,lean,r,g,b,rng(),q.occlusion,
                q.light*(.84+.16*rng()),flower?Number(pale):race,.12+.81*rng());
            }
          }
        }
      }
      const n=ptr/16;
      cell.geo.instanceCount=n; cell.total=n; cell.mask=0;
      cell.mesh.visible=!!n;
      if(n) {
        bounds(cell,x0,z0);
        if(cast) {
          const g=padRoot+1.35*peak+.116;
          const x1=lo*projectX,x2=(hi+peak)*projectX;
          const z1=lo*projectZ,z2=(hi+peak)*projectZ;
          cell.shadow[0]=x0-g+Math.min(x1,x2);
          cell.shadow[1]=x0+size+g+Math.max(x1,x2);
          cell.shadow[2]=z0-g+Math.min(z1,z2);
          cell.shadow[3]=z0+size+g+Math.max(z1,z2);
        }
        const bb=cell.geo.boundingSphere;
        bb.center.set(x0+.5*size,.5*(lo+hi)+.33,z0+.5*size);
        const margin=kind==='SWARD'?2.01:kind==='ARCH'?peak*1.81+.09:Math.min(1.65,.18+peak*1.47);
        const lift=kind==='SWARD'?1.57:peak*1.19+.1;
        cell.geo.boundingBox.min.set(x0-margin,lo-.29,z0-margin);
        cell.geo.boundingBox.max.set(x0+size+margin,hi+lift,z0+size+margin);
        bb.radius=Math.hypot(size*.70711+margin,.5*(hi-lo)+lift+.29);
        if(compact)cell.geo.instanceCount=0;
        else if(packed)cell.data.version++;
        else {
          cell.data.clearUpdateRanges();
          cell.data.addUpdateRange(0,ptr);
          cell.data.needsUpdate=true;
        }
      }
    }
    const pad=Math.min(1.76,Math.max(config.prewarm??1.04,size*.32));
    const visibleRadius=outer*(kind==='SWARD'?1.119:1.065)+.245;
    const radius=visibleRadius+pad;
    // The test uses conservative bounds for the whole animating stand,
    // including the curled tip. Instancing records stay live behind the eye.
    function cull(x,z,frustum,reset) {
      if(frustum) for(let j=0;j<6;j++) {
        const n=frustum.planes[j].normal;
        extentFactor[j]=Math.abs(n.x)+Math.abs(n.z);
        if(radiusFactor)radiusFactor[j]=Math.sqrt(n.x*n.x+n.z*n.z);
      }
      for(const cell of cells.values()) {
        const geo=cell.geo;
        const u=Math.max(0,Math.abs((cell.tx+.5)*size-x)-size*.5);
        const v=Math.max(0,Math.abs((cell.tz+.5)*size-z)-size*.5);
        const d2=u*u+v*v;
        if(!cell.total || d2>=visibleRadius*visibleRadius) {
          cell.mesh.visible=false;continue;
        }
        const cuts=frustum?crossing(geo.boundingBox,frustum.planes):0;
        if(cuts<0){cell.mesh.visible=false;continue;}
        const whole=!cuts && (!frustum || (u+size)**2+(v+size)**2<(outer*.95)**2);
        const mask=whole?(compact?cell.occupied:1):mayDraw(cell,x,z,frustum.planes,cuts);
        if(compact && mask && mask!==cell.mask) {
          // A shallow guard lets the camera turn or take several steps
          // before the next gather. Reclaim stale coverage in whole groups.
          const stale=cell.mask&~mask;
          let rest=stale;
          for(let i=0;i<5 && rest;i++)rest&=rest-1;
          // A preset jump has no previous frame at this location. Begin at
          // the exact visible subset instead of retaining old guard bands.
          if(reset || (mask&~cell.mask) || rest) {
            const next=!reset && cell.mask && frustum && !whole
                      ? mayDraw(cell,x,z,frustum.planes,cuts,fringe) : mask;
            gather(cell,next);
          }
        }
        cell.mesh.visible=!!(mask&&geo.instanceCount);
        if(!close || !cell.mesh.visible) continue;
        const d=config.focus+(!reset && cell.detailed?.54:0);
        const detailed=d2<d*d;
        if(cell.detailed===detailed) continue;
        cell.detailed=detailed;
        if(packed)continue;
        geo.setAttribute('position',detailed?fine:proto);
        if(collapse) geo.setAttribute('aCollapse',detailed?collapse:proto);
        geo.setIndex(detailed?fineIndices:indices);
      }
      if(packed)flush();
    }
    function near(tx,tz,x,z) {
      const qx=Math.max(0,Math.abs((tx+.5)*size-x)-size*.5);
      const qz=Math.max(0,Math.abs((tz+.5)*size-z)-size*.5);
      return qx*qx+qz*qz<radius*radius;
    }
    function move(x,z) {
      if((ox-x)*(ox-x)+(oz-z)*(oz-z)<pad*pad*.16) return;
      ox=x;oz=z;
      for(const [key,cell] of cells) {
        if(!near(cell.tx,cell.tz,x,z)) {
          cells.delete(key); cell.pending=null; cell.mesh.visible=false; spare.push(cell);
        }
      }
      const a=Math.floor((x-radius)/size),b=Math.floor((x+radius)/size);
      const c=Math.floor((z-radius)/size),d=Math.floor((z+radius)/size);
      for(let j=c;j<=d;j++) for(let i=a;i<=b;i++) {
        const key=i+65536*j;
        if(cells.has(key) || !near(i,j,x,z) ||
            (config.trailVerge&&!terrain.pathPatch(i*size,j*size,size)) ||
            (config.creekFaces&&!terrain.creekFacePatch(i*size,j*size,size)) ||
            (config.woodlandBlades&&!protectedFloor.seedPatch(i*size,j*size,size))) continue;
        const cell=spare.pop()||createCell();
        stream.stage(cell,i,j,size,visibleRadius,fill);
        cells.set(key,cell);
      }
    }
    function dispose() {
      if(!packed)for(const cell of [...cells.values(),...spare]) {
        group.remove(cell.mesh); cell.geo.dispose();
      }
      for(const batch of pages)for(const page of batch) {
        group.remove(page.mesh); page.geo.dispose();
      }
      cells.clear(); spare.length=0; material.dispose();
    }
    return {move,dispose,cull,kind:config.trailVerge||config.creekFaces||config.woodlandBlades?'RESERVE':config.lowWeave?'YOUNG':kind,cells};
  }

  function build(ctx) {
    const T=ctx.THREE||world.THREE;
    const terrain=ctx.terrain||world.MeadowTerrain;
    const group=new T.Group();
    group.name='Meadow / grassland';
    ctx.scene.add(group);
    const low=ctx.quality==='low'||(!ctx.quality && ctx.mobile);
    const mid=!low&&(ctx.quality==='medium'||ctx.mobile);
    const quality=(a,b,c)=>low?c:mid?b:a;
    const atlas=makeAtlas(T,low);
    // Fewer, coarser strokes remain upright after mip reduction, rather
    // than being averaged into the horizontal rim of a single tall strip.
    const distantAtlas=makeAtlas(T,true,true,!low&&!mid);
    bundleMips(atlas,distantAtlas);
    // Raking views can undersample the vertical shape of an oblique tuft.
    // Keep fine silhouette along its long axis using the existing mip chain.
    if(!low) {
      const aniso=Math.min(2,ctx.renderer?.capabilities?.getMaxAnisotropy?.()||1);
      atlas.anisotropy=distantAtlas.anisotropy=aniso;
    }
    const fibres=cuticle(T);
    const grade=groundGrade(T,terrain);
    const setup=createSite(terrain,ctx),keepForestFloor=woodlandFloor(terrain,ctx);
    const sky=world.MeadowSky;
    const clouds=sky&&typeof sky.getCloudPattern==='function'?sky.getCloudPattern(T):null;
    const light=ctx.sunDirection||new T.Vector3(-.44,.69,-.57).normalize();
    const canopy=makeCanopy(T,terrain,light,low,mid);
    ctx.grassOcclusion=canopy.map;
    const shared={
      uTime:{value:0},uLeaves:{value:atlas},uCuticle:{value:fibres},uClouds:{value:clouds},
      uGrade:{value:grade.texture},uGradeOrigin:{value:grade.origin},
      uCanopy:{value:canopy.map.texture},uCanopyOrigin:{value:canopy.map.origin},
      uCanopySpan:{value:canopy.map.span}, uSun:{value:light}
    };
    const layers=[];
    const gl=ctx.renderer&&ctx.renderer.getContext&&ctx.renderer.getContext();
    const coverage=!!(gl && gl.getContextAttributes && gl.getContextAttributes()?.antialias);
    // Test/host budgets do not change seeds, density or animation. Setting
    // clipFescue, clipUnderstory or clipCards to false draws whole patches;
    // packed:false preserves the masks, disabling draw consolidation only.
    const budget=ctx.grassBudget||{};
    const setting=(name,a,b,fallback)=>Number.isFinite(budget[name])?
        Math.min(b,Math.max(a,budget[name])):fallback;
    const high=!low&&!mid;
    const stream=makeStream(setting('streamMs',.15,8,low?.77:high?1.46:1.04));
    function layer(options,model) {
      options.coverage=coverage;
      options.extendedDetail=high&&(options.kind==='BLADE'||options.kind==='THATCH'||
          options.kind==='EAR'||options.kind==='SPIKE'||(options.kind==='SWARD'&&!options.texture));
      // Large High rings gain a little prewarm headroom at sprint speed.
      // Keep the 2.5 m seed patches and their direct buffers; grouping the
      // dense fescues would invalidate more draw data on each turn.
      if(high&&options.kind==='BLADE')options.prewarm=1.48;
      options.packed=budget.packed!==false && (options.kind!=='BLADE'||!!options.lowWeave||!!options.trailVerge||!!options.creekFaces||!!options.woodlandBlades);
      options.fragmentWeather=ctx.renderer?.capabilities?.maxVertexTextures<5
                           && options.kind!=='SWARD' && options.kind!=='THATCH';
      if(options.compact===undefined && options.kind!=='SWARD')
        options.compact=budget.clipUnderstory!==false;
      let reach=1;
      if(options.kind==='SWARD') {
        options.compact=budget.clipCards!==false;
        reach=setting(options.salt===48357?'outerScale':'middleScale',.8,1.25,1);
        options.batch=Math.round(setting('patchScale',1,2,1));
      } else if(options.kind==='BLADE' && !options.lowWeave) {
        reach=setting('nearScale',.85,1.2,1);
      }
      options.inner*=reach; options.outer*=reach;
      layers.push(makeLayer(T,group,terrain,setup,shared,stream,options,model,
        options.woodFill||options.woodlandBlades?keepForestFloor:null));
    }
    // High resolves whole curls before they reach the near sightline.
    // The full-size ring leads the vertex morph; that morph finishes before
    // either topology swaps, with a separate final fade into rooted sward.
    layer({kind:'BLADE',label:'fescues',size:quality(2.5,2.5,2.5),max:quality(10,9,8),salt:98851,
      compact:budget.clipFescue!==false,
      density:quality(99,62,41),inner:quality(13.56,4.1,3.55),outer:quality(19.04,7.05,5.95),
      scale:quality(1.,1.13,1.26),order:2,focus:quality(15.54,1.48,0),fullDetail:quality(13.64,undefined,undefined),
      focusTail:high?.42:undefined,
      detail:low?null:ribbon(false,true)},ribbon(false));
    layer({kind:'BLADE',label:'young meadow grass',size:quality(2.5,2.5,2.5),
      lowWeave:true,woodFill:quality(.33,.40,.48),max:quality(7,6,6),salt:63279,density:quality(58,39,25),
      inner:quality(7.10,2.0,1.42),outer:quality(12.30,3.98,3.28),
      scale:quality(1.,1.16,1.33),order:2},undergrass());
    if(budget.arches!==false)layer({kind:'ARCH',label:'crossing flag leaves',
      size:quality(4.5,4.5,4),max:quality(3,2,1),salt:318921,density:quality(8.15,7.45,7.2),
      inner:quality(22.5,8.65,6.4),outer:quality(37.0,14.75,11.3),
      scale:quality(1.,1.09,1.18),
      order:2,focus:quality(15.16,3.55,0),fullDetail:quality(13.44,undefined,undefined),
      focusTail:high?.42:undefined,
      detail:low?null:archRibbon(true)},archRibbon());
    layer({kind:'LEAF',label:'dock and plantain',size:quality(4,4,4),max:quality(9,8,7),salt:46416,
      density:quality(9.7,7.2,5.2),inner:quality(6.6,5.0,3.8),outer:quality(11,9,6.6),
      scale:quality(1.,1.05,1.16),order:2,focus:quality(5.85,3.,1.62),fullDetail:quality(4.62,undefined,undefined),
      detail:ribbon(true,true)},ribbon(true));
    layer({kind:'FORB',label:'flower meadow herbs',size:quality(6,5,5),max:3,salt:7203,
      density:quality(2.6,2.1,1.85),inner:quality(8.7,7.3,5.4),outer:quality(14.5,12,9.3),
      scale:quality(1.,1.02,1.14),order:2},forb());
    layer({kind:'CLOVER',label:'clover',size:quality(3,3,3),max:quality(6,5,4),salt:93773,
      density:quality(6.7,5.2,3.8),inner:quality(2.8,2.4,1.8),outer:quality(5.4,4.6,3.9),
      order:2},clover());
    layer({kind:'THATCH',label:'fallen blades',size:quality(3,3,3),max:quality(5,4,3),salt:83152,
      density:quality(19,15,12),inner:quality(5.0,2.1,1.9),outer:quality(9.0,4.2,3.7),
      order:2},ribbon(false));
    layer({kind:'BLOOM',label:'buttercups',size:quality(8,8,7),max:quality(6,5,3),salt:400475,
      density:quality(.91,.70,.48),inner:quality(22,16,12),outer:quality(33,26,19),
      scale:quality(1.,1.04,1.12),order:2,focus:quality(7.5,6.45,0),
      detail:low?null:crown(false,true)},crown(false));
    layer({kind:'EAR',label:'sunlit awns',size:quality(7,7,5),max:3,salt:7994,
      density:quality(2.7,2.05,1.25),inner:quality(20,8,5.8),outer:quality(32.4,13,9.3),
      scale:quality(1.,1.02,1.1),order:2,focus:quality(13.2,5.6,0),focusTail:high?.90:undefined,
      detail:low?null:crown(true,true)},crown(true));
    layer({kind:'SPIKE',label:'ripened seedheads',size:7,max:quality(5,4,3),salt:740893,
      density:quality(.25,.19,.122),inner:quality(27.2,11.2,7.8),outer:quality(41.6,17.1,13.4),order:2,
      focus:mid?5.9:9.5,fullDetail:mid?3.9:6.7,detail:low?null:seedSpike(true)},seedSpike());
    // Carry the existing rooted card bed farther beneath the individual
    // blades, but overlap the outer textured layer instead of doubling its
    // world radius. All candidate seeds, heights and densities stay fixed.
    layer({kind:'SWARD',label:'mixed sward',size:quality(8,8,7),max:1,salt:6718,
      density:quality(21.3,16.,12.8),woodFill:quality(.50,.63,.74),inner:quality(28,13,10),outer:quality(43,22.5,17),
      start:quality(3.36,1.1,.60),end:quality(8.04,3.44,2.73),scale:quality(1.,1.11,1.23),order:3},mat());
    layer({kind:'SWARD',texture:distantAtlas,label:'outer meadow',size:quality(17,15,12),max:1,salt:48357,
      density:quality(6.95,5.42,4.1),infill:quality(1.42,.40,0),inner:quality(62,46,32),outer:quality(87,68,50),
      start:quality(18,7.8,5),end:quality(34,16.4,12),scale:quality(.96,1.10,1.27),order:4},mat());
    if(terrain.forest)layer({kind:'BLADE',label:'rooted woodland grass',woodlandBlades:true,
      size:5,max:quality(6,5,5),salt:1877691,density:quality(39,42,45),
      inner:quality(29,24,21),outer:quality(43,35,30),
      focus:quality(15.54,10.05,7.36),fullDetail:quality(13.64,8.85,6.45),
      focusTail:high?.42:undefined,order:2,detail:woodlandRibbon()},undergrass());
    if(terrain.pathVerge&&terrain.pathPatch) {
      // Permanent world locations, full polygons at every admitted range.
      // The layer is absent from ordinary tiles, even with High's wider view.
      layer({kind:'BLADE',label:'rooted trail seedlings',trailVerge:'blade',
        size:5,max:5,salt:174119,density:quality(38,41,44),
        inner:quality(29,25,22),outer:quality(43,38,34),order:2},ribbon(false,true));
      layer({kind:'ARCH',label:'woodland fern fronds',trailVerge:'fern',
        size:5,max:5,salt:942119,density:quality(2.1,1.8,1.65),
        inner:quality(27,24,21),outer:quality(41,36,32),order:2},trailFrond());
    }
    if(terrain.creekFace&&terrain.creekFacePatch) {
      // Only a narrow chunk of the combe needs the long-lived physical
      // blades. No other meadow patch acquires this extra geometry.
      layer({kind:'BLADE',label:'rooted brook shoulder',creekFaces:true,
        size:5,max:6,salt:682117,density:quality(59,64,69),
        inner:quality(33,31,29),outer:quality(56,51,46),order:2},ribbon(false));
    }
    const clip=new T.Matrix4(),lastClip=new T.Matrix4(),frustum=ctx.camera.isCamera?new T.Frustum():null;
    let time=0,px=Infinity,pz=Infinity,revision=ctx.viewRevision;
    function update(dt,t) {
      time=Number.isFinite(t)?t:time+(Number.isFinite(dt)?dt:0);
      shared.uTime.value=time;
      const {x,z}=ctx.camera.position;
      const jump=ctx.viewRevision!==revision || (x-px)**2+(z-pz)**2>1.44;
      px=x; pz=z; revision=ctx.viewRevision;
      grade.update(x,z);
      for(const layer of layers) layer.move(x,z);
      stream.run(x,z,jump);
      canopy.update(x,z,layers,jump);
      if(frustum) {
        ctx.camera.updateMatrixWorld();
        clip.multiplyMatrices(ctx.camera.projectionMatrix,ctx.camera.matrixWorldInverse);
        if(!jump && !stream.stats.loaded && clip.equals(lastClip))return;
        frustum.setFromProjectionMatrix(clip);
        lastClip.copy(clip);
      }
      for(const layer of layers) layer.cull(x,z,frustum,jump);
    }
    update(0,0);
    function dispose() {
      stream.clear();
      for(const layer of layers) layer.dispose();
      ctx.scene.remove(group);
      atlas.dispose(); distantAtlas.dispose(); fibres.dispose(); grade.texture.dispose(); canopy.map.texture.dispose();
      if(ctx.grassOcclusion===canopy.map) delete ctx.grassOcclusion;
    }
    return {update,dispose,group,streamStats:stream.stats};
  }
  world.MeadowGrass={build,gust};
})(window);
