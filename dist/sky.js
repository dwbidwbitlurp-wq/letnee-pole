/*
 * Summer meadow | sunlight and weather.
 *
 * One periodic 9.6 km weather volume sampled in world space above the hills.
 * Clusters of irregular condensation plumes are baked offline. A voxel
 * stores sqrt(extinction) and incident daylight times sqrt(extinction);
 * interpolating the ratio preserves fine, bright, optically thin cloud edges.
 * The terrain's cloud-shadow mask comes from the same volume along the sun.
 */
(function () {
  'use strict';
  const weather = window.MeadowSkyAtlas;
  const tile = 9600, lower = 1120, thickness = 620;
  let pattern, active;

  function unpack(source, count, channels) {
    const bytes = atob(source), values = new Uint8Array(count * channels);
    let cursor = 0, dest = 0;
    function nextRun() {
      let value = 0, shift = 0, part;
      do {
        part = bytes.charCodeAt(cursor++);
        value |= (part & 127) << shift;
        shift += 7;
      } while (part & 128);
      return value;
    }
    while (cursor < bytes.length) {
      dest += channels * nextRun();
      const size = channels * nextRun();
      for (let k = 0; k < size; k++) values[dest++] = bytes.charCodeAt(cursor++);
    }
    return values;
  }

  function sheet(T, data, size=256) {
    const tex = new T.DataTexture(data, size, size, T.RGBAFormat, T.UnsignedByteType);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.magFilter = T.LinearFilter;
    tex.minFilter = T.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    return tex;
  }

  function getCloudPattern(T) {
    if (!pattern) {
      const field = weather ? unpack(weather.pattern, 65536, 4) : new Uint8Array(262144);
      pattern = sheet(T, field);
      pattern.name = 'Sunlight / meadow cloud shadow projection';
    }
    return pattern;
  }

  // Multi-source distance transform on the periodic x/z grid. An
  // eight-neighbour step gives a conservative Chebyshev bound. Stored in
  // the unused GBA channels of the cirrus texture; no new sampler.
  function emptySpace(data, mask, channel) {
    const queue = new Uint16Array(65536), offset = 8192*(channel-1);
    let read = 0, write = 0;
    for (let i=0; i<65536; i++) {
      if ((mask.charCodeAt(offset+(i >> 3)) >> (i&7)) & 1) queue[write++] = i;
      else data[i*4+channel] = 255;
    }
    while (read < write) {
      const i = queue[read++], d = data[i*4+channel]+1;
      const x = i&255, z = i>>8;
      for (let dz=-1; dz<=1; dz++) for (let dx=-1; dx<=1; dx++) {
        const j = ((z+dz)&255)*256+((x+dx)&255);
        if (data[j*4+channel] <= d) continue;
        data[j*4+channel] = d;
        queue[write++] = j;
      }
    }
  }

  function cirrus(T,volume) {
    const data = new Uint8Array(262144);
    if (weather) {
      if (weather.occupied && volume && volume.width>=384) {
        const mask = atob(weather.occupied);
        for (let k=1; k<=3 && k*8192<=mask.length; k++) emptySpace(data,mask,k);
      }
      const b = atob(weather.cirrus);
      for (let i = 0; i < b.length; i++) data[i * 4] = b.charCodeAt(i);
    }
    const t = sheet(T, data);
    t.name = 'Sheared ice crystals';
    return t;
  }

  function upperBank(T) {
    const data = weather && weather.upper ? unpack(weather.upper,512*512,4) : new Uint8Array(4*512*512);
    const tex = sheet(T,data,512);
    tex.name = 'Sunlit upper deck / height-dependent condensate';
    return tex;
  }

  function distantBank(T, maxTextureSize) {
    const n = 2048 * 128;
    const raw = weather && weather.distant ? unpack(weather.distant, n, 2) : new Uint8Array(2*n);
    const width = 2 ** Math.floor(Math.log2(Math.min(2048,maxTextureSize)));
    const stride = 2048 / width;
    const rgba = new Uint8Array(4 * width * 128);
    // The distant ring only used RG. Fit the high cirrus layer in BA of
    // this same texture: no additional texture allocation or sampler.
    const fibres=weather && weather.fibres ? unpack(weather.fibres,1024*128,1) : null;
    const signed=v=>v<128?v:v-256;
    for (let i=0; i<width*128; i++) {
      let depth = 0, light = 0;
      for (let j=i*stride; j<(i+1)*stride; j++) {
        depth += raw[j*2]; light += raw[j*2+1];
      }
      rgba[i*4] = depth/stride+.5; rgba[i*4+1] = light/stride+.5;
      if (fibres) {
        const t=((i%width)+.5)*1024/width-.5, x=Math.floor(t), f=t-x;
        const row=Math.floor(i/width)*1024;
        const q=signed(fibres[row+(x&1023)])*(1.-f)+signed(fibres[row+((x+1)&1023)])*f;
        rgba[i*4+2]=Math.max(0,q)*(255/127)+.5;
        rgba[i*4+3]=Math.max(0,-q)*(255/127)+.5;
      }
    }
    const tex = new T.DataTexture(rgba,width,128,T.RGBAFormat,T.UnsignedByteType);
    tex.wrapS = T.RepeatWrapping;
    tex.wrapT = T.ClampToEdgeWrapping;
    tex.magFilter = T.LinearFilter;
    // The azimuth seam wraps across two texels. An implicit derivative
    // there would erroneously select a blurred mip level for one quad.
    tex.minFilter = T.LinearFilter;
    tex.generateMipmaps = false;
    tex.name = 'Far bank / wind-driven radial cloud deck';
    tex.needsUpdate = true;
    return tex;
  }

  // WebGL 1 has no 3-D samplers. A sheet of RGBA tiles encodes adjacent
  // heights in RG and BA, so hardware filtering plus one mix is trilinear.
  // Single-texel gutters are copied across the periodic x/z boundaries.
  function slicedMedium(T, field, size, depth) {
    const cols = Math.ceil(Math.sqrt(depth)), rows = Math.ceil(depth/cols);
    const side = size+2, width = cols*side, height = rows*side;
    const data = new Uint8Array(4*width*height);
    for (let layer=0; layer<depth; layer++) {
      const px = (layer%cols)*side, pz = Math.floor(layer/cols)*side;
      const next = Math.min(layer+1,depth-1);
      for (let z=0; z<side; z++) {
        const j = (z+size-1)%size;
        const lo = (layer*size+j)*size, hi = (next*size+j)*size;
        let dest = ((pz+z)*width+px)*4;
        for (let x=0; x<side; x++) {
          const i = (x+size-1)%size;
          data[dest++] = field[(lo+i)*2];
          data[dest++] = field[(lo+i)*2+1];
          data[dest++] = field[(hi+i)*2];
          data[dest++] = field[(hi+i)*2+1];
        }
      }
    }
    const texture = new T.DataTexture(data,width,height,T.RGBAFormat,T.UnsignedByteType);
    texture.minFilter = texture.magFilter = T.LinearFilter;
    texture.needsUpdate = true;
    texture.name = 'Cumulus / trilinear height slices';
    return { texture, data:field, width:size, depth, slices:new T.Vector4(size,depth,cols,rows) };
  }

  // Low-memory devices never allocate the high-resolution RG volume. Decode
  // only occupied voxels, averaging extinction and premultiplied daylight
  // into smaller bricks. A box-filter conserves optical thickness at each LOD.
  function medium(T, downscale, sliced) {
    const n = weather.size, h = weather.depth;
    const size = n/downscale, depth = h/downscale;
    let field;
    if (downscale === 1) field = unpack(weather.volume, n * n * h, 2);
    else {
      const bytes = atob(weather.volume);
      const shift = Math.round(Math.log2(downscale)), div = 3*shift;
      const half = (1 << div) >> 1;
      const accum = new Uint16Array(size * size * depth * 2);
      let cursor = 0, index = 0;
      function fetchCount() {
        let v = 0, s = 0, byte;
        do {
          byte = bytes.charCodeAt(cursor++);
          v |= (byte & 127) << s;
          s += 7;
        } while (byte & 128);
        return v;
      }
      while (cursor < bytes.length) {
        index += fetchCount();
        let todo = fetchCount();
        while (todo > 0) {
          const plane = (index/n)|0, x = index-plane*n;
          const z = (plane/n)|0, y = plane-z*n;
          const base = ((z >> shift)*size+(y >> shift))*size;
          const run = Math.min(todo,n-x);
          for (let k=x; k<x+run; k++) {
            const j = (base + (k >> shift))*2;
            const d = bytes.charCodeAt(cursor++), l = bytes.charCodeAt(cursor++);
            accum[j] += (d*d + half) >> div;
            accum[j+1] += (d*l + half) >> div;
          }
          todo -= run;
          index += run;
        }
      }
      field = new Uint8Array(accum.length);
      for (let i=0; i<accum.length; i+=2) {
        if (!accum[i]) continue;
        const root = Math.sqrt(accum[i]);
        field[i] = Math.min(255,root+.5);
        field[i+1] = Math.min(255,accum[i+1]/root+.5);
      }
    }
    if (sliced) return slicedMedium(T,field,size,depth);
    const tex = new T.Data3DTexture(field, size, size, depth);
    tex.format = T.RGFormat;
    tex.type = T.UnsignedByteType;
    tex.minFilter = tex.magFilter = T.LinearFilter;
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.wrapR = T.ClampToEdgeWrapping;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    tex.name = 'Cumulus / extinction and multiple-scatter response';
    return { texture:tex, data:field, width:size, depth };
  }

  // Only the medium moves slowly. The solar disk, sky colour and the
  // eye's adaptation stay full-resolution regardless of the weather budget.
  const mediumShader = `
    #ifdef SLICED_WEATHER
      uniform sampler2D uCloud;
      uniform vec4 uSlices;
      vec2 densityAt(vec3 p) {
        float height = clamp(p.z*uSlices.y-.5,0.,uSlices.y-1.);
        float layer = floor(height);
        vec2 cell = vec2(mod(layer,uSlices.z),floor(layer/uSlices.z));
        vec2 uv = (fract(p.xy)*uSlices.x+1.)/(uSlices.x+2.);
        vec4 v = texture2D(uCloud,(cell+uv)/uSlices.zw);
        return mix(v.rg,v.ba,fract(height));
      }
    #else
      uniform highp sampler3D uCloud;
      vec2 densityAt(vec3 p) { return textureLod(uCloud,p,0.).rg; }
    #endif
    uniform sampler2D uCirrus;
    uniform float uTime;
    uniform vec3 uWeatherEye;
    uniform sampler2D uUpper;

    // Higher, less opaque air crosses the field faster. Its four distinct
    // heights preserve slant paths at the rim of the condensation banks.
    vec2 upperDeck(vec3 d) {
      if (d.y < .145) return vec2(0.);
      vec2 eye = uWeatherEye.xz - vec2(3.9,1.3275)*uTime;
      vec2 p = (eye + d.xz*((2495.-uWeatherEye.y)/d.y)) / 20480.;
      vec2 dp = d.xz * (110./(20480.*d.y));
      #ifndef ECONOMY_SKY
        // At 40 m per texel the four filtered altitude sheets lose the gaps
        // between neighbouring billows. Reintroduce a small, coherent
        // entrainment displacement, in cloud space, before sampling them.
        // Tangential drift and the upper deck share the same wind; this
        // is not a screen-space sharpen or a new noise pass every frame.
        vec2 plumeUV = p * 13. + vec2(.31, .68);
        vec2 ripple = vec2(texture2D(uCirrus, plumeUV).r,
                           texture2D(uCirrus, plumeUV * 1.63 + vec2(.17, .42)).r) - .50;
        // Rising columns change the altitude of optical features. At a
        // shallow angle even a small lift opens a visible gap below them.
        p += vec2(ripple.x + .26*ripple.y, ripple.y - .24*ripple.x) * .0085
           + dp * (1.02*ripple.x+.39*ripple.y);
      #endif
      vec4 c = vec4(texture2D(uUpper,p).r, texture2D(uUpper,p+dp).g,
                    texture2D(uUpper,p+2.*dp).b, texture2D(uUpper,p+3.*dp).a);
      // Optical depth from each height to the sun. The lower surfaces
      // receive cool skylight; shafts cut through irregular breaks above.
      vec2 sx = vec2(-.44,-.57) * (110./(.69*20480.));
      vec3 l0 = texture2D(uUpper,p+sx*1.65).gba;
      vec2 l1 = texture2D(uUpper,p+dp+sx*1.4).ba;
      float l2 = texture2D(uUpper,p+2.*dp+sx).a;
      vec4 depth = c*c;
      vec4 tau = .32*depth + vec4(dot(l0*l0,vec3(.90,.77,.58)),
                                  dot(l1*l1,vec2(.90,.82)),l2*l2,0.);
      // Diffuse light turns rapidly across the fronts of sunlit
      // columns. Broad shadows interleave with the bright shoulders.
      vec4 direct = exp2(-1.76*tau);
      vec4 light = .16 + .53*direct + .305*smoothstep(vec4(.08),vec4(.72),direct);
      #ifndef ECONOMY_SKY
        // Small thermals catch a little side light; do not texture the
        // empty blue gaps or add equal contrast to the darkest cores.
        light += (.31*ripple.x-.16*ripple.y) * (.54+.46*direct);
        light = clamp(light,0.,1.);
      #endif
      vec4 tr = exp2(-1.04 * depth / d.y);
      vec4 a = (1.-tr) * vec4(1.,tr.x,tr.x*tr.y,tr.x*tr.y*tr.z);
      return vec2(dot(a,light),dot(a,vec4(1.))) * smoothstep(.145,.32,d.y);
    }

    float air(vec2 p) {
      // Fixed LOD keeps a change of viewing angle from stirring the medium.
      // The soft depth transition is independent of screen-space derivatives.
      return texture2D(uCirrus,p,-10.).r - .58;
    }
    // Conservative bounds for all columns, mid-level columns and high
    // columns. The guard covers both trilinear support and quantization.
    // The highest possible updraft still maps z=.50 and .75 into slices
    // 8+ and 14+, even when the low-memory volume combines pairs of layers.
    vec2 cloudBounds(vec2 origin, vec2 travel) {
      #ifdef NO_DISTANCE_MASK
        return vec2(0.,.979);
      #else
      float radius=(3.25 + 16.*max(abs(travel.x),abs(travel.y)))/255.;
      float first=1., last=0.;
      for (int j=0; j<8; j++) {
        float start=float(j)*.125;
        vec2 point=origin+travel*(start+.0625);
        vec3 bounds=texture2D(uCirrus,point,-10.).gba;
        // Beyond half/three-quarters height the vertical shear is bounded:
        // only the mid-or-higher / high layers can contribute. A valid
        // distance certificate therefore skips *this interval* at either
        // end of the ray; it makes no assumption about the intervals between.
        float distance=j<4 ? bounds.x : (j<6 ? bounds.y : bounds.z);
        if (distance <= radius) {
          first=min(first,start);
          last=start+.125;
        }
      }
      return vec2(max(0.,first-.0001),min(.979,last+.0001)) * step(.0001,last);
      #endif
    }

    // Components: incident daylight integral and opacity.
    vec2 marchCloud(vec3 d, float seed) {
      float y = d.y;
      if (y < .028) return vec2(0.);
      vec2 base = (uWeatherEye.xz + d.xz * ((1120. - uWeatherEye.y) / y)) / 9600.;
      vec2 advance = d.xz * (620. / (9600. * y));
      #if defined(ECONOMY_SKY)
        float steps = floor(mix(68., 18., smoothstep(.075,.52,y)));
        const int maxSteps = 68;
      #else
        float steps = floor(mix(133., 38., smoothstep(.065,.55,y)));
        const int maxSteps = 133;
      #endif
      float slice = 1. / steps;
      float ds = 620. * slice / y;
      vec3 delta = vec3(advance, 1.) * slice;
      // Local updrafts, moisture and horizontal shear move at different
      // rates relative to the bulk wind. Turrets rise and decay without
      // detaching from the approximately level condensation surface.
      vec2 q = base + advance * .23;
      vec2 swirl = vec2(air(q*3.2 + vec2(.0015,.0003)*uTime),
                        air(q*4.2 + vec2(.4,-.0017*uTime)));
      float updraft = air(q*2.7 + vec2(.074,.21) + vec2(-.00087,.00031)*uTime);
      float moisture = air(q*3.8 + vec2(.53,.04) + vec2(.00042,.0012)*uTime);
      float growth = .69 * updraft + .21 * swirl.x;
      // Sub-voxel eddies belong to a moving slice of atmosphere, not
      // the screen. Their slower drift follows the crest of the plumes.
      float scale = smoothstep(.141,.54,y);
      vec2 detail = vec2(air(q*14.05 + vec2(.313,.029) + vec2(.00091,-.00089)*uTime),
                         air(q*22.24 + vec2(.573,.838) + vec2(-.00057,.00072)*uTime));
      detail = (detail + .08) * scale;
      swirl += .40*detail;
      moisture += .33*detail.x-.12*detail.y;
      float extinction = .031 * ds * exp2(1.63 * moisture);
      vec3 p = vec3(base + swirl * .0035, 0.) + delta * (.50 + (seed - .50)*.29);
      vec2 shear = swirl * .0065 + vec2(sin(uTime*.033),cos(uTime*.043)) * .001;
      vec2 bounds = cloudBounds(base+swirl*.0035,advance+shear);
      if (bounds.y == 0.) return vec2(0.);
      delta.xy += shear * slice;
      float l = 0., tr = 1.;
      for (int i=0; i < maxSteps; i++) {
        if (float(i) >= steps || tr < .015 || p.z > bounds.y) break;
        // The position advances once through the same arithmetic on every
        // iteration, including certified empty air; do not jump p by N*delta.
        if (p.z >= bounds.x) {
          vec3 probe = vec3(p.xy, p.z - growth*p.z*(1.-p.z));
          vec2 s = densityAt(probe);
          float da = tr * (1. - exp2(-extinction * s.x * s.x));
          l += da * min(1., s.y / max(.0039,s.x));
          tr -= da;
        }
        p += delta;
      }
      float grain = .090*detail.x-.051*detail.y;
      #ifndef ECONOMY_SKY
        // The cache already integrates extinction through the whole bank. Only
        // settled, optically thick columns need the smaller variations in
        // side lighting lost by interpolating the coarse light volume.
        // Sample once per column, never once per ray-march step.
        if (tr < .78 && y > .18) {
          float roll = air(q*33.+detail*.17+vec2(.24,-.31)+uTime*vec2(.00067,-.00039));
          grain += (.23*(roll+.08)+.12*detail.x)*smoothstep(.22,.64,1.-tr)*scale;
        }
      #endif
      return vec2(clamp(l+grain*(1.-tr),0.,1.-tr),1.-tr);
    }
  `;

  const probeFragmentShader = `
    varying vec2 vBank;
    ${mediumShader}
    void main() {
      // Hemioctahedral projection fills all four corners, no seam at zenith.
      vec2 q = vec2(vBank.x + vBank.y, vBank.y - vBank.x) * .5;
      vec3 ray = normalize(vec3(q.x, max(0.,1. - abs(q.x) - abs(q.y)), q.y));
      float seed = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))));
      gl_FragColor = vec4(marchCloud(ray, seed), upperDeck(ray));
    }
  `;

  const skyLookup = `
    uniform sampler2D uBankA;
    uniform sampler2D uBankB;
    uniform vec3 uShiftA;
    uniform vec3 uShiftB;
    uniform vec2 uDrift;
    uniform float uBlend;

    vec2 weatherUV(vec3 d, vec3 shift, float h) {
      // Backproject the ray to an advected point in the atmosphere, then
      // project from that bank's observer, not the current camera.
      vec2 q = d.xz * (h - cameraPosition.y) + shift.xz * d.y;
      float k = abs(q.x) + abs(q.y) + d.y * (h - shift.y);
      return vec2(q.x-q.y,q.y+q.x) * (.5 / k) + .5;
    }
    vec4 lookupWeather(sampler2D bank, vec3 d, vec3 shift, float drift) {
      // The two boundary layers do not share an angular speed. Advect
      // each at its own representative height, including camera parallax.
      vec2 nearDeck = texture2D(bank,weatherUV(d,shift,1250.)).rg;
      vec3 travel = vec3(shift.x - 3.9*drift,shift.y,shift.z - 1.3275*drift);
      vec2 farDeck = texture2D(bank,weatherUV(d,travel,2650.)).ba;
      return vec4(nearDeck,farDeck);
    }
    vec4 column(vec3 d, float y, float seed) {
      vec4 a = lookupWeather(uBankA,d,uShiftA,uDrift.x);
      if (uBlend < .001) return a;
      vec4 b = lookupWeather(uBankB,d,uShiftB,uDrift.y);
      return mix(a,b,uBlend);
    }
  `;

  // The full volume is integrated into a rolling, double-buffered hemisphere,
  // not ray-marched once per display pixel per frame. Only complete maps are
  // shown. Each is advected continuously and crossfaded by time, independent
  // of frame rate. A 180° turn never has to wait on a new probe.
  function bankCache(ctx, uniforms, volume, economy) {
    const { THREE:T, renderer:r, camera } = ctx;
    const edge = Math.min(economy ? (ctx.mobile ? 704 : 896) : 1536,
                          r.capabilities.maxTextureSize || 1536);
    const quadCamera = new T.OrthographicCamera(-1,1,1,-1,.1,10);
    quadCamera.position.z = 1;
    const quadScene = new T.Scene();
    const settings = { uWeatherEye:{value:new T.Vector3()}, uCloud:{value:volume.texture},
                       uTime:{value:0}, uCirrus:uniforms.uCirrus, uUpper:uniforms.uUpper };
    const defines = economy ? { ECONOMY_SKY:1 } : {};
    if (!weather.occupied || volume.width < 384) defines.NO_DISTANCE_MASK = 1;
    if (volume.slices) {
      defines.SLICED_WEATHER = 1;
      settings.uSlices = { value:volume.slices };
    }
    const mat = new T.ShaderMaterial({
      name:'Cumulus optical-depth cache', uniforms:settings,
      vertexShader:`
        varying vec2 vBank;
        void main() {
          vBank = position.xy;
          gl_Position = vec4(position.xy,0.,1.);
        }
      `, fragmentShader:probeFragmentShader, defines,
      depthTest:false, depthWrite:false, toneMapped:false, blending:T.NoBlending
    });
    const quad = new T.Mesh(new T.PlaneGeometry(2,2),mat);
    quad.frustumCulled = false;
    quadScene.add(quad);

    function makeBank() {
      const target = new T.WebGLRenderTarget(edge,edge,{
        minFilter:T.LinearFilter, magFilter:T.LinearFilter, generateMipmaps:false,
        depthBuffer:false, stencilBuffer:false
      });
      target.texture.name = 'Hemispherical cloud radiance / opacity';
      target.scissorTest = true;
      return { target, eye:new T.Vector3(), time:0, row:0 };
    }
    let a = makeBank(), b = makeBank(), lastRevision = -1;
    let last = -Infinity, blendStart = -1;
    const eye = new T.Vector3();
    Object.assign(uniforms,{
      uShiftA:{value:new T.Vector3()}, uShiftB:{value:new T.Vector3()}, uDrift:{value:new T.Vector2()},
      uBankA:{value:a.target.texture}, uBankB:{value:b.target.texture}, uBlend:{value:0}
    });

    function fill(bank, rows) {
      const prev = r.getRenderTarget();
      const face = r.getActiveCubeFace ? r.getActiveCubeFace() : 0;
      const level = r.getActiveMipmapLevel ? r.getActiveMipmapLevel() : 0;
      const shadow = r.shadowMap, need = shadow.needsUpdate;
      const wasAuto = shadow.autoUpdate, clear = r.autoClear;
      const xr = r.xr, enabled = xr && xr.enabled;
      const h = Math.min(rows,edge-bank.row);
      bank.target.scissor.set(0,bank.row,edge,h);
      settings.uWeatherEye.value.copy(bank.eye);
      settings.uTime.value = bank.time;
      try {
        r.autoClear = false;
        shadow.autoUpdate = shadow.needsUpdate = false;
        if (xr) xr.enabled = false;
        r.setRenderTarget(bank.target);
        r.render(quadScene,quadCamera);
        bank.row += h;
      } finally {
        r.setRenderTarget(prev,face,level);
        shadow.needsUpdate = need;
        shadow.autoUpdate = wasAuto;
        r.autoClear = clear;
        if (xr) xr.enabled = enabled;
      }
    }

    function update(t,wind) {
      eye.set(camera.position.x-wind.x,camera.position.y,camera.position.z-wind.y);
      // A teleport between the paths is small compared with the height of
      // the deck. Reproject the last complete bank, only restarting the
      // unfinished one. Never stall the display with an extra full pass.
      const distance2 = eye.distanceToSquared(a.eye);
      if (ctx.viewRevision !== lastRevision && distance2 > 3600) {
        b.row = 0;
        blendStart = -1;
      }
      if (!a.row || distance2 > 810000 || t < last || t-last > 12) {
        a.eye.copy(eye);
        a.time = t; a.row = 0; b.row = 0;
        blendStart = -1;
        fill(a,edge);
      } else if (t > last && b.row < edge) {
        if (b.row === 0) {
          // Predict advection only. Player movement is handled by reprojection.
          b.time = t + 2.5;
          b.eye.set(eye.x - 13., eye.y, eye.z - 4.425);
        }
        // Slow devices can trade a little weather cadence for frame time;
        // the continuous wind projection still runs every frame.
        const budget = Math.min(economy ? .056 : .034,t-last);
        const rows = Math.max(2,Math.ceil(edge*budget/3.2));
        fill(b,rows);
        if (b.row === edge) blendStart = t;
      }
      let blend = blendStart < 0 ? 0 : Math.min(1,(t-blendStart)/1.17);
      if (blend >= 1) {
        const old = a; a = b; b = old;
        b.row = 0;
        blend = 0; blendStart = -1;
      }
      last = t;
      lastRevision = ctx.viewRevision;
      uniforms.uBlend.value = blend*blend*(3-2*blend);
      uniforms.uBankA.value = a.target.texture;
      uniforms.uBankB.value = blend > 0 ? b.target.texture : a.target.texture;
      uniforms.uDrift.value.set(t-a.time,t-b.time);
      uniforms.uShiftA.value.set(eye.x-a.eye.x,a.eye.y,eye.z-a.eye.z);
      uniforms.uShiftB.value.set(eye.x-b.eye.x,b.eye.y,eye.z-b.eye.z);
    }
    function dispose() {
      a.target.dispose(); b.target.dispose(); mat.dispose(); quad.geometry.dispose();
    }
    return { update, dispose };
  }

  function exposureMeter(ctx,uniforms) {
    const { THREE:T, terrain, camera } = ctx;
    const dir = new T.Vector3(), origin = new T.Vector3();
    const sample = terrain && (terrain.forest || terrain.isForest);
    const ranges = [4,9,15,23,32,42,55,72,90,120];
    const weights = ranges.map(d => Math.exp(-d/42));
    // Positions are static for the lifetime of a layout. Rebuild the local
    // short list when the eye enters a new 24 m cell (including teleports)
    // or a new layout is installed. Preserve the exact 19 m test below.
    let cellX = NaN, cellZ = NaN, source = null, count = -1;
    const nearby = [];
    function neighbours(trees,x,z) {
      const ix = Math.floor(x/24), iz = Math.floor(z/24);
      if (ix===cellX && iz===cellZ && source===trees && count===trees.length) return nearby;
      cellX=ix; cellZ=iz; source=trees; count=trees.length;
      nearby.length=0;
      const left=ix*24-19, right=(ix+1)*24+19;
      const back=iz*24-19, front=(iz+1)*24+19;
      for (let i=0; i<count; i++) {
        const tree=trees[i];
        if (tree.x>=left && tree.x<=right && tree.z>=back && tree.z<=front) nearby.push(tree);
      }
      return nearby;
    }
    let last = -Infinity, previous = -1, exposure = 0, target = 0, vapour = 0;
    function evaluate() {
      const p = camera.position;
      // The moist foreground air in the shaded valley makes the high
      // scattering veil easier to see. Base this on the broad terrain,
      // never on individual tree locations or the player's head bob.
      const level = terrain && terrain.height ? terrain.height(p.x,p.z) : p.y-1.6;
      const dew = Math.min(1,Math.max(0,-level/27));
      vapour = dew*dew*(3-2*dew);
      camera.getWorldDirection(dir);
      const heading = Math.atan2(dir.x, -dir.z);
      let area = 0, near = 0;
      if (sample) for (let i=-5; i<=5; i++) {
        const yaw = heading + i * .129;
        const x = Math.sin(yaw), z = -Math.cos(yaw);
        let shade = 0;
        for (let j=0; j<ranges.length; j++) {
          // Coverage is in [0,1] and the range weights decrease strictly.
          // Farther samples cannot brighten or deepen an established maximum.
          if (shade >= weights[j]) break;
          const distance=ranges[j];
          const covered = +sample(p.x + x*distance,p.z + z*distance);
          shade = Math.max(shade,covered*weights[j]);
        }
        area += shade / 11;
      }
      const trees = window.MeadowTreePositions;
      if (trees) {
        const close = neighbours(trees,p.x,p.z);
        for (let i=0; i<close.length; i++) {
          const tree = close[i], x = tree.x-p.x, z = tree.z-p.z;
          if (Math.abs(x)>19 || Math.abs(z)>19) continue;
          const range = Math.max(.5,Math.sqrt(x*x+z*z));
          const spread = Math.max(2,Math.min(9,Number(tree.r)||4));
          const d = Math.max(0,Math.min(1, (spread*1.65 + 6 - range)/7));
          const facing = .8 + .2*Math.max(-1, (x*dir.x + z*dir.z)/range);
          near = Math.max(near, d*d*(3-2*d) * facing);
        }
      }
      const forest = Math.min(1,Math.max(0,(area-.025)*2.65));
      return Math.min(1,1-(1-forest)*(1-near));
    }
    return function meter(dt,t) {
      const jumped = previous !== ctx.viewRevision || last > t ||
                     origin.distanceToSquared(camera.position) > 400;
      if (jumped || t-last > .125 || last === -Infinity) {
        origin.copy(camera.position);
        target = evaluate();
        last = t;
        previous = ctx.viewRevision;
      }
      exposure = jumped ? target : exposure + (target-exposure) * (1-Math.exp(-dt*1.18));
      const moisture = uniforms.uVapour;
      moisture.value = jumped ? vapour : moisture.value+(vapour-moisture.value)*(1-Math.exp(-dt*.31));
      return exposure;
    };
  }

  const vertexShader = `
    varying vec3 vRay;
    void main() {
      vRay = position;
      // Sky rotates with the view, not with the camera's position.
      vec4 horizon = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
      gl_Position = horizon.xyww;
    }
  `;

  const fragmentShader = `
    varying vec3 vRay;
    uniform vec3 uSun;
    uniform vec2 uWind;
    uniform float uTime;
    uniform float uCanopy;
    uniform float uVapour;
    uniform sampler2D uCirrus;
    uniform sampler2D uPattern;
    uniform sampler2D uDistant;


    // Wavelength-dependent haze is strongest just above the distant land.
    vec3 clearSky(vec3 ray, float mu) {
      float y = max(ray.y, 0.);
      float path = exp(-3.97 * min(y,.45) - 1.3 * max(0.,y-.45));
      vec3 zenith = vec3(0.1793,0.3645,0.5791);
      vec3 sky = zenith + vec3(0.4420,0.3485,0.2251) * path;
      sky += vec3(0.0169,0.0179,0.0261) * smoothstep(.165,.29,y) * (1.-smoothstep(.34,.52,y));
      // Above the humid horizon a shorter air column leaves a slightly
      // deeper blue; the direct-light cloud colours stay independent.
      float clearPath = smoothstep(.21,.455,y);
      sky -= vec3(.064,.053,.043) * clearPath;
      sky += vec3(.025,.034,.044) * uVapour * (1.-smoothstep(.315,.52,y)) * clearPath;
      sky += vec3(.048,.045,.02) * pow(max(mu, 0.), 75.);
      // More light scatters above the sunlit eastern ridge than over
      // the cooler forest. Both gradients are tied to the world, not to
      // the frame, and vanish towards the zenith.
      float east = smoothstep(-.419,.35,ray.x);
      float nearHaze = smoothstep(.015,.085,y)*(1.-smoothstep(.14,.226,y));
      float upperHaze = smoothstep(.174,.36,y)*(1.-smoothstep(.53,.72,y));
      vec3 scatter = vec3(0.0454,0.0324,0.0305) * ((east-.075)*nearHaze)
                   + vec3(0.0950,0.0702,0.0560) * ((east-.384)*upperHaze);
      float band = smoothstep(.10,.18,y)*(1.-smoothstep(.25,.33,y));
      scatter -= vec3(0.0094,0.0053,-0.0045) * band * (1.-east);
      // Near the solar side, the aerosol veil is broad rather than
      // widening uniformly towards the horizon. Keep cross-sun light blue.
      float solarSide = smoothstep(.34,.545,-ray.x) * (1.-smoothstep(.58,.93,-ray.x));
      scatter += vec3(0.0206,0.0192,0.0151) * solarSide * smoothstep(.215,.366,y);
      float eastRidge = smoothstep(.515,.787,ray.x) * smoothstep(.018,.083,y) *
                        (1.-smoothstep(.14,.267,y));
      scatter += vec3(0.0306,0.0219,0.0071) * eastRidge;
      sky += scatter * (1.-.84*uVapour);
      sky = mix(vec3(0.6851,0.7346,0.7854),sky,smoothstep(-.01,.058,y));
      return sky;
    }

    float thinClouds(vec3 d, float elevation) {
      // Wind combs the ice into separate, curving fibres. Large eddies
      // bend the whole plume; the fine field breaks up individual trails.
      vec2 uv = (d.xz / (elevation + .025) + (cameraPosition.xz - 2.45 * uWind) / 7600.) * 0.11309;
      uv = mat2(0.99744,-0.07149,0.07149,0.99744) * uv + vec2(-0.62907,0.26427);
      float q = texture2D(uCirrus, uv * vec2(.76,.67)).r;
      float w = texture2D(uCirrus, uv * vec2(.94,1.8) + vec2(-0.68219,-0.12632+.11*q)).r;
      vec2 plume = uv + vec2(0.12483*w,0.12726*q + 0.05674*w);
      float n = texture2D(uCirrus, plume * vec2(.71,2.13) + vec2(0.44370,-0.39173+.03*q)).r;
      float f = texture2D(uCirrus, plume * vec2(1.25,4.12) + vec2(-0.21507+.04*w,-0.87944+.081*n)).r;
      vec2 fineUV=plume * vec2(2.78,5.51) + vec2(-0.24756+.15*q,0.07208+.044*n+.07*w);
      #ifdef ECONOMY_SKY
        // At the dry end the resolved f/n strands supply fine grain. In
        // damp transitions fade back to the original fine-noise field,
        // keeping a continuous sky and the dry preset's sample budget.
        float damp=smoothstep(.35,.90,uVapour);
        float r=.10*q+.26*n+.64*f;
        if (damp>0.) r=mix(r,texture2D(uCirrus,fineUV).r,damp);
      #else
        float r=texture2D(uCirrus,fineUV).r;
      #endif
      float coarse = smoothstep(.44,.767,.30*q + .37*n + .33*w);
      float fibres = smoothstep(.461,.742,.16*n + .49*f + .35*r);
      float ice = (.37 + .46*coarse) * fibres + .23*coarse;
      float band = abs(elevation-0.21330-0.11728*(q-.52));
      float opacity = 0.02635 + 0.19261*exp(-9.75101*band)*(.66+.65*w);
      // High-altitude moisture gathers on the western side of the
      // prevailing ridgeline. The filaments shear through it continually.
      float lift = smoothstep(.138,.438,-d.x) * (1.-smoothstep(.64,.89,-d.x));
      float ribbon = 1.-smoothstep(.012,.076,abs(elevation-.267-.043*(q-.52)));
      float moist = lift * ribbon;
      float film=smoothstep(.03,.134,elevation) * (ice*(opacity+.124*moist)+.012*moist);
      // A few cirrus sheets also reach above the horizon band. Where ice
      // is sparse leave clean, deep blue; where it gathers, accent the
      // long sheared fibres rather than glazing the whole sky with white.
      float feather = smoothstep(.40,.70,n) * smoothstep(.46,.69,.70*f+.30*r);
      film += .038 * feather * smoothstep(.10,.30,elevation)
                   * (1.-smoothstep(.66,.93,elevation)) * (1.-.78*uVapour);
      // A moist filament catches the sun, but the space on either side
      // remains clear. Do not wash out the even blue between the strands.
      film *= .82 + .18*smoothstep(.42,.64,.65*f+.35*n);
      if (elevation>.038 && uVapour<.90) {
        // Long, bent ice-crystal trails at 5.95 km travel faster than the
        // low cumulus. The moist upper bank hides these high, thin trails.
        vec2 point=(cameraPosition.xz-2.45*uWind+d.xz*(5950./(elevation+.025)))/65536.;
        // Preserve the long direction of the high ice field, but bend
        // its tails locally instead of stretching a perfectly straight
        // wash across the openings between the cumulus.
        point += vec2(.0031*(w-.50), .0052*(q-.50)+.0017*(n-.50));
        vec2 address=vec2(point.y,(fract(point.x)*126.+1.)/128.);
        vec2 wisp=texture2D(uDistant,address).ba;
        float mist=.28*(wisp.x-wisp.y);
        float fray=.78+.49*smoothstep(.34,.74,.62*f+.38*r);
        film+=mist*fray*smoothstep(.038,.145,elevation)*(1.-smoothstep(.35,.90,uVapour));
      }
      return clamp(film,0.,.70);
    }

    #if defined(CACHED_WEATHER)
      ${skyLookup}
    #elif defined(WEATHER_VOLUME)
      ${mediumShader.replace('uniform sampler2D uCirrus;', '').replace('uniform float uTime;', '')}
      vec4 column(vec3 d, float y, float seed) { return vec4(marchCloud(d,seed),upperDeck(d)); }
    #else
      vec4 column(vec3 d, float y, float seed) {
        vec2 base = (cameraPosition.xz - uWind + d.xz * ((1120. - cameraPosition.y) / y)) / 9600.;
        vec2 advance = d.xz * (620. / (9600. * y));
        vec4 a = texture2D(uPattern, base + advance*.204);
        vec4 b = texture2D(uPattern, base + advance*.485);
        float lo = a.g, hi = b.b * (1.-lo);
        float scatter = .80 * a.a + .2 * b.a;
        return vec4(scatter,lo+hi,0.,0.);
      }
    #endif

    // Far cloudlets have a lifetime of several minutes, not one fixed
    // ring circling the observer. Backproject a ray into each advected
    // generation. Across the sky the same wind now has a different
    // apparent speed and may even reverse its projected direction.
    vec2 distantCloud(vec3 d, float age, float generation) {
      vec2 eye = cameraPosition.xz - vec2(5.2,1.77)*age;
      vec2 p = d.xz*(1410.-cameraPosition.y) + eye*d.y;
      float elevation = (1410.*d.y) / length(vec3(p,1410.*d.y));
      float az = atan(p.x,-p.y) + generation*2.39996323;
      vec2 uv = vec2(.5+az*.159154943, elevation/.246);
      // A periodic horizontal lookup. Avoid an artificially blurred seam
      // where atan jumps from +pi to -pi.
      return texture2D(uDistant,uv).rg * (1.-smoothstep(.212,.245,elevation));
    }

    vec3 farBank(vec3 sky, vec3 d, float y, float mu) {
      if (d.y < .004 || d.y >= .246) return sky;
      float cycle = uTime/390.;
      float phase = fract(cycle);
      float age = 390.*phase;
      // A mature generation stands alone at either end of the dissolve.
      vec2 bank;
      if (phase >= .90) bank = distantCloud(d,age-390.,floor(cycle)+1.);
      else {
        bank = distantCloud(d,age,floor(cycle));
        if (phase > .10) {
          vec2 next = distantCloud(d,age-390.,floor(cycle)+1.);
          bank = mix(bank,next,smoothstep(.10,.90,phase));
        }
      }
      float shade = smoothstep(.235,.766,bank.y / max(.002,bank.x));
      float a = pow(bank.x,.792) * smoothstep(.001,.022,d.y) * (1.-smoothstep(.20,.244,y));
      vec3 scatter = mix(vec3(0.6151,0.6470,0.7231),vec3(.837,.833,.866),shade);
      scatter += vec3(0.0180,0.0147,0.0127) * max(0.,mu) * shade;
      return mix(sky,scatter,a * .997);
    }

    // An unobstructed sun is a disk with smooth radial scatter. There are
    // no azimuth-dependent rays here; a filtered glint belongs to leaves.
    vec3 solarGlow(vec3 sky, float dist) {
      float disk = 1. - smoothstep(.0037, .0057, dist);
      float halo = .22 * exp(-9.75 * dist) + .36 * exp(-19. * dist);
      float bloom = 1.45 * exp(-68. * dist);
      vec3 scatter = sky + vec3(1.,.945,.84) * (halo + bloom);
      // Outside this angular radius the core's mix weight is exactly zero,
      // as is the disk. Leave its nested exponentials to the rays that see it.
      if (dist >= .087) return scatter;
      // The short-range corona tends to warm white rather than clipping
      // the blue and green channels of the clear sky first.
      float core = .47 * exp(-8.2*dist) + 1.65 * exp(-51.*dist) + .14 * exp(-18.*dist);
      vec3 corona = mix(sky,vec3(1.035,1.006,.976),min(1.,core));
      corona += vec3(.12,.13,.14) * max(0.,core-1.);
      return mix(corona,scatter,smoothstep(.018,.087,dist)) + vec3(1.6,1.51,1.34)*disk;
    }

    void main() {
      vec3 d = normalize(vRay);
      float y = max(.025, d.y);
      float mu = clamp(dot(d,uSun), -1., 1.);
      float spark = length(d - uSun);
      float noise = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))));
      vec3 sky = clearSky(d, mu) + vec3(0.0293,0.0225,0.0126)*d.x;
      sky = mix(sky, vec3(.94,.949,.968), thinClouds(d,y));
      sky = farBank(sky,d,max(.001,d.y),mu);
      float overcast = 0.;
      if (d.y > .019) {
        vec4 cloud = column(d, y, noise);
        // Optically thin ice and vapour glow in forward scatter, especially
        // when the eye adapts to a dark overstorey instead of the bright meadow.
        float aureole = pow(max(0.,mu),4.);
        // Entrainment evaporates the thin margins near the tops. The
        // flattened base reads through more humid air at shallow angles.
        float highCoverage = mix(cloud.a, smoothstep(.04,.95,cloud.a), .34);
        highCoverage += .44*cloud.a*(1.-cloud.a)*(1.-smoothstep(.26,.55,y));
        float mist = highCoverage * (.0625 + .9025*uVapour);
        float glimmer = smoothstep(.179,.762,cloud.b / max(cloud.a,.0039));
        vec3 ice = mix(vec3(0.5979,0.5873,0.6621),vec3(0.8675,0.8173,0.8391),glimmer);
        ice += vec3(0.2100,0.1951,0.1546) * aureole;
        // A shaded bank receives cool blue skylight. Its sunlit turrets
        // stay more neutral in the humid valley rather than glowing lilac.
        ice += uVapour * mix(vec3(.002,.016,.025),vec3(-.022,-.031,-.037),glimmer);
        overcast = mist;
        sky = mix(sky,ice,mist);
        sky = mix(sky,solarGlow(sky,spark),1.-.33*mist);
        float shine = cloud.x / max(.001,cloud.y);
        vec3 umbra = vec3(0.5528,0.5639,0.6435);
        vec3 radiance = mix(umbra, vec3(0.7903,0.7769,0.8135), smoothstep(-.043,.931,shine));
        // Light wraps around the optically thinner shoulders, falling off
        // continuously into the open air; the core stays cool and shaded.
        float silver = (1.-cloud.y) * smoothstep(.29,.98,shine);
        // Keep the sunward tops distinct from their cool, dense cores.
        // The extra light is weighted by optical depth in the final mix.
        radiance += vec3(.014,.013,.011)*smoothstep(.48,.91,shine);
        radiance += vec3(0.0601,0.0479,0.0371) * silver;
        radiance += vec3(0.0680,0.0627,0.0554) * pow(max(0.,mu),19.) * (.55 + .45*shine);
        // Ground reflection reaches the shaded sides of large
        // downwind towers without whitening the smaller, sky-lit edges.
        float bounce = smoothstep(.08,.47,d.x) * (1.-.52*shine);
        radiance += vec3(0.0469,0.0519,0.0395)*bounce;
        radiance -= vec3(0.0401,0.0505,0.0485)*smoothstep(.35,.52,y);
        float haze = exp(-.072/y);
        radiance = mix(vec3(0.7389,0.7457,0.8114),radiance, haze);
        // Long, shallow sightlines through humid valley air soften
        // the lower bank and merge thin fragments into the blue light.
        float vapour = uVapour * (1.-smoothstep(.32,.555,y));
        float transmission = exp2(-3.65*vapour);
        float alpha = cloud.y * smoothstep(.028,.115,d.y) * mix(.052,1.,smoothstep(.15,.239,y));
        sky = mix(sky,radiance,alpha*transmission);
      }
      float openToSun = smoothstep(.65,.97,mu);
      float lift = clamp(uCanopy * (.55 + .22*openToSun - .104*uVapour*(1.-openToSun)),0.,.79);
      vec3 whitePoint = mix(vec3(1.0530,1.0602,1.0616),vec3(0.9916,1.0054,1.0060),uVapour);
      sky = mix(sky,whitePoint,lift);
      sky += vec3(0.0162,0.0148,0.0147) * uCanopy*(1.-uVapour)*smoothstep(.20,.45,y);
      sky += vec3(0.0435,0.0417,0.0356) * uCanopy * (1. - smoothstep(.009,.405,d.y));
      // Forward scatter above the moist canopy is nearly white;
      // transverse light retains more of its blue, short wavelengths.
      float path = uVapour * smoothstep(.04,.21,y) * (1.-.86*overcast);
      float forward = smoothstep(.55,.88,mu) * (1.-smoothstep(.28,.394,y));
      sky += path * (vec3(0.0352,0.0498,0.0715)*(1.-smoothstep(.206,.329,y)) +
                     vec3(0.0780,0.0575,0.0220)*forward);
      // The clear sky across the sun retains a short-wave blue cast
      // even when the eye has opened for the darker deciduous canopy.
      float crossSun = (1.-smoothstep(.425,.73,mu))*smoothstep(.28,.479,y);
      float dry = uVapour * max(0.,1.-1.12*overcast);
      sky += dry * (vec3(-0.1592,-0.0914,-0.0031)*crossSun + vec3(-0.0186,-0.0002,0.0310)*smoothstep(.198,.354,y));
      // In breaks between the high thermals lateral blue Rayleigh scatter
      // dominates the warm forward lobe, especially higher in the sky.
      float openPath=dry*smoothstep(.12,.45,y);
      float sideLight=1.-smoothstep(.30,.75,mu);
      sky += openPath*(vec3(.0079,.0036,.0079)-vec3(.0618,.0294,.0268)*sideLight);
      sky += uVapour * vec3(0.0475,0.0246,-0.0094) * (1.-smoothstep(.193,.249,y)) * openToSun;
      // Beyond a damp, shaded canopy the low open gaps receive a small
      // diffuse veil. Attenuate colour with an airlight mix, not an
      // edge filter: silhouettes stay sharp and the dry meadow horizon
      // sees exactly none of this additional light.
      float moistAir = .22 * path * uCanopy * (1.-smoothstep(.18,.46,y));
      sky = mix(sky,vec3(.92,.945,.97),moistAir);
      sky += (noise - .5) / 410.;
      gl_FragColor = vec4(pow(max(vec3(.055),sky + .055) / 1.055, vec3(2.4)), 1.);
      #include <colorspace_fragment>
    }
  `;

  function build(ctx) {
    const { THREE:T, renderer, scene, camera } = ctx;
    const sun = (ctx.sunDirection || new T.Vector3(-.44, .69, -.57)).clone().normalize();
    const wind = new T.Vector2();
    const field = getCloudPattern(T);
    const upper = upperBank(T);
    const caps = renderer.capabilities;
    const maxTexture = caps.maxTextureSize || 2048;
    const distant = distantBank(T,maxTexture);
    const supportsVolume = !!(weather && T.Data3DTexture && caps.isWebGL2);
    const economy = ctx.mobile || ctx.quality === 'low' || !supportsVolume;
    let volume = null;
    if (supportsVolume) {
      const gl = renderer.getContext();
      const max = gl.getParameter(gl.MAX_3D_TEXTURE_SIZE);
      let shrink = economy ? 2 : 1;
      while (weather.size / shrink > max && shrink < 8) shrink *= 2;
      if (weather.size / shrink <= max) volume = medium(T, shrink, false);
    } else if (weather && caps.maxTextureSize >= 1024 && caps.precision !== 'lowp') {
      volume = medium(T, maxTexture >= 1544 ? 2 : 4, true);
    }
    const veil = cirrus(T,volume);
    const uniforms = {
      uCanopy: { value: 0 }, uVapour:{ value:0 }, uSun: { value: sun }, uWind: { value: wind }, uTime: { value: 0 },
      uPattern: { value: field }, uCirrus: { value: veil }, uDistant: {value:distant}, uUpper:{value:upper}
    };
    const cache = volume && renderer.setRenderTarget && T.WebGLRenderTarget
      ? bankCache(ctx, uniforms, volume, economy) : null;
    const meter = exposureMeter(ctx,uniforms);
    const defines = {};
    if (cache) defines.CACHED_WEATHER = 1;
    else if (volume) {
      defines.WEATHER_VOLUME = 1;
      if (!weather.occupied || volume.width < 384) defines.NO_DISTANCE_MASK = 1;
      uniforms.uCloud = {value:volume.texture};
      if (volume.slices) {
        defines.SLICED_WEATHER = 1;
        uniforms.uSlices = {value:volume.slices};
      }
      uniforms.uWeatherEye = {value:camera.position.clone()};
    }
    if (economy) defines.ECONOMY_SKY = 1;
    const material = new T.ShaderMaterial({
      name: 'Daylight through cumulus', vertexShader, fragmentShader, uniforms, defines,
      side: T.BackSide, depthTest: true, depthWrite: false, depthFunc: T.LessEqualDepth,
      fog: false, toneMapped: false
    });
    const sky = new T.Mesh(new T.BoxGeometry(2,2,2), material);
    sky.name = 'Late morning | 9.6 km moving weather field';
    sky.frustumCulled = false;
    sky.renderOrder = 8999;
    scene.add(sky);

    // The lens receives the Beer–Lambert integral, not the coverage of the
    // nearest terrain texel. Five samples approximate the finite solar disk;
    // no GPU readback or render synchronization is needed.
    const tangent = new T.Vector3(sun.z,0,-sun.x).normalize();
    const vertical = tangent.clone().cross(sun).normalize();
    const rays = [sun];
    for (const axis of [tangent,vertical]) for (const d of [-.0034,.0034]) {
      rays.push(sun.clone().addScaledVector(axis,d).normalize());
    }

    function sample(data,n,stride,x,z,j,offset=0) {
      const u = x*n-.5, v = z*n-.5;
      const a = Math.floor(u), b = Math.floor(v), fx = u-a, fz = v-b;
      const i = (a%n+n)%n, k = (b%n+n)%n;
      const p = (j*n+k)*n, q = (j*n+(k+1)%n)*n, i1 = (i+1)%n;
      const d0 = data[(p+i)*stride+offset] * (1-fx) + data[(p+i1)*stride+offset] * fx;
      const d1 = data[(q+i)*stride+offset] * (1-fx) + data[(q+i1)*stride+offset] * fx;
      return (d0*(1-fz)+d1*fz)/255;
    }

    function air(x,z) {
      return sample(veil.image.data,256,4,x,z,0)-.58;
    }

    function traceSun(d,t) {
      const { data, width:n, depth:h } = volume;
      const pos = camera.position, at = (lower-pos.y)/d.y;
      const bx = (pos.x-wind.x+d.x*at)/tile, bz = (pos.z-wind.y+d.z*at)/tile;
      const ax = d.x*thickness/(tile*d.y), az = d.z*thickness/(tile*d.y);
      const qx = bx + ax*.23, qz = bz + az*.23;
      let sx = air(qx*3.2+.0015*t,qz*3.2+.0003*t);
      let sz = air(qx*4.2+.4,qz*4.2-.0017*t);
      const updraft = air(qx*2.7+.074-.00087*t,qz*2.7+.21+.00031*t);
      let moisture = air(qx*3.8+.53+.00042*t,qz*3.8+.04+.0012*t);
      const growth = .69*updraft+.21*sx;
      const a = Math.min(1,Math.max(0,(d.y-.141)/.399));
      const scale = a*a*(3-2*a);
      const fx = (air(qx*14.05+.313+.00091*t,qz*14.05+.029-.00089*t)+.08)*scale;
      const fz = (air(qx*22.24+.573-.00057*t,qz*22.24+.838+.00072*t)+.08)*scale;
      sx += .40*fx; sz += .40*fz;
      moisture += .33*fx-.12*fz;
      const steps = economy ? 18 : 38;
      const dx = ax + sx*.0065 + Math.sin(t*.033)*.001;
      const dz = az + sz*.0065 + Math.cos(t*.043)*.001;
      const extinction = .031*thickness/(steps*d.y) * Math.pow(2,1.63*moisture);
      let tau = 0;
      for (let i=0; i<steps; i++) {
        const f = (i+.5)/steps;
        if (f>.979) break;
        const x = bx + sx*.0035 + dx*f;
        const z = bz + sz*.0035 + dz*f;
        const y = Math.max(0,Math.min(h-1,(f-growth*f*(1-f))*h-.5));
        const j = Math.floor(y);
        const a = sample(data,n,2,x,z,j);
        const b = sample(data,n,2,x,z,Math.min(j+1,h-1));
        const amp = a+(b-a)*(y-j);
        tau += amp*amp;
        if (extinction*tau>9) return 0;
      }
      return Math.pow(2,-extinction*tau);
    }

    function sunTransmittance() {
      if (!volume) {
        const x = (camera.position.x-wind.x)/tile, z = (camera.position.z-wind.y)/tile;
        return 1 - sample(field.image.data,256,4,x,z,0);
      }
      const t = uniforms.uTime.value;
      let trans = .40*traceSun(sun,t);
      for (let i=1; i<rays.length; i++) trans += .15*traceSun(rays[i],t);
      // Attenuate the glint by the same upper sheets as the disk.
      const at = (2495-camera.position.y)/sun.y;
      let ux = (camera.position.x-9.1*t+sun.x*at)/20480;
      let uz = (camera.position.z-3.0975*t+sun.z*at)/20480;
      const dx = (110/20480)*sun.x/sun.y, dz = (110/20480)*sun.z/sun.y;
      if (!economy) {
        const qx=ux*13+.31, qz=uz*13+.68;
        const rx=air(qx,qz)+.08, rz=air(qx*1.63+.17,qz*1.63+.42)+.08;
        const rise=1.02*rx+.39*rz;
        ux+=(rx+.26*rz)*.0085+dx*rise;
        uz+=(rz-.24*rx)*.0085+dz*rise;
      }
      let high = 0;
      for (let i=0; i<4; i++) {
        const c=sample(upper.image.data,512,4,ux+i*dx,uz+i*dz,0,i);
        high += c*c;
      }
      const a=1-Math.pow(2,-1.04*high/sun.y);
      const u=Math.min(1,Math.max(0,(a-.04)/(.95-.04)));
      const e=Math.min(1,Math.max(0,(sun.y-.26)/(.55-.26)));
      const highCoverage=.66*a+.34*u*u*(3-2*u)+.44*a*(1-a)*(1-e*e*(3-2*e));
      const mist=highCoverage*(.0625+.9025*uniforms.uVapour.value);
      return Math.min(1,trans)*(1-.33*mist);
    }

    function update(dt, t) {
      const elapsed = Number.isFinite(t) ? t : uniforms.uTime.value + dt;
      uniforms.uTime.value = elapsed;
      wind.set(elapsed * 5.2, elapsed * 1.77);
      uniforms.uCanopy.value = meter(dt,elapsed);
      if (cache) cache.update(elapsed,wind);
      if (uniforms.uWeatherEye) uniforms.uWeatherEye.value.set(
        camera.position.x-wind.x,camera.position.y,camera.position.z-wind.y
      );
    }
    function dispose() {
      scene.remove(sky);
      sky.geometry.dispose();
      material.dispose();
      veil.dispose();
      upper.dispose();
      distant.dispose();
      if (cache) cache.dispose();
      if (volume) volume.texture.dispose();
      if (active === model) active = null;
    }
    const model = { ready: Promise.resolve(), update, dispose, sunTransmittance };
    active = model;
    return model;
  }

  // Offline checks use the actual decoder and shader without exposing
  // test internals on the game's public browser API.
  if (typeof module === 'object' && module.exports && typeof document === 'undefined')
    module.exports = { medium, cirrus, exposureMeter, mediumShader };
  window.MeadowSky = {
    build, getCloudPattern,
    sunTransmittance: () => active ? active.sunTransmittance() : 1
  };
}());
