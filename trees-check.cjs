/*
 * Offline structural smoke test, no renderer or npm dependencies.
 * Run with "node trees-check.cjs" from the source bundle.
 */
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const root=path.resolve(process.argv[2]||path.join(__dirname,'dist'));
global.window=globalThis;
require(path.join(root,'terrain.js'));
require(path.join(root,'trees-atlas.js'));
const {
  treeSkeleton,makeSprig,forestLayout,FORM,SUN,add,dot,cross,length,sprayPoint,shootBoxes,nearShootBox,SHOOT_BLOCK,rand
}=require(path.join(root,'trees.js'));
const atlas=window.MeadowTreeAtlas, terrain=window.MeadowTerrain;
const sun={x:SUN[0],y:SUN[1],z:SUN[2]};
const finite=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
function close(x,y,tol=1e-8){return Math.abs(x-y)<=tol;}
function texture(key) {
  const match=atlas[key]?.match(/^data:image\/webp;base64,([a-z0-9+=/]+)$/i);
  assert(match,'Missing embedded WebP: '+key);
  const bytes=Buffer.from(match[1],'base64');
  assert.equal(bytes.toString('ascii',0,4),'RIFF');
  assert.equal(bytes.toString('ascii',8,12),'WEBP');
  assert.equal(bytes.readUInt32LE(4),bytes.length-8,'Truncated '+key);
}
for(const tag of ['crown','bunch','leaflets','terminals','tissue','bark'])texture(tag);
assert.equal(atlas.visibility.length,17,'Unexpected prototype count');
let stems=0,probes=0,blades=0;
for(let type=0;type<FORM.length;type++)for(let variant=0;variant<(type===0?11:10);variant++) {
  const s=makeSprig(type,variant);
  assert(s.leaves.length>0&&s.twig.length>0);
  for(const leaf of s.leaves){
    assert(finite(leaf.p)&&finite(leaf.dir)&&finite(leaf.side));
    assert(length(cross(leaf.dir,leaf.side))>1.e-6,'Zero-area leaf');
    assert(leaf.phase>=0&&leaf.phase<1&&leaf.tone>0);
    blades++;
  }
  for(const twig of s.twig){
    assert(finite(twig.p)&&finite(twig.q));
    assert(twig.r>0&&twig.s>0);
  }
}
for(let slot=0;slot<atlas.visibility.length;slot++){
  const shape=treeSkeleton(slot<8?slot:slot+8);
  const bytes=Buffer.from(atlas.visibility[slot],'base64');
  assert.equal(bytes.length,shape.sprays.length*5,'Mismatched sky / four solar exposures for model '+slot);
  const seen=new Set();
  for(const tuft of shape.tufts){
    assert(tuft.count>0);
    for(let i=tuft.first;i<tuft.first+tuft.count;i++){
      assert(!seen.has(i),'A shoot was assigned to two parents');
      seen.add(i);
      const s=shape.sprays[i];
      assert(finite(s.p)&&finite(s.dir)&&finite(s.side));
      assert(close(dot(s.dir,s.dir),1)&&close(dot(s.side,s.side),1));
      assert(close(dot(s.dir,s.side),0),'Non-orthogonal branch frame');
      assert(s.l>0&&s.width>0&&s.stagger>=0&&s.stagger<=1);
      const tip=sprayPoint(s,[0,1,0]),check=add(s.p,s.dir,s.l);
      assert(tip.every((x,j)=>close(x,check[j])),'Detached terminal socket');
      probes++;
    }
  }
  assert.equal(seen.size,shape.sprays.length,'Missing tuft');
  for(const limb of shape.wood) {
    assert.equal(limb.pts.length,limb.widths.length);
    assert(limb.pts.length>=2&&limb.pts.every(finite));
    assert(limb.widths.every(r=>Number.isFinite(r)&&r>0));
    stems++;
  }
}
const high=forestLayout(terrain,sun,false),low=forestLayout(terrain,sun,true);
assert(high.all.length>=low.all.length);
assert.equal(high.active.length,low.active.length,'Quality changed physical tree count');
let layerCount=0;
for(let i=0;i<high.active.length;i++) {
  const a=high.active[i],b=low.active[i];
  for(const k of ['x','z','y','r','angle','h','k','trunk']) {
    assert(Number.isFinite(a[k])&&a[k]===b[k],'Quality changed tree '+i+' '+k);
  }
  assert(a.trunk>0&&a.trunk<a.r&&a.h>0);
  assert(Math.abs(a.y-terrain.height(a.x,a.z))<=.061,'Floating tree '+i);
  if(a.layered)layerCount++;
}
assert(layerCount>=1,'Missing staggered regrowth');
// All three sparse edge shapes must remain present in both the geometric
// band and its dedicated proxy atlas. A signed X-frame points down for the
// long pendant extension, keeping blades on their own parent under yaw.
const rim=treeSkeleton(0).sprays.filter(s=>s.atlas>=8);
assert.deepEqual([...new Set(rim.map(s=>s.atlas))].sort((a,b)=>a-b),[8,9,10]);
for(const shoot of rim.filter(s=>s.atlas===10)){
  assert(shoot.side[1]<-.1,'Mature blade no longer falls under gravity');
}
const hanging=makeSprig(0,10);
assert.equal(hanging.leaves.length,6);
assert(hanging.leaves.every(leaf=>hanging.twig.some(t=>t.q===leaf.p)),'Detached hanging petiole');
// The broad phase must not change which branches are represented in 3D,
 // even on anisotropically scaled, rotated trees and at the sphere boundary.
