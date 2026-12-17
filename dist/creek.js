/*
 * A shallow, single brook. A wet mineral bed and individually rooted pebbles
 * are seen through water; only the Fresnel reflection is painted on top.
 * The current uses the curving channel's coordinates, not scrolling world UVs.
 * Neither quality level renders the scene again for a reflection.
 */
(function(world){
  'use strict';
  function build(ctx){
    const T=ctx.THREE, land=ctx.terrain;
    const small=ctx.quality==='low'||ctx.mobile;
    const water=new T.BufferGeometry(), xyz=[], flow=[], orient=[], ix=[], shoals=new Map();
    const rowPitch=small?.64:.39, columns=small?7:11;
    const count=Math.ceil((land.streamStart-land.streamEnd)/rowPitch)+1;
    const groups=new T.Group();groups.name='West combe / shallow brook';
    const sun=ctx.sunDirection||new T.Vector3(-.44,.69,-.57).normalize();
    const effective=new T.Color(), warm=new T.Color(.99,.88,.72);
    const field=world.MeadowSky?.getCloudPattern?.(T);
    const clear=new T.DataTexture(new Uint8Array([0,0,0,255]),1,1,T.RGBAFormat);
    clear.needsUpdate=true;
    const uniforms=T.UniformsUtils.merge([T.UniformsLib.fog,{
      cClock:{value:0}, cSun:{value:sun}, cLight:{value:new T.Color(.99,.88,.72)},
      cWeather:{value:null}
    }]);
    // The projected cloud pattern is shared by the sky and terrain; it is not owned here.
    uniforms.cWeather.value=field||clear;
    let travel=0;
    for(let i=0;i<count;i++){
      const along=Math.min(i*rowPitch,land.streamStart-land.streamEnd), z=land.streamStart-along;
      const p=land.streamAt(Math.max(z,land.streamEnd));
      // Leave a few centimetres of mesh behind the terrain, so opaque depth
      // trims a jagged shoreline instead of making a bright polygon edge.
      const span=p.half*(.45+1.06*p.gate);
      const extent=dir=>{
        if(p.y-land.height(p.x,z)<.006)return span*.38;
        let lo=0;
        for(let hi=.14;hi<span;hi+=.14){
          if(p.y-land.height(p.x+dir*hi,z)>.003){lo=hi;continue;}
          for(let k=0;k<4;k++){
            const mid=(lo+hi)*.5;
            if(p.y-land.height(p.x+dir*mid,z)>.003)lo=mid;else hi=mid;
          }
          return Math.min(span,hi+.09);
        }
        return span;
      };
      const a=extent(-1),b=extent(1);
      const shade=ctx.treeShade?.(p.x,z)||0;
      if(i)travel+=rowPitch*Math.hypot(1,p.tilt)/(.88+.48*Math.min(1,Math.max(0,p.grade/.24)));
      for(let j=0;j<columns;j++){
        const side=j/(columns-1)*2-1;
        const x=p.x+side*(side<0?a:b);
        const y=p.y+.003*Math.sin(along*1.77+side*2.7)*p.gate;
        const depth=Math.max(0,y-land.height(x,z));
        xyz.push(x,y,z);
        flow.push(side,along,depth,p.gate);
        orient.push(p.tilt,p.grade,shade,travel);
        if(i>0&&j>0){
          const a=(i-1)*columns+j-1,b=a+1,c=i*columns+j-1,d=c+1;
          ix.push(a,b,c,b,d,c);
        }
      }
    }
    water.setIndex(ix);
    water.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    water.setAttribute('current',new T.Float32BufferAttribute(flow,4));
    water.setAttribute('bearing',new T.Float32BufferAttribute(orient,4));
    water.computeBoundingSphere();
    const optics=new T.ShaderMaterial({
      name:'Brook / clear running water',fog:true,uniforms,
      transparent:true,depthWrite:false,side:T.DoubleSide,extensions:{derivatives:true},
      defines:small?{LOW_WATER:1}:{},
      vertexShader:`
        attribute vec4 current;
        attribute vec4 bearing;
        attribute float stoneWake;
        varying vec3 vBrook;
        varying vec4 vCurrent;
        varying vec4 vBearing;
        varying float vWake;
        #include <fog_pars_vertex>
        void main(){
          vBrook=position;vCurrent=current;vBearing=bearing;vWake=stoneWake;
          vec4 mvPosition=modelViewMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*mvPosition;
          #include <fog_vertex>
        }
      `,
      fragmentShader:`
        varying vec3 vBrook;
        varying vec4 vCurrent; // across, downstream metres, depth, carved gate
        varying vec4 vBearing;
        varying float vWake;
        uniform float cClock;
        uniform vec3 cSun,cLight;
        uniform sampler2D cWeather;
        #include <fog_pars_fragment>
        float hash12(vec2 p){
          vec3 q=fract(vec3(p.xyx)*.1031);
          q+=dot(q,q.yzx+33.33);
          return fract((q.x+q.y)*q.z);
        }
        float rippleNoise(vec2 p){
          vec2 b=floor(p),f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(hash12(b),hash12(b+vec2(1.,0.)),f.x),
                     mix(hash12(b+vec2(0.,1.)),hash12(b+vec2(1.,1.)),f.x),f.y);
        }
        float band(float q,float rate){
          // Analytic filter: never glitter at subpixel frequency in the distance.
          float width=fwidth(q)*rate;
          return 1.-smoothstep(.59,2.4,width);
        }
        void main(){
          vec3 V=normalize(cameraPosition-vBrook);
          float t=cClock,v=vCurrent.y,s=vCurrent.x;
          float d=vCurrent.z, gate=vCurrent.w;
          float grade=smoothstep(.028,.24,vBearing.y);
          float pool=rippleNoise(vec2(s*1.12,v*.26));
          // Broken riffles are anchored over shallow stones, not an
          // uninterrupted film of foam down both banks of the brook.
          float shoalBed=1.-smoothstep(.031,.094,d);
          float wake=clamp(vWake,0.,1.);
          float rapids=grade*(.16+.84*shoalBed)*smoothstep(.23,.77,pool);
          // World-scale traveling waves bend around shallow riffles. Slow
          // eddies at the margins keep the highlight from sliding as a sheet.
          float along=vBearing.w;
          float u=along-t;
          float shift=(s*s-.4)*.71+rippleNoise(vec2(s*2.7,u*.55))*.74;
          float fracture=rippleNoise(vec2(s*7.+u*.16,u*2.61));
          float stones=rippleNoise(vBrook.xz*1.49);
          float dapple=smoothstep(.48,.82,stones)*shoalBed;
          float p=u*8.8+shift*5.7+s*1.6+1.9*dapple;
          float q=(along-t*.74)*17.+s*9.1+shift*6.7+fracture*3.4;
          float cross=(along-t*.29)*3.1-s*12.7+shift*4.6;
          float A=cos(p)*band(p,1.),B=cos(q)*band(q,1.),C=cos(cross)*band(cross,1.);
          vec2 r=vec2(.096*C+.065*A+.032*B,.081*A+.044*B-.022*C);
          r*=.42+.41*grade+.24*dapple+.51*wake;
          #ifndef LOW_WATER
            float cap=(along-t*1.08)*42.5+s*18.6;
            float micro=cos(cap)*band(cap,.9)*(.012+.014*rapids+.019*wake);
            r+=vec2(micro,-micro*.72);
          #endif
          vec2 side=normalize(vec2(1.,vBearing.x)), down=vec2(side.y,-side.x);
          vec2 slope=side*r.x+down*(r.y*(.80+.42*grade)+vBearing.y*.72);
          vec3 N=normalize(vec3(slope.x,1.,slope.y));
          vec3 refl=reflect(-V,N);
          float ndv=clamp(dot(N,V),.01,1.);
          float fresnel=.020+.965*pow(1.-ndv,5.);
          float nearBank=smoothstep(.42,1.02,abs(s));
          float bankMottle=rippleNoise(vec2(vBrook.x*.49+refl.x*3.,v*.72+refl.z*3.));
          vec3 greenReflection=mix(vec3(.036,.054,.024),vec3(.134,.162,.083),bankMottle);
          greenReflection*=1.-.56*vBearing.z;
          float open=smoothstep(.021,.34,refl.y-.25*nearBank-.08*vBearing.z);
          vec3 horizon=mix(greenReflection,vec3(.33,.406,.47),open);
          vec3 sky=mix(horizon,vec3(.22,.40,.62),smoothstep(.20,.75,refl.y));
          float clouds=rippleNoise(refl.xz*4.3+vec2(refl.y*2.7,.3));
          sky=mix(sky,vec3(.67,.73,.77),open*smoothstep(.65,.94,clouds)*.51);
          float cover=texture2D(cWeather,(vBrook.xz-vec2(5.2,1.77)*t)/9600.).r;
          vec3 H=normalize(V+cSun);
          float sparkle=rippleNoise(vec2(s*16.+shift*8.,u*6.2));
          float shine=pow(max(0.,dot(N,H)),89.)*.114
                     +pow(max(0.,dot(N,H)),238.)*(.22+.16*wake)*smoothstep(.40,.92,sparkle);
          shine*=(1.-.77*cover)*(.71+.29*fracture)*(1.-.84*vBearing.z);
          float absorb=1.-exp(-d*.49/max(.28,ndv));
          vec3 body=mix(vec3(.070,.062,.032),vec3(.026,.061,.052),smoothstep(.020,.18,d));

          // Project the sun through the ripples onto the shallow bed. Thin
          // crossing bands focus inside the current, never on a dry bank.
          // This is a local caustic cue; no offscreen copy of the scene.
          vec3 beam=refract(-cSun,N,.7502);
          vec2 floorUV=vBrook.xz+d*beam.xz/max(.38,-beam.y);
          float bent=dot(floorUV-vBrook.xz,side);
          float focus=sin(p*.91+bent*19.+.87*fracture)
                     +.61*sin(q*.71+bent*14.-.34*C);
          float caustic=smoothstep(1.05,1.52,focus)*band(p,.8)*band(q,.8);
          caustic*=smoothstep(.012,.072,d)*(.38+.62*open)*(1.-.8*vBearing.z)*(1.-.72*cover);

          float run=rippleNoise(vec2(s*.67+v*.025,v*.34+3.1));
          float lane=(1.-smoothstep(.47,.95,abs(s)))*smoothstep(.31,.77,run);
          float wave=sin(p*.84+shift*1.52+fracture*.57);
          float crease=smoothstep(.65,.97,wave)*band(p,.7);
          // Broken short crests hug real obstacles and the roughest spots,
          // then die away. Most of the ribbon is just moving reflections.
          float riffle=crease*lane*(.10*rapids+.49*wake)*(1.-.63*vBearing.z);
          float foamPattern=rippleNoise(vec2(s*8.+shift*7.,(along-t*.82)*4.7));
          float foam=wake*grade*smoothstep(.56,.90,foamPattern)*crease*shoalBed;
          float reflectionWeight=clamp(fresnel+.018+.042*lane+.035*wake,.025,.87);
          float reflectedGain=reflectionWeight*(1.-absorb);
          float crest=shine*.78+foam*.114+riffle*.19;
          float focused=caustic*(.038+.024*wake);
          vec3 reflected=clamp(sky*(.89-.24*cover),vec3(0.),vec3(.8));
          vec3 total=body*absorb+reflected*reflectedGain+
                       mix(cLight,vec3(.81,.91,1.),riffle*.32)*crest+
                       cLight*vec3(1.,.98,.83)*focused;
          float energy=absorb+reflectedGain+crest+focused;
          float al=clamp(energy,.001,.92)*smoothstep(.06,.74,gate)*smoothstep(.0018,.023,d);
          gl_FragColor=vec4(total/max(.001,energy),al);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }
      `
    });
    const surface=new T.Mesh(water,optics); surface.name='Brook current';surface.renderOrder=6;
    groups.add(surface);

    function random(){
      seed=(Math.imul(seed,1664525)+1013904223)|0;
      return (seed>>>0)/4294967296;
    }
    let seed=8128149;
    const L=land.streamStart-land.streamEnd, segments=10;
    // Silt-rounding erases the facet normals, not all of the shape. Weld a
    // deformed geodesic shell before accumulating normals, then instance it
    // with assorted inclinations / thicknesses within the exposed deposit.
    function waterworn(detail,thin) {
      const blank=new T.IcosahedronGeometry(1,detail), corners=blank.attributes.position;
      const pos=[],inds=[],weld=new Map();
      for(let q=0;q<corners.count;q++){
        const a=corners.getX(q),b=corners.getY(q),c=corners.getZ(q);
        const id=[a,b,c].map(v=>Math.round(v*1e5)).join('/');
        let i=weld.get(id);
        if(i===undefined){
          const lobe=1.+.092*Math.sin(3.43*a-2.27*b+4.14*c)+.062*Math.cos(4.32*a+3.1*b-1.42*c)
                     +.027*Math.sin(7.6*a+5.88*b+3.95*c);
          const shoulder=b<0?b*(.96+.07*a):b*(1.106-.324*b+.092*c);
          const x=a*lobe+.09*b+.056*(1.-c*c),y=shoulder*(.93+.13*lobe)*(thin?.86:1.),
                z=c*lobe-.09*a+.063*b*b;
          i=pos.length/3;pos.push(x,y,z);weld.set(id,i);
        }
        inds.push(i);
      }
      blank.dispose();
      const mesh=new T.BufferGeometry();
      mesh.setIndex(inds);mesh.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      mesh.computeVertexNormals();mesh.computeBoundingSphere();
      return mesh;
    }
    const forms=[waterworn(small?0:1,true),waterworn(small?2:3,false)];
    const pebbleMat=new T.MeshStandardMaterial({color:0xffffff,roughness:.89,metalness:0.});
    pebbleMat.name='Brook / worn mineral and wet seams';
    pebbleMat.customProgramCacheKey=()=> 'brook-waterworn-v2';
    pebbleMat.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace('#include <common>',`
        #include <common>
        attribute vec4 stoneStage;
        varying float vStoneSize;
        varying vec3 vMineral;
        varying vec2 vWetLine;
      `).replace('#include <project_vertex>',`
        vec3 root=instanceMatrix[3].xyz;
        vec3 stone=(instanceMatrix*vec4(transformed,1.)).xyz;
        vMineral=transformed*.53+root*.081;
        vStoneSize=stoneStage.w;
        vWetLine=vec2(stone.y-stoneStage.x-(stone.z-root.z)*stoneStage.y,stoneStage.z);
        #include <project_vertex>
      `);
      shader.uniforms.uBrookClock=uniforms.cClock;
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`
        #include <common>
        uniform float uBrookClock;
        varying float vStoneSize;
        varying vec3 vMineral;
        varying vec2 vWetLine;
        float gravelHash(vec2 q){
          vec3 a=fract(vec3(q.xyx)*.1031);
          a+=dot(a,a.yzx+33.33);
          return fract((a.x+a.y)*a.z);
        }
        float gravelNoise(vec2 q) {
          vec2 n=floor(q),p=fract(q);
          p=p*p*(3.-2.*p);
          return mix(mix(gravelHash(n),gravelHash(n+vec2(1.,0.)),p.x),
                     mix(gravelHash(n+vec2(0.,1.)),gravelHash(n+vec2(1.)),p.x),p.y);
        }
      `).replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 mineral=vMineral;
        float rootTone=vWetLine.y;
        vec2 face=vec2(mineral.x+.58*mineral.y,mineral.z-.69*mineral.y);
        float mottling=gravelNoise(face*5.6);
        float grains=gravelNoise(vec2(face.x*.934+.357*face.y,face.y*.934-.357*face.x)*31.5);
        float fine=1.-smoothstep(.45,1.32,31.5*max(length(dFdx(face)),length(dFdy(face))));
        float quartz=smoothstep(.58,.86,grains)*fine;
        float pinholes=(1.-smoothstep(.035,.19,grains))*fine;
        float wet=1.-smoothstep(-.011,.036,vWetLine.x+(mottling-.5)*.021);
        float beds=dot(mineral,vec3(4.4,22.6,-7.3))+3.9*mottling+rootTone*6.28;
        float lamina=(1.-smoothstep(.53,1.96,fwidth(beds)));
        float seams=smoothstep(.69,.96,sin(beds))*lamina*smoothstep(.30,.69,mottling);
        float mica=smoothstep(.24,.79,rootTone);
        float crust=smoothstep(.31,.82,mottling);
        float grainTone=.71+.45*crust+.17*quartz-.126*pinholes+seams*(.07+.24*mica);
        diffuseColor.rgb*=grainTone*(1.-.40*wet);
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.94,1.02,1.068),wet*.73);
        // Caustic movement belongs to the light through the water, not the
        // mineral palette or its static grains. Stay within flooded tips.
        float pulse=sin(mineral.x*10.1+mineral.z*8.6-uBrookClock*6.2)
                   +.64*sin(mineral.z*18.1-mineral.y*13.+uBrookClock*4.82);
        float under=1.-smoothstep(-.015,.002,vWetLine.x);
        diffuseColor.rgb*=1.+.092*under*smoothstep(1.06,1.57,pulse);
      `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(.826+.13*crust,.435+.22*mottling,wet);
      `).replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        // Real shaded relief: embedded quartz tips and pores are fractions
        // of a millimetre, planes of sediment a little deeper. Scale by
        // the size of the pebble to keep tiny grains from sparkling.
        float relief=vStoneSize*(.049*(crust-.5)+.043*quartz-.035*pinholes
                               +.043*seams*(.25+.75*mica))*(1.-.36*wet);
        vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
        vec3 bx=cross(dy,normal),by=cross(normal,dx);
        float det=dot(dx,bx);
        vec3 bump=sign(det)*(dFdx(relief)*bx+dFdy(relief)*by)/max(1.e-10,abs(det));
        bump*=min(1.,.53/max(.0001,length(bump)));
        normal=normalize(normal-bump);
      `);
    };
    const m=new T.Object3D(), pigment=new T.Color(), rocks=[];
    for(let k=0;k<segments;k++){
      const length=L/segments, at=land.streamStart-(k+.5)*length;
      const stoneCount=Math.floor(length*(small?6.9:14.0));
      const bankStones=3;
      const banks=[0,1].map(j=>{
        const geo=forms[j].clone();
        const wetLevels=new T.InstancedBufferAttribute(new Float32Array((stoneCount+bankStones)*4),4);
        geo.setAttribute('stoneStage',wetLevels);
        const rock=new T.InstancedMesh(geo,pebbleMat,stoneCount+bankStones);
        rock.name=(j===0?'Brook gravel / reach ':'Brook worn cobbles / reach ')+(k+1);
        rock.receiveShadow=true;
        return {rock,wetLevels,used:0};
      });
      const bars=[];
      for(let j=0;j<5;j++)bars.push({
        z:at+(.90*(j+random()*.72)/5-.45)*length,side:random()<.50?-1:1,
        spread:1.04+random()*1.57,cross:.60+random()*.61
      });
      for(let i=0;i<stoneCount+bankStones;i++){
        const special=i>=stoneCount;
        const bar=bars[Math.floor(random()*bars.length)],sorted=!special&&random()<.64;
        const z=Math.min(land.streamStart-.4,Math.max(land.streamEnd+.4,sorted?
          bar.z+(random()+random()-1)*bar.spread : at+(random()-.5)*length));
        const p=land.streamAt(z);
        const side=sorted ? bar.side*(bar.cross+(random()+random()-1)*.52) :
                   special ? (random()-.5)*2.65 : (random()-.5)*2.76;
        const x=p.x+side*p.half;
        const ground=land.height(x,z);
        // Leave the turf clear except for a rare larger bank stone.
        if(!special&&!land.streamBed(x,z,.12))continue;
        const size=special?.061+.124*random()**1.73:
                          sorted?.022+.089*random()**1.82:.025+.132*random()**2.66;
        if(p.gate<.3&&!special)continue;
        m.position.set(x,ground-size*.135,z);
        m.scale.set(size*(.79+.78*random()),size*(.41+.36*random()),size*(.62+1.00*random()));
        m.rotation.set((random()-.5)*.8,random()*6.283,(random()-.5)*.7);
        m.updateMatrix();
        const family=random(), chalk=family>.72;
        const base=.70+.50*random();
        // Several sediment populations. Quartz catches a few pale flecks;
        // muted warm limestone and blue-grey shale make up the rest.
        const tone=chalk?[.478,.444,.37]:family<.16?[.128,.144,.153]:
                        family<.34?[.203,.163,.126]:family<.54?[.228,.245,.224]:
                        [.350,.309,.235];
        pigment.setRGB(base*tone[0],base*tone[1],base*tone[2]);
        const cluster=banks[Number(size>=.061 || special)];
        cluster.rock.setMatrixAt(cluster.used,m.matrix);
        cluster.rock.setColorAt(cluster.used,pigment);
        cluster.wetLevels.setXYZW(cluster.used,p.y,p.grade,family,size);
        // Only a near-surface cobble can turn the flow. Do not bind a
        // persistent white streak to a submerged grain or a dry boulder.
        const crown=ground+size*.39;
        if(size>=.067 && crown>=p.y-.033 && ground<p.y+.019 && land.streamBed(x,z,.045)){
          const key=Math.floor(z/2);let bucket=shoals.get(key);
          if(!bucket)shoals.set(key,bucket=[]);
          bucket.push({x,z,r:size,tilt:p.tilt,tip:Math.min(1,Math.max(0,(crown-p.y+.033)/.067))});
        }
        cluster.used++;
      }
      for(const {rock,used} of banks) {
        rock.count=used;
        if(!used){rock.geometry.dispose();rock.dispose();continue;}
        rock.computeBoundingSphere();
        rocks.push(rock);groups.add(rock);
      }
    }
    const wakeField=new Float32Array(xyz.length/3);
    for(let i=0;i<wakeField.length;i++){
      const x=xyz[3*i],z=xyz[3*i+2],key=Math.floor(z/2);
      let wake=0;
      for(let j=key-1;j<=key+1;j++){
        const pockets=shoals.get(j);if(!pockets)continue;
        for(const stone of pockets){
          const down=stone.z-z;
          if(down<-.26 || down>1.4)continue;
          const across=x-stone.x-stone.tilt*down;
          const base=stone.r*(1.21+1.89*Math.max(0,down))+.042;
          const wave=Math.exp(-1.07*across*across/(base*base)-2.84*down*down-.89*Math.abs(down));
          wake=Math.max(wake,wave*stone.tip);
        }
      }
      wakeField[i]=wake;
    }
    water.setAttribute('stoneWake',new T.BufferAttribute(wakeField,1));
    // Willow seedlings and moisture-loving broadleaf clumps occupy isolated
    // toes of the banks. Geometry is static, sparse and rooted; it never
    // replaces the meadow's moving grass or puts a sprite across the current.
    const riparian=new T.BufferGeometry(),leafPos=[],leafCol=[],leafIdx=[];
    function vertex(x,y,z,c){leafPos.push(x,y,z);leafCol.push(c[0],c[1],c[2]);return leafPos.length/3-1;}
    function tint(c,s){return c.map(v=>v*s);}
    const bark=[.082,.071,.032];
    const groves=[[9,1],[-13,-1],[-32,1],[-51,-1],[-73,1],[-87,1],[-97,-1],[-107,1],[-116,-1],
                  [-129,1],[-149,-1],[-166,1],[-187,-1],[-202,1]];
    // One static finely folded mesh instead of translucent cards, sorted
    // alpha or many plant draw calls. Each cluster has its own gaps/lean.
    for(const [cz,side] of groves){
      const habit=.49+random()*.45,shade=random(), palette=shade<.42?[.091,.139,.034]:[.121,.169,.052];
      const stand=small?5:9;
      for(let j=0;j<stand;j++){
        const z=cz+(random()+random()-1)*2.8,p=land.streamAt(z);
        let x=p.x+side*(p.half*(.98+random()*.55)+.12+random()*.66);
        if(land.streamBed(x,z,.17))x+=side*.44;
        if(land.streamBed(x,z,.05))continue;
        const y=land.height(x,z)-.028,turn=random()*Math.PI*2;
        const sx=Math.cos(turn),sz=Math.sin(turn),h=(.39+random()*.68)*habit,lean=h*(.12+random()*.58);
        const tipx=x+sx*lean,tipz=z+sz*lean,rad=.012+h*.012;
        const a=vertex(x+rad,y,z,bark),b=vertex(x-rad*.56,y,z+rad,bark),c=vertex(x-rad*.56,y,z-rad,bark);
        const tip=vertex(tipx,y+h,tipz,tint(bark,1.35));leafIdx.push(a,b,tip,b,c,tip,c,a,tip);
        const n=small?7:13;
        for(let l=0;l<n;l++){
          const t=.18+.80*(l+random()*.46)/n;
          const ang=turn+l*2.39+random()*.50,dx=Math.cos(ang),dz=Math.sin(ang);
          const px=x+sx*lean*t,pz=z+sz*lean*t,py=y+h*t;
          const len=(.117+random()*.087)*(.56+.48*Math.sin(Math.PI*t)), w=len*(.139+random()*.086);
          const up=.2+.41*t+random()*.21;
          const col=tint(palette,.62+.53*t+.33*random());
          const v=vertex(px,py,pz,tint(col,.73)),mid=vertex(px+dx*len*.48,py+len*(up*.46+.10),pz+dz*len*.48,tint(col,1.22));
          const left=vertex(px+dx*len*.46-dz*w,py+len*up*.43,pz+dz*len*.46+dx*w,col);
          const right=vertex(px+dx*len*.46+dz*w,py+len*(up*.39-.03),pz+dz*len*.46-dx*w,tint(col,.91));
          const end=vertex(px+dx*len,py+len*up,pz+dz*len,col);
          leafIdx.push(v,mid,left,v,right,mid,mid,end,left,mid,right,end);
        }
      }
    }
    riparian.setAttribute('position',new T.Float32BufferAttribute(leafPos,3));
    riparian.setAttribute('color',new T.Float32BufferAttribute(leafCol,3));
    riparian.setIndex(leafIdx);riparian.computeVertexNormals();riparian.computeBoundingSphere();
    const leafMat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
    const plants=new T.Mesh(riparian,leafMat);plants.name='Riparian willow seedlings';
    plants.receiveShadow=true;groups.add(plants);
    ctx.scene.add(groups);
    return {
      update(_dt,t){
        uniforms.cClock.value=t||0;
        uniforms.cSun.value.copy(ctx.sunDirection||sun);
        const eye=ctx.camera?.position;
        if(eye)for(const rock of rocks) {
          const sphere=rock.boundingSphere;
          // The terrain's mineral texture takes over when cobbles are under a pixel.
          rock.visible=sphere.center.distanceToSquared(eye)<((small?56:97)+sphere.radius)**2;
        }
        if(ctx.sun?.color) {
          effective.copy(ctx.sun.color).lerp(warm,.44);
          uniforms.cLight.value.copy(effective);
        }
      },
      dispose(){
        ctx.scene.remove(groups);water.dispose();optics.dispose();clear.dispose();
        for(const rock of rocks){rock.geometry.dispose();rock.dispose();}
        for(const form of forms)form.dispose();
        pebbleMat.dispose();riparian.dispose();leafMat.dispose();
      }
    };
  }
  world.MeadowCreek={build};
})(typeof window==='undefined'?globalThis:window);
