/* Exercise the shipped HTML bootstrap with a virtual DOM and real graphics. */
const path=require('path'),fs=require('fs'),assert=require('node:assert/strict');
const {JSDOM,VirtualConsole}=require('./entry/node_modules/jsdom'),C=require('@napi-rs/canvas');
const {setup}=require('./gl.cjs');
const dir=path.resolve(process.env.MEADOW_SRC||__dirname+'/../../dist');
const W=Number(process.env.W||480),H=Number(process.env.H||270),mode=process.env.PANO==='1'?'panorama':'webgl';
const gl=mode==='webgl'?setup(W,H,true,process.env.LEGACY==='1'):null;
const docSource=fs.readFileSync(path.join(dir,'index.html'),'utf8'), vc=new VirtualConsole();
const diagnostics=[];vc.on('error',(...a)=>{diagnostics.push(a.map(String).join(' '));console.error(...a);});
vc.on('jsdomError',e=>{diagnostics.push(e.message);console.error(e.message);});
const dom=new JSDOM(docSource,{url:'https://meadow.invalid/index.html?quality=high&debug=1',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:vc});
const w=dom.window,d=w.document;const el=id=>d.getElementById(id);
w.innerWidth=W;w.innerHeight=H;w.devicePixelRatio=1;w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});
w.TextDecoder=TextDecoder;w.TextEncoder=TextEncoder;w.console=console;
w.cancelIdleCallback=()=>{};w.requestIdleCallback=undefined;
let queue=new Map(),seq=0,stamp=100;w.requestAnimationFrame=f=>{const id=++seq;queue.set(id,f);return id;};w.cancelAnimationFrame=id=>queue.delete(id);
const mkCanvas=()=>{const c=C.createCanvas(1,1);c.style={};c.addEventListener=c.removeEventListener=c.setAttribute=()=>{};return c;};
C.Image.prototype.addEventListener=function(n,f){this['on'+n]=f;};C.Image.prototype.removeEventListener=function(n,f){if(this['on'+n]===f)this['on'+n]=null;};
const create=d.createElement.bind(d),ns=d.createElementNS.bind(d);
d.createElement=n=>n==='canvas'?mkCanvas():n==='img'?new C.Image():create(n);
d.createElementNS=(s,n)=>n==='canvas'?mkCanvas():n==='img'?new C.Image():ns(s,n);
w.Image=w.HTMLImageElement=C.Image;w.HTMLCanvasElement=C.Canvas;
const surf=el('world'),pano=el('pano-surface'),off=C.createCanvas(W,H);
pano.getContext=t=>t==='2d'?off.getContext('2d'):null;
const requested=[];
if(gl){
 w.WebGL2RenderingContext=class{static [Symbol.hasInstance](o){return process.env.LEGACY!=='1'&&o===gl;}};
 gl.canvas=surf;const old=gl.getExtension;
 const native=require('koffi').load('libGLESv2.so.2').func('str glGetString(unsigned int)')(0x1f03);
 const parallel=process.env.KHR!=='0'&&native.split(' ').includes('GL_KHR_parallel_shader_compile');
 gl.getExtension=n=>{requested.push(n);return n==='KHR_parallel_shader_compile'&&parallel?{COMPLETION_STATUS_KHR:0x91b1}:old(n);};
}
surf.getContext=n=>gl&&((n==='webgl2'&&process.env.LEGACY!=='1')||(n==='webgl'&&process.env.LEGACY==='1'))?gl:null;
const dialog=el('menu');dialog.showModal=function(){this.open=true;};dialog.close=function(){this.open=false;};
const loaded=[];
function read(name) {
 if(!/^(?:vendor\/three\.min\.js|[a-z0-9-]+\.js)$/.test(name))throw Error('Nonlocal script '+name);
 loaded.push(name);w.eval(fs.readFileSync(path.join(dir,name),'utf8')+'\n//# sourceURL=meadow-test/'+name);
}
const append=d.head.appendChild.bind(d.head);d.head.appendChild=n=>{
 const ret=append(n);
 if(n.tagName==='SCRIPT'&&n.getAttribute('src'))setImmediate(()=>{
  try {read(n.getAttribute('src'));n.dispatchEvent(new w.Event('load'));}
  catch(e){console.error(e.stack);n.dispatchEvent(new w.Event('error'));}
 });return ret;
};
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function tick(n=1){for(let j=0;j<n;j++){stamp+=1000/60;const pending=Array.from(queue.values());queue.clear();for(const f of pending)f(stamp);await delay(2);}}
async function until(state){const deadline=Date.now()+180000;while(d.body.dataset.state!==state){
 if(d.body.dataset.state==='failed')throw Error('Entry failed: '+el('error-detail').textContent);
 if(Date.now()>deadline)throw Error('Entry timeout at '+el('status-text').textContent);
 await tick();
}}
const press=(code,kind='keydown')=>d.dispatchEvent(new w.KeyboardEvent(kind,{code,bubbles:true,cancelable:true}));
(async()=>{
 for(const tag of Array.from(d.querySelectorAll('script[src]')))read(tag.getAttribute('src'));
 const start=performance.now();await until('ready');console.log('READY',mode,Math.round(performance.now()-start)+'ms',loaded,requested.includes('KHR_parallel_shader_compile')?'queried KHR':'no KHR');
 assert.equal(d.body.classList.contains('panorama'),mode==='panorama');assert.equal(el('start').hidden,false);
 if(mode==='webgl'){for(const name of ['terrain-assets.js','trees-atlas.js','trees.js','grass.js','sky-atlas.js','sky.js'])assert.ok(loaded.includes(name));}
 else{assert.ok(loaded.includes('panorama-1.js'));assert.ok(!loaded.includes('trees-atlas.js'));assert.ok(!loaded.includes('sky-atlas.js'));}
 el('settings').click();await until('menu');assert.ok(dialog.open);el('close').click();await until('ready');
 el('start').click();await until('playing');await tick(2);
 if(mode==='webgl'){
  const position=()=>{const m=el('stats').textContent.match(/XYZ ([-.0-9]+)\s+([-.0-9]+)\s+([-.0-9]+)/);assert.ok(m,'Visible diagnostics must expose camera XYZ');return m.slice(1).map(Number);};
  const before=position();press('KeyW');await tick(8);stamp+=510;await tick();press('KeyW','keyup');
  const moved=position();assert.ok(moved[2]<before[2]-.1,'W must move the actual camera forward');
  press('Digit2');await tick(3);stamp+=510;await tick();const branch=position();
  assert.ok(Math.abs(branch[0]-86.5)<.2&&Math.abs(branch[2]-1.2)<.2,'Digit2 must select the branch camera');
 }else{
  press('Digit2');await until('playing');assert.ok(loaded.includes('panorama-2.js'));
  press('ArrowRight');await tick(8);press('ArrowRight','keyup');
 }
 el('pause').click();await until('menu');assert.ok(dialog.open);
 el('low').checked=true;el('high').checked=false;el('resume').click();await until('playing');await tick(3);
 assert.ok(!dialog.open);
 if(gl){stamp+=510;await tick();assert.ok(el('stats').textContent.startsWith('low'),'quality profile in live HUD');assert.equal(gl.getError(),0,'native GL at end');}
 console.log('PASS actual entry: lazy assets, menu, start, controls, view #2, low-quality rebuild.',mode);
 assert.equal(diagnostics.length,0,diagnostics.join('\n'));w.close();
})().catch(err=>{console.error(err.stack);w.close();process.exitCode=1;});
