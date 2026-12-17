/* Summer wood. The branch grammar below is also used by the offline crown
 * baker. No network, external texture pack or other game's model is needed.
 * All dimensions are metres, Y up. Code and palette: this scene only. */
(function (world) {
  'use strict';
  const sin=Math.sin, cos=Math.cos, sqrt=Math.sqrt, abs=Math.abs, floor=Math.floor;
  const max=Math.max, min=Math.min, PI=Math.PI, TAU=2*PI;
  const lerp=(a,b,t)=>a+(b-a)*t;
  function clamp(x){ return x<0 ? 0 : x>1 ? 1 : x; }
  function smooth(a,b,v){ let f=clamp((v-a)/(b-a)); return f*f*(3-2*f); }
  function rand(seed) {
    return function(a=0,b=1) {
      seed=(seed+0x6d2b79f5)|0;
      let t=Math.imul(seed^(seed>>>15),1|seed);
      t=(t+Math.imul(t^(t>>>7),61|t))^t;
      return a+(b-a)*(((t^(t>>>14))>>>0)/4294967296);
    };
  }
  const add=(a,b,k=1)=>[a[0]+k*b[0],a[1]+k*b[1],a[2]+k*b[2]];
  const scaled=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
  const unit=a=>scaled(a,1/max(1e-8,sqrt(dot(a,a))));
  const minus=(a,b)=>add(a,b,-1);
  const mid=(a,b,k=.5)=>add(a,minus(b,a),k);
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const length=a=>sqrt(dot(a,a));
  const polar=(angle,d,y=0)=>[cos(angle)*d,y,sin(angle)*d];
  const Y=[0,1,0], Z=[0,0,1], X=[1,0,0];
  const SUN=unit([-.44,.69,-.57]);
  const H=15;
  const LOCAL_X=410, LOCAL_NORTH=-565, LOCAL_SOUTH=359;
  const HIGH_CROWN_RANGE=203;
  // Radius, height of scaffold fork, apical control, droop, architecture,
  // trunk width, proportion of light tips, colour balance. Each seed has
  // a slightly different growth habit, not just a resized copy.
  const FORM=[
    [6.8,.17,.27,.25,23,.32,.50,[1.03,1.00,.87]], // spreading hornbeam
    [5.1,.19,.72,.35,22,.24,.45,[.92,.98,.98]], // young rowan
    [6.3,.12,.43,.50,22,.28,.59,[1.02,1.06,1.13]], // beech
    [4.1,.21,1.00,.25,19,.20,.63,[.96,1.06,1.12]], // tall lime
    [6.2,.15,.57,.10,24,.29,.45,[1.08,1.04,.89]],
    [5.6,.24,.76,.08,18,.24,.44,[.81,.90,.96]],
    [7.0,.13,.25,.36,24,.32,.51,[1.09,1.02,.92]],
    [4.7,.17,.91,.24,19,.25,.54,[.96,1.02,.87]]
  ];

  const EDGE_SPECIES=[6,2,3]; // spreading oak, tiered beech, upright lime
  function treeSkeleton(index){
    const R=rand(190752+index*4373), layered=index===24;
    const edge=EDGE_SPECIES[index-25]!==undefined?index-24:0;
    const type=edge?EDGE_SPECIES[edge-1]:layered?2:index%FORM.length;
    const [radius,start,spire,sag,stands,trunk,,tint]=FORM[type];
    const shrub=index>=16&&!edge;
    // Regrowth below the mature wood: several low leaders fan out from a
    // short trunk. Its few, long shoots hold full-sized deciduous leaves.
    const n=edge||layered?0:shrub?9+type%4:stands,dbh=shrub?.54*trunk:trunk;
    const wood=[], tufts=[], sprays=[];
    const bend=R(0,TAU), lean=R(.35,1.15);
    function pole(t) {
      return [
        lean*t*cos(bend)+.17*sin(t*9)*sin(bend)+.12*sin(t*18)*t,
        t*H,
        lean*t*sin(bend)+.26*sin(t*7)*cos(bend)+.14*sin(t*15)*t
      ];
    }
    function limb(A,B,offset,r0,r1,steps,order) {
      const pts=[A], widths=[r0];
      const direct=minus(B,A), k=length(direct);
      const jitter=R(.018,.049)*k;
      for(let j=1;j<steps;j++) {
        const u=j/steps, s=sin(PI*u);
        let c=add(add(A,direct,u),offset,s);
        c=add(c,[R(-1,1),R(-.66,.66),R(-1,1)],s*jitter);
        pts.push(c);
        widths.push(lerp(r0,r1,u)*R(.91,1.07));
      }
      pts.push(B); widths.push(r1);
      const branch={pts,widths,order};
      wood.push(branch);
      return branch;
    }
    function site(branch,t) {
      const p=branch.pts, i=min(p.length-2,floor(t*(p.length-1)));
      return mid(p[i],p[i+1],t*(p.length-1)-i);
    }
    const root={pts:[[0,-.52,0],[0,.002,0]], widths:[dbh*1.98,dbh*1.69],order:0};
    for(let i=1;i<=21;i++) {
      const t=(i===1?.021:i===2?.049:(i-1)*.93/20);
      root.pts.push(pole(t));
      root.widths.push(dbh*(.02+Math.pow(1-t/.96,.81)+.5*Math.exp(-t*36))*R(.94,1.06));
    }
    wood.push(root);
    for(let i=0;i<8;i++){
      const a=i*TAU/8+R(-.17,.17);
      const b=R(.74,1.34)*(dbh/.26);
      limb(pole(R(.019,.065)),polar(a,b,-.32),polar(a,-.08,-.13),dbh*R(.47,.85),dbh*.08,4,0);
    }
    function bouquet(base, angle, reach, kind=0) {
      const tilt=R(-.12,.50)-sag*.41+max(0,(base[1]-10)*.08);
      const v=unit(polar(angle,1,tilt));
  
      const stub=add(base,v,reach*.25);
      const center=add(stub,v,reach*.22);
      wood.push({pts:[base,stub],widths:[.0065*reach,.0027*reach],order:4});
      const colour=R(.82,1.17);
      const tuft={base,center,dir:v,r:reach,tone:colour,kind,seed:R(),first:sprays.length};
      tufts.push(tuft);
      // A plagiotropic spray: small axes fork with the midrib rather than
      // turning every leaf toward the camera. Variation is inherited by tips.
      const count=shrub?floor(R(3.2,5.9)):kind?floor(R(5,9)):floor(R(5,8));
      for(let i=0;i<count;i++) {
        const az=angle+(i===0?0:((i%2?.28:-.28)+R(-.21,.21))*(1+i*.58));
        const rise=tilt+R(-.66,.75);
        const dir=unit(polar(az,1,rise));
        const l=reach*R(.60,1.05);
        const side0=unit(cross(dir,Y)), normal=unit(cross(side0,dir));
        const roll=R(-1.07,1.07);
        const side=add(scaled(side0,cos(roll)),normal,sin(roll));
        const p=mid(base,stub,R(0,1));
        sprays.push({p,dir,side,l,width:l*R(.59,.91),tone:colour*R(.76,1.2),kind,
          seed:R(),atlas:floor(R(0,8))});
      }
      tuft.count=sprays.length-tuft.first;
      return tuft;
    }
    const baseAz=R(0,TAU);
    for(let j=0;j<n;j++){
      const t=(j+R(.02,.94))/n;
      const a=baseAz+j*2.39996323+R(-.53,.53);
      const A=pole(shrub?.023+.303*t+.038*R():start+(1-start)*(.746*t+.049*R()));
      const crown=shrub?.15+t*.626+R(-.049,.039):.28+(t*.631)+R(-.054,.054);
      const rise=max(A[1]+1.62,crown*H);
      const envelope=Math.pow(max(.041,sin(PI*(.132+.829*t))),.48+.27*spire);
      const r=radius*(shrub?.17+.54*envelope:.21+.65*envelope)*R(.71,1.17)*lerp(1,1.22-.57*t,spire);
      const target=add(pole(crown),polar(a,r));
      target[1]=rise;
      const b=R(-1,1);
      const leader=limb(A,target,polar(a+PI/2,b*.62,R(-.67,.66)),dbh*R(.34,.59)*(1-.65*t),.021,5,1);
      const secondary=shrub?floor(R(3.3,5.7)):floor(R(5,9));
      for(let m=0;m<secondary;m++){
        const f=.28+.72*(m+1)/secondary;
        const startP=site(leader,f);
        const sign=m%2?-1:1;
        const az=a+sign*R(.49,1.55)*(m===secondary-1?.35:1);
        const apical=R(-.32,1.53)+.61*t-.20*sag;
        const support=add(startP,polar(az,R(.91,1.97)*(1-.29*t),apical));
        if(support[1]>14) support[1]=14+R(-.22,.28);
        const branch=limb(startP,support,polar(az+1.57,R(-.27,.27),R(-.25,.04)),R(.024,.053),.008,3,2);
        const groups=shrub?floor(R(1.76,3.54)):floor(R(3.1,5.2));
        for(let l=0;l<groups;l++){
          const side=l%2?-1:1;
          const root=site(branch,.26+.74*(l+1)/groups);
          const angle=az+side*R(.22,1.59);
          const z=R(-.45,.84)+.29*t-sag*.48;
          const elbow=add(root,polar(angle,R(.45,1.21),z));
          const spread=(shrub?R(1.74,2.52):R(.87,1.37))*(1+.12*(1-spire));
          limb(root,elbow,polar(angle+1.57,R(-.13,.13),R(-.18,.08)),R(.009,.021),.004,2,3);
          bouquet(elbow,angle+R(-.34,.34),spread);
        }
      }
    }
    // A few subordinate, low, sun-seeking scaffold limbs break up the bare
    // understorey. The first, on the solitary tree, is a close-up vista.
    for(let j=0;j<(edge||layered?0:shrub?1:type===0?4:2);j++){
      const a=(index===0&&j===0)?.90:baseAz+j*2.399+R(-.33,.33);
      const r=R(.59,.83)*radius;
      const edge=polar(a,r,R(2.95,4.7));
      if(index===0&&j===0) { edge[1]=3.42; edge[0]=3.82; edge[2]=4.47; }
      const main=limb(pole(.144+R(0,.063)),edge,polar(a+PI/2,R(-.5,.5),.44),dbh*.285,.024,6,1);
      for(let k=0;k<(shrub?4:8);k++){
        const root=site(main,.23+.77*(k+1)/(shrub?4:8));
        const angle=a+(k%2?1:-1)*R(.32,1.64);
        const tip=add(root,polar(angle,R(.61,1.66),R(-.49,.8)));
        const sub=limb(root,tip,[0,.08,0],.02,.006,3,2);
        for(let l=0;l<3;l++) bouquet(site(sub,(l+1)/3),angle+R(-1.1,1.1),shrub?R(1.51,2.16):R(.81,1.13),1);
      }
    }
    // Mature outer wood grows into open air rather than the even shell
    // of a tree surrounded by competitors. Build separate living scaffold
    // lobes with actual hollow sectors: radial oak uplifts, quilted beech
    // shelves, and the vertically overlapping candles of upright lime.
    // The branch grammar is shared by the mesh, sun survey and atlas.
    if(edge){
      const shape=[
        [[.31,5.02,8.7,1.53],[1.41,4.0,12.5,1.71],[2.51,4.65,10.6,1.58],
         [3.58,4.94,8.6,1.64],[4.58,3.8,11.3,1.81],[5.50,5.15,10.5,1.68],
         [6.24,2.1,14.05,1.76],[3.82,1.94,13.55,1.61]],
        [[.11,4.82,6.6,1.29],[1.95,5.03,7.8,1.31],[3.60,5.39,8.4,1.24],
         [5.18,5.76,9.3,1.27],[.77,4.37,10.6,1.33],[2.90,4.8,11.45,1.32],
         [4.13,3.83,12.7,1.42],[5.79,3.45,13.47,1.37],[1.88,2.12,14.30,1.37]],
        [[.33,2.24,7.0,1.12],[3.17,2.63,8.26,1.31],[5.25,2.51,9.26,1.26],
         [1.32,2.16,10.40,1.22],[2.74,2.2,11.78,1.36],[4.47,1.68,12.58,1.35],
         [5.66,1.31,13.46,1.17],[.68,1.16,14.53,1.07]]
      ][edge-1];
      for(const [az,riseOut,top,face] of shape){
        const phi=az+baseAz+R(-.12,.12);
        const A=pole((top/H)*R(edge===3?.59:.31,edge===3?.82:.61));
        const hub=add(pole(top/H),polar(phi,riseOut,R(-.22,.19)));
        const leader=limb(A,hub,polar(phi+PI/2,R(-.72,.73),edge===2?.62:1.04),
          dbh*R(.25,.58)*(1.-.52*top/H),.018,6,1);
        const shoots=edge===2?9:edge===1?10:9;
        for(let j=0;j<shoots;j++){
          const f=(j+.75)/shoots;
          const signPart=j%2?1:-1;
          const turn=phi+signPart*(.43+.75*sin(f*PI))+R(-.46,.44);
          const joint=site(leader,.68+.31*f);
          const reach=face*R(.52,1.30)*(edge===3?.87:1.0);
          const loft=edge===2?R(-.35,.35):edge===3?R(-.15,1.37):R(-.16,1.04);
          const tip=add(joint,polar(turn,reach,loft));
          const branch=limb(joint,tip,polar(turn+PI/2,R(-.18,.24),.22),R(.013,.029),.006,4,2);
          const nFan=edge===2?6:5;
          for(let k=0;k<nFan;k++){
            const along=(k+.84)/nFan;
            const angle=turn+(k%2?1:-1)*R(.38,1.43);
            const stem=site(branch,.26+.74*along);
            const bud=add(stem,polar(angle,R(.24,.73),edge===2?R(-.18,.32):R(-.43,.67)));
            limb(stem,bud,[0,.15,0],.011,.0032,2,3);
            const lobe=bouquet(bud,angle,face*(edge===3?.82:.70)*R(.73,1.21),1);
            // Shelves follow real horizontal branches, while lime spreads
            // upward. Control the shape of the terminal fan in its own frame.
            for(let u=lobe.first;u<lobe.first+lobe.count;u++){
              const s=sprays[u];
              const tilt=edge===2?.35:edge===3?.88:.73;
              s.dir=unit([s.dir[0],s.dir[1]*tilt+(edge===2?-.12:edge===3?.28:.01),s.dir[2]]);
              s.side=unit(add(s.side,s.dir,-dot(s.side,s.dir)));
              s.tone*=.86+.25*smooth(8.7,14.5,top);
              s.width*=edge===2?1.12:edge===3?.88:.97;
            }
          }
        }
      }
    }
    // A juvenile edge beech has very different architecture from its
    // fifteen-metre parent. It has room to spread; arching leaders hold
    // horizontal shelves of leaves, with shaded hollows between the fans.
    if(layered) {
      const axes=9;
      for(let j=0;j<axes;j++){
        const fraction=(j+.37)/axes,theta=baseAz+j*2.39996323+R(-.26,.32);
        const outer=j<3?.69:j<axes-3?1.:.64;
        const crown=j<3?R(5.2,8.35):10.5+(fraction-.26)*5.56+R(-.51,.49);
        const reach=outer*R(2.84,4.22);
        const start=pole((crown/H)*R(.36,.77));
        const end=add(pole(crown/H),polar(theta,reach,-.44));
        const leader=limb(start,end,polar(theta+1.57,R(-.56,.54),R(.46,1.02)),dbh*R(.25,.55),.012,7,1);
        const fans=j<3?4:6;
        for(let l=0;l<fans;l++){
          const spin=theta+(l%2?1:-1)*R(.52,1.53);
          const origin=site(leader,.51+.49*(l+.91)/fans);
          const finish=add(origin,polar(spin,R(.91,1.88),R(-.46,.63)));
          const branch=limb(origin,finish,polar(spin+1.57,R(-.26,.21),R(.25,.59)),.028,.006,4,2);
          const spraysN=floor(R(4.5,7.8));
          for(let q=0;q<spraysN;q++){
            const swivel=spin+(q%2?1:-1)*R(.47,1.43);
            const anchor=site(branch,.18+.82*(q+.64)/spraysN);
            const tip=add(anchor,polar(swivel,R(.29,.83),R(-.35,.17)));
            limb(anchor,tip,[0,R(.09,.31),0],.011,.003,2,3);
            const fan=bouquet(tip,swivel,R(1.16,1.79),1);
            // The lighter, newly expanded leaflets form a continuous rim
            // along this year's extensions before the shoot rolls down.
            const glow=R(.88,1.22)*(.72+.58*smooth(7.7,13.4,crown));
            for(let u=fan.first;u<fan.first+fan.count;u++){
              const s=sprays[u],axis=s.dir;
              axis[1]=.64*axis[1]-.42;
              s.dir=unit(axis);
              s.side=unit(add(s.side,s.dir,-dot(s.side,s.dir)));
              s.tone*=glow;
              s.width*=1.08;
            }
          }
        }
      }
    }
    // Low arch of the old edge hornbeam. Meter-scale structure, not an
    // image plane: this fork is deliberately sparse along its western tip,
    // leaving a small opening to the sun even when its twigs move.
    if(index===0){
      const under=[-1.239,3.176,3.654], fork=[-1.788,3.431,4.264],
            upper=[-2.405,3.799,4.766],top=[-2.451,4.268,5.329],
            lower=[-2.445,3.277,4.894],tip=[-2.592,2.962,5.115];
      limb(pole(.154),under,[.08,.24,.03],.129,.085,6,1);
      limb(under,fork,[-.06,.08,.14],.087,.059,3,1);
      const shaft=limb(fork,upper,[-.09,.07,-.04],.047,.023,5,2);
      const brace=limb(upper,top,[-.09,.05,-.09],.022,.010,4,2);
      // The limbs meeting the low elbow share their tangent. A few short
      // curved sections also carry the outer bark around the bend.
      const bendAt=upper,previous=shaft.pts[shaft.pts.length-2],next=brace.pts[1];
      const axis=unit(minus(next,previous));
      const A=add(bendAt,axis,-.059),B=add(bendAt,axis,.063);
      shaft.pts.splice(-1,0,mid(previous,A,.51),A);
      shaft.widths.splice(-1,0,.0265,.0247);
      brace.pts.splice(1,0,B,mid(B,next,.55));
      brace.widths.splice(1,0,.0217,.0207);
      brace.pts[4][0]-=.014;
      brace.pts[4][1]+=.011;
      limb(fork,lower,[-.14,-.035,-.026],.032,.017,4,2);
      limb(lower,tip,[-.066,-.14,.074],.016,.005,3,3);
      function hedge(a,e,offset,N,size,roll,air,pendant=0,shelf=0,curl=0){
        const branch=limb(a,e,offset,R(.009,.015),.0035,4,3);
        const dir=unit(minus(e,a));
        const first=sprays.length;
        for(let i=0;i<N;i++){
          const r=.26+.74*(i+1)/N;
          const p=site(branch,r);
          const sprig=unit(add(dir,[R(-air,air),R(-.66,.25),R(-air,air)]));
          const H=unit(cross(sprig,Y)), n=unit(cross(H,sprig));
          const phase=roll+R(-.74,.74);
          const side=add(scaled(H,cos(phase)),n,sin(phase));
          const l=R(.58,1.02)*size;
          const shoot={p,dir:sprig,side,l,width:l*R(.72,.93),tone:R(.75,1.23),
            kind:2,seed:R(),atlas:floor(R(0,8))};
          // On the exposed edge, long current-year shoots carry spaced,
          // pendant blades. Orient their cross axis with gravity and keep a
          // small inherited roll; never rotate a leaf toward the observer.
          if(curl&(1<<i)){
            // A short, curled extension above the opening where the main
            // fork changes direction. Its leaves stay close to the elbow.
            shoot.l*=.49;shoot.width*=.48;
          }
          if(shelf&(1<<i)){
            // At the outer side of the lower limb, the extension makes a
            // nearly horizontal shelf to seek light through the clearing.
            const aim=unit([.9*sprig[0]-.084, .55*sprig[1]-.01, .93*sprig[2]+.07]);
            shoot.dir=aim;
            shoot.side=unit(add(shoot.side,aim,-dot(aim,shoot.side)));
            shoot.l*=.92;
          }
          if(pendant&(1<<i)){
            shoot.l*=(shelf&(1<<i)) ? .96 : 1.123;
            const aim=shoot.dir;
            const down=scaled(Y,-1);
            const drop=unit(add(down,aim,-dot(down,aim)));
            const twist=.25*(shoot.seed-.5);
            shoot.side=add(scaled(drop,cos(twist)),cross(aim,drop),sin(twist));
            shoot.width=l*(.74+.18*shoot.seed);
            shoot.atlas=10;
          }
          sprays.push(shoot);
        }
        tufts.push({base:a,center:e,dir,r:size,tone:1,kind:2,first,count:N,seed:R()});
      }
      hedge(under,[-1.735,2.968,4.431],[.092,.1,.071],5,.76,.55,.88);
      hedge(under,[-1.554,3.377,4.873],[-.056,.14,.12],4,.72,.10,.95);
      hedge(fork,[-2.002,3.035,4.693],[.061,-.03,.024],6,.82,.16,.9);
      hedge(fork,[-1.956,3.664,4.87],[.05,.05,-.06],5,0.69,.50,.72);
      hedge(fork,[-1.646,3.439,4.765],[.06,-.07,.04],5,0.83,.06,1.1);
      hedge(lower,[-2.365,3.132,5.087],[-.06,.02,.08],4,0.6,-.51,1.05,9,15);
      hedge(lower,[-2.65,3.149,4.966],[-.061,-.08,-.09],3,0.51,.45,.91,2,7);
      hedge(lower,[-2.521,3.449,5.003],[-.04,.05,-.1],4,0.69,.32,1.24);
      hedge(tip,[-2.745,2.966,5],[-.021,.04,.01],3,0.44,.1,.77,1,1);
      hedge(tip,[-2.52,2.973,5.11],[-.034,-.04,.02],3,0.48,-.2,1.15);
      hedge(upper,[-2.697,3.847,4.901],[-.054,.04,-.11],3,0.56,.09,.75);
      hedge(upper,[-2.394,3.685,4.982],[.08,.021,.06],3,0.66,.27,.87);
      hedge(upper,[-1.972,4.079,4.878],[.04,-.08,.04],5,0.71,.11,.73);
      hedge(upper,[-2.77,4.055,4.939],[.04,.08,-.04],3,0.58,.02,.73);
      hedge(top,[-2.697,4.356,5.647],[-.09,.12,-.1],3,0.47,-.13,.56,7);
      hedge(top,[-2.525,4.326,5.452],[.02,-.03,.06],3,0.51,.47,.77,3);
      hedge(top,[-2.712,4.216,5.198],[-.08,.068,-.04],2,0.42,.4,.7);

      hedge(lower,[-2.32,3.358,5.011],[.07,-.04,.015],4,0.62,.44,1.02);
      hedge(fork,[-2.23,3.01,4.59],[-.06,.04,.021],6,.61,.8,.58);
      hedge(upper,[-2.589,4.025,5.03],[.01,-.03,.04],3,0.59,-.15,.84);
      hedge(top,[-2.552,4.34,5.565],[-.01,.04,.02],3,0.52,.62,.56,3);

      hedge(lower,[-2.485,3.566,4.933],[.042,.024,-.027],3,.57,-.19,.67);
      hedge(upper,[-2.722,3.607,4.802],[.077,-.02,.054],2,.58,.21,.23,0,0,2);
      // A final fork tips back toward the opening. Widely spaced opposite
      // blades pick out the light against the underside of the older growth.
      const nib=[-2.067,4.194,5.097],ray=[-2.042,4.441,4.911];
      const arch=limb(top,nib,[-.021,-.021,.009],.011,.0056,4,3);
      // Rounded outgrowth and a short spur rather than a straight V-joint.
      arch.pts[2][1]+=.019;
      arch.pts[3][2]-=.027;
      const growing=limb(nib,ray,[.027,.007,-.009],.006,.003,4,3);
      growing.pts[1][0]+=.016;
      growing.pts[1][1]-=.017;
      function terminal(p,end,roll,wide,tone,atlas) {
        const d=minus(end,p),l=length(d),a=unit(d);
        const horizontal=unit(cross(a,Y)), upright=unit(cross(horizontal,a));
        const side=add(scaled(horizontal,cos(roll)),upright,sin(roll));
        const first=sprays.length;
        sprays.push({p,dir:a,side,l,width:l*wide,tone,kind:2,seed:.815,atlas});
        tufts.push({base:p,center:mid(p,end),dir:a,r:l*.81,tone,kind:2,first,count:1,seed:.777});
      }
      terminal(site(arch,.16),[-2.512,4.131,5.584],.55,.62,.93,1);
      terminal(site(arch,.54),[-2.395,3.911,5.514],.71,.69,.97,0);
      terminal(nib,[-1.923,4.571,5.179],.21,.66,.94,0);
      terminal(ray,[-2.264,4.669,4.921],.11,.57,.88,1);
      terminal(top,[-2.583,4.675,5.433],-.25,.71,1.04,0);
      terminal(top,[-2.684,4.154,6.037],-.97,.51,1.15,1);
      // A fork tucked into the lee of the younger twigs. At the field
      // entrance the solar disk passes through the notch between its tips.
      const distal=[-2.1371,4.31034,5.262],hook=[-2.053,4.497,5.218];
      wood.push({
        pts:[site(arch,.255),[-2.324,4.2558,5.251],distal,[-2.092,4.365,5.238],hook],
        widths:[.006, .00495, .00419,.0033,.0021],order:2
      });
      terminal(hook,[-2.192,4.617,5.321],-.51,.55,.92,1);
      terminal(distal,[-2.11,4.549,5.169],-.26,.84,1.,1);
      terminal(distal,[-2.426,4.424,5.228],1.22,.84,1.03,8);
      terminal(site(arch,.255),[-2.183,4.136,5.172],-.79,.88,.95,8);
      terminal(nib,[-2.123,4.315,5.019],-.53,.92,.89,8);
      // Several late secondary shoots fill the dim space beneath the live
      // fork, but their distal edges stop short of the gap between the arms.
      terminal(upper,[-2.384,4.353,5.017],.27,.68,.92,0);
      terminal(upper,[-2.598,4.318,5.095],-.46,.69,.97,1);
      terminal(site(arch,.53),[-2.463,4.232,4.729],-.84,.66,.84,0);
      terminal(nib,[-2.417,4.272,5.036],.62,.76,1.06,1);
      terminal(site(arch,.26),[-2.482,4.321,5.138],.41,.63,1.08,8);
      // Secondary leaflets alternate beneath the youngest bow.
      terminal(site(arch,.255),[-2.441,4.522,5.235],-.75,.883,1.05,8);
      terminal(site(arch,.188),[-2.307,4.338,5.103],.64,.971,1.04,8);
      terminal(site(arch,.71),[-2.293,4.27,5.026],-.42,.86,.92,8);
      terminal(ray,[-2.327,4.205,4.959],.46,.92,.97,0);
      terminal(upper,[-2.473,4.249,5.025],-.39,.92,.79,1);
      terminal(hook,[-2.283,4.339,5.104],.25,.78,.9,8);
      terminal(top,[-2.231,4.413,5.376],.64,.94,.88,0);
      terminal(top,[-2.329,4.383,5.469],1.65,.78,1.05,1);
      terminal(nib,[-2.212,4.348,5.124],.27,.91,.86,0);
      terminal(site(arch,.63),[-2.405,4.203,5.134],-.21,1.12,.97,1);
      terminal(top,[-2.176,4.449,5.284],1.48,.81,.97,0);
      terminal(hook,[-2.165,4.247,5.203],1.06,.87,.94,0);
      terminal(nib,[-2.279,4.318,5.117],-.27,.74,1.08,1);
      terminal(site(arch,.29),[-2.202,4.15,5.188],1.48,.67,.91,9);
      terminal(site(arch,.71),[-2.383,4.154,5.189],.69,.67,.96,9);
      // A broken limb in the southeast face of the upper canopy leaves
      // ragged, light-seeking margins rather than an unbroken laurel wall.
      for (const spray of sprays) {
        const c=add(spray.p,spray.dir,.54*spray.l);
        if(c[1]<5.47||c[1]>10.96)continue;
        const alpha=c[1]-6.15;
        const dx=c[0]+3.36+alpha*.638, dz=c[2]-3.77+alpha*.826;
        if(dx*dx+dz*dz<1.38+.27*alpha){
          spray.l*=.14;spray.width*=.14;spray.pruned=true;
        }
      }
    }
    // Interleaving is inherited by the parent and its shoots so a single
    // step never swaps the silhouette of a complete tree.
    for(const tuft of tufts)for(let k=tuft.first;k<tuft.first+tuft.count;k++)
      sprays[k].stagger=tuft.seed*.88+sprays[k].seed*.12;
    return {wood,tufts,sprays,radius,tint,type,dbh,shrub,layered};
  }
  // Dimensionless terminal shoot. A dozen or more individual secondary veins
  // will be baked into each of the separate, softly folded leaf surfaces.
  function makeSprig(type,variant) {
    const R=rand(821477+type*300+variant), leaves=[], twig=[];
    const arch=R(-.12,.12), side=R(-.046,.046), droop=R(-.14,.12);
    const leafAspect=[.56,.55,.64,.79,.64,.39,.86,.75][type];
    const spread=[1,.94,1.08,1.09,1,.76,1.12,.86][type];
    const opposite=type===1||type===5||type===6;
    function lamina(p,a,l,front,r) {
      // Slight arrest of extension at crowded margins, and smaller tips.
      const dir=unit([sin(a),cos(a),front]);
      const lateral=unit(cross(dir,Z)), normal=unit(cross(lateral,dir));
      const twist=R(-.94,.94)+r;
      const side=add(scaled(lateral,cos(twist)),normal,sin(twist));
      l*=spread*R(.79,1.18);
      const width=l*leafAspect*R(1.15,1.59);
      const end=add(p,dir,l);
      const excess=max(abs(end[0])+width*.32-.48,end[1]+.045-1);
      l=max(.056,l-max(0,excess));
      const tone=R(.69,1.19)+.13*p[1];
      leaves.push({p,dir:scaled(dir,l),side:scaled(side,min(width,l*1.11)),tone,
        curl:R(-.19,.027), tilt:R(-.14,.14), phase:R()});
    }
    function axis(p,e,curve,tick,t,intensity){
      const c=add(mid(p,e),curve);
      twig.push({p,q:c,r:tick,s:tick*.78},{p:c,q:e,r:tick*.78,s:tick*.33});
      const a=Math.atan2(e[0]-p[0],e[1]-p[1]), sign=R()>.5?1:-1;
      const n=floor(R(3,6));
      for(let j=0;j<n;j++){
        const f=.17+.78*(j+R(.04,.75))/n;
        let l=f<.5?mid(p,c,f*2):mid(c,e,f*2-1);
        const dir=sign*(j%2===0?1:-1);
        const alpha=R(.51,1.12);
        lamina(l,a+dir*alpha,intensity*(1.09-.15*f),R(-.58,.51)+t*.19,R(-.26,.26));
        if(opposite || R()<.23)
          lamina(l,a-dir*alpha*R(.71,1.19),.93*intensity,R(-.51,.64),R(-.21,.17));
      }
      lamina(e,a+R(-.25,.25),.91*intensity,R(-.52,.33),0);
    }
    function stem(v) { return [arch*v+side*sin(8*v),v,droop*v+.029*sin(9*v)]; }
    if(variant>=4&&variant<8) {
      // On a young axis the nodes are closer; the short shoots fork into
      // small, irregular fans. At the tip they taper into a single bud. The
      // very same vertices supply the stippled mid-band and free 3D blades.
      const count=type===5?11:variant%2?9:10;
      const twist=R(-.19,.17),pitch=R(-.13,.061);
      let last=[0,0,0];
      for(let j=0;j<count;j++){
        const f=j/(count-1),sign=(j%2?1:-1)*(variant%2?1:-1);
        const t=.096+.69*f+R(-.021,.022),joint=stem(t);
        const radius=(.87-.29*f)*R(.077,.255);
        const end=add(joint,[sign*radius,R(.021,.101),R(-.081,.054)]);
        const width=.0097-.0072*f;
        twig.push({p:last,q:joint,r:width+.0013,s:width},{p:joint,q:end,r:width*.56,s:width*.25});
        const angle=sign*(R(.75,1.39)-.33*f)+twist;
        const l=R(0.194,0.269)*(1.-.19*f);
        lamina(end,angle,l,R(-.64,.42)+pitch,R(-.44,.52));
        if((j+variant)%3!==1&&j<count-1){
          const q=mid(joint,end,R(.36,.74));
          lamina(q,angle-sign*R(.7,1.36),l*R(.74,.97),R(-.47,.73)+pitch,R(-.49,.62));
        }
        last=joint;
      }
      lamina(last,R(-.28,.25),R(.157,.217),R(-.32,.19),.05);
      return {twig,leaves};
    }
    if(variant===10) {
      // A hanging hornbeam extension: alternating short petioles grow from
      // discrete nodes. Their fully expanded blades droop under their own
      // weight while successive leaves show different faces to the light.
      let prev=[0,0,0];
      const levels=[.115,.257,.398,.58,.735,.86];
      for(let j=0;j<levels.length;j++){
        const f=levels[j], node=[.107*f*f,f,-.021*sin(4*f)];
        const sign=j%2?1:-1;
        const outward=.05+.043*(1.-f);
        const pet=[node[0]+.043+f*.018,node[1]+.034,node[2]+sign*outward];
        twig.push({p:prev,q:node,r:.0118-.0078*f,s:.0108-.0079*f},
          {p:node,q:pet,r:.0052-.0019*f,s:.0024});
        const axial=unit([.78-.28*f,.24+f*.52,sign*(.39+.32*sin(j*1.71))]);
        const across=unit(cross(axial,Z)), lift=unit(cross(across,axial));
        const roll=R(-.68,.74)+.25*sign;
        const len=(.34-.094*f)*R(.85,1.16);
        const width=len*R(.47,.63);
        leaves.push({p:pet,dir:scaled(axial,len),side:scaled(add(scaled(across,cos(roll)),lift,sin(roll)),width),
          tone:R(.94,1.16),curl:R(-.19,-.048),tilt:R(-.13,.16),phase:R()});
        prev=node;
      }
      return {twig,leaves};
    }
    if(variant===9){
      // A single, older terminal blade carried on an exposed red petiole.
      const joint=[0,.124,0];
      twig.push({p:[0,0,0],q:joint,r:.0135,s:.009});
      leaves.push({p:joint,dir:[.012,.845,-.016],side:[.922,-.018,.17],
        tone:1.06,curl:-.132,tilt:.076,phase:.538});
      return {twig,leaves};
    }
    if(variant===8){
      const ext=[[0,0,0],[.014,.27,.005],[.009,.55,.013],[-.008,.79,-.014],[.014,.936,-.029]];
      for(let i=0;i<ext.length-1;i++){
        twig.push({p:ext[i],q:ext[i+1],r:.009-i*.00159,s:.0074-i*.00159});
        if(i>0){
          lamina(ext[i],i%2?.91:-.86,.24,R(-.26,.21),.02);
          if(i===2)lamina(mid(ext[i],ext[i+1],.62),.99,.23,R(-.36,.41),-.17);
        }
      }
      lamina(ext[4],-.18,.207,.19,.16);
      return {twig,leaves};
    }
    const branches=type===5?5:6;
    for(let i=0;i<branches;i++){
      const sign=(i%2===0?1:-1), a=.105+i*.102+R(-.036,.036);
      const f=a/.108,i0=floor(f);
      const p=mid(stem(i0*.108),stem((i0+1)*.108),f-i0);
      const e=add(p,[sign*(.295+R(-.091,.055))*(1-.46*a),R(.113,.333),R(-.12,.12)]);
      axis(p,e,[R(-.021,.021),R(-.024,.018),R(-.035,.035)],.0042*(1-.56*a),sign,R(.129,.194));
    }
    const rb=.0068;
    for(let i=0;i<8;i++){
      twig.push({p:stem(.108*i),q:stem(.108*(i+1)),r:rb*(1-i*.104),s:rb*(1-(i+1)*.104)});
      if(i>1) lamina(stem(.108*i),R(-1.3,1.3),.15,R(-.51,.57),0);
    }
    lamina(stem(.846),R(-.37,.37),.12,.15,0);
    return {leaves,twig};
  }
  // Map a spray-local point or vector into tree space. In metre units the
  // same leaf shape is used for the hero tree and every remote impostor.
  function sprayPoint(s,p,vector=false){
    const v=add(add(scaled(s.dir,p[1]*s.l),s.side,p[0]*s.width),
        cross(s.side,s.dir),s.l*p[2]);
    return vector?v:add(v,s.p);
  }

  function forestLayout(terrain, sun, low) {
    const forest=terrain.forest||((x,z)=>+terrain.isForest(x,z));
    const {height}=terrain;
    const all=[], active=[], blocks=new Map(), slots=new Map();
    const ancestry=[],clearing=terrain.clearing;
    const spacing=8, R=rand(808147);
    const sx=-sun.x/sun.y, sz=-sun.z/sun.y;
    function put(x,z,h,k,broad=1,angle=0,light=1,shadeSeed=.5,layered=false,coppice=false,edgeForm=0) {
      const type=edgeForm?EDGE_SPECIES[edgeForm-1]:k%8, gene=FORM[type], tall=h/H, width=tall*broad;
      const r=(gene[0]+1.11)*width;
      const hue=gene[7], rich=.91+.17*shadeSeed;
      const y=height(x,z)-(x===88&&z===-5?0:.06);
      // The mountain impostor is pre-lit for an isolated tree. Where broad
      // woods climb away from the sun, the denser, sky-facing crowns share
      // a softer light. Compute it once per planted stand, never per frame.
      const distance2=x*x+z*z;
      if(distance2>420*420) {
        const grade=(height(x-14.1,z-18.2)-height(x+14.1,z+18.2))/46;
        const lee=smooth(-.065,.27,grade);
        const patch=sin(.0281*x+.0362*z+1.9*sin(.0172*z-.0125*x))
                   *cos(.0191*z-.0226*x);
        light*=lerp(1,1.04-.245*lee+.12*patch,smooth(420,780,sqrt(distance2)));
      }
      // Bark and crown radii are separate, in particular on young regrowth.
      const t={x,z,y,h,r,trunk:(gene[5]+.035)*width,tall,width,angle,k,type,
        red:hue[0]*light*rich,green:hue[1]*light,blue:hue[2]*light*(2-rich),
        cos:cos(angle),sin:sin(angle),layered,coppice:coppice||tall<.237,edgeForm};
      // Keep the seed parents even when the terrain opens a glade at
      // this point. It must not move any unrelated growth on the next hill.
      const local=x>=-LOCAL_X&&x<=LOCAL_X&&z>=LOCAL_NORTH&&z<=LOCAL_SOUTH;
      if(local&&t.h>6.58)ancestry.push(t);
      // Consume the same seeds and keep this parent in the succession pass,
      // but never place a colliding trunk or an opaque foot in the creek.
      if(local&&terrain.streamBed?.(x,z,.35))return;
      if(clearing) {
        const cell=clearing(x,z);
        if(cell>0) {
          const key=sin(12.9898*x+78.233*z)*43758.5453;
          if(key-floor(key)<cell)return;
        }
      }
      all.push(t);
      // A few recovered skyline cards may lie beyond Smooth's last dense
      // block. Bin that sparse annulus with the nearest inner block on the
      // same ray; actual per-block bounds still include every real crown.
      let bx=x,bz=z;
      if(low){
        const r2=x*x+(z+112)*(z+112);
        if(r2>855*855){const f=855/sqrt(r2);bx=x*f;bz=(z+112)*f-112;}
      }
      const ix=floor(bx/228),iz=floor(bz/228);
      const key=ix+iz*1024;
      if(!blocks.has(key))blocks.set(key,[]);
      blocks.get(key).push(t);
      if(!local)return;
      active.push(t);
      // A low-frequency body of shade lives on the ground even outside the
      // cascaded shadow frustum. Project the crown onto the actual hillside.
      const p=h*.61, xx=x+sx*p,zz=z+sz*p;
      const dist=max(.48*p,min(p*1.52,p+y-height(xx,zz)));
      const tx=x+sx*dist, tz=z+sz*dist;
      const rad=r*1.34+.31, foot=r*1.02+.32;
      const stamp={x,z,tx,tz,inv:1/(rad*rad),ir:1/(foot*foot)};
      const a=floor(min(tx-rad,x-foot)/spacing),b=floor(max(tx+rad,x+foot)/spacing);
      const c=floor(min(tz-rad,z-foot)/spacing),d=floor(max(tz+rad,z+foot)/spacing);
      for(let v=c;v<=d;v++)for(let u=a;u<=b;u++){
        const key=u+v*1024;
        if(!slots.has(key))slots.set(key,[]);
        slots.get(key).push(stamp);
      }
    }
    function shade(x,z) {
      const cell=slots.get(floor(x/spacing)+floor(z/spacing)*1024);
      if(!cell)return 0;
      let open=1;
      for(let i=0;i<cell.length;i++){
        const stamp=cell[i];
        const u=x-stamp.x,v=z-stamp.z, a=x-stamp.tx,b=z-stamp.tz;
        const r2=(a*a+b*b)*stamp.inv, q=(u*u+v*v)*stamp.ir;
        if(r2<1) open*=.106+.894*smooth(.031,1,r2);
        if(q<1) open*=.52+.48*smooth(.005,1,q);
        if(open<.02)return 1;
      }
      return 1-open;
    }
    // Nodes on the slope, not a row along the fence. The first is the old
    // hornbeam's low opening. A much smaller young tree punctuates the field.
    // The old solitary hornbeam has a longer, upright bole on this slope.
    put(88,-5,15.88,0,15/15.88);
    put(53,-74,5.86,3,.87,.41,1.14);
    put(-117.74,-104.2,9.3,1,.91,1.42,.97);
    put(-119.8,-102.3,5.18,7,.81,.21,1.02);
    put(-112.1,42.15,8.35,6,.83,-.4,.91);
    // Dense, irregular stagger at the woodland edge. Further up the mountains
    // the real silhouettes overlap the terrain's much finer crown relief.
    const S=8.15, reach=low?993:1265;
    const g=Math.ceil(1265/S); // Keep the walkable distribution stable between quality modes.
    for(let j=-g-21;j<=g;j++)for(let i=-g;i<=g;i++){
      const x=S*(i+R(-.435,.435))+2.6*sin(j*.65+i*.23);
      const z=S*(j+R(-.435,.435))+2.4*sin(i*.57-j*.36);
      const d2=x*x+(z+112)*(z+112);
      const d=sqrt(d2), margin=1-smooth(reach-239,reach,d);
      const cover=forest(x,z), rho=smooth(.08,.84,cover);
      const k=floor(R(0,16)), jitter=R(), wide=R(.844,1.164), yaw=R(-PI,PI);
      const chance=R(), shading=R(.83,1.14), regional=R();
      const p=.94-.72*smooth(578,1168,d);
      if(cover<.064)continue;
      const density=p*(.18+.82*rho);
      if(chance>margin*density) {
        // Keep only an inexpensive subset of the full forest in Smooth mode.
        // On exposed crests, a missing silhouette matters more than a hidden
        // tree on the back of a hill. These are the exact same seeded trees,
        // not extra geometry generated when the camera crosses a distance.
        if(!low||d>=1265||d<=reach-239)continue;
        const full=1-smooth(1026,1265,d);
        if(chance>=full*density)continue;
        const span=61,dx=span*x/d,dz=span*(z+112)/d;
        const top=height(x,z)-1.6;
        const front=top*(1.-span/d)-(height(x-dx,z-dz)-1.6);
        const back=top*(1.+span/d)-(height(x+dx,z+dz)-1.6);
        const crest=smooth(-3.2,4.1,min(front,back));
        if(chance>=lerp(margin,full,.73*crest)*density)continue;
      }
      if((x-88)*(x-88)+(z+5)*(z+5)<94)continue;
      const zone=.63*sin(x*.047+z*.06)+.37*cos(z*.14-x*.065);
      const h=(10.92+jitter*6.37+zone*2.15+.46*(k%4))*(.71+.29*rho);
      // In native woodland old giants extend above suppressive shade;
      // younger crowns interleave and are warmer at the forest margin.
      const coven=.57*cos(.144*x+.172*z)+.43*sin(.251*z-.218*x);
      const old=smooth(.6,.95,regional);
      const expanse=smooth(226,513,d);
      
      const lee=1-.125*Math.exp(-((x+5)*(x+5)*.021+(z+137)*(z+137)*.026))
        -.045*Math.exp(-((x-17)*(x-17)*.034+(z+126)*(z+126)*.03));
      const size=lee*(1+.086*coven+.071*old+expanse*(-.22+.12*coven+.134*old));
      put(x,z,h*size,k,wide*(1+.11*expanse+.09*coven),yaw,shading*(.95+.075*coven),regional);
    }
    // Young hazel, ash and suckers fill the lower, dark part of the tree line.
    const sap=rand(710211);
    for(let j=-83;j<=44;j++)for(let i=-61;i<=61;i++){
      const x=(i+sap(-.46,.46))*6.69,z=(j+sap(-.46,.46))*6.69;
      const density=forest(x,z), p=sap();
      if(density<.016||p>(.39-.22*density)||((x-88)**2+(z+5)**2<72))continue;
      put(x,z,sap(2.27,7.48),floor(sap(0,16)),sap(1.03,1.45),sap(-PI,PI),sap(.76,1.08),sap());
    }

    // Layer low growth in broken groups at the bright edge of the wood.
    // These are actual rooted, explorable plants; the advancing edges run
    // out into the field, separated by open, sheltered hollows.
    const edge=rand(504936), mature=ancestry.slice();
    for(const parent of mature) {
      const px=parent.x,pz=parent.z;
      if(forest(px,pz)<.058||edge()>.77)continue;
      let ax=0,az=0,least=.66;
      const twist=edge(0,TAU);
      for(let j=0;j<7;j++){
        const a=twist+TAU*j/7;
        const x=px+14*cos(a),z=pz+14*sin(a), f=forest(x,z)+edge(0,.14);
        if(f<least){least=f;ax=cos(a);az=sin(a);}
      }
      if(least>=.49)continue;
      const push=edge(2.5,10.7), f=forest(px+push*ax,pz+push*az);
      const stretch=edge(4.5,12.9), stand=edge(2.2,5.7), n=floor(edge(4,10));
      for(let j=0;j<n;j++){
        const width=edge(-.5,.5)*stretch;
        const r=push+edge(-2.2,2.4);
        const x=px+r*ax+width*az, z=pz+r*az-width*ax;
        if((x-88)**2+(z+5)**2<109||(x+3)**2+(z+101)**2<134)continue;
        const h=stand*(1-.37*abs(width)/stretch)*edge(.44,1.3);
        put(x,z,h,[0,2,4,6,7][floor(edge(0,5))]+floor(edge(0,2))*8,
            edge(1.13,1.78),edge(-PI,PI),edge(.64,1.12)*(.93-.19*f),edge());
      }
    }

    // Original forest-edge viewpoint: alternating standards and dark
    // recesses in three depth layers. Preserve explorable natural gaps
    // between crowns, rather than filling every front opening with saplings.
    // x, z, height, species, crown width, yaw, exposure, special scaffold.
    for(const [x,z,h,k,b,a,light,form] of [
      [-22.9,-129.3,15.78,2,1.10,2.06,.96,2],
      [-18.75,-124.9,13.8,5,.88,-.58,.59,0],
      [-14.45,-128.18,13.43,1,.91,-1.59,1.04,3],
      [-11.55,-125.9,12.12,3,.84,.15,.98,2],
      [-14.1,-121.4,8.5,6,1.02,.52,.62,1],
      [-9.55,-119.4,8.32,7,.93,2.16,.33,1],
      [-5.48,-125.0,9.85,4,.83,-.67,.88,2],
      [-1.22,-128.65,12.1,2,.81,2.48,.76,3],
      [-.63,-121.28,7.82,5,.94,-2.91,.54,1],
      [3.10,-126.37,12.95,1,.96,-1.22,.97,2],
      [6.04,-122.1,10.33,6,.86,.27,1.12,1],
      [9.07,-127.6,14.21,4,1.08,-1.09,.94,2],
      [12.4,-123.45,12.65,2,1.07,-.29,1.02,1],
      [8.74,-119.3,8.52,7,1.08,1.92,.75,2],
      [4.17,-116.7,7.41,0,1.02,-.94,1.08,1],
      [1.31,-115.3,4.28,2,1.09,.11,.63,0],
      [8.20,-115.3,5.63,2,1.04,-3.04,.83,2],
      [-6.81,-117.9,5.18,4,1.03,2.87,.56,0],
      [-4.3,-122.8,5.67,0,1.28,-1.59,.49,0],
      [-2.4,-123.9,4.14,2,1.14,.91,.42,0],
      [2.4,-128.6,6.83,6,1.31,-.34,.47,0],
      [-11.7,-119.6,4.95,5,1.12,-2.14,.49,0],
      [-12.9,-116.3,7.32,6,1.00,1.65,.78,2],
      [-9.1,-111.93,3.83,2,.96,.08,.54,0],
      [3.82,-111.1,4.13,4,1.02,-1.29,.43,0]
    ]) put(x,z,h,k,b,a,light,.53,false,false,form);
    put(-0.74,-110.9,3.78,2,1.02,0.44,1.03,.5,true);

    // A sheltered saddle catches a few high old crowns in front of the
    // hazier western ridge. The low apron is younger, narrower birch.
    const west=rand(6235445);
    for(let i=0;i<5;i++)for(let j=0;j<10;j++){
      const z=west(-2.6,2.6)-20-7.93*j;
      const bend=4.2*cos((z+37)*.079);
      const x=-116-8.1*i+bend+west(-2.1,2.1);
      const center=sin(PI*(j+.65)/10);
      const rugged=cos(z*.193+x*.092);
      if(west()<.07||!i&&center<.37)continue;
      const h=13.8+3.16*center+1.12*rugged+west(-1.5,2.45)-1.4*smooth(0.,2.,i);
      put(x,z,h*(1-.22*smooth(73,89,-z)),floor(west(0,16)),west(.91,1.18),west(-PI,PI),west(.89,1.15),west());
      if(i===0&&west()<.81) {
        put(x+west(3.2,7.6),z+west(-4.2,5.3),west(3.,7.14),
          floor(west(0,16)),west(.88,1.34),west(-PI,PI),west(.74,1.04),west());
      }
    }
    // An advancing grove at the western margin has a few older standards
    // above several low coppices. Its crowns overlap in depth; the meadow
    // stays open in front of it. Add after the established forest has seeded
    // its understorey, so no distant trees change with this planting.
    for(const tree of [
      [-78.4,-70.8,20.55,0,.99,-.48,.96],[-86.3,-78.2,16.9,3,.94,1.44,.99],
      [-70.1,-74.7,13.75,2,.96,.91,.93],[-76.2,-85.7,19.56,6,.88,-1.03,1.08],
      [-83.3,-89.6,13.47,2,.87,.82,1.0],[-60.7,-79.2,17.63,2,.89,2.1,1.07],
      [-56.7,-83.9,14.41,7,.97,2.74,.94],[-63.5,-93.5,17.31,4,.86,-.76,.97],
      [-52.6,-95.7,16.18,7,.92,.78,1.04],[-47.7,-91.8,11.02,1,.94,-1.17,.92],
      // The meadow-facing lime had a spire above the entire grove. A
      // lower, spreading oak and a setback beech overlap in depth instead.
      [-44.7,-105.1,12.46,6,1.24,-.56,.74],[-48.6,-109.4,10.92,2,1.12,.84,.72],
      [-37.8,-106.5,12.86,2,1.04,.22,.93],
      [-32.2,-111.1,12.12,4,.89,-.61,1.01],[-42.1,-117.8,17.77,0,.94,1.32,.93],
      [-73.6,-69.3,5.27,5,1.17,1.46,.81],[-67.6,-71.7,6.51,2,1.21,.95,.94],
      [-57.3,-78.1,4.84,4,.95,-.35,.93],[-48.6,-88.4,6.12,6,1.1,1.76,.90],
      [-38.4,-99.2,5.67,1,1.09,-2.16,.93],[-25.8,-117.2,6.47,4,1.23,.73,.97]
    ]){
      // These standard trees have direct, unbroken access to the open sky;
      // by contrast the suckers are screened by their parents.
      tree[6]*=tree[2]>10?1.53:1.08;
      put(...tree);
    }
    const verge=rand(83072);
    for(let i=0;i<38;i++){
      const t=verge(),h=verge(3.2,9.3),thicket=sin(t*16.1+.8)*2.1;
      const x=-86.4+59*t+verge(-5.6,4.4);
      const z=-70.2-52.8*t+verge(-9.1,2.4)+thicket;
      put(x,z,h,floor(verge(0,16)),verge(1.05,1.42),verge(-PI,PI),verge(.71,1.15),verge());
    }
    // A meadow-side tree line is not a fence of bare, equal-height trunks.
    // Uneven stools of hazel and suckers occupy a few lit gaps in the
    // existing western margin. Leave openings between colonies, use an
    // independent seed, and never advance into the central walking meadow.
    const stools=rand(301428);
    for(const [x,z,rise,extent] of [
      [-68.5,-70.3,4.2,5.1],[-56.2,-79.2,3.8,4.4],[-48.1,-86.4,4.9,5.9],
      [-37.1,-96.8,3.6,4.7],[-28.7,-105.9,4.3,4.1]
    ]){
      const size=floor(stools(4.,8.));
      for(let j=0;j<size;j++){
        const a=stools(0,TAU),r=sqrt(stools())*extent;
        const x1=x+r*cos(a),z1=z+.73*r*sin(a);
        const h=rise*(1.09-.34*r/extent)*stools(.69,1.22);
        const k=[0,2,4,6,7][floor(stools(0,5))];
        put(x1,z1,h,k,stools(1.05,1.46),stools(-PI,PI),stools(.83,1.14),stools(),false,true);
      }
    }
    // Moist, sunlit shoulders carry small multi-stem trees, separated by
    // long clear reaches. Follow this brook only; no riparian models are
    // added on terrain which does not supply a watercourse.
    if(terrain.streamAt){
      for(const [z,bank,offset,h,k,yaw] of [
        [-8.7,1,1.9,4.7,2,.61],[-7.6,1,3.8,2.4,6,-.93],
        [-46.7,-1,1.45,4.35,6,-1.23],[-49.2,-1,2.2,2.8,2,.94],
        [-65.8,1,2.35,5.75,2,.72],[-83.9,-1,3.55,3.2,4,1.61],
        [-107.6,1,2.4,4.45,0,-.55],[-109.1,1,4.1,2.6,7,2.43]
      ]){
        const water=terrain.streamAt(z);
        if(!water||water.gate<.8)continue;
        put(water.x+bank*(1.12*water.half+offset),z,h,k,1.12,yaw,1.02,.52,false,true);
      }
    }
    return {all,active,blocks,shade};
  }

  const V_FAR=`
    attribute vec4 treeRoot;
    attribute vec4 treeTint;
    attribute float treeWidth;
    uniform vec4 uRadii;
    uniform float uCrownBegin;
    uniform float uTime;
    uniform vec3 uEye;
    varying vec2 vUV;
    varying vec3 vTint;
    varying vec3 vGround;
    varying vec2 vLOD;
    varying vec4 vGlade;
    varying vec3 vWoodland;
    varying float vFrameY;
    #ifdef COPPICE_PROXY
      varying float vCoppice;
    #endif
    #include <common>
    #include <fog_pars_vertex>
    void main(){
      vec2 from=treeRoot.xz-uEye.xz;
      float d=max(.001,length(from));
      float size=clamp(treeRoot.w,.65,1.17);
      float end=uRadii.z*size;
      float blend=smoothstep(uCrownBegin*end,end,d);
      if(d<5. || blend<.0002){
        gl_Position=vec4(3.,3.,3.,1.);
        return;
      }
      vec2 side=vec2(-from.y,from.x)/d;
      vec3 wp=treeRoot.xyz;

      float terrainSlope=smoothstep(254.,602.,length(treeRoot.xz+vec2(0.,112.)));
      float western=1.-smoothstep(-425.,-205.,treeRoot.x);
      // Exposed hardwoods spread low on the skyline. Narrow cards leave
      // tall disconnected spikes precisely where the crown field takes over.
      // Widen the existing cards without adding more instances.
      float cap=fract(dot(treeRoot.xz,vec2(.71414,.54321)))-.5;
      float canopyWidth=mix(1.,mix(.594,.742,western)+.14*cap,terrainSlope);
      wp.xz+=side*(position.x*treeWidth*20.72*canopyWidth);
      float crownTop=treeRoot.w*mix(1.,0.785,western*terrainSlope);
      float exposed=smoothstep(491.,918.,length(treeRoot.xz+vec2(0.,112.)));
      crownTop-=exposed*.32*max(0.,crownTop-.73);
      wp.y+=(position.y*17.55+8.15)*crownTop;


      // Sheltered and wind-exposed crowns lean on different axes. Roots
      // retain their measured footprint; the branch tips lean independently.
      float age=fract(dot(treeRoot.xz,vec2(.2183,.62174)));
      float roll=fract(dot(treeRoot.xz,vec2(.4489,.31739)));
      float ridge=terrainSlope;
      float lift=uv.y*uv.y*treeRoot.w;
      wp.y+=(position.x*(4.4-8.8*roll)*treeWidth+(age-.5)*lift*3.1)*ridge;
      wp.xz+=side*(roll-.5)*lift*3.9*ridge;
      float flutter=sin(dot(treeRoot.xz,vec2(.15,-.074))-uTime*.48);
      wp.x+=treeRoot.w*uv.y*uv.y*(flutter*.061+.023*sin(uTime*1.13+treeRoot.z));
      vGround=wp;

      // The north-facing ridge retains a lighter veil of mountain air.
      // Keep those stands coherent as the observer moves around the field.
      vec2 terrace=(treeRoot.xz+vec2(65.,675.))/vec2(212.,291.);
      vec2 west=(treeRoot.xz+vec2(229.,327.))/vec2(142.,159.);
      vGlade=vec4(1.-smoothstep(.035,1.,dot(terrace,terrace)),
                  1.-smoothstep(.013,1.,dot(west,west)),age,western*terrainSlope);
      vec2 spur=treeRoot.xz-vec2(821.,-613.);
      vec2 east=vec2(dot(spur,vec2(.61,.79))/191.,dot(spur,vec2(.79,-.61))/365.);
      float westLight=smoothstep(389.,631.,-treeRoot.x)*(1.-smoothstep(291.,624.,-treeRoot.z));
      float groups=sin(dot(treeRoot.xz,vec2(.064,.046))+
                       1.4*sin(dot(treeRoot.xz,vec2(.021,-.032))))*
                   cos(dot(treeRoot.xz,vec2(.037,-.058)));
      vWoodland=vec3(groups*terrainSlope,westLight,1.-smoothstep(.085,1.,dot(east,east)));
      vTint=treeTint.rgb;
      float atlas=treeTint.a;
      #ifdef COPPICE_PROXY
        vCoppice=step(15.5,atlas);
        atlas-=16.*vCoppice;
      #endif
      vUV=(vec2(mod(atlas,4.),3.-floor(atlas*.25))+uv)*.25;
      vFrameY=uv.y;
      vLOD=vec2(blend,d);
      vec4 mvPosition=viewMatrix*vec4(wp,1.);
      gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
    }`;
  const COMMON_FS=`
    uniform sampler2D uMap;
    uniform sampler2D uCloud;
    uniform float uTime;
    uniform vec3 uSun;
    varying vec2 vUV;
    varying vec3 vTint;
    varying vec3 vGround;
    varying vec2 vLOD;
    #include <common>
    #include <fog_pars_fragment>
    float stipple(){
      return fract(52.982*.999+52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    }
    float cloudShade(){
      vec2 uv=(vGround.xz-vec2(5.2,1.77)*uTime)/9600.;
      return 1.02-.18*texture2D(uCloud,uv).r;
    }
    vec3 srgbToLin(vec3 v){
      return mix(v/12.92,pow((v+.055)/1.055,vec3(2.4)),step(vec3(.04045),v));
    }`;
  const COVERAGE_END=`
      gl_FragColor=vec4(max(vec3(0.),outColor),coverage);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`;
  const PRIMARY_END=`
      gl_FragColor=vec4(max(vec3(0.),outColor),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`;
  const F_FAR=COMMON_FS+`
    varying vec4 vGlade;
    varying vec3 vWoodland;
    varying float vFrameY;
    #ifdef COPPICE_PROXY
      uniform sampler2D uCoppice;
      varying float vCoppice;
    #endif
    void main(){
      // Match the near bough handover, then integrate bright sub-pixel
      // leaf glints at ridge distance instead of etching a sharp rim.
      float footprint=smoothstep(294.,856.,vLOD.y);
      float nearBias=mix(-.04,-.41,smoothstep(146.,240.,vLOD.y));
      float lodBias=mix(mix(nearBias,-.77,vGlade.w),mix(-.16,.09,vGlade.w),footprint);
      #ifdef COPPICE_PROXY
        vec4 stamp=vCoppice>.5?texture2D(uCoppice,vUV,lodBias):texture2D(uMap,vUV,lodBias);
      #else
        vec4 stamp=texture2D(uMap,vUV,lodBias);
      #endif

      // Every baked crown has a clear top margin. At wide mip levels the
      // next row's opaque trunk can leak into it as a dark floating dash.
      // Cut into that empty margin only; the bark at the foot stays intact.
      if(vFrameY>.954)discard;
      // A low-resolution atlas tile can pick up a single broken stripe
      // from its neighbour's crown while the viewer crosses this band.
      // Resolve an empty gutter in UV space, never as pixels stuck to sky.
      if(vLOD.y<159.){
        vec2 atlasFoot=4.*vUV, tile=fract(atlasFoot);
        vec2 border=min(tile,1.-tile);
        float guard=clamp(.65*max(fwidth(atlasFoot.x),fwidth(atlasFoot.y)),.0025,.043);
        if(min(border.x,border.y)<guard)discard;
      }

      #ifdef RESOLVE_CROWNS
        // The soft sample still owns the silhouette and handover. Only lift
        // the baked leaf detail inside its opaque crown, with no new cards.
        // A wide, nearby proxy can cover well over 100 pixels; the tiny
        // crowns on the skyline must retain their prefiltered appearance.
        vec2 du=dFdx(vUV),dv=dFdy(vUV);
        float tilePixels=.25/max(.00001,sqrt(max(dot(du,du),dot(dv,dv))));
        float large=smoothstep(57.,129.,tilePixels)*(1.-smoothstep(122.,216.,vLOD.y));
      #endif
      float a=mix(.382,.301,smoothstep(82.,439.,vLOD.y))-.018*footprint;
      float coverage=1.;
      #ifdef COVERAGE
        if(stamp.a<a-.15)discard;
        coverage=smoothstep(a-.15,a+.15,stamp.a);
        #ifdef SMOOTH_TRANSITION
          // The economy band starts close enough to expose the repeated
          // subpixel MSAA mask of a uniformly fading sheet. Reveal coherent
          // leaf patches in atlas space and reserve MSAA for the real edges.
          if(vLOD.x<.995){
            vec2 leaf=4.*vUV;
            float phase=vGlade.z*6.283;
            float veins=sin(leaf.x*34.7+leaf.y*19.3+phase)*
                        cos(leaf.y*39.2-leaf.x*24.7-phase);
            float reveal=clamp(.24+.79*stamp.g+.192*veins+.074*(1.-stamp.a),.042,.90);
            if(reveal>smoothstep(.05,.86,vLOD.x))discard;
          }
          if(coverage<.087)discard;
        #else
          coverage*=smoothstep(0.,.66,vLOD.x);
        #endif
      #else
        if(stamp.a<a)discard;
        if(vLOD.x<.94) {
          vec2 cell=floor(vUV*213.);
          float leaf=fract(61.27*fract(dot(cell,vec2(.06711056,.00583715))));
          if(leaf>smoothstep(.04,.86,vLOD.x))discard;
        }
      #endif
      vec3 source=stamp.rgb/max(stamp.a,.02);
      vec3 outColor=srgbToLin(source)*vTint*cloudShade();
      // The more distant crowns are viewed through a slightly cooler column
      // of air. The standard scene fog is applied after display conversion.
      float valley=smoothstep(210.,518.,vLOD.y);
      float ridge=smoothstep(487.,918.,vLOD.y);
      float hill=smoothstep(320.,755.,vLOD.y);
      float canopy=.89+.11*sin(dot(vGround.xz,vec2(.035,.045)));
      outColor*=mix(vec3(.81,.784,.687),vec3(.31,.43,.552),valley);
      outColor*=mix(1.,.46+.33*canopy,hill);

      // Clumps on the windward hill catch a broken rim of light rather
      // than an even bright outline around each distant crown.
      vec2 swath=vUV*vec2(109.,133.);
      float tuft=sin(swath.x+swath.y*.36+vGlade.z*9.)*cos(swath.y-swath.x*.41);
      float tone=mix(1.,1.+0.21*tuft+0.16*(smoothstep(.25,.91,stamp.a)-.62),valley);
      outColor*=(.83+.28*canopy)*tone;
      // Nonlinear contrast avoids both crushed black crowns and olive haze.
      outColor=max(vec3(.00055,.00116,.00032),
        outColor*mix(vec3(1.43,1.29,1.57),vec3(1.46,1.38,1.83),valley)
          -mix(vec3(.0061,.0097,.0049),vec3(.0051,.0076,.0032),valley));
      outColor+=vec3(.00179,.0055,.0104)*valley+vec3(.0002,.0007,.0025)*ridge;
      // Sky glints on blue-green outer leaves. They follow the exposed
      // structure, lifting the glints without blanching the deep crowns.
      vec3 reflection=vec3(.194,.167,.67)*(outColor.g-.0091);
      outColor+=valley*reflection+valley*vec3(.00046,.00108,-.00165);
      outColor+=vec3(.00019,.00089,.00153)*(1.-valley);
      float dispersal=mix(.73,1.27,smoothstep(.005,.032,outColor.g));
      
      outColor+=vGlade.x*vec3(.0099,.0153,.0095)*dispersal;
      outColor+=vGlade.w*vec3(.00091,.00121,.00305)*dispersal;
      outColor+=(outColor-vec3(.003,.0067,.009))*vGlade.w*(.59-.47*vWoodland.y);
      // The silver rim of a single baked tree should not outline every
      // tree on a mountain. Light entire groups before atmospheric fog;
      // keep the sunward pasture woodland greener than the cool saddle.
      outColor*=1.+(.47*vWoodland.x-.285*vWoodland.z)*hill;
      float windward=vWoodland.y*hill;
      outColor*=mix(vec3(1.),vec3(1.05,1.13,.77),windward);
      outColor+=vec3(.0251,.0435,.0120)*windward*dispersal;
      outColor=max(outColor,vec3(.0005,.0011,.0003));
      outColor+=vGlade.y*vec3(.0048,.0087,-.00023);
      // A fully sun-exposed margin shows broad, softly lit leaf masses.
      // Average unresolved sun flecks without filling the holes in the crown.
      float openStand=smoothstep(1.19,1.49,vTint.g)*(1.-smoothstep(174.,254.,vLOD.y));
      float middle=smoothstep(.0012,.022,outColor.g)*(1.-smoothstep(.036,.073,outColor.g));
      float fleck=smoothstep(.042,.106,outColor.g);
      outColor*=vec3(1.)+openStand*(vec3(.31,.33,.23)*middle-vec3(.36,.379,.32)*fleck);
      // The baked isolated crown does not include green light reflected
      // by the surrounding floor. In the first proxy band let it reach the
      // darker lower boughs, leaving sunlit leaves and distant ridges alone.
      float nearEdge=smoothstep(42.,105.,vLOD.y)*(1.-smoothstep(150.,229.,vLOD.y));
      float foot=1.-smoothstep(.16,.76,fract(4.*vUV.y));
      float shade=1.-smoothstep(.003,.055,outColor.g);
      outColor+=vec3(.0036,.0051,.0017)*nearEdge*(.39+.61*foot)*shade;
      #ifdef RESOLVE_CROWNS
        if(stamp.a>.48){
          // Explicit derivatives are valid even after the alpha test. Use
          // the finer reconstruction as a neutral, bounded luminance detail
          // signal, not as a second mask, new pigment or brighter lighting.
          float detailBand=mix(.32,1.58,large);
          float detailGain=mix(.29,.93,large)*mix(1.,.51,footprint);
          #ifdef HIGH_CROWN_ATLAS
            // Resolve groups of leaves within the distant crown only
            // when enough pixels are present. The broad atlas sample
            // continues to own the holes and all sky-facing edges.
            float grouped=smoothstep(153.,304.,vLOD.y)*smoothstep(4.5,23.,tilePixels);
            float ridgeField=smoothstep(346.,604.,vLOD.y)*smoothstep(4.5,15.5,tilePixels);
            detailBand+=.78*grouped+.42*ridgeField;
            detailGain+=.68*grouped+.49*ridgeField;
          #endif
          float kernel=exp2(lodBias-detailBand);
          #ifdef COPPICE_PROXY
            vec4 crisp=vCoppice>.5?texture2DGradEXT(uCoppice,vUV,du*kernel,dv*kernel):texture2DGradEXT(uMap,vUV,du*kernel,dv*kernel);
          #else
            vec4 crisp=texture2DGradEXT(uMap,vUV,du*kernel,dv*kernel);
          #endif
          float detail=(crisp.g*stamp.a-stamp.g*crisp.a)/max(.012,stamp.g*crisp.a);
          float strength=detailGain*smoothstep(.48,.79,stamp.a)*smoothstep(.49,.81,crisp.a);
          outColor*=1.+strength*clamp(detail,-.39,.39);
        }
      #endif
    `+COVERAGE_END;
  // Sparse world contacts are derived from the exact authored branch axes
  // and tuft sockets used by the crown mesh. Stands of distant trees never
  // acquire colliders or per-instance animation state.
  const BRUSH_SLOTS=4;
  function branchContactIndex(trees,terrain,model,register,track=true){
    const scale=8,bins=new Map(),cache=new WeakMap(),recent=new Map();
    let crownReach=0;
    for(const tree of trees){
      const key=floor(tree.x/scale)+1024*floor(tree.z/scale);
      if(!bins.has(key))bins.set(key,[]);
      bins.get(key).push(tree);crownReach=max(crownReach,tree.r*1.12+1.35);
    }
    function anchors(tree){
      if(cache.has(tree))return cache.get(tree);
      const shape=model(tree), cells=new Map();
      const A=tree.cos*tree.width,B=tree.sin*tree.width;
      const world=p=>[tree.x+A*p[0]+B*p[2],tree.y+tree.tall*p[1],tree.z-B*p[0]+A*p[2]];
      const id=`tree:${tree.x.toFixed(4)}:${tree.z.toFixed(4)}:`;
      function put(key,p,pivot,radius,thick,width){
        const x=p[0],y=p[1],z=p[2],base=terrain.height(x,z);
        if(y<base+.28||y>base+2.28||length(minus(p,pivot))<.095)return;
        const cell=`${floor(x/.36)}:${floor(y/.33)}:${floor(z/.36)}`;
        const solidRadius=thick?min(.24,width):0;
        const weight=solidRadius>0?2+width:radius-width*.68;
        if(cells.get(cell)?.weight>=weight)return;
        // Separate physical wood from its leafy halo: the thin twig moves
        // with walking, but a substantial reachable limb stops the body.
        const extent=thick?max(.075,solidRadius):max(.105,radius*.66);
        cells.set(cell,{id:id+key,x,y,z,yMin:y-extent,yMax:y+extent,radius,
          solidRadius,stiffness:thick?.86:min(.64,.22+width*2.85),
          maxBend:thick?.075:max(.26,.69-width*3.1),kind:'tree',
          pivot,p,tree,weight,shadeRadius:thick?.50:clamp(radius*1.85+.22)*.95+.34});
      }
      for(let j=0;j<shape.wood.length;j++){
        const b=shape.wood[j],points=b.pts;
        if(!b.order||b.order>3)continue; // Existing trunk cylinders stay unchanged.
        const pivot=world(points[0]);
        for(let seg=1;seg<points.length;seg++){
          const a=world(points[seg-1]),c=world(points[seg]), span=length(minus(c,a));
          const N=max(1,Math.ceil(span/.32));
          for(let k=0;k<N;k++){
            const f=(k+.5)/N,width=tree.width*lerp(b.widths[seg-1],b.widths[seg],f);
            const thick=width>.074&&b.order<=2;
            put(`stem:${j}:${seg}:${k}`,mid(a,c,f),pivot,thick?max(.17,width+.065):.264,thick,width);
          }
        }
      }
      for(let j=0;j<shape.tufts.length;j++){
        const tuft=shape.tufts[j];
        // Use the blade's real chord, not a random dot inside the canopy.
        // Ignore pruned and recessed twigs. A local crown can overlap the
        // walkable ground even when its trunk stands down a steep bank.
        for(let k=tuft.first;k<tuft.first+tuft.count;k++){
          const s=shape.sprays[k];if(s.pruned||k>tuft.first+1)continue;
          const pivot=world(tuft.base);
          const sample=add(s.p,s.dir,.56*s.l);
          if(tree.tall<.651&&s.atlas<8)sample[1]=s.p[1]+1.04*(sample[1]-s.p[1])-.102*.56*.56;
          const p=world(sample), radius=max(.21,min(.455,s.width*tree.width*.56));
          put(`leaf:${j}:${k}`,p,pivot,radius,false,.011);
        }
      }
      // Cached only after first walk-up; exact stable identifiers survive a
      // visual rebuild if the same seeded tree/contact is reached again.
      const result=[...cells.values()];cache.set(tree,result);return result;
    }
    function query(x,z,radius,out){
      const reach=crownReach+radius;
      const vx=floor((x-reach)/scale),vf=floor((x+reach)/scale);
      const vz=floor((z-reach)/scale),vb=floor((z+reach)/scale);
      for(let j=vz;j<=vb;j++)for(let i=vx;i<=vf;i++){
        const row=bins.get(i+1024*j);if(!row)continue;
        for(const t of row){
          if((t.x-x)**2+(t.z-z)**2>(t.r*1.12+1.35+radius)**2)continue;
          for(const a of anchors(t)){
            if((x-a.x)**2+(z-a.z)**2>(radius+a.radius)**2)continue;
            out.push(a);if(track)recent.set(a.id,a);
          }
        }
      }
    }
    const unregister=register?.(query);
    return {query,recent,dispose(){if(typeof unregister==='function')unregister();recent.clear();}};
  }
  function forestBrush(T,ctx,data,atlas){
    const contact=ctx.vegetationContact;
    const vec=()=>Array.from({length:BRUSH_SLOTS},()=>new T.Vector4());
    const uBrushCount={value:0},uBrushPivot={value:vec()},uBrushHit={value:vec()},uBrushPush={value:vec()};
    const uniforms={uBrushCount,uBrushPivot,uBrushHit,uBrushPush};
    if(!contact?.addProvider||!contact?.bend)return {uniforms,update(){},dispose(){}};
    const models=new Map();
    const index=branchContactIndex(data.active,ctx.terrain,t=>{
      const id=t.edgeForm&&atlas.visibility?.length>=20?16+t.edgeForm:
        t.layered&&atlas.visibility?.[16]?16:t.type+(t.coppice?8:0);
      if(!models.has(id))models.set(id,treeSkeleton(id<8?id:id+8));
      return models.get(id);
    },query=>contact.addProvider('tree',query),!contact.activeBends);
    let lastShade=-1,previous=[];
    const found=[],chosen=[];
    return {uniforms,update(now){
      found.length=chosen.length=0;
      const eye=ctx.camera.position;
      const collect=(a,b)=>{
        if(!a?.tree)return;
        const range=(a.x-eye.x)**2+(a.z-eye.z)**2;
        if(range>36)return;
        const power=b?Math.hypot(b.x,b.z):0;
        if(!Number.isFinite(power)||power<.003)return;
        found.push({a,b,power,priority:power/(1+.43*range)});
      };
      if(contact.activeBends){
        for(const {anchor,bend} of contact.activeBends('tree'))collect(anchor,bend);
      }else for(const [id,a] of index.recent){
        // The driver can cache provider results across several footstep
        // substeps. Keep still candidates in the fallback until left.
        if((a.x-eye.x)**2+(a.z-eye.z)**2>144){index.recent.delete(id);continue;}
        collect(a,contact.bend(id));
      }
      found.sort((a,b)=>b.priority-a.priority);
      for(const item of found){
        const p=item.a;
        // Several neighbouring sampled twig points often describe the same
        // physical contact. Combine their envelope rather than folding it
        // multiple times or consuming every slot on one centimetre of stem.
        if(chosen.some(k=>k.a.tree===p.tree&&(k.a.x-p.x)**2+(k.a.y-p.y)**2+(k.a.z-p.z)**2<.39**2))continue;
        chosen.push(item);if(chosen.length===BRUSH_SLOTS)break;
      }
      const count=uBrushCount.value=chosen.length;
      for(let i=0;i<count;i++){
        const {a,b,power}=chosen[i],s=min(1,a.maxBend/max(.001,power));
        uBrushPivot.value[i].set(...a.pivot,length(minus(a.p,a.pivot)));
        uBrushHit.value[i].set(a.x,a.y,a.z,a.shadeRadius);
        uBrushPush.value[i].set(b.x*s,b.z*s,a.tree.x,a.tree.z);
      }
      // Repaint both depth passes when the material has visibly moved.
      // No full shadow invalidation for wind or dormant spring tails.
      const changed=count!==previous.length||chosen.some(({a},i)=>previous[i]?.id!==a.id||
        Math.hypot(uBrushPush.value[i].x-previous[i]?.x,uBrushPush.value[i].y-previous[i]?.z)>.016);
      if(changed&&(now-lastShade>.087||now<lastShade||!count)){
        if(ctx.renderer.shadowMap?.enabled){ctx.renderer.shadowMap.needsUpdate=true;ctx.detailLightDue=true;}
        lastShade=now;previous=chosen.map(({a},i)=>({id:a.id,x:uBrushPush.value[i].x,z:uBrushPush.value[i].y}));
      }
    },dispose(){index.dispose();}};
  }

  function buildForest(ctx) {
    const {THREE:T,scene,camera,terrain}=ctx;
    const low=ctx.quality==='low'||ctx.mobile;
    const sun=ctx.sunDirection||new T.Vector3(...SUN);
    const atlas=world.MeadowTreeAtlas||{};
    const data=forestLayout(terrain,sun,low);
    world.MeadowTreePositions=data.active;
    ctx.treeShade=data.shade;
    const container=new T.Group();
    container.name='Лес · летние кроны';
    scene.add(container);
    const jobs=[],resources=new Set();
    function keep(x){resources.add(x);return x;}
    function getMap(slot,colour=0x51673c) {
      if(!atlas[slot]){
        const bytes=new Uint8Array([colour>>16,(colour>>8)&255,colour&255,255]);
        const t=keep(new T.DataTexture(bytes,1,1,T.RGBAFormat));t.needsUpdate=true;
        return t;
      }
      const loader=new T.TextureLoader();
      let tex;
      jobs.push(new Promise((resolve,reject)=>{
        tex=loader.load(atlas[slot],()=>resolve(),undefined,()=>reject(Error('Failed to decode forest '+slot)));
        tex.name='Лес · '+slot;
        tex.colorSpace=T.NoColorSpace;
        tex.premultiplyAlpha=true;
        tex.magFilter=T.LinearFilter;
        tex.minFilter=T.LinearMipmapLinearFilter;
        tex.anisotropy=slot==='crown'||low?1:slot==='bark'?4:2;
        if(slot==='bark')tex.wrapS=tex.wrapT=T.RepeatWrapping;
        keep(tex);
      }));
      return tex;
    }
    const maps={crown:getMap('crown')};
    if(atlas.coppice)maps.coppice=getMap('coppice');
    const haze=world.MeadowSky?.getCloudPattern?.(T)||getMap('empty',0);
    const brush=forestBrush(T,ctx,data,atlas);
    const cfg=ctx.treeBudget||{};
    // Smooth retains its short near-leaf budget. High keeps the entire
    // layered spray crown from the silhouette handover all the way in.
    const focus=max(1.35,min(low?6:8,cfg.focus??(low?2.45:7.25)));
    const shootRange=max(12,focus+9,min(61,cfg.shoots??(low?19.1:36.8)));
    // The distant silhouette and the full spray share this radius so
    // extending the preferred crown never leaves an empty band between them.
    const clusterRange=max(shootRange+(low?13:12),min(low?103:206,cfg.clusters??(low?40.5:HIGH_CROWN_RANGE)));
    // Keep the actual layered crown through the visually prominent mid-field.
    // These two materials cross at one root-distance, not socket by socket.
    // Economy keeps its prior start and end distances.
    const crownBegin={value:low?.77:.864};
    const radii=new T.Vector4(focus,shootRange,clusterRange,min(shootRange,cfg.wood??(low?8.6:12.4)));
    const clock={value:0}, shared={uCloud:{value:haze},uTime:clock,uRadii:{value:radii},uCrownBegin:crownBegin,uSun:{value:sun},uEye:{value:camera.position},...brush.uniforms};
    function uniforms(slot,light=false) {
      const items=light?[T.UniformsLib.fog,T.UniformsLib.lights]:[T.UniformsLib.fog];
      return Object.assign(T.UniformsUtils.merge(items),shared,{uMap:{value:maps[slot]}},slot==='spray'?{uTerminal:{value:maps.terminal}}:{});
    }
    const plane=new T.PlaneGeometry(1,1);
    const coverage=!!ctx.renderer.getContext().getContextAttributes()?.antialias;
    const material=keep(new T.ShaderMaterial({
      defines:{...(coverage?{COVERAGE:1}:{}),...(low&&coverage?{SMOOTH_TRANSITION:1}:{}),...(maps.coppice?{COPPICE_PROXY:1}:{}),...(ctx.renderer.capabilities.isWebGL2?(low?{RESOLVE_CROWNS:1}:{RESOLVE_CROWNS:1,HIGH_CROWN_ATLAS:1}):{})},alphaToCoverage:coverage,
      name:'Crown · distant sunlight',vertexShader:V_FAR,fragmentShader:F_FAR,side:T.DoubleSide,
      extensions:{derivatives:true}, // The frame gutter uses fwidth on the WebGL 1 path too.
      uniforms:{...uniforms('crown'),uCoppice:{value:maps.coppice||maps.crown}},fog:true
    }));
    const normalTex=!!atlas.crown;
    const ridges=[],skyline=new T.Frustum(),vp=new T.Matrix4();
    if(normalTex)for(const block of data.blocks.values()) {
      // Nearest rows resolve the horizon before the back rows, keeping the
      // dense tree line cheap even when the entire valley is visible.
      block.sort((a,b)=>(a.x*a.x+a.z*a.z)-(b.x*b.x+b.z*b.z));
      const geo=keep(new T.InstancedBufferGeometry());
      geo.index=plane.index;
      geo.setAttribute('position',plane.attributes.position);
      geo.setAttribute('uv',plane.attributes.uv);
      const N=block.length;
      const roots=new Float32Array(4*N),hue=new Float32Array(4*N),width=new Float32Array(N);
      const box=new T.Box3(),pt=new T.Vector3();
      for(let j=0;j<N;j++){
        const t=block[j];
        roots[4*j]=t.x;roots[4*j+1]=t.y;roots[4*j+2]=t.z;roots[4*j+3]=t.tall;
        hue[4*j]=t.red;hue[4*j+1]=t.green;hue[4*j+2]=t.blue;
        // The near 3D stool/juvenile has a matching distant silhouette,
        // not an unrelated mature tree scaled down to shrub height.
        hue[4*j+3]=maps.coppice&&(t.coppice||t.layered||t.edgeForm)?16+(t.edgeForm?8+t.edgeForm:t.layered?8:t.type):t.k;
        // A camera-facing plane rotates through 360 degrees. Bound the
        // full radius, both crown tilts, and the complete wind excursion.
        width[j]=t.width;
        const radius=10.36*t.width+2.17*t.tall+.04;
        const peak=10.42*t.tall+2.24*t.width+.04;
        const mid=t.y+8.15*t.tall;
        box.expandByPoint(pt.set(t.x-radius,mid-peak,t.z-radius));
        box.expandByPoint(pt.set(t.x+radius,mid+peak,t.z+radius));
      }
      geo.setAttribute('treeRoot',new T.InstancedBufferAttribute(roots,4));
      geo.setAttribute('treeTint',new T.InstancedBufferAttribute(hue,4));
      geo.setAttribute('treeWidth',new T.InstancedBufferAttribute(width,1));
      geo.boundingBox=box;
      geo.boundingSphere=box.getBoundingSphere(new T.Sphere());
      geo.instanceCount=N;
      const draw=new T.Mesh(geo,material);draw.name='Лес · дальний план';
      draw.renderOrder=2;
      container.add(draw);
      ridges.push({draw,box,center:box.getCenter(new T.Vector3()),half:box.getSize(new T.Vector3()).multiplyScalar(.5)});
    }
    keep(plane);
    const near=typeof nearForest==='function'&&normalTex?nearForest({ctx,T,low,radii,maps,getMap,container,keep,uniforms,atlas,data,coverage}):null;
    if(!near)radii.z=0.1;
    return {
      trees:data.active,
      count:data.all.length,
      ready:Promise.all(jobs),
      warmup(){near?.warmup();},
      update(dt,t){
        clock.value=t;
        brush.update(t);
        if(ridges.length){
          camera.updateMatrixWorld();
          skyline.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
          for(const cell of ridges){
            cell.draw.visible=skyline.intersectsBox(cell.box)&&!ctx.groundOccluded?.(cell.center,cell.half);
          }
        }
        near?.update(dt,t);
      },
      dispose(){
        container.removeFromParent();
        near?.dispose?.();
        brush.dispose();
        for(const obj of resources)obj.dispose();
        resources.clear();
        if(world.MeadowTreePositions===data.active)world.MeadowTreePositions=[];
        if(ctx.treeShade===data.shade)ctx.treeShade=null;
      }
    };
  }

  // Each prototype is instanced, not re-built at run time for every sapling.
  // Opaque wood and the three foliage bands have identical metric pivots.
  function meshWriter(T,keep,probes=false,bases=false) {
    const pos=[],ns=[],uv=[],life=[],ix=[],sun=[],base=[],sides=[];
    function vertex(p,n,u,v,a,b,c,d,light,orig,side) {
      const i=pos.length/3;
      pos.push(p[0],p[1],p[2]); ns.push(n[0],n[1],n[2]); uv.push(u,v); life.push(a,b,c,d);
      if(probes){sun.push(...light);base.push(...orig);}
      if(bases)sides.push(...side);
      return i;
    }
    function quad(a,b,c,d) { ix.push(a,b,d,b,c,d); }
    function close(){
      const g=keep(new T.BufferGeometry());
      const set=(name,list,count)=>g.setAttribute(name,new T.Float32BufferAttribute(list,count));
      set('position',pos,3);set('normal',ns,3);set('uv',uv,2);set('life',life,4);
      if(probes){set('exposure',sun,4);set('sprigBase',base,3);}
      if(bases)set('leafAxis',sides,3);
      g.setIndex(ix);g.computeBoundingSphere();return g;
    }
    return {vertex,quad,close};
  }

  // Parallel transport keeps a stable cambium and bark axis along a branch.
  function growthRings(w,pts,widths,sides,phase,order,type,micro=false) {
    const last=pts.length-1, col=.85+.22*phase, rings=sides+1;
    const repeats=Math.max(1,Math.round(widths[0]*TAU/.98));
    let axis,stack=0;
    for(let i=0;i<=last;i++) {
      const p=pts[i],d=unit(minus(pts[min(last,i+1)],pts[max(0,i-1)]));
      axis=axis||unit(cross(d,abs(d[1])>.86?X:Y));
      axis=unit(add(axis,d,-dot(axis,d)));
      const right=cross(d,axis),rad=widths[i];
      if(i)stack+=length(minus(p,pts[i-1]));
      for(let j=0;j<=sides;j++) {
        const a=TAU*(j/sides+phase);
        const n=add(scaled(axis,cos(a)),right,sin(a));
        const groove=order>1?1:1+(.043+.035*max(0,1-p[1]))*sin(a*5+phase*3.1+p[1]*.6)+.025*cos(a*7);
        const q=add(p,n,rad*groove);
        const v=w.vertex(q,n,j/sides*repeats,stack*.66+phase,
          micro?1:type,micro?p[1]:rad,col,micro?-1:order);
        if(i>0&&j>0)w.quad(v-1-rings,v-rings,v,v-1);
      }
    }
  }
  // Nested growth rings: the high-resolution scaffold shares corners, UV
  // anchors and normals with the simple one. At the end of the morph all
  // redundant triangles have contracted to edges, leaving exactly the low
  // mesh. The fine twigs pull back into their own axes, never a screen fade.
  function woodGeometry(T,keep,shape,coarse){
    const w=meshWriter(T,keep),pivots=[],tangents=[];
    let id=0;
    for(const limb of shape.wood){
      const o=limb.order;
      if(o===4)continue;
      const trunk=id===0,scaffold=trunk||o===1;
      const phase=(id++*.6180339887498949)%1;
      if(coarse&&!scaffold)continue;
      const sides=trunk?6:3;
      const n=trunk?18:o===0?9:o===1?6:o===2?4:3;
      const end=limb.pts.length-1;
      const indices=trunk?[0,1,3,5,8,11,15,19,end]:
        [0,Math.round(end*.32),Math.round(end*.69),end];
      const low=[];
      if(scaffold) {
        const writer=coarse?w:{
          vertex(p,n,u,v,a,r){low.push({p,n,u,v,r});return low.length-1;},quad(){}
        };
        growthRings(writer,indices.map(j=>limb.pts[j]),indices.map(j=>limb.widths[j]),
          sides,phase,o,shape.type);
      }
      if(coarse)continue;
      // Use monotone nearest-neighbour contraction to retain the same
      // diagonal at every surviving quad, even across a curved fork.
      const station=[];
      if(scaffold)for(let k=0,j=0;k<=end;k++){
        if(j+1<indices.length&&2*k>=indices[j]+indices[j+1])j++;
        station.push(j*(sides+1));
      }
      let step=0;
      const detailed={
        vertex(p,normal,u,v,type,r,tone) {
          const i=floor(step/(n+1)),side=step%(n+1);step++;
          let radius=0;
          if(scaffold) {
            const to=low[station[i]+Math.round(side*sides/n)];
            pivots.push(to.p[0],to.p[1],to.p[2],to.u);
            tangents.push(to.n[0],to.n[1],to.n[2],to.v);
            radius=to.r;
          }else{
            const to=limb.pts[i];
            pivots.push(to[0],to[1],to[2],u);
            tangents.push(normal[0],normal[1],normal[2],v);
          }
          return w.vertex(p,normal,u,v,type,r,tone,radius);
        },quad:w.quad
      };
      growthRings(detailed,limb.pts,limb.widths,n,phase,o,shape.type);
    }
    const geo=w.close();
    if(!coarse) {
      geo.setAttribute('cambium',new T.Float32BufferAttribute(pivots,4));
      geo.setAttribute('ringFrame',new T.Float32BufferAttribute(tangents,4));
    }
    return geo;
  }
  // Lighting on a reduced bough is a footprint, not a single ray. A
  // near-middistance shoot card represents many individual blades: share
  // part of its siblings' irradiance to keep sunlit fans together. Mix in
  // energy space: the leaf shaders square visibility for diffuse contrast.
  // The actual close leaf still uses the unfiltered survey for fine shadows.
  function boughExposure(shape, raw) {
    const filtered=new Uint8Array(raw);
    const power=new Float64Array(5);
    for(const t of shape.tufts){
      if(t.count<2)continue;
      power.fill(0);
      const last=t.first+t.count;
      for(let j=t.first;j<last;j++)for(let c=0;c<5;c++){
        const v=raw[5*j+c];power[c]+=v*v/t.count;
      }
      for(let j=t.first;j<last;j++)for(let c=0;c<5;c++){
        const v=raw[5*j+c];
        filtered[5*j+c]=Math.round(sqrt(lerp(v*v,power[c],c===0?.18:.36)));
      }
    }
    return filtered;
  }
  function crownGeometry(T,keep,shape,cache,coarse){
    const w=meshWriter(T,keep,true,!coarse);
    const members=coarse?shape.tufts:shape.sprays;
    for(let j=0;j<members.length;j++){
      const s=members[j];
      const first=coarse?s.first:j,count=coarse?s.count:1;
      let sky=0;
      const vis=[0,0,0,0];
      for(let q=first;q<first+count;q++){
        sky+=cache[5*q]/(255*count);
        for(let l=0;l<4;l++)vis[l]+=cache[5*q+l+1]/(255*count);
      }
      function sheet(c,wide,tall,frame,orig,weight){
        const normal=unit(cross(wide,tall));
        const terminal=!coarse&&frame>=32;
        const count=coarse||terminal?4:8;
        const u=terminal?2.+(frame-32)*.25:(frame%count)/count;
        const v=terminal?0:(3-floor(frame/count))*.25;
        for(let k=0;k<4;k++){
          const x=k===0||k===3?0:1,y=k<2?0:1;
          const p=add(add(c,wide,x-.5),tall,y-.5);
          let open=sky,solar=vis;
          if(coarse&&s.count>1){
            // Preserve shade pockets on each bough card by assigning
            // each corner the measured lighting of the shoots closest to it,
            // not the uniform mean for the entire clump. Same GPU attributes.
            const response=[0,0,0,0];
            let ambient=0,ws=0;
            const inv=1/max(.001,s.r*s.r);
            for(let j=s.first;j<s.first+s.count;j++){
              const child=shape.sprays[j],d=child.dir,len=child.l*.58;
              const dx=child.p[0]+d[0]*len-p[0],dy=child.p[1]+d[1]*len-p[1],dz=child.p[2]+d[2]*len-p[2];
              const near=1/(.049+(dx*dx+dy*dy+dz*dz)*inv),wt=near*near*near;
              ws+=wt;ambient+=wt*cache[j*5];
              for(let r=0;r<4;r++)response[r]+=wt*cache[j*5+r+1];
            }
            const norm=1/(255*ws);
            open=lerp(sky,ambient*norm,.86);
            solar=response.map((v,r)=>lerp(vis[r],v*norm,.86));
          }
          const ix=w.vertex(p,normal,u+x/count,v+y*(terminal?1:.25),open,y*weight,s.tone,s.stagger??s.seed,solar,orig,s.side);
          if(k===3) w.quad(ix-3,ix-2,ix-1,ix);
        }
      }
      if(coarse) {
        // Offset, tilted pairs, never a wall of vertical camera-facing cards.
        const center=s.center;
        for(let i=0;i<2;i++) {
          const a=s.seed*TAU+i*1.62, tip=s.r*.96;
          const side=polar(a,1,.28*sin(a*3));
          const up=unit(add(Y,polar(a+PI/2,1),.4+.68*cos(4.4*a)));
          sheet(add(center,s.dir,(.19-i*.36)*s.r),scaled(side,tip*2.08),scaled(up,tip*1.56),
            shape.type+(i===0?0:8),s.base,.6);
        }
      } else {
        sheet(add(s.p,s.dir,.498*s.l),scaled(s.side,s.width*1.119),scaled(s.dir,s.l*1.064),
          s.atlas>=8?32+s.atlas-8:shape.type+8*(s.atlas%4),s.p,1);
      }
    }
    return w.close();
  }

  // A crown still occupies many screen pixels just past its full-bough
  // cutoff. Give that small middle band real parallax with a few true 3D
  // branch fans from the baked scaffold instead of another full tree.
  // Eight tiny shared prototypes; no runtime grammar build or new texture.
  const RIM_LIMIT=158, RIM_HEIGHT_RATIO=10.4;
  function rimGeometry(T,keep,packed) {
    const bytes=Uint8Array.from(atob(packed),c=>c.charCodeAt(0));
    const data=new DataView(bytes.buffer),w=meshWriter(T,keep,true);
    for(let o=0;o+17<=bytes.length;o+=17){
      const center=[0,2,4].map(d=>data.getInt16(o+d,true)*.01);
      const az=bytes[o+6]*(TAU/255)-PI,rise=2*bytes[o+7]/255-1;
      const length=bytes[o+8]/64,tone=bytes[o+9]/127,seed=bytes[o+10]/255,type=bytes[o+11];
      const sky=bytes[o+12]/255,sun=[13,14,15,16].map(k=>bytes[o+k]/255);
      for(let b=0;b<2;b++){
        const angle=az+(b?1:-1)*(.29+.36*seed);
        const side=polar(angle+PI/2,length*(b?1.32:1.75));
        const forward=unit(polar(angle,1,.50+.35*rise+.27*(seed-.5)));
        const tall=scaled(forward,length*(b?1.04:1.32));
        const n=unit(cross(side,tall)),at=add(center,forward,(b?.39:.13)*length);
        const frame=type+8*b;
        for(let j=0;j<4;j++){
          const u=j===0||j===3?0:1,v=j<2?0:1;
          const p=add(add(at,side,u-.5),tall,v-.5);
          const id=w.vertex(p,n,((frame%4)+u)*.25,(3-floor(frame/4)+v)*.25,sky,.42*v,tone,seed,sun,[type,0,0]);
          if(j===3)w.quad(id-3,id-2,id-1,id);
        }
      }
    }
    return w.close();
  }
  // Preserve the outermost blade silhouettes of each terminal group in 3D.
  // Exposed sprays are selected from the same five-ray survey as the interior
  // canopy, not from camera-facing geometry. Both ages share real sockets.
  function sunLeaves(T,keep,shape,cache,density) {
    const w=meshWriter(T,keep,true,true);
    const alternate=[];
    const models=Array.from({length:8},(_,v)=>{
      const leaves=makeSprig(shape.type,v).leaves;
      return leaves.slice().sort((a,b)=>b.p[1]-a.p[1]).slice(0,7);
    });
    const candidates=[];
    for(const tuft of shape.tufts){
      if(tuft.kind===2)continue;
      let pick=-1,score=-1;
      for(let j=tuft.first;j<tuft.first+tuft.count;j++){
        const s=shape.sprays[j];if(s.pruned)continue;
        const sky=cache[j*5]/255;
        const upper=max(cache[j*5+1],cache[j*5+2],cache[j*5+3],cache[j*5+4])/255;
        const r=.49*sky+.31*upper+.18*s.seed+.12*s.l-.16*abs(s.dir[1]);
        if(r>score){pick=j;score=r;}
      }
      if(pick!==-1)candidates.push({pick,score});
    }
    const shown=min(candidates.length,Math.floor(candidates.length*density));
    candidates.sort((a,b)=>b.score-a.score);
    for(let i=0;i<shown;i++){
      const index=candidates[i].pick,s=shape.sprays[index];
      const sky=cache[5*index]/255,vis=[];
      for(let k=1;k<=4;k++)vis.push(cache[5*index+k]/255);
      const old=models[s.atlas%4],young=models[s.atlas%4+4];
      const R=rand(702661+3109*index+89*shape.type);
      const count=floor(R(4.5,7.99));
      const lobe=R(.94,1.08);
      for(let k=0;k<count;k++){
        const leaf=old[k],p=sprayPoint(s,leaf.p),bud=sprayPoint(s,young[k].p);
        // The coppice sockets are bent like the shoot carrying them. A
        // flexible twig and its blades share the same parent frame, rather
        // than borrowing a full-sized leaf's position and orientation.
        const organ=young[k];
        bud[1]=s.p[1]+1.04*(bud[1]-s.p[1])-.102*organ.p[1];
        const d0=sprayPoint(s,organ.dir,true);
        const w0=sprayPoint(s,organ.side,true);
        d0[1]=.90*d0[1]-.102*organ.dir[1]-.18*length(d0);
        const axis=unit(d0),edge=unit(add(w0,axis,-dot(w0,axis)));
        const upright=unit(cross(edge,axis));
        const lYoung=length(d0)*1.05,wYoung=length(w0)*0.987;
        const dir0=unit(sprayPoint(s,leaf.dir,true));
        const forward=unit(add(dir0,s.dir,.45));
        const dir=unit([forward[0],.46*forward[1]-.23-.18*leaf.phase,forward[2]]);
        const lat=unit(cross(dir,Y)),up=unit(cross(lat,dir));
        const angle=(leaf.phase-.5)*1.78;
        const side=add(scaled(lat,cos(angle)),up,sin(angle));
        const normal=unit(cross(side,dir));
        const size=s.l*(.144+.062*leaf.phase+.065*R())*lobe;
        const wide=size*(.81+.16*R());
        const row=min(3,floor(4*leaf.phase));
        const tone=s.tone*(.83+.28*R())*(shape.type===5?.73:1.);
        for(let j=0;j<4;j++){
          const u=j===0||j===3?0:1,v=j<2?0:1;
          const x=(u-.5)/.87,y=(v-.049)/.91;
          const offset=add(scaled(dir,size*y),side,wide*x);
          const tip=add(p,offset);
          const delta=minus(add(add(bud,axis,lYoung*y),edge,wYoung*x),tip);
          const other=unit(add(add(upright,edge,-.54*x),axis,.48*y-.12));
          alternate.push(Math.round(127*other[0]),Math.round(127*other[1]),Math.round(127*other[2]),0);
          const n=unit(add(add(normal,side,-.42*x),dir,.35*y-.11));
          const id=w.vertex(tip,n,(shape.type+u)*.125,(3-row+v)*.25,
            sky,.54+.46*v,tone,s.stagger,vis,s.p,delta);
          if(j===3)w.quad(id-3,id-2,id-1,id);
        }
      }
    }
    const g=w.close();
    g.setAttribute('alternate',new T.Int8BufferAttribute(alternate,4,true));
    return g;
  }

  // Closest band: the midrib is a geometric fold, not painted lighting.
  // A separate rolling/twisting tip moves on each leaf while the stem stays
  // attached. Mask edges, teeth and fine veins are stored in the leaf tile.
  function leafGeometry(T,keep,type,variant,low){
    const sg=makeSprig(type,variant);
    const w=meshWriter(T,keep);
    let j=0;
    for(const tw of sg.twig) growthRings(w,[tw.p,tw.q],[tw.r,tw.s],3,((j++)*.618)%1,4,type,true);
    for(const lf of sg.leaves) {
      const n=unit(cross(lf.side,lf.dir)),rx=unit(lf.side),ry=unit(lf.dir);
      const len=length(lf.dir),width=length(lf.side);
      const rows=low?2:3,cols=low?2:4;
      const row=min(3,floor(4*lf.phase));
      const specimen=7.32*lf.phase;
      const tension=.167+.066*sin(specimen);
      // A tapered petiole is a real piece of geometry. The bark colour is
      // inherited at its socket, then fades toward the green of the leaf base.
      if(!low) {
        const stem=add(lf.p,lf.dir,.127);
        growthRings(w,[lf.p,stem],[len*.013,len*.0064],3,lf.phase,4,type,true);
      }
      for(let k=0;k<=rows;k++)for(let m=0;m<=cols;m++){
        const u=m/cols,v=k/rows, x=(u-.5)/.87,y=(v-.034)/.93;
        const t=y-.20;
        const billow=smooth(0,.27,y);
        const fold=width*abs(x)*tension;
        const roll=lf.tilt*t*width*x;
        const bend=len*lf.curl*t*t*1.35;
        const crinkle=.014*width*sin(8.42*y+specimen)*x*(1.12-.5*y);
        const p=add(add(add(lf.p,lf.dir,y),lf.side,x*.92),n,(fold+roll+bend+crinkle)*billow);
        const normal=unit(add(add(n,rx,-Math.sign(x)*tension-lf.tilt*1.4*t),
          ry,-lf.curl*t*3.15-lf.tilt*x-.05*cos(8.42*y+specimen)*x));
        const idx=w.vertex(p,normal,(type+u)*.125,(3-row+v)*.25,v,x,lf.tone,lf.phase+(variant===10?2:0));
        if(k>0&&m>0)w.quad(idx-cols-2,idx-cols-1,idx,idx-1);
      }
    }
    return w.close();
  }
  const V_FOLIAGE=`
    #if defined(SHORT_RANGE) || defined(MID)
      varying float vRelativeDistance;
    #endif
    attribute vec4 life;
    #if defined(WOOD) && !defined(MID)
      attribute vec4 cambium;
      attribute vec4 ringFrame;
    #endif
    #ifdef SPRAY
      attribute vec3 leafAxis;
      varying vec3 vS;
    #endif
    #ifdef TIPS
      attribute vec3 leafAxis;
      attribute vec4 alternate;
    #endif
    #if defined(BUNCH) || defined(SPRAY) || defined(TIPS)
      attribute vec4 exposure;
      attribute vec3 sprigBase;
    #endif
    uniform vec4 uRadii;
    uniform float uCrownBegin;
    uniform vec3 uSun;
    uniform vec3 uEye;
    uniform float uTime;
    varying vec2 vUV;
    varying vec3 vTint;
    varying vec3 vGround;
    varying vec2 vLOD;
    varying vec3 vN;
    varying vec4 vLight;
    #ifdef RIM_LOD
      varying vec2 vCrownUV;
    #endif
    #include <common>
    #include <fog_pars_vertex>
    #ifndef TREE_DEPTH
      #include <shadowmap_pars_vertex>
    #endif
    uniform int uBrushCount;
    uniform vec4 uBrushPivot[${BRUSH_SLOTS}],uBrushHit[${BRUSH_SLOTS}],uBrushPush[${BRUSH_SLOTS}];
    vec3 brushDisplacement(vec3 p,vec3 root,float stiffness) {
      vec2 bend=vec2(0.);
      float total=0.;
      for(int i=0;i<${BRUSH_SLOTS};i++){
        if(i>=uBrushCount)break;
        vec4 hot=uBrushHit[i], pivot=uBrushPivot[i], push=uBrushPush[i];
        #ifndef MICRO
          // Directional depth, fine leaf depth and the visible instanced
          // crown share this shader. Only the touched tree accepts the slot.
          if(distance(root.xz,push.zw)>.023)continue;
        #endif
        float ring=distance(p,hot.xyz);
        if(ring>hot.w)continue;
        vec3 along=(hot.xyz-pivot.xyz)/max(.08,pivot.w);
        float phase=dot(p-pivot.xyz,along);
        float stuck=smoothstep(.04,min(.59,.87*pivot.w),phase);
        float support=(1.-smoothstep(.21*hot.w,hot.w,ring))*stuck*stiffness;
        bend+=push.xy*support;
        total+=support;
      }
      bend/=max(1.,total);
      return vec3(bend.x,-.15*length(bend),bend.y);
    }
    float focusTransition(vec3 p){
      // Centre and jitter are evaluated at the same immutable branch socket
      // in both the geometric leaf and the parent-shoot representation.
      float seed=fract(dot(p,vec3(.3174,.463,.19367)));
      // In young thickets a shortened radius needs a correspondingly thin
      // blend; a fixed .87m transition would discard every detailed blade.
      float scale=min(1.,uRadii.x/2.05);
      return smoothstep(uRadii.x-(.87-.55*seed)*scale,
                        uRadii.x-(.55-.55*seed)*scale,distance(uEye,p));
    }
    float breeze(vec2 p){
      return clamp(.5+.26*sin(dot(p,vec2(.43,.145))-uTime*1.08)
        +.17*sin(dot(p,vec2(.15,-.074))-uTime*.48)
        +.10*sin(dot(p,vec2(.84,.41))-uTime*1.95),0.,1.);
    }
    void main() {
      vec3 wp=(instanceMatrix*vec4(position,1.)).xyz;
      vec3 root=instanceMatrix[3].xyz;
      mat3 m=mat3(instanceMatrix);
      // Inverse transpose for the anisotropically scaled terminal shoots.
      vec3 metric=vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]));
      vec3 n=normalize(m*(normal/max(metric,vec3(1.e-7))));
      float tall=length(m[1]);
      float span=clamp(tall,.65,1.17);
      float d=distance(uEye.xz,root.xz);
      #if defined(SHORT_RANGE) || defined(MID)
        vRelativeDistance=d/span;
      #endif
      float flutter=0.;
      float phase=0.;
      float treeY=position.y;
      vUV=uv;
      #ifdef SPRAY
        // Upper and lower halves contain mature and coppice shoots. Switch
        // by the rooted tree's mature size, not the observer distance.
        // The hornbeam's three widely spaced terminal shapes have their
        // own small strip. Reuse the current draw call and tangent frame.
        if(uv.x>1.5)vUV=vec2(uv.x-2.,2.+uv.y);
        else vUV.y=.5*(uv.y+step(0.651,tall));
      #endif
      vTint=instanceColor;
      #ifdef RIM_LOD
        // The extra 4 in this proxy-only colour slot distinguishes the two
        // baked mature forms of a species; restore the true blue before use.
        float alt=step(3.,vTint.b);
        vTint.b-=4.*alt;
        float model=sprigBase.x+8.*alt;
        vec2 face=(root.xz-uEye.xz)/max(.001,d);
        vec2 side=vec2(-face.y,face.x);
        vec2 tile=clamp(vec2(.5+dot(wp.xz-root.xz,side)/(20.72*length(m[0])),
          .5+((wp.y-root.y)/tall-8.15)/17.55),vec2(.007),vec2(.993));
        vCrownUV=(vec2(mod(model,4.),3.-floor(model*.25))+tile)*.25;
      #endif
      #ifdef MICRO
        // The visibility cache is stored in the instance colour channel.
        vTint=vec3(instanceColor.z*life.z);
        vLight=vec4(instanceColor.xy,life.w,life.x);
        vLOD=vec2(focusTransition(root),1.);
        float bend=life.w<0.?0.:smoothstep(.1,1.,life.x);
        phase=fract(life.w)*6.2832;
        float f=sin(phase+uTime*3.68+wp.x*1.57)+.64*sin(phase*3.4+uTime*5.87+wp.z*.92);
        flutter=position.y*.0086;
        float wobble=sin(wp.x*1.39+phase*2.7-uTime*4.86);
        wp+=n*(bend*(.0041*f+.0047*life.y*wobble)*min(1.2,tall+.18));
        n=normalize(n+bend*(normalize(m[1])*(.085*f)+normalize(m[0])*(.131*wobble)));
      #else
        float end=uRadii.z*span;
        float cut=smoothstep(uCrownBegin*end,end,d);
        #ifdef WOOD
          float transfer=smoothstep(0.69*uRadii.w*span,uRadii.w*span,d);
        #else
          float transfer=smoothstep(.79*uRadii.y*span,uRadii.y*span,d);
        #endif
        #if !defined(WOOD) && !defined(ENTIRE_CROWN)
          transfer=smoothstep(0.58*life.w,0.42+0.58*life.w,transfer);
          cut=smoothstep(.59*life.w,.41+.59*life.w,cut);
        #endif
        #ifdef ENTIRE_CROWN
          // The two visible components are drawn from the same real shoot
          // sockets and hand over only to the whole-crown silhouette.
          vLOD=vec2(cut,1.);
        #elif defined(MID)
          vLOD=vec2(cut,transfer);
        #else
          vLOD=vec2(transfer,1.);
        #endif
        #ifdef WOOD
          #ifdef MID
            vLOD=vec2(cut,step(1.,transfer));
            vLight=vec4(life.xy,tall,position.y);
          #else
            vLOD=vec2(step(1.,transfer),1.);
            float blend=life.w>0.?transfer:smoothstep(.014,.972,transfer);
            vec3 localPos=mix(position,cambium.xyz,blend);
            treeY=localPos.y;
            wp=(instanceMatrix*vec4(localPos,1.)).xyz;
            vec3 localN=mix(normal,ringFrame.xyz,blend);
            n=normalize(m*(localN/max(metric,vec3(1.e-7))));
            vUV=mix(uv,vec2(cambium.w,ringFrame.w),blend);
            vLight=vec4(life.x,mix(life.y,life.w,blend),tall,treeY);
          #endif
          vTint*=life.z;
        #else
          vec2 spin=normalize(instanceMatrix[2].xz);
          vec4 blend=max(vec4(0.),vec4(spin.y,spin.x,-spin.y,-spin.x));
          float direct=dot(exposure,blend*blend);
          vLight=vec4(life.x,direct,life.w,position.y*(1./15.));
          vTint*=life.z;
          #ifdef CANOPY_RELIEF
            // A resolved terminal has its own normals; a screen-sized bough
            // also sees the lit / sheltered side of the crown envelope. This
            // low-frequency layer ties tiny glints into branching light masses.
            vec3 envelope=normalize(m*vec3(position.x*.16,.49+.062*(position.y-8.),position.z*.16));
            float sunward=smoothstep(-.51,.85,dot(envelope,uSun));
            vLight.y*=mix(.88,1.10,sunward);
            vTint*=mix(vec3(.94,.96,.96),vec3(1.09,1.14,1.04),sunward);
          #endif
          phase=life.w*6.2832;
          flutter=life.y*.013;
          #ifdef SPRAY
            // The changing blade angles move the discrete highlights with
            // the wind rather than sliding a noise pattern over the tree.
            vS=normalize(m*leafAxis);

            float roll=.067*sin(uTime*2.39+phase+wp.x*.81-wp.z*.33);
            if(tall<.651&&uv.x<1.5) {
              vec3 from=position-sprigBase;
              vec3 bent=vec3(from.x,from.y*1.04-.102*life.y*life.y,from.z);
              wp+=m*(bent-from);
            }
            n=normalize(n+vS*(life.y*roll));
            vS=normalize(vS-n*(life.y*roll));
          #endif
          #ifdef TIPS
            if(tall<.651){
              wp+=m*leafAxis;
              n=normalize(m*(alternate.xyz/max(metric,vec3(1.e-7))));
            }
            float roll=sin(phase+uTime*2.83+wp.x*.89-wp.z*.65);
            n=normalize(n+vec3(.091,-.042,.105)*(roll*life.y));
          #endif
          #if (defined(SPRAY) || defined(TIPS)) && !defined(ENTIRE_CROWN)
            vec3 q=(instanceMatrix*vec4(sprigBase,1.)).xyz;
            vLOD.y=focusTransition(q);
          #endif
        #endif
      #endif
      #ifdef RIM_LOD
        float start=uRadii.z*span;
        float end=min(${RIM_LIMIT.toFixed(1)},tall*${(15*RIM_HEIGHT_RATIO).toFixed(1)});
        float fadeIn=smoothstep(start*(.81+.08*life.w),start*1.03,d);
        float fadeOut=smoothstep(end*(.77+.08*life.w),end,d);
        vLOD=vec2(fadeOut,fadeIn);
      #endif
      #ifdef SUN_DEPTH
        // At this footprint the regular shadow tile resolves one twig for
        // several blades; the floating tile handles their separate edges.
        vLOD=vec2(0.,1.);
      #endif
      if(vLOD.x>=vLOD.y) {
        gl_Position=vec4(3.,3.,3.,1.);
        return;
      }
      #ifdef ROUND_YOUNG
        // The small, broad edge trees can read as a single low shelf when
        // their foreshortened sprays line up. Lift the actual 3D shoots into
        // a deeper crown. Do not edit the planted footprint or nearby form.
        float young=(1.-smoothstep(.31,.56,tall))*smoothstep(1.11,1.52,sqrt(metric.x)/max(.001,tall));
        float rounds=young*smoothstep(8.5,17.5,d)
          *(1.-smoothstep(.70*uRadii.z*span,uCrownBegin*uRadii.z*span,d));
        if(rounds>0.){
          float radial=1.-.072*rounds, lift=1.+.205*rounds;
          float bearing=6.283*fract(dot(root.xz,vec2(.18237,.41371)));
          vec2 rise=.046*rounds*vec2(cos(bearing),sin(bearing));
          vec3 point=wp-root;
          wp=root+vec3(radial*point.x,lift*point.y+dot(rise,point.xz),radial*point.z);
          n.y/=lift;
          n.xz=(n.xz-rise*n.y)/radial;
          n=normalize(n);
          #ifdef SPRAY
            vS=normalize(vec3(vS.x*radial,vS.y*lift+dot(rise,vS.xz),vS.z*radial));
          #endif
        }
      #endif
      if(uBrushCount>0&&d<19.) {
        float flexible=1.;
        #ifdef WOOD
          flexible=(1.-smoothstep(.039,.081,life.y*length(m[0])))*smoothstep(.18,.48,treeY*tall);
        #endif
        vec3 localBend=brushDisplacement(wp,root,flexible);
        if(dot(localBend,localBend)>1.e-9){
          wp+=localBend;
          n=normalize(n+vec3(-localBend.x*.30,.10*length(localBend),-localBend.z*.30));
        }
      }
      float gust=breeze(wp.xz);
      float w=(gust-.45)*.109+.024*sin(uTime*1.14+wp.z*.77+wp.x*.23);
      #ifdef MICRO
        float weight=.94;
      #else
        float weight=smoothstep(.32,3.54,treeY);
        #ifdef WOOD
          weight*=1.-.78*smoothstep(.06,.27,vLight.y);
        #endif
      #endif
      float billow=sin(uTime*2.61+wp.x*.78-wp.z*.65);
      wp+=vec3(1.,-.12,.34)*w*weight;
      wp+=vec3(.76,.67,.26)*flutter*billow*(.48+gust);
      vN=n;vGround=wp;
      vec4 mvPosition=viewMatrix*vec4(wp,1.);
      gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
      #if !defined(TREE_DEPTH) && defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
        vDirectionalShadowCoord[0]=directionalShadowMatrix[0]*vec4(wp,1.);
      #endif
    }`;
  const F_SHADOW=`
    uniform sampler2D uMap;
    #ifdef SPRAY
      uniform sampler2D uTerminal;
    #endif
    varying vec2 vUV;
    varying vec4 vLight;
    varying vec2 vLOD;
    #include <common>
    #include <packing>
    void main(){
      #ifndef WOOD
        #ifdef MICRO
          if(vLight.z>=0.&&texture2D(uMap,vUV).a<.45)discard;
        #else
          #ifdef SPRAY
            float alpha=vUV.y>1.5?texture2D(uTerminal,vec2(vUV.x,vUV.y-2.)).a:texture2D(uMap,vUV).a;
            if(alpha<.42)discard;
          #else
            if(texture2D(uMap,vUV).a<.42)discard;
          #endif
        #endif
      #endif
      if(vLOD.x>.5||vLOD.y<=.5)discard;
      gl_FragColor=packDepthToRGBA(gl_FragCoord.z);
    }`;
  const F_FOLIAGE=COMMON_FS+`
    #ifdef MID
      uniform vec4 uRadii;
    #endif
    #if defined(SHORT_RANGE) || defined(MID)
      varying float vRelativeDistance;
    #endif
    #ifdef SPRAY
      uniform sampler2D uTerminal;
      varying vec3 vS;
    #endif
    varying vec3 vN;
    varying vec4 vLight;
    #ifdef RIM_LOD
      varying vec2 vCrownUV;
    #endif
    #include <packing>
    #include <shadowmap_pars_fragment>
    #if defined(MICRO) || defined(WOOD)
    uniform mat4 uFineProjection;
    uniform highp sampler2D uFineDepth;
    uniform float uFineUse;
    float fineTransmittance(float fallback) {
      if(uFineUse<.5)return fallback;
      vec3 p=(uFineProjection*vec4(vGround,1.)).xyz*.5+.5;
      float edge=max(max(abs(p.x-.5),abs(p.y-.5)),abs(p.z-.5));
      if(edge>=.5)return fallback;
      // Receiver-plane depth bias: compare each tap where the tilted
      // leaf plane intersects that light ray, rather than back at its centre.
      const float stepSize=1./1024.;
      vec2 f=fract(p.xy*1024.-.5),st=p.xy-f*stepSize;
      vec3 plane=cross(dFdx(p),dFdy(p));
      vec2 slope=-plane.xy*sign(plane.z)/max(1.e-14,abs(plane.z));
      vec2 dz=clamp(slope*stepSize,vec2(-.008),vec2(.008));
      float d=p.z-dot(f,dz)-.000146-.000084*min(8.,length(slope));
      float li=mix(mix(
        step(d,texture2D(uFineDepth,st).x),
        step(d+dz.x,texture2D(uFineDepth,st+vec2(stepSize,0.)).x),f.x),
        mix(
        step(d+dz.y,texture2D(uFineDepth,st+vec2(0.,stepSize)).x),
        step(d+dz.x+dz.y,texture2D(uFineDepth,st+vec2(stepSize)).x),f.x),f.y);
      return mix(li,fallback,smoothstep(.387,.497,edge));
    }
    #endif
    #if defined(SPRAY) || defined(TIPS)
    // A pixel can span both halves of a curved, waxy leaf. Integrate the
    // roughness of its footprint rather than returning a white pinprick
    // from a single interpolated normal. No extra textures or passes.
    float bladeGlint(vec3 n,vec3 halfVector){
      #ifndef CANOPY_RELIEF
        return pow(max(0.,dot(n,halfVector)),18.);
      #else
      vec3 dx=dFdx(n),dy=dFdy(n);
      float variance=clamp(.24*(dot(dx,dx)+dot(dy,dy)),0.,.20);
      float rough=18./(1.+18.*variance);
      return (rough+2.)*.05*pow(max(0.,dot(n,halfVector)),rough);
      #endif
    }
    #endif
    #ifdef RIM_LOD
      uniform sampler2D uCrown;
    #endif
    float sunlight(float baked){
      #if defined(SPRAY) || defined(TIPS)
        if(dot(vGround-cameraPosition,vGround-cameraPosition)>324.)return baked;
      #endif
      #ifdef BUNCH
        // At this distance the paired cluster depth is only a proxy. The
        // per-shoot ray integral avoids false self-shadow on an edge-on card.
        return baked;
      #endif
      #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
        vec3 p=vDirectionalShadowCoord[0].xyz/vDirectionalShadowCoord[0].w;
        float edge=max(max(abs(p.x-.5),abs(p.y-.5)),abs(p.z-.5));
        if(edge<.5){
          float c=abs(dot(normalize(vN),uSun));
          float d=p.z+directionalLightShadows[0].shadowBias-.000068/max(.057,c);
          #if defined(WOOD) || defined(MICRO) || defined(SPRAY)
            // Fractional PCF in a stable light-space grid. A texel is 2.5cm
            // wide: bilinear reconstruction matters on thin translucent tips.
            vec2 size=directionalLightShadows[0].shadowMapSize;
            vec2 res=1./size;
            vec2 f=fract(p.xy*size-.5);
            vec2 st=p.xy-f*res;
            float clear=mix(mix(
              texture2DCompare(directionalShadowMap[0],st,d),
              texture2DCompare(directionalShadowMap[0],st+vec2(res.x,0.),d),f.x),
              mix(texture2DCompare(directionalShadowMap[0],st+vec2(0.,res.y),d),
              texture2DCompare(directionalShadowMap[0],st+res,d),f.x),f.y);
          #else
            float clear=texture2DCompare(directionalShadowMap[0],p.xy,d);
          #endif
          return mix(clear,baked,smoothstep(.427,.499,edge));
        }
      #endif
      return baked;
    }
    void main() {
      bool stem=false;
      #ifndef WOOD
        #ifdef MICRO
          stem=vLight.z<0.;
        #endif
        #ifdef SPRAY
          vec4 stamp=vUV.y>1.5?texture2D(uTerminal,vec2(vUV.x,vUV.y-2.),.29):texture2D(uMap,vUV,.29);
          float broadside=abs(dot(normalize(vN),normalize(cameraPosition-vGround)));
          float oblique=1.-smoothstep(.056,.427,broadside);
          #ifdef SPRAY_RESOLVE_HI
            // Resolve the texture's real leaf relief at medium distance,
            // without changing the coverage mip or the shape of the bough.
            // These derivatives are evaluated before any divergent discard.
            bool terminal=vUV.y>1.5;
            vec2 leafletUV=vUV-vec2(0.,terminal?2.:0.);
            vec2 leafDx=dFdx(leafletUV),leafDy=dFdy(leafletUV);
            vec2 frameScale=terminal?vec2(4.,1.):vec2(8.);
            vec2 du=frameScale*leafDx,dv=frameScale*leafDy;
            float footprint=sqrt(max(dot(du,du),dot(dv,dv)));
            vec2 tile=fract(leafletUV*frameScale);
            vec2 margin=min(tile,1.-tile);
            float within=smoothstep(.012+footprint*.25,.043+footprint*.25,min(margin.x,margin.y));
            float bladeResolve=smoothstep(14.,28.,distance(vGround,cameraPosition))
              *smoothstep(3.2,8.7,1./max(.00001,footprint))
              *smoothstep(.085,.35,broadside)*within;
          #endif
        #elif defined(RIM_LOD)
          vec4 stamp=texture2D(uMap,vUV,.19);
        #else
          vec4 stamp=texture2D(uMap,vUV,-.41);
        #endif
        #ifdef BUNCH
          // The bough sheets meet at atlas borders; exclude a half-sample
          // gutter to keep their alpha fog from forming a free-floating line.
          vec2 tc=4.*vUV, tile=fract(tc);
          vec2 border=min(tile,1.-tile);
          if(min(border.x,border.y)<clamp(.58*max(fwidth(tc.x),fwidth(tc.y)),.002,.034))discard;
        #endif
        #ifdef MID
          float threshold=.359;
        #else
          float threshold=0.419;
          #ifdef SPRAY
            threshold+=.105*oblique;
          #endif
        #endif
      #endif
      float coverage=1.;
      #ifdef COVERAGE
        coverage=smoothstep(.0,.68,vLOD.y)*(1.-smoothstep(.32,1.,vLOD.x));
        #if defined(BUNCH) || defined(SPRAY)
          // Erode a complete shoot from its margins during LOD handover,
          // rather than screening every pixel of a blade by the same amount.
          if(coverage<.998) {
            #ifdef BUNCH
              vec2 tip=fract(vUV*4.);
            #else
              vec2 tip=vUV.y>1.5?vec2(fract(4.*vUV.x),vUV.y-2.):fract(vUV*8.);
            #endif
            vec2 r=tip-vec2(.5,.41);
            float limb=clamp(.19*tip.y+1.79*dot(r,r)+.061*stamp.g,0.,.682);
            float q=smoothstep(.042+0.49*limb,0.51+0.49*limb,coverage);
            coverage=mix(coverage,q,0.42);
            threshold+=0.051*(1.-q);
          }
        #endif
        #ifndef WOOD
          #if defined(BUNCH) || defined(SPRAY)
            float edge=clamp(.88*fwidth(stamp.a),.089,0.321);
          #else
            float edge=clamp(.65*fwidth(stamp.a),.05,.23);
          #endif
          if(!stem)coverage*=smoothstep(threshold-edge,threshold+edge,stamp.a);
        #endif
        // Very low uniform sample masks can resolve to a fixed checker
        // pattern on some MSAA drivers. Roll the branch into the denser
        // part of its silhouette before allowing the first covered sample.
        #if defined(BUNCH) || defined(SPRAY)
          if(coverage<.081)discard;
        #else
          if(coverage<.01)discard;
        #endif
      #else
        #ifndef WOOD
          if(!stem&&stamp.a<threshold)discard;
        #endif
        #ifdef WOOD
          if(vLOD.x>.5||vLOD.y<.5)discard;
        #else
          float density=min(1.-vLOD.x,vLOD.y);
          if(density<.75) {
            // Ordered screen-door patterns are visible on a still canopy.
            // Sample a blade-sized cell in the original branch, not in pixels.
            vec2 cell=floor(vUV*vec2(193.,131.));
            float leaf=fract(61.27*fract(dot(cell,vec2(.06711056,.00583715))+vLight.z));
            if(leaf>smoothstep(.04,.75,density))discard;
          }
        #endif
      #endif
      vec3 n=normalize(vN);
      vec3 eye=normalize(cameraPosition-vGround);
      vec3 outColor;
      #ifdef WOOD
        vec3 bark=texture2D(uMap,vUV).rgb;
        float rad=vLight.y;
        float type=vLight.x;
        float height=vLight.w;
        float grain=bark.r-.425;
        float lichen=smoothstep(.22,.65,bark.g)*smoothstep(.036,.16,rad);
        float moss=smoothstep(.39,.75,bark.b)*smoothstep(.008,.127,rad)*(1.-smoothstep(.3,2.1,height));
        vec3 albedo=mix(vec3(.103,.082,.051),vec3(.081,.074,.058),fract(type*.519));
        albedo=mix(albedo,vec3(.21,.218,.153),lichen*.75);
        albedo=mix(albedo,vec3(.062,.092,.015),moss*.87);
        albedo*=clamp(.99+2.7*grain,.14,1.71);
        vec3 dp1=dFdx(vGround),dp2=dFdy(vGround);
        vec3 t=cross(dp2,n),b=cross(n,dp1);
        float det=dot(dp1,t);
        vec3 grad=sign(det)*(dFdx(grain)*t+dFdy(grain)*b);
        n=normalize(n-(.013*smoothstep(.013,.18,rad))*grad/max(abs(det),1.e-9));
        float vis=fineTransmittance(sunlight(.16));
        float shade=.068+.042*max(0.,n.y)+.05*smoothstep(2.,11.,height);
        // Beneath the low layers of regrowth very little open sky can
        // illuminate the bark. Keep sun flecks intact in those hollows.
        shade*=mix(.43,1.,smoothstep(.31,.77,vLight.z));
        float direct=vis*max(0.,dot(n,uSun));
        outColor=albedo*vTint*(vec3(.84,.92,1.08)*shade+vec3(1.,.98,.83)*direct*cloudShade());
        outColor*=.61+.39*smoothstep(-.1,.56,height);
      #else
        if(dot(n,eye)<0.)n=-n;
        vec3 pigment=srgbToLin(stamp.rgb/max(stamp.a,.013))*vTint;
        float sky=vLight.x;
        float baked=vLight.y;
        float phase=vLight.z;
        float lam=dot(n,uSun);
        float sheen=pow(max(0.,1.-dot(eye,n)),2.);
        float forward=pow(max(0.,-dot(eye,uSun)),2.);
        float vis=sunlight(baked);
        #ifdef MICRO
          // The tissue atlas contains raw pigments, vein thickness and
          // epidermis relief. A true two-sided material: on the underside
          // the vessel network blocks the penetrating, yellow-green light.
          vec3 tissue=stamp.rgb/max(stamp.a,.015);
          vis=fineTransmittance(vis);
          float tender=step(1.5,phase);
          phase-=2.*tender;
          float chl=tissue.r;
          float vein=clamp(tissue.g,0.,1.);
          float age=smoothstep(.12,.79,chl);
          // Current-year extensions carry thinner, less pigmented blades.
          // Their veins still shadow the membrane; shaded leaves emit no light.
          age*=1.-(.56+.26*phase)*tender;
          float raised=tissue.b;
          vec3 px=dFdx(vGround),py=dFdy(vGround);
          vec3 tx=cross(py,n),ty=cross(n,px);
          float jac=dot(px,tx);
          vec3 slope=sign(jac)*(dFdx(raised)*tx+dFdy(raised)*ty);
          float resolution=1.-smoothstep(.00022,.004,sqrt(abs(jac)));
          vec3 wrinkle=.00078*resolution*slope/max(abs(jac),1.e-10);
          n=stem?n:normalize(n-wrinkle);
          // Separate fresh emerging tips from the thick, hardened older leaves.
          vec3 coat=mix(vec3(.144,.212,.032),vec3(.037,.079,.011),age);
          coat+=vec3(.134,.141,.038)*vein;
          coat*=vTint*(.89+.137*phase+.046*vLight.w);
          vec3 through=mix(vec3(.203,.31,.033),vec3(.024,.068,.005),age);
          through*=vTint*max(.214,1.-1.61*vein)*(.80+.38*raised);
          through*=mix(vec3(1.),vec3(1.18,1.055,1.09),tender);
          coat*=mix(vec3(1.),vec3(1.10,1.,1.04),tender);
          float margin=1.-smoothstep(.43,.91,stamp.a);
          if(stem){
            coat=vec3(.143,.099,.037);
            through=vec3(0.);
            margin=0.;
          }
          lam=dot(n,uSun);
          sheen=pow(max(0.,1.-dot(eye,n)),2.);
          float path=pow(abs(lam),.75);
          vec3 beam=lam>=0.?coat*vec3(1.05,1.,.809)*path:
            through*vec3(.78,1.038,.78)*path*(.64+.4*forward);
          float glint=pow(max(0.,dot(n,normalize(eye+uSun))),67.)*max(0.,.43+.4*phase);
          if(!stem)beam+=vec3(.84,.9,.91)*(.18+.41*sheen)*glint+
            vec3(.17,.225,.041)*margin*(.2+.65*forward);
          vec3 ambience=coat*(vec3(.58,.93,.91)*((.009+.21*sky)*(.61+.29*n.y))+vec3(.001,.004,.001));
          ambience+=vec3(.005,.011,.013)*sky*sheen;
          vis=vis*mix(.56,1.,vis)*(.58+.42*baked);
          outColor=ambience+beam*(vis*cloudShade());
          outColor*=vec3(.84,1.,.83);
        #elif defined(TIPS)
          vec3 tissue=stamp.rgb/max(stamp.a,.015);
          float age=smoothstep(.15,.83,tissue.r);
          vec3 coat=mix(vec3(.185,.241,.043),vec3(.067,.12,.021),age);
          coat*=vTint*(1.+.23*tissue.g);
          float energy=clamp(.24*vis+.76*baked,0.,1.);
          // Channels encode concentration and rib thickness, not diffuse RGB.
          // Grazing light travels further through tissue. An exposed thin
          // blade lights up from behind; a vein or an overlapped blade does not.
          float back=max(0.,-lam);
          float mass=mix(.92,.57,age)*(1.-.61*clamp(tissue.g,0.,1.));
          float incident=max(0.,lam)+back*(.47+.31*forward)*mass;
          float direct=energy*(.31+.69*energy);
          float ambient=.006+.161*sky*sky;
          float highlight=bladeGlint(n,normalize(eye+uSun));
          vec3 gild=vec3(.96,.95,.763)*(.38+.49*sheen)*highlight;
          outColor=coat*(vec3(.81,.98,.89)*ambient+vec3(1.,1.,.83)*(1.782*direct*incident));
          outColor+=coat*vec3(.085,.35,.015)*back*direct*mass;
          outColor+=gild*direct;
          outColor+=vec3(.051,.05,.044)*smoothstep(.043,.158,outColor.g);
          outColor*=mix(.53,1.01,smoothstep(.013,.083,outColor.g));
          outColor*=.77+.23*smoothstep(.32,.89,stamp.a);
          outColor*=cloudShade();
        #elif defined(SPRAY)
          // Each small shoot has its own moving, oblique tangent frame. The
          // texture holds per-blade normals/occlusion rather than baked light.
          // Reconstruct leaf directions before applying light from the scene.
          vec3 prop=stamp.rgb/max(stamp.a,.015);
          vec3 plane=normalize(vN),xAxis=normalize(vS),yAxis=normalize(cross(plane,xAxis));
          vec2 curl=clamp(2.*prop.rg-1.,vec2(-1.),vec2(1.));
          vec3 blade=normalize(xAxis*curl.x+yAxis*curl.y+plane*sqrt(max(.028,1.-dot(curl,curl))));
          if(dot(blade,eye)<0.)blade=-blade;
          float ratio=clamp(1.69*prop.b,.26,1.42);
          float angle=dot(blade,uSun);
          float branch=smoothstep(.064,.23,prop.b);
          float tender=step(1.5,vUV.y)*step(.5,vUV.x);
          vec3 ink=mix(vec3(.114,.077,.034),mix(vec3(.102,.182,.027),vec3(.145,.213,.035),tender),branch);
          vec3 leaf=ink*vTint*ratio;
          float p=clamp(baked,0.,1.);
          float nearMix=1.-smoothstep(6.7,18.,distance(vGround,cameraPosition));
          float direct=mix(p,vis,nearMix*.76);
          // A measured visibility of 0.35 is partly open to the sky.
          // Squaring it throughout the entire tree made the young exposed
          // rim look as dark as wood under two overlapping older boughs.
          float outerLight=smoothstep(.67,.91,vLight.w)*(.74+.26*smoothstep(.13,.62,sky));
          direct*=mix(.065+.935*direct,.84+.16*direct,outerLight);
          float light=max(0.,angle)+max(0.,-angle)*branch*(.41+.34*forward+.25*tender);
          float gloss=bladeGlint(blade,normalize(eye+uSun));
          float wet=pow(max(0.,1.-dot(eye,blade)),2.);
          
          float crown=smoothstep(.34,.87,vLight.w);
          vec3 spec=vec3(.99,.961,.727)*(.282+.263*wet)*gloss*max(.068,p)*branch;
          spec*=.31+.69*vTint.g;
          float diffuseSky=mix(sky*sky,sky,outerLight*(.68+.21*blade.y));
          float indirect=.004+.169*diffuseSky*(.91+.28*blade.y);
          vec3 diffuse=leaf*(vec3(.78,.93,1.15)*indirect+vec3(1.,.992,.81)*(1.27*light*direct));
          vec3 glint=vec3(.061,.053,.045)*smoothstep(.038,.188,diffuse.g);
          outColor=(diffuse+spec+glint)*cloudShade()+vec3(.004,.006,.009)*wet*sky;
          
          outColor*=.79+.26*smoothstep(.007,.027,outColor.g);
          outColor*=mix(.47,1.24,crown);
          if(vUV.y<.5) {
            // Grazing shoots absorb more light. Glints are confined to
            // individual sun-facing blades, not the flat twig silhouette.
            float rim=1.-.59*oblique;
            float relief=mix(.57,1.061,smoothstep(.014,.096,outColor.g));
            outColor*=rim*relief;
            outColor+=vec3(.93,.91,.75)*gloss*direct*branch*rim*0.118;
            outColor*=.73+.27*smoothstep(.18,.84,stamp.a);
            outColor+=vec3(.009,.007,.018)*smoothstep(.033,.172,outColor.g);
            outColor+=vec3(.00053,.00092,.00073)*(1.-sky);
            // Secondary green light from neighbouring foliage fills sheltered
            // leaves at the wood edge; open highlights and deep occlusion stay put.
            float fill=sky*(1.-.56*direct)*smoothstep(.0008,.022,outColor.g)*(1.-smoothstep(.065,.19,outColor.g));
            outColor+=vec3(.0051,.0093,.0021)*fill;
          }
          // Occluded lower growth has very little of that secondary sky
          // illumination. Keep its dark openings even beside bright tips.
          float sheltered=(1.-smoothstep(.60,.82,vLight.w))*(1.-smoothstep(.023,.079,outColor.g));
          outColor*=1.-.28*sheltered;
          float recess=(1.-smoothstep(.19,.62,sky))*(1.-smoothstep(.13,.5,direct));
          outColor*=1.-.33*recess*(.31+.69*(1.-smoothstep(.66,.88,vLight.w)));
          #ifdef SPRAY_RESOLVE_HI
            if(bladeResolve>.006&&stamp.a>.31){
              float pixelScale=mix(.72,.465,bladeResolve);
              vec4 resolved=terminal?texture2DGradEXT(uTerminal,leafletUV,leafDx*pixelScale,leafDy*pixelScale):
                texture2DGradEXT(uMap,leafletUV,leafDx*pixelScale,leafDy*pixelScale);
              float inside=smoothstep(.31,.67,stamp.a)*smoothstep(.30,.73,resolved.a);
              vec3 structure=(resolved.rgb*stamp.a-stamp.rgb*resolved.a)/max(.092,resolved.a*stamp.a);
              vec2 slope=clamp(2.*structure.rg,vec2(-.26),vec2(.26));
              vec3 normalDelta=xAxis*slope.x+yAxis*slope.y;
              float litDifference=dot(normalDelta,uSun)*sign(dot(blade,plane));
              // Restore contrast in the already-lit tissue rather than
              // sharpening the silhouette or introducing white wax glints.
              float relief=2.19*structure.b+litDifference*mix(.58,1.43,direct);
              outColor*=1.+bladeResolve*inside*clamp(relief,-.42,.47);
            }
          #endif
        #else
          // The coarser boughs already contain per-leaf occlusion and glints.
          // Their directional response comes from the same five-ray cache.
          float scatter=.53+.35*abs(lam)+.16*forward;
          #ifdef MID
            float gain=.006+.17*sky*sky+1.48*scatter*vis*vis;
          #else
            float gain=.005+.145*sky*sky+.89*scatter*vis*vis;
          #endif
          outColor=pigment*(gain*cloudShade());
          outColor+=vec3(.003,.005,.004)*sky*sheen;
          outColor*=vec3(.926,.94,.892);

          outColor+=vec3(.025,.025,.039)*smoothstep(.03,.213,outColor.g);
          #ifdef MID
            vec3 highlight=vec3(.188,.182,.127)*pow(smoothstep(.026,.164,pigment.g*vis),4.);
            outColor+=highlight*(.30+.42*sheen);
            float crownHeight=smoothstep(.21,.89,vLight.w);
            outColor*=vec3(1.02,1.06,.97)*mix(.68,1.26,crownHeight);
            outColor*=mix(.624,1.32,smoothstep(.014,.057,outColor.g));
            outColor+=vec3(.003,.006,.0037)*sky*(.44+.56*crownHeight);
            outColor+=vec3(.0112,.0179,.0046)*crownHeight*sky*(.54+.42*vis);
            outColor+=vec3(.00065,.0016,.00071)*(.91-.61*sky);
            float filled=(.42+.58*sky)*(1.-.4*vis)*smoothstep(.0006,.02,outColor.g)*(1.-smoothstep(.069,.20,outColor.g));
            outColor+=vec3(.0063,.0109,.0023)*filled;
            #ifndef RIM_LOD
              // As a bough resolves into a full crown, its geometric holes
              // stop contributing independent dark samples. Restore the soft
              // inter-leaf bounce seen in that proxy, in its transfer band
              // only; nearby bark hollows and the ridge grade stay intact.
              float handover=smoothstep(.60*uRadii.z,.97*uRadii.z,vRelativeDistance);
              float pocket=smoothstep(.0007,.015,outColor.g)*(1.-smoothstep(.067,.20,outColor.g));
              outColor+=vec3(.0072,.0123,.0036)*handover*(.32+.68*sky)*pocket;
            #endif
            float recess=(1.-smoothstep(.17,.61,sky))*(1.-smoothstep(.19,.55,vis));
            outColor*=1.-.29*recess*(.29+.71*(1.-crownHeight));
            #ifdef SHORT_RANGE
              // On economy devices this layer takes over at half the usual
              // distance. There the observer still sees shaded recesses of
              // individual branches, not a fully diffuse distant crown.
              float nearBough=1.-smoothstep(28.,38.,vRelativeDistance);
              float relief=.20+.40*smoothstep(.0008,.074,outColor.g)+.12*smoothstep(.061,.26,outColor.g);
              // Dark low old growth and sunwashed high-growth sprays have
              // different radiance. Recover the diffuse side of the crown
              // without lifting the recesses next to the forest floor.
              float upper=smoothstep(.55,.89,vLight.w)*(1.-smoothstep(.60,1.05,vTint.g));
              float bright=smoothstep(.61,1.2,vTint.g)*(1.-smoothstep(.68,.92,vLight.w));
              float band=smoothstep(.002,.032,outColor.g)*(1.-smoothstep(.09,.31,outColor.g));
              relief+=.32*upper*(.38+.62*band);
              nearBough=clamp(nearBough+bright*.30,0.,1.);
              outColor*=mix(vec3(1.),relief*mix(vec3(1.),vec3(.895,.969,.77),bright*band),nearBough);
            #endif
          #endif
        #endif
      #endif
      #ifdef RIM_LOD
        // A three-dimensional tip emerging from a distant, prelit crown
        // must inherit that crown's broad light pattern. Reproject into the
        // same atlas cell; keep the fine live texture and motion, but do
        // not stick isolated white spots into an otherwise shaded bough.
        vec4 under=texture2D(uCrown,vCrownUV,.86);
        vec3 base=srgbToLin(under.rgb/max(.01,under.a))*vTint;
        float target=max(.0013,dot(base,vec3(.24,.745,.075))-.0068);
        float lum=dot(outColor,vec3(.213,.715,.072));
        float match=clamp((target+.003)/(lum+.003),.26,1.31);
        float covered=smoothstep(.12,.67,under.a);
        outColor*=mix(.69,mix(1.,match,.86),covered);
      #endif
    `+COVERAGE_END;
  // Foliage smaller than a normal shadow-map texel needs its own light-space
  // grid. A second 5.8m crop follows only the nearest shoots. It is never
  // drawn out in the field or on the economy setting. All vertices use the
  // same wind and leaf mask as the main scene; the depth is not a baked decal.
  function closeLight(ctx,T,keep,low) {
    const {renderer,camera}=ctx;
    const enabled=!!(ctx.treeBudget?.detailShadows??!low)&&renderer.capabilities.isWebGL2;
    const uFineDepth={value:null},uFineProjection={value:new T.Matrix4()},uFineUse={value:0};
    const uniforms={uFineDepth,uFineProjection,uFineUse};
    const none={uniforms,use:false,register(){},refresh(){}};
    if(!enabled)return none;
    const scene=new T.Scene(),pairs=[];
    const extent=2.91;
    const sun=ctx.sunDirection||new T.Vector3(...SUN);
    const U=new T.Vector3(sun.z,0,-sun.x).normalize();
    const V=new T.Vector3().crossVectors(sun,U).normalize();
    const dir=new T.Vector3(),aim=new T.Vector3(),anchor=new T.Vector3(),save=new T.Color();
    const cameraSun=new T.OrthographicCamera(-extent,extent,extent,-extent,.1,37.1);
    let tex=null;
    const resolution=min(1024,renderer.capabilities.maxTextureSize);
    const step=2*extent/resolution;
    function register(mesh) {
      if(mesh.material.defines.MID||mesh.material.defines.TIPS)return;
      const proxy=keep(new T.InstancedMesh(mesh.geometry,mesh.customDepthMaterial,mesh.userData.capacity));
      proxy.setColorAt(0,new T.Color());
      proxy.instanceMatrix.setUsage(T.DynamicDrawUsage);
      proxy.instanceColor.setUsage(T.DynamicDrawUsage);
      proxy.userData.capacity=mesh.userData.capacity;
      mesh.fineProxy=proxy;
      proxy.count=0;proxy.visible=false;
      scene.add(proxy);
      pairs.push({mesh,proxy,detail:mesh.material.defines.MICRO});
    }
    function refresh(){
      if(!renderer.shadowMap.enabled){uFineUse.value=0;return;}
      if(uFineUse.value>0&&!(ctx.detailLightDue??renderer.shadowMap.needsUpdate))return;
      let active=false;
      for(const pair of pairs){
        const {mesh,proxy}=pair;
        proxy.visible=proxy.count>0;
        if(!proxy.visible)continue;
        proxy.instanceMatrix.needsUpdate=true;
        proxy.instanceColor.needsUpdate=true;
        proxy.computeBoundingSphere();
        proxy.boundingSphere.radius+=.26;
        if(pair.detail&&mesh.visible)active=true;
      }
      if(!active){uFineUse.value=0;return;}
      if(!tex) {
        tex=keep(new T.WebGLRenderTarget(resolution,resolution,{
          magFilter:T.NearestFilter,minFilter:T.NearestFilter,
          generateMipmaps:false,depthBuffer:true,stencilBuffer:false
        }));
        tex.texture.name='Листья · микротень';
        
        // A 24-bit native depth attachment keeps the tiny self-shadow
        // bias stable on silhouettes and mobile mediump texture paths.
        const precision=new T.DepthTexture(resolution,resolution,T.UnsignedIntType);
        precision.minFilter=T.NearestFilter;precision.magFilter=T.NearestFilter;
        tex.depthTexture=precision;
        uFineDepth.value=precision;
      }
      camera.getWorldDirection(dir);
      aim.copy(camera.position).addScaledVector(dir,1.21);
      const x=Math.round(aim.dot(U)/step)*step, y=Math.round(aim.dot(V)/step)*step;
      anchor.copy(U).multiplyScalar(x).addScaledVector(V,y).addScaledVector(sun,Math.round(aim.dot(sun)*4)/4);
      cameraSun.position.copy(anchor).addScaledVector(sun,18.75);
      cameraSun.lookAt(anchor);
      cameraSun.updateMatrixWorld(true);
      uFineProjection.value.multiplyMatrices(cameraSun.projectionMatrix,cameraSun.matrixWorldInverse);
      const target=renderer.getRenderTarget(),alpha=renderer.getClearAlpha(),scissor=renderer.getScissorTest();
      const scheduled=renderer.shadowMap.needsUpdate,auto=renderer.autoClear;
      renderer.getClearColor(save);
      try {
        renderer.shadowMap.enabled=false;
        renderer.autoClear=true;
        renderer.setRenderTarget(tex);
        renderer.setClearColor(0xffffff,1);
        renderer.render(scene,cameraSun);
        uFineUse.value=1;
      } finally {
        renderer.setClearColor(save,alpha);
        renderer.setRenderTarget(target);
        renderer.setScissorTest(scissor);
        renderer.autoClear=auto;
        renderer.shadowMap.enabled=true;
        renderer.shadowMap.needsUpdate=scheduled;
      }
    }
    return {uniforms,use:true,register,refresh,extent};
  }

  // Keep the original probe ordering. Consecutive sockets grow on the
  // same bough, so a modest number of conservative boxes is sufficient.
  const SHOOT_BLOCK=24;
  function shootBoxes(shoots){
    const bounds=new Float64Array(6*Math.ceil(shoots.length/SHOOT_BLOCK));
    for(let i=0;i<shoots.length;i+=SHOOT_BLOCK){
      const o=6*i/SHOOT_BLOCK,p=shoots[i].p;
      for(let j=0;j<3;j++)bounds[o+j]=bounds[o+j+3]=p[j];
      for(let k=i+1;k<min(i+SHOOT_BLOCK,shoots.length);k++){
        const v=shoots[k].p;
        for(let j=0;j<3;j++){
          if(v[j]<bounds[o+j])bounds[o+j]=v[j];
          if(v[j]>bounds[o+j+3])bounds[o+j+3]=v[j];
        }
      }
    }
    return bounds;
  }
  function nearShootBox(b,o,x,y,z,w2,h2,limit2){
    const a=max(b[o]-x,0,x-b[o+3]),c=max(b[o+2]-z,0,z-b[o+5]);
    const v=max(b[o+1]-y,0,y-b[o+4]);
    return (a*a+c*c)*w2+v*v*h2<=limit2+1.e-7;
  }
  function nearForest(env) {
    const {ctx,T,low,radii,maps,getMap,container,keep,uniforms,atlas,data,coverage}=env;
    const light=closeLight(ctx,T,keep,low);
    const batch=[],models=[],matrices=new T.Matrix4(),matColor=new T.Color();
    const eye=ctx.camera.position,dir=new T.Vector3(),prev=new T.Vector3(1e8,1e8,1e8);
    const rotation=new T.Quaternion(),previousRotation=new T.Quaternion();
    // Only the Smooth preset still budgets individual near leaf shoots.
    const budget=floor(max(72,min(660,ctx.treeBudget?.leaves??117))), outer=radii.x;
    const shortCost=.524;
    const bins=new Map(),scale=55;
    const modelKey=t=>t.edgeForm&&atlas.visibility?.length>=20?16+t.edgeForm:
      t.layered&&atlas.visibility?.[16]?16:t.type+(t.coppice?8:0);
    const scan=radii.z*1.17+.58;
    const halo=low?0:max(0,radii.z-103)*1.17;
    let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
    // Include existing trees beyond the gameplay/collision list only where
    // the longer eye range can now reach them. The world stays planted once.
    for(const t of halo?data.all:data.active) {
      if(halo&&(abs(t.x)>LOCAL_X+halo||t.z<LOCAL_NORTH-halo||t.z>LOCAL_SOUTH+halo))continue;
      const ix=floor(t.x/scale),iz=floor(t.z/scale),key=ix+iz*1024;
      if(!bins.has(key))bins.set(key,[]);
      bins.get(key).push(t);
      minX=min(minX,ix);maxX=max(maxX,ix);minZ=min(minZ,iz);maxZ=max(maxZ,iz);
    }
    const populations=[];
    if(halo&&bins.size){
      // Bound each prototype by the largest bin window any eye can scan.
      // Prefix sums are built once; this includes off-screen trees, so no
      // admitted crown can hit a silent GPU-instance limit at a dense stand.
      const nx=maxX-minX+1,nz=maxZ-minZ+1,row=nx+1,forms=20;
      const counts=Array.from({length:forms},()=>new Uint32Array(row*(nz+1)));
      for(const members of bins.values()){
        const t=members[0],x=floor(t.x/scale)-minX+1,z=floor(t.z/scale)-minZ+1;
        for(const member of members)counts[modelKey(member)][x+z*row]++;
      }
      const extent=Math.ceil(scan/scale);
      for(let f=0;f<forms;f++){
        const a=counts[f];
        for(let z=1;z<=nz;z++)for(let x=1;x<=nx;x++){
          const i=x+z*row;a[i]+=a[i-1]+a[i-row]-a[i-row-1];
        }
        let cap=0;
        for(let z=0;z<nz;z++)for(let x=0;x<nx;x++){
          const l=max(0,x-extent),r=min(nx,x+extent+1);
          const b=max(0,z-extent)*row,t=min(nz,z+extent+1)*row;
          cap=max(cap,a[t+r]-a[b+r]-a[t+l]+a[b+l]);
        }
        populations[f]=cap;
      }
    }
    for(const slot of ['bunch','bark'])maps[slot]=getMap(slot);
    maps.spray=getMap('leaflets');
    maps.terminal=getMap('terminals');
    maps.leaf=getMap('tissue');
    function surface(slot,defs) {
      const common={side:T.DoubleSide,vertexShader:V_FOLIAGE,extensions:{derivatives:true}};
      const paint=keep(new T.ShaderMaterial({...common,
        name:'Crown · '+slot,defines:coverage&&!defs.WOOD?{...defs,COVERAGE:1}:defs,lights:true,fog:true,
        alphaToCoverage:!!(coverage&&!defs.WOOD),
        uniforms:Object.assign(uniforms(slot,true),light.uniforms),fragmentShader:F_FOLIAGE
      }));
      if(defs.RIM_LOD)return {paint,depth:null}; // Entirely outside the local shadow crop.
      const depth=keep(new T.ShaderMaterial({...common,
        name:'Crown · shadow '+slot,defines:{...defs,TREE_DEPTH:1},
        uniforms:uniforms(slot),fragmentShader:F_SHADOW
      }));
      depth.shadowSide=T.DoubleSide;
      if(!defs.MICRO) {
        paint.depthWide=keep(new T.ShaderMaterial({...common,
          name:'Crown · canopy depth '+slot,defines:{...defs,TREE_DEPTH:1,SUN_DEPTH:1},
          uniforms:uniforms(slot),fragmentShader:F_SHADOW
        }));
        paint.depthWide.shadowSide=T.DoubleSide;
      }
      return {paint,depth};
    }
    const roundYoung=low?{}:{ROUND_YOUNG:1};
    const bark=surface('bark',{WOOD:1,...roundYoung}),midbark=surface('bark',{WOOD:1,MID:1,...roundYoung});
    const leaves=low?surface('leaf',{MICRO:1}):null,boughs=surface('bunch',low?{BUNCH:1,MID:1,SHORT_RANGE:1}:{BUNCH:1,MID:1,CANOPY_RELIEF:1});
    const detail=surface('spray',low?{SPRAY:1}:{SPRAY:1,CANOPY_RELIEF:1,ENTIRE_CROWN:1,...roundYoung,
      ...(ctx.renderer.capabilities.isWebGL2?{SPRAY_RESOLVE_HI:1}:{})});
    // The additional independent tip normals use a thirteenth attribute.
    // Keep the full geometric blades on constrained devices, omitting only
    // this extra intermediate band when the adapter cannot bind it.
    const tipDensity=ctx.renderer.capabilities.maxAttributes<13?0:
      clamp(ctx.treeBudget?.tips??(low?0:.47));
    const tipMaterial=tipDensity?surface('leaf',low?{TIPS:1,CANOPY_RELIEF:1}:
      {TIPS:1,CANOPY_RELIEF:1,ENTIRE_CROWN:1,...roundYoung}):null;
    function make(geo,shader,limit,level,lightCaster=true) {
      const mesh=keep(new T.InstancedMesh(geo,shader.paint,limit));
      mesh.name='Лес · '+level;
      mesh.castShadow=false;mesh.receiveShadow=true;
      mesh.customDepthMaterial=shader.depth;
      mesh.count=0;mesh.visible=false;
      mesh.setColorAt(0,matColor);
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.instanceColor.setUsage(T.DynamicDrawUsage);
      mesh.userData.capacity=limit;
      mesh.renderOrder=level===0?-3:level===1?-2:-1;
      if(lightCaster)light.register(mesh);
      batch.push(mesh);container.add(mesh);return mesh;
    }
    function get(k){
      if(models[k])return models[k];
      const shape=treeSkeleton(k<8?k:k+8);
      const cache=new Uint8Array(shape.sprays.length*5).fill(89);
      cache.set(Uint8Array.from(atob(atlas.visibility[k]),x=>x.charCodeAt(0)).subarray(0,cache.length));
      const cardLight=low?cache:boughExposure(shape,cache);
      const capacity=populations[k]||0;
      const info={shape,cache,cardLight,capacity};
      info.bough=make(crownGeometry(T,keep,shape,cardLight,true),boughs,280,2);
      info.trunk=make(woodGeometry(T,keep,shape,true),midbark,max(280,capacity),0);
      models[k]=info;
      return info;
    }
    function branch(set) {
      if(set.twig)return;
      const capacity=max(232,set.capacity);
      set.twig=make(crownGeometry(T,keep,set.shape,set.cardLight,false),detail,capacity,1);
      set.wood=make(woodGeometry(T,keep,set.shape,false),bark,96,0);
      if(tipMaterial)set.tips=make(sunLeaves(T,keep,set.shape,set.cardLight,set.shape.layered?min(1.,tipDensity*1.72):tipDensity),tipMaterial,capacity,1);
    }
    const bladeCache=new Map();
    function macro(set,coppice=false){
      const key=coppice?'young':'leaf';
      if(set[key])return set[key];
      const id=set.shape.type+(coppice?8:0);
      if(bladeCache.has(id))return set[key]=bladeCache.get(id);
      const specimens=coppice?[4,5,6,7]:set.shape.type===0?[0,1,2,3,8,9,10]:[0,1,2,3];
      const maximum=coppice?Math.ceil(budget/shortCost):budget;
      set[key]=specimens.map(variant=>make(leafGeometry(T,keep,set.shape.type,variant,low),leaves,maximum,1));
      bladeCache.set(id,set[key]);
      return set[key];
    }
    function modelFor(t) {
      return get(modelKey(t));
    }
    // Compact the draw lists independently for the eye, the 52m light tile
    // and the small floating leaf tile. A stand behind the camera can still
    // cast dappled sun onto the field without submitting its bark to the eye.
    const matrixVP=new T.Matrix4(),frustum=new T.Frustum();
    const sun=ctx.sunDirection||new T.Vector3(...SUN);
    const U=new T.Vector3(sun.z,0,-sun.x).normalize();
    const V=new T.Vector3().crossVectors(sun,U).normalize();
    const span=ctx.sun?.shadow?.camera?.right||(low?18:26);
    const wide=[];
    const fine=light.use;
    let lastFov=0,lastAspect=0;
    function sees(x,y,z,rx,ry,pad){
      const a=rx*rx,b=ry*ry-a;
      for(const p of frustum.planes){
        const n=p.normal;
        if(n.x*x+n.y*y+n.z*z+p.constant < -sqrt(a+b*n.y*n.y)-pad)return false;
      }
      return true;
    }
    function inLight(x,y,z,rx,ry,width) {
      return abs(U.x*x+U.z*z)<=width+rx&&
        abs(V.x*x+V.y*y+V.z*z)<=width+sqrt((1-V.y*V.y)*rx*rx+V.y*V.y*ry*ry);
    }
    // The solar basis, trunk transform and undeformed wood are immutable.
    // Cache exact projected support per prototype/tree on first approach,
    // instead of submitting all crowns touching a broad enclosing sphere.
    const crops=new WeakMap();
    function reachesCrop(tree,mesh,key) {
      let pair=crops.get(tree);
      if(!pair){pair=[];crops.set(tree,pair);}
      let range=pair[key];
      if(!range){
        const m=matrices.elements,a=mesh.geometry.attributes.position.array;
        const young=key===0&&tree.tall<.651;
        const base=young?mesh.geometry.attributes.sprigBase.array:null;
        const life=young?mesh.geometry.attributes.life.array:null;
        const tex=young?mesh.geometry.attributes.uv.array:null;
        const ax=m[0]*U.x+m[2]*U.z, az=m[8]*U.x+m[10]*U.z;
        const bx=m[0]*V.x+m[2]*V.z, by=m[5]*V.y, bz=m[8]*V.x+m[10]*V.z;
        let l=Infinity,r=-Infinity,b=Infinity,h=-Infinity;
        for(let i=0;i<a.length;i+=3){
          const u=ax*a[i]+az*a[i+2];
          const lift=young&&tex[2*i/3]<1.5?base[i+1]+1.04*(a[i+1]-base[i+1])-.102*life[4*i/3+1]**2:a[i+1];
          const v=bx*a[i]+by*lift+bz*a[i+2];
          if(u<l)l=u;if(u>r)r=u;if(v<b)b=v;if(v>h)h=v;
        }
        // The intermediate wood is a convex interpolation between the
        // full and contracted vertices, so both endpoints bound it.
        const end=mesh.geometry.attributes.cambium?.array;
        if(end)for(let i=0;i<end.length;i+=4){
          const u=ax*end[i]+az*end[i+2];
          const v=bx*end[i]+by*end[i+1]+bz*end[i+2];
          if(u<l)l=u;if(u>r)r=u;if(v<b)b=v;if(v>h)h=v;
        }
        range=pair[key]={l,r,b,h};
      }
      // Guard cached motion (.145 m), aiming (.052 m), the full wind
      // excursion, depth texel snap and float precision at distant roots.
      const x=tree.x-eye.x-1.21*dir.x,y=tree.y-eye.y-1.21*dir.y,z=tree.z-eye.z-1.21*dir.z;
      const u=x*U.x+z*U.z,v=x*V.x+y*V.y+z*V.z,span=light.extent+.405;
      return u+range.l<=span&&u+range.r>=-span&&v+range.b<=span&&v+range.h>=-span;
    }
    function push(mesh) {
      const i=mesh.count;
      if(i>=mesh.userData.capacity)return;
      mesh.setMatrixAt(i,matrices);
      mesh.setColorAt(i,matColor);
      mesh.count++;
    }
    // Only trim the broad directional pass. The small leaf tile must
    // retain off-screen casters that reach visible folds of a nearby leaf.
    let shadowSector;
    function shadow(original){
      if(ctx.shadowCone&&!ctx.shadowCone.visible(original.geometry,matrices))return;
      let caster=original.shadowProxy;
      if(!caster){
        caster=keep(new T.InstancedMesh(original.geometry,original.material,original.userData.capacity));
        caster.name='Лес · отбрасываемая тень';
        caster.frustumCulled=false;
        caster.castShadow=true;
        caster.customDepthMaterial=original.material.depthWide;
        caster.onBeforeShadow=()=>{caster.count=caster.casterCount;};
        caster.onAfterShadow=()=>{caster.count=0;};
        caster.count=0;
        caster.userData.capacity=original.userData.capacity;
        caster.setColorAt(0,matColor);
        caster.instanceMatrix.setUsage(T.DynamicDrawUsage);
        caster.instanceColor.setUsage(T.DynamicDrawUsage);
        container.add(caster);
        original.shadowProxy=caster;
        wide.push(caster);
      }
      push(caster);
    }
    function update(){
      const cam=ctx.camera;
      // Facing almost straight up can keep the gaze vector stationary
      // while a wide yaw turn moves both edges of the camera frustum.
      cam.getWorldQuaternion(rotation);
      dir.set(0,0,-1).applyQuaternion(rotation);
      if(shadowSector===ctx.shadowCone?.version&&
        eye.distanceToSquared(prev)<min(.021,.0029*radii.x*radii.x)&&abs(rotation.dot(previousRotation))>.99978&&
        abs(lastFov-cam.fov)<.9&&abs(lastAspect-cam.aspect)<.015)return light.refresh();
      shadowSector=ctx.shadowCone?.version;
      previousRotation.copy(rotation);prev.copy(eye);
      lastFov=cam.fov;lastAspect=cam.aspect;
      frustum.setFromProjectionMatrix(matrixVP.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
      const nearby=[];
      for(const obj of batch){obj.count=0;if(obj.fineProxy)obj.fineProxy.count=0;}
      for(const obj of wide)obj.count=0;
      const left=floor((eye.x-scan)/scale),right=floor((eye.x+scan)/scale);
      const front=floor((eye.z-scan)/scale),back=floor((eye.z+scan)/scale);
      for(let j=front;j<=back;j++)for(let i=left;i<=right;i++) {
        const members=bins.get(i+j*1024);
        if(!members)continue;
        for(const t of members){
          const dx=t.x-eye.x,dz=t.z-eye.z;
          const d=sqrt(dx*dx+dz*dz),size=max(.65,min(t.tall,1.17));
          const end=size*radii.z;
          if(d>end+.38)continue;
          const y=t.y+t.h*.51,dy=y-eye.y;
          const crownPad=!low&&d>8.33&&d<.864*end+.38&&t.tall<.56&&t.width>t.tall*1.11?1.18:0.;
          const rx=t.r*1.18+.28,ry=t.h*.64+.32;
          const view=sees(t.x,y,t.z,rx,ry+crownPad,.38+d*.058);
          const lightHit=d<span*1.65+rx&&inLight(dx,dy,dz,rx,ry,span+.56);
          const slip=fine&&d<25+rx&&inLight(dx,dy,dz,rx,ry,4.52);
          const close=low&&d<t.r*1.28+outer+1.4;
          if(!view&&!lightHit&&!slip&&!close)continue;
          const A=t.cos*t.width,B=t.sin*t.width;
          matrices.set(A,0,B,t.x,0,t.tall,0,t.y,-B,0,A,t.z,0,0,0,1);
          matColor.setRGB(t.red,t.green,t.blue);
          const set=modelFor(t);
          if(view){
            // The broad approximate crown is only painted by Smooth.
            // High still uses it in the light pass below, never in the eye.
            if(low&&d>size*radii.y*.79-.38)push(set.bough);
            if(d>size*radii.w-.38)push(set.trunk);
            if(d<=size*(low?radii.y:radii.z)+.38){
              branch(set);
              push(set.twig);
              if(set.tips)push(set.tips);
              if(d<=size*radii.w+.38)push(set.wood);
            }
          }
          if(lightHit) {
            shadow(set.trunk);
            if(d<(low?13.5:18.9)*size){branch(set);shadow(set.twig);}
            else shadow(set.bough);
          }
          if(slip){
            branch(set);
            if(d<size*radii.y+.38&&reachesCrop(t,set.twig,0))push(set.twig.fineProxy);
            if(d<size*radii.w+.38&&reachesCrop(t,set.wood,1))push(set.wood.fineProxy);
          }
          if(!close||d>size*radii.y*.79)continue;
          const shoots=set.shape.sprays;
          const maximum=(outer+.57)**2;
          const block=SHOOT_BLOCK;
          // Adjacent sockets belong to the same bough. Reject a whole bough
          // only if its exact local axis-aligned box lies outside the sphere
          // of possible detailed leaves. Retain the original insertion order.
          const large=t.h>2.65*(outer+.57);
          let extents=set.shootBounds,lx=0,ly=0,lz=0,w2=0,h2=0;
          if(large){
            if(!extents)set.shootBounds=extents=shootBoxes(shoots);
            const ex=eye.x-t.x,ez=eye.z-t.z;
            lx=(t.cos*ex-t.sin*ez)/t.width;
            lz=(t.sin*ex+t.cos*ez)/t.width;
            ly=(eye.y-t.y)/t.tall;
            w2=t.width*t.width;h2=t.tall*t.tall;
          }
          for(let j=0;j<shoots.length;j+=block){
            const hi=min(shoots.length,j+block);
            if(large&&!nearShootBox(extents,6*j/block,lx,ly,lz,w2,h2,maximum))continue;
            for(let k=j;k<hi;k++){
              const spr=shoots[k],p=spr.p;
              const y=t.tall*p[1]+t.y;
              const by=y-eye.y;
              if(by*by>maximum)continue;
              const x=t.x+A*p[0]+B*p[2],z=t.z-B*p[0]+A*p[2],bx=x-eye.x,bz=z-eye.z;
              const q=bx*bx+by*by+bz*bz;
              if(q<maximum)nearby.push({q,spr,k,t,x,y,z,A,B,set});
            }
          }
        }
      }
      radii.x=outer;
      if(low&&nearby.length>budget){
        nearby.sort((a,b)=>a.q-b.q);
        // Keep this selection independent of the viewing direction: moving
        // the eye in place must not change the active foliage elsewhere.
        let cost=0;
        for(let i=0;i<nearby.length;i++){
          const v=nearby[i];
          cost+=v.t.tall<.651&&v.spr.atlas<8?shortCost:1;
          if(cost>budget){
            radii.x=max(.16,min(outer,sqrt(v.q)-.18));
            nearby.length=i;
            break;
          }
        }
      }
      for(const v of nearby) {
        const {t,spr,x,y,z,k,A,B,set}=v;
        if(low&&v.q>(radii.x+.18)**2)continue;
        const a=scaled(spr.side,spr.width), b=scaled(spr.dir,spr.l), c=scaled(cross(spr.side,spr.dir),spr.l);
        // Match the supple downward bend on the juvenile sheet so a real
        // close shoot emerges from exactly the same branch socket.
        if(t.tall<.651&&spr.atlas<8){
          a[1]*=1.04;b[1]=1.04*b[1]-.102;c[1]*=1.04;
        }
        const sx=x+.51*(A*b[0]+B*b[2]),sy=y+.51*t.tall*b[1],sz=z+.51*(-B*b[0]+A*b[2]);
        const rad=.73*spr.l*max(t.tall,t.width)+.092;
        const visible=sees(sx,sy,sz,rad,rad,.21+.056*sqrt(v.q));
        const shadowed=fine&&inLight(sx-eye.x,sy-eye.y,sz-eye.z,rad,rad,4.56);
        if(!visible&&!shadowed)continue;
        const chosen=macro(set,t.tall<0.651&&spr.atlas<8);
        matrices.set(
          A*a[0]+B*a[2], A*b[0]+B*b[2],A*c[0]+B*c[2],x,
          t.tall*a[1],t.tall*b[1],t.tall*c[1],y,
          -B*a[0]+A*a[2],-B*b[0]+A*b[2],-B*c[0]+A*c[2],z,
          0,0,0,1
        );
        const lit=set.cache;
        const vis=lit[5*k+(t.cos>0?1:3)]*t.cos*t.cos+lit[5*k+(t.sin>0?2:4)]*t.sin*t.sin;
        matColor.setRGB(lit[5*k]/255,vis/255,t.green*spr.tone);
        const mesh=chosen[spr.atlas>=8?spr.atlas-4:spr.atlas%4];
        // focusTransition(root) yields exactly one for every vertex past
        // this socket's seeded far edge. Account for the .145 m movement
        // cache, float roundoff and both sides of the fract() wrap.
        const hash=x*.3174+y*.463+z*.19367;
        const seed=hash-floor(hash);
        const limit=radii.x+.168-((seed<.008||seed>.992)?0:.55*(1-seed)*min(1,radii.x/2.05));
        const active=limit>0&&v.q<=limit*limit;
        // Keep a representative of every originally occupied slot. The
        // close-light pass also uses slot occupancy for bark and twig depth.
        if(visible&&(active||!mesh.count))push(mesh);
        if(shadowed&&(active||!mesh.fineProxy.count))push(mesh.fineProxy);
      }
      for(const obj of batch) {
        obj.visible=obj.count>0;
        if(obj.visible) {
          obj.instanceMatrix.needsUpdate=true;
          obj.instanceColor.needsUpdate=true;
          obj.computeBoundingSphere();
          obj.boundingSphere.radius+=obj.material.defines.ROUND_YOUNG?1.60:.42;
        }
      }
      for(const obj of wide){
        obj.casterCount=obj.count;
        obj.visible=obj.count>0;
        if(obj.visible){
          obj.instanceMatrix.needsUpdate=true;
          obj.instanceColor.needsUpdate=true;
        }
        // Three invokes onBeforeShadow only in its directional depth pass.
        // Leave the camera pass empty even for a visible shadow caster.
        obj.count=0;
      }
      light.refresh();
    }
    // Optional loading-time compilation hook. One prototype exercises every
    // material permutation; its instance counts stay zero until approached.
    function warmup(){
      const set=get(0);
      branch(set);
      if(low)macro(set);
    }
    return {update,warmup};
  }

  function build(ctx) { return buildForest(ctx); }
  if(typeof module!=='undefined' && module.exports && typeof document==='undefined'){
    module.exports={EDGE_SPECIES,boughExposure,shootBoxes,nearShootBox,SHOOT_BLOCK,forestLayout,makeSprig,sprayPoint,treeSkeleton,branchContactIndex,rand,unit,add,minus,scaled,dot,cross,length,mid,polar,clamp,smooth,FORM,H,SUN};
  }
  world.MeadowTrees={build};
})(typeof window==='undefined'?globalThis:window);
