/*
 * Summer meadow | original procedural field acoustics.
 *
 * No requests, sample files or timer-driven playlist. Leaves, footsteps, wings and
 * the motions of stridulating insects are synthesised separately. Everything
 * lives in this scene's audio context, created only by start() on a gesture.
 */
(function (world) {
  'use strict';
  const SR = 24000, TAU = Math.PI * 2;
  const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
  const smooth = x => (x = clamp(x), x * x * (3 - 2 * x));
  const mix = (a, b, t) => a + (b - a) * t;
  function rng(seed) {
    function roll() {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      return (seed >>> 0) * (1 / 4294967296);
    }
    roll.fill=(a,lo,hi)=>{
      let s=seed;
      for(let i=lo;i<hi;++i) {
        s^=s<<13; s^=s>>>17; s^=s<<5;
        a[i]=(s>>>0)*(1/2147483648)-1;
      }
      seed=s;
    };
    return roll;
  }
  // Incremental DSP. Every yield point is between bounded blocks of
  // samples, never in the audio thread or tied to how often the game draws.
  function* blocks(n,render,size=4096,begin=0) {
    for(let i=begin;i<n;i+=size) {
      render(i,Math.min(i+size,n));
      yield;
    }
  }
  // Mix octave-sized, softly resonant bands into an acoustic material.
  function* band(dest, input, hz, q, weight) {
    const w = TAU * hz / SR;
    const alpha = Math.sin(w) * .5 / q;
    const a = 1 / (1 + alpha);
    const b0 = alpha * a, a1 = 2 * Math.cos(w) * a, a2 = (alpha - 1) * a;
    const memory=new Float64Array(4);
    yield* blocks(dest.length,(lo,hi)=>{
      let x1=memory[0],x2=memory[1],y1=memory[2],y2=memory[3];
      for(let i=lo;i<hi;++i) {
        const x = input[i], y = b0 * (x - x2) + a1 * y1 + a2 * y2;
        dest[i] += weight * y;
        x2 = x1; x1 = x; y2 = y1; y1 = y;
      }
      memory[0]=x1; memory[1]=x2; memory[2]=y1; memory[3]=y2;
    },4096);
  }
  function* shaped(n, rand, bands) {
    const a=new Float32Array(n), block=2048, src=new Float32Array(block);
    // Stream each small noise block through the filter bank before moving
    // on. The whole source need not sit beside every finished sample.
    const bank=bands.map(([hz,q,weight])=>{
      const w=TAU*hz/SR, alpha=Math.sin(w)*.5/q, k=1/(1+alpha);
      return {b:alpha*k,a1:2*Math.cos(w)*k,a2:(alpha-1)*k,weight,x1:0,x2:0,y1:0,y2:0};
    });
    for(let i=0;i<n;i+=block) {
      const count=Math.min(block,n-i);
      rand.fill(src,0,count);
      for(const f of bank) {
        let {x1,x2,y1,y2,b,a1,a2,weight}=f;
        for(let j=0;j<count;++j) {
          const x=src[j], y=b*(x-x2)+a1*y1+a2*y2;
          a[i+j]+=weight*y; x2=x1;x1=x;y2=y1;y1=y;
        }
        f.x1=x1;f.x2=x2;f.y1=y1;f.y2=y2;
      }
      yield;
    }
    return a;
  }
  // Randomly paced changes on multiple scales keep the sound of one patch
  // of vegetation distinct from the slower pressure wave passing through it.
  function* vary(a, rand, seconds, depth) {
    const phase={v:1,v2:1,n:0,j:0};
    yield* blocks(a.length,(lo,hi)=>{
      let {v,v2,n,j}=phase;
      let i=lo;
      while(i<hi) {
        if(j===n) {
          v=v2;v2=1+(rand()*2-1)*depth;
          n=Math.max(2,(SR*seconds*(.44+1.15*rand()))|0);j=0;
        }
        const end=Math.min(hi,i+n-j), d=v2-v;
        for(;i<end;i++,j++) {
          const t=j/n;
          a[i]*=v+d*(t*t*(3-2*t));
        }
      }
      phase.v=v; phase.v2=v2; phase.n=n; phase.j=j;
    },4096);
  }
  // Filter the same resonant material at its acoustic boundaries. Wind heard
  // across a large valley has lost the fine detail of dry leaves by the ear.
  function* rolloff(a, hz, highPass = false) {
    const w=TAU*hz/SR, c=Math.cos(w), alpha=Math.sin(w)*.7071, k=1/(1+alpha);
    const b0=.5*(1+(highPass ? c : -c))*k, b1=(highPass ? -2 : 2)*b0;
    const a1=2*c*k, a2=(alpha-1)*k;
    const memory=new Float64Array(4);
    yield* blocks(a.length,(lo,hi)=>{
      let x1=memory[0],x2=memory[1],y1=memory[2],y2=memory[3];
      for(let i=lo;i<hi;++i) {
        const x=a[i], y=b0*(x+x2)+b1*x1+a1*y1+a2*y2;
        a[i]=y; x2=x1; x1=x; y2=y1; y1=y;
      }
      memory[0]=x1; memory[1]=x2; memory[2]=y1; memory[3]=y2;
    },4096);
  }
  // Many overlapping contacts add energy, not gain. Softly limiting the
  // contact envelope avoids a rare overlap causing a rain-like sharp click.
  function* scatter(a, rand, density, strength, length) {
    const pressure = new Float32Array(a.length);
    let start=0;
    yield* blocks(a.length,(lo,hi)=>{
      while(start<hi) {
        start += 1 + (-Math.log(.0001 + .9999 * rand()) * SR / density | 0);
        const n = 2 + (length * SR * (.25 + rand() * 1.4) | 0);
        const amp = strength * rand() ** 2, slope = 2 + rand()*7;
        const end=Math.min(n,a.length-start), rise=Math.min(end,Math.ceil(n/slope));
        let j=0;
        for(;j<rise;++j) {
          const u=j/n;
          pressure[j+start]+=amp*smooth(u*slope)*(1-u)**2;
        }
        for(;j<end;++j) pressure[j+start]+=amp*(1-j/n)**2;
      }
    },2048);
    yield* blocks(a.length,(lo,hi)=>{
      for(let i=lo;i<hi;++i) {
        a[i]*=1+pressure[i]/(1+pressure[i]*.33);
      }
    },4096);
  }
  function* buffer(a, loopFade = 0) {
    const cross = Math.floor(SR * loopFade), n = a.length - cross;
    const out=a.subarray(0,n);
    let power=0,peak=1e-9;
    if(!cross) {
      // A one-shot is peak-normalised. It needs no RMS pass or crossfade
      // writeback through the full sample, only the magnitude maximum.
      yield* blocks(n,(lo,hi)=>{
        let highest=peak;
        for(let i=lo;i<hi;++i) highest=Math.max(highest,Math.abs(a[i]));
        peak=highest;
      });
    } else {
      yield* blocks(n,(lo,hi)=>{
        let energy=power,highest=peak, i=lo;
        for(const end=Math.min(hi,cross);i<end;++i) {
          const w=Math.PI*.5*i/cross;
          const v=a[n+i]*Math.cos(w)+a[i]*Math.sin(w);
          out[i]=v; energy+=v*v; highest=Math.max(highest,Math.abs(v));
        }
        for(;i<hi;++i) {
          const v=a[i]; energy+=v*v; highest=Math.max(highest,Math.abs(v));
        }
        power=energy;peak=highest;
      });
    }
    const gain = loopFade ? Math.min(.95 / peak, .105 / Math.sqrt(power / n + 1e-14)) : .89 / peak;
    yield* blocks(n,(lo,hi)=>{ for(let i=lo;i<hi;i++) out[i]*=gain; },16384);
    return out;
  }
  const materials = {
    air:   [[88,.92,2.52],[146,1.21,.978],[240,1.46,.51],[449,1.21,.425],
            [708,1.44,.125],[1170,1.25,.079],[1840,1.28,.064]],
    blades:[[780,1.03,.22],[1440,1.39,.23],[2690,1.77,.25],[4320,1.09,.19],[7550,1.55,.17]],
    crown: [[140,.93,2.28],[256,1.16,.85],[492,1.32,.42],[790,1.48,.21],[1110,1.6,.096]],
    leaves:[[1550,1.45,.14],[2570,1.5,.18],[3960,2.1,.29],
            [5300,1.65,.34],[7670,1.72,.35],[9300,1.42,.27]]
  };
  // The blunt push of air in the canopy and the soft rattle of the leaf
  // edges do not share an envelope. Small groups of leaves turn in quick
  // succession; their near-silent gaps keep a stand of trees from turning
  // into a uniform curtain of white noise.
  function* flutter(a,rand,near) {
    const n=a.length;
    const tips=yield* shaped(n,rand,materials.leaves);
    yield* rolloff(tips,1710,true);
    yield* vary(tips,rand,.27,.54);
    yield* vary(tips,rand,.071,.41);
    yield* vary(tips,rand,.009,.22);
    yield* scatter(tips,rand,near?87:139,.91,.048);
    const pressure=new Float32Array(n);
    let i=0;
    yield* blocks(n,(lo,hi)=>{
      while(i<hi) {
        i+=Math.floor(SR*(.038+rand()**1.5*.24));
        const count=3+Math.floor(rand()*8), weight=.41+rand()*.78;
        for(let j=0;j<count;++j) {
          const first=i+Math.floor(SR*rand()**1.34*.095);
          const length=Math.floor(SR*(.016+rand()*.034));
          const amp=weight*(.4+rand()*.8);
          const end=Math.min(length,n-first), rise=Math.min(end,Math.ceil(length/4.4));
          let k=0;
          for(;k<rise;++k) {
            const u=k/length;
            pressure[first+k]+=amp*smooth(4.4*u)*(1-u)**2;
          }
          for(;k<end;++k) pressure[first+k]+=amp*(1-k/length)**2;
        }
      }
    });
    let body=0,edge=0;
    yield* blocks(n,(lo,hi)=>{
      let b=body,e=edge;
      for(let i=lo;i<hi;++i) {
        tips[i]*=1+pressure[i]/(1+pressure[i]*.72);
        b+=a[i]*a[i]; e+=tips[i]*tips[i];
      }
      body=b; edge=e;
    });
    const scale=(near?1.03:.28)*Math.sqrt(body/(edge+1e-14));
    yield* blocks(n,(lo,hi)=>{ for(let i=lo;i<hi;i++) a[i]+=scale*tips[i]; },16384);
  }
  function* breeze(rand, kind, seconds) {
    const a = yield* shaped(Math.ceil((seconds + .23) * SR), rand, materials[kind]);
    const air=kind==='air', meadow=kind==='blades';
    yield* vary(a, rand, air?1.13:.69, air ? .14:.29);
    yield* vary(a, rand, air ? .36:.144, air ? .036:.14);
    if (!air) {
      yield* vary(a, rand, .037, .103);
      yield* scatter(a,rand,meadow?29:45,.58,.069);
    }
    yield* rolloff(a,air?59:meadow?505:95,true);
    yield* rolloff(a,air?1580:meadow?8540:1320);
    if(kind==='crown') yield* flutter(a,rand,false);
    return yield* buffer(a, .23);
  }

  // The foot first parts the plants, compresses soft earth, then rolls
  // forward and releases the bent stems. Leaf litter contributes brighter,
  // shorter fractures. There is deliberately no hard-surface boot clack.
  const heelTime=rand=>.06+.035*rand();
  function* step(rand, leaves) {
    const n=Math.floor(SR*.516), a=new Float32Array(n);
    const heelAt=heelTime(rand), toeAt=heelAt+.045+.062*rand();
    const pad=yield* shaped(n,rand,[[88+rand()*19,1.27,1.09],[174+rand()*51,1.2,1.15],[409,1.57,.82]]);
    const soft=yield* shaped(n,rand,[[870,1.16,.28],[1490,1.24,.23],[2750,1.47,.16],
      [4110,1.6,.19],[6200,1.48,.206],[7790,1.71,.203],[9220,1.42,.304]]);
    yield* rolloff(pad,529); yield* rolloff(pad,86,true);
    yield* rolloff(soft,550,true);
    const tilt=.82+rand()*.41, approach=.093+rand()*.208, lift=.071+rand()*.186;
    yield* vary(soft,rand,.009,leaves ? .74 : .39);
    yield* vary(soft,rand,.041,.41);
    yield* scatter(soft,rand,leaves?135:77,leaves?3.14:1.75,.015);
    // Stems skim the shin for longer than the shoe touches the soil.
    // The parting brush and the lighter release need not be equally loud.
    const rise=heelAt*(.86+.92*rand()), finish=.399+rand()*.113;
    const onset=.008+.015*rand(), scrapeAt=toeAt-.076+.125*rand();
    const length=.068+.087*rand(), roll=.135+.152*rand();
    const trail=.019+.032*rand(), tuck=toeAt+.069+.104*rand();
    yield* blocks(n,(lo,hi)=>{
      for(let i=lo;i<hi;++i) {
        const t=i/SR, heel=Math.max(0,t-heelAt), toe=Math.max(0,t-toeAt);
        const touch=smooth(heel/onset)*Math.exp(-heel*35);
        const press=smooth(toe/.023)*Math.exp(-toe*28);
        const spread=smooth(t/rise)*smooth((tuck-t)/(tuck-rise*.85));
        const release=smooth((t-scrapeAt)/length)*smooth((finish-t)/Math.max(.103,finish-scrapeAt-.8*length));
        const skim=smooth(t/.064)*smooth((.516-t)/.122);
        const slide=approach*spread+lift*release+trail*skim;
        a[i]=pad[i]*(leaves ? .55 : .47)*(touch+roll*press)+soft[i]*slide*tilt*(leaves?1.16:1);
      }
    },2048);
    if(leaves) {
      const chips=yield* shaped(n,rand,[[2150,3,.43],[4530,4,.78],[8100,1.5,.49]]);
      for(let j=0,count=9+Math.floor(8*rand()); j<count; ++j) {
        const first=Math.floor((heelAt-.017+rand()**1.5*.24)*SR);
        const length=Math.floor((.008+rand()*.031)*SR), force=.06+rand()*.26;
        for(let i=0;i<length;++i) {
          const u=i/length;
          a[first+i]+=chips[first+i]*force*smooth(11*u)*(1-u)**3;
        }
      }
    }
    yield* blocks(n,(lo,hi)=>{ for(let i=lo;i<hi;i++) a[i]*=smooth(i/190)*smooth((n-i)/540); });
    return yield* buffer(a);
  }

  // Distinct temporal envelopes for small Orthoptera. A short rasp has an
  // upstroke, several high-energy teeth and a rest. The longer song is a
  // crescendo of overlapping strokes: audible texture, not a pure tone.
  function* stridulation(rand, kind) {
    const phrase = kind === 0, tremolo = kind === 1;
    const count = phrase ? 9 + Math.floor(5*rand()) : tremolo ? 1 : 3 + Math.floor(4*rand());
    const beat = phrase ? .129 + .038*rand() : tremolo ? 2.25 + .35*rand() : .164 + .094*rand();
    const length = count * beat + (kind===2 ? .64 : .04);
    const n = Math.ceil(SR * length), a = new Float32Array(n);
    const f = (phrase ? 6870 : tremolo ? 5300 : 7540) * (.948 + .093 * rand());
    const c = yield* shaped(n,rand,[[f,phrase?5:tremolo?16:6,1],[f*.8,6,.37],[8600,3,.29]]);
    yield* rolloff(c,4750,true);
    yield* vary(c,rand,.0031,.34);
    yield* vary(c,rand,.033,.23);
    let at = .016;
    for (let j = 0; j < count + (kind===2 ? 1 : 0); ++j) {
      const buzz = j === count;
      const duration = buzz ? .446 : beat * (tremolo ? .964 : phrase ? .62 + .18*rand() : .25+.16*rand());
      const level = buzz ? .73 : (.75+rand()*.25) * (.49 + .51*Math.sin((j+.34)*Math.PI/count));
      const freq = buzz ? 72 : tremolo ? 36 : 124 + 48*rand();
      let phase = rand();
      const begin = Math.floor(at * SR), end = Math.min(n,Math.floor((at + duration)*SR));
      yield* blocks(end,(lo,hi)=>{
        for(let i=lo;i<hi;++i) {
          const u=(i-begin)/(end-begin);
          phase += freq * (1.133 - .228*u + .15*(rand()-.5)) / SR;
          const stroke=.5-.5*Math.cos(TAU*phase);
          const env=tremolo ? smooth(u*2.15)*smooth((1-u)*7) : smooth(u*5)*smooth((1-u)*3.1);
          const mod=tremolo ? .37+.63*stroke*(.46+.54*Math.sin(phase*5*TAU)**2) : .084+.916*stroke*stroke;
          a[i]=level*env*mod*c[i];
        }
      },2048,begin);
      at += beat*(.961 + rand()*.07);
    }
    return yield* buffer(a);
  }

  // Brush of the upper leaf layer, or of seed heads at the listener’s knees.
  // Localised clusters are heard over the broader, diffuse mass of a canopy.
  function* rustle(rand, leaves) {
    const n=Math.floor(SR*(leaves ? .85+rand()*.64 : .54+rand()*.52));
    const a=yield* shaped(n,rand,leaves ? [[765,1,.36],[1950,1.3,.28],[3440,1.7,.26],[5000,1.3,.16]]
                               : [[1430,1.3,.14],[3090,1,.25],[5140,1.53,.39],[7440,2,.26]]);
    yield* rolloff(a,leaves?620:1090,true);
    yield* vary(a,rand,.017,.24);
    yield* vary(a,rand,.064,.38);
    yield* scatter(a,rand,leaves?94:51,.91,.057);
    if(leaves) yield* flutter(a,rand,true);
    const offset=.3+rand()*.32, width=.42+rand()*.29;
    yield* blocks(n,(lo,hi)=>{
      for(let i=lo;i<hi;++i) {
        const u=i/n;
        const pulse=smooth((u-offset+width)/width) * smooth((1-u)/(1-offset));
        a[i]*=smooth(u/.24)*smooth((1-u)/.15)*(.22+.78*pulse);
      }
    });
    return yield* buffer(a);
  }

  // A single passing stroke. A broadleaf shrub swishes then flicks back;
  // a woody arm has a shorter, lower rasp under its moving leaves.
  function* vegetationStroke(rand, woody) {
    const n=Math.floor(SR*(woody?.45+.27*rand():.34+.31*rand()));
    const a=yield* shaped(n,rand,woody?
      [[205,2.1,.37],[442,1.9,.45],[905,2.3,.28],[2540,1.4,.15],[4390,1.6,.096]]:
      [[830,1.2,.09],[1515,1.2,.26],[2620,1.33,.40],[4050,1.64,.27],[6070,1.45,.17]]);
    yield* rolloff(a,woody?118:608,true);
    yield* vary(a,rand,woody?.022:.014,.53);
    yield* scatter(a,rand,woody?35:87,.47,.033);
    const bend=.42+.17*rand(),body=162+92*rand(), grain=body*(1.68+.46*rand());
    const timed=(.058+.23*rand())*n, trail=(.13+.16*rand())*n;
    yield* blocks(n,(lo,hi)=>{
      for(let i=lo;i<hi;++i){
        const u=i/n, t=i/SR;
        const engage=smooth(u/.15)*(1.-smooth((u-bend)/.52));
        const flick=smooth((u-.51)/.22)*(1.-smooth((u-.74)/.26));
        const stipple=.86+.14*Math.sin(TAU*(u*(9+6*u)));
        let flex=0.;
        if(woody){
          const q=clamp((i-timed)/trail);
          const roll=smooth(q/.25)*(1-q)**2*(.68+.32*Math.sin(TAU*23*t)**2);
          const f=TAU*t*(1.-.41*q)*body;
          flex=roll*(.104*Math.sin(f+.41*Math.sin(1.59*f))+.069*Math.sin(TAU*t*grain*(1.-.29*q)));
        }
        a[i]=a[i]*(.90*engage*stipple+.32*flick)+flex;
      }
    });
    return yield* buffer(a);
  }

  // On a dragonfly the fore- and hind-wings move slightly out of phase;
  // the two light passes of air per wingbeat are mostly broadband. The
  // pollinator has more of a tonal buzz, with pitch that bends in flight.
  function* flyby(rand, flutter, loop = false) {
    const n = Math.floor(SR * (flutter ? 1.36 : 1.69)), a = new Float32Array(n);
    const wing=yield* shaped(n,rand,flutter ?
      [[1210,1.3,.15],[2540,1.5,.21],[4210,1.38,.29],[6580,1.6,.33],[8480,1.42,.61],[9860,1.82,.61]] :
      [[365,1.36,.63],[810,.99,.67],[1530,1.24,.39],[3480,1.16,.33]]);
    let air;
    if(flutter) {
      air=yield* shaped(n,rand,[[510,1.2,.37],[960,1.6,.39],[1840,1.7,.42],[2780,1.7,.22]]);
      yield* rolloff(wing,720,true);
    }
    const fundamental = flutter ? 31 : 161 + 34 * rand();
    let phase = 0;
    yield* blocks(n,(lo,hi)=>{
      for(let i=lo;i<hi;++i) {
        const u=i/n, t=i/SR;
        phase+=TAU*fundamental/SR * (1.026-u*.052+.034*Math.sin(16*t)+.014*Math.sin(42*t));
        const beat=Math.sin(phase);
        let motor,texture;
        if(flutter) {
          const pair=Math.sin(phase+2.29+.48*Math.sin(7*t));
          const fore=(1+beat)*.5, hind=(1+pair)*.5;
          const drive=.64+.079*Math.sin(13*t);
          // A brief, bright slip from the wing edge over a wider puff of
          // air. The two pairs of wings are not two little propellers.
          const f2=fore*fore, f4=f2*f2, f8=f4*f4, f16=f8*f8;
          const h2=hind*hind, h4=h2*h2, h8=h4*h4;
          const edge=wing[i]*(.011+drive*(f16*f16*f8*f2)+(.162+.064*Math.sin(17*t))*(h8*h8*h8));
          const rush=air[i]*(.019+.211*f8+.082*(h8*hind));
          texture=edge/(1+1.14*Math.abs(edge))+rush;
          motor=.0028*Math.sin(2*phase);
        } else {
          texture=wing[i]*(.084+.26*((1+beat)*.5)**5);
          motor=.132*(beat+.69*Math.sin(2*phase+.3)+.29*Math.sin(3*phase));
        }
        const env=loop ? 1 : smooth(u/.39) * smooth((1-u)/.56);
        a[i] = (texture + motor) * env;
      }
    },1024);
    yield* vary(a,rand,.052,.39);
    yield* vary(a,rand,.192,.28);
    return yield* buffer(a,loop ? .12 : 0);
  }
  // Restrained, distant woodland call. Syllables bend and branch in pitch;
  // a diffuse, quiet tail follows each note rather than a digital beep.
  function* woodland(rand) {
    const n = Math.floor(SR * 2.4), a = new Float32Array(n);
    const breath = yield* shaped(n,rand,[[2130,1.65,.39],[3720,1.6,.41]]);
    const base=1560+rand()*486;
    let at=.021;
    const count=3+Math.floor(rand()*3);
    for(let j=0; j<count; ++j) {
      const ornament = j>0 && rand()<.39;
      const group = ornament ? 3+Math.floor(rand()*3) : 1;
      const dur = ornament ? .044+rand()*.026 : .108+rand()*.17;
      const amp=(.54+rand()*.41)*(ornament ? .62:1);
      const f0=base*(.92+rand()*.41), f1=base*(.9+rand()*.48);
      const arc=base*(rand()*.75-.23), trill=rand()>.72;
      for(let piece=0;piece<group;++piece){
        const len = dur*(.94+.14*rand()), start = Math.floor(at*SR), end=Math.min(n,Math.floor((at+len)*SR));
        let phase=rand()*TAU;
        yield* blocks(end,(lo,hi)=>{
          for(let i=lo;i<hi;++i) {
            const u=(i-start)/(end-start);
            const vibrato=(trill?151:43)*Math.sin(17*u+.1)*smooth(u*2);
            const f=mix(f0,f1,smooth(u*1.16))+arc*Math.sin(Math.PI*u)+vibrato+37*piece;
            phase+=TAU*f/SR;
            const env=smooth(u/.15)*smooth((1-u)/.49)*amp;
            a[i]+=env*(Math.sin(phase)+(.137-.085*u)*Math.sin(2*phase)+.066*breath[i]);
          }
        },2048,start);
        at+=len+.009+.015*rand();
      }
      at+=.031+rand()**1.5*.23;
    }
    yield* rolloff(a,3920);
    // Faint arrivals from distant foliage soften the exposed upper notes.
    for(let i=n-1;i>0;--i) {
      if(!(i&8191)) yield;
      if(i>887) a[i]+=.14*a[i-887];
      if(i>1537) a[i]+=.07*a[i-1537];
      if(i>2801) a[i]+=.043*a[i-2801];
    }
    return yield* buffer(a);
  }
  // Diffuse, far-off insects. Each resonator is excited by its own small
  // colony. Phrases have different play lengths and rates of stridulation;
  // the sparser ticks above ~8 kHz give hot grass its particular shimmer.
  function* haze(rand,seconds) {
    const n=Math.ceil((seconds+.23)*SR), a=new Float32Array(n);
    const c=new Float32Array(n), grain=new Float64Array(2048);
    for(const [hz,q,amp,beats] of [[4490,12,.54,14.85],[6190,9,.32,15.49],
        [7590,8,.48,16.26],[8810,12,1.31,16.79],[9640,8,.97,17.14],[10450,8,.60,17.45]]) {
      const rate=beats*(.993+.013*rand());
      let energy=.38+.39*rand(), drift=1, goal=rand(), remaining=6;
      const pulse=hz<5200 ? .96 : hz<9000 ? .68 : .67;
      let i=0;
      yield* blocks(n,(lo,hi)=>{
        while(i<hi) {
          if (--remaining < 0) { goal=rand(); remaining=8+Math.floor(rand()*21); }
          energy += (goal-energy)*.18;
          drift += .15*(.97+.052*rand()-drift);
          const length=Math.floor(SR/rate*drift*(.989+.022*rand()));
          const density=(.1+.133*rand())*length;
          const accent=(.7+.51*rand())*(.14+energy*energy);
          const end=Math.min(length,n-i), active=Math.min(end,Math.ceil(1.6*density));
          const bed=.068+.036*energy;
          rand.fill(grain,0,end);
          let j=0;
          for(;j<active;++j) {
            const u=j/density;
            const tick=u<1 ? smooth(u*6)*(1-u)*(1-u) : 0;
            const tail=u>=.33 ? .24*smooth((u-.33)*4)*(1.6-u)**2 : 0;
            c[i+j]=grain[j]*(bed+pulse*accent*(tick+tail));
          }
          for(;j<end;++j) c[i+j]=grain[j]*bed;
          i+=end;
        }
      });
      yield* band(a,c,hz*(.984+.031*rand()),q,amp);
    }
    yield* vary(a,rand,.88,.55); yield* vary(a,rand,.32,.29); yield* rolloff(a,4260,true);
    return yield* buffer(a,.23);
  }

  // Independent random streams keep a wing pass, a camera turn or a
  // newly generated sample from rescheduling all the other inhabitants.
  function derive(seed,name,variant=0) {
    let v=seed ^ Math.imul(variant+1,0x9e3779b9);
    for(let i=0;i<name.length;++i) v=Math.imul(v^name.charCodeAt(i),0x01000193);
    v=Math.imul(v^(v>>>16),0x7feb352d);
    v=Math.imul(v^(v>>>15),0x846ca68b);
    return (v^(v>>>16))||43;
  }
  // Separate low flow and little aerated pockets over stones. The short,
  // falling formants come from bubbles, not clicks or a pitched oscillator.
  function* brook(rand, riffle) {
    const n=SR*(riffle?8.43:10.91)|0;
    const a=yield* shaped(n,rand,riffle
      ? [[420,1.3,.22],[960,1.12,.67],[1720,1.2,.39],[3160,1.13,.14],[5300,1.1,.033]]
      : [[162,1.1,.48],[312,1.06,1.19],[681,1.2,.73],[1100,1.38,.22],[2320,1.3,.063]]);
    yield* vary(a,rand,riffle?.43:.83,riffle?.255:.137);
    const count=Math.floor((riffle?92:39)*n/SR);
    for(let i=0;i<count;i++){
      const at=Math.floor(rand()*(n-.19*SR));
      const len=Math.floor((.026+.089*rand()**1.4)*SR);
      const hz=riffle ? 530+2240*rand()**1.85 : 156+740*rand()**1.42;
      const amp=(riffle?.31:.21)*(.22+.78*rand()**3)*(.64+.36*rand());
      const fall=hz*(.62+rand()*1.8);
      for(let j=0;j<len;j++){
        const s=j/SR,u=j/len,env=Math.min(1,j/(.006*SR))*(1-u)**(2.4+hz*.00018);
        const phase=TAU*(hz*s-.5*fall*s*s);
        a[at+j]+=amp*env*(Math.sin(phase)+.21*Math.sin(phase*1.72+.77));
      }
      if(i%18===17)yield;
    }
    yield* rolloff(a,riffle?5550:2360);
    yield* rolloff(a,riffle?252:102,true);
    return yield* buffer(a,riffle?.61:.79);
  }

  function* generate(seed,type,i) {
    const rand=rng(derive(seed,type,i));
    switch(type) {
      case 'air': return yield* breeze(rand,type,6.29);
      case 'blades': return yield* breeze(rand,type,5.419);
      case 'crown': return yield* breeze(rand,type,6.951);
      case 'haze': return yield* haze(rand,9.289);
      case 'grassStep': return yield* step(rand,false);
      case 'litter': return yield* step(rand,true);
      case 'chirp': return yield* stridulation(rand,0);
      case 'tremolo': return yield* stridulation(rand,1);
      case 'scrape': return yield* stridulation(rand,2);
      case 'brush': return yield* rustle(rand,false);
      case 'leaf': return yield* rustle(rand,true);
      case 'shrubStroke': return yield* vegetationStroke(rand,false);
      case 'branchStroke': return yield* vegetationStroke(rand,true);
      case 'dragonfly': return yield* flyby(rand,true,true);
      case 'flutter': return yield* flyby(rand,true);
      case 'bee': return yield* flyby(rand,false);
      case 'bird': return yield* woodland(rand);
      case 'brookFlow': return yield* brook(rand,false);
      case 'brookStones': return yield* brook(rand,true);
    }
  }

  function build(ctx) {
    const seed=(Math.random()*4294967295|0)||72671;
    function stream(name) {
      const roll=rng(derive(seed,name));
      roll.range=(lo,hi)=>mix(lo,hi,roll());
      return roll;
    }
    const insects=stream('insects'), wings=stream('wings'), birds=stream('birds');
    const rustles=stream('rustles'), gait=stream('gait'), drift=stream('drift');
    const chorus=stream('chorus'),vegetationNoise=stream('vegetation');
    let lastVegetation=-Infinity;
    let nextSwarm=0, swell=1;
    let ac, master, sceneBus, volume = 1, muted = false, paused = false, disposed = false;
    let suspendTimer = 0, lastClock, awake = false, hasStarted = false, documentHidden = false;
    let nextFlight=0, nextBed=0, nextZone=0, nextChirp, nextWing, nextBird, nextBrush, nextSong, dragon;
    let canopy=0,woods=0,leafX=0,leafZ=0,leafFocus=0,leafSpan=4.8,lastMix=-Infinity;
    const zone={canopy:0,woods:0,x:0,z:0,focus:0,span:4.8};
    const defaultCamera={position:{x:0,y:1.62,z:25}};
    let lastPhase=NaN, lastContact=0, stepPhase=0, nextStep=.5, leftFoot=1, lastVariation=0, lastStep=-100;
    let prevX = NaN, prevZ = NaN, positionX = 0, positionZ = 0;
    let rightX = 1, rightZ = 0, cosPitch = 1, sinPitch = 0, positionY = 1.62, measuredSpeed = 0;
    const cell=28;
    let trees,cells,links,treeCount=0,cursor=0,crownRadius=0, lastZoneX=NaN, lastZoneZ=NaN;
    const voices = new Set(), beds = [], brookBeds=[], samples = Object.create(null);
    const look = ctx.THREE && ctx.THREE.Vector3 ? new ctx.THREE.Vector3() : null;
    const visible = () => hasStarted && !disposed && !paused && !muted && volume>0 && !documentHidden;
    function gain(volume, destination) {
      const node = ac.createGain(); node.gain.value = volume; node.connect(destination); return node;
    }
    // Keep broad, diffuse beds out of the positional path. Close events
    // have a direction and elevation in *listener* space. On smaller devices
    // or when head-related processing is unavailable, use equal-power pan.
    const spatialDetail = ctx.quality !== 'low' && !ctx.mobile;
    // Even a desktop with no 3D graphics can afford short directional
    // events. Cheap handsets use equal-power stereo instead.
    let eventBus, reflection, headRelated=!ctx.mobile;
    function position(node, pan, destination=sceneBus) {
      if (!ac.createStereoPanner) { node.connect(destination); return null; }
      const p=ac.createStereoPanner();
      p.pan.value=clamp(pan,-1,1); node.connect(p); p.connect(destination);
      return p;
    }
    // Small, reusable ear pairs for local sources. Approximate the extra
    // path round the head, shadowing of the far ear and a moving pinna
    // notch. No impulse-response download or first-use HRTF table load.
    const directions=new Map(), stereoDirections=new Map(), footSides=[null,null];
    // Heel taps use two fixed listener-relative spots. Other mobile voices
    // use a small pool of moving stereo spots. Do not construct and throw
    // away a fresh spatial node for every step and passing grasshopper.
    function localDirection(node,side) {
      if(!ac.createStereoPanner) { node.connect(eventBus);return null; }
      const lane=side<0 ? 0 : 1;
      if(!footSides[lane]) {
        const p=ac.createStereoPanner();p.pan.value=side;p.connect(eventBus);footSides[lane]=p;
      }
      node.connect(footSides[lane]);
      return null; // owned by the scene, not this footstep
    }
    function simpleDirection(node,now) {
      if(!ac.createStereoPanner) { node.connect(eventBus);return null; }
      let slot;
      for(const [p,available] of stereoDirections) if(available<=now) {slot=p;break;}
      if(!slot) {
        if(stereoDirections.size>=8) return position(node,0,eventBus);
        slot=ac.createStereoPanner();slot.connect(eventBus);
      }
      stereoDirections.set(slot,Infinity);node.connect(slot);
      return slot;
    }
    function makeDirection() {
      if(!headRelated || !ac.createDelay || !ac.createChannelMerger ||
          !ac.createBiquadFilter || directions.size>=5) return null;
      try {
        const input=ac.createBiquadFilter(), merger=ac.createChannelMerger(2);
        input.type='peaking'; input.frequency.value=6700; input.Q.value=1.55;
        const ears=[];
        for(let i=0;i<2;++i) {
          const low=ac.createBiquadFilter(), high=ac.createBiquadFilter();
          low.type=high.type='highshelf';
          low.frequency.value=445; high.frequency.value=3130;
          const delay=ac.createDelay(.004), level=ac.createGain();
          input.connect(low); low.connect(high); high.connect(delay);
          delay.connect(level); level.connect(merger,0,i);
          ears.push({low,high,delay,level,side:i?1:-1});
        }
        merger.connect(eventBus);
        const pair={input,ears,merger};
        directions.set(pair,0);
        return pair;
      } catch (_) { headRelated=false; return null; }
    }
    function directional(node) {
      let pan;
      const now=ac.currentTime;
      for(const [p,available] of directions) {
        if(available<=now) { pan=p; break; }
      }
      if(!pan) pan=makeDirection();
      if(!pan) return simpleDirection(node,now);
      directions.set(pan,Infinity);
      node.connect(pan.input);
      return pan;
    }
    function releaseDirection(pan) {
      if(!pan) return;
      if(directions.has(pan)) directions.set(pan,ac.currentTime+.018);
      else if(stereoDirections.has(pan)) stereoDirections.set(pan,ac.currentTime+.018);
      else pan.disconnect();
    }
    function move(param,value,now,first,slew=.019) {
      if(first) param.setValueAtTime(value,now);
      else param.setTargetAtTime(value,now,slew);
    }
    function steer(p,dx,dy,dz,distance,now,first) {
      if(!p) return;
      const inverse=1/Math.max(.15,distance);
      const side=clamp((dx*rightX+dz*rightZ)*inverse,-1,1);
      if(p.pan) { move(p.pan,.847*side,now,first); return; }
      const front=(dx*rightZ-dz*rightX)*inverse, up=dy*inverse;
      const y=clamp(up*cosPitch-front*sinPitch,-1,1);
      const rear=clamp(-front*cosPitch-up*sinPitch);
      if(!first && Math.abs(p.lastSide-side)<.001 && Math.abs(p.lastY-y)<.001 &&
          Math.abs(p.lastRear-rear)<.001) return;
      p.lastSide=side; p.lastY=y; p.lastRear=rear;
      const above=Math.max(0,y), below=Math.max(0,-y);
      const lag=(Math.asin(Math.abs(side))+Math.abs(side))*.0875/343;
      move(p.input.frequency,6700+2100*y-1170*rear,now,first);
      move(p.input.gain,-1-3.7*above-3.2*rear,now,first);
      for(const ear of p.ears) {
        const direction=ear.side*side;
        const near=Math.max(0,direction), far=Math.max(0,-direction);
        const low=-3.52+1.23*near-.69*far-.87*above-1.42*rear;
        const mid=-2.9+3.92*near**.85-1.43*far-5.8*far*(1-far)-.38*rear+1.3*y*y+.92*below;
        const top=.84-.78*near-14.8*far**1.68-1.2*rear-2.2*above+1.6*below;
        move(ear.level.gain,10**(.05*low),now,first);
        move(ear.low.gain,mid,now,first);
        move(ear.high.gain,top,now,first);
        move(ear.delay.delayTime,far>0 ? lag : 0,now,first,.032);
      }
    }
    function earlyReflections() {
      eventBus=gain(1,sceneBus);
      if (!spatialDetail || !ac.createConvolver || !ac.createBiquadFilter) return;
      // Sparse delayed reflections, absorbed by foliage. No drawn-out hall
      // reverb: one weak ground return and a short, canopy-dependent tail.
      try {
        const room=ac.createConvolver(), scatter=ac.createBiquadFilter();
        const sr=ac.sampleRate, ir=ac.createBuffer(2,Math.floor(sr*.181),sr);
        const dice=rng(31709217);
        for(let ch=0;ch<2;ch++) {
          const data=ir.getChannelData(ch), taps=[];
          let e=0;
          for(let i=0;i<148;i++) {
            const sec=.012+.168*dice();
            const j=Math.floor(sec*sr);
            const level=(dice()*2-1)*Math.exp(-sec*17);
            if(!data[j]) taps.push(j);
            data[j]+=level; e+=level*level;
          }
          const norm=1/Math.sqrt(e);
          for(const j of taps) data[j]*=norm;
          data[Math.floor((.0055+ch*.00063)*sr)]=-.29;
        }
        room.normalize=false; room.buffer=ir;
        scatter.type='lowpass'; scatter.frequency.value=4210; scatter.Q.value=-2;
        reflection=gain(.036,sceneBus);
        eventBus.connect(scatter); scatter.connect(room); room.connect(reflection);
      } catch (_) { reflection=null; }
    }
    function makeBed(type,balance,b) {
      const span=type==='haze' ? .009 : type==='air' ? .043 : .031;
      if(!spatialDetail) {
        if(type==='air') balance=.72;
        if(type==='crown') balance=.81;
      }
      for (const side of [-1,1]) {
        const source = ac.createBufferSource(), level = ac.createGain();
        level.gain.value = 0;
        const p = position(level, side * balance);
        const rate=side===1 ? 1.014 : .977;
        const shade=type==='air' && spatialDetail && ac.createBiquadFilter ? ac.createBiquadFilter() : null;
        source.buffer=b; source.loop=true; source.playbackRate.value=rate;
        if(shade) {
          shade.type='lowpass'; shade.frequency.value=2700; shade.Q.value=-3;
          source.connect(shade); shade.connect(level);
        } else source.connect(level);
        source.start(ac.currentTime,b.duration*(side>0 ? .43 : .09));
        // Long wavelengths reach both ears almost in phase. As frequency
        // rises, head shadow and path delay decorrelate the outer channels.
        if (p && spatialDetail && (type==='air'||type==='crown') && ac.createBiquadFilter) {
          const cross=ac.createBiquadFilter(), other=ac.createStereoPanner();
          cross.type='lowpass'; cross.frequency.value=type==='air' ? 286 : 344;
          cross.Q.value=-3.2;
          other.pan.value=-side;
          level.connect(cross);
          cross.connect(gain(type==='air' ? .42 : .58,other));
          other.connect(sceneBus);
        }
        beds.push({type,source,level,p,side,balance,span,rate,shade,bend:0});
      }
    }
    function prepare() {
      master = gain(0, ac.destination);
      sceneBus = gain(volume, master);
      earlyReflections();
      cancelWork();
      // Do not copy every prewarmed sound into a native buffer in the
      // click handler. Start air and foot contacts immediately; bring up
      // the other layers in the same short slices used for synthesis.
      const warmed=[], types=Object.keys({...balances,...variants});
      for(let i=0;i<6;++i) {
        for(const type of types) {
          const key=type+i;
          if(!raw[key]) continue;
          if(type==='air') makeBed(type,balances[type],materialize(key));
          else if(!i && (type==='grassStep' || type==='litter')) materialize(key);
          else warmed.push({key,type,i,hydrate:true});
        }
      }
      tasks.unshift(...warmed);
      const now = ac.currentTime;
      nextChirp = now + insects.range(1.5, 3.2);
      nextWing = now + wings.range(8, 23);
      nextBird = now + birds.range(5, 14);
      nextBrush=now+rustles.range(.94,2.47); nextSong=now+insects.range(3.4,6.6);
    }
    function stopVoice(v) {
      if (!voices.delete(v)) return;
      v.src.onended = null;
      v.src.disconnect(); v.level.disconnect();
      if(v.air) v.air.disconnect();
      releaseDirection(v.pan);
    }
    // Nearby crests can screen a distant insect or bird. Sample the hill,
    // not the renderer, so this also works with a panorama and no WebGL.
    function throughCrowns(dx,dy,dz,distance) {
      if(!cells || !trees || !treeCount || !crownRadius) return 0;
      // A sphere around the player is not a sound barrier. Intersect the
      // path with actual rooted crowns, modelled as bounded ellipsoids.
      // Skip the remote tail (also absent from the baked 360 layout).
      const ux=positionX,uz=positionZ,uy=positionY;
      const span=Math.min(1,52/distance), bx=ux+dx*span,bz=uz+dz*span, rmax=crownRadius;
      const ix=Math.floor((Math.min(ux,bx)-rmax)/cell),jx=Math.floor((Math.max(ux,bx)+rmax)/cell);
      const iz=Math.floor((Math.min(uz,bz)-rmax)/cell),jz=Math.floor((Math.max(uz,bz)+rmax)/cell);
      const horiz=dx*dx+dz*dz, inv=1/Math.max(.00001,horiz);
      let metres=0;
      for(let x=ix;x<=jx;x++)for(let z=iz;z<=jz;z++) {
        for(let n=cells[bucket(x,z)];n>=0;n=links[n]) {
          const tr=trees[n],r=clamp((Number.isFinite(tr.r)?tr.r:4.1)*.92,.35,22),r2=r*r;
          const rx=ux-tr.x,rz=uz-tr.z,along=rx*dx+rz*dz;
          const nearest=clamp(-along*inv,0,span), ex=rx+nearest*dx,ez=rz+nearest*dz;
          if(ex*ex+ez*ez>=r2) continue;
          const h=tr.h||Math.max(1.3,1.9*(tr.r||4.1));
          const ground=Number.isFinite(tr.y) ? tr.y : ctx.terrain.height(tr.x,tr.z);
          if(!Number.isFinite(ground)) continue;
          const ry=uy-ground-.655*h, vr=Math.max(.5,h*.344),v2=1/(vr*vr),rr=1/r2;
          const a=horiz*rr+dy*dy*v2,b=along*rr+ry*dy*v2;
          const c=(rx*rx+rz*rz)*rr+ry*ry*v2-1, disc=b*b-a*c;
          if(disc<=0 || a<1.e-6) continue;
          const half=Math.sqrt(disc),from=Math.max(0,(-b-half)/a),to=Math.min(span,(-b+half)/a);
          if(to>from) metres+=(to-from)*distance;
          if(metres>52) return 52;
        }
      }
      return metres;
    }
    function propagation(v,dx,dy,dz,distance,now,first) {
      let cover=0, foliage=0;
      if(distance>9 && ctx.terrain && ctx.terrain.height) {
        for(let i=1;i<=3;i++) {
          const u=i*.25,x=positionX+dx*u,z=positionZ+dz*u;
          const ground=ctx.terrain.height(x,z);
          if(!Number.isFinite(ground)) continue;
          const above=positionY+dy*u-ground;
          cover=Math.max(cover,smooth((.17-above)/1.8));
          // Understorey scatters a little high-frequency sound, the leafy
          // layer more, and a ray well above the treetops none. The track
          // through the trees matters, not just which side the player is on.
          if(above>.1 && above<20 && distance>11) {
            foliage+=forestAt(x,z)*(.34+.66*smooth((above-1.6)/4.2))*smooth((20-above)/5.5);
          }
        }
        if(distance>11) {
          const coarse=foliage*distance/3;
          // In low-power mode the continuous habitat mask still supplies
          // transmission without running the individual crown tests.
          const metres=spatialDetail && treeCount ? .23*coarse+.91*throughCrowns(dx,dy,dz,distance) : coarse;
          foliage=metres>0 ? (1-Math.exp(-metres/20))*smooth((distance-11)/13) : 0;
        } else foliage=0;
      }
      if(v.air) {
        const gain=-Math.min(15, .076*distance + 8.7*cover + 4.2*foliage);
        if(first) v.air.gain.value=gain;
        else v.air.gain.setTargetAtTime(gain,now,.14);
      }
      v.pass=(1-.58*cover)*(1-.056*foliage);
      v.nextRay=now+.22;
    }
    function locate(v, now, first) {
      const u=clamp((now-v.start)/v.length);
      let dx=v.x+(u-.5)*v.flyX-positionX;
      let dz=v.z+(u-.5)*v.flyZ-positionZ;
      let dy=v.y-positionY;
      if(v.path) {
        const turn=4*u*(1-u);
        dx+=v.path.x*turn; dz+=v.path.z*turn;
        dy+=(u-.5)*v.path.y+.087*Math.sin(16*u+v.path.phase);
      }
      const distance=Math.hypot(dx,dy,dz);
      if(v.shy && !v.quiet && dx*dx+dz*dz<1.45) {
        // A grasshopper disturbed by a stride does not resume half of a
        // syllable when the listener passes it. Leave this patch quiet.
        v.quiet=true;
        quietPatch={x:v.x,z:v.z,until:now+5.9};
        if(caller && caller.x===v.x && caller.z===v.z) caller.repeats=0;
      }
      const shy=v.quiet ? 0 : v.shy ? smooth((distance-1.11)/1.12) : 1;
      if(first || now>=v.nextRay) propagation(v,dx,dy,dz,distance,now,first);
      const amp=v.vol*shy*v.pass/(1+(distance/v.reach)**2);
      if(first) {
        v.level.gain.value=amp;
        v.lastAmp=amp; v.lastRate=v.rate;
      } else {
        if(Math.abs(amp-v.lastAmp)>.000012) {
          v.level.gain.setTargetAtTime(amp,now,.046);
          v.lastAmp=amp;
        }
        const radial=now>v.lastTime && now<v.lastTime+.34 ?
          (distance-v.lastDistance)/(now-v.lastTime) : 0;
        const pitch=v.rate*343/(343+clamp(radial,-11,11));
        if(Math.abs(pitch-v.lastRate)>.000001) {
          v.src.playbackRate.setTargetAtTime(pitch,now,.072);
          v.lastRate=pitch;
        }
      }
      steer(v.pan,dx,dy,dz,distance,now,first);
      v.lastTime=now; v.lastDistance=distance;
    }
    function play(sample, rate, vol, spatial) {
      if(!sample || voices.size>=12) return;
      const src=ac.createBufferSource(), level=ac.createGain();
      const pan=spatial.local ? localDirection(level,spatial.panFixed) : directional(level);
      src.buffer=sample;
      src.playbackRate.value=rate;
      // An eroded patch has fewer stems to swish, and wet fallen leaves
      // flex rather than crackle. Shape that one contact, not the nearby
      // insects or wind. Ordinary grass needs no extra audio node.
      const groundTone=spatial.local ? spatial.softSoil||0 : 0;
      const air=ac.createBiquadFilter &&
        (groundTone>.055 || (!spatial.local && spatialDetail && spatial.reach>5)) ? ac.createBiquadFilter() : null;
      if(air) {
        air.type='highshelf'; air.frequency.value=spatial.local ? 1680 : 4270;
        if(spatial.local) air.gain.value=-8.2*groundTone;
        src.connect(air); air.connect(level);
      } else src.connect(level);
      const now=ac.currentTime, start=now+(spatial.delay||.006);
      const v=Object.assign({src,level,pan,air,rate,vol,start,length:sample.duration/rate,flyX:0,flyZ:0,height:-.93},spatial);
      if(v.local) level.gain.value=vol;
      else {
        // On a slope, a branch hangs above its trunk's base elevation,
        // not above an unrelated piece of hillside under its outer leaves.
        const root=v.root || v;
        const ground=ctx.terrain && ctx.terrain.height ? ctx.terrain.height(root.x,root.z) : NaN;
        v.y=(Number.isFinite(ground) ? ground+1.62 : positionY)+v.height;
        locate(v,now,true);
      }
      voices.add(v);
      src.onended=()=>stopVoice(v);
      src.start(start);
    }
    // Synthesis is separate from the audio graph. There is deliberately no
    // audio context, fetch, worker script or audible activity before start().
    // Prepare a step for immediate movement and the main wind layers,
    // then one of each event before baking extra variations in idle time.
    const balances={air:.956,blades:.979,crown:.93,haze:.988};
    const variants={grassStep:6,air:1,blades:1,haze:1,brush:4,crown:1,litter:6,
      leaf:4,shrubStroke:3,branchStroke:3,chirp:4,scrape:4,tremolo:3,dragonfly:1,bee:2,bird:4,flutter:2,brookFlow:1,brookStones:1};
    const raw=Object.create(null), tasks=[];
    const clock=typeof performance!=='undefined' ? ()=>performance.now() : ()=>Date.now();
    const idle=world.requestIdleCallback && world.cancelIdleCallback;
    let pending=0, inIdle=false;
    function plan() {
      tasks.length=0;
      for(let i=0;i<6;i++) for(const type of Object.keys(variants)) {
        if(i<variants[type] && !(type==='flutter' && ctx.dragonfly) &&
          (!type.startsWith('brook')||typeof ctx.terrain?.streamNear==='function')) tasks.push({type,i,key:type+i});
      }
    }
    function cancelWork() {
      if(!pending) return;
      if(inIdle) world.cancelIdleCallback(pending);
      else clearTimeout(pending);
      pending=0;
    }
    function enqueue() {
      if(!tasks.length || disposed || documentHidden || muted || !volume || pending) return;
      const urgent=hasStarted && tasks[0].i===0;
      if(!hasStarted && tasks[0].i!==0) return;
      // Browsers without requestIdleCallback can still prepare the first
      // shoe contact and a breath of wind. Limit that fallback to a tiny
      // slice and skip it on battery-sensitive mobile and hidden pages.
      if(!hasStarted && !idle && (ctx.mobile ||
          (tasks[0].type!=='grassStep' && tasks[0].type!=='air'))) return;
      inIdle=!!idle && !urgent;
      pending=inIdle ? world.requestIdleCallback(work,{timeout:hasStarted?95:500}) :
        setTimeout(work,hasStarted ? 0 : 32);
    }
    function materialize(key) {
      if(samples[key]) return samples[key];
      const data=raw[key];
      if(!data || !ac) return null;
      const b=ac.createBuffer(1,data.length,SR);
      if(b.copyToChannel) b.copyToChannel(data,0);
      else b.getChannelData(0).set(data);
      delete raw[key];
      return samples[key]=b;
    }
    function finish(task,data) {
      if(data) raw[task.key]=data;
      if(!hasStarted) return;
      const b=materialize(task.key);
      if(b && balances[task.type]) {
        makeBed(task.type,balances[task.type],b);
        if(awake) updateBeds(ac.currentTime,Number.isFinite(lastClock)?lastClock:ac.currentTime,measuredSpeed);
      }
    }
    function work(deadline) {
      pending=0;
      if(disposed || documentHidden || muted || !volume) return;
      if(!hasStarted && typeof document!=='undefined' && document.hidden) return;
      let budget=!hasStarted && !idle ? .73 : hasStarted && !samples.air0 ? 2.1 : 1.25;
      if(deadline && !deadline.didTimeout) budget=Math.min(budget,deadline.timeRemaining());
      const until=clock()+budget;
      // Use spare time in the opening view to build the large forest
      // index incrementally. A cold gesture can still finish it at once.
      if(!awake && world.MeadowTreePositions && (cursor || trees!==world.MeadowTreePositions)) {
        ensureIndex(world.MeadowTreePositions,768);
      }
      do {
        const task=tasks[0];
        try {
          let data;
          if(!task.hydrate) {
            if(!task.iterator) task.iterator=generate(seed,task.type,task.i);
            const block=task.iterator.next();
            if(!block.done) continue;
            data=block.value;
          }
          tasks.shift(); finish(task,data);
        } catch (_) {
          if(tasks[0]===task) tasks.shift();
          delete raw[task.key];
          // Under transient memory pressure a missing optional variation
          // should not tear down the ready wind, footsteps and every bird.
          if(!(hasStarted && task.i>0 && samples[task.type+0])) { teardown();return; }
        }
        if(!hasStarted && !idle && task.type==='air') break;
      } while(tasks.length && clock()<until);
      enqueue();
    }
    function sample(type,i=0) {
      const key=type+i;
      if(samples[key]) return samples[key];
      // Never let an optional variation delay the basic soundscape.
      // On an immediate sprint, use a ready step instead of stopping a frame.
      const first=type+0;
      if(!samples[first] || (tasks.length && tasks[0].i>0)) {
        const wanted=samples[first] ? key : first;
        const j=tasks.findIndex(t=>t.key===wanted);
        if(j>0) tasks.unshift(tasks.splice(j,1)[0]);
      }
      return samples[first] || null;
    }
    const nearby=[],weights=[];
    let nearCount=0,crownWeight=0,refreshZone=0;
    // A compact linked grid avoids per-tree allocations at first sound
    // and when a quality rebuild replaces thousands of crown positions.
    // Cells 64 widths apart can share a bucket: both queries below reject
    // candidates by true distance, and no search spans over five cells.
    const bucket=(x,z)=>((x&63)<<6)|(z&63);
    function ensureIndex(current,limit,reset=false) {
      if(!current) {
        trees=cells=links=null;
        treeCount=cursor=crownRadius=nearby.length=weights.length=0;
        return;
      }
      if(current!==trees || current.length!==treeCount || reset) {
        trees=current; treeCount=cursor=current.length; crownRadius=0;
        refreshZone=-Infinity;
        if(!cells) cells=new Int32Array(4096);
        if(!links || links.length<treeCount) links=new Int32Array(treeCount);
        cells.fill(-1);
        nearby.length=weights.length=0;
      }
      const end=Math.max(0,cursor-limit);
      while(cursor>end) {
        const n=--cursor, tree=current[n];
        if(!tree || !Number.isFinite(tree.x) || !Number.isFinite(tree.z)) continue;
        crownRadius=Math.max(crownRadius,clamp(.92*(Number.isFinite(tree.r)?tree.r:4.1),.35,22));
        const key=bucket(Math.floor(tree.x/cell),Math.floor(tree.z/cell));
        links[n]=cells[key]; cells[key]=n;
      }
    }
    function forestAt(x,z) {
      const land=ctx.terrain;
      if(typeof land?.forest==='function') {
        const cover=clamp(+land.forest(x,z)||0);
        if(!cover || typeof land.clearing!=='function') return cover;
        return cover*(1-clamp(+land.clearing(x,z)||0));
      }
      return typeof land?.isForest==='function' ? clamp(+land.isForest(x,z)||0) : 0;
    }
    function proximity(x,z) {
      // Only a small neighbourhood of crowns is relevant to a listener.
      // Keep time spent here independent of the total forest population.
      const current = world.MeadowTreePositions;
      const jumped=Math.hypot(x-lastZoneX,z-lastZoneZ)>24;
      lastZoneX=x; lastZoneZ=z;
      ensureIndex(current,Infinity,jumped && current && current.length<512);
      const i = Math.floor(x/cell), j = Math.floor(z/cell);
      let nearest=0,combined=0,centroid=0,reach=0,width=0;
      zone.x=zone.z=crownWeight=0;
      nearCount=0;
      if (cells) {
        for (let a = i-1; a<=i+1; a++) for (let b = j-1; b<=j+1; b++) {
          for(let n=cells[bucket(a,b)]; n>=0; n=links[n]) {
            const tree=trees[n];
            const dx = tree.x-x, dz = tree.z-z;
            const d2=dx*dx+dz*dz,r=tree.r||4.1,bound=23+.68*r;
            if(d2>=bound*bound) continue;
            const distance=Math.sqrt(d2), edge=Math.max(0,distance-.68*r);
            const strength=smooth(1-edge/23);
            const area=.19+.81*smooth((r-.5)/4.3);
            nearest=Math.max(nearest,strength*(.64+.36*area));
            combined+=strength*(.53+.47*area);
            // A nearby broad crown wins over a line of distant saplings.
            // Use an energy-weighted bearing, not the mean position of
            // trunks: distance alone must not pull the image sideways.
            const fall=edge/(3.8+.24*r), power=strength*area/(1+fall*fall);
            const weight=power/(distance+.64*r+.7);
            centroid+=weight; zone.x+=weight*dx; zone.z+=weight*dz;
            reach+=weight*distance; width+=weight*r;
            crownWeight+=power;
            nearby[nearCount]=tree; weights[nearCount++]=crownWeight;
          }
        }
      }
      // A hard classification edge should never be audible. Cover a
      // small listening area, then interpolate while the player walks.
      // The visible edge is fractional. Five taps of actual canopy
      // cover preserve glades; nine votes of a binary forest mask used
      // to jump a fifth of the way from grass to woods in one step.
      const inWoods=.36*forestAt(x,z)+.16*(forestAt(x+3.4,z)+forestAt(x-3.4,z)+
        forestAt(x,z+3.4)+forestAt(x,z-3.4));
      const shade=typeof ctx.treeShade==='function' ? clamp(+ctx.treeShade(x,z)||0) : 0;
      zone.woods = Math.max(inWoods,.83*smooth(combined*.25));
      zone.canopy = clamp(Math.max(.68*inWoods,.57*shade,.87*nearest+.13*zone.woods));
      // A lone crown occupies a direction, whereas trees on every side
      // blend into a diffuse wash. Keep their angular extent while moving.
      zone.focus=0; zone.span=4.8;
      if(centroid>0) {
        zone.x/=centroid; zone.z/=centroid;
        width/=centroid;
        zone.focus=clamp(Math.hypot(zone.x,zone.z)/(reach/centroid+.64*width+.7));
        zone.span=clamp(.8*width,1.6,6.1);
      }
      if(reflection) reflection.gain.setTargetAtTime(.035+.167*zone.canopy,ac.currentTime,.35);
    }
    function advanceZone(now) {
      const rate=1-Math.exp(-(now-lastMix)*3.1);
      const turn=1-Math.exp(-(now-lastMix)*8);
      lastMix=now;
      canopy=mix(canopy,zone.canopy,rate);
      woods=mix(woods,zone.woods,rate);
      leafX=mix(leafX,zone.x,turn);
      leafZ=mix(leafZ,zone.z,turn);
      leafFocus=mix(leafFocus,zone.focus,turn);
      leafSpan=mix(leafSpan,zone.span,rate);
    }

    // Choose a point on a nearby crown, not in the gap between two trees.
    function branch() {
      const pick=rustles()*crownWeight;
      for(let i=0;i<nearCount;i++) {
        if(weights[i]<pick) continue;
        const tree=nearby[i];
        const r=(tree.r || 4.1)*rustles.range(.16,.88);
        const angle=rustles()*TAU;
        return {root:tree,x:tree.x+r*Math.cos(angle),z:tree.z+r*Math.sin(angle),
          height:(tree.h||9.4)*rustles.range(.42,.73)-1.62,
          size:smooth(((tree.r||4.1)-2)/5)};
      }
      return null;
    }

    function perch() {
      const i=Math.floor(positionX/cell), j=Math.floor(positionZ/cell);
      let best,weight=0;
      if(cells) {
        for(let a=i-2;a<=i+2;a++) for(let b=j-2;b<=j+2;b++) {
          for(let n=cells[bucket(a,b)]; n>=0; n=links[n]) {
            const tree=trees[n];
            const d=Math.hypot(tree.x-positionX,tree.z-positionZ);
            if(d<16 || d>55) continue;
            const score=1/(1+(d/27)**2);
            if(birds()*(weight+=score)<score) best=tree;
          }
        }
      }
      if(best) return {x:best.x,z:best.z,height:(best.h||10)*.73-1.62,reach:29};
      const spin=birds()*TAU;
      let at;
      for(let k=0;k<12;k++) {
        const angle=spin+k*2.39996, d=38+k*4.8;
        at={x:positionX+d*Math.cos(angle),z:positionZ+d*Math.sin(angle),height:6,reach:37};
        if(forestAt(at.x,at.z)>.48) break;
      }
      return at;
    }

    function gustAt(x,z,t) {
      const field=world.MeadowGrass && world.MeadowGrass.gust;
      const gust=typeof field==='function' ? field(x,z,t) : NaN;
      return Number.isFinite(gust) ? clamp(gust) :
        clamp(.5+.26*Math.sin(.43*x+.145*z-1.08*t)+.17*Math.sin(.15*x-.074*z-.48*t)+.1*Math.sin(.84*x+.41*z-1.95*t));
    }
    let ear,poseAt=-Infinity,poseX=0,poseY=0,poseZ=0,poseW=1;
    function readFacing(camera,now) {
      if(!look || !camera.getWorldDirection) return;
      camera.getWorldDirection(look);
      const length=Math.hypot(look.x,look.z);
      if(length>.001) { rightX=-look.z/length; rightZ=look.x/length; }
      cosPitch=length;sinPitch=look.y||0;poseAt=now;
      const q=camera.quaternion;
      if(q){poseX=q.x;poseY=q.y;poseZ=q.z;poseW=q.w;}
    }
    function panBed(b,value,now) {
      if(!b.p) return;
      const side=clamp(value,-1,1);
      if(b.lastPan!==undefined && Math.abs(side-b.lastPan)<=.001) return;
      b.p.pan.setTargetAtTime(side,now,b.type==='crown' ? .027 : .17);
      b.lastPan=side;
    }
    function turnImage(camera,now) {
      const q=camera.quaternion;
      if(!q) return;
      const same=Math.abs(q.x*poseX+q.y*poseY+q.z*poseZ+q.w*poseW);
      if(same>.99955 || (same>.9962 && now-poseAt<(ctx.mobile ? .026 : .014))) return;
      // Leaves remain in the tree when the player whips round. Between
      // slower wind updates, re-aim only the stereo image and live point
      // sources. A still player pays no extra terrain or synthesis cost.
      readFacing(camera,now);
      const focus=leafFocus/(Math.hypot(leafX,leafZ)+.05);
      const pan=.96*focus*(leafX*rightX+leafZ*rightZ);
      for(const b of beds) if(b.type==='crown') panBed(b,pan+b.side*b.balance*(1-.61*leafFocus),now);
      for(const v of voices) if(!v.local && now<v.start+v.length+.2) locate(v,now,false);
      for(const b of brookBeds) if(b)panBrook(b,now);
    }
    function panBrook(b,now) {
      if(!b.p||!b.at)return;
      const dx=b.at.x-positionX,dz=b.at.z-positionZ;
      move(b.p.pan,.85*clamp((dx*rightX+dz*rightZ)/(1.65+Math.hypot(dx,dz)),-1,1),now,false,.13);
    }
    function updateBrook(now) {
      const flow=ctx.terrain?.streamNear?.(positionX,positionZ);
      if(!flow||flow.distance>30){
        for(const b of brookBeds) if(b?.last>0){
          b.last=0;move(b.level.gain,0,now,false,.22);
        }
        return;
      }
      const make=(key,i)=>{
        const buffer=sample(key);
        if(!buffer) return null;
        const level=ac.createGain();level.gain.value=0;
        const p=position(level,0);
        const filter=ac.createBiquadFilter?.();
        const source=ac.createBufferSource();
        if(filter){
          filter.type='lowpass';filter.frequency.value=2160;filter.Q.value=.3;
          source.connect(filter);filter.connect(level);
        } else source.connect(level);
        source.buffer=buffer;source.loop=true;
        source.start(now,buffer.duration*(i?.46:.18));
        return {source,filter,p,level,last:0,at:null};
      };
      for(let i=0;i<2;i++){
        const b=brookBeds[i]||(brookBeds[i]=make(i?'brookStones':'brookFlow',i));
        if(!b)continue;
        const drift=i?4.7:-2.3;
        const at=ctx.terrain.streamAt(flow.z+drift)||flow;
        const dx=at.x-positionX, dz=at.z-positionZ;
        const d=Math.hypot(dx,dz,.85*(at.y-positionY));
        const grad=clamp((at.grade-.022)/.24);
        const reach=(1.-smooth((d-5.0)/24.))/(1.+(d/(i?6.8:8.7))**1.68);
        const amount=reach*(i?.19+.17*grad:.41-.14*grad)*(.76+.24*at.gate);
        b.at=at;b.last=amount;
        move(b.level.gain,amount,now,false,.052);
        if(b.filter)move(b.filter.frequency,(i?5320:2680)/(1+.073*d),now,false,.14);
        panBrook(b,now);
      }
    }
    function updateBeds(now, t, speed) {
      const x = positionX, z = positionZ, gust = gustAt(x,z,t);
      const pace = smooth(speed / 4.3);
      const low=ctx.player && ctx.player.crouching;
      const gustPan = -.106 * (rightX + .34 * rightZ);
      const focus=leafFocus/(Math.hypot(leafX,leafZ)+.05);
      const leafPan=focus*(leafX*rightX+leafZ*rightZ);
      const shelter=clamp(-focus*(leafX+.34*leafZ))*canopy;
      const air=(.034+.036*gust)*(1-.25*canopy-.105*shelter)*(low ? .85 : 1);
      const crownWind=canopy>.001 ? gustAt(x+leafX,z+leafZ,t-.22) : 0;
      // The far colonies swell and subside together over a second or so,
      // but individual teeth still move independently inside each ear.
      if(now>=nextSwarm) {
        swell=chorus.range(.47,1.56);
        nextSwarm=now+chorus.range(.41,1.32);
      }
      for (const b of beds) {
        // Every cluster turns at a slightly different pace. A very small,
        // smooth time drift prevents a repeated gust or insect phrase from
        // ever lining up at fixed intervals when the listener stands still.
        if(now>=b.bend) {
          const rate=b.rate*(1+drift.range(-b.span,b.span));
          b.source.playbackRate.setTargetAtTime(rate,now,drift.range(.42,1.03));
          b.bend=now+drift.range(.89,3.36);
        }
        let v=air,pan=gustPan,slew=.41,spread=b.balance;
        // A gust reaches one side before the other, and a crown can still
        // be moving once the grass by the listener's feet has settled.
        if (b.type === 'haze') {
          const field = .59 + .25 * Math.sin(.294*t + b.side + x*.077 + z*.142)
                     + .16 * Math.sin(.516*t - b.side*.93 + z*.38 - x*.027)
                     + .25 * Math.sin(.438*t + z*.237 + x*.097);
          v=(.018+.056*field)*swell*(1-.73*woods-.09*canopy)*(low ? 1.091 : 1);
          pan = -.032*b.side; slew = .139;
        }
        if (b.type === 'blades') {
          const g = mix(gust,gustAt(x+1.6*rightX*b.side,z+1.6*rightZ*b.side,t),.64);
          v = (.009 + .027*g*g + .019*pace) * (1-.76*woods)*(1-.16*shelter)*(low ? 1.24 : 1);
          pan = gustPan*.68; slew = .12;
        }
        if (b.type === 'crown') {
          const radius=leafSpan*(1-.52*leafFocus)*b.side;
          const flank=canopy>.001 ? gustAt(x+leafX+radius*rightX,z+leafZ+radius*rightZ,t-.22) : 0;
          const g=mix(flank,crownWind,.77*leafFocus);
          v=(.009+.028*g+.051*g*g)*canopy;
          // Pan quickly with the head while wind pressure settles slowly.
          pan=leafPan*.96; spread*=1-.61*leafFocus; slew=.29;
        }
        const cover=726+1974*(1-canopy)**2;
        if(b.shade && (b.cutoff===undefined || Math.abs(cover-b.cutoff)>1)) {
          b.shade.frequency.setTargetAtTime(cover,now,.28);
          b.cutoff=cover;
        }
        if(b.lastGain===undefined || Math.abs(v-b.lastGain)>.000025) {
          b.level.gain.setTargetAtTime(v,now,slew);
          b.lastGain=v;
        }
        panBed(b,pan+b.side*spread,now);
      }
      // Fixed emitters need no extra automation while the listener is still.
      const moved=!ear || Math.abs(positionX-ear.x)+Math.abs(positionY-ear.y)+Math.abs(positionZ-ear.z)>.002 ||
        Math.abs(rightX-ear.rightX)+Math.abs(rightZ-ear.rightZ)+Math.abs(sinPitch-ear.pitch)+Math.abs(cosPitch-ear.cosPitch)>.0008;
      if(moved) {
        if(!ear) ear={};
        ear.x=positionX; ear.y=positionY; ear.z=positionZ;
        ear.rightX=rightX; ear.rightZ=rightZ; ear.pitch=sinPitch; ear.cosPitch=cosPitch;
      }
      for(const v of voices) {
        if(now>v.start+v.length+.2) stopVoice(v);
        else if(!v.local && (moved || v.flyX || v.flyZ || Math.abs(v.lastRate-v.rate)>.000001)) locate(v,now,false);
      }
    }
    function halt(source) {
      // Some old Web Audio implementations reject stop on an already
      // closed device. The owner must still disconnect the rest of the graph.
      try { source.stop(); } catch (_) {}
    }
    function stopDragon() {
      if(!dragon) return;
      halt(dragon.source); dragon.source.disconnect(); dragon.level.disconnect();
      releaseDirection(dragon.pan);
      dragon=null;
    }
    function flight(now) {
      const d = ctx.dragonfly;
      const dx = d && d.active ? d.x-positionX : Infinity;
      const dz = d && d.active ? d.z-positionZ : Infinity;
      const dy = d && d.active ? d.y-positionY : Infinity;
      const distance = Math.hypot(dx,dy,dz);
      if (!(distance<3.6)) {
        if (!dragon) return;
        // Even after a long render stall, fade from the last audible
        // level before releasing the loop. Never cut a wing stroke short.
        if(!dragon.release) {
          dragon.level.gain.setTargetAtTime(0,now,.022);
          dragon.release=now+.21;
        } else if(now>=dragon.release) stopDragon();
        return;
      }
      const first=!dragon;
      if (!dragon) {
        const wing=sample('dragonfly');
        if(!wing) return;
        const source=ac.createBufferSource(), level=ac.createGain(), pan=directional(level);
        level.gain.value=0;
        source.buffer=wing;
        source.loop=true; source.connect(level);
        source.start(now,now%wing.duration);
        dragon={source,level,pan,last:now,distance};
      }
      const radial=now>dragon.last && now<dragon.last+.26 ?
        clamp((distance-dragon.distance)/(now-dragon.last),-8,8) : 0;
      dragon.release=0; dragon.last=now; dragon.distance=distance;
      const speed = clamp((Number.isFinite(d.speed) ? d.speed : 1.8)/6);
      const volume = (.068+.057*speed)*1.25 * smooth((3.6-distance)/1.8) / (1+(distance/.91)**2);
      dragon.level.gain.setTargetAtTime(volume,now,.022);
      dragon.source.playbackRate.setTargetAtTime((.959+.1*speed)*343/(343+radial),now,.093);
      steer(dragon.pan,dx,dy,dz,distance,now,first);
    }

    // Callers occupy fixed patches of the field. A given patch has a stable
    // voice and pitch; the listener can walk past it or interrupt a phrase.
    const habitatSeed = derive(seed,'habitat');
    let caller,quietPatch;
    // A caller can also hear a walker *between* its short phrases. Keep
    // only a few seconds of footprints, not an ever-growing map of the
    // meadow. Turning the camera or teleporting never draws a disturbance.
    const trail=new Float64Array(32*4);
    let trailHead=0,trailLength=0,trailX=NaN,trailZ=NaN,trailTime=-Infinity;
    function clearTrail() { trailHead=trailLength=0; trailX=trailZ=NaN; trailTime=-Infinity; }
    function footTrail(now,x,z,speed,crouch) {
      if(speed<.16 || (now-trailTime<1.2 && (x-trailX)**2+(z-trailZ)**2<.83*.83)) return;
      trailTime=now;
      const p=trailHead*4, haste=smooth((speed-.65)/3.7);
      const radius=crouch ? .79 : 1.35+.79*haste;
      trail[p]=trailX=x; trail[p+1]=trailZ=z;
      trail[p+2]=radius*radius;trail[p+3]=now+(crouch?3.2:4.7+1.4*haste);
      trailHead=(trailHead+1)&31;trailLength=Math.min(32,trailLength+1);
    }
    function disturbed(x,z,now) {
      for(let p=0,end=trailLength*4;p<end;p+=4) {
        if(trail[p+3]>now && (x-trail[p])**2+(z-trail[p+1])**2<trail[p+2]) return true;
      }
      return false;
    }
    function findCaller(now) {
      const scale=9.8, cx=Math.floor(positionX/scale), cz=Math.floor(positionZ/scale);
      let best, weight=0;
      for(let x=cx-1; x<=cx+1; ++x) for(let z=cz-1;z<=cz+1;++z) {
        const local=rng((Math.imul(x,73856093)^Math.imul(z,19349663)^habitatSeed)||81);
        const px=(x+.09+.82*local())*scale, pz=(z+.09+.82*local())*scale;
        const distance=Math.hypot(px-positionX,pz-positionZ);
        if(distance<2.1||distance>14.3||disturbed(px,pz,now)) continue;
        if(quietPatch && now<quietPatch.until && px===quietPatch.x && pz===quietPatch.z) continue;
        const w=smooth((15-distance)/8.6)*(1-.79*smooth(forestAt(px,pz)));
        if(insects() * (weight+=w) < w) {
          best={x:px,z:pz,kind:local()<.58?0:2, timbre:Math.floor(local()*4),
            pitch:.91+.176*local(), level:.052+.041*local(), repeats:1+Math.floor(insects()*3)};
        }
      }
      return best;
    }
    let lastFauna=-Infinity;
    function fauna(now,t,speed) {
      // Sound keeps time while the GPU is busy. A blocked frame is not
      // a cue for a bird, bee, grasshopper and branch to start in unison.
      // Drop missed one-shots; let overdue layers re-enter separately.
      if(lastFauna>-Infinity && now-lastFauna>.81) {
        if(nextBrush<=now) nextBrush=now+rustles.range(.046,.22);
        if(nextChirp<=now) nextChirp=now+insects.range(.29,.83);
        if(nextBird<=now) nextBird=now+birds.range(.91,2.02);
        if(nextSong<=now) nextSong=now+insects.range(2.07,3.37);
        if(nextWing<=now) nextWing=now+wings.range(3.43,6.17);
      }
      lastFauna=now;
      const disturbance = smooth(speed/4.5);
      if (now >= nextChirp) {
        const d=caller && Math.hypot(caller.x-positionX,caller.z-positionZ);
        if (!caller || caller.repeats<1 || d>14 || d<2+.7*disturbance ||
            disturbed(caller.x,caller.z,now)) caller=findCaller(now);
        if (caller && (woods<.65 || insects()<.28)) {
          const b=sample(caller.kind===0 ? 'chirp' : 'scrape',caller.timbre);
          const vol=caller.level*(1-.78*woods)*(1-.18*disturbance);
          play(b,caller.pitch*insects.range(.986,1.016),vol,{x:caller.x,z:caller.z,reach:7.6,shy:true});
          caller.repeats--;
        }
        nextChirp=now + insects.range(3.81,6.85)*(1+.29*woods);
      }
      if (now >= nextSong) {
        const angle=insects()*TAU,d=insects.range(7.7,14);
        const b=sample('tremolo',Math.floor(insects()*3));
        play(b,insects.range(.911,1.142),insects.range(.017,.036)*(1-.67*woods),{
          x:positionX+Math.cos(angle)*d,z:positionZ+Math.sin(angle)*d,reach:10.7
        });
        nextSong=now+insects.range(4.4,8.4)*(1+.35*woods);
      }
      if (now >= nextBrush) {
        const high=canopy>.2 && rustles()<canopy+.09, angle=rustles()*TAU;
        const d=high ? rustles.range(1.7,6.1) : rustles.range(.42,2.4);
        const at=high && branch() || {
          x:positionX+d*Math.cos(angle),z:positionZ+d*Math.sin(angle),height:high?3.5:-.91
        };
        const wind=gustAt(at.x,at.z,t);
        const turn=high ? Math.abs(wind-gustAt(at.x,at.z,t-.31)) : 0;
        const power=clamp(wind+.54*turn);
        const vol=high ? canopy*(.009+.048*power**1.5) : (1-.74*woods)*(.004+.014*power+.052*disturbance);
        const b=sample(high ? 'leaf' : 'brush',Math.floor(rustles()*4));
        at.reach=high?6.7:1.75;
        const tilt=high ? 1.1-.18*(at.size===undefined ? .43 : at.size) : 1;
        play(b,tilt*rustles.range(.83,1.128),vol,at);
        nextBrush=now+rustles.range(.72,2.44)*(1.23-.49*power-.28*disturbance-.21*canopy);
      }
      if (now >= nextWing) {
        if (!ctx.dragonfly || !ctx.dragonfly.active) {
          const flutter=!ctx.dragonfly && wings()<.55, direction=wings()<.5?1:-1;
          const b=sample(flutter ? 'flutter' : 'bee',Math.floor(wings()*2));
          // A bee searches from flower to flower; not every crossing is
          // from one ear straight to the other. It stays in world space.
          const yaw=wings.range(-.92,.92), c=Math.cos(yaw), s=Math.sin(yaw);
          const alongX=rightX*c+rightZ*s, alongZ=rightZ*c-rightX*s;
          const margin=wings.range(.88,1.96)*(wings()<.76 ? 1 : -1);
          const span=wings.range(4.9,7.36)*direction, turn=wings.range(-.37,.37);
          play(b,wings.range(.91,1.12),flutter ? .099 : .033,{
            x:positionX+alongZ*margin, z:positionZ-alongX*margin,
            flyX:alongX*span+.24, flyZ:alongZ*span+.08,
            path:{x:alongZ*turn,z:-alongX*turn,y:wings.range(-.64,.64),phase:wings()*TAU},
            reach:1.49,height:wings.range(-.83,.08)
          });
        }
        nextWing=now+wings.range(14,39)*(1+.72*woods);
      }
      if (now >= nextBird) {
        const at=perch();
        const b=sample('bird',Math.floor(birds()*4));
        play(b,birds.range(.99,1.31),birds.range(.012,.021),at);
        nextBird=now+birds.range(9,24)*(1-.36*canopy);
      }
    }
    function update(dt, t) {
      lastClock=t;
      if (!ac || !awake || !visible()) return;
      if(ac.state==='closed') { teardown();return; }
      const now = ac.currentTime, player = ctx.player || {}, camera = ctx.camera || defaultCamera;
      const p = camera.position || defaultCamera.position;
      if(!Number.isFinite(p.x) || !Number.isFinite(p.z)) return;
      const moved=Math.hypot(p.x-prevX,p.z-prevZ);
      const jumped=moved>3 || (!Number.isFinite(moved) && lastMix>-Infinity &&
        Math.hypot(p.x-positionX,p.z-positionZ)>3);
      positionX=p.x; positionZ=p.z; positionY=Number.isFinite(p.y) ? p.y : 1.62;
      prevX=positionX; prevZ=positionZ;
      const walking = dt>0 && dt < .33 && moved > .00001 && moved < .22 + 12*dt && player.grounded !== false;
      if (walking) measuredSpeed += (clamp(moved/dt,0,10)-measuredSpeed) * (1-Math.exp(-dt*13));
      else measuredSpeed=0;
      const speed = player.grounded === false ? 0 : Number.isFinite(player.speed) ? Math.abs(player.speed) : measuredSpeed;
      if(jumped) {
        // View shortcuts can skip the pause UI. An already scheduled heel
        // contact belongs to the old part of the meadow, not the new view.
        for(const v of voices) {
          if(v.local) v.level.gain.setTargetAtTime(0,now,.012);
          else v.lastTime=-Infinity;
        }
        nextZone=nextBed=nextFlight=now; caller=quietPatch=null;
        measuredSpeed=0; lastStep=-100; clearTrail();
      }
      if(walking) footTrail(now,positionX,positionZ,speed,player.crouching);
      if(now>=nextZone) {
        const list=world.MeadowTreePositions||null;
        if(now>=refreshZone || list!==trees || (list && list.length!==treeCount) ||
            Math.abs(positionX-lastZoneX)+Math.abs(positionZ-lastZoneZ)>.13) {
          proximity(positionX,positionZ);
          refreshZone=now+1.23;
        }
        nextZone=now+.172;
      }
      if (now >= nextBed) {
        readFacing(camera,now);
        advanceZone(now);
        updateBeds(now, Number.isFinite(t) ? t : now,speed);
        updateBrook(now);
        fauna(now,Number.isFinite(t) ? t : now,speed);
        nextBed=now+.042;
      } else if(look && camera.getWorldDirection) turnImage(camera,now);
      // A nearby flier can cross the listener much faster than the wind
      // changes. Follow it more closely without rebuilding the other beds.
      if(now>=nextFlight && (dragon || (ctx.dragonfly && ctx.dragonfly.active))) {
        flight(now);
        nextFlight=now+.021;
      }
      if(walking && speed>.045 && samples.grassStep0) {
        const cadence=player.crouching ? 1.41 : player.running ?
          2.51+.86*smooth((speed-1.6)/4.3) : 1.38+.86*clamp((speed-.35)/2.18);
        const stride=player.stride>0 ? player.stride : clamp(speed/cadence,.43,2.15);
        const phase=player.stepPhase;
        const pace=player.crouching ? .86 : 1+.155*smooth((speed-2.25)/3);
        let due=false, impact=0;
        if(Number.isFinite(phase)) {
          // Camera and foot share a phase. The shoe parts the grass before
          // weight reaches the ground, so anticipate the next integer rather
          // than firing the start of the sample at the bottom of the bob.
          const hz=clamp(speed/stride,.1,4.7);
          const contact=Math.floor(phase+hz*(.113/pace+Math.min(dt,.033)));
          if(!Number.isFinite(lastPhase) || phase<lastPhase-.05 || phase>lastPhase+1.5) {
            lastContact=Math.floor(phase);
          }
          if(contact>lastContact) {
            due=true; impact=(contact-phase)/hz;
            lastContact=contact;
          }
          lastPhase=phase;
        } else {
          // A controller with no head motion can still drive sound by distance.
          stepPhase+=moved/stride;
          due=stepPhase>=nextStep;
        }
        if(due && now-lastStep>.193) {
          // A foot on compacted woodland ground should not brush full grass.
          const soil=ctx.terrain,x=positionX+.12*leftFoot*rightX,z=positionZ+.12*leftFoot*rightZ;
          const worn=typeof soil?.pathCore==='function' ? smooth((soil.pathCore(x,z)-.22)/.53) : 0;
          const dry=gait()<mix(smooth((canopy-.3)/.45)*(.135+.54*woods),.92,worn);
          const variant=(lastVariation+1+Math.floor(gait()*5))%6;
          const material=dry && samples.litter0 ? 'litter' : 'grassStep';
          const b=sample(material,variant);
          const vol=(.04+.035*clamp(speed/5.5))*(player.crouching ? .49 : 1)*(1-.11*canopy);
          const rate=gait.range(.927,1.09)*pace;
          const actual=b===samples[material+variant] ? variant : 0;
          const heel=heelTime(rng(derive(seed,material,actual)))+.0155;
          const delay=clamp(impact-heel/rate,.006,.079);
          // Reuse the continuous grass/soil masks for the foot in contact.
          const bare=typeof soil?.bare==='function' ? smooth(((+soil.bare(x,z)||0)-.12)/.68) : 0;
          let softSoil=.81*Math.max(bare,.87*worn);
          if((bare>.025 || material==='litter') && typeof soil?.humidity==='function') {
            const damp=smooth(((+soil.humidity(x,z)||0)-.45)/.45);
            softSoil+=damp*(material==='litter' ? .48-.30*bare : .19*bare);
          }
          play(b, rate, vol*gait.range(.89,1.063), {local:true,panFixed:leftFoot*.138,delay,softSoil});
          leftFoot=-leftFoot; lastStep=now; lastVariation=variant;
          stepPhase=clamp(stepPhase-nextStep,0,.24);
          nextStep=gait.range(.947,1.053);
        }
      } else {
        lastPhase=NaN;
        if(now-lastStep>.53 || !Number.isFinite(moved) || moved>1.5) {
          stepPhase=0; nextStep=.48;
        }
      }
    }

    function vegetationRustle(strength,kind,_t,anchor){
      // Physics applies this once per actual brush/bend, not per animation
      // frame. A short global refractory window avoids overlapping thickets
      // sounding like a loop when three canes touch one shoulder together.
      if(!ac||ac.state!=='running'||!awake||!visible()||!Number.isFinite(strength))return false;
      const force=clamp(strength),now=ac.currentTime;
      if(force<.09 || now-lastVegetation<(kind==='tree'?.18:.145) || voices.size>=11)return false;
      const woody=kind==='tree'||kind==='branch';
      const roll=vegetationNoise(),type=woody?'branchStroke':'shrubStroke';
      const sound=sample(type,Math.floor(roll*3))||sample(woody?'leaf':'brush',Math.floor(roll*4));
      if(!sound)return false;
      let x=anchor?.x,z=anchor?.z;
      if(!Number.isFinite(x+z)){x=positionX+.42*rightZ;z=positionZ-.42*rightX;}
      const ground=ctx.terrain?.height?.(x,z);
      const base=Number.isFinite(ground)?ground:positionY-1.62;
      const bottom=Number.isFinite(anchor?.yMin)?anchor.yMin:base+.20;
      const top=Number.isFinite(anchor?.yMax)?Math.max(bottom,anchor.yMax):base+1.91;
      const y=clamp(positionY-(woody?.12:.41),bottom,top);
      const vol=(woody?.067:.056)*force**.72*vegetationNoise.range(.91,1.11);
      const rate=(woody?.89:.96)+.198*force+vegetationNoise.range(-.061,.061);
      play(sound,rate,vol,{x,z,height:y-base-1.62,reach:woody?2.45:1.75,delay:.007});
      lastVegetation=now;return true;
    }
    function stopTransientSounds() {
      for(const v of voices) { halt(v.src); stopVoice(v); }
      stopDragon();
      caller=quietPatch=null;clearTrail();
      lastStep=-100; lastPhase=NaN; stepPhase=0; nextStep=.48;lastVegetation=-Infinity;
    }
    // A tab or a decoded panorama can become visible in the gap between
    // requesting a suspension and the audio thread completing it. Reconcile
    // that late reply with the latest intent, never a stale visibility flag.
    async function transport(session,on) {
      if(on) await session.resume();
      else await session.suspend();
      if(!disposed && session===ac && !suspendTimer && on!==visible()) return sync();
    }
    function sync() {
      if(!ac || disposed || !hasStarted) return;
      if(ac.state==='closed') { teardown();return; }
      clearTimeout(suspendTimer);
      suspendTimer=0;
      const now=ac.currentTime, on=visible();
      if(on!==awake) {
        const level=master.gain;
        if(level.cancelAndHoldAtTime) level.cancelAndHoldAtTime(now);
        else {
          const previous=level.value;
          level.cancelScheduledValues(now);
          level.setValueAtTime(previous,now);
        }
        awake=on;
        if(on) {
          prevX=prevZ=lastPhase=NaN; nextZone=nextBed=now;
          level.setTargetAtTime(1.48,now,.19);
          update(0,lastClock);
        } else level.linearRampToValueAtTime(0,now+.062);
      }
      if(on) {
        if(ac.state!=='running') return transport(ac,true);
      } else {
        const session=ac;
        suspendTimer=setTimeout(()=>{
          suspendTimer=0;
          if(disposed || visible() || ac!==session) return;
          // The old footfall/wing pass must not resume in a different view.
          stopTransientSounds();
          if(ac.state==='running') transport(session,false).catch(()=>{});
        },110);
      }
    }
    function applyState() {
      if(documentHidden || muted || !volume) cancelWork();
      else enqueue();
      Promise.resolve(sync()).catch(()=>{});
    }
    function visibility() {
      documentHidden=document.hidden;
      applyState();
    }
    async function start() {
      if(disposed) return false;
      const Constructor=world.AudioContext || world.webkitAudioContext;
      if(!Constructor) return false;
      try {
        // A device can disappear while the page is in the background. A
        // closed native context cannot resume: rebuild only on this gesture.
        if(ac?.state==='closed') teardown();
        if(!ac) {
          try { ac=new Constructor({latencyHint:'interactive'}); } catch (_) { ac=new Constructor(); }
        }
        // Unlock in the click itself, even if the scene is still loading
        // and paused. The master stays at zero until it is safe to fade in.
        const session=ac;
        if((!hasStarted || visible()) && ac.state!=='running') await ac.resume();
        if(disposed || ac!==session) return false;
        if(!hasStarted) {
          if(!tasks.length && !Object.keys(raw).length) plan();
          try { prepare(); } catch (_) { teardown(); return false; }
          if(typeof document!=='undefined') {
            documentHidden=document.hidden;
            document.addEventListener('visibilitychange',visibility);
          }
          hasStarted=true; enqueue();
        }
        await sync();
        return !disposed && ac===session && (!visible() || ac.state==='running');
      } catch (_) { return false; }
    }
    function setMuted(v) {
      if(muted===!!v) return;
      muted=!!v; applyState();
    }
    function setVolume(value) {
      if(disposed || !Number.isFinite(value)) return;
      const previous=volume;
      volume=clamp(value);
      if(sceneBus) sceneBus.gain.setTargetAtTime(volume,ac.currentTime,.018);
      if((volume===0)!==(previous===0)) applyState();
    }
    function setPaused(v) {
      if(paused===!!v) return;
      paused=!!v; applyState();
    }
    function teardown() {
      cancelWork();
      tasks.length=0;
      for(const key of Object.keys(raw)) delete raw[key];
      clearTimeout(suspendTimer);suspendTimer=0;
      if(hasStarted && typeof document!=='undefined') document.removeEventListener('visibilitychange',visibility);
      stopTransientSounds();
      for(const p of directions.keys()) {
        p.input.disconnect();
        for(const ear of p.ears) {
          ear.low.disconnect(); ear.high.disconnect(); ear.delay.disconnect(); ear.level.disconnect();
        }
        p.merger.disconnect();
      }
      directions.clear();
      for(const p of stereoDirections.keys()) p.disconnect();
      stereoDirections.clear();
      for(const p of footSides) p?.disconnect();
      footSides.fill(null);
      for(const b of beds) {
        halt(b.source); b.source.disconnect(); b.level.disconnect();
        if(b.p) b.p.disconnect();
        if(b.shade) b.shade.disconnect();
      }
      for(const b of brookBeds) if(b) {
        halt(b.source);b.source.disconnect();b.level.disconnect();
        b.p?.disconnect();b.filter?.disconnect();
      }
      brookBeds.length=0;
      beds.length=nearby.length=weights.length=cursor=treeCount=0; cells=links=trees=null;
      for(const tag of Object.keys(samples)) delete samples[tag];
      for(const node of [eventBus,reflection,sceneBus,master]) if(node) node.disconnect();
      if(ac && ac.state!=='closed') ac.close().catch(()=>{});
      ac=eventBus=reflection=sceneBus=master=null;
      hasStarted=awake=false;
      // A replacement context starts its clock at zero. Never interpolate
      // backwards from the last woodland or re-use its camera orientation.
      lastFauna=lastMix=poseAt=-Infinity;ear=null;
      prevX=prevZ=lastZoneX=lastZoneZ=NaN;
      nextBed=nextZone=nextFlight=nextSwarm=0;swell=1;
      canopy=woods=leafX=leafZ=leafFocus=measuredSpeed=0;leafSpan=4.8;
      if(!disposed) plan();
    }
    function dispose() {
      if(disposed) return;
      disposed=true; teardown();
    }
    if(world.AudioContext || world.webkitAudioContext) { plan(); enqueue(); }
    return {start,setMuted,setVolume,setPaused,update,vegetationRustle,dispose};
  }
  world.MeadowAudio={build};
})(window);
