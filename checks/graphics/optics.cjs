/* Offscreen regression scenes for near-foliage solar glare. No photographs. */
const assert=require('node:assert/strict'),path=require('node:path');
const src=path.resolve(process.env.MEADOW_SRC||__dirname+'/../../dist'),{setup,C}=require('./gl.cjs');
const T=global.THREE=require(src+'/vendor/three.min.js');global.window=global;global.self=global;
const {SunGlint}=require(src+'/game.js');
const W=Number(process.env.W||480),H=Number(process.env.H||270),aa=process.env.AA!=='0',gl=setup(W,H,aa);
global.WebGL2RenderingContext=class {static [Symbol.hasInstance](o){return o===gl;}};global.requestAnimationFrame=()=>1;global.cancelAnimationFrame=()=>{};
const canvas=C.createCanvas(W,H);canvas.style={};canvas.addEventListener=canvas.removeEventListener=canvas.setAttribute=()=>{};gl.canvas=canvas;
global.document={createElementNS:(_,n)=>{assert.equal(n,'canvas');return C.createCanvas(1,1);}};
const r=new T.WebGLRenderer({canvas,context:gl,alpha:false,antialias:aa});r.setSize(W,H,false);
const cam=new T.PerspectiveCamera(Number(process.env.FOV||58),W/H,.075,5500),dir=new T.Vector3(-.44,.69,-.57).normalize(),side=new T.Vector3();
cam.position.set(0,1.6,0);cam.lookAt(cam.position.clone().add(dir));cam.updateMatrixWorld(true);side.set(1,0,0).applyQuaternion(cam.quaternion);
const scene=new T.Scene();scene.background=new T.Color(0xf4f5eb);
const shape=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({color:0x151b08,side:T.DoubleSide}));
scene.add(shape);shape.quaternion.copy(cam.quaternion);
const crown={x:dir.x*8,z:dir.z*8,y:-1,h:14,r:3};
let sun=1;
const ctx={renderer:r,camera:cam,scene,sunDirection:dir,trees:{trees:[crown]},sky:{sunTransmittance:()=>sun}};
const optical=new SunGlint(ctx);assert.equal(optical.enabled,true);
let t=0;
function occlude(kind) {
 shape.visible=kind!=='open';const dist=kind==='far'?40:8;
 const width=kind==='far'?5:1.0;shape.scale.set(width,width,1);
 shape.position.copy(cam.position).addScaledVector(dir,dist);
 if(kind==='partial'||kind==='far')shape.position.addScaledVector(side,width*.5);
 shape.updateMatrixWorld(true);
}
function tick() {t+=1/60;optical.update(1/60,t);r.render(scene,cam);gl.finish();}
function pixels() {const b=Buffer.alloc(W*H*4);gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,b);return b;}
function contrast() {
 const before=pixels(),old=optical.halo.visible;optical.halo.visible=false;r.render(scene,cam);gl.finish();const after=pixels();optical.halo.visible=old;
 let cnt=0,peak=0;for(let i=0;i<before.length;i++){const d=Math.abs(before[i]-after[i]);if(d){cnt++;peak=Math.max(peak,d);}}
 assert.equal(gl.getError(),0);return {cnt,peak};
}
function run(label,kind,expect,options={}) {
 if(!options.transition){optical.reset();optical.checked.set(1e8,1e8,1e8);t+=1;}
 ctx.trees.trees=options.noTree?[]:[crown];sun=options.cloud?0:1;occlude(kind);
 for(let i=0;i<(options.transition?1:13);i++)tick();
 const {cnt,peak}=contrast();
 console.log(label,'coverage',optical.coverage.toFixed(3),'strength',optical.power.value.toFixed(3),'differingChannels',cnt,'peak',peak);
 if(expect)assert.ok(cnt>40&&peak>6,label+' should show near-aperture scatter');
 else assert.equal(cnt,0,label+' must remain identical with glare disabled');
}
run('open meadow','open',false,{noTree:true});run('open sky beside tree','open',false);
run('near partial aperture','partial',true);run('first open frame after partial','open',false,{transition:true});
run('near partial aperture again','partial',true);run('first fully closed frame after partial','closed',false,{transition:true});run('full canopy','closed',false);
run('far occluder','far',false);run('interposed cloud','partial',false,{cloud:true});run('no near canopy','partial',false,{noTree:true});
optical.dispose();shape.geometry.dispose();shape.material.dispose();r.dispose();console.log('PASS near-canopy solar glare; open, closed and distant ray paths stay unchanged.');
