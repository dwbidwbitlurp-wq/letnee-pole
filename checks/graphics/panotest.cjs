const assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),C=require('@napi-rs/canvas');
const dist=path.resolve(process.env.DIST||__dirname+'/../../dist'),artdir=path.resolve(process.env.ARTDIR||dist), W=+process.env.W||480,H=+process.env.H||270;
global.window=global;global.self=global;const T=global.THREE=require(dist+'/vendor/three.min.js');const {Panorama,viewPresets}=require(dist+'/game.js');
global.Image=C.Image;global.document={createElement:n=>n==='canvas'?C.createCanvas(1,1):null};
(async()=>{
 const cam=new T.PerspectiveCamera(58,W/H,.075,5500),c=C.createCanvas(W,H),pano=new Panorama(c,cam,false);
 let tables=[];
 for(const a of [1,2,4]){let file=artdir+'/panorama-'+a+'.js'; if(fs.existsSync(file))require(file);}
 for(const raw of (process.env.VIEWS||'1,2,4,3,1').split(',')){
  const view=Number(raw),preset=viewPresets[view-1],key=view===3?1:view;
  await pano.open(view);pano.resize(W,H,1,'high');
  const art=global.MeadowPanoramas[key];cam.position.set(1e6,-1e6,1e6);cam.rotation.set(preset.pitch,preset.yaw,preset.tilt||0,'YXZ');cam.fov=preset.fov;cam.updateProjectionMatrix();pano.draw();pano.draw();
  assert.strictEqual(cam.position.y,art.eye);assert.strictEqual(cam.position.x,art.x);assert.strictEqual(cam.position.z,art.z);
  assert.strictEqual(global.MeadowTreePositions.length,art.nearby.length);
  assert.strictEqual(!!global.MeadowTreePositions.find(o=>o.h),!!art.nearby.find(o=>o[3]));
  const rgb=c.getContext('2d').getImageData(0,0,W,H).data;let sum=0;for(let i=1;i<rgb.length;i+=4)sum+=rgb[i];
  assert.ok(sum/(W*H)>12 && sum/(W*H)<250);
  if(process.env.OUT)fs.writeFileSync(process.env.OUT+'/pano'+view+'.png',c.encodeSync('png'));
  const trees=global.MeadowTreePositions,dist36=trees.filter(t=>Math.hypot(t.x-art.x,t.z-art.z)<36).length;
  tables.push([view,art.format,art.eye,trees.length,dist36,(sum/(W*H)).toFixed(2)]);
 }
 console.log('PASS view, format, eye m, 56 m trees, 36 m trees, mean G:',JSON.stringify(tables));
})().catch(err=>{console.error(err.stack);process.exitCode=1;});
