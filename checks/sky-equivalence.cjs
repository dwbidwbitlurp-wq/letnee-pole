/*
 * Offline regression checks for the moving weather and the canopy meter.
 * From the project root: node checks/sky-equivalence.cjs
 * Optional actual-GPU comparison, a standalone local HTML file:
 *   node checks/sky-equivalence.cjs --html sky-equivalence.html
 * Open the generated page in a WebGL-capable browser. No network, screenshots,
 * npm installation or external files are required by the generated page.
 */
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../dist');
global.window=globalThis;
const T=require(path.join(root,'vendor/three.min.js'));
require(path.join(root,'sky-atlas.js'));
const sky=require(path.join(root,'sky.js'));
const source=window.MeadowSkyAtlas;
let state=0x9a8b7c61;
const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
function checkRays(divisor,number){
 const vol=sky.medium(T,divisor,false),tex=sky.cirrus(T,vol),field=vol.data,mask=tex.image.data;
 const n=vol.width,h=vol.depth;
 // Verify the packed source occupancy, including the two minimum-altitude
 // levels. A missing occupied bit could otherwise make a ray skip density.
 if(divisor===1){
  const packed=Buffer.from(source.occupied,'base64'),actual=Buffer.alloc(3*8192);
  for(let k=0;k<h;k++)for(let z=0;z<n;z++)for(let x=0;x<n;x++){
   if(!field[((k*n+z)*n+x)*2])continue;
   const cell=((z*256/n)|0)*256+((x*256/n)|0),bit=1<<(cell&7),i=cell>>3;
   actual[i]|=bit;if(k>=8)actual[8192+i]|=bit;if(k>=14)actual[16384+i]|=bit;
  }
  assert.ok(actual.equals(packed),'Packed occupancy does not represent the live volume');
 }
 function distance(x,z,c){
  const u=x*256-.5,v=z*256-.5,iu=Math.floor(u),iv=Math.floor(v),fx=u-iu,fz=v-iv;
  const i=iu&255,j=iv&255,k=(i+1)&255,l=(j+1)&255;
  const a=mask[(j*256+i)*4+c]*(1-fx)+mask[(j*256+k)*4+c]*fx;
  const b=mask[(l*256+i)*4+c]*(1-fx)+mask[(l*256+k)*4+c]*fx;
  return a*(1-fz)+b*fz;
 }
 function density(x,z,height){
  // Looking for positive trilinear density; all eight input values are
  // non-negative. Include even zero-weight neighbours conservatively.
  const a=Math.floor((x-Math.floor(x))*n-.5),b=Math.floor((z-Math.floor(z))*n-.5);
  const i=(a+n)%n,ix=(i+1)%n,j=(b+n)%n,jz=(j+1)%n;
  const k=Math.floor(clamp(height*h-.5,0,h-1)),kt=Math.min(h-1,k+1);
  for(const p of [k,kt])for(const q of [j,jz]){
   const off=(p*n+q)*n;
   if(field[2*(off+i)]||field[2*(off+ix)])return true;
  }
  return false;
 }
 let tested=0,omitted=0;
 for(let r=0;r<number;r++){
  const elevation=.028+random()*.972,azimuth=2*Math.PI*random();
  const travel=620/(9600*elevation)*Math.sqrt(1-elevation*elevation);
  // Cross periodic borders, sample arbitrary wind shears, and include both
  // extrema of the updraft that maps physical heights to texture layers.
  const x0=8*random()-4,z0=8*random()-4,ax=travel*Math.cos(azimuth),az=travel*Math.sin(azimuth);
  const dx=ax+(random()-.5)*.011,dz=az+(random()-.5)*.011;
  const growth=r%17===0?.378:r%19===0?-.522:-.522+.90*random();
  const steps=divisor===1?38+Math.floor((1-elevation)**3*95):18+Math.floor((1-elevation)**3*50);
  const seed=.5+(random()-.5)*.29,rad=3.25+16*Math.max(Math.abs(dx),Math.abs(dz));
  let lo=1,hi=0;
  if(n<384){lo=0;hi=.979;}
  else for(let j=0;j<8;j++){
   const t=(j+.5)/8,c=j<4?1:j<6?2:3;
   if(distance(x0+dx*t,z0+dz*t,c)<=rad){lo=Math.min(lo,j/8);hi=(j+1)/8;}
  }
  for(let j=0;j<steps;j++){
   const f=(j+seed)/steps;if(f>.979)break;tested++;
   if(hi>0&&f>=lo-.0001&&f<=hi+.0001)continue;
   omitted++;
   const x=x0+(ax*seed+dx*j)/steps,z=z0+(az*seed+dz*j)/steps;
   assert.ok(!density(x,z,f-growth*f*(1-f)),'Conservative bounds omitted density');
  }
 }
 vol.texture.dispose();tex.dispose();return {resolution:n,rays:number,tested,omitted};
}
function checkMeter(){
 const trees=Array.from({length:3500},()=>({x:random()*400-200,z:random()*400-200,r:1+9*random()}));
 const terrain={height:(x,z)=>-12+16*Math.sin(x*.032+z*.051),forest:(x,z)=>clamp(.22+.89*Math.sin(x*.014)*Math.cos(z*.051),0,1)};
 const camera=new T.PerspectiveCamera(),dir=new T.Vector3(),ctx={THREE:T,terrain,camera,viewRevision:0},uniforms={uVapour:{value:0}},meter=sky.exposureMeter(ctx,uniforms);
 const ranges=[4,9,15,23,32,42,55,72,90,120];
 let checked=0;
 window.MeadowTreePositions=trees;
 for(let j=0;j<1800;j++){
  const x=172*Math.sin(j*.009),z=147*Math.sin(j*.017+.07),yaw=j*.036;
  camera.position.set(x,terrain.height(x,z)+1.6,z);camera.rotation.set(.14*Math.sin(j*.02),yaw,0,'YXZ');
  if(j===600)window.MeadowTreePositions=trees.slice(0,2000);
  if(j===728)window.MeadowTreePositions.push({x,z,r:8});
  if(j===900)window.MeadowTreePositions=trees;
  camera.getWorldDirection(dir);const heading=Math.atan2(dir.x,-dir.z);let area=0,near=0;
  for(let k=-5;k<=5;k++){let shade=0;for(const d of ranges){
    const ang=heading+k*.129;
    shade=Math.max(shade,terrain.forest(x+Math.sin(ang)*d,z-Math.cos(ang)*d)*Math.exp(-d/42));
  }area+=shade/11;}
  for(const t of window.MeadowTreePositions){
   const dx=t.x-x,dz=t.z-z;if(Math.abs(dx)>19||Math.abs(dz)>19)continue;
   const range=Math.max(.5,Math.hypot(dx,dz)),r=clamp(Number(t.r)||4,2,9),u=clamp((r*1.65+6-range)/7,0,1);
   near=Math.max(near,u*u*(3-2*u)*(.8+.2*Math.max(-1,(dx*dir.x+dz*dir.z)/range)));
  }
  const f=clamp((area-.025)*2.65,0,1),expected=clamp(1-(1-f)*(1-near),0,1);
  ctx.viewRevision++;const actual=meter(.14,j*.14);
  assert.ok(Math.abs(actual-expected)<1e-12,'Canopy exposure differs from exhaustive search');
  const dew=clamp(-terrain.height(x,z)/27,0,1);
  assert.ok(Math.abs(uniforms.uVapour.value-dew*dew*(3-2*dew))<1e-12);checked++;
 }
 delete window.MeadowTreePositions;return checked;
}
function createGpuPage(out){
 const read=f=>fs.readFileSync(path.join(root,f),'utf8').replace(/<\/script/gi,'<\\/script');
 const hook='window.__weatherTest = {medium,cirrus,mediumShader};\n  ';
 const source=read('sky.js').replace('  window.MeadowSky = {',hook+'window.MeadowSky = {');
 const code=`(async function(){
  const output=document.getElementById('log'),write=t=>{output.textContent+=t+'\\n';};
  const T=window.THREE,K=window.__weatherTest,sky=K.mediumShader,anchor='    vec2 marchCloud(';
  const split=sky.indexOf(anchor);if(split<0)throw Error('Missing production optical integrator');
  // Same integrator and coordinates in both paths. Only the reference's
  // bounds are disabled, making it march every potentially visible layer.
  const original=sky.slice(split);const cert='cloudBounds(base+swirl*.0035,advance+shear)';
  if(!original.includes(cert))throw Error('Update the test after changing the integrator');
  const full=original.replace('marchCloud(','fullMarch(').replace(cert,'vec2(0.,.979)');
  const note='vec2 s = densityAt(probe);', count=(src,name)=>src.replace(note,name+'+=1.; '+note);
  let rayCount=0,changes=0,successful=0;
  for(const gl2 of [true,false]){
   const canvas=document.createElement('canvas'),gl=canvas.getContext(gl2?'webgl2':'webgl',{antialias:false});
   if(!gl){write('SKIPPED WebGL '+(gl2?'2':'1')+' (unavailable)');continue;}
   const renderer=new T.WebGLRenderer({canvas,context:gl,antialias:false});renderer.outputColorSpace=T.LinearSRGBColorSpace;
   let compileError='';renderer.debug.onShaderError=(gl,p,vs,fs)=>{compileError=gl.getProgramInfoLog(p)+' '+gl.getShaderInfoLog(fs);};
   const width=320,height=144;renderer.setSize(width,height,false);
   for(const div of (gl2?[1,2]:[2,4])){
    const dim=768/div,depth=24/div,cols=Math.ceil(Math.sqrt(depth)),rows=Math.ceil(depth/cols);
    if((!gl2&&Math.max(cols,rows)*(dim+2)>gl.getParameter(gl.MAX_TEXTURE_SIZE))||(gl2&&dim>gl.getParameter(gl.MAX_3D_TEXTURE_SIZE))){write('SKIPPED unsupported texture size '+dim);continue;}
    const v=K.medium(T,div,!gl2),ice=K.cirrus(T,v);
    const defs=(div!==1?'#define ECONOMY_SKY 1\\n':'')+(!gl2?'#define SLICED_WEATHER 1\\n':'')+(dim<384?'#define NO_DISTANCE_MASK 1\\n':'');
    const header='precision highp float;precision highp int;\\n'+(gl2?'#define texture2D texture\\nout vec4 col;\\n':'#define col gl_FragColor\\n')+defs+
                 'float referenceCost,fastCost;\\n';
    const main='void main(){float seed=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));vec2 uv=gl_FragCoord.xy/vec2('+width+'.,'+height+'.);float phi=6.2831853*uv.x,alt=uv.y,h=sqrt(1.-alt*alt);vec3 d=vec3(sin(phi)*h,alt,cos(phi)*h);referenceCost=0.;fastCost=0.;vec2 a=fullMarch(d,seed),b=marchCloud(d,seed);col=vec4(any(notEqual(a,b))?1.:0.,referenceCost/255.,fastCost/255.,1.);}';
    const fs=header+sky.slice(0,split)+count(original,'fastCost')+count(full,'referenceCost')+main;
    const uniforms={uCloud:{value:v.texture},uCirrus:{value:ice},uTime:{value:0},uWeatherEye:{value:new T.Vector3()},uUpper:{value:ice}};
    if(v.slices)uniforms.uSlices={value:v.slices};
    const material=new T.RawShaderMaterial({glslVersion:gl2?T.GLSL3:null,uniforms,vertexShader:'precision highp float;'+(gl2?'in':'attribute')+' vec3 position;void main(){gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:fs,blending:T.NoBlending,depthTest:false,depthWrite:false,toneMapped:false});
    const geo=new T.PlaneGeometry(2,2),mesh=new T.Mesh(geo,material),scene=new T.Scene(),camera=new T.Camera();mesh.frustumCulled=false;scene.add(mesh);
    const target=new T.WebGLRenderTarget(width,height,{minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthBuffer:false});
    const pix=new Uint8Array(width*height*4);let errors=0,old=0,now=0;
    for(const t of [0,15.11,84.9,143.34,564.1,670.9,2350,5740]){
     uniforms.uTime.value=t;uniforms.uWeatherEye.value.set(-3-5.2*t,-25,-101-1.77*t);
     renderer.setRenderTarget(target);renderer.render(scene,camera);renderer.readRenderTargetPixels(target,0,0,width,height,pix);if(compileError)throw Error(compileError);
     for(let i=0;i<pix.length;i+=4){if(pix[i])errors++;old+=pix[i+1];now+=pix[i+2];}
     rayCount+=width*height;await new Promise(r=>setTimeout(r,0));
    }
    if(!old)throw Error('No density samples observed');
    changes+=errors;successful++;
    write((errors?'FAIL':'PASS')+' WebGL '+(gl2?'2':'1')+', '+dim+'×'+dim+'×'+depth+' voxels: '+errors+' different rays; '+old+' → '+now+' medium samples.');
    renderer.setRenderTarget(null);target.dispose();v.texture.dispose();ice.dispose();geo.dispose();material.dispose();
   }
   renderer.dispose();renderer.forceContextLoss();
  }
  if(!successful)throw Error('No supported GPU path could be tested');
  write((changes?'FAIL':'PASS')+': '+rayCount+' rays; '+changes+' different floating-point optical integrals.');
 })().catch(e=>{document.getElementById('log').textContent+='FAIL: '+e.message;});`;
 fs.writeFileSync(out,'<!DOCTYPE html><meta charset="utf-8"><title>Meadow weather regression</title><style>body{font:16px system-ui;margin:2em}pre{white-space:pre-wrap}</style><h1>Meadow weather regression</h1><pre id="log">Comparing GPU integrators…\n</pre>\n'+[read('vendor/three.min.js'),read('sky-atlas.js'),source,code].map(s=>'<script>'+s+'</script>').join('\n'));
}
const option=process.argv.indexOf('--html');
if(option!==-1){
 const file=process.argv[option+1];assert.ok(file,'--html needs an output filename');createGpuPage(file);console.log('Wrote standalone GPU check:',file);
} else {
 for(const div of [1,2,4])console.log(checkRays(div,30000));
 console.log('PASS: optical safety, periodic occupancy and '+checkMeter()+' exhaustive canopy comparisons.');
}
