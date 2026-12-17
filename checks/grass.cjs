/*
 * Offline vegetation regression checks. Requires Node.js and the game's own
 * dist/ folder only; no image files, GPU, extra packages or network.
 *
 *   node checks/grass.cjs                         # current build, 222 frames
 *   node checks/grass.cjs --quick                 # short local check
 *   node checks/grass.cjs dist ../meadow-old/dist # compare old/new slope maps
 *
 * To compare commits without changing the working tree:
 *   git worktree add --detach ../meadow-old <older-commit>
 *   node checks/grass.cjs dist ../meadow-old/dist
 *
 * This checks the CPU data, the exact encoded geometry at the LOD boundary,
 * and patch streaming. It does NOT measure frame rate or render a screenshot.
 */
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict');
const {performance}=require('node:perf_hooks');
const args=process.argv.slice(2),dirs=args.filter(s=>!s.startsWith('--'));
const quick=args.includes('--quick');
const current=path.resolve(dirs[0]||path.join(__dirname,'../dist'));
const old=dirs[1]?path.resolve(dirs[1]):null;
const T=require(path.join(current,'vendor/three.min.js'));
const noop=()=>{};
function canvas() {
  // Atlas drawing has no bearing on the world-space roots or their LOD.
  const context=new Proxy({
    createLinearGradient:()=>({addColorStop:noop}),
    createRadialGradient:()=>({addColorStop:noop})
  },{get:(obj,key)=>obj[key]||noop});
  return {width:0,height:0,getContext:()=>context};
}
function load(dist) {
  const box={console,performance,document:{createElement:canvas}};
  box.window=box;box.self=box;vm.createContext(box);
  vm.runInContext(fs.readFileSync(path.join(dist,'terrain.js'),'utf8'),box);
  // Inspect the exact private helpers used by the game, only in this test
  // VM. No diagnostic globals or alternate code paths are shipped to players.
  const source=fs.readFileSync(path.join(dist,'grass.js'),'utf8');
  const end=source.lastIndexOf('})(window);');
  assert.ok(end>=0,'Unrecognised grass module; update the test loader');
  const hooks='world.grassChecks={crown,grade:groundGrade,arch:(typeof archRibbon==="function"?archRibbon:null)};\n';
  vm.runInContext(source.slice(0,end)+hooks+source.slice(end),box);
  return {api:box.MeadowGrass,helpers:box.grassChecks,land:box.MeadowTerrain};
}
const now=load(current),prior=old?load(old):null;
function faceBag(positions,indices) {
  const vertices=[];
  for(let i=0;i<positions.length;i+=3)
    vertices.push(Array.from(new Float32Array(positions.slice(i,i+3))).join(','));
  const faces=[];
  for(let i=0;i<indices.length;i+=3) {
    const a=vertices[indices[i]],b=vertices[indices[i+1]],c=vertices[indices[i+2]];
    if(a===b||a===c||b===c)continue;
    // Rotate, but do not reverse, winding. Include multiplicity.
    faces.push([a+';'+b+';'+c,b+';'+c+';'+a,c+';'+a+';'+b].sort()[0]);
  }
  return faces.sort();
}
function geometry() {
  const g=now.helpers;
  assert.ok(g.arch,'Pass the current dist first and the old dist second');
  for(const [name,hi,lo] of [
    ['buttercup',g.crown(false,true),g.crown(false)],['crossing blade',g.arch(true),g.arch()]
  ]) {
    assert.equal(hi.positions.length,hi.collapse.length);
    assert.deepEqual(faceBag(hi.collapse,hi.indices),faceBag(lo.positions,lo.indices));
    console.log('PASS geometry:',name,hi.indices.length/3,'→',lo.indices.length/3,'triangles; same oriented faces and attributes at handover.');
  }
}
function referenceGrade(land) {
  // Original centimetre-scale slope query on the globally aligned 2 m grid.
  const width=320,height=352,data=new Uint8Array(width*height*4);
  const channel=d=>Math.round(255*Math.max(0,Math.min(1,.5+.25*d)));
  for(let j=0;j<height;j++)for(let i=0;i<width;i++) {
    const x=2*i-320,z=2*j-480,k=4*(i+j*width);
    data[k]=channel(land.height(x+1,z)-land.height(x-1,z));
    data[k+1]=channel(land.height(x,z+1)-land.height(x,z-1));
  }
  return {image:{data,width,height}};
}
function read(g,x,z,ch) {
  const tex=g.texture||g, im=tex.image, origin=g.origin;
  const u=Math.max(0,Math.min(im.width-1,(x-(origin?origin.x:-320))/2));
  const v=Math.max(0,Math.min(im.height-1,(z-(origin?origin.y:-480))/2));
  const i=Math.floor(u),j=Math.floor(v),fx=u-i,fz=v-j;
  const sample=(a,b)=>im.data[4*(Math.min(im.width-1,a)+Math.min(im.height-1,b)*im.width)+ch];
  return (1-fz)*((1-fx)*sample(i,j)+fx*sample(i+1,j))+
             fz*((1-fx)*sample(i,j+1)+fx*sample(i+1,j+1));
}
function gradients() {
  const terrain=now.land;let queries=0;
  const counted={height(x,z){queries++;return terrain.height(x,z);}};
  const grid=now.helpers.grade(T,counted);grid.update(0,25);
  assert.equal(queries,1024,'Initial local grade should sample only 16×16 nodes');
  const base=prior?prior.helpers.grade(T,terrain):referenceGrade(terrain);
  let seed=12345678,peak=0,n=0;
  const random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296;};
  for(let i=0;i<(quick?230:1950);i++) {
    const x=i<85?.116*i*Math.cos(i*.006):i<125?4+(i%2?.00001:-.00001):(random()-.5)*760;
    const z=i<85?25-.055*i+4*Math.sin(i*.012):i<125?28+(i%3?-.00001:.00001):random()*900-595;
    grid.update(x,z);base.update?.(x,z);
    for(let j=0;j<(quick?20:90);j++) {
      const angle=random()*2*Math.PI,radius=6*Math.sqrt(random());
      const px=x+Math.sin(angle)*radius,pz=z+Math.cos(angle)*radius;
      for(let ch=0;ch<2;ch++) {
        peak=Math.max(peak,Math.abs(read(grid,px,pz,ch)-read(base,px,pz,ch)));n++;
      }
    }
  }
  assert.ok(peak<1e-9,'Slope difference exceeds floating-point roundoff: '+peak);
  (grid.texture||grid).dispose?.();(base.texture||base).dispose?.();
  console.log('PASS ground:',n,'bilinear channel checks, max difference',peak.toExponential(2),'of 255;',prior?'compared with supplied old grass source.':'compared with the original full lattice.');
}
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=(a,b,v)=>{const x=clamp((v-a)/(b-a));return x*x*(3-2*x);};
function gate(q,x,z) {
  const d=Math.hypot(q.x-x,q.z-z)*(.945+.11*q.phase),r=q.range;
  const outer=1-smooth(r.x,r.y,d);
  return r.w?outer*smooth(r.z,r.w,d):outer;
}
function route(quality) {
  const camera={position:new T.Vector3(0,1.6,25),isCamera:false};
  // See the whole circle to separate actual stream admission/removal from
  // ordinary occlusion or turning a plant behind the camera.
  const ctx={THREE:T,camera,quality,terrain:now.land,scene:new T.Scene(),viewRevision:0};
  const grass=now.api.build(ctx),names=['crossing flag leaves','buttercups'],coarse=[5,33];
  const curr=[new Map(),new Map()],prev=[new Map(),new Map()];
  let px=0,pz=25,moves=0,loads=0,drops=0,maxGate=0;
  const frames=quick?36:222;
  try {
    for(let i=0;i<frames;i++) {
      const a=i*.043,x=4.8*Math.sin(a)+.035*i,z=25-.078*i+2.6*(Math.cos(a)-1);
      camera.position.set(x,now.land.height(x,z)+1.2,z);grass.update(.06,i*.06);
      for(let k=0;k<2;k++) {
        const to=curr[k],from=prev[k];to.clear();
        for(const mesh of grass.group.children) {
          if(!mesh.visible||mesh.material.name!=='Meadow / '+names[k])continue;
          const geo=mesh.geometry,rows=geo.attributes.aRoot.data.array;
          const ints=new Uint32Array(rows.buffer,rows.byteOffset,rows.length);
          const fine=geo.index.count/3!==coarse[k],focus=mesh.material.uniforms.uFocus?.value;
          const range=mesh.material.uniforms.uRange.value;
          for(let j=0;j<geo.instanceCount;j++) {
            const p=j<<4,ux=rows[p],uz=rows[p+2],ph=rows[p+11],key=ints[p]+':'+ints[p+2];
            const q={x:ux,z:uz,phase:ph,range,fine},d=Math.hypot(ux-x,uz-z)+.095*ph;
            assert.ok(!to.has(key),'A root was emitted twice');to.set(key,q);
            assert.ok(!focus||fine||d>=focus.y-.00001,'Root switched detail before its vertices coincided');
            if(i) {
              const old=from.get(key);
              if(!old){loads++;maxGate=Math.max(maxGate,gate(q,px,pz));}
              else if(old.fine!==fine)moves++;
            }
          }
        }
        if(i)for(const [key,q] of from)if(!to.has(key)){
          drops++;maxGate=Math.max(maxGate,gate(q,x,z));
        }
        prev[k]=to;curr[k]=from;
      }
      px=x;pz=z;
    }
  } finally {grass.dispose();}
  assert.ok(loads>0&&drops>0,'Route did not cross a streaming boundary');
  assert.ok(maxGate<.006,'Patch appeared or disappeared within the shader’s visible range');
  console.log('PASS route:',quality,frames,'frames;',loads,'admissions,',drops,'removals,',moves,'detail changes; maximum admitted/removed visibility',maxGate.toFixed(5)+'.');
}
geometry();gradients();route('high');route('low');
