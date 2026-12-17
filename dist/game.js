/*
 * Летнее поле — first-person walk, camera, light transport and UI.
 * Distances are in metres, time in seconds, angles in radians unless marked.
 * No server, third-party runtime requests, cookies or tracking.
 */
(function (root) {
  'use strict';
  const T = root.THREE;
  const PI = Math.PI;
  const TAU = 2 * PI;
  const DEG = PI / 180;
  const ZERO = Object.freeze({forward: 0, right: 0, lookX: 0, lookY: 0, run: false, crouch: false, focus: false});
  const bounds = Object.freeze({west: -230, east: 230, north: -400, south: 120});
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = (lo, hi, x) => {
    const t = clamp((x - lo) / (hi - lo), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const follow = (x, y, speed, dt) => mix(x, y, 1 - Math.exp(-speed * dt));
  const viewPresets = Object.freeze([
    {name: 'Склон',       x: 0,    z: 25,   yaw: 0,      pitch: .044, fov: 58},
    {name: 'Под ветвями', x: 86.5, z: 1.2,  yaw: .732,   pitch: .328,  fov: 58},
    {name: 'Панорама',    x: 0,    z: 25,   yaw: -.270,  pitch: -.0066, fov: 57.6, tilt: .012},
    {name: 'Опушка',      x: -3,   z: -101, yaw: 0,      pitch: .21,  fov: 42},
    {name: 'Ручей',       x: -91, z: -88, yaw: .04, pitch: -.42, fov: 45},
    {name: 'Цветущая опушка', x: -34, z: -76, yaw: -.255, pitch: -.17, fov: 56},
    {name: 'Ежевика', x: -33.3, z: -77.95, yaw: -0.19883, pitch: -0.684464, fov: 42},
    {name: 'Лесные тропы', x: 92.08, z: -4.43, yaw: -0.44, pitch: -0.31, fov: 57}
  ]);
  const sunVector = [-.44, .69, -.57];

  // The collision grid contains trunk cylinders only. Optical shadows and
  // near-sun occlusion also need broad crowns outside the walkable area.
  // Both consult this read-only index of the actual forest layout.
  const crownWindows = new WeakMap();
  function anyCrown(trees,p,r,predicate) {
    if(trees.length<128) return trees.some(predicate);
    let grid=crownWindows.get(trees);
    if(!grid||grid.count!==trees.length) {
      const bins=new Map();
      for(const tree of trees) {
        const key=Math.floor(tree.x/24)+Math.floor(tree.z/24)*65536;
        const row=bins.get(key);
        if(row)row.push(tree);else bins.set(key,[tree]);
      }
      grid={count:trees.length,bins};crownWindows.set(trees,grid);
    }
    const a=Math.floor((p.x-r)/24),b=Math.floor((p.x+r)/24);
    const c=Math.floor((p.z-r)/24),d=Math.floor((p.z+r)/24);
    // Search from the viewer outward: in dense forest a nearby crown will
    // often answer the query before a more distant cell is touched.
    const cx=Math.floor(p.x/24),cz=Math.floor(p.z/24);
    const home=grid.bins.get(cx+cz*65536);
    if(home?.some(predicate))return true;
    for(let j=c;j<=d;j++)for(let i=a;i<=b;i++) {
      if(i===cx&&j===cz)continue;
      if(grid.bins.get(i+j*65536)?.some(predicate))return true;
    }
    return false;
  }

  /** Fast horizontal disc lookup for a walking body against tree trunks.
   * Trunk radius deliberately excludes low branches and crowns. */
  class Trunks {
    constructor(trees) {
      this.cells = new Map();
      for (const tree of trees || []) {
        const {x, z} = tree;
        if (!Number.isFinite(x) || !Number.isFinite(z) ||
            x < bounds.west - 4 || x > bounds.east + 4 || z < bounds.north - 4 || z > bounds.south + 4) continue;
        const radius = clamp(Number(tree.trunk) || .17, .035, 2.2) + .21;
        const disc = {x, z, radius};
        // A cell stores all cylinders that intrude into it, even at its edges.
        for (let cx = Math.floor((x-radius)/4); cx <= Math.floor((x+radius)/4); cx++) {
          for (let cz = Math.floor((z-radius)/4); cz <= Math.floor((z+radius)/4); cz++) {
            const key = cx + cz * 1024;
            if (!this.cells.has(key)) this.cells.set(key, []);
            this.cells.get(key).push(disc);
          }
        }
      }
    }
    nearby(x, z, r, out) {
      if (!this.cells.size) return;
      const a=Math.floor((x-r)/4),b=Math.floor((x+r)/4);
      const c=Math.floor((z-r)/4),d=Math.floor((z+r)/4);
      for (let j=c;j<=d;j++) for(let i=a;i<=b;i++) {
        const list=this.cells.get(i+j*1024);
        if (list) for (const disc of list) if (!out.includes(disc)) out.push(disc);
      }
    }
  }

  const STILL_BEND=Object.freeze({x:0,z:0});
  const BODY_RADIUS=.21, CONTACT_REACH=3.25, MAX_CONTACTS=24;

  // First inward crossing of a disc by a segment. A style/view change can
  // start inside wood; let motion out, but don't snap the walker to the rim.
  function discEntry(x,z,dx,dz,wood) {
    const ox=x-wood.x, oz=z-wood.z;
    const c=ox*ox+oz*oz-wood.radius*wood.radius;
    const b=ox*dx+oz*dz;
    if(b>=-1e-14) return Infinity;
    if(c<=0) return 0;
    const a=dx*dx+dz*dz;
    const d=b*b-a*c;
    return d>0 ? c/(-b+Math.sqrt(d)) : Infinity;
  }

  // Clip against real wood, then consume the tangential part of the original
  // step. Sweeping the whole segment works even for thin stems on slow GPUs.
  function clipWood(rig,x,z,wood) {
    let dx=rig.x-x, dz=rig.z-z;
    for(let i=0;i<5 && dx*dx+dz*dz>1e-16;i++) {
      let first=1, hit=null;
      for(const disc of wood) {
        const t=discEntry(x,z,dx,dz,disc);
        if(t>=first) continue;
        const a=disc.anchor;
        if(a) {
          const ground=rig.terrain.height(x+dx*t,z+dz*t);
          if(!bodyTouchesHeight(a,ground,rig.eye)) continue;
        }
        first=t;hit=disc;
      }
      if(!hit) { x+=dx;z+=dz;break; }
      const hx=x+dx*first-hit.x, hz=z+dz*first-hit.z;
      const inv=1/Math.hypot(hx,hz), nx=hx*inv, nz=hz*inv;
      const safe=Math.max(0,first-.000025/Math.hypot(dx,dz));
      x+=dx*safe;z+=dz*safe;
      dx*=1-first;dz*=1-first;
      const inward=Math.min(0,nx*dx+nz*dz);
      dx-=nx*inward;dz-=nz*inward;
      const vn=Math.min(0,nx*rig.vx+nz*rig.vz);
      rig.vx-=nx*vn;rig.vz-=nz*vn;
    }
    rig.x=x;rig.z=z;
  }

  function bodyTouchesHeight(a,ground,eye) {
    return !(ground+.16>(a.yMax??Infinity) || ground+eye+.19<(a.yMin??-Infinity));
  }

  /** Shared low-limb and shrub response. Drawers never drive motion: they
   * register stable nearby world anchors and read bounded tip displacement. */
  class VegetationContact {
    constructor() {
      this.providers=new Set();
      this.candidates=[];
      this.query=[];
      this.wood=[];
      this.active=new Map();
      this.audio=null;
      this.reset();
    }
    addProvider(kind,nearby) {
      const provider={kind,nearby};
      this.providers.add(provider);
      this.queryX=Infinity;
      return () => {
        this.providers.delete(provider);
        for(const [id,s] of this.active) if(s.provider===provider) this.active.delete(id);
        this.candidates.length=0;
        this.queryX=Infinity;
      };
    }
    reset() {
      this.active.clear();
      this.candidates.length=this.query.length=this.wood.length=0;
      this.queryX=this.queryZ=Infinity;
      this.nextRustle=-Infinity;
    }
    clear() { this.reset();this.providers.clear(); }
    bend(id) { return this.active.get(id)||STILL_BEND; }
    *activeBends(kind) {
      for(const bend of this.active.values()) {
        if(!kind||bend.provider.kind===kind) yield {anchor:bend.anchor,bend};
      }
    }
    nearby(x,z,half) {
      const near=this.candidates;
      // Cache broad-phase queries over several small substeps, not a full scan
      // of the forest every frame. For unusually long sweeps expand the query.
      if(Math.hypot(x-this.queryX,z-this.queryZ)+half>.72) {
        this.queryX=x;this.queryZ=z;
        near.length=0;
        for(const provider of this.providers) {
          this.query.length=0;
          provider.nearby(x,z,CONTACT_REACH+half,this.query);
          for(const anchor of this.query) {
            if(anchor?.id==null||!Number.isFinite(anchor.x)||!Number.isFinite(anchor.z)) continue;
            const radius=clamp(anchor.radius||0,0,1.9);
            const solid=anchor.solidRadius>0 ? clamp(anchor.solidRadius,.008,2.2)+BODY_RADIUS : 0;
            if(!radius&&!solid) continue;
            near.push({anchor,provider,radius:radius?radius+BODY_RADIUS:0,
              disc:solid?{x:anchor.x,z:anchor.z,radius:solid,anchor}:null});
          }
        }
      }
      return near;
    }
    step(dt,rig,x,z,now) {
      const dx=rig.x-x, dz=rig.z-z, move=Math.hypot(dx,dz);
      for(const s of this.active.values()) { s.tx=s.tz=0;s.touch=0; }
      if(move>.000001) {
        const ground0=rig.ground, eye=rig.eye;
        const nearby=this.providers.size ? this.nearby(x+dx*.5,z+dz*.5,move*.5) : this.candidates;
        this.wood.length=0;
        rig.trunks.nearby(x+dx*.5,z+dz*.5,move*.5,this.wood);
        if(nearby.length) for(const entry of nearby) {
          if(!entry.disc) continue;
          const a=entry.anchor;
          if(Math.hypot(a.x-x,a.z-z)<entry.disc.radius+move) this.wood.push(entry.disc);
        }
        if(this.wood.length) clipWood(rig,x,z,this.wood);
        if(nearby.length) {
          const px=rig.x-x,pz=rig.z-z;
          const travel=Math.hypot(px,pz), speed=travel/dt;
          if(speed>.12) this.press(nearby,x,z,px,pz,travel,speed,ground0,rig.terrain.height(rig.x,rig.z),eye,now);
        }
      }
      for(const [id,s] of this.active) {
        // Solve the damped harmonic oscillator analytically. A spring can't
        // explode or build up drift with uneven frame times. Leaves overshoot
        // a little on release before settling back exactly at the root pose.
        // Follow a passing body quickly; release more slowly so the first
        // returning swing is visible after the player has cleared the branch.
        const rate=s.rate*(s.touch?1.03+.46*s.attack:.74);
        const a=rate*(s.touch?.49:s.tree?.35:.38), k=rate*rate;
        const w=Math.sqrt(k-a*a);
        const e=Math.exp(-a*dt), c=Math.cos(w*dt), b=Math.sin(w*dt)/w;
        const dx=s.x-s.tx,dz=s.z-s.tz,vx=s.vx,vz=s.vz;
        s.x=s.tx+e*(dx*c+(vx+a*dx)*b);
        s.z=s.tz+e*(dz*c+(vz+a*dz)*b);
        s.vx=e*(vx*c-(a*vx+k*dx)*b);
        s.vz=e*(vz*c-(a*vz+k*dz)*b);
        const len=Math.hypot(s.x,s.z);
        if(len>s.limit) {
          const nx=s.x/len,nz=s.z/len;
          s.x=nx*s.limit;s.z=nz*s.limit;
          const v=Math.max(0,nx*s.vx+nz*s.vz);
          s.vx-=v*nx;s.vz-=v*nz;
        }
        if(!s.touch&&len<.00075&&Math.hypot(s.vx,s.vz)<.009) this.active.delete(id);
      }
    }
    press(near,x,z,dx,dz,len,speed,g0,g1,eye,now) {
      const fx=dx/len,fz=dz/len;
      // Direct strides push a limb farther than a glancing pass. Absolute
      // speed (not the run key) also keeps sliding and crouching consistent.
      const speedBand=clamp((speed-.1)/4.55,0,1);
      const pace=(.105+.895*Math.pow(speedBand,.63))*(.91+.09*speedBand);
      const soundPace=.085+.915*Math.pow(speedBand,.92);
      let soundState=null,soundDrive=0;
      for(const {anchor:a,provider,radius} of near) {
        if(!radius) continue;
        const rx=a.x-x,rz=a.z-z;
        const lead=rx*fx+rz*fz,t=clamp(lead/len,0,1);
        const nx=rx-dx*t,nz=rz-dz*t,d2=nx*nx+nz*nz;
        if(d2>=radius*radius || !bodyTouchesHeight(a,mix(g0,g1,t),eye)) continue;
        const dd=Math.sqrt(d2);
        const angle=clamp(lead/Math.max(.0001,Math.hypot(rx,rz)),0,1);
        const inner=ease(0,.88,1-dd/radius);
        const drive=inner*pace*(.35+.65*angle);
        if(drive<.012) continue;
        let s=this.active.get(a.id);
        if(!s) {
          if(this.active.size>=MAX_CONTACTS) continue;
          const tree=provider.kind==='tree';
          const rate=(tree?13.5:15)*(.72+.28*clamp(a.stiffness??1,.25,2.2));
          s={provider,anchor:a,x:0,z:0,vx:0,vz:0,tx:0,tz:0,touch:0,sounded:0,tree,rate,
            limit:clamp(a.maxBend??(tree?.58:.57),.02,.9)};
          this.active.set(a.id,s);
        }
        if(drive<=s.touch) continue;
        const side=.70-.41*angle, heading=.58+.24*angle;
        let ux=fx*heading+(dd>.00001?nx/dd*side:0);
        let uz=fz*heading+(dd>.00001?nz/dd*side:0);
        // A twig already pushed past the body travels with that stroke; it
        // doesn't twitch to the other side on crossing the camera axis.
        if(lead<0&&s.x*ux+s.z*uz<0) { ux=s.x;uz=s.z; }
        const scale=s.limit*drive/Math.max(.000001,Math.hypot(ux,uz));
        s.tx=ux*scale;s.tz=uz*scale;s.touch=drive;s.attack=speedBand;
        const soundContact=inner*soundPace*(.35+.65*angle);
        if(soundContact>.12) {
          // Judge the expected stroke once the body really touches. A brisk
          // direct pass shouldn't sound quieter just because its impulse
          // begins a few steps earlier than the centre of contact.
          const across=Math.abs(rx*fz-rz*fx);
          const sweep=soundPace*ease(0,.88,1-across/radius)*(.35+.65*angle);
          const level=Math.max(soundContact,.44*soundContact+.56*sweep);
          if(level>Math.max(s.sounded+.16,soundDrive)) {
            soundDrive=level;soundState=s;
          }
        }
      }
      if(soundState&&now>=this.nextRustle&&this.audio?.vegetationRustle) {
        this.audio.vegetationRustle(clamp(soundDrive,0,1),soundState.provider.kind,now,soundState.anchor);
        soundState.sounded=soundDrive;
        this.nextRustle=now+.25;
      }
    }
  }

  /** Yaw/pitch and walking optics. Locomotion is decoupled from frame rate.
   * The eye tracks ground height, not an instantaneous triangle normal. */
  class Walker {
    constructor(camera, terrain, reduceMotion) {
      this.camera = camera;
      this.terrain = terrain;
      this.reduce = reduceMotion;
      this.trunks = new Trunks([]);
      this.vegetationContact = new VegetationContact();
      this.player = {speed: 0, crouching: false, running: false, grounded: true, distance: 0};
      this.jump(viewPresets[0]);
    }
    jump(place) {
      this.vegetationContact.reset();
      this.x = place.x;
      this.z = place.z;
      this.vx = this.vz = this.vertical = this.phase = this.sway = this.roll = 0;
      this.tilt = this.reduce ? 0 : (place.tilt || 0);
      this.yaw = this.aimYaw = place.yaw;
      this.pitch = this.aimPitch = place.pitch;
      this.fov = this.targetFov = this.baseFov = place.fov;
      this.eye = place.crouch ? .59 : 1.6;
      this.ground = this.terrain.height(this.x, this.z);
      this.groundLag = this.ground;
      this.edge = false;
      this.player.speed = this.player.distance = 0;
      this.player.stride = .90;
      this.player.stepPhase = .5;
      this.player.crouching = !!place.crouch;
      this.player.running = false;
      this.apply();
    }
    position() {
      return {x: this.x, z: this.z, yaw: this.yaw, pitch: this.pitch, fov: this.targetFov, tilt: this.tilt, crouch: this.player.crouching};
    }
    stop() {
      this.vx = this.vz = this.player.speed = this.sway = this.roll = 0;
      this.player.running = false;
      this.aimYaw = this.yaw;
      this.aimPitch = this.pitch;
    }
    turn(dx, dy) {
      if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
      const lens = Math.tan(this.fov * DEG / 2) / Math.tan(29 * DEG);
      this.aimYaw -= dx * lens;
      this.aimPitch = clamp(this.aimPitch - dy * lens, -1.533, 1.533);
    }
    zoom(delta) { this.targetFov = clamp(this.targetFov * Math.exp(delta * .0011), 25, 74); }
    update(dt, input = ZERO, now = 0) {
      if (!(dt > 0) || !Number.isFinite(dt)) return;
      // Substeps prevent thin tree trunks from being skipped on slow GPUs.
      dt = Math.min(dt, .22);
      const n = Math.ceil(dt * 90);
      let distance = 0;
      const step=dt/n;
      for (let i=0; i<n; i++) distance += this.integrate(step, input, now-step*(n-1-i));
      this.player.distance += distance;
      this.player.speed = distance / dt;
      this.player.running = !input.crouch && input.run && this.player.speed > 2.15;
      this.player.crouching = !!input.crouch;
      this.apply();
    }
    integrate(dt, input, now) {
      this.turn(input.lookX * 1.58 * dt, input.lookY * 1.32 * dt);
      const lastYaw=this.yaw, lastPitch=this.pitch;
      this.yaw = follow(this.yaw, this.aimYaw, 53, dt);
      this.pitch = follow(this.pitch, this.aimPitch, 53, dt);
      const angle=Math.abs(this.yaw-lastYaw)+Math.abs(this.pitch-lastPitch);
      if (Math.abs(this.yaw) > 2 * TAU) {
        const wrapped = Math.round(this.yaw / TAU) * TAU;
        this.yaw -= wrapped;
        this.aimYaw -= wrapped;
      }
      const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
      const gait = input.crouch ? .89 : input.run ? 4.65 : 1.75;
      const rate = gait / Math.max(1, Math.hypot(input.right, input.forward));
      const acc = input.right || input.forward ? (input.run ? 7.3 : 10.1) : 14;
      this.vx = follow(this.vx, (input.right*c - input.forward*s) * rate, acc, dt);
      this.vz = follow(this.vz, (-input.forward*c - input.right*s) * rate, acc, dt);
      if (Math.abs(this.vx) < .00004) this.vx = 0;
      if (Math.abs(this.vz) < .00004) this.vz = 0;
      const oldX = this.x, oldZ = this.z;
      if (this.vx || this.vz) {
        this.x += this.vx * dt;
        this.z += this.vz * dt;
        this.edge = this.x < bounds.west || this.x > bounds.east || this.z < bounds.north || this.z > bounds.south;
        this.x = clamp(this.x, bounds.west, bounds.east);
        this.z = clamp(this.z, bounds.north, bounds.south);
      } else {
        this.edge = false;
      }
      this.vegetationContact.step(dt,this,oldX,oldZ,now);
      if(this.x!==oldX||this.z!==oldZ) this.ground = this.terrain.height(this.x, this.z);
      const dist = Math.hypot(this.x-oldX, this.z-oldZ);
      // At rest the third lookout has a slight natural head tilt. Lose
      // it with actual travel or gaze displacement, never a timer at rest.
      if(this.tilt) {
        this.tilt*=Math.exp(-1.85*dist-2.95*angle);
        if(Math.abs(this.tilt)<.00001)this.tilt=0;
      }
      const speed = dist / dt;
      const sprint = ease(1.7, 4.5, speed);
      // Share a distance-locked footfall clock with the soundscape. Each
      // integer marks ground contact. Pausing mid-stride preserves the clock.
      const cadence=input.crouch ? 1.41 : input.run && speed>2.15 ?
        2.51+.86*ease(1.6,5.9,speed) : 1.38+.86*clamp((speed-.35)/2.18,0,1);
      const step=this.player;
      if(speed>.015) {
        step.stride=clamp(speed/cadence,.43,2.15);
        step.stepPhase+=dist/step.stride;
      } else if(this.sway<.005) step.stepPhase=.5;
      this.phase = ((step.stepPhase-.5)*PI)%TAU;
      this.sway = follow(this.sway, this.reduce ? 0 : ease(0,1.5,speed) * (.65 + .52*sprint), 9, dt);
      this.roll = follow(this.roll, this.reduce ? 0 : (.0024 * input.right * ease(0,1,speed)), 7, dt);
      const wantedFov = input.focus ? Math.min(this.targetFov, 26) : this.targetFov + (this.reduce ? 0 : sprint*1.65);
      this.fov = follow(this.fov, wantedFov, 12, dt);
      if (Math.abs(wantedFov-this.fov) < .0005) this.fov = wantedFov;
      // Critically damped tracking: enough stiffness to climb a bank without jerks.
      const k = 26;
      const off = this.groundLag - this.ground;
      const spring = (this.vertical + k*off) * dt;
      const damp = Math.exp(-k * dt);
      this.groundLag = this.ground + (off + spring) * damp;
      this.vertical = (this.vertical - k * spring) * damp;
      this.eye = follow(this.eye, input.crouch ? .59 : 1.60, 9.5, dt);
      return dist;
    }
    apply() {
      const cam = this.camera;
      const stride = Math.sin(this.phase);
      const side = .021 * this.sway * stride;
      const lift = (.023 * Math.cos(2*this.phase) + .002*stride) * this.sway;
      const y = Math.max(this.ground+.40, this.groundLag + this.eye + lift);
      cam.position.set(this.x+Math.cos(this.yaw)*side, y, this.z-Math.sin(this.yaw)*side);
      cam.rotation.set(this.pitch - .0006 * this.sway * Math.cos(2*this.phase), this.yaw, this.tilt + this.roll - .0015 * this.sway * stride, 'YXZ');
      if (cam.fov !== this.fov) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
      cam.updateMatrixWorld(true);
    }
  }

  /** Player-centred, texel-stabilised direct light. The frustum translates in
   * the light's own basis to avoid shadows swimming across fine leaf edges. */
  class Daylight {
    constructor(ctx) {
      const {renderer, camera, scene, quality} = ctx;
      const high = quality === 'high';
      const span = high ? 26 : 18;
      const resolution = Math.min(renderer.capabilities.maxTextureSize, high ? 2048 : 1024);
      this.ctx = ctx;
      this.texel = 2 * span / resolution;
      this.span=span;
      this.forestCheck=new T.Vector3(1e8,1e8,1e8);
      this.shadowSource=null;
      this.hasCasters=true;
      this.origin = new T.Vector3();
      this.anchor = new T.Vector3();
      this.last = new T.Vector3(1e8,1e8,1e8);
      this.looking = new T.Vector3();
      this.cropEnabled=high&&renderer.capabilities.isWebGL2;
      this.cropDrawn=false;
      this.cropStamp=-1;
      this.cropDirection=new T.Vector3();
      ctx.detailLightDue=undefined;
      this.clearAir = new T.Color(0xc9dceb);
      this.sunlitAir = new T.Color(0x9ec4ed);
      this.iris = 0;
      this.exposureTime = -1;
      this.lastTime = -1;
      this.normal = ctx.sunDirection = new T.Vector3(...sunVector).normalize();
      this.u = new T.Vector3(this.normal.z,0,-this.normal.x).normalize();
      this.v = new T.Vector3().crossVectors(this.normal, this.u).normalize();
      const sky = ctx.hemi = new T.HemisphereLight(0xdbeeff,0xae9f7d,1.65);
      const key = ctx.sun = new T.DirectionalLight(0xfff0d7,2.45);
      key.position.copy(this.normal).multiplyScalar(70);
      key.castShadow = true;
      key.shadow.mapSize.set(resolution, resolution);
      const frustum = key.shadow.camera;
      Object.assign(frustum,{left:-span, right:span, bottom:-span, top:span, near:.1, far:132});
      frustum.updateProjectionMatrix();
      key.shadow.bias = -.00012;
      key.shadow.normalBias = .018;
      key.shadow.radius = 1.25;
      scene.add(sky, key.target, key);
      scene.fog = new T.FogExp2(0xc9dceb,.00034);
      scene.background = new T.Color(0xc9dceb);
      // Radial optical depth avoids visible haze changes on the same distant
      // hillside as it passes from the centre of the frame to the edge.
      if (T.ShaderChunk.fog_vertex.includes('- mvPosition.z')) {
        T.ShaderChunk.fog_vertex = T.ShaderChunk.fog_vertex.replace('- mvPosition.z','length( mvPosition.xyz )');
      }
      // Preserve the diffuse valley haze at all headings. Facing the sun,
      // fine aerosols add an exponential single-scattering term. This holds
      // some separation between the first ridge and the distant mountains.
      const direct='fogDensity * fogDensity * vFogDepth * vFogDepth';
      T.ShaderChunk.fog_fragment=T.ShaderChunk.fog_fragment.replace(direct,
        'vFogDepth * ( .00034 * .00034 * vFogDepth + max( 0., fogDensity - .00034 ) )');
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = T.PCFSoftShadowMap;
      renderer.shadowMap.autoUpdate = false;
      this.follow(camera.position, 0, true);
    }
    adapt(t,force) {
      if(!force && t===this.exposureTime) return;
      const {camera,scene}=this.ctx;
      camera.getWorldDirection(this.looking);
      const toward=this.looking.dot(this.normal);
      const target=ease(.68,.929,toward);
      const dt=t-this.exposureTime;
      this.iris=force||dt<0 ? target : follow(this.iris,target,2.7,dt);
      this.exposureTime=t;
      scene.fog.density=.00034+this.iris*.00102;
      scene.fog.color.copy(this.clearAir).lerp(this.sunlitAir,this.iris);
    }
    needsShadow(eye,force) {
      // Only woody plants cast into this map. A leaf-free patch need not
      // redraw an empty 2048² texture each time a gust crosses the meadow.
      const source=this.ctx.trees?.trees;
      if(!Array.isArray(source)) return true;
      if(!force && this.shadowSource===source && this.forestCheck.distanceToSquared(eye)<4)
        return this.hasCasters;
      this.shadowSource=source;
      this.forestCheck.copy(eye);
      const u=this.u,v=this.v;
      return anyCrown(source,eye,98,tree=>{
        const x=tree.x-eye.x;
        if(Math.abs(x)>98) return false;
        const z=tree.z-eye.z;
        if(Math.abs(z)>98) return false;
        // Test an intentionally oversized crown cylinder in light space,
        // including both the 2 m cache region and the farthest bent shoot.
        const h=tree.h||14,r=1.6*(tree.r||4)+3;
        const lateral=x*u.x+z*u.z;
        if(Math.abs(lateral)>this.span+r) return false;
        const y=(tree.y??eye.y)+.51*h-eye.y;
        const vertical=x*v.x+y*v.y+z*v.z;
        return Math.abs(vertical)<this.span+r+.5*h;
      });
    }
    follow(point, t, force = false) {
      const {renderer, sun, quality} = this.ctx;
      this.adapt(t,force);
      const was=this.hasCasters;
      this.hasCasters=this.needsShadow(point,force);
      // The broad map and the tiny leaf-depth crop are independent.
      // Keep both at the same cadence, but stagger them by half a tick to
      // avoid submitting both canopies in one frame. A jump, quick turn,
      // discontinuity or sub-15 Hz device forces a fresh crop immediately.
      const period=quality==='high'?.065:.119;
      const elapsed=t-this.lastTime;
      const changed=force || was!==this.hasCasters || elapsed<0;
      const moved=point.distanceToSquared(this.last)>=.36;
      const wide=changed || (this.hasCasters&&(moved||elapsed>=period));
      if(this.cropEnabled) {
        const turn=this.cropDirection.dot(this.looking)<.93;
        if(wide) {
          this.ctx.detailLightDue=changed||moved||turn||!this.cropDrawn||t-this.cropStamp>.137;
          this.cropDrawn=false;
        } else if(!renderer.shadowMap.needsUpdate) {
          this.ctx.detailLightDue=this.hasCasters&&
            (turn||(!this.cropDrawn&&elapsed>=period*.5));
          if(this.ctx.detailLightDue) this.cropDrawn=true;
        }
        if(this.ctx.detailLightDue) { this.cropDirection.copy(this.looking); this.cropStamp=t; }
      }
      if(!wide) return;
      const origin = this.origin.copy(point);
      const step = this.texel;
      const a = Math.round(origin.dot(this.u) / step) * step;
      const b = Math.round(origin.dot(this.v) / step) * step;
      const c = Math.round(origin.dot(this.normal) * 2) / 2;
      this.anchor.copy(this.u).multiplyScalar(a).addScaledVector(this.v,b).addScaledVector(this.normal,c);
      sun.target.position.copy(this.anchor);
      sun.position.copy(this.anchor).addScaledVector(this.normal,70);
      sun.target.updateMatrixWorld(true);
      sun.updateMatrixWorld(true);
      this.last.copy(point);
      this.lastTime = t;
      renderer.shadowMap.needsUpdate = true;
    }
    dispose() { this.ctx.sun.shadow.dispose(); }
  }

  /**
   * Small, asynchronous occlusion probes around the actual projected sun.
   * Transparent geometry may glint, solid leaves may not. Queries read the
   * same depth buffer as the scene, without synchronous readPixels stalls.
   * On WebGL 1 the sky still draws its natural disk and atmospheric halo.
   */
  class SunGlint {
    constructor(ctx) {
      this.ctx = ctx;
      const gl = this.gl = ctx.renderer.getContext();
      this.enabled = !!(ctx.renderer.capabilities.isWebGL2 && gl.createQuery && gl.getQueryParameter);
      if (!this.enabled) return;
      this.p = new T.Vector3();
      this.dir = new T.Vector3();
      this.sun = new T.Vector2();
      this.radius = new T.Vector2();
      this.opening = new T.Vector2();
      this.axis = new T.Vector2();
      this.apertureDepth = {value:0};
      this.from = new T.Vector3();
      this.checked = new T.Vector3(1e8,1e8,1e8);
      this.canopy = false;
      this.sampleValid = false;
      this.coverage = 0;
      this.power = {value:0};
      this.aspect = {value:1};
      this.lensScale = {value:1};
      this.lastTransmission = 1;
      this.cloudTime = -1;
      this.inFrame = false;
      this.quad = new T.PlaneGeometry(2,2);
      this.probeMat = new T.ShaderMaterial({
        uniforms:{sun:{value:this.sun}, radius:{value:this.radius}, apertureDepth:this.apertureDepth},
        vertexShader:[
          'uniform vec2 sun, radius; uniform float apertureDepth;',
          'varying vec2 point;',
          'void main() {',
          '  point = position.xy;',
          '  gl_Position = vec4(sun + (modelMatrix[3].xy + point * .235) * radius, apertureDepth, 1.);',
          '}'
        ].join('\n'),
        fragmentShader:'varying vec2 point; void main(){ if (dot(point,point)>1.) discard; gl_FragColor=vec4(0.); }',
        depthWrite:false, colorWrite:false, depthTest:true, transparent:true,
        blending:T.NoBlending, toneMapped:false
      });
      this.probes = [];
      for (let i=0; i<7; i++) {
        const mesh = new T.Mesh(this.quad,this.probeMat);
        const angle = (i-1)*TAU/6;
        if (i) mesh.position.set(.66*Math.cos(angle),.66*Math.sin(angle),0);
        const probe = {mesh, query:gl.createQuery(), visible:false, pending:false, active:false};
        if (!probe.query) continue;
        mesh.renderOrder = 11200+i;
        mesh.frustumCulled = false;
        mesh.visible = false;
        mesh.onBeforeRender = () => {
          if (!probe.pending && !probe.active) {
            gl.beginQuery(gl.ANY_SAMPLES_PASSED, probe.query);
            probe.active = true;
          }
        };
        mesh.onAfterRender = () => {
          if (probe.active) {
            gl.endQuery(gl.ANY_SAMPLES_PASSED);
            probe.active = false;
            probe.pending = true;
          }
        };
        ctx.scene.add(mesh);
        this.probes.push(probe);
      }
      // Three local sprites, one draw. The bloom shader covers only the
      // neighbourhood of the aperture, never the entire high-DPI canvas.
      const vertices=[], indices=[];
      for(let layer=0;layer<3;layer++) {
        const base=layer*4;
        vertices.push(-1,-1,layer,1,-1,layer,1,1,layer,-1,1,layer);
        indices.push(base,base+1,base+2,base+2,base+3,base);
      }
      this.patch=new T.FramebufferTexture(64,64);
      this.patch.name='Солнце · просвет в листве';
      this.corner=new T.Vector2();
      this.aperture=new T.Vector3();
      this.haloGeo=new T.BufferGeometry();
      this.haloGeo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
      this.haloGeo.setIndex(indices);
      this.haloMat = new T.ShaderMaterial({
        uniforms:{sun:{value:this.sun},strength:this.power,aspect:this.aspect,lensScale:this.lensScale,
          opening:{value:this.opening},axis:{value:this.axis},
          patchMap:{value:this.patch},aperture:{value:this.aperture}},
        vertexShader:`
          uniform vec2 sun;
          uniform float aspect, lensScale;
          uniform sampler2D patchMap;
          uniform vec3 aperture;
          varying vec2 p;
          // Verify the exact current frame: while the async depth query
          // was in flight, a moving leaf might have cleared the disk.
          float meter(vec2 uv) {
            return dot(texture2D(patchMap,uv).rgb,vec3(.27,.60,.13));
          }
          bool brokenLight() {
            vec2 uv=aperture.xy;
            float a=meter(uv),b=a;
            for(int j=0;j<6;j++) {
              float angle=float(j)*1.04719755;
              float v=meter(uv+aperture.z*vec2(cos(angle),sin(angle)));
              a=min(a,v); b=max(b,v);
            }
            return b-a>.18 && a<.67 && b>.52;
          }
          varying float layer;
          void main(){
            if(!brokenLight()){gl_Position=vec4(3.,3.,3.,1.);return;}
            vec2 center=vec2(-.0085,.002);
            layer=position.z;
            vec2 origin=layer<.5?sun:layer<1.5?center*1.95-sun*.95:center*2.12-sun*1.12;
            p=position.xy*(layer<.5?.46:layer<1.5?.016:.011);
            gl_Position=vec4(origin+2.*p*(layer<.5?lensScale:1.)/vec2(aspect,1.),0.,1.);
          }`,
        fragmentShader:`
          varying vec2 p;
          varying float layer;
          uniform vec2 sun, opening, axis;
          uniform float strength;
          void main(){
            float r=max(length(p),.0001);
            vec3 light;
            if(layer>.5){
              float edge=smoothstep(.22,.70,length(sun));
              float a=1.-smoothstep(.40,1.3,r/(layer<1.5?.012:.008));
              light=(layer<1.5?vec3(.42,.17,.052):vec3(.137,.091,.35))*a*edge;
            }else{
              vec2 n=p/r;
              vec2 dual=vec2(n.x*n.x-n.y*n.y,2.*n.x*n.y);
              float asym=clamp(.65+.72*dot(opening,n),.22,1.16);
              float cut=max(0.,dot(dual,axis));
              float lobe=pow(cut,17.)*asym;
              // Broad amber veil under the aperture, not a regular star.
              // Forward scatter on the glass fades into the lower half.
              float inner=1.56*exp(-32.*r)+.203*exp(-105.*r*r);
              float veil=.33*exp(-12.2*r)+.24*exp(-7.7*r);
              vec2 spread=p-vec2(.004,-.027);
              float amber=.293*exp(-32.*dot(spread,spread));
              float shaft=exp(-47.*abs(p.x+.104*p.y))*exp(-5.45*r)*smoothstep(.007,.107,-p.y);
              float diffraction=.63*shaft+.55*lobe*exp(-14.6*r);
              vec3 glow=vec3(1.,.959,.936)*inner+vec3(1.,.715,.457)*veil;
              glow+=vec3(1.,.826,.745)*amber+vec3(1.,.789,.621)*diffraction;
              // A narrow, nearly achromatic skirt around the sunlit gap.
              // It raises transmitted light between individual leaves but
              // falls away before the surrounding canopy is washed out.
              glow+=vec3(1.,.959,.912)*.195*exp(-54.*r*r)*smoothstep(.017,.061,r)*(1.-smoothstep(.125,.211,r));
              glow*=1.-.25*smoothstep(.16,.33,r);
              light=glow*(1.-smoothstep(.34,.46,r));
            }
            gl_FragColor=vec4(max(light,vec3(0.))*strength,1.);
          }`,
        // A screen blend warms the branch, preserving existing sky radiance
        // instead of clipping the whole gap to featureless white.
        blending:T.CustomBlending, blendSrc:T.OneMinusDstColorFactor, blendDst:T.OneFactor,
        blendSrcAlpha:T.ZeroFactor, blendDstAlpha:T.OneFactor,
        depthWrite:false, depthTest:false,
        transparent:true, toneMapped:false
      });
      this.halo = new T.Mesh(this.haloGeo,this.haloMat);
      this.halo.renderOrder = 11220;
      this.halo.frustumCulled = false;
      this.halo.visible = false;
      this.halo.onBeforeRender=renderer=>{
        // 16 KiB, GPU-local, no CPU readback. Only when partial occlusion
        // was already detected; open sky and closed canopy pay nothing.
        const {width:w,height:h}=renderer.domElement;
        const x=(.5+.5*this.sun.x)*w,y=(.5+.5*this.sun.y)*h;
        this.corner.set(clamp(Math.floor(x)-32,0,w-64),clamp(Math.floor(y)-32,0,h-64));
        this.aperture.set((x-this.corner.x)/64,(y-this.corner.y)/64,Math.min(31,this.radius.y*h*.33)/64);
        renderer.copyFramebufferToTexture(this.corner,this.patch);
      };
      ctx.scene.add(this.halo);
    }
    reset() {
      if (!this.enabled) return;
      this.power.value=0;
      this.opening.set(0,0);
      this.axis.set(0,0);
      this.inFrame=this.sampleValid=false;
      this.coverage=0;
      for (const p of this.probes) { p.visible=false; p.mesh.visible=false; }
      this.halo.visible=false;
    }
    nearBranches(eye,sun) {
      // Only a nearby crown along the sun ray can scatter into the lens.
      // Cache this broad-phase check. No probes at all on an open meadow.
      if (this.checked.distanceToSquared(eye)<.49) return this.canopy;
      this.checked.copy(eye);
      this.canopy=false;
      const trees=this.ctx.trees?.trees||root.MeadowTreePositions||[];
      const norm=1/(sun.x*sun.x+sun.z*sun.z);
      this.canopy=anyCrown(trees,eye,34,tree=>{
        const x=tree.x-eye.x;
        if(Math.abs(x)>34) return false;
        const z=tree.z-eye.z;
        if(Math.abs(z)>34) return false;
        const dist=clamp((x*sun.x+z*sun.z)*norm,.1,22);
        const a=x-dist*sun.x,b=z-dist*sun.z,r=1.6*(tree.r||3)+2;
        if(a*a+b*b>r*r) return false;
        const base=tree.y??eye.y-1.6;
        if(eye.y+dist*sun.y>base+(tree.h||14)+r*.53) return false;
        return true;
      });
      return this.canopy;
    }
    update(dt,t) {
      if (!this.enabled) return;
      const {camera, sunDirection, sky, renderer} = this.ctx;
      const gl=this.gl, eye=camera.position;
      camera.getWorldDirection(this.dir);
      const forward=this.dir.dot(sunDirection);
      if (forward<.05 || this.probes.length!==7) {
        if(this.inFrame) this.reset();
        return;
      }
      this.p.copy(sunDirection).multiplyScalar(70).add(eye).project(camera);
      // The minimum probe radius must cover a sample at any subpixel phase,
      // including single-sampled render targets. Never read a clipped disk.
      const r=Math.max(.0047/(Math.tan(camera.fov*DEG*.5)*forward),6.8/renderer.domElement.height);
      if (Math.abs(this.p.x)+r/camera.aspect>=1 || Math.abs(this.p.y)+r>=1 ||
          !this.nearBranches(eye,sunDirection)) {
        if(this.inFrame) this.reset();
        return;
      }
      this.sun.set(this.p.x,this.p.y);
      this.aspect.value=camera.aspect;
      // Preserve the angular extent of the glow while zooming, including
      // when a 90° cube face is later projected through the walking lens.
      this.lensScale.value=Math.tan(29*DEG)/Math.tan(camera.fov*DEG*.5);
      this.radius.set(r/camera.aspect,r);
      // Limit the depth test to the first 22 metres; distant ridges and
      // clouds may eclipse the disk, but cannot create a foreground flare.
      const projection=camera.projectionMatrix.elements;
      this.apertureDepth.value=-projection[10]+projection[14]/(22*forward);
      let count=0, ready=true;
      for(const p of this.probes) if(p.pending) {
        count++;
        if(!gl.getQueryParameter(p.query,gl.QUERY_RESULT_AVAILABLE)) ready=false;
      }
      // Read only a complete aperture, never a mix of old and new samples.
      if(ready) {
        let visible=0,biasX=0,biasY=0,xx=0,xy=0;
        for(const p of this.probes) {
          p.visible=p.pending&&!!gl.getQueryParameter(p.query,gl.QUERY_RESULT);
          p.pending=false;
          if(p.visible) {
            visible++;
            const {x,y}=p.mesh.position;
            biasX+=x; biasY+=y;
            xx+=x*x-y*y; xy+=2*x*y;
          }
        }
        const ok=count===7 && this.sampleValid && this.from.distanceToSquared(eye)<.16;
        this.coverage=ok ? visible/7 : 0;
        this.opening.x=follow(this.opening.x,biasX/Math.max(1,visible),22,dt);
        this.opening.y=follow(this.opening.y,biasY/Math.max(1,visible),22,dt);
        // The second angular moment points along the actual break in
        // the foliage, rather than a fixed starburst over every gap.
        const norm=Math.max(.35,Math.hypot(xx,xy));
        this.axis.x=follow(this.axis.x,xx/norm,23,dt);
        this.axis.y=follow(this.axis.y,xy/norm,23,dt);
        this.from.copy(eye);
        this.sampleValid=true;
      } else if(this.from.distanceToSquared(eye)>=.16) this.coverage=0;
      for(const p of this.probes) p.mesh.visible=ready;
      this.inFrame=true;
      if(t-this.cloudTime>.15 || t<this.cloudTime) {
        this.lastTransmission=typeof sky?.sunTransmittance==='function' ?
          clamp(Number(sky.sunTransmittance())||0,0,1):1;
        this.cloudTime=t;
      }
      // A completely clear disk has only the sky shader's radial glow.
      // Full shadow, distant occlusion, or cloud cover produce no flare.
      const aperture=ease(.05,.35,this.coverage)*(1-ease(.65,.97,this.coverage));
      const amount=aperture*this.lastTransmission;
      this.power.value=amount>0?follow(this.power.value,amount,amount>this.power.value?18:32,dt):0;
      this.halo.visible=this.power.value>.002&&renderer.domElement.width>=64&&renderer.domElement.height>=64;
    }
    dispose() {
      if (!this.enabled) return;
      for (const p of this.probes) {
        if (!this.gl.isContextLost()) this.gl.deleteQuery(p.query);
        p.mesh.removeFromParent();
      }
      this.halo.removeFromParent();
      this.quad.dispose();
      this.patch.dispose();
      this.haloGeo.dispose();
      this.probeMat.dispose();
      this.haloMat.dispose();
    }
  }

  /** A little hawker, scaled in metres. The body is a single mesh with a
   * ringed, slightly clubbed abdomen; the four wings beat in staggered pairs. */
  function makeDragonfly() {
    const group = new T.Group();
    group.name = 'Коромысло';
    const pts=[], cols=[], tris=[];
    const color = new T.Color();
    const ringCount = 8;
    function segment(cx, cy, cz, rx, ry, rz, hex, rings=5) {
      const first=pts.length/3;
      color.setHex(hex);
      for (let k=0;k<=rings;k++) {
        const lat = k*PI/rings, rad=Math.sin(lat);
        for (let i=0;i<ringCount;i++) {
          const a = i*TAU/ringCount;
          pts.push(cx+rx*rad*Math.cos(a),cy+ry*rad*Math.sin(a),cz+rz*Math.cos(lat));
          cols.push(color.r, color.g, color.b);
          if (k===rings) continue;
          const p=first+k*ringCount+i, q=first+k*ringCount+(i+1)%ringCount;
          tris.push(p,p+ringCount,q, q,p+ringCount,q+ringCount);
        }
      }
    }
    // Local +Z points toward the insect's head.
    segment(0,0,.009,.0032,.0033,.0068,0x405b41);
    segment(0,.0013,.0152,.0035,.0029,.0032,0x345248);
    for (const side of [-1,1]) {
      segment(side*.0021,.0024,.016,.00195,.0021,.0025,0x1e3731);
      segment(side*.0022,.0039,.0165,.0011,.00069,.0013,0x699081,4);
      segment(side*.0026,.0009,.009,.00078,.0014,.0033,0x81916a);
    }
    for (let k=0;k<8;k++) {
      const w=.00135+.00042*Math.cos(k*.88);
      const z=.0027-.00465*k;
      segment(0,.00048-k*.00013,z,w,w,.0031,0x193633,4);
      segment(0,.00098-k*.00013,z+.00015,w*1.03,w*.86,.00194,k<2?0x748b48:0x47849a,4);
    }
    const bodyGeo = new T.BufferGeometry();
    bodyGeo.setAttribute('position',new T.Float32BufferAttribute(pts,3));
    bodyGeo.setAttribute('color',new T.Float32BufferAttribute(cols,3));
    bodyGeo.setIndex(tris);
    bodyGeo.computeVertexNormals();
    const body = new T.Mesh(bodyGeo, new T.MeshPhongMaterial({
      vertexColors:true, specular:0x3c5343, shininess:18
    }));
    body.receiveShadow=true;
    group.add(body);

    const points=[], wingUV=[], wingData=[], indices=[];
    // The thin secondary sheets integrate a short exposure to prevent aliasing
    // of a 31 Hz beat on monitors drawing at or below 60 frames per second.
    for (const side of [-1,1]) for (const back of [0,1]) for (const slice of [-1,0,1]) {
      const start = points.length/3;
      for (let i=0;i<=12;i++) {
        const u=i/12;
        const x=side*(.002+u*(back ? .035 : .038));
        const z=back ? .008-.0127*u+.002*Math.sin(u*PI) : .012+.004*u-.0025*u*u;
        const chord=(back ? .005 : .00355)*Math.pow(Math.max(.003,Math.sin(PI*u)),.51)*(1.08-.13*u);
        for (const v of [0,1]) {
          points.push(x,.0015,z+chord*(v-.6)*2);
          wingUV.push(u,v);
          wingData.push(back,slice);
        }
        if(i===12) continue;
        const j=start+i*2;
        indices.push(j,j+1,j+2, j+2,j+1,j+3);
      }
    }
    const wingGeo=new T.BufferGeometry();
    wingGeo.setAttribute('position',new T.Float32BufferAttribute(points,3));
    wingGeo.setAttribute('uv',new T.Float32BufferAttribute(wingUV,2));
    wingGeo.setAttribute('aBeat',new T.Float32BufferAttribute(wingData,2));
    wingGeo.setIndex(indices);
    const beat = {value:0};
    const wingMat=new T.ShaderMaterial({
      uniforms:{beat},
      vertexShader:[
        'attribute vec2 aBeat; uniform float beat;',
        'varying vec2 v; varying float opacity;',
        'void main(){',
        ' float p=beat+1.54*aBeat.x+.58*aBeat.y;',
        ' float a=.12+.51*sin(p)+.095*uv.x*sin(p-1.6);',
        ' vec3 xy=position;',
        ' xy.x*=cos(a); xy.y+=abs(position.x)*sin(a);',
        ' v=uv; opacity=(.54-.31*abs(aBeat.y))*(.85+.22*cos(p));',
        ' gl_Position=projectionMatrix*modelViewMatrix*vec4(xy,1.);',
        '}'
      ].join('\n'),
      fragmentShader:[
        'varying vec2 v; varying float opacity;',
        'void main(){',
        ' float rim=smoothstep(.76,.985,abs(v.y*2.-1.));',
        ' float vein=pow(.5+.5*cos(68.*v.x+1.8*v.y),15.);',
        ' vec3 rgb=mix(vec3(.86,.95,.90),vec3(.09,.17,.13),max(rim,vein*.68));',
        ' gl_FragColor=vec4(rgb,(.14+.32*rim+.18*vein)*opacity);',
        '}'
      ].join('\n'),
      side:T.DoubleSide, transparent:true, depthWrite:false, toneMapped:false
    });
    wingMat.forceSinglePass=true;
    const wings = new T.Mesh(wingGeo,wingMat);
    group.add(wings);
    group.visible=false;
    return {
      group,beat,
      dispose(){ group.removeFromParent(); bodyGeo.dispose(); body.material.dispose(); wingGeo.dispose(); wingMat.dispose(); }
    };
  }

  class Visitor {
    constructor(ctx) {
      this.ctx=ctx;
      this.signal=ctx.dragonfly=Object.assign(ctx.dragonfly || {},{x:0,y:0,z:0,speed:0,active:false});
      this.model=makeDragonfly();
      ctx.scene.add(this.model.group);
      this.timer=13+Math.random()*18;
      this.dir=new T.Vector3();
      this.next=new T.Vector3();
      this.prev=new T.Vector3();
      this.q=new T.Quaternion();
      this.angle=new T.Euler(0,0,0,'YXZ');
    }
    reset() {
      this.model.group.visible=this.signal.active=false;
      this.signal.speed=0;
      this.timer=15+Math.random()*24;
    }
    appear() {
      const {camera, terrain, player} = this.ctx;
      const pos = camera.position;
      if (terrain.isForest(pos.x,pos.z) || player.running) {
        this.timer = 7+Math.random()*15;
        return;
      }
      camera.getWorldDirection(this.dir);
      const mag = Math.max(.001,Math.hypot(this.dir.x,this.dir.z));
      const fx=this.dir.x/mag, fz=this.dir.z/mag;
      const s=Math.random()<.5?-1:1;
      const front=.85+Math.random()*.77;
      const centre=Math.max(.56,Math.min(1.36,pos.y-terrain.height(pos.x,pos.z)-.23));
      const point=(side,forward,h)=>{
        const x=pos.x+fx*forward-fz*side*s;
        const z=pos.z+fz*forward+fx*side*s;
        return new T.Vector3(x,terrain.height(x,z)+Math.max(.53,centre+h),z);
      };
      this.path=new T.CatmullRomCurve3([
        point(-6.3,1.2,.19), point(-2.2,2.4,-.14),
        point(-.67,front+.18,-.21), point(-.49,front,.14),
        point(-.47,front+.13,.075), point(.13,front-.05,.024),
        point(.37,front+.35,-.06), point(.61,front+.4,-.18),
        point(1.64,front+1.23,.29), point(5.5,4.2,.75)
      ],false,'centripetal');
      this.timer=0;
      this.duration=4.8+Math.random()*2.6;
      this.signal.active=this.model.group.visible=true;
      this.path.getPoint(0,this.prev);
      this.phase=Math.random()*TAU;
    }
    update(dt,t,playing) {
      if (!playing) { this.model.group.visible=false; return; }
      if (!this.signal.active) {
        this.timer -= dt;
        if (this.timer<=0) this.appear();
        if (!this.signal.active) return;
      }
      const u=(this.timer+=dt)/this.duration;
      const {camera,terrain}=this.ctx;
      const {group,beat}=this.model;
      if (u>=1 || this.prev.distanceToSquared(camera.position)>225) {
        this.reset();
        this.timer=45+Math.random()*58;
        return;
      }
      group.visible=true;
      this.path.getPoint(u,this.next);
      this.next.y += .017*Math.sin(13*t+this.phase)+.009*Math.sin(7.6*t);
      this.next.y = Math.max(this.next.y,terrain.height(this.next.x,this.next.z)+.49);
      this.dir.copy(this.next).sub(this.prev);
      const speed = this.dir.length()/Math.max(.0001,dt);
      if(this.dir.lengthSq()>1e-10) {
        this.dir.normalize();
        this.angle.set(-clamp(this.dir.y*.51,-.47,.53),Math.atan2(this.dir.x,this.dir.z),.14*Math.sin(t*7.8),'YXZ');
        this.q.setFromEuler(this.angle);
        group.quaternion.slerp(this.q,1-Math.exp(-13*dt));
      }
      this.prev.copy(this.next);
      group.position.copy(this.next);
      group.scale.setScalar(ease(0,.053,u) * (1-ease(.95,1,u)));
      this.phase=(this.phase+dt*TAU*(31+1.71*Math.sin(13.5*t)))%TAU;
      beat.value=this.phase;
      Object.assign(this.signal,{x:this.next.x,y:this.next.y,z:this.next.z,speed});
    }
    dispose(){this.reset();this.model.dispose();}
  }

  /** Draw-resolution feedback preserves the native CSS size and camera FOV.
   * Inactive tabs, pauses, asset uploads and resizes must not bias the budget. */
  class PixelBudget {
    constructor(renderer,camera,mobile) {
      this.renderer=renderer;
      this.camera=camera;
      this.mobile=mobile;
      const gl=renderer.getContext?.();
      this.maxSize=gl?.getParameter?.(gl.MAX_RENDERBUFFER_SIZE)||8192;
      this.width=this.height=0;
      this.scale=1;
      this.reset();
    }
    reset() {
      this.sampleTime=0;
      this.frames=0;
      this.cooldown=1.6;
      this.steadyWindows=0;
      this.lastProbe=0;
      this.probeHold=0;
    }
    resize(width,height,dpr,quality) {
      this.width=Math.max(1,width);
      this.height=Math.max(1,height);
      this.quality=quality;
      // High gives a desktop more room for subpixel leaves, but never
      // oversamples an ordinary 1× screen or changes the mobile/smooth caps.
      const limit=quality==='high' ? (this.mobile ? 1.9e6 : 4.0e6) : (this.mobile ? .75e6 : 1.04e6);
      this.ideal=Math.min(Math.max(1,dpr || 1),quality==='high'?1.8:1,Math.sqrt(limit/(this.width*this.height)),this.maxSize/Math.max(this.width,this.height));
      this.scale=1;
      this.camera.aspect=this.width/this.height;
      this.camera.updateProjectionMatrix();
      this.resizeBuffer();
      this.reset();
    }
    resizeBuffer() {
      const px=this.ideal*this.scale;
      const w=Math.max(1,Math.round(this.width*px)), h=Math.max(1,Math.round(this.height*px));
      const el=this.renderer.domElement;
      if(el.width!==w || el.height!==h) this.renderer.setSize(w,h,false);
    }
    update(dt) {
      if (!(dt>0) || !Number.isFinite(dt)) return;
      // Cap long uploads or CPU spikes so one hitch never dominates. A
      // genuinely overloaded device must still be able to scale down.
      dt=Math.min(.14,dt);
      this.probeHold=Math.max(0,this.probeHold-dt);
      if (this.cooldown>0) { this.cooldown-=dt; return; }
      this.sampleTime+=dt;
      this.frames++;
      if(this.sampleTime<1.6) return;
      const fps=this.frames/this.sampleTime;
      const prev=this.scale;
      const high=this.quality==='high';
      if(fps < 26) {
        // If a cautious increase was too expensive, return to its known
        // good resolution; don't keep alternating across the same boundary.
        this.scale=this.lastProbe && fps>=17 ? this.lastProbe :
          Math.max(high ? .68 : .59,prev*(fps<17 ? .82 : .91));
        if(this.lastProbe) this.probeHold=20;
        this.steadyWindows=0;
      } else if(fps > 48) {
        this.scale=Math.min(1,prev+.064);
        this.steadyWindows=0;
      } else if(high && prev<1 && fps>=29 && !this.probeHold) {
        // A 30/40 Hz screen never crosses 48 fps, even in an empty field.
        // After two stable windows try +3.5 percentage points. Slow scenes
        // keep the same emergency floor; Smooth keeps its original policy.
        this.steadyWindows++;
        if(this.steadyWindows>=2) {
          this.scale=Math.min(1,prev+.035);
          this.steadyWindows=0;
        }
      } else this.steadyWindows=0;
      this.lastProbe=high && fps<=48 && this.scale>prev ? prev : 0;
      if(Math.abs(this.scale-prev)>.001) {
        this.resizeBuffer();
        this.cooldown=1.3;
      }
      this.sampleTime=this.frames=0;
    }
  }

  // The bramble system owns the fruit, world-space reach test and deduplication.
  // This layer owns only the pick gesture, contextual hint and current walk's basket.
  class BerryGathering {
    constructor(app) {
      this.app=app;
      this.nextScan=0;
      const ui=app.el, make=tag=>document.createElement(tag);
      const button=this.button=make('button');
      button.type='button';
      button.className='pill berry-pick';
      button.hidden=true;
      button.setAttribute('aria-keyshortcuts','E');
      const key=make('kbd'); key.textContent='E'; key.setAttribute('aria-hidden','true');
      button.append(key,document.createTextNode('Собрать ежевику'));
      ui.stage.appendChild(button);
      button.addEventListener('click',()=>this.pick());
      const basket=this.basket=make('p');
      basket.className='berry-basket for-webgl'; basket.hidden=true;
      ui.help.appendChild(basket);
      const pair=make('div'),action=make('dt'),shortcut=make('dd');
      action.textContent='Собрать ежевику'; shortcut.textContent='E';
      pair.append(action,shortcut); ui.help.querySelector('.for-keys').appendChild(pair);
      ui.help.querySelector('.for-touch').appendChild(document.createTextNode(
        ' На опушках коснитесь спелой ягоды или наведите на неё центр экрана и нажмите «Собрать ежевику».'));
    }
    active() {
      const app=this.app;
      return app.state==='playing'&&!app.panorama&&!app.isLoading&&!app.minimal&&!document.hidden&&!!app.ctx?.brambles;
    }
    show(present) {
      if(this.button.hidden===!present) return;
      this.button.hidden=!present;
      this.app.el.stage.classList.toggle('berry-in-reach',present);
    }
    reset() { this.nextScan=0; this.show(false); }
    // With pointer lock and the E key the ray goes straight through the
    // viewfinder. An unlocked short tap uses the touched pixel instead.
    ray(clientX,clientY) {
      const {camera,el}=this.app, ray=this.direction||(this.direction=new T.Vector3());
      if(!Number.isFinite(clientX)||!Number.isFinite(clientY)) return camera.getWorldDirection(ray);
      const r=el.world.getBoundingClientRect();
      if(!r.width||!r.height) return null;
      const x=(clientX-r.left)/r.width,y=(clientY-r.top)/r.height;
      if(x<0||x>1||y<0||y>1) return null;
      return ray.set(x*2-1,1-y*2,.5).unproject(camera).sub(camera.position).normalize();
    }
    update(now) {
      if(!this.active()||now<this.nextScan) return;
      this.nextScan=now+.10;
      this.show(!!this.app.ctx.brambles.targetBerry?.(this.app.camera.position,this.ray()));
    }
    pick(clientX,clientY) {
      if(!this.active()) return false;
      const {brambles}=this.app.ctx, direction=this.ray(clientX,clientY);
      if(!direction||!brambles.pickBerry?.(this.app.camera.position,direction)) return false;
      const label='Ежевики в корзине: '+brambles.pickedCount;
      this.basket.textContent=label;
      this.basket.hidden=false;
      this.app.toast(label,1800);
      // A neighbouring ripe berry can immediately replace the previous target.
      this.reset();
      this.update(this.app.worldTime);
      return true;
    }
  }

  class Controls {
    constructor(app) {
      this.app=app;
      this.canvas=app.el.world;
      this.keys=new Set();
      this.turnFinger=null;
      this.stickFinger=null;
      this.stickX=this.stickY=0;
      this.slow=false;
      this.run=false;
      this.lockTime=-1e9;
      this.locked=false;
      this.input={...ZERO};
      this.bind();
    }
    clear() {
      this.keys.clear();
      this.stickFinger=this.turnFinger=null;
      this.stickX=this.stickY=0;
      this.app.el.joystick.hidden=true;
      this.run=false;
      this.syncButtons();
    }
    syncButtons() {
      this.app.el.crouch.setAttribute('aria-pressed',String(this.slow));
      this.app.el.run.setAttribute('aria-pressed',String(this.run));
    }
    read() {
      const held=this.keys, out=this.input;
      out.forward=Number(held.has('KeyW'))-Number(held.has('KeyS'))-this.stickY;
      out.right=Number(held.has('KeyD'))-Number(held.has('KeyA'))+this.stickX;
      out.lookX=Number(held.has('ArrowRight'))-Number(held.has('ArrowLeft'));
      out.lookY=Number(held.has('ArrowDown'))-Number(held.has('ArrowUp'));
      out.run=this.run || held.has('ShiftLeft') || held.has('ShiftRight');
      out.crouch=this.slow || held.has('ControlLeft') || held.has('ControlRight');
      out.focus=held.has('KeyZ');
      if(this.app.panorama) {
        out.lookX=clamp(out.lookX+out.right,-1,1);
        out.lookY=clamp(out.lookY-out.forward,-1,1);
        out.crouch=out.run=false;
        out.forward=out.right=0;
      }
      return out;
    }
    requestLock() {
      if (this.app.touch || this.app.panorama || this.locked || typeof this.canvas.requestPointerLock!=='function') return;
      try {
        this.canvas.requestPointerLock()?.catch?.(()=>this.lockDenied());
      } catch (_) { this.lockDenied(); }
    }
    lockDenied() {
      this.locked=false;
      this.app.refresh();
      if(this.app.state==='playing' && !this.app.touch) this.app.dragHint();
    }
    unlock() {
      if(document.pointerLockElement===this.canvas) document.exitPointerLock();
    }
    bind() {
      const app=this.app, canvas=this.canvas;
      document.addEventListener('pointerlockchange',()=>{
        const was=this.locked;
        this.locked=document.pointerLockElement===canvas;
        if(this.locked) {
          this.lockTime=performance.now();
          if(!['playing','loading'].includes(app.state)) this.unlock();
        }
        if(was && !this.locked && app.state==='playing') app.showMenu();
        if(was && !this.locked && app.state==='loading') app.pauseAfterLoad=true;
        app.refresh();
      });
      document.addEventListener('pointerlockerror',()=>this.lockDenied());
      document.addEventListener('mousemove',e=>{
        if(!this.locked || app.state!=='playing') return;
        // Some window systems synthesize a very large recentering delta on lock.
        if(performance.now()-this.lockTime<160 && Math.hypot(e.movementX,e.movementY)>140) return;
        app.aim(e.movementX*.00202,e.movementY*.00202);
      });
      canvas.addEventListener('pointerdown', e=>{
        if(e.pointerType==='touch') app.setTouch(true);
        else if(e.pointerType==='mouse') app.setTouch(false);
        if(app.state==='ready' && e.button===0) { app.enter(); return; }
        if(app.state!=='playing' || e.button!==0) return;
        if(this.locked) { app.gathering.pick(); return; }
        try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
        if(e.pointerType==='touch' && !app.panorama && e.clientX<innerWidth*.45 && this.stickFinger===null) {
          this.stickFinger=e.pointerId;
          this.stickOriginX=e.clientX;
          this.stickOriginY=e.clientY;
          this.stickTapStart=performance.now(); this.mayStickTap=true;
          app.el.joystick.style.left=e.clientX+'px';
          app.el.joystick.style.top=e.clientY+'px';
          app.el.joystick.firstElementChild.style.transform='translate(0,0)';
          app.el.joystick.hidden=false;
        } else if(this.turnFinger===null) {
          this.turnFinger=e.pointerId;
          this.turnX=this.tapX=e.clientX; this.turnY=this.tapY=e.clientY;
          this.tapTime=performance.now(); this.mayTap=true;
        }
      });
      canvas.addEventListener('pointermove',e=>{
        if(app.state!=='playing'||this.locked) return;
        if(e.pointerId===this.stickFinger) {
          const x=e.clientX-this.stickOriginX, y=e.clientY-this.stickOriginY;
          const radius=Math.max(1,Math.hypot(x,y));
          if(radius>8) this.mayStickTap=false;
          const gain=clamp((radius-4)/39,0,1)/radius;
          this.stickX=x*gain;
          this.stickY=y*gain;
          app.el.joystick.firstElementChild.style.transform='translate('+(this.stickX*40)+'px,'+(this.stickY*40)+'px)';
        } else if(e.pointerId===this.turnFinger) {
          if(Math.hypot(e.clientX-this.tapX,e.clientY-this.tapY)>8) this.mayTap=false;
          const gain=e.pointerType==='touch'?1.88/Math.max(260,Math.min(innerWidth,innerHeight)):.0037;
          app.aim((e.clientX-this.turnX)*gain,(e.clientY-this.turnY)*gain);
          this.turnX=e.clientX; this.turnY=e.clientY;
        }
      });
      const stopPointer=e=>{
        if(e.pointerId===this.stickFinger) {
          this.stickFinger=null;
          this.stickX=this.stickY=0;
          app.el.joystick.hidden=true;
          if(e.type==='pointerup'&&this.mayStickTap&&performance.now()-this.stickTapStart<420&&
              Math.hypot(e.clientX-this.stickOriginX,e.clientY-this.stickOriginY)<=8) app.gathering.pick(e.clientX,e.clientY);
          this.mayStickTap=false;
        }
        if(e.pointerId===this.turnFinger) {
          this.turnFinger=null;
          if(e.type==='pointerup'&&this.mayTap&&performance.now()-this.tapTime<420&&
              Math.hypot(e.clientX-this.tapX,e.clientY-this.tapY)<=8) app.gathering.pick(e.clientX,e.clientY);
          this.mayTap=false;
        }
      };
      for(const type of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(type,stopPointer);
      canvas.addEventListener('wheel',e=>{
        if(app.state!=='playing' || e.ctrlKey) return;
        e.preventDefault();
        const unit=e.deltaMode===1?19:e.deltaMode===2?260:1;
        app.walker.zoom(clamp(e.deltaY*unit,-200,200));
        app.currentView=0;
      },{passive:false});
      canvas.addEventListener('contextmenu',e=>e.preventDefault());
      const gameKeys=new Set(['KeyW','KeyS','KeyA','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown',
        'ControlLeft','ControlRight','ShiftLeft','ShiftRight','KeyC','KeyE','KeyZ','KeyH','KeyM','KeyF','KeyP','Escape','Enter','Space',
        'Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','Digit8','Numpad1','Numpad2','Numpad3','Numpad4','Numpad5','Numpad6','Numpad7','Numpad8']);
      document.addEventListener('keydown',e=>{
        if(!gameKeys.has(e.code) || e.altKey || e.metaKey || e.isComposing || app.state==='failed') return;
        if(app.state==='loading') {
          if(!app.isLoading||e.repeat||e.ctrlKey) return;
          if(app.panorama&&/^(Digit|Numpad)[1-4]$/.test(e.code)) {
            e.preventDefault();
            app.pendingView=Number(e.code.slice(-1));
          } else if(e.code==='Escape'||e.code==='KeyP') app.pauseAfterLoad=true;
          return;
        }
        if(app.state==='menu') {
          if(e.code==='Escape') {
            e.preventDefault();
            if(performance.now()-app.openedAt>200) app.closeMenu();
          }
          return;
        }
        // Keep browser shortcuts and enter/space activation of focused buttons.
        if(e.ctrlKey && !e.code.startsWith('Control')) return;
        if((e.code==='Enter'||e.code==='Space') && e.target?.tagName==='BUTTON') return;
        e.preventDefault();
        if(e.repeat) return;
        this.keys.add(e.code);
        if(e.code==='KeyE') { app.gathering.pick(); return; }
        if(e.code==='KeyH') { app.minimal=!app.minimal; app.refresh(); return; }
        if(e.code==='KeyM') { app.toggleSound(); return; }
        if(e.code==='KeyF') { app.fullscreen(); return; }
        if(e.code==='Escape' || e.code==='KeyP') {
          if(app.state==='ready' && app.minimal) { app.minimal=false; app.refresh(); }
          else app.showMenu();
          return;
        }
        if(/^(Digit|Numpad)[1-8]$/.test(e.code)) {
          app.goto(Number(e.code.slice(-1)));
          return;
        }
        if(app.state==='ready' && ['Enter','Space','KeyW','KeyS','KeyA','KeyD'].includes(e.code)) app.enter();
        if(app.state==='playing' && !app.panorama && e.code==='KeyC') {
          this.slow=!this.slow;
          this.run=false;
          this.syncButtons();
        }
      });
      document.addEventListener('keyup', e=>this.keys.delete(e.code));
      app.el.crouch.addEventListener('click',()=>{this.slow=!this.slow;this.run=false;this.syncButtons();});
      app.el.run.addEventListener('click',()=>{this.run=!this.run;this.slow=false;this.syncButtons();});
      const pauseIfAway=()=>{
        this.clear();
        if(app.state==='playing') app.showMenu();
        else if(app.state==='loading') app.pauseAfterLoad=true;
      };
      window.addEventListener('blur',pauseIfAway);
      document.addEventListener('visibilitychange',()=>{
        if(document.hidden) pauseIfAway();
        app.lastFrame=0;
      });
    }
  }

  function supportsLegacy(gl) {
    // All four cameras must work, including the individual near leaves.
    // Branches use twelve vertex attributes; even the compact GL1 meadow
    // uses four vertex maps for ground traits, shadows and blade shape.
    return !!(gl.getExtension('ANGLE_instanced_arrays') &&
      gl.getExtension('OES_element_index_uint') &&
      gl.getExtension('OES_standard_derivatives') &&
      gl.getParameter(gl.MAX_VERTEX_ATTRIBS)>=12 &&
      gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS)>=4 &&
      gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS)>=8 &&
      gl.getParameter(gl.MAX_TEXTURE_SIZE)>=1024 &&
      gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER,gl.HIGH_FLOAT)?.precision>=16);
  }

  function setting(name,value) {
    // All settings are local; restricting site storage does not prevent play.
    try {
      if(value===undefined) return root.localStorage.getItem('meadow:'+name);
      root.localStorage.setItem('meadow:'+name,String(value));
    } catch (_) {}
    return null;
  }
  function changeIcon(button,id,label) {
    button.querySelector('use').setAttribute('href','#i-'+id);
    button.title=label;
    button.setAttribute('aria-label',label);
  }
  const nextPaint=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  function clearScene(scene) {
    if(!scene) return;
    const resources=new Set();
    function collect(material) {
      if(!material || resources.has(material)) return;
      resources.add(material);
      for(const item of Object.values(material)) if(item && item.isTexture) resources.add(item);
      if(material.uniforms) {
        for(const uniform of Object.values(material.uniforms)) if(uniform?.value?.isTexture) resources.add(uniform.value);
      }
    }
    scene.traverse(obj=>{
      if(obj.geometry) resources.add(obj.geometry);
      if(obj.isInstancedMesh) resources.add(obj);
      if(Array.isArray(obj.material)) obj.material.forEach(collect);
      else collect(obj.material);
      collect(obj.customDepthMaterial);
    });
    resources.forEach(resource=>resource.dispose?.());
    scene.clear();
  }

  // Optional 360-degree viewer. No user photographs are used: each WebP
  // face is rendered from this project's own meshes and lighting. Browsers
  // with WebGL never request these files. Position is fixed in this mode.
  function blendRGB(a,b,k) {
    const m=256-k;
    const rb=((a&0xff00ff)*m+(b&0xff00ff)*k+0x800080)>>>8;
    const g=((a&0xff00)*m+(b&0xff00)*k+0x8000)>>>8;
    return (rb&0xff00ff)|(g&0xff00)|0xff000000;
  }
  function cubeSample(face,u,v,still) {
    const x=face.half+u*face.factor, y=face.half+v*face.factor;
    const side=face.size, texels=face.data;
    if(!still) return texels[((y+.5)|0)*side+((x+.5)|0)];
    const ix=x|0, iy=y|0;
    const kx=((x-ix)*256)|0, ky=((y-iy)*256)|0;
    const at=iy*side+ix;
    return blendRGB(blendRGB(texels[at],texels[at+1],kx),
      blendRGB(texels[at+side],texels[at+side+1],kx),ky);
  }
  class Panorama {
    constructor(surface,camera,mobile) {
      this.surface=surface;
      this.context=surface.getContext('2d',{alpha:false});
      if(!this.context) throw new Error('Включите поддержку графики в браузере и обновите страницу.');
      this.camera=camera;
      this.mobile=mobile;
      this.inverse=new T.Quaternion();
      this.orientation=new T.Quaternion();
      this.rotation=new T.Matrix4();
      this.active=1;
      this.key=0;
      this.faces=null;
      this.lastCamera=null;
      this.still=false;
      this.frame=null;
    }
    reset(){this.lastCamera=null;}
    update(){}
    resize(width,height,dpr,quality) {
      this.width=Math.max(1,width);
      this.height=Math.max(1,height);
      this.dpr=Math.min(dpr||1,1.55);
      this.quality=quality;
      this.camera.aspect=this.width/this.height;
      this.camera.updateProjectionMatrix();
      this.reset();
    }
    async open(view,superseded=()=>false) {
      this.active=view;
      const key=view===3?1:view;
      if(this.key===key) { this.reset(); return; }
      if(!root.MeadowPanoramas?.[key]) {
        await new Promise((resolve,reject)=>{
          const script=document.createElement('script');
          script.onload=()=>{script.remove();resolve();};
          script.onerror=()=>{script.remove();reject(new Error('Не удалось загрузить панораму. Для свободной ходьбы включите WebGL.'));};
          script.src='panorama-'+key+'.js';
          document.head.appendChild(script);
        });
      }
      if(superseded()) return;
      const art=root.MeadowPanoramas?.[key];
      if(!art || art.faces?.length!==6) throw new Error('Панорама недоступна. Для свободной ходьбы включите WebGL.');
      // Decode one face at a time: an older phone need not keep six extra
      // full-resolution Image objects beside the uncompressed cubemap.
      const source=document.createElement('canvas'),dc=source.getContext('2d',{willReadFrequently:true});
      const faces=[];
      for(const src of art.faces) {
        const image=new Image();
        await new Promise((resolve,reject)=>{
          image.onload=resolve;
          image.onerror=()=>reject(new Error('Браузер не смог открыть панораму.'));
          image.src=src;
        });
        if(superseded()) return;
        const size=Math.min(image.naturalWidth||image.width,this.mobile?1184:2048);
        source.width=source.height=size;
        dc.drawImage(image,0,0,size,size);
        const pixels=dc.getImageData(0,0,size,size).data;
        faces.push({
          size, data:new Uint32Array(pixels.buffer,pixels.byteOffset,pixels.byteLength/4),
          half:(size-1)/2, factor:Math.min((size-1.01)/2,size/(2*Math.tan(art.fov*DEG*.5)))
        });
      }
      source.width=source.height=1;
      this.inverse.setFromEuler(new T.Euler(art.pitch,art.yaw,0,'YXZ')).invert();
      this.faces=faces;
      this.key=key;
      // Keep positional sound at the capture point, even when the terrain
      // or tree generators have been updated since the last panorama bake.
      this.anchor=[art.x,art.eye,art.z].every(Number.isFinite)?
        new T.Vector3(art.x,art.eye,art.z):null;
      root.MeadowTreePositions=(art.nearby||[]).map(([x,z,r,h])=>({x,z,r,h}));
      this.reset();
    }
    draw() {
      const cam=this.camera, q=cam.quaternion;
      if(!this.faces) return;
      if(this.anchor) cam.position.copy(this.anchor);
      const old=this.lastCamera;
      const changed=!old||Math.abs(old.fov-cam.fov)>.0005||1-Math.abs(q.dot(old.q))>1e-10;
      const moving=old&&changed;
      if(!changed&&this.still) return;
      this.still=!moving;
      if(!old) this.lastCamera={fov:cam.fov,q:q.clone()};
      else {old.q.copy(q);old.fov=cam.fov;}
      const high=this.quality==='high';
      const maxPixels=moving?(high?580000:280000):(high?2400000:1160000);
      const ratio=Math.min(moving?1:this.dpr,Math.sqrt(maxPixels/(this.width*this.height)));
      const w=Math.max(1,Math.round(this.width*ratio)), h=Math.max(1,Math.round(this.height*ratio));
      if(!this.frame||this.frame.width!==w||this.frame.height!==h) {
        this.surface.width=w;
        this.surface.height=h;
        this.frame=this.context.createImageData(w,h);
        this.out=new Uint32Array(this.frame.data.buffer,this.frame.data.byteOffset,w*h);
      }
      this.orientation.multiplyQuaternions(this.inverse,q);
      const m=this.rotation.makeRotationFromQuaternion(this.orientation).elements;
      const g=Math.tan(cam.fov*DEG*.5), invX=2*g*cam.aspect/w, invY=-2*g/h;
      const x0=-g*cam.aspect+invX*.5, y0=g+invY*.5;
      const ax=m[0]*invX,ay=m[1]*invX,az=m[2]*invX;
      const face=this.faces, out=this.out, sharp=!moving;
      for(let j=0,k=0;j<h;j++) {
        const y=y0+j*invY;
        let xw=m[0]*x0+m[4]*y-m[8];
        let yw=m[1]*x0+m[5]*y-m[9];
        let zw=m[2]*x0+m[6]*y-m[10];
        for(let i=0;i<w;i++,k++,xw+=ax,yw+=ay,zw+=az) {
          const xAbs=Math.abs(xw),yAbs=Math.abs(yw),zAbs=Math.abs(zw);
          if(zAbs>=xAbs&&zAbs>=yAbs) {
            out[k]=cubeSample(face[zw<0?0:1],-xw/zw,-yw/zAbs,sharp);
          } else if(xAbs>=yAbs) {
            out[k]=cubeSample(face[xw>0?2:3],zw/xw,-yw/xAbs,sharp);
          } else {
            out[k]=cubeSample(face[yw>0?4:5],xw/yAbs,-zw/yw,sharp);
          }
        }
      }
      this.context.putImageData(this.frame,0,0);
    }
  }

  class Walk {
    constructor() {
      this.el=Object.create(null);
      for(const el of document.querySelectorAll('[id]')) this.el[el.id]=el;
      this.query=new URLSearchParams(location.search);
      this.minimal=this.query.get('clean')==='1';
      this.debug=this.query.get('debug')==='1';
      this.showFps=setting('fps')==='1';
      this.fpsTime=0;
      this.fpsFrames=0;
      this.pinFrame=this.query.has('frame') && this.minimal;
      this.worldTime=this.pinFrame?clamp(Number(this.query.get('frame'))||0,0,5000):0;
      this.currentView=clamp(parseInt(this.query.get('view'),10)||1,1,viewPresets.length);
      this.touch=matchMedia('(pointer:coarse)').matches;
      this.mobile=this.touch && Math.min(innerWidth,innerHeight)<960;
      this.reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
      const saved=this.query.get('quality')||setting('quality');
      this.quality=['high','low'].includes(saved)?saved:(this.mobile?'low':'high');
      this.muted=setting('mute')==='1';
      this.volume=clamp(Number(setting('volume'))||.86,.01,1);
      this.state='loading';
      this.beforeMenu='ready';
      this.isLoading=false;
      this.lastFrame=this.sTime=this.frames=0;
      this.lastEdge=-1e9;
      this.components=[];
      this.shaderErrors=[];
      this.frame=this.frame.bind(this);
      this.el.fullscreen.hidden=!document.fullscreenEnabled;
      this.el.stats.hidden=!this.debug;
      if(this.el['fps-toggle']) this.el['fps-toggle'].checked=this.showFps;
      this.gathering=new BerryGathering(this);
      this.controls=new Controls(this);
      this.setTouch(this.touch);
      this.bindUI();
      this.updateVolume();
    }
    bindUI() {
      const ui=this.el;
      ui.start.addEventListener('click',()=>this.enter());
      ui.settings.addEventListener('click',()=>this.showMenu());
      ui.pause.addEventListener('click',()=>this.showMenu());
      ui.close.addEventListener('click',()=>this.closeMenu());
      ui.resume.addEventListener('click',()=>this.resume());
      ui.menu.addEventListener('cancel',e=>{
        e.preventDefault();
        if(performance.now()-this.openedAt>200) this.closeMenu();
      });
      ui.menu.addEventListener('click',e=>{
        if(e.target!==ui.menu) return;
        const b=ui.menu.getBoundingClientRect();
        if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom) this.closeMenu();
      });
      ui.fullscreen.addEventListener('click',()=>this.fullscreen());
      document.addEventListener('fullscreenchange',()=>{
        changeIcon(ui.fullscreen,document.fullscreenElement?'window':'full',
          document.fullscreenElement?'Выйти из полноэкранного режима':'На весь экран');
        this.resize();
      });
      document.querySelectorAll('.sound').forEach(button=>button.addEventListener('click',()=>this.toggleSound()));
      ui.volume.addEventListener('input',()=>{
        const value=Number(ui.volume.value)*.01;
        if(value>0) this.volume=value;
        this.muted=value<=0;
        this.updateVolume(true);
      });
      ui.quality.addEventListener('change',()=>this.refresh());
      ui['fps-toggle']?.addEventListener('change',()=>{
        this.showFps=ui['fps-toggle'].checked;
        setting('fps',this.showFps?'1':'0');
        this.refresh();
      });
      for(const button of ui.views.querySelectorAll('button')) button.addEventListener('click',()=>{
        this.resume(Number(button.dataset.view));
      });
      window.addEventListener('resize',()=>this.resize());
      ui.retry.addEventListener('click',()=>{
        if(this.restartBasic) {
          setting('quality','low');
          const url=new URL(location.href);
          url.searchParams.set('quality','low');
          location.replace(url.href);
        } else location.reload();
      });
      ui['view-instead'].addEventListener('click',()=>{
        const url=new URL(location.href);
        url.searchParams.set('panorama','1');
        url.searchParams.set('view',String(this.currentView||1));
        url.searchParams.delete('clean');
        url.searchParams.delete('frame');
        location.replace(url.href);
      });
      ui.world.addEventListener('webglcontextlost',event=>{
        event.preventDefault();
        if(this.panorama) return;
        this.fail('Браузер прервал отрисовку. Закройте лишние вкладки и запустите прогулку снова.',true);
      });
    }
    setTouch(active) {
      this.touch=active;
      document.body.classList.toggle('touch',active);
      this.refresh();
    }
    refresh() {
      const ui=this.el;
      document.body.dataset.state=this.state;
      ui.status.hidden=this.state!=='loading';
      ui.error.hidden=this.state!=='failed';
      ui.launch.hidden=this.state!=='ready'||this.minimal;
      ui.compact.hidden=this.state!=='playing'||this.minimal||this.controls.locked;
      ui.actions.hidden=this.state!=='playing'||this.minimal||!this.touch||!!this.panorama;
      if(this.minimal||this.state!=='playing') ui.toast.hidden=true;
      if(this.state!=='playing'||this.minimal||this.panorama) this.gathering.reset();
      this.refreshFps();
      if(this.state==='menu') {
        ui['menu-heading'].textContent=this.panorama?'Панорамы поля':this.beforeMenu==='playing'?'Пауза':'Летнее поле';
        const pending=this.quality!==this.pickedQuality();
        ui.resume.querySelector('span').textContent=pending?'Применить и начать':(this.beforeMenu==='playing'?'Продолжить':this.panorama?'Осмотреться':'Начать прогулку');
        for(const button of ui.views.querySelectorAll('button')) {
          if(Number(button.dataset.view)===this.currentView) button.setAttribute('aria-current','true');
          else button.removeAttribute('aria-current');
        }
      }
    }
    refreshFps() {
      const row=this.el['fps-setting'], hud=this.el['fps-hud'];
      if(row)row.hidden=!!this.panorama;
      if(!hud)return;
      hud.hidden=!this.showFps||this.debug||this.minimal||!!this.panorama||this.state!=='playing';
      if(hud.hidden) {
        this.fpsTime=this.fpsFrames=0;
        hud.textContent='— FPS';
      }
    }
    updateFps(elapsed) {
      const hud=this.el['fps-hud'];
      if(!hud||hud.hidden)return;
      // Use un-clamped render intervals, not the physics timestep. A
      // suspended or hidden tab must not become one very slow game frame.
      if(elapsed<=0||elapsed>1){
        this.fpsTime=this.fpsFrames=0;
        hud.textContent='— FPS';
        return;
      }
      this.fpsTime+=elapsed;
      this.fpsFrames++;
      if(this.fpsTime>=.5){
        hud.textContent=Math.round(this.fpsFrames/this.fpsTime)+' FPS';
        this.fpsTime=this.fpsFrames=0;
      }
    }
    pickedQuality(){return this.el.high.checked?'high':'low';}
    updateVolume(save=false) {
      this.el.volume.value=this.muted?'0':String(Math.round(this.volume*100));
      document.querySelectorAll('.sound').forEach(button=>changeIcon(button,this.muted?'muted':'sound',this.muted?'Включить звук':'Выключить звук'));
      if(save) {
        setting('mute',this.muted?'1':'0');
        setting('volume',this.volume);
      }
      this.audio?.setVolume?.(this.volume);
      this.audio?.setMuted?.(this.muted);
    }
    toggleSound() {
      this.muted=!this.muted;
      this.updateVolume(true);
      if(this.state==='playing') {
        if(!this.muted) this.startSound();
        this.toast(this.muted?'Звук выключен':'Звук включён',1450);
      }
    }
    startSound(armOnly=false) {
      if(!this.audio||this.muted) return;
      this.audio.setPaused?.(armOnly);
      const result=this.audio.start?.();
      if(result?.then) result.then(ok=>{if(ok===false) this.soundFailed();}).catch(()=>this.soundFailed());
    }
    soundFailed() {
      if(this.state!=='playing'||this.muted) return;
      this.muted=true;
      this.updateVolume();
      this.toast(this.touch?'Нет звука. Попробуйте включить его в меню.':
        'Нет звука. Нажмите M, чтобы попробовать снова.',4400);
    }
    fullscreen() {
      if(!document.fullscreenEnabled) return;
      const action=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
      action?.catch?.(()=>this.toast('Полноэкранный режим недоступен в этом окне.'));
    }
    toast(message, duration=3050) {
      if(this.minimal||this.state!=='playing') return;
      const toast=this.el.toast;
      clearTimeout(this.toastTimer);
      toast.textContent=message;
      toast.hidden=false;
      this.toastTimer=setTimeout(()=>{toast.hidden=true;},duration);
    }
    dragHint() {
      if(this.dragShown) return;
      this.dragShown=true;
      this.toast('Зажмите кнопку мыши для обзора. Идите клавишами WASD.',4500);
    }
    aim(x,y) {
      if(!this.walker) return;
      this.walker.turn(x,y);
      if(Math.abs(x)+Math.abs(y)>.002) this.currentView=0;
    }
    enter(engage=true) {
      if(this.state==='failed'||this.state==='loading') return;
      if(this.el.menu.open) this.el.menu.close();
      this.state='playing';
      if(this.touch) this.minimal=false;
      this.pinFrame=false;
      this.el.world.focus({preventScroll:true});
      this.refresh();
      if(engage) this.controls.requestLock();
      this.audio?.setPaused?.(false);
      this.startSound();
      this.lastFrame=0;
      this.budget?.reset();
      if(!this.hintShown) {
        this.hintShown=true;
        if(this.panorama) this.toast(this.touch?'Ведите пальцем, чтобы оглядеться.':'Зажмите кнопку мыши для обзора. Клавиши 1–4 меняют ракурс.',4200);
        else if(this.touch) this.toast('Слева движение, справа обзор.',3800);
        else if(!this.el.world.requestPointerLock) this.dragHint();
        else this.toast('WASD · идти     Мышь · осмотреться     Esc · меню',3400);
      }
    }
    showMenu(previous=this.state) {
      if(!['playing','ready'].includes(this.state)) return;
      this.beforeMenu=previous;
      this.state='menu';
      this.openedAt=performance.now();
      this.controls.unlock();
      this.controls.clear();
      this.walker.stop();
      this.audio?.setPaused?.(true);
      this.el.high.checked=this.quality==='high';
      this.el.low.checked=!this.el.high.checked;
      this.refresh();
      if(!this.el.menu.open) this.el.menu.showModal();
    }
    closeMenu() {
      if(this.state!=='menu') return;
      this.el.menu.close();
      if(this.beforeMenu==='playing') this.enter();
      else {
        this.state='ready';
        this.minimal=false;
        this.lastFrame=0;
        this.refresh();
      }
    }
    resume(view) {
      if(this.state!=='menu') return;
      const selected=this.pickedQuality();
      if(selected!==this.quality) {
        const pose=view?viewPresets[view-1]:this.walker.position();
        this.quality=selected;
        setting('quality',selected);
        if(view) this.currentView=view;
        this.el.menu.close();
        // Request capture while the user's click is still active.
        this.state='loading';
        this.controls.requestLock();
        this.startSound(true);
        this.install(pose,true).catch(e=>this.report(e));
        return;
      }
      if(view) {
        this.goto(view);
        if(this.panorama) return;
      }
      this.enter();
    }
    goto(view) {
      const pose=viewPresets[view-1];
      if(!pose||!this.walker||(this.panorama&&view>4)) return;
      this.gathering.reset();
      this.currentView=view;
      this.ctx.viewNumber=view;
      this.ctx.viewRevision++;
      this.controls.clear();
      this.controls.slow=false;
      this.controls.syncButtons();
      if(this.panorama) {
        const resume=this.state==='menu'||this.state==='playing';
        if(this.el.menu.open) this.el.menu.close();
        if(resume) this.startSound(true);
        this.install(pose,resume).catch(e=>this.report(e));
        return;
      }
      this.walker.jump(pose);
      this.fly.reset();
      this.glint.reset();
      this.lights.follow(this.camera.position,this.worldTime,true);
      this.lastFrame=0;
      this.budget.reset();
      this.forceRender=true;
      if(this.state==='playing'&&!this.reduce) {
        const v=this.el.transition;
        v.classList.add('dark');
        requestAnimationFrame(()=>requestAnimationFrame(()=>v.classList.remove('dark')));
      }
    }
    resize() {
      if(!this.budget) return;
      this.budget.resize(innerWidth,innerHeight,devicePixelRatio,this.quality);
      this.forceRender=true;
    }
    async loadSceneScripts() {
      const ready=()=>['MeadowSky','MeadowTrees','MeadowGrass','MeadowCreek','MeadowBrambles'].every(
        name=>typeof root[name]?.build==='function');
      if(this.panorama||ready()) return;
      // These classic scripts are local siblings, also usable on file://.
      // Fetch concurrently after WebGL succeeds; execute in manifest order
      // so each atlas is available to its consumer before the first frame.
      const files=document.querySelectorAll('script[data-scene-src]');
      const missing='Загружены не все файлы. Если вы открыли архив, сначала извлеките его целиком.';
      let completed=0;
      const load=entry=>new Promise((resolve,reject)=>{
        const file=entry.getAttribute('data-scene-src');
        if(!/^[a-z-]+\.js$/.test(file)) { reject(new Error(missing));return; }
        const script=document.createElement('script');
        script.async=false;
        script.src=file;
        script.onload=()=>{
          if(this.state==='loading') {
            this.el['status-text'].textContent='Загрузка пейзажа · '+(++completed)+' из '+files.length;
          }
          resolve();
        };
        script.onerror=()=>reject(new Error(missing));
        document.head.appendChild(script);
      });
      await Promise.all(Array.from(files,load));
      if(!ready())throw new Error(missing);
    }
    prepare() {
      if(!T) throw new Error('Не удалось прочитать графическую библиотеку. Откройте игру повторно.');
      const required=['MeadowTerrain','MeadowAudio'];
      const absent=required.filter(name=>typeof root[name]?.build!=='function');
      if(absent.length) {
        console.error('Missing modules:',absent.join(', '));
        throw new Error('Загружены не все файлы. Если вы открыли архив, сначала извлеките его целиком.');
      }
      this.camera=new T.PerspectiveCamera(58,innerWidth/Math.max(1,innerHeight),.075,5500);
      this.walker=new Walker(this.camera,root.MeadowTerrain,this.reduce);
      this.ctx={THREE:T, camera:this.camera, mobile:this.mobile, player:this.walker.player,
        terrain:root.MeadowTerrain, reducedMotion:this.reduce, viewRevision:0, viewNumber:this.currentView,
        berryHarvest:new Set(),vegetationContact:this.walker.vegetationContact};
      const options={
        antialias:!this.mobile||this.quality==='high', alpha:false, stencil:false, depth:true,
        powerPreference:'high-performance', preserveDrawingBuffer:false
      };
      try {
        const canvas=this.el.world;
        if(this.query.get('panorama')==='1') throw new Error('360');
        let context=canvas.getContext?.('webgl2',options);
        if(canvas.getContext && !context) {
          context=canvas.getContext('webgl',options);
          if(!context||!supportsLegacy(context)) throw new Error('WebGL unavailable');
          if(!this.query.has('quality')&&!setting('quality')) this.quality='low';
        }
        this.renderer=this.ctx.renderer=new T.WebGLRenderer({...options,canvas,context});
      } catch(_) {
        this.noGPU=true;
        if(this.currentView>4)this.currentView=1;
        this.ctx.viewNumber=this.currentView;
        this.panorama=this.budget=new Panorama(this.el['pano-surface'],this.camera,this.mobile);
        document.body.classList.toggle('panorama',true);
        this.el['panorama-tip'].hidden=false;
        this.el.start.querySelector('span').textContent='Осмотреться';
        this.el.world.setAttribute('aria-label','Панорама летнего поля. Ведите мышью или пальцем, чтобы оглядеться.');
        this.frameRequest=requestAnimationFrame(this.frame);
        return;
      }
      const renderer=this.renderer;
      renderer.outputColorSpace=T.SRGBColorSpace;
      renderer.toneMapping=T.NoToneMapping;
      renderer.setPixelRatio(1);
      renderer.debug.onShaderError=(gl,program,vs,fs)=>{
        const error=[gl.getProgramInfoLog(program),gl.getShaderInfoLog(vs),gl.getShaderInfoLog(fs)].filter(Boolean).join(' ');
        this.shaderErrors.push(error);
        console.error('Meadow shader:',error);
      };
      this.budget=new PixelBudget(renderer,this.camera,this.mobile);
      this.frameRequest=requestAnimationFrame(this.frame);
    }
    clean() {
      if(this.idleWarmup!=null){
        root.cancelIdleCallback?.(this.idleWarmup);
        this.idleWarmup=null;
      }
      this.nearTextures=null;
      for(const component of [...this.components].reverse()) {
        try { component?.dispose?.(); } catch(error) { console.warn('Cleanup:',error); }
      }
      this.components.length=0;
      this.ctx?.vegetationContact?.clear();
      clearScene(this.scene);
      this.renderer?.renderLists?.dispose?.();
    }
    precompile(waiting) {
      const {renderer,scene,camera,ctx}=this;
      if(!renderer.compileAsync||!renderer.extensions?.has?.('KHR_parallel_shader_compile')) return;
      ctx.trees?.warmup?.();
      // Shadow passes use custom depth materials, which Three otherwise
      // compiles synchronously on the first frame under a tree. Compile one
      // representative of each variant without touching its draw count.
      const textures=new Set();
      const broad=new T.Group(),fine=new T.Group(),prepared=new Set();
      function example(group,obj,mat) {
        if(!mat||prepared.has(mat)) return;
        prepared.add(mat);
        const mesh=new T.InstancedMesh(obj.geometry,mat,1);
        if(obj.instanceColor)mesh.setColorAt(0,new T.Color(0xffffff));
        group.add(mesh);
      }
      scene.traverse(obj=>{
        if(!obj.isInstancedMesh||!obj.customDepthMaterial)return;
        // A wide canopy casts simplified shadows, while the near leaf tile
        // uses the actual moving tips. These are different shader programs.
        const wide=obj.material?.depthWide;
        if(wide) example(broad,obj,wide);
        else if(obj.castShadow) example(broad,obj,obj.customDepthMaterial);
        if(obj.fineProxy) example(fine,obj,obj.fineProxy.material);
        const tex=obj.material?.uniforms?.uMap?.value;
        if(tex?.isTexture&&!tex.isRenderTargetTexture)textures.add(tex);
      });
      this.nearTextures=[...textures];
      this.idleMisses=0;
      waiting.push(renderer.compileAsync(scene,camera));
      if(prepared.size) {
        const previous=renderer.getRenderTarget();
        const depthSurface=new T.WebGLRenderTarget(1,1,{depthBuffer:false});
        try {
          renderer.setRenderTarget(depthSurface);
          const globalDepth=new T.Scene(),skyLight=new T.HemisphereLight(),direct=new T.DirectionalLight();
          direct.castShadow=true;
          globalDepth.add(skyLight,direct);
          if(broad.children.length) waiting.push(renderer.compileAsync(broad,camera,globalDepth));
          if(fine.children.length) waiting.push(renderer.compileAsync(fine,camera,new T.Scene()));
        } finally {
          renderer.setRenderTarget(previous);
          depthSurface.dispose();
        }
      }
    }
    warmTextures() {
      if(!this.nearTextures?.length||this.quality!=='high'||this.mobile||!root.requestIdleCallback||!this.renderer.initTexture) return;
      // At most one atlas in an idle slice of the title screen. As soon as
      // play starts, prioritize the camera; remaining uploads stay lazy.
      const scene=this.scene;
      this.idleWarmup=root.requestIdleCallback(idle=>{
        this.idleWarmup=null;
        if(this.state!=='ready'||this.scene!==scene||document.hidden) return;
        if(idle.timeRemaining()>6) {
          const map=this.nearTextures.pop();
          if(map?.image?.width) this.renderer.initTexture(map);
          this.idleMisses=0;
        }else if(++this.idleMisses>12) return;
        this.warmTextures();
      });
    }
    finishInstall(resume) {
      if(this.state==='failed') return;
      this.lastFrame=0;
      this.isLoading=false;
      this.state='ready';
      this.refresh();
      if(!resume) {
        if(!this.panorama) this.warmTextures();
      } else if(this.pauseAfterLoad||document.hidden) {
        // A tab switch, Escape or lost mouse capture while assets were
        // decoding must not silently restart play and sound on return.
        this.showMenu('playing');
      } else this.enter(false);
    }
    async install(pose,resume=false) {
      if(this.isLoading) return;
      this.isLoading=true;
      this.pauseAfterLoad=!!document.hidden;
      this.state='loading';
      this.el['status-text'].textContent=this.panorama?'Загрузка панорамы…':'Загрузка поля…';
      this.refresh();
      if(this.panorama) {
        let view=this.currentView||this.panorama.active;
        // Keep only the most recent request while a cubemap decodes.
        // Never paint or resume the soundscape for an obsolete view.
        const superseded=()=>this.pendingView&&this.pendingView!==view;
        for(;;) {
          this.pendingView=0;
          try { await this.panorama.open(view,superseded); }
          catch(error) { if(!superseded()) throw error; }
          if(!superseded()) break;
          this.currentView=view=this.pendingView;
          this.ctx.viewRevision++;
          pose=viewPresets[view-1];
        }
        this.resize();
        this.ctx.quality=this.quality;
        this.ctx.viewNumber=this.currentView;
        this.walker.jump(pose);
        if(!this.audio) this.audio=this.ctx.audio=root.MeadowAudio.build(this.ctx);
        this.updateVolume();
        this.panorama.draw();
        this.finishInstall(resume);
        return;
      }
      await nextPaint();
      this.clean();
      this.resize();
      this.shaderErrors.length=0;
      this.walker.jump(pose);
      this.controls.slow=!!pose.crouch;
      this.controls.syncButtons();
      this.scene=new T.Scene();
      const ctx=this.ctx;
      Object.assign(ctx,{scene:this.scene,quality:this.quality,sky:null,trees:null,grass:null,treeShade:null,
        viewNumber:this.currentView, viewRevision:ctx.viewRevision+1});
      const add=system=>{if(system) this.components.push(system);return system;};
      this.lights=add(new Daylight(ctx));
      this.ground=add(ctx.terrain.build(ctx));
      ctx.sky=add(root.MeadowSky.build(ctx));
      await nextPaint();
      this.el['status-text'].textContent='Загрузка леса…';
      ctx.trees=add(root.MeadowTrees.build(ctx));
      this.walker.trunks=new Trunks(root.MeadowTreePositions||ctx.trees?.trees||[]);
      await nextPaint();
      this.el['status-text'].textContent='Загрузка травы…';
      ctx.grass=add(root.MeadowGrass.build(ctx));
      ctx.creek=add(root.MeadowCreek.build(ctx));
      ctx.brambles=add(root.MeadowBrambles.build(ctx));
      this.fly=add(new Visitor(ctx));
      this.glint=add(new SunGlint(ctx));
      if(!this.audio) this.audio=ctx.audio=root.MeadowAudio.build(ctx);
      ctx.vegetationContact.audio=this.audio;
      this.updateVolume();
      const waiting=this.components.map(system=>system.ready).filter(p=>p?.then);
      // Where parallel compilation exists, overlap it with image decode.
      // Invisible sample meshes share the very same branch shaders that a
      // player will eventually meet at the edge of the forest.
      this.precompile(waiting);
      await Promise.all(waiting);
      if(this.state==='failed') return;
      this.el['status-text'].textContent='Подготовка света…';
      await nextPaint();
      this.renderWorld(0);
      this.sTime=this.frames=this.lastFrame=0;
      this.forceRender=true;
      this.finishInstall(resume);
    }
    renderWorld(dt) {
      const t=this.worldTime, ctx=this.ctx;
      ctx.viewNumber=this.currentView;
      if(this.panorama) {
        this.panorama.draw();
        if(this.state==='playing') this.audio?.update?.(dt,t);
        return;
      }
      this.lights.follow(this.camera.position,t);
      this.ground?.update?.(dt,t);
      ctx.sky?.update?.(dt,t);
      ctx.trees?.update?.(dt,t);
      ctx.grass?.update?.(dt,t);
      ctx.creek?.update?.(dt,t);
      ctx.brambles?.update?.(dt,t);
      this.gathering.update(t);
      this.fly.update(dt,t,this.state==='playing');
      this.glint.update(dt||1/60,t);
      if(this.state==='playing') this.audio?.update?.(dt,t);
      this.renderer.render(this.scene,this.camera);
      if(this.shaderErrors.length && !this.debug) {
        throw new Error('Видеодрайвер не смог отрисовать пейзаж. Снизьте качество или откройте панораму.');
      }
    }
    frame(stamp) {
      if(this.state==='failed') return;
      this.frameRequest=requestAnimationFrame(this.frame);
      if(this.state==='loading'||document.hidden) return;
      if(this.state==='menu'&&!this.forceRender) return;
      const playing=this.state==='playing';
      const elapsed=this.lastFrame?(stamp-this.lastFrame)*.001:1/60;
      if(!this.forceRender && !playing && elapsed<.041) return;
      this.forceRender=false;
      this.lastFrame=stamp;
      const dt=this.pinFrame?0:clamp(elapsed,.0001,.15);
      this.worldTime+=dt;
      try {
        if(playing) {
          const input=this.controls.read();
          this.walker.update(dt,input,this.worldTime);
          if(this.walker.player.speed>.05 || input.lookX || input.lookY || input.crouch) this.currentView=0;
          if(this.walker.edge&&stamp-this.lastEdge>8500) {
            this.toast('Здесь поле заканчивается. Развернитесь, чтобы пойти обратно.');
            this.lastEdge=stamp;
          }
          this.budget.update(elapsed);
        }
        this.renderWorld(dt);
        if(this.debug&&!this.panorama) this.stats(elapsed);
        if(playing&&this.showFps) this.updateFps(elapsed);
      } catch(error) { this.report(error); }
    }
    stats(elapsed) {
      this.sTime+=elapsed;
      this.frames++;
      if(this.sTime<.47&&this.el.stats.textContent) return;
      const fmt=n=>n.toFixed(3);
      const {x,y,z}=this.camera.position;
      const {calls,triangles}=this.renderer.info.render;
      const {width,height}=this.el.world;
      this.el.stats.textContent=[
        this.quality+' · '+width+'×'+height+' · '+(this.frames/this.sTime).toFixed(1)+' fps · '+calls+' calls · '+Math.round(triangles/1000)+'k tris',
        'XYZ '+fmt(x)+'  '+fmt(y)+'  '+fmt(z)+'   Yaw '+fmt(this.walker.yaw)+'   Pitch '+fmt(this.walker.pitch)+'   FOV '+this.camera.fov.toFixed(1),
        't '+this.worldTime.toFixed(2)+'   Sun '+(this.glint.power?.value||0).toFixed(2)+'   Speed '+this.walker.player.speed.toFixed(2)+' m/s',
        ...this.shaderErrors.slice(0,2)
      ].join('\n');
      this.sTime=this.frames=0;
    }
    fail(message,basic=false) {
      this.state='failed';
      this.controls.unlock();
      this.audio?.setPaused?.(true);
      cancelAnimationFrame(this.frameRequest);
      if(this.el.menu.open) this.el.menu.close();
      this.el['error-detail'].textContent=message;
      this.restartBasic=basic&&this.quality!=='low';
      this.el['view-instead'].hidden=!!this.panorama||!basic;
      this.el.retry.textContent=this.restartBasic?'Снизить качество и повторить':'Повторить';
      this.refresh();
    }
    report(error) {
      console.error('Meadow:',error);
      const message=this.noGPU||/^[А-ЯЁ]/.test(error?.message)?error.message:
        'Не удалось подготовить пейзаж. Попробуйте перезапустить прогулку.';
      this.fail(this.debug?message+' '+String(error):message,!this.noGPU);
    }
    async init() {
      try {
        this.prepare();
        await this.loadSceneScripts();
        if(this.state==='failed')return;
        await this.install(viewPresets[this.currentView-1]);
      } catch(error) { this.report(error); }
    }
  }

  if(typeof document==='undefined' && typeof module==='object') {
    // The controller and geometry are also testable without a browser/GPU.
    module.exports={supportsLegacy,Walk,BerryGathering,Walker,Trunks,VegetationContact,Daylight,SunGlint,Visitor,Controls,PixelBudget,Panorama,viewPresets,bounds,sunVector,ZERO};
    return;
  }
  new Walk().init();
})(typeof window==='undefined'?globalThis:window);
