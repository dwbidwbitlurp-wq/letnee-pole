/*
 * Compare two terrain implementations that are expected to retain the same
 * ground shape/planting. No browser, original photos or external packages.
 * node checks/terrain-equivalence.cjs <old project|dist> <new project|dist> [both|high|low] [frames]
 * An intentional change of terrain geometry/planting needs its own baseline.
 * This models draw buffers and Three r160's upload ranges, not a GPU frame rate.
 */
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const [from,to,q='both',limit='480']=process.argv.slice(2);
if(!from||!to||!['both','high','low'].includes(q)||!Number.isInteger(+limit)||+limit<24) {
  console.error('Usage: node checks/terrain-equivalence.cjs <old project|dist> <new project|dist> [both|high|low] [frames >=24]');process.exit(2);
}
function directory(p) {
  const d=path.resolve(p);return fs.existsSync(path.join(d,'terrain.js'))?d:path.join(d,'dist');
}
const roots=[directory(from),directory(to)];
const T=require(path.join(roots[1],'vendor/three.min.js'));
function build(dir,quality) {
  const globals={console,window:{}};
  const source=fs.readFileSync(path.join(dir,'terrain.js'),'utf8');
  // Run in this realm so typed arrays match the renderer's native constructors.
  const land=new vm.Script('(function(window){'+source+';return window.MeadowTerrain;})').runInThisContext()(globals.window);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(58,1.71,.075,5500);
  const ctx={THREE:T,scene,camera,quality,treeShade:(x,z)=>Math.min(.97,
    land.forest(x,z)*(.64+.31*Math.sin(.53*x-.28*z))+.1*(1+Math.sin(.21*x-.30*z)))};
  const comp=land.build(ctx);
  const ground=scene.getObjectByName('Pasture / hillside contours'),litter=scene.getObjectByName('Near ground / windfall');
  const fringe=scene.getObjectByName('Bent seed heads / outer pasture');
  assert.ok(ground&&litter&&fringe,'Terrain groups not found in '+dir);
  const hardware=new Map();for(const mesh of ground.children) {
    const a=mesh.geometry.index;if(!hardware.has(a))hardware.set(a,{array:a.array.slice(),version:0});
  }
  return {land,camera,comp,ground,litter,fringe,hardware,stats:{bytes:0,ranges:0,fringeInstances:0,openLitterBytes:0,peakLitterBytes:0}};
}
function updateHardware(s,attr) {
  const gpu=s.hardware.get(attr);if(gpu.version===attr.version)return gpu.array;
  const bytes=attr.array.BYTES_PER_ELEMENT,ranges=attr.updateRanges;
  if(ranges&&ranges.length)for(const {start,count} of ranges){
    gpu.array.set(attr.array.subarray(start,start+count),start);
    s.stats.ranges++;s.stats.bytes+=count*bytes;
  } else {gpu.array.set(attr.array);s.stats.ranges++;s.stats.bytes+=attr.array.byteLength;}
  attr.clearUpdateRanges?.();attr.onUploadCallback?.();gpu.version=attr.version;return gpu.array;
}
function equalSlice(a,startA,b,startB,n,what) {
  assert.ok(n>=0 && startA+n<=a.length && startB+n<=b.length,what+' exceeds allocation');
  assert.equal(a.BYTES_PER_ELEMENT,b.BYTES_PER_ELEMENT,what+' type');
  const bytes=n*a.BYTES_PER_ELEMENT;
  const aa=Buffer.from(a.buffer,a.byteOffset+startA*a.BYTES_PER_ELEMENT,bytes);
  const bb=Buffer.from(b.buffer,b.byteOffset+startB*b.BYTES_PER_ELEMENT,bytes);
  assert.ok(aa.equals(bb),what);return bytes;
}
function route(i) {
  const leg=Math.floor(i/60)%8,j=i%60;
  if(leg===0)return [0,25,.03*j,.22*Math.sin(j*.1),1.6];
  if(leg===1)return [3*Math.sin(j*.05),25-j*.33,.22*Math.sin(j*.06),-.24,1.6];
  if(leg===2)return [26,-150,j*.09,-.64+.24*Math.cos(j*.08),.61];
  if(leg===3)return [26-j*.35,-150-j*.14,.38*Math.sin(j*.08),-.7,1.6];
  if(leg===4)return [86.5,1.2,.732+.014*j,.328,1.6];
  if(leg===5)return [130*Math.sin(i*1.95),-143+178*Math.cos(i*1.13),i*.855,.86*Math.sin(i*.612),.61];
  if(leg===6)return [-3,-101,.017*j,.21,1.6];
  return [-80+37*Math.sin(j*.07),-84+46*Math.cos(j*.085),j*.173,.47*Math.sin(j*.054),1.6];
}
function attributesSize(g) {return g.index.array.byteLength+Object.values(g.attributes).reduce((n,a)=>n+a.array.byteLength,0);}
function attributeView(g,key) {
  const a=g.getAttribute(key);
  if(a.isInterleavedBufferAttribute){assert.equal(a.data.stride,a.itemSize);return [a.data.array,a.offset,a.itemSize];}
  return [a.array,0,a.itemSize];
}
for(const quality of q==='both'?['high','low']:[q]){
  const [a,b]=roots.map(d=>build(d,quality));let indexValues=0,attributeBytes=0,submitted=0;
  try {
    for(let i=0;i<+limit;i++){
      const [x,z,yaw,pitch,alt]=route(i), y=a.land.height(x,z);
      assert.equal(y,b.land.height(x,z),'Different terrain height at pose '+i);
      for(const s of [a,b]){
        const c=s.camera;c.position.set(x,y+alt+.035*Math.sin(i*.17),z);c.rotation.set(pitch,yaw,0,'YXZ');
        c.updateMatrixWorld();s.comp.update(1/60,i/60);
        const allocated=s.litter.children.reduce((sum,m)=>sum+attributesSize(m.geometry),0);
        if(i===Math.min(50,+limit-1))s.stats.openLitterBytes=allocated;
        s.stats.peakLitterBytes=Math.max(s.stats.peakLitterBytes,allocated);
      }
      // Multiple camera updates can happen without any deferred GPU write
      // arriving. Do not clear the pending ranges until a buffer is drawn.
      if(i%53>=42||i%127>=111)continue;submitted++;
      assert.equal(a.ground.children.length,b.ground.children.length);
      for(let k=0;k<a.ground.children.length;k++){
        const m=a.ground.children[k],n=b.ground.children[k];assert.equal(m.visible,n.visible,'Ground cull '+i+'/'+k);if(!m.visible)continue;
        const g=m.geometry,h=n.geometry;assert.deepEqual(g.drawRange,h.drawRange);
        const x=updateHardware(a,g.index),y=updateHardware(b,h.index),{start,count}=g.drawRange;
        equalSlice(x,start,y,start,count,'Packed ground '+i+'/'+k);indexValues+=count;
      }
      assert.equal(a.litter.children.length,b.litter.children.length);
      for(let k=0;k<a.litter.children.length;k++){
        const m=a.litter.children[k],n=b.litter.children[k],g=m.geometry,h=n.geometry;
        assert.equal(m.name,n.name);assert.equal(m.visible,n.visible);if(!m.visible)continue;
        assert.deepEqual(g.drawRange,h.drawRange);const {start,count}=g.drawRange;if(!count)continue;
        equalSlice(g.index.array,start,h.index.array,start,count,'Windfall indices '+i+'/'+k);
        let last=-1;for(let j=start;j<start+count;j++)last=Math.max(last,g.index.array[j]);
        for(const [key,v] of Object.entries(g.attributes))attributeBytes+=equalSlice(v.array,0,h.attributes[key].array,0,(last+1)*v.itemSize,'Windfall '+key+' '+i+'/'+k);
      }
      assert.equal(a.fringe.children.length,b.fringe.children.length);
      for(let k=0;k<a.fringe.children.length;k++){
        const m=a.fringe.children[k],n=b.fringe.children[k];
        assert.equal(m.visible,n.visible,'Fringe cull '+i+'/'+k);if(!m.visible)continue;
        const g=m.geometry,h=n.geometry;
        const base=g.userData.swardBase||0,next=h.userData.swardBase||0;
        assert.ok(next>=base&&next+h.instanceCount<=base+g.instanceCount,'New fringe range outside original');
        for(const key of ['shoot','blade','tone']){
          const [old,offset,d]=attributeView(g,key),[fresh,shift,dd]=attributeView(h,key);assert.equal(d,dd);
          equalSlice(old,offset+(next-base)*d,fresh,shift,h.instanceCount*d,'Fringe '+key+' '+i+'/'+k);
        }
        a.stats.fringeInstances+=g.instanceCount;b.stats.fringeInstances+=h.instanceCount;
      }
    }
    console.log(JSON.stringify({quality,poses:+limit,submitted,groundIndicesCompared:indexValues,windfallAttributeBytesCompared:attributeBytes,old:a.stats,new:b.stats}));
  } finally {a.comp.dispose();b.comp.dispose();}
}
