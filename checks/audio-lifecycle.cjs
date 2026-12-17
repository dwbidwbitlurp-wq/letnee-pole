/* Offline audio graph lifecycle / transport regression test (Node 18+, no npm).
 * From the repository root: node checks/audio-lifecycle.cjs dist
 * Uses production Walker, Trunks, terrain, wind and forest layout exports. The
 * mock audio graph exercises scheduling / disposal, not rendered sound or FPS.
 *
 * The allocation budget applies to the pooled audio graph introduced with
 * audio.js SHA-256 prefix 21aacedb and later. Device-loss retry additionally
 * requires the recovery introduced with audio.js SHA-256 prefix 2171fe08.
 * Earlier cuts that allocated one panner per footstep
 * should deliberately fail. Counts vary with placement; this tests bounds,
 * not a particular tree count: 7,200 frames and 90 overlapping transport
 * cycles per profile, >150 contacts, <27 simultaneous sources, <=26 stereo
 * panners created over the entire run, and no survivors after disposal.
 */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const dist=path.resolve(process.argv[2]||'dist');
const source=fs.readFileSync(path.join(dist,'audio.js'),'utf8');
const T=require(path.join(dist,'vendor/three.min.js'));global.THREE=T;global.window=globalThis;
require(path.join(dist,'terrain.js'));require(path.join(dist,'grass.js'));
const ground=global.MeadowTerrain,{forestLayout}=require(path.join(dist,'trees.js'));
const {Walker,Trunks,viewPresets,ZERO}=require(path.join(dist,'game.js'));
const quiet=()=>Promise.resolve();
function fixture(quality,mobile,mono){
  let now=0,id=0,ct,contexts=0,maxAlive=0,starts=0,pans=0,steps=0,footMask=0,bad=0;
  const timers=new Map, sources=new Set, listeners=new Map;
  function later(fn,ms){timers.set(++id,{fn,at:now+Math.max(1,ms||0)});return id;}
  function clear(k){timers.delete(k)}
  const document={hidden:false,addEventListener:(k,fn)=>listeners.set(k,fn),removeEventListener:(k)=>listeners.delete(k)};
  function param(v=0){const n={value:v};for(const k of ['setTargetAtTime','setValueAtTime','linearRampToValueAtTime'])n[k]=(value,time)=>{if(!Number.isFinite(value)||!Number.isFinite(time))bad++;n.value=value;return n};for(const k of ['cancelScheduledValues','cancelAndHoldAtTime'])n[k]=()=>n;return n;}
  function node(){return {to:new Set,connect(other){assert(other);this.to.add(other);return other},disconnect(){this.to.clear()}};}
  class Context {
    constructor(){ct=this;contexts++;this.sampleRate=44100;this.currentTime=0;this.state='suspended';this.destination=node();if(mono)this.createStereoPanner=undefined;}
    resume(){if(this.state==='closed')return Promise.reject(new Error('device is closed'));this.state='running';return quiet()}
    suspend(){return new Promise(done=>later(()=>{this.state='suspended';done()},22))}
    close(){this.state='closed';return quiet()}
    createGain(){return Object.assign(node(),{gain:param(1)})}
    createBiquadFilter(){return Object.assign(node(),{frequency:param(350),gain:param(),Q:param(1)})}
    createStereoPanner(){pans++;return Object.assign(node(),{pan:param()})}
    createConvolver(){return node()}
    createDelay(){return Object.assign(node(),{delayTime:param()})}
    createChannelMerger(){return node()}
    createBuffer(ch,n,sr){const a=Array.from({length:ch},()=>new Float32Array(n));return{duration:n/sr,getChannelData:i=>a[i],copyToChannel:(x,i)=>a[i].set(x)}}
    createBufferSource(){const c=this;return Object.assign(node(),{loop:false,playbackRate:param(1),start(t){starts++;this.end=this.loop?Infinity:t+this.buffer.duration/this.playbackRate.value;assert(Number.isFinite(t));if(Math.abs(this.buffer.duration-.516)<.001){steps++;for(const a of this.to)for(const b of a.to){if(b.pan)footMask|=b.pan.value<0?1:2;}}sources.add(this);maxAlive=Math.max(maxAlive,sources.size)},stop(){sources.delete(this);if(c.state==='closed')throw new Error('device already closed');}})}
  }
  const sky={THREE:T,AudioContext:Context,MeadowGrass:global.MeadowGrass,requestIdleCallback:fn=>later(()=>fn({didTimeout:false,timeRemaining:()=>2}),7),cancelIdleCallback:clear};
  const math=Object.create(Math); math.random=()=>.615313;
  vm.runInNewContext(source,{window:sky,document,Math:math,performance,setTimeout:later,clearTimeout:clear});
  const data=forestLayout(ground,{x:-.44,y:.69,z:-.57},quality==='low');sky.MeadowTreePositions=data.active;
  const w=new Walker(new T.PerspectiveCamera(),ground,false);w.trunks=new Trunks(data.active);
  const c={THREE:T,mobile,quality,camera:w.camera,player:w.player,terrain:ground,treeShade:data.shade,dragonfly:{active:false}};
  const a=sky.MeadowAudio.build(c);
  async function advance(ms){const end=now+ms;while(now<end){let at=end,next;for(const [k,v] of timers)if(v.at<=at){next=k;at=v.at;}if(ct?.state==='running')ct.currentTime+=(at-now)/1000;now=at;if(ct)for(const s of sources){if(s.end<=ct.currentTime){sources.delete(s);s.onended?.();}}if(next!=null){const t=timers.get(next);timers.delete(next);t.fn();await Promise.resolve();}}await Promise.resolve();await Promise.resolve();}
  return {a,w,c,sky,advance,document,loseDevice(){ct.state='closed';},show(hidden){document.hidden=hidden;listeners.get('visibilitychange')?.();}, get clock(){return now/1000;},get state(){return ct?.state;},stats:()=>({contexts,starts,steps,footMask,pans,maxAlive,remainingSources:sources.size,timers:timers.size,listeners:listeners.size,bad,treeCount:sky.MeadowTreePositions.length})};
}
(async()=>{for(const cfg of [['high',false,false],['low',true,false],['low',true,true]]){
  const t=fixture(...cfg);await t.advance(2200);assert.equal(t.stats().contexts,0,'no AudioContext without a gesture');
  assert(await t.a.start());await t.advance(4800);assert.equal(t.state,'running');
  for(let i=0;i<7200;i++){
    const dt=(i%113===0?102:1000/30)*.001;
    if(i>0&&i%1000===0)t.w.jump(viewPresets[(i/1000)%4|0]);
    const input={...ZERO,forward:i%211<181?1:0,run:i%380<90,crouch:i%797<65,lookX:(i%351>328?.54:0),right:i%531>495?.4:0};
    t.w.update(dt,input);const eye=t.w.camera.position; Object.assign(t.c.dragonfly,{active:i%503<76,x:eye.x+(i%76-38)*.071,y:eye.y+.1,z:eye.z-.55,speed:2.6});
    await t.advance(dt*1000);t.a.update(dt,t.clock);
  }
  const prev=t.stats();assert(prev.steps>150);assert(prev.maxAlive<27);assert(!prev.bad);
  if(!cfg[2]) {
    assert(prev.pans<=26,'panners must not accumulate with each step');
    assert.equal(prev.footMask,3,'both left and right foot contacts should be routed');
  } else assert.equal(prev.pans,0,'mono fallback must not allocate stereo panners');
  for(let j=0;j<90;j++){
    t.a.setMuted(true);await t.advance(j%3===0?115:37);t.a.setMuted(false);
    t.a.setPaused(true);await t.advance(j%2===0?71:118);t.a.setPaused(false);
    if(j%5===0){t.show(true);await t.advance(115);t.show(false);}await t.advance(27);t.a.update(.027,t.clock);
    assert.equal(t.state,'running','stale pause must not silence resumed audio');
  }
  t.a.setPaused(true);await t.advance(165);assert.equal(t.state,'suspended');t.a.setPaused(false);await t.advance(25);assert.equal(t.state,'running');
  t.a.setVolume(0);await t.advance(160);assert.equal(t.state,'suspended');t.show(true);t.a.setVolume(.6);await t.advance(155);assert.equal(t.state,'suspended');t.show(false);await t.advance(24);assert.equal(t.state,'running');
  const beforeRetry=t.stats();t.loseDevice();t.a.update(.03,t.clock);
  assert.equal(t.stats().contexts,beforeRetry.contexts,'no automatic replacement without a gesture');
  assert(await t.a.start(),'a gesture must reopen a closed device');await t.advance(2200);
  assert.equal(t.state,'running');assert.equal(t.stats().contexts,beforeRetry.contexts+1);
  t.a.dispose();await t.advance(200);const out=t.stats();assert.equal(t.state,'closed');assert.equal(out.remainingSources,0);assert.equal(out.timers,0);assert.equal(out.listeners,0);assert.equal(out.bad,0);console.log(cfg.join('/'),JSON.stringify(out));
}})().catch(e=>{console.error(e);process.exit(1)});