const random=rand(19815);
for(let sample=0;sample<12;sample++){
  const shape=treeSkeleton(sample===11?24:sample%8);
  const boxes=shootBoxes(shape.sprays);
  const width=random(.31,1.43),tall=random(.24,1.37),radius=random(1.35,6.1);
  const angle=random(-Math.PI,Math.PI),ca=Math.cos(angle),sa=Math.sin(angle);
  for(let trial=0;trial<20;trial++){
    const p=shape.sprays[Math.floor(random(0,shape.sprays.length))].p;
    const ex=p[0]+random(-4,4),ey=p[1]+random(-3,3),ez=p[2]+random(-4,4);
    for(let k=0;k<shape.sprays.length;k++){
      const q=shape.sprays[k].p, dx=(q[0]-ex)*width,dz=(q[2]-ez)*width,dy=(q[1]-ey)*tall;
      const wx=ca*dx+sa*dz,wz=ca*dz-sa*dx;
      const box=6*Math.floor(k/SHOOT_BLOCK);
      if(wx*wx+wz*wz+dy*dy<=radius*radius)
        assert(nearShootBox(boxes,box,ex,ey,ez,width*width,tall*tall,radius*radius),'Lost socket at rotated box boundary');
    }
  }
}
const first=high.active[0];
assert(first.x===88&&first.z===-5&&first.type===0,'Lost hornbeam viewpoint');
assert(high.shade(0,25)<.2&&high.shade(first.x,first.z)>.2);
console.log('Forest OK:',atlas.visibility.length,'prototypes,',stems,'limbs,',probes,
  'shoot sockets,',blades,'terminal blade variants,',high.active.length,'interactive trees,',
  high.all.length,'high /',low.all.length,'low world trees.');

// Exercise the browser-side update path without a native canvas. Use the
// bundled Three geometry, matrices and actual preset cameras. This catches
// camera-cache, LOD and missing shadow-input regressions but does not compile
// shaders, decode WebP content or substitute for GPU image comparisons.
async function updateSmoke(){
  const Three=require(path.join(root,'vendor','three.min.js'));
  const {Walker,viewPresets}=require(path.join(root,'game.js'));
  class Textures {
    load(url,onLoad){
      assert(url.startsWith('data:image/webp;base64,'));
      const texture=new Three.Texture();
      queueMicrotask(()=>onLoad(texture));
      return texture;
    }
  }
  const THREE={...Three,TextureLoader:Textures};
  for(const quality of ['high','low']) {
    const isHigh=quality==='high';
    let cropPasses=0;
    const renderer={
      capabilities:{maxTextureSize:2048,maxAttributes:isHigh?16:12,isWebGL2:isHigh},
      getContext:()=>({getContextAttributes:()=>({antialias:true})}),
      shadowMap:{enabled:true,needsUpdate:true},autoClear:true,
      setRenderTarget(){},getRenderTarget(){return null;},
      getClearAlpha(){return 1;},getClearColor(c){return c.set(0);},setClearColor(){},
      getScissorTest(){return false;},setScissorTest(){},
      render(scene,camera){
        assert(scene.children.some(p=>p.visible&&p.count>0),'Empty fine shadow pass');
        assert(camera.projectionMatrix.elements.every(Number.isFinite));
        cropPasses++;
      }
    };
    const scene=new Three.Scene(),camera=new Three.PerspectiveCamera(58,16/9,.06,4600);
    const walker=new Walker(camera,terrain,false);
    const context={THREE,renderer,camera,scene,terrain,quality,mobile:false};
    const forest=window.MeadowTrees.build(context);
    try {
      await forest.ready;
      forest.warmup?.();
      for(const preset of [1,2,4,1,3,2]){
        walker.jump(viewPresets[preset-1]);
        forest.update(.016,preset*.1);
        assert(renderer.shadowMap.enabled,'Fine map did not restore shadow state');
        let draws=0;
        scene.traverseVisible(obj=>{
          if(!obj.geometry)return;
          if(obj.isInstancedMesh){
            assert(obj.count>=0&&obj.count<=obj.instanceMatrix.count,'Instance buffer overflow');
            if(!obj.count)return;
          }
          assert(obj.geometry.boundingSphere?.radius>0,'Missing bounds');
          draws++;
        });
        assert(draws>0,'Empty tree draw list at preset '+preset);
      }
      for(const pitch of [1.565,-1.565])for(const yaw of [0,Math.PI]){
        camera.rotation.set(pitch,yaw,0,'YXZ');
        forest.update(.016,.81);
      }
      assert.equal(cropPasses>0,isHigh,'Fine shadow path not exercised as intended');
      console.log(quality+' CPU scene updates OK, '+cropPasses+' fine light passes');
    } finally {forest.dispose();}
    assert.equal(scene.children.length,0);
    assert.equal(window.MeadowTreePositions.length,0);
  }
}
updateSmoke().catch(err=>{console.error(err);process.exitCode=1;});
