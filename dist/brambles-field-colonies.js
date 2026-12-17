/* Native-scale bramble runners and seed-bearing regrowth at the woodland edge.
 * These indexed, vertex-coloured meshes share one procedural leaflet texture.
 * Roots and morphologies are independent of frame time and quality level. */
(function (world) {
  'use strict';
  const TAU=2*Math.PI, sin=Math.sin, cos=Math.cos;
  const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
  const diff=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const scale=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit=a=>scale(a,1/Math.max(1e-8,Math.hypot(...a)));
  const mix=(a,b,k)=>a+(b-a)*k;
  const clamp=x=>Math.min(1,Math.max(0,x));
  function rng(n) { return () => {n=(n+0x9e3779b9)|0;let v=Math.imul(n^(n>>>16),0x21f0aaad);v=Math.imul(v^(v>>>15),0x735a2d97);return ((v^(v>>>15))>>>0)/4294967296;}; }
  const Y=[0,1,0],X=[1,0,0];
  const palette={twig:[81,71,44],greenTwig:[90,91,48],oldTwig:[87,54,46],
    leaf:[44,68,34],lightLeaf:[56,80,40],youngLeaf:[69,92,47],calyx:[94,93,43],
    fruit:[[41,32,50],[97,38,61],[142,57,51],[119,116,67]]};
  const linear=Array.from({length:256},(_,i)=>{const s=i/255;return s<=.04045?s/12.92:((s+.055)/1.055)**2.4;});
  // A single small, mipmapped cuticle for the real leaflets. Central and
  // lateral veins follow each blade's own longitudinal coordinate. Cane and
  // fruit use the neutral border texel; neither needs another texture/draw.
  function leafSurface(T) {
    const n=128,delta=new Uint8Array(n*n*4),R=rng(0x3486bee5),phase=Array.from({length:16},R);
    const bell=(a,w)=>Math.exp(-a*a/(w*w));
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const at=(x+y*n)*4;
      if(x<3||x>n-4||y<3||y>n-4){delta.fill(255,at,at+4);continue;}
      const t=clamp((y/n-.035)/.93),u=((x/n-.5)/.46),abs=Math.abs(u),side=u<0?0:8;
      const mid=bell(u+.012*sin(t*9),.012+.022*(1-t));
      let veins=0,crease=0,scallop=0;
      for(let j=0;j<7;j++){
        const root=.035+j*.13+.041*phase[side+j],tip=(.10+.11*phase[side+j+1])*(1-.45*root);
        const d=t-root-tip*(.35*abs+.65*Math.pow(abs,.77));
        const w=.004+.003*(1-abs);veins+=bell(d,w);crease+=bell(d-.013,w*1.6);
        scallop+=bell(d-.05,.023)*(1-abs*.28);
      }
      const secondary=bell(sin(68*t-18*abs+.7*sin(17*u)),.12)*(.24+.76*abs);
      const fleck=(R()-.5)*.055,wrinkles=.038*sin(44*u+10*sin(10*t))+.023*sin(81*t+11*u);
      const value=.59+.13*(1-abs)+.41*mid+.28*veins-.13*crease+.095*scallop+.063*secondary+wrinkles+fleck;
      delta[at]=Math.round(255*clamp(value+.047*mid+.022*veins));
      delta[at+1]=Math.round(255*clamp(value+.01));delta[at+2]=Math.round(255*clamp(value-.14*mid-.072*veins));delta[at+3]=255;
    }
    const tex=new T.DataTexture(delta,n,n,T.RGBAFormat);tex.name='Bramble / leaflet cuticle';
    tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true;return tex;
  }
  // The cuticle below is specific to the fruiting rose-family leaves. It
  // has an off-axis primary rib, tapered secondaries and a tiny reticulum,
  // rather than a contrast boost or a change to the seedhead material.
  function brambleCuticle(T){
    const n=256,data=new Uint8Array(n*n*4),R=rng(0x56de5459);
    const bell=(a,w)=>Math.exp(-((a/w)**2));
    for(let i=0;i<n;i++)for(let j=0;j<n;j++){
      const index=(i*n+j)*4;
      if(j<5||i<5||j>=n-5||i>=n-5){data.fill(255,index,index+4);continue;}
      const t=clamp((i/(n-1)-.035)/.93),u=(j/(n-1)-.5)/.46;
      const v=u+.033*sin(t*8.6)*sin(Math.PI*t),off=Math.abs(v);
      const rib=bell(v,.014+.025*(1-t));
      const groove=bell(v+.043*(1-t),.021+.025*(1-t));
      let major=0,side=0,puckers=0;
      for(let k=0;k<8;k++){
        // Each side diverges upward toward a tooth and is staggered a
        // little rather than mirrored through the midrib.
        const origin=.045+k*.106+.010*sin(k*2.7)+(v>0?.015:-.004)*sin(2.2+k*1.6);
        const d=t-origin-(.11+.073*(1-origin))*(.21*off+.79*off**1.50);
        const f=clamp(1.09-.68*off),g=.006+.007*(1-off);
        major+=f*bell(d,g);
        side+=f*bell(d-.025-.007*sin(k*3.48),g*.83)*bell(off-.56,.41);
        puckers+=.053*bell(d-.014,g*1.42)-.043*bell(d+.041,g*2.10);
      }
      const net=sin(110*t+17*sin(v*4.8))*sin(76*v+5.6*sin(t*21.4));
      const facets=.035*sin(t*27+off*11)*sin(16*v-2.22)+.032*sin(t*11-6.3*u);
      const value=.70+.074*(1-off)+.29*rib-.100*groove+.23*major+.099*side+puckers
        +.040*net+.048*(R()-.5)+facets;
      const edge=clamp((off-.63)/.37);
      data[index]=Math.round(255*clamp(value+.052*rib+.040*major-.020*edge));
      data[index+1]=Math.round(255*clamp(value+.024+.019*major-.016*edge));
      data[index+2]=Math.round(255*clamp(value-.085*rib-.051*major-.02*edge));
      data[index+3]=255;
    }
    const tex=new T.DataTexture(data,n,n,T.RGBAFormat);tex.name='Bramble / palmate cuticle';
    tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true;
    tex.needsUpdate=true;return tex;
  }
  function shoot(T,seed,low) {
    const R=rng(seed), leafR=rng(seed^0x592734), fruitR=rng(seed^0x51e9bace);
    const pos=[],colour=[],uv=[],indices=[],ripe=[];
    function vertex(p,rgb,gain=1,u=.007,v=.007) {
      pos.push(...p);uv.push(u,v);
      for(const ch of rgb)colour.push(linear[Math.min(255,Math.max(0,Math.round(ch*gain)))]);
      return pos.length/3-1;
    }
    function ringJoin(a,b) {for(let j=0;j<a.length;j++){let k=(j+1)%a.length;indices.push(a[j],a[k],b[j],a[k],b[k],b[j]);}}
    // The thin side twigs share a contact point with the arched cane. Rails
    // travel along each stem, rather than forming camera-facing crossed strips.
    function tube(points,r0,r1,rgb,sides) {
      let prev;
      for(let j=0;j<points.length;j++) {
        const t=j/(points.length-1),dir=unit(diff(points[Math.min(j+1,points.length-1)],points[Math.max(0,j-1)]));
        const u=unit(cross(dir,Math.abs(dir[1])>.86?X:Y)),v=cross(dir,u),ring=[];
        for(let i=0;i<sides;i++){
          const a=TAU*i/sides,r=mix(r0,r1,t),p=add(add(points[j],u,r*cos(a)),v,r*sin(a));
          ring.push(vertex(p,rgb,(.72+.28*t)*(.95+.06*cos(a))));
        }
        if(prev)ringJoin(prev,ring);prev=ring;
      }
    }
    // Each leaflet has its own pointed tip, a lifted off-axis rib and a
    // crimped margin. Three leaflets on fertile laterals; five on new canes.
    function leaflet(start,az,len,w,lift,bend,roll,rgb,gain) {
      const D=[cos(az),0,sin(az)],S=[sin(az),0,-cos(az)],K=low?9:24;
      const curve=(leafR()-.5)*.24*len,phase=leafR()*TAU,widthVar=.88+.23*leafR();
      const columns=low?[-1,0,1]:[-1,-.38,0,.38,1],C=columns.length;
      const toothRows=low?4:11;
      const root=vertex(start,rgb,gain*.78,.5,.035);let prev=null;
      for(let j=1;j<K;j++) {
        const t=j/K,mid=add(add(start,D,len*t),S,curve*sin(Math.PI*t));
        mid[1]+=len*(lift*t+bend*t*(1-t));
        const shape=Math.pow(sin(Math.PI*Math.pow(t,.79)),.91)*(1.12-.25*t),width=w*shape*widthVar;
        const row=[];
        for(const z of columns){
          const side=Math.sign(z),along=Math.abs(z);
          // A narrow forward tip and shallow gullet per tooth. The left
          // and right edge diverge slightly across the compound leaflet.
          const f=toothRows*t+.17*z+.13*sin(5.1*t+phase+z);
          const serration=(f-Math.floor(f))<.51?1.00:.88;
          const h=along===1?(low?.44+.56*serration:serration):1.;
          const leaf=add(mid,S,z*width*h*(1+side*.093*sin(t*7.+phase)));
          const wash=.095*sin(t*16.8+side*2.61+phase);
          leaf[1]+=width*(.23*(1-along)**1.43+z*roll-.13*along*along+
            wash*along*(.37+.63*along));
          if(along===1&&serration===1){leaf[0]+=D[0]*len*.014;leaf[2]+=D[2]*len*.014;}
          const tone=(.90+.10*t)*(1.04+.095*(1-along)-.085*along+.044*sin(t*10+side+phase));
          row.push(vertex(leaf,rgb,tone*gain,.5+.46*z,.035+.93*t));
        }
        for(let q=0;q<C-1;q++){
          if(prev)indices.push(prev[q],row[q],prev[q+1],row[q],row[q+1],prev[q+1]);
          else indices.push(root,row[q],row[q+1]);
        }
        prev=row;
      }
      const tip=add(start,D,len);tip[1]+=len*lift;
      const tipI=vertex(tip,rgb,gain*.89,.5,.965);
      for(let q=0;q<C-1;q++)indices.push(prev[q],tipI,prev[q+1]);
    }
    function leafNode(node,d,age,count) {
      const R=leafR, rise=.16+.55*R(), length=.088+.043*R();
      const joint=add(node,[cos(d),rise,sin(d)],.035+.026*R());
      const rgb=age>.79?palette.youngLeaf:age>.38?palette.lightLeaf:palette.leaf;
      const gain=.95+.26*R(),petiole=[node,add(add(node,diff(joint,node),.42),[0,-.7,0],.004),joint];
      tube(petiole,.0025,.0013,palette.greenTwig,low?3:4);
      const offsets=count===5?[-1.88,-1.00,0,.98,1.81]:[-1.13,0,1.09];
      for(const a of offsets){
        const main=a===0,sz=main?1.07:(.76+.15*R())*(Math.abs(a)>1.5?.76:1);
        let az=d+a+(R()-.5)*.28,g=length*sz*(.92+.19*R());
        const lift=.05+.45*R()-.34*Math.abs(a)*.53-.42*(1-age);
        leaflet(joint,az,g,g*(.274+.083*R()),lift,.29+.30*R(),(R()-.5)*.95,rgb,gain*(.95+.12*R()));
      }
    }
    // Not red spheres: a dark receptacle carries uneven, joined drupelet
    // caps. Their shaded creases and raised shoulders still read when crouching.
    function berry(p,r,ripeness,yaw,slot) {
      const R=rng(Math.floor(fruitR()*4294967296)), colour=palette.fruit[ripeness];
      // A negative V encodes only the individual ripe fruit, not its calyx
      // or stalk. The clamped texture border still supplies neutral albedo.
      const peel=(p,rgb,gain=1)=>vertex(p,rgb,gain,rgb===colour?.993:.007,
        rgb===colour && ripeness===0?-(slot+1):.007);
      const ry=r*(1.12+.23*R());
      const c=add(p,[.10*cos(yaw),-1,.10*sin(yaw)],ry*.94);
      if(ripeness===0)ripe.push({slot,x:c[0],y:c[1],z:c[2]});
      // Shoulders are a little broader at the stalk; lower fruitlets taper
      // along the receptacle rather than describing a uniform raspberry ball.
      const along=(x,y,z)=>[c[0]+x*r*(1+.12*y),c[1]+y*ry,c[2]+z*r*(1+.11*y)];
      const inset=.89,sides=low?6:8,rows=[];
      const top=peel(along(0,inset,0),colour,.83),base=peel(along(0,-inset,0),colour,.66);
      for(let k=1;k<=3;k++){
        const th=Math.PI*k/4,rr=sin(th)*inset*(1+.09*cos(th)),row=[];
        for(let j=0;j<sides;j++){
          const a=yaw+TAU*j/sides;row.push(peel(along(rr*cos(a),inset*cos(th),rr*sin(a)),colour,.70));
        }rows.push(row);
      }
      for(let j=0;j<sides;j++){
        const k=(j+1)%sides;indices.push(top,rows[0][k],rows[0][j],base,rows[2][j],rows[2][k]);
      }
      ringJoin(rows[0],rows[1]);ringJoin(rows[1],rows[2]);
      const n=low?14:31,edges=low?5:7;
      for(let j=0;j<n;j++){
        const y=1-2*(j+.5)/n,a=yaw+2.39996323*j,rad=Math.sqrt(1-y*y),normal=[rad*cos(a),y,rad*sin(a)];
        const u=unit(cross(Math.abs(y)>.94?X:Y,normal)),v=cross(normal,u),rim=[],shoulder=[];
        const wide=(low?.46:.323)*(.88+.21*R()),gain=.82+.29*R()+.048*normal[1];
        const collar=1.-.15*Math.abs(normal[1]);
        const bulge=low?1.01:1.04;
        for(let h=0;h<edges;h++){
          const angle=TAU*h/edges+j*.81,off=add(scale(u,wide*cos(angle)*collar),v,wide*sin(angle));
          let q=add(scale(normal,.865),off);rim.push(peel(along(q[0],q[1],q[2]),colour,gain*.725));
          if(!low){q=add(scale(normal,bulge),off,.57);shoulder.push(peel(along(q[0],q[1],q[2]),colour,gain*1.12));}
        }
        const tip=add(scale(normal,low?1.06:1.101),u,.018*sin(j*2.39)),tipI=peel(along(tip[0],tip[1],tip[2]),colour,gain*1.21);
        if(!low)ringJoin(rim,shoulder);
        const edge=low?rim:shoulder;for(let h=0;h<edges;h++)indices.push(edge[h],edge[(h+1)%edges],tipI);
      }
      // Reflexed sepals remain attached to the top, not around the equator.
      for(let j=0;j<5;j++){
        const a=yaw+TAU*j/5,D=[cos(a),0,sin(a)],S=[-D[2],0,D[0]];
        const o=add(p,D,.18*r),l=add(add(p,D,.64*r),S,.19*r),v=add(add(p,D,.64*r),S,-.19*r),tip=add(p,D,.98*r);
        l[1]-=.09*r;v[1]-=.09*r;tip[1]+=.21*r;
        const i=peel(o,palette.calyx,.81),j1=peel(l,palette.calyx),k=peel(v,palette.calyx),n=peel(tip,palette.calyx,1.05);
        indices.push(i,j1,k,j1,n,k);
      }
    }
    const nCane=3;let bunches=0,fruitCount=0;
    for(let b=0;b<nCane;b++){
      const fertile=b!==1,a=b*2.39+(.7*R()-.35),rad=.41+.25*R();
      const lean=[cos(a),0,sin(a)],side=[-sin(a),0,cos(a)],base=[.09*(R()-.5),-.025,.11*(R()-.5)],hh=b===0?.85+.24*R():.60+.35*R();
      const end=(b===1?.64:.81)+.13*R(),sweep=(R()-.5)*.51;
      const arc=t=>{const p=add(add(base,lean,rad*(.16*t+.84*t*t)),side,sweep*t*(1-t));p[1]+=hh*(t*(2.40-1.42*t)-Math.pow(t,3)*(.99-end));return p;};
      tube([0,.17,.35,.55,.72,.87,1].map(arc),.0067,.0025,b===1?palette.greenTwig:palette.oldTwig,low?3:5);
      if(!low){
        // Small recurved prickles break only the near silhouette, growing
        // from broad bases on old canes rather than forming uniform spikes.
        for(const [t0,j] of [[.28,1],[.47,-1],[.70,1],[.81,-1]]){
          const t=t0+.017*sin(a*8+t0*6),p=arc(t),out=add(lean,side,j*.82),q=add(p,out,.006);
          const tip=add(q,out,.008);tip[1]-=.006;p[1]-=.006;q[1]+=.004;
          const base=add(p,side,.0028),other=add(p,side,-.0028);
          const k=vertex(q,palette.twig,1.14),l=vertex(base,palette.oldTwig),r=vertex(other,palette.oldTwig,.8),end=vertex(tip,palette.oldTwig,1.23);
          indices.push(k,l,end,k,end,r,l,r,end);
        }
      }
      const n=fertile?4:5,side0=R()<.5?1:-1;
      for(let j=0;j<n;j++){
        const t=.32+(.64/n)*(j+.3+.38*R()),d=a+side0*(j%2?-1:1)*(.87+.4*R());
        const base=arc(t),lateral=.07+.085*R();
        const top=add(base,[cos(d),.53+.47*R(),sin(d)],lateral);
        tube([base,top],.0042,.0027,palette.twig,low?3:4);
        leafNode(top,d,t,!fertile||j<=1?5:3);
        if(j%2===1||(!fertile&&j===2))
          leafNode(add(base,diff(top,base),.46+.085*(j%2)),d+1.92,t*.87,3);
        if(fertile&&(j===2||j===3)){
          const stem=add(top,[cos(d+.87),.43,sin(d+.87)],.048+.025*R());
          tube([top,stem],.0023,.0015,palette.greenTwig,3);
          const nFruit=j===3?4:3,phase=R()*TAU,ripeness=R();
          for(let f=0;f<nFruit;f++){
            const yaw=phase+f*2.48,drop=.022+.040*R()+.015*(f===0);
            const hang=add(stem,[cos(yaw),-.21,sin(yaw)],.026+.023*R());
            const end=add(hang,[.21*cos(yaw),-1,.21*sin(yaw)],drop);
            tube([stem,hang,end],.00145,.00105,palette.greenTwig,3);
            const stage=clamp(ripeness+.45*(R()-.5)+.2*(f-1));
            // The terminal flower sets first. Adjacent berries on one
            // lateral can still be red or green when the terminal is ripe.
            const k=j===3&&f===0?0:stage<.39?0:stage<.60?1:stage<.82?2:3;
            const size=(k===0?.014:k===3?.0092:.0118)*(.90+.20*R());berry(end,size,k,yaw,fruitCount++);
          }bunches++;
        }
      }
      // Folded new growth at the tip and short petioles at its heel keep
      // the exposed arch from reading as a bare rod with glued-on fruit.
      const tip=arc(.99),d=a+.5*sin(a*3);
      leaflet(tip,d,.073,.018,.58,.40,.39,palette.youngLeaf,1.07);
      leaflet(arc(.97),d-.79,.057,.013,.88,.25,-.61,palette.youngLeaf,1.03);
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colour,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();g.boundingSphere.radius+=.04;
    g.userData={fruitCount,bunches,ripe};return g;
  }
  // Straw-coloured foxtail heads over small leafy regrowth. The glossy part
  // of the berry material is deliberately not used here: dry grains and
  // chest-height shade foliage need to stay matte even against dark crowns.
  // Dry heads range from honey to pale flax. The cooler, paler pigment
  // on the husk shoulders is what stands out over the shaded olive leaves.
  const seedPalette=[[213,187,94],[231,207,114],[239,219,129],[201,172,78],[223,199,105]];
  const shrubPalette=[[54,73,31],[68,87,38],[76,99,42],[91,112,50],[105,124,60]];
  function edgeGeometry(T,seed,low,woody) {
    const R=rng(seed),positions=[],indices=[],colors=[],uv=[];
    function vertex(p,rgb,k=1,u=.007,v=.007){
      positions.push(...p);uv.push(u,v);
      for(const c of rgb)colors.push(linear[Math.min(255,Math.round(c*k))]);
      return positions.length/3-1;
    }
    function join(a,b){
      for(let j=0;j<a.length;j++){
        const k=(j+1)%a.length;indices.push(a[j],a[k],b[j],a[k],b[k],b[j]);
      }
    }
    function frame(target){
      const D=unit(target),side=unit(cross(Math.abs(D[1])>.9?X:Y,D));
      return [D,side,cross(D,side)];
    }
    function tube(pts,r0,r1,colour,sides=3){
      let prev;
      for(let k=0;k<pts.length;k++){
        const t=k/(pts.length-1),radius=mix(r0,r1,t),row=[];
        const [,U,V]=frame(diff(pts[Math.min(pts.length-1,k+1)],pts[Math.max(0,k-1)]));
        for(let j=0;j<sides;j++){
          const angle=TAU*j/sides,p=add(add(pts[k],U,radius*cos(angle)),V,radius*sin(angle));
          row.push(vertex(p,colour,.79+.21*t+.1*cos(angle)));
        }
        if(prev)join(prev,row);prev=row;
      }
    }
    function blade(base,az,len,w,lift,sag,roll,colour,k,broad){
      const D=[cos(az),0,sin(az)],S=[sin(az),0,-cos(az)];
      const n=broad?(low?5:9):(low?4:6),bow=(R()-.5)*len*(broad?.42:.58),phase=R()*TAU;
      const start=vertex(base,colour,k*.78,.5,.035);let prev;
      for(let j=1;j<n;j++){
        const t=j/n,p=add(add(base,D,t*len),S,bow*sin(Math.PI*t));
        p[1]+=len*(lift*t+sag*t*(1-t));
        const bend=sin(Math.PI*Math.pow(t,.8));
        const r=w*(broad?Math.pow(bend,.88):bend*.54+.30*(1-t)),rib=(broad?.21:.35)*r;
        const pop=broad&&j%2===0?.85:1,row=[];
        for(let s=-1;s<=1;s++){
          const q=add(p,S,s*r*pop);q[1]+=s===0?rib:r*(s*roll-.12+.21*sin(14*t+s*1.6+phase));
          row.push(vertex(q,colour,k*(s===0?1.13:s<0?.91:1.04)*(.9+.15*t),.5+.46*s,.035+.93*t));
        }
        if(!prev)indices.push(start,row[0],row[1],start,row[1],row[2]);
        else for(let j=0;j<2;j++)indices.push(prev[j],row[j],prev[j+1],row[j],row[j+1],prev[j+1]);
        prev=row;
      }
      const tip=add(base,D,len);tip[1]+=lift*len;
      const end=vertex(tip,colour,k*1.06,.5,.965);
      indices.push(prev[0],end,prev[1],prev[1],end,prev[2]);
    }
    function head(base,direction,len,r,colour,tint){
      const rand=rng(Math.floor(R()*4294967296));
      const [D,U,V]=frame(direction),twist=rand()*TAU,arc=(rand()-.5)*.24*len;
      const shellR=rng(Math.floor(rand()*4294967296));
      const axis=t=>add(add(base,D,len*t),U,arc*t*t);
      const flare=t=>.17+.87*Math.pow(Math.sin(Math.PI*Math.pow(clamp(t),.77)),.58);
      const seed=(p,k)=>vertex(p,colour,k*tint,.993,.007);
      const fan=(ring,p,tail=false)=>{
        for(let j=0;j<ring.length;j++){
          const k=(j+1)%ring.length;
          if(tail)indices.push(p,ring[k],ring[j]);else indices.push(ring[j],ring[k],p);
        }
      };
      function body(sides,sections,size){
        let last;
        for(let k=0;k<=sections;k++){
          const t=k/sections,p=axis(t),row=[],phase=.21*(k%2);
          for(let j=0;j<sides;j++){
            const a=TAU*(j+phase)/sides+twist,rr=r*size*flare(t)*(.94+.13*shellR());
            // The body is a core, not the finished silhouette. Keep seed
            // shoulders above it on every side, even in Smooth mode.
            const shade=low ? .73+.185*t+.13*shellR() : .46+.21*t+.14*shellR();
            row.push(seed(add(add(p,U,rr*cos(a)),V,rr*sin(a)),shade));
          }
          if(last)join(last,row);else fan(row,seed(axis(-.012),.60),true);
          last=row;
        }
        fan(last,seed(axis(1.015),low?.89:.74));
      }
      function glume(t,a,q,small){
        const rad=add(scale(U,cos(a)),V,sin(a));
        const belt=add(scale(U,-sin(a)),V,cos(a));
        const rim=r*flare(t)*q,ell=len*(.090+.045*rand())*(.73+.27*flare(t));
        const root=add(axis(t-.031),rad,rim*(small?.74:.43));
        const tip=add(add(axis(t),rad,rim*1.07),D,ell*.60);
        const tilt=add(add(tip,belt,(rand()-.5)*rim*.35),rad,rim*(.04+.09*rand()));
        const stem=unit(diff(tilt,root)),b=unit(cross(stem,rad)),s=cross(stem,b);
        const crossSize=r*((small?.23:.205)+.11*rand())*(.50+.50*flare(t));
        const ochre=.80+.25*rand()+.085*t,layers=small?[.51]:[.30,.64];
        const sides=4,phase=rand()*.65;
        let last;
        for(const u of layers){
          // Convex paired husks, slightly inflated on the exposed shoulder
          // instead of one flat triangle laid on a full-radius cylinder.
          const row=[],c=add(root,diff(tilt,root),u);
          for(let j=0;j<sides;j++){
            const w=TAU*j/sides+phase,k=(u>.5?1:.72)*crossSize;
            const p=add(add(c,b,k*cos(w)),s,k*sin(w)*(.78+.18*u));
            row.push(seed(p,ochre*(.85+.15*u+.105*sin(w))));
          }
          if(last)join(last,row);else fan(row,seed(root,ochre*.65),true);
          last=row;
        }
        const end=seed(tilt,ochre*1.11);fan(last,end);
        // Small recurved awns, using three world-facing fins capped at the
        // same tip. No camera-facing plane or bright opaque line from afar.
        if(!small&&(rand()<.48||t>.9)){
          const stem=add(add(tilt,D,-ell*.21),rad,-crossSize*.40);
          const v=add(add(stem,D,len*(.067+.081*rand())),rad,r*(.27+.38*rand()));
          const curl=add(add(stem,diff(v,stem),.53),rad,r*.10);
          const bristle=(.014+.014*rand())*r;
          const id=seed(stem,ochre*.77),top=seed(v,ochre*.95);
          const elbows=[seed(add(curl,b,bristle),ochre),seed(add(curl,b,-bristle),ochre),seed(add(curl,s,bristle*.87),ochre*.97)];
          for(const j of elbows){indices.push(id,j,top);}
        }
      }
      if(low){
        body(6,7,.80);
        // Actual convex four-sided seed shoulders ring the whole head.
        // These are a low-budget volume, not camera cards, for Smooth and
        // distant High; the alternating heights keep the head from striping.
        for(let j=0;j<18;j++){
          const t=.035+.91*(j+(.14+.65*rand()))/18;
          glume(t,twist+j*2.39996323,.93+.09*rand(),true);
        }
        return;
      }
      body(6,7,.64);
      // Uneven helical whorls overlap longitudinally around the whole head.
      // Ring count / rotation variations break the manufactured silhouette.
      const bands=9+(rand()<.50?0:1);
      for(let j=0;j<bands;j++){
        const count=j===bands-1?3:(r>.021?5:4);
        const phase=twist+j*(.64+.08*sin(j*2.21))+.30*rand();
        for(let k=0;k<count;k++){
          const t=(j+.26+.46*rand())/bands;
          glume(t,phase+TAU*(k+.28*(rand()-.5))/count,.92+.19*rand(),false);
        }
      }
      // A few separate smaller scales form the irregular pointed tip.
      for(let j=0;j<3;j++)glume(.950+.020*rand(),twist+2.4*j,.73+.14*rand(),false);
    }
    let culms=0,heads=0,leaves=0;
    if(!woody){
      const n=7+Math.floor(R()*3),sideSeed=R()*TAU;
      for(let j=0;j<n;j++){
        // Adjacent stems share a hidden clump, never the exact inclination.
        const bearing=sideSeed+j*2.40+(R()-.5)*.64,r=.07+.5*Math.sqrt((j+.2)/n)*(.66+.62*R());
        const root=[r*cos(bearing),-.14,r*sin(bearing)],h=.96+.54*R(),lean=.06+.46*Math.pow(R(),1.42),turn=bearing+(R()-.4)*2.1;
        const A=[cos(turn),0,sin(turn)],B=[-sin(turn),0,cos(turn)],bend=(R()-.5)*.18;
        const stem=t=>{
          const p=add(add(root,A,lean*(.34*t+.66*t*t)),B,bend*t*(1-t));p[1]+=h*(t+.14*t*(1-t));return p;
        };
        const nseg=low?4:6;
        tube(Array.from({length:nseg+1},(_,k)=>stem(k/nseg)),.0049,.0026,palette.greenTwig,low?3:4);
        culms++;
        const side=j%2===0?1:-1;
        for(let k=0;k<3;k++){
          const t=.28+.167*k+.079*R(),a=turn+side*(1-2*(k%2))*(.67+.94*R());
          blade(stem(t),a,.16+.29*R(),.012+.019*R(),-.35+.43*R(),1.04+.56*R(),(R()-.5)*.9,shrubPalette[1+(k%2)],.83+.24*R(),false);
          leaves++;
        }
        if(j!==n-1||R()<.60){
          const end=stem(.999),D=diff(end,stem(.87));
          const height=.167+.12*Math.pow(R(),.78),width=(.014+.014*R())*(.87+.29*R());
          head(end,D,height,width,seedPalette[Math.floor(R()*seedPalette.length)],.90+.17*R());heads++;
        }
      }
    }else{
      const az=R()*TAU,n=6+Math.floor(R()*3);
      for(let j=0;j<n;j++){
        const a=az+2.39996*j+(R()-.5)*.61,len=.29+.42*R(),h=.31+.55*R(),wind=(R()-.5)*.31;
        const D=[cos(a),0,sin(a)],S=[-sin(a),0,cos(a)];
        const root=add([0,-.08,0],D,.07+.22*R()),branch=t=>{
          const p=add(add(root,D,len*t*t),S,wind*t*(1-t));p[1]+=h*(t*1.7-.69*t*t);return p;
        };
        tube([0,.27,.54,.79,1].map(branch),.0075,.0029,j%2?palette.oldTwig:palette.twig,low?3:4);
        for(let k=0;k<4;k++){
          const t=.28+.172*k+.04*R(),p=branch(t),b=a+(k%2?1:-1)*(.73+.64*R());
          const e=add(p,[cos(b),.39+.65*R(),sin(b)],.072+.102*R());
          tube([p,e],.0032,.0020,palette.greenTwig);
          for(const d of [-.69,0,.73]){
            const hue=Math.min(4,Math.floor((k*.46+R()*2.2))),n=.11+.147*R();
            blade(e,b+d+(R()-.5)*.24,n*(d===0?1:.75),n*(.24+.14*R()),-.61+.65*R()+t*.18,.69+.74*R(),(R()-.5)*1.25,shrubPalette[hue],.77+.39*R(),true);
            leaves++;
          }
        }
      }
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();g.boundingSphere.radius+=.13;
    g.userData={culms,heads,leaves};return g;
  }
  function edgePockets(terrain){
    const R=rng(0x7365da24),out=[];
    function put(x,z,woody,s){
      const a=R()*TAU,j=Math.floor(R()*2);
      if(!terrain.streamBed?.(x,z,.85))out.push({x,z,y:terrain.height(x,z),a,variant:j+(woody?2:0),s});
    }
    // Put these on the open shoulder, not in the flowered meadow or in
    // uniform bands. Each clump is a stated world-space planting, not a
    // screen-space decoration; two secondary, quieter colonies are nearby.
    const beds=[
      [-35.72,-79.61,.98],[-36.15,-80.66,.86],[-35.28,-80.63,.93],[-36.09,-83.12,1.02],
      [-35.28,-83.93,.90],[-34.02,-85.01,.93],[-33.86,-87.13,1.05],[-33.35,-88.55,.91],
      [-34.83,-88.08,.83],[-33.50,-91.3,.81],[-33.52,-81.84,.77],[-31.67,-87.4,.71],
      [-20.95,-105.85,.88],[-22.4,-107.6,1.08],[-24.5,-109.08,.98],
      [85.45,-2.14,.86],[83.85,-3.39,.94],[82.8,-4.5,1.02]
    ];
    put(-35.03,-79.81,true,1.16);put(-35.58,-81.2,true,1.19);put(-33.38,-85.6,true,1.08);
    for(const [x,z,s] of beds){
      put(x,z,false,s);
      if(R()<.84)put(x+(.65-R())*2,z+.90+R()*.48,true,s*(.76+.31*R()));
    }
    return out;
  }
  // Contact follows the unanimated root. The same flex applies to wood,
  // leaves and fruit, with the socket fixed close to the ground.
  const NO_FLEX={x:0,z:0};
  const flexWeight=h=>{const t=clamp((h-.12)/.87);return t*t*(3-2*t);};
  function flex(ctx,row){
    if(!row.contact)return NO_FLEX;
    const p=ctx.vegetationContact?.bend?.(row.contact.id);
    return p&&Number.isFinite(p.x+p.z)?p:NO_FLEX;
  }
  const flexGLSL=`
    #ifdef USE_INSTANCING
      vec2 rightStem=instanceMatrix[0].xz,forwardStem=instanceMatrix[2].xz;
      float metres=max(.00001,dot(rightStem,rightStem));
      vec2 flexLocal=vec2(dot(rightStem,shrubFlex),dot(forwardStem,shrubFlex))/metres;
      float flexWeight=smoothstep(.12,.99,position.y);
      transformed.xz+=flexLocal*flexWeight;
      transformed.y-=.184*length(flexLocal)*flexWeight*flexWeight;
    #endif
  `;
  function moveAttr(g,count,T){
    g.setAttribute('shrubFlex',new T.InstancedBufferAttribute(new Float32Array(count*2),2).setUsage(T.DynamicDrawUsage));
  }
  function writeFlex(ctx,row,mesh,index,publish){
    const b=flex(ctx,row),scale=ctx.reducedMotion?.54:1.;
    const attr=mesh.geometry.getAttribute('shrubFlex'),x=Math.fround(b.x*scale),z=Math.fround(b.z*scale);
    if(attr.getX(index)===x&&attr.getY(index)===z)return;
    attr.setXY(index,x,z);
    if(publish){attr.addUpdateRange(index*2,2);attr.needsUpdate=true;}
  }
  function shrubContact(list,ctx){
    const size=5,bins=new Map();
    for(const a of list){
      if(!a.contact)continue;
      const k=Math.floor(a.x/size)+Math.floor(a.z/size)*1024;
      let s=bins.get(k);if(!s)bins.set(k,s=[]);s.push(a.contact);
    }
    function query(x,z,radius,out){
      const pad=radius+1.5;
      for(let j=Math.floor((z-pad)/size);j<=Math.floor((z+pad)/size);j++)
        for(let i=Math.floor((x-pad)/size);i<=Math.floor((x+pad)/size);i++){
          const cell=bins.get(i+j*1024);if(!cell)continue;
          for(const a of cell){
            const r=radius+a.radius;
            if((x-a.x)**2+(z-a.z)**2<=r*r)out.push(a);
          }
        }
    }
    let driver=null,drop=null;
    return {
      update(){
        const next=ctx.vegetationContact;
        if(!next||driver===next||!next.addProvider)return;
        drop?.();driver=next;drop=next.addProvider('shrub',query);
      },
      dispose(){drop?.();drop=null;driver=null;}
    };
  }
  function buildEdge(ctx,texture,cover){
    const {THREE:T,scene,camera,terrain}=ctx,low=ctx.quality==='low',list=edgePockets(terrain);
    const group=new T.Group();group.name='Woodland apron / straw spikes and regrowth';scene.add(group);
    const mat=new T.MeshPhongMaterial({map:texture,vertexColors:true,side:T.DoubleSide,shininess:14,specular:0x10120d});
    const uClock={value:0};
    mat.onBeforeCompile=shader=>{
      shader.uniforms.uBladeClock=uClock;
      shader.vertexShader='attribute vec2 shrubFlex;\nuniform float uBladeClock;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 clump = instanceMatrix[3].xz;
          float s = sin(uBladeClock*1.7 + dot(clump,vec2(.38,.17)) + 1.65*position.x)
                    + .3*sin(uBladeClock*2.7 + clump.y*.31);
          float h = max(0.,position.y);
          transformed.xz += vec2(.021,.008) * h*h * s;
        #endif
        ${flexGLSL}`);
      shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
        float wrap = 1.-abs(normal.z);
        reflectedLight.indirectDiffuse += diffuseColor.rgb * (.043 + .032*wrap);
        if(vMapUv.x > .976 && vMapUv.y < .025){
          // Thin dry husks scatter skylight through their fibre. Keep the
          // lit ridges pale in canopy shadow but hold a shoulder on the sun
          // patch so that the lightest flax heads do not clip to white.
          vec3 baseDry = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
          vec3 dry = baseDry + diffuseColor.rgb * (.48+.225*wrap);
          float peak = max(dry.r,max(dry.g,dry.b));
          dry *= 1.-.39*max(0.,peak-.57)/max(.001,peak);
          reflectedLight.indirectDiffuse += dry-baseDry;
        }`);
    };
    const mesh=Array.from({length:low?4:8},(_,id)=>{
      const j=id%4,coarse=low||id>=4;
      const g=edgeGeometry(T,0x52ab5f70+j*1983467,coarse,j>=2);
      moveAttr(g,Math.max(1,list.length),T);
      const m=new T.InstancedMesh(g,mat,Math.max(1,list.length));
      m.count=0;m.name=(j>=2?'Leafy edge shrub':'Seedhead clump')+(coarse?' / coarse':' / detailed');
      m.receiveShadow=true;m.instanceMatrix.setUsage(T.DynamicDrawUsage);group.add(m);return m;
    });
    for(const o of list)if(o.variant>=2)o.contact={
      id:'edge:'+o.x.toFixed(5)+':'+o.z.toFixed(5),x:o.x,z:o.z,
      yMin:o.y+.12*o.s,yMax:o.y+.99*o.s,radius:.72*o.s,
      stiffness:.68,maxBend:.56
    };
    const stamp=new T.Object3D(),live=[];let lastX=Infinity,lastZ=Infinity,lastZoom=0;
    function update(t){
      t=Number.isFinite(t)?t:0;uClock.value=ctx.reducedMotion?0:t;
      const {x,z}=camera.position,fov=camera.fov||58;
      if(cover)mat.color.setScalar(1.02-.18*cover(x,z,t));
      if((x-lastX)**2+(z-lastZ)**2<.09&&Math.abs(fov-lastZoom)<1){
        for(const row of live)writeFlex(ctx,row,row.mesh,row.instance,true);
        return;
      }
      live.length=0;
      lastX=x;lastZ=z;lastZoom=fov;
      const zoom=Math.min(1.35,Math.max(1,58/fov)),far=(low?26:37)*zoom,fade=(low?16:24)*zoom,rr=far*far;
      for(const m of mesh)m.count=0;
      for(const row of list){
        const dd=(row.x-x)**2+(row.z-z)**2;if(dd>=rr)continue;
        const a=clamp((far-Math.sqrt(dd))/(far-fade)),s=row.s*a*a*(3-2*a);
        stamp.position.set(row.x,row.y,row.z);stamp.rotation.y=row.a;stamp.scale.setScalar(s);stamp.updateMatrix();
        // Tall heads hold the fine husks through the near woodland walk.
        // Beyond the hysteresis band both meshes keep the same stem, axial
        // taper and straw palette; only the number of grains falls off.
        const detailLimit=(row.variant<2?(row.detail?10.2:9.3):(row.detail?9.8:8.6))*zoom;
        row.detail=!low&&dd<detailLimit*detailLimit;
        const m=mesh[row.variant+(low||row.detail?0:4)],slot=m.count++;
        m.setMatrixAt(slot,stamp.matrix);writeFlex(ctx,row,m,slot,false);
        if(row.contact){row.mesh=m;row.instance=slot;live.push(row);}
      }
      for(const m of mesh){
        m.visible=m.count>0;if(!m.visible)continue;
        m.instanceMatrix.clearUpdateRanges();m.instanceMatrix.addUpdateRange(0,16*m.count);
        const motion=m.geometry.getAttribute('shrubFlex');
        motion.clearUpdateRanges();motion.addUpdateRange(0,2*m.count);motion.needsUpdate=true;
        m.instanceMatrix.needsUpdate=true;m.computeBoundingSphere();m.boundingSphere.radius+=.42;
      }
    }
    update(0);
    return {group,list,update,dispose(){scene.remove(group);mesh.forEach(m=>{m.geometry.dispose();m.dispose();});mat.dispose();}};
  }
  function scatterBramble(terrain,ctx,stands){
    // Separate stream: original pockets, colliders and picked IDs must not
    // change when we add a new generation of seeded natural colonies.
    const R=rng(0x5ba331e9),centres=[],remaining=[18,18,29];
    const trunks=new Map(),cell=5;
    for(const tree of (ctx?.trees?.trees||world.MeadowTreePositions||[])){
      const {x,z,trunk}=tree;
      if(x< -230||x>230||z< -406||z>122||!(trunk>0.))continue;
      const r=Math.min(1.95,.94+trunk*.92);
      const key=Math.floor(x/cell)+1024*Math.floor(z/cell);
      let row=trunks.get(key);if(!row)trunks.set(key,row=[]);
      row.push([x,z,r*r]);
    }
    function blocked(x,z){
      if((terrain.pathVerge?.(x,z)??0)>.024||(terrain.pathCore?.(x,z)??0)>.022||
         terrain.streamBed?.(x,z,1.08)||terrain.creekFace?.(x,z)>.30)return true;
      for(let j=Math.floor((z-1.95)/cell);j<=Math.floor((z+1.95)/cell);j++)
        for(let i=Math.floor((x-1.95)/cell);i<=Math.floor((x+1.95)/cell);i++){
          const row=trunks.get(i+1024*j);if(!row)continue;
          for(const [a,b,r2] of row)if((x-a)**2+(z-b)**2<r2)return true;
        }
      return false;
    }
    const height=terrain.height;
    function bed(x,z,field=false){
      if((field?(x<-224||x>224||z<-397||z>114):(x<-220||x>220||z<-390||z>110))||blocked(x,z))return null;
      const y=height(x,z);
      const dx=height(x+.64,z)-height(x-.64,z),dz=height(x,z+.64)-height(x,z-.64);
      const grade=Math.hypot(dx,dz)/1.28;
      if(!Number.isFinite(y+grade)||grade>.63||(terrain.bare?.(x,z)??0)>.83)return null;
      // Grow far enough back from authored treads, trunks and the wet bed
      // that the crown does not hang across a walking route. At least one
      // side still gives a standing player a gentle approach.
      let open=false;
      for(let i=0;i<8;i++){
        const a=i*TAU/8,ex=x+cos(a)*1.20,ez=z+sin(a)*1.20;
        if((terrain.pathVerge?.(ex,ez)??0)>.040||terrain.streamBed?.(ex,ez,.8))return null;
        if(!open&&!blocked(ex,ez)&&Math.abs(height(ex,ez)-y)<.50)open=true;
      }
      return open?{x,z,y:y-.014,grade,dx,dz}:null;
    }
    for(let i=0;i<3000&&remaining.some(Boolean);i++){
      // Points are continuous in world space; this rejection sampler has
      // no planting grid. Broad soil moisture plus small holes in canopy
      // select meadow pockets, transitional brambles and fewer dark canes.
      // The starting meadow also gets one off-axis discovery, well away
      // from its signature view; its exact cluster is chosen the same way.
      const firstField=i<48&&remaining[0]===18;
      const x=firstField?16+17.*R():-219+438*R(),z=firstField?18+18.*R():-386+493*R();
      const f=terrain.forest(x,z), wet=terrain.humidity(x,z), roll=R();
      const habitat=f<.055?0:f<.90?1:2;
      if(!remaining[habitat]||wet<.14||wet>.975||roll>(habitat===0?.81:habitat===1?.83:.44))continue;
      if((x+33.3)**2+(z+78.)**2<13*13||
         (x+91.)**2+(z+88.)**2<13*13||
         (x-92.)**2+(z+4.4)**2<12*12)continue;
      // Leave long quiet stretches without hiding the new fruits right
      // behind an existing thicket. The second limit bounds cumulative
      // near-scene cost without making plants appear in camera-relative slots.
      const spacing=(habitat===0?22.:habitat===1?17.:21.)+9.*R();
      if(centres.some(p=>(x-p.x)**2+(z-p.z)**2<spacing*spacing))continue;
      let local=0,close=false;
      for(const p of stands){
        const d=(x-p.x)**2+(z-p.z)**2;
        if(d<6.9*6.9){close=true;break;}
        if(d<47*47)local++;
      }
      if(close||local>16)continue;
      const root=bed(x,z);
      if(!root)continue;
      // Sweep companions along a loose local fan, with separated roots
      // and variable heights, rather than drawing a circle of clones.
      const turn=R()*TAU, fromDownhill=Math.atan2(root.dx,-root.dz);
      const a=root.grade>.26?mix(turn,fromDownhill+TAU*(turn>Math.PI?1:0),.43):turn;
      const n=1+(R()<.80?1:0)+(habitat!==0&&R()<.55?1:0);
      push(root,0);
      for(let k=1;k<n;k++){
        const ang=a+(k%2?1:-1)*(.46+.62*R()),d=.92+1.58*R();
        const q=bed(x+cos(ang)*d,z+sin(ang)*d);
        if(!q||stands.some(p=>(q.x-p.x)**2+(q.z-p.z)**2<.87*.87))continue;
        push(q,k);
      }
      centres.push(root);
      remaining[habitat]--;
      function push(root,k){
        const s=(habitat===2?.76:habitat===0?.82:.87)+.27*R()-.072*k;
        stands.push({x:root.x,y:root.y,z:root.z,angle:turn+TAU*R(),s,
          kind:Math.floor(3*R())});
      }
    }
    scatterFields(terrain,stands,bed);
  }

  function scatterFields(terrain,stands,bed){
    // Samples are continuous and independently seeded from woodland stands.
    // The overlapping reaches follow the terrain's large open areas rather
    // than repeating a rectangular planting step across the central meadow.
    // [west, east, north, south, colonies, quiet distance]
    const reaches=[
      [8,19,17,31,1,16],               // an off-axis first discovery from spawn
      [-220,-148,-147,-37,6,25],       // north and south of the west coppice
      [-222,-147,-31,108,7,27],
      [-158,-103,-146,108,9,28],       // west of the brook, above and below the copse
      [-94,-57,-163,-118,3,17],        // enclosed wet meadow north of the brook bend
      [-88,-17,-118,-24,7,24],         // flower slopes south of the wooded ridge
      [-92,-12,-30,112,8,27],          // broad west and southwest pasture
      [-38,54,-84,39,9,25],            // central slope, not just its edge
      [-46,84,-135,-76,7,26],          // upper cuts below the northern forest
      [-38,56,36,113,6,25],            // hillside behind starting view
      [50,132,-128,-48,7,24],          // east meadows on both sides of the trail grove
      [44,137,-49,110,9,27],
      [126,222,-135,-35,7,26],         // lower and upper far-eastern grazing reaches
      [131,223,-37,113,9,26],
      [-195,-154,-396,-389,1,14],      // small, genuinely walkable north boundary pockets
      [111,121,-395,-373,1,14]
    ];
    const R=rng(0xd2fc1749),newCentres=[];
    const canopy=(x,z)=>terrain.forest(x,z)*(1-(terrain.clearing?.(x,z)??0));
    const inside=(x,z,cx,cz,r)=>(x-cx)**2+(z-cz)**2<r*r;
    for(let i=0;i<reaches.length;i++){
      const [x0,x1,z0,z1,goal,gap]=reaches[i],northern=i>=reaches.length-2;
      let found=0;
      for(let trial=0;trial<goal*68&&found<goal;trial++){
        const x=mix(x0,x1,R()),z=mix(z0,z1,R()),wet=terrain.humidity(x,z),space=gap*(.85+.29*R());
        if(canopy(x,z)>.085||wet<.135||wet>.975)continue;
        // Keep authored reference foregrounds, creek and tread unobscured.
        // Deep, separate pasture hollows either side are intentionally open.
        if(inside(x,z,-33.5,-77.7,12.5)||inside(x,z,-91,-88,13.)||
          inside(x,z,-3,-101,10.)||inside(x,z,91,-4,12.)||
          (x>-6.7&&x<6.7&&z>-17&&z<34))continue;
        let open=0;
        for(let j=0;j<6;j++){
          const a=j*TAU/6,rad=northern?4.8:6.25;
          if(canopy(x+rad*cos(a),z+rad*sin(a))<.32)open++;
        }
        if(open<(northern?2:4))continue;
        if(newCentres.some(p=>inside(x,z,p.x,p.z,.5*(p.space+space))))continue;
        let tooClose=false,nearby=0;
        for(const p of stands){
          if(inside(x,z,p.x,p.z,northern?5.0:8.8)){tooClose=true;break;}
          if(inside(x,z,p.x,p.z,36))nearby++;
        }
        if(tooClose||nearby>23)continue;
        const root=bed(x,z,true);
        if(!root||root.grade>.57)continue;
        const az=TAU*R(),drift=northern?.82:1.,n=northern?2:2+Math.floor(R()*3);
        function put(p,j){
          stands.push({x:p.x,y:p.y,z:p.z,angle:az+TAU*R(),
            s:(.94+.28*R())*(j===0?1.:.88+.09*R()),kind:Math.floor(3*R())});
        }
        put(root,0);
        // A little trailing fan of mature and shorter new canes. Leave
        // open grass between clusters and free approach all round the fan.
        for(let j=1;j<n;j++){
          const d=drift*(1.15+j*.56+.60*R()),a=az+(j%2?1:-1)*(.18+.46*R());
          const bx=x+d*cos(a),bz=z+d*sin(a);
          if(canopy(bx,bz)>.17||stands.some(p=>inside(bx,bz,p.x,p.z,1.05)))continue;
          const p=bed(bx,bz,true);
          if(p&&p.grade<.59)put(p,j);
        }
        newCentres.push({x,z,space});
        found++;
      }
    }
  }

  function stands(terrain,ctx) {
    const R=rng(0x1290b3cc),out=[];
    function put(x,z,hero=false,patch=0){
      const f=terrain.forest(x,z), wet=terrain.humidity(x,z), roll=R(),a=R()*TAU,s=.83+.36*R(),kind=Math.floor(3*R());
      if(terrain.streamBed?.(x,z,patch?1.18:.15))return;
      if(!hero&&(f<.014||f>.94||wet<.15||roll>.74))return;
      // Leave space for the actual crown overhang where tread and roots
      // have been authored. Use the same rule for older scattered canes.
      if(terrain.pathCore&&x>85&&x<147&&z>-36&&z<6){
        if(terrain.pathCore(x,z)>.05)return;
        for(let i=0;i<12;i++){
          const a=i*TAU/12;
          if(terrain.pathCore(x+1.23*cos(a),z+1.23*sin(a))>.05)return;
        }
      }
      out.push({x,z,y:terrain.height(x,z)-.014,angle:a,s:patch?s*patch:hero?s*1.13:s,kind});
    }
    // Two naturally broken, accessible pockets in the actual sunlit borders
    // of the placed trees. Neither is in the open meadow or facing the sky.
    put(-1.72,-104.82,true);put(-1.08,-105.43,true);put(-6.31,-109.75,true);
    put(84.32,-1.86,true);put(84.92,-2.61,true);put(86.41,-4.12,true);
    for(let z=-398;z<121;z+=7.8)for(let x=-229;x<231;x+=7.8){
      const px=x+(R()-.5)*7.4,pz=z+(R()-.5)*7.4;
      if(R()>.52)continue;put(px,pz);
      if(R()<.33)put(px+.6+R()*1.2,pz+1.5*(R()-.5));
    }
    // A few sunlit fruiting canes on the approach to the flowering edge.
    // Append after the seeded forest pass so existing wild roots stay put.
    put(-33.30,-79.30,true);put(-32.71,-80.28,true);put(-37.12,-80.03,true);
    put(-4.38,-105.30,true);
    // Small colonies anchor to sunny interruptions instead of forming a
    // ring around the player or filling the reference meadow at large.
    for(const [x,z,height] of [
      [89.60,-1.69,1.08],[88.95,-2.62,.92],[89.49,-3.18,.74], // east entrance, #2
      [95.83,-7.07,.91],[96.72,-8.06,1.04],[97.55,-8.75,.79], // right shoulder, #8
      [99.00,-16.00,1.02],[98.06,-16.80,.81],[98.93,-17.20,.70], // deeper trail clearing
      [104.50,-17.62,.89],[105.47,-17.03,.72], // small dappled fork
      [8.49,-129.53,.92],[7.54,-130.48,1.05],[8.62,-131.05,.82], // next ridge, past #4
      [-85.65,-99.20,.88],[-84.35,-99.66,1.02],[-84.68,-101.04,.76] // dry upper brook shoulder
    ])put(x,z,true,height);
    scatterBramble(terrain,ctx,out);
    return out;
  }
  function build(ctx) {
    const {THREE:T,scene,terrain,camera}=ctx,low=ctx.quality==='low',list=stands(terrain,ctx),bins=new Map(),cell=16;
    for(const o of list){const k=Math.floor(o.x/cell)+1024*Math.floor(o.z/cell);let b=bins.get(k);if(!b)bins.set(k,b=[]);b.push(o);}
    const group=new T.Group();group.name='Woodland edge / fruiting bramble';scene.add(group);
    const edgeTexture=leafSurface(T),texture=brambleCuticle(T);
    const mat=new T.MeshPhongMaterial({map:texture,bumpMap:low?null:texture,bumpScale:.00175,vertexColors:true,side:T.DoubleSide,shininess:20,specular:0x353a30});
    const uTime={value:0};
    mat.onBeforeCompile=shader=>{
      shader.uniforms.uThicketTime=uTime;
      // Gloss belongs to the convex fruitlets, not their paper-like sepals.
      // Both regions use neutral albedo texels in the same tiny atlas.
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
        // The underside carries fine hairs, but should sit with the muted
        // woodland crowns instead of reading as a pale chartreuse wash.
        float leaflet=step(.024,vMapUv.y)*(1.-step(.977,vMapUv.y))
          *step(.028,vMapUv.x)*(1.-step(.973,vMapUv.x));
        if(!gl_FrontFacing && leaflet>.5)
          diffuseColor.rgb=diffuseColor.rgb*vec3(.96,1.015,1.075)+vec3(.0026,.0032,.0027);`)
        .replace('#include <specularmap_fragment>',`#include <specularmap_fragment>
        float closeSheen = 1.-smoothstep(6.25,36.,dot(vViewPosition,vViewPosition));
        float fruitCuticle=step(.975,vMapUv.x)*(1.-step(.025,vMapUv.y));
        specularStrength *= (.12 + closeSheen*(.14 + 1.24*fruitCuticle))
          *(1.-.15*leaflet);`)
        .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
          // Skylight stays visible around a dark ripe fruitlet without
          // bleaching its base colour or turning every lobe into a highlight.
          float skyGlaze=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.5);
          reflectedLight.indirectSpecular+=fruitCuticle*closeSheen*skyGlaze
            *vec3(.008,.010,.016)*(.54+.46*clamp(normal.y,0.,1.));
          reflectedLight.indirectDiffuse+=leaflet*diffuseColor.rgb*(gl_FrontFacing?.021:.049);`);
      shader.vertexShader='attribute vec2 shrubFlex;\nattribute float berryHarvestMask;\nuniform float uThicketTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 shootRoot = instanceMatrix[3].xz;
          float sway = sin(uThicketTime*1.68 + dot(shootRoot,vec2(.27,.13)))
                     + .33*sin(uThicketTime*2.27+position.x*2.2+shootRoot.y*.33);
          transformed.xz += vec2(.010,.004)*position.y*position.y*sway;
          ${flexGLSL}
          // All triangle vertices on the picked fruit collapse to one point.
          // Its cane, pedicel, reflexed sepals, and neighbours remain untouched.
          if(uv.y < -.5 && berryHarvestMask>.5){
            float taken=mod(floor(berryHarvestMask/exp2(-uv.y-1.)),2.);
            if(taken>.5)transformed=vec3(0.);
          }
        #endif`);
    };
    // Full fruit relief is resolvable within a few metres. The lean
    // version keeps the exact same canes, leaf crowns and fruit positions.
    const count=Math.max(1,list.length),variants=low?[0,1,2]:[0,1,2,3,4,5];
    const mesh=variants.map(i=>{const k=i%3,coarse=low||i>=3;
      const prototype=shoot(T,0xa2955bac+k*104729,coarse);
      moveAttr(prototype,count,T);
      prototype.setAttribute('berryHarvestMask',new T.InstancedBufferAttribute(new Float32Array(count),1).setUsage(T.DynamicDrawUsage));
      const m=new T.InstancedMesh(prototype,mat,count);
      m.count=0;m.name=(coarse?'Bramble stand ':'Bramble detail ')+k;m.receiveShadow=true;m.instanceMatrix.setUsage(T.DynamicDrawUsage);group.add(m);return m;
    });
    const transform=new T.Object3D(),live=[];let lastX=Infinity,lastZ=Infinity,lastFov=0,revision=0;
    // The positions, rotations and fruit order are deterministic in both quality
    // presets. Keep the harvest on the walk context, not on transient mesh slots.
    const harvest=ctx.berryHarvest||(ctx.berryHarvest=new Set()),reachPick=2.2;
    const ripe=mesh.slice(0,3).map(m=>m.geometry.userData.ripe);
    for(const o of list){
      o.rootId='bb:'+o.x.toFixed(4)+':'+o.z.toFixed(4)+':';o.mask=0;
      o.contact={id:o.rootId,x:o.x,z:o.z,yMin:o.y+.13*o.s,yMax:o.y+1.32*o.s,
        radius:.74*o.s,stiffness:.45,maxBend:.66};
      if(harvest.size)for(const p of ripe[o.kind])if(harvest.has(o.rootId+p.slot))o.mask|=1<<p.slot;
    }
    function aim(origin,dir,take){
      if(!origin||!dir||!Number.isFinite(origin.x+origin.y+origin.z))return null;
      const len=Math.hypot(dir.x,dir.y,dir.z);if(!(len>1e-6&&Number.isFinite(len)))return null;
      const ux=dir.x/len,uy=dir.y/len,uz=dir.z/len,reach2=reachPick*reachPick,guard=reachPick+1.6;
      let winner=null,seed=null,wx=0,wy=0,wz=0,best=Infinity;
      for(let j=Math.floor((origin.z-guard)/cell);j<=Math.floor((origin.z+guard)/cell);j++)
        for(let i=Math.floor((origin.x-guard)/cell);i<=Math.floor((origin.x+guard)/cell);i++){
          const row=bins.get(i+1024*j);if(!row)continue;
          for(const o of row){
            if((o.x-origin.x)**2+(o.z-origin.z)**2>guard*guard)continue;
            const a=cos(o.angle),b=sin(o.angle),f=flex(ctx,o),k=ctx.reducedMotion?.54:1.;
            const xx=f.x*k,zz=f.z*k,lean=Math.hypot(xx,zz);
            for(const p of ripe[o.kind]){
              if(o.mask&(1<<p.slot))continue;
              const w=flexWeight(p.y);
              // A ripe cluster stays collectible in its displaced position.
              // Mirror the shader stroke (and the underlying breeze while
              // bending); standing plants retain the original aim behaviour.
              const breeze=lean>.001?p.y*p.y*(sin(uTime.value*1.68+.27*o.x+.13*o.z)
                +.33*sin(uTime.value*2.27+p.x*2.2+o.z*.33)):0;
              const sx=p.x+.010*breeze,sz=p.z+.004*breeze;
              const x=o.x+o.s*(a*sx+b*sz)+xx*w,y=o.y+o.s*p.y-.184*lean*w*w,
                    z=o.z+o.s*(a*sz-b*sx)+zz*w;
              const dx=x-origin.x,dy=y-origin.y,dz=z-origin.z,ds=dx*dx+dy*dy+dz*dz;
              if(ds>reach2)continue;
              const along=dx*ux+dy*uy+dz*uz;if(along<=.035)continue;
              const perp=Math.max(0,ds-along*along),pad=.045+.115*along;
              if(perp>pad*pad)continue;
              const score=perp/(pad*pad)+.11*ds/reach2;
              if(score<best){best=score;winner=o;seed=p;wx=x;wy=y;wz=z;}
            }
          }
        }
      if(!winner)return null;
      const id=winner.rootId+seed.slot;
      if(take){
        winner.mask|=1<<seed.slot;harvest.add(id);
        // Patch precisely the current instance attribute so a stationary hand
        // does not need to turn or step to see fruit disappear.
        if(winner.revision===revision&&winner.visibleMesh){
          const attr=winner.visibleMesh.geometry.getAttribute('berryHarvestMask');
          attr.setX(winner.instance,winner.mask);attr.addUpdateRange(winner.instance,1);attr.needsUpdate=true;
        }
      }
      return {id,x:wx,y:wy,z:wz,count:1};
    }
    // Use the terrain's broad, moving cloud field. Over these short viewing
    // distances a single bilinear sample suffices for all the local stands.
    const field=world.MeadowSky?.getCloudPattern?.(T)?.image;
    const cover=field?.data&&field.width&&field.height ? (x,z,t)=>{
      const w=field.width,h=field.height,u=(x-5.2*t)*w/9600-.5,v=(z-1.77*t)*h/9600-.5;
      const i=Math.floor(u),j=Math.floor(v),px=(a,b)=>field.data[4*((a%w+w)%w+w*((b%h+h)%h))]/255;
      return mix(mix(px(i,j),px(i+1,j),u-i),mix(px(i,j+1),px(i+1,j+1),u-i),v-j);
    }:null;
    const edge=buildEdge(ctx,edgeTexture,cover),contacts=shrubContact(list.concat(edge.list),ctx);
    function update(dt,t){
      contacts.update();edge.update(t);
      uTime.value=ctx.reducedMotion?0:(Number.isFinite(t)?t:0);
      const {x,z}=camera.position,fov=camera.fov||58;
      if(cover)mat.color.setScalar(1.02-.18*cover(x,z,Number.isFinite(t)?t:0));
      if((x-lastX)**2+(z-lastZ)**2<.09&&Math.abs(fov-lastFov)<1){
        for(const o of live)writeFlex(ctx,o,o.visibleMesh,o.instance,true);
        return;
      }
      live.length=0;
      lastX=x;lastZ=z;lastFov=fov;revision++;
      const zoom=Math.min(1.38,Math.max(1,58/fov)),reach=(low?26:35)*zoom,near=reach*(low?.67:.73),rr=reach*reach;
      for(const m of mesh)m.count=0;
      for(let iz=Math.floor((z-reach)/cell);iz<=Math.floor((z+reach)/cell);iz++)for(let ix=Math.floor((x-reach)/cell);ix<=Math.floor((x+reach)/cell);ix++){
        const row=bins.get(ix+iz*1024);if(!row)continue;
        for(const o of row){
          const dd=(o.x-x)**2+(o.z-z)**2;if(dd>=rr)continue;
          // Shrink into the surrounding sward over many metres at the limit,
          // rather than dropping a bush at the instant a grid boundary is crossed.
          const q=clamp((reach-Math.sqrt(dd))/(reach-near)),s=o.s*q*q*(3-2*q);
          transform.position.set(o.x,o.y,o.z);transform.rotation.y=o.angle;transform.scale.setScalar(s);transform.updateMatrix();
          // Hysteresis prevents tiny creases alternating at the LOD border.
          const detailLimit=(o.detail?7.3:6.7)*zoom;
          o.detail=!low&&dd<detailLimit*detailLimit;
          const m=mesh[o.kind+(low||o.detail?0:3)],index=m.count++;
          m.setMatrixAt(index,transform.matrix);
          m.geometry.getAttribute('berryHarvestMask').setX(index,o.mask);
          writeFlex(ctx,o,m,index,false);
          o.visibleMesh=m;o.instance=index;o.revision=revision;live.push(o);
        }
      }
      for(const m of mesh){m.visible=m.count>0;if(m.visible){
        const mask=m.geometry.getAttribute('berryHarvestMask');
        mask.clearUpdateRanges();mask.addUpdateRange(0,m.count);mask.needsUpdate=true;
        const motion=m.geometry.getAttribute('shrubFlex');
        motion.clearUpdateRanges();motion.addUpdateRange(0,2*m.count);motion.needsUpdate=true;
        m.instanceMatrix.needsUpdate=true;m.computeBoundingSphere();m.boundingSphere.radius+=.52;
      }}
    }
    update(0,0);
    return {group,edge:edge.group,update,targetBerry:(origin,dir)=>aim(origin,dir,false),
      pickBerry:(origin,dir)=>aim(origin,dir,true),get pickedCount(){return harvest.size;},
      dispose(){contacts.dispose();edge.dispose();scene.remove(group);mesh.forEach(m=>{m.geometry.dispose();m.dispose();});texture.dispose();edgeTexture.dispose();mat.dispose();}};
  }
  world.MeadowBrambles={build};
})(window);
