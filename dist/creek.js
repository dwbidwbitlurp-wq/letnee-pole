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
    const water=new T.BufferGeometry(), xyz=[], flow=[], orient=[], ix=[];
    const rowPitch=small?.85:.41, columns=small?7:11;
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
      const along=i*rowPitch, z=land.streamStart-along;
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
        const y=p.y+.006*Math.sin(along*1.77+side*2.7)*p.gate;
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
      name:'Brook / shallow dielectric',fog:true,uniforms,
      transparent:true,depthWrite:false,side:T.DoubleSide,extensions:{derivatives:true},
      defines:small?{LOW_WATER:1}:{},
      vertexShader:`
        attribute vec4 current;
        attribute vec4 bearing;
        varying vec3 vBrook;
        varying vec4 vCurrent;
        varying vec4 vBearing;
        #include <fog_pars_vertex>
        void main(){
          vBrook=position;vCurrent=current;vBearing=bearing;
          vec4 mvPosition=modelViewMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*mvPosition;
          #include <fog_vertex>
        }
      `,
      fragmentShader:`
        varying vec3 vBrook;
        varying vec4 vCurrent; // across, downstream metres, depth, carved gate
        varying vec4 vBearing;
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
          float rapids=grade*smoothstep(.20,.72,pool);
          // World-scale traveling waves bend around shallow riffles. Slow
          // eddies at the margins keep the highlight from sliding as a sheet.
          float along=vBearing.w;
          float u=along-t;
          float shift=(s*s-.4)*.71+rippleNoise(vec2(s*2.7,u*.55))*.74;
          float fracture=rippleNoise(vec2(s*7.+u*.16,u*2.61));
          float p=u*8.8+shift*5.7+s*1.6;
          float q=(along-t*.74)*17.+s*9.1+shift*6.7+fracture*3.4;
          float cross=(along-t*.29)*3.1-s*12.7+shift*4.6;
          float A=cos(p)*band(p,1.),B=cos(q)*band(q,1.),C=cos(cross)*band(cross,1.);
          vec2 r=vec2(.103*C+.058*A+.029*B,.086*A+.047*B-.020*C);
          #ifndef LOW_WATER
            float cap=(along-t*1.08)*42.5+s*18.6;
            float micro=cos(cap)*band(cap,.9)*(.023+.027*rapids);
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
          vec3 greenReflection=mix(vec3(.058,.071,.037),vec3(.140,.167,.093),bankMottle);
          float open=smoothstep(-.04,.38,refl.y-.21*nearBank);
          vec3 horizon=mix(greenReflection,vec3(.34,.394,.43),open);
          vec3 sky=mix(horizon,vec3(.22,.40,.62),smoothstep(.20,.75,refl.y));
          float clouds=rippleNoise(refl.xz*4.3+vec2(refl.y*2.7,.3));
          sky=mix(sky,vec3(.67,.73,.77),open*smoothstep(.65,.94,clouds)*.51);
          float cover=texture2D(cWeather,(vBrook.xz-vec2(5.2,1.77)*t)/9600.).r;
          vec3 H=normalize(V+cSun);
          float sparkle=rippleNoise(vec2(s*16.+shift*8.,u*6.2));
          float shine=pow(max(0.,dot(N,H)),115.)*.132
                     +pow(max(0.,dot(N,H)),280.)*.49*smoothstep(.35,.91,sparkle);
          shine*=(1.-.68*cover)*(.77+.23*fracture)*(1.-.69*vBearing.z);
          float transmission=1.-exp(-d*.51/max(.25,ndv));
          vec3 body=mix(vec3(.157,.129,.076),vec3(.081,.115,.086),smoothstep(.035,.28,d));
          // Crossed wave fronts are visible through sunlit shoals. Absorption
          // and shadow quench the pattern instead of painting it on dry banks.
          float caustic=pow(max(0.,A*B*.75+.25*C),4.)*(.44+.56*fracture);
          body+=vec3(.13,.10,.045)*caustic*(1.-.84*vBearing.z)*smoothstep(.025,.16,d);
          // Tiny, broken crests occur only in shallow quicker water. Prefer
          // opaque glints and exposed gravel to a continuous white stripe.
          float foamPattern=rippleNoise(vec2(s*10.+shift*7.,(along-t*.85)*5.));
          float shoal=rippleNoise(vec2(s*5.1+shift*12.,v*1.04));
          float foam=rapids*smoothstep(.49,.85,foamPattern)*smoothstep(.50,.96,sin(p))*
                     (1.-smoothstep(.17,.43,d*(.72+.40*shoal)))*band(p,1.);
          // Connected riffle facets travel together for part of a reach,
          // then dissolve into the quiet transparent pools. Heat-shifted
          // ripples read as flowing light, not as white stones on a dry track.
          float run=rippleNoise(vec2(s*.75+v*.025,v*.34+3.1));
          float lane=(1.-smoothstep(.42,.93,abs(s)))*smoothstep(.30,.73,run);
          float wave=sin(p*.81+shift*1.67+fracture*.57);
          float riffle=lane*smoothstep(.22,.80,grade)*smoothstep(.62,.96,wave)*band(p,.7);
          riffle*=.47+.53*(1.-smoothstep(.10,.24,d));
          float f=clamp(.064+fresnel*.82+.057*lane,.076,.82);
          float absorb=transmission*.42;
          float reflectionWeight=f*(1.-absorb);
          float white=shine*.77+foam*.87+riffle*.27*(1.-.49*vBearing.z);
          vec3 reflected=clamp(sky*(.92-.34*cover),vec3(0.),vec3(.8));
          vec3 total=body*absorb+reflected*reflectionWeight+mix(cLight,vec3(.85,.93,1.),riffle*.42)*white;
          float al=max(.001,clamp(absorb+reflectionWeight+white,.0,.93));
          al*=smoothstep(.06,.74,gate)*smoothstep(.004,.072,d);
          gl_FragColor=vec4(total/max(.001,absorb+reflectionWeight+white),al);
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
    const pebbleMat=new T.MeshLambertMaterial({color:0xffffff});
    const stoneGeo=new T.IcosahedronGeometry(1,small?0:1);
    const m=new T.Object3D(), pigment=new T.Color(), rocks=[];
    for(let k=0;k<segments;k++){
      const length=L/segments, at=land.streamStart-(k+.5)*length;
      const stoneCount=Math.floor(length*(small?5.3:10.1));
      const bankStones=k===0?47:3;
      const rock=new T.InstancedMesh(stoneGeo,pebbleMat,stoneCount+bankStones);
      rock.name='Brook gravel / reach '+(k+1);
      rock.receiveShadow=true;
      let used=0;
      for(let i=0;i<stoneCount+bankStones;i++){
        const special=i>=stoneCount;
        const z=at+(random()-.5)*(special?.79:1.)*length;
        const p=land.streamAt(z);
        const side=special ? (random()-.5)*3.68 : Math.sign(random()-.5)*random()**.84*1.32;
        const x=p.x+side*p.half;
        const ground=land.height(x,z);
        const size=special?.103+.37*random()**1.85:.024+.151*random()**2.79;
        if(p.gate<.3&&!special)continue;
        m.position.set(x,ground+size*.09,z);
        m.scale.set(size*(.88+.67*random()),size*(.32+.41*random()),size*(.75+.88*random()));
        m.rotation.set((random()-.5)*.8,random()*6.283,(random()-.5)*.7);
        m.updateMatrix();
        const wet=ground<p.y+.05, unbleached=.64+random()*.54, quartz=random()>.88;
        const base=unbleached*(wet?.84:1.04)*(quartz?1.58:1.);
        pigment.setRGB(base*(.17+.083*random()),base*(.16+.056*random()),base*(.123+.042*random()));
        rock.setMatrixAt(used,m.matrix);rock.setColorAt(used,pigment);used++;
      }
      rock.count=used;
      rock.computeBoundingSphere();
      rocks.push(rock);groups.add(rock);
    }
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
        for(const rock of rocks)rock.dispose();
        stoneGeo.dispose();pebbleMat.dispose();
      }
    };
  }
  world.MeadowCreek={build};
})(typeof window==='undefined'?globalThis:window);
