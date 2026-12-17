const path=require('path'),fs=require('fs'),{setup,C}=require('./gl.cjs');
const dir=path.resolve(process.env.MEADOW_SRC||__dirname+'/../../dist'),args=process.argv.slice(2);
const view=+(args[0]||1), W=+(process.env.W||480),H=+(process.env.H||270),out=args[1],cube=process.env.CUBE==='1',legacy=process.env.LEGACY==='1',quality=process.env.QUALITY||'high';
if(![1,2,3,4].includes(view)||!out||!(W>=96&&H>=96&&W<=4096&&H<=4096)||(cube&&(W!==H||view===3))){
 console.error('Usage: [W=480 H=270] node render.cjs VIEW OUTPUT.png; cubemaps require square dimensions and view 1, 2 or 4.');process.exit(2);
}
global.window=global;global.self=global;global.THREE=require(dir+'/vendor/three.min.js');const T=THREE;
const Game=require(dir+'/game.js');
const gl=setup(W,H,process.env.AA!=='0',legacy);
global.HTMLCanvasElement=C.Canvas;global.HTMLImageElement=C.Image;
C.Image.prototype.addEventListener=function(n,cb){this['on'+n]=cb;};
C.Image.prototype.removeEventListener=function(n,cb){if(this['on'+n]===cb)this['on'+n]=null;};
const makeCanvas=()=>{let c=C.createCanvas(1,1);c.style={};c.addEventListener=()=>{};c.removeEventListener=()=>{};c.setAttribute=()=>{};return c;};
global.document={createElementNS:(ns,n)=>global.document.createElement(n),createElement:n=>n==='canvas'?makeCanvas():new C.Image()};
global.Image=C.Image;global.requestAnimationFrame=()=>1;global.cancelAnimationFrame=()=>{};
if(!legacy)global.WebGL2RenderingContext=class {static [Symbol.hasInstance](o){return o===gl;}};
console.warn=(((warn)=>function(...a){if(!String(a[0]).includes('not supported'))warn(...a)})(console.warn));
for(const file of ['terrain-assets','sky-atlas','trees-atlas','terrain','sky','trees','grass'])require(dir+'/'+file+'.js');
(async()=>{
 const css=makeCanvas();css.width=W;css.height=H;gl.canvas=css;
 const ren=new T.WebGLRenderer({canvas:css,context:gl,antialias:process.env.AA!=='0',alpha:false,stencil:false,depth:true});
 ren.setSize(W,H,false);ren.outputColorSpace=T.SRGBColorSpace;ren.toneMapping=T.NoToneMapping;
 let errs=[];ren.debug.onShaderError=(gl,p,vs,fs)=>{const a=[gl.getProgramInfoLog(p),gl.getShaderInfoLog(vs),gl.getShaderInfoLog(fs)];errs.push(a.join(' '));console.error('shader',a.join(' '));};
 const cam=new T.PerspectiveCamera(58,W/H,.075,5500);
 const walker=new Game.Walker(cam,global.MeadowTerrain,false), place=Game.viewPresets[view-1];
 walker.jump(place); const ctx={THREE:T,camera:cam,renderer:ren,terrain:global.MeadowTerrain,scene:new T.Scene(),player:walker.player,quality,mobile:false,viewNumber:view,viewRevision:1};
 const lights=new Game.Daylight(ctx);
 const t0=performance.now(), ground=ctx.terrain.build(ctx);ctx.sky=global.MeadowSky.build(ctx);ctx.trees=global.MeadowTrees.build(ctx);ctx.grass=global.MeadowGrass.build(ctx);
 const fly=new Game.Visitor(ctx),glint=new Game.SunGlint(ctx);await Promise.all([ground,ctx.sky,ctx.trees,ctx.grass].map(x=>x.ready).filter(a=>a));
 console.log('scene',view,quality,'built',Math.round(performance.now()-t0),'ms',gl.getParameter(gl.RENDERER),'eye',cam.position.y);
 let poses=cube?[[0,0],[Math.PI,0],[-Math.PI/2,0],[Math.PI/2,0],[0,Math.PI/2],[0,-Math.PI/2]]:[[0,0]];
 const base=cam.quaternion.clone(),q=new T.Quaternion(),tm=+(process.env.TIME||0);
 let faces=[],fogDensity=ctx.scene.fog.density,fogColor=ctx.scene.fog.color.clone();
 for(let ix=0;ix<poses.length;ix++){
  const [yaw,pitch]=poses[ix];
  if(cube){cam.fov=90.32;cam.updateProjectionMatrix();cam.quaternion.copy(base).multiply(q.setFromEuler(new T.Euler(pitch,yaw,0,'YXZ')));cam.updateMatrixWorld(true);}
  const frame=(dt,j)=>{const t=cube?tm:tm+j*.000001;lights.follow(cam.position,t,j===0);
    if(cube){if(ix===0){fogDensity=ctx.scene.fog.density;fogColor.copy(ctx.scene.fog.color);}else{ctx.scene.fog.density=fogDensity;ctx.scene.fog.color.copy(fogColor);}}
    ground.update?.(dt,t);ctx.sky.update?.(dt,t);ctx.trees.update?.(dt,t);ctx.grass.update?.(dt,t);fly.update(dt,t,false);glint.update(dt||1/60,t);ren.render(ctx.scene,cam);gl.finish();};
  for(let j=0;j<(+(process.env.FRAMES||2));j++)frame(1/60,j);
  // The seven async aperture queries need completed depth before a glare
  // can be qualified. Bake the settled optical response, not the first
  // fraction of a title-screen frame. No sun is drawn over a clear disk.
  if(cube&&glint.inFrame&&glint.coverage>0&&glint.coverage<1)frame(.45,2);
  if(errs.length)throw Error(errs.join(';'));
  let raw=Buffer.alloc(W*H*4);
  gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,raw);let code=gl.getError();if(code)throw Error('GL error 0x'+code.toString(16));
  const top=Buffer.allocUnsafe(raw.length);for(let y=0;y<H;y++)raw.copy(top,(H-1-y)*W*4,y*W*4,(y+1)*W*4);
  const c=C.createCanvas(W,H);c.getContext('2d').putImageData(new C.ImageData(new Uint8ClampedArray(top),W,H),0,0);
  const png=c.encodeSync('png');if(cube){fs.writeFileSync(out+'.'+ix+'.png',png);let n=Math.min(W,ix===0?1536:(view===1&&ix===2?1088:896));
   const small=C.createCanvas(n,n);const p=small.getContext('2d');p.imageSmoothingEnabled=true;p.imageSmoothingQuality='high';p.drawImage(c,0,0,n,n);
   faces.push('data:image/webp;base64,'+small.encodeSync('webp',89).toString('base64'));}else fs.writeFileSync(out,png);
  console.log('frame',ix,ren.info.render.calls,ren.info.render.triangles,'programs',ren.info.programs.length,'png',png.length);
 }
 if(cube){
  const round=x=>Number(x.toFixed(3)),nearby=ctx.trees.trees.filter(t=>Math.hypot(t.x-place.x,t.z-place.z)<=56).map(t=>[t.x,t.z,t.r,t.h].map(round));
  const data={format:2,fov:90.32,yaw:place.yaw,pitch:place.pitch,x:place.x,z:place.z,eye:cam.position.y,nearby,faces};
  fs.writeFileSync(out,'/* Fallback-only 360° panorama from this game’s own GPU scene. */\n(window.MeadowPanoramas || (window.MeadowPanoramas = {}))['+view+'] = '+JSON.stringify(data)+';\n');
 }
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
