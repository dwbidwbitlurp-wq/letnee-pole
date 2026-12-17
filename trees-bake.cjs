/*
 * Regenerate the original procedural forest textures on Linux or macOS with
 * Node, sharp, and a C++17 compiler (OpenMP is optional):
 *          node trees-bake.cjs --full
 * --preview instead of --full writes low-res contact sheets in the temp
 * directory, without modifying the game. The optional --layer=crown,...
 * flag selects specific layers. Nothing runs from this file in the browser.
 */
'use strict';
const fs=require('fs'),os=require('os'),path=require('path'),cp=require('child_process');
const sharp=require('sharp');
const M=require('./dist/trees.js');
const {add,unit,mid,scaled,dot,cross,length,minus,treeSkeleton,makeSprig,sprayPoint,rand}=M;
const args=process.argv.slice(2);
const full=args.includes('--full'),preview=args.includes('--preview');
const build=full||args.includes('--build');
function option(name,otherwise=null){ return args.find(s=>s.startsWith('--'+name+'='))?.split('=')[1]??otherwise; }
const tmp=path.resolve(option('output',path.join(os.tmpdir(),'trees-draft')));
fs.mkdirSync(tmp,{recursive:true});
const layers=option('layer','leaflets,terminals,bunch,visibility,crown,bark,tissue').split(',');
const topics={terminals:[3,6,4,1],leaflets:[64,6,8,8],leaf:[8,3,4,2],spray:[16,2,4,4],bunch:[16,1,4,4],crown:[16,0,4,4],view:[1,4,1,1]};
const tiers={terminals:[128,256,256],leaflets:[160,224,256],leaf:[384,448,512],spray:[320,384,512],bunch:[192,320,384],crown:[256,384,448],view:[450,640,768]};
function compile(){
  const bin=path.resolve(tmp,'trees-ray'),src=path.resolve(__dirname,'trees-ray.cpp');
  if(fs.existsSync(bin)&&fs.statSync(bin).mtimeMs>fs.statSync(src).mtimeMs)return bin;
  const compiler=process.env.CXX||'c++';
  const base=['-std=c++17','-O3','-march=native','-ffast-math',src,'-o',bin];
  try {cp.execFileSync(compiler,['-fopenmp',...base]);}
  catch{cp.execFileSync(compiler,base);}
  return bin;
}
const baker=compile();
let buf=new Float32Array(14*385000);
let cursor=0;
function entity(a,b,c,kind,tint,extra1,extra2,extra3){
  if(cursor+14>buf.length){let b=new Float32Array(buf.length*2);b.set(buf);buf=b;}
  buf[cursor++]=a[0];buf[cursor++]=a[1];buf[cursor++]=a[2];
  buf[cursor++]=b[0];buf[cursor++]=b[1];buf[cursor++]=b[2];
  buf[cursor++]=c[0];buf[cursor++]=c[1];buf[cursor++]=c[2];
  buf[cursor++]=kind;buf[cursor++]=tint;buf[cursor++]=extra1;buf[cursor++]=extra2;buf[cursor++]=extra3;
}
const zero=[0,0,0];
function wood(a,b,r,s,ord=1,tone=1){entity(a,minus(b,a),zero,-1,tone,r,s,ord);}
const shoots=Array.from({length:8},(_,k)=>Array.from({length:11},(_,v)=>makeSprig(k,v)));
function shoot(type,t,variant){
  const sg=shoots[type][variant];
  for(const w of sg.twig)wood(sprayPoint(t,w.p),sprayPoint(t,w.q),w.r*t.l,w.s*t.l,4,.78+.31*t.tone);
  for(const leaf of sg.leaves){
    const p=sprayPoint(t,leaf.p),d=sprayPoint(t,leaf.dir,true),w=scaled(sprayPoint(t,leaf.side,true),.92);
    entity(p,d,w,type,t.tone*leaf.tone,leaf.curl,leaf.tilt,leaf.phase);
  }
}
function model(index) {
  const shape=treeSkeleton(index);
  for(const w of shape.wood)for(let k=1;k<w.pts.length;k++)
    wood(w.pts[k-1],w.pts[k],w.widths[k-1],w.widths[k],w.order,1);
  for(const s of shape.sprays) shoot(shape.type,s,s.atlas>=8?s.atlas:s.atlas%4+(shape.shrub?4:0));
  return shape;
}
function makeLayer(layer,i){
  cursor=0;
  let kind=i%8;
  if(layer==='terminals'){
    shoot(0,{p:[0,0,0],dir:[0,1,0],side:[1,0,0],l:1,width:1,tone:1},8+i);
    return [0,.498,0,1.119,1.064];
  }
  if(layer==='leaf'){
    entity([0,.034,0],[0,.930,0],[.87,0,0],kind,1.02,-.103,.122,.137+.11*kind);
    return [0,.5,0,1,1];
  }
  if(layer==='spray'||layer==='leaflets'){
    shoot(kind,{p:[0,0,0],dir:[0,1,0],side:[1,0,0],l:1,width:1,tone:1},i>>3);
    return [0,.498,0,1.119,1.064];
  }
  if(layer==='bunch'){
    // At the bough scale the outer organs still form a domed fan. Short
    // sprays bend down around the shell rather than projecting upwards like
    // needles. The side and top plates use the same measured leaf anatomy.
    const R=rand(3641+i*31),yaw=R(-3.14,3.14);
    const count=7+(i%3===0?1:0);
    const foot=[0,-.331,0],core=[R(-.094,.088),R(-.08,.04),R(-.12,.13)];
    wood(foot,core,.011,.0061,3);
    for(let k=0;k<count;k++){
      const a=yaw+2.39996323*k+R(-.33,.33);
      const age=(k+.5)/count;
      const d=(.22+(.98-age)*0.536)*R(.76,1.02);
      const sway=R(-.096,.089);
      const tip=[Math.cos(a)*d,.139+.395*age+sway,Math.sin(a)*d];
      const elbow=add(mid(core,tip,.61),[R(-.061,.056),R(.016,.11),R(-.058,.061)]);
      wood(core,elbow,.0057,.003,3);wood(elbow,tip,.003,.0019,3);
      const n=k%3===1?4:3;
      for(let j=0;j<n;j++){
        const turn=a+(j===0?0:j===1?.96:j===2?-1.31:2.31)+R(-.49,.47);
        const rise=(age-.45)*.4+R(-.64,.21)+(j===0?0.139:j===2?-.12:.05);
        const dir=unit([Math.cos(turn),rise,Math.sin(turn)]);
        const meet=R(.099,1.05),p=mid(elbow,tip,meet);
        const X=unit(cross(dir,[0,1,0])),side=unit(add(X,cross(X,dir),R(-2.01,1.73)));
        const l=R(0.35,0.49)*(1.13-.27*age);
        const tint=(.88+.23*age)*R(.87,1.13);
        shoot(kind,{p,dir,side,l,width:l*R(.68,.99),tone:tint},(j+k+i)%4);
      }
    }
    return [0,.217,0,2.17,1.55];
  }
  model(i);
  if(layer==='view'){
    const xy=option('view','-1.5,3.159,6.2,.732,.328,1.01229').split(',').map(Number);
    return [xy[0],xy[1],xy[2],0,0,xy[3],xy[4],xy[5]];
  }
  return [0,8.15,0,20.72,17.55];
}
function foliageStats(label,tex) {
  const r=[],g=[],b=[];let coverage=0;
  for(let i=0;i<tex.length;i+=4) if(tex[i+3]>=128){
    coverage++;r.push(tex[i]);g.push(tex[i+1]);b.push(tex[i+2]);
  }
  let quantiles=[r,g,b].map(row=>{
    let c=Array(256).fill(0);for(let n of row)c[n]++;
    let t=0,j=0;
    return [.1,.5,.9,.98].map(q=>{
      while(j<256&&t<q*row.length)t+=c[j++];
      return j-1;
    });
  });
  const col=[0,1,2,3].map(j=>quantiles.map(a=>a[j]).join('/'));
  console.log(label,Math.round(coverage/tex.length*4000)/10+'%',col.join(' '));
}
async function encode(data,width,height,name,layer){
  const sht=sharp(data,{raw:{width,height,channels:4}});
  await sht.clone().png({compressionLevel:3}).toFile(path.resolve(tmp,name+'.png'));
  return sht.webp({quality:layer==='tissue'||layer==='leaflets'||layer==='terminals'?95:layer==='crown'?91:88,alphaQuality:94,effort:5,smartSubsample:true}).toBuffer();
}
async function bakeVisibility(previous){
  // Luminance caches for mid-/near-LOD foliage. Each five-byte probe is the
  // sky fraction plus visibility toward the sun at four orthogonal yaws.
  const scene=path.resolve(tmp,'treeModel.bin');
  const sites=path.resolve(tmp,'probes.bin'), result=path.resolve(tmp,'probes.light');
  const sets=Array.isArray(previous)?previous.slice():[];
  const pick=option('prototype');
  if(pick!==null&&(!Number.isInteger(+pick)||+pick<0||+pick>=17||sets.length!==17)) throw Error('A single prototype update requires a complete existing visibility cache and index 0..16');
  for(let i=0;i<17;i++){
    if(pick!==null&&i!==+pick)continue;
    cursor=0;
    const shape=model(i<8?i:i+8);
    fs.writeFileSync(scene,Buffer.from(buf.buffer,0,cursor*4));
    let v=new Float32Array(shape.sprays.length*9),p=0;
    for(const spray of shape.sprays) {
      v.set(spray.p,p);p+=3;
      v.set(scaled(spray.dir,spray.l),p);p+=3;
      v.set(scaled(spray.side,spray.width),p);p+=3;
    }
    fs.writeFileSync(sites,Buffer.from(v.buffer));
    cp.execFileSync(baker,[scene,result,0,full?40:18,0,5,0,0,0,0,0,+option('threads',3),sites].map(String));
    const data=fs.readFileSync(result);
    if(data.length!==shape.sprays.length*5)throw new Error('incomplete visibility cache');
    sets[i]=data.toString('base64');
    console.log('exposure probes',i,data.length/5);
  }
  return sets;
}

async function makeSheet(layer) {
  const [count,material,across,down]=topics[layer];
  const size=+option('size',tiers[layer][preview?0:full?2:1]);
  const single=option('index')!==null;
  const savedCols=single?1:across,savedRows=single?1:down;
  const sx=layer==='view'?Math.floor(size*1.78):size,sy=size;
  const X=sx*savedCols, Y=sy*savedRows;
  const sheet=Buffer.alloc(X*Y*4);
  const spp=+option('spp',layer==='leaf'||layer==='leaflets'||layer==='terminals'?(full?10:4):preview?3:full?16:6);
  const sky=+option('rays',material===6?(full?3:1):material===0||material===1||material===4?(preview?2:full?10:4):1);
  const scene=path.resolve(tmp,'treeModel.bin');
  const raw=path.resolve(tmp,'treeView.rgba');
  const start=Date.now();
  for(let frame=0;frame<(single?1:count);frame++){
    let i=single?+option('index'):frame;
    const [x,y,z,spanX,spanY,...pose]=makeLayer(layer,i);
    fs.writeFileSync(scene,Buffer.from(buf.buffer,0,cursor*4));
    cp.execFileSync(baker,[scene,raw,size,spp,sky,material,x,y,z,spanX,spanY,+option('threads',3),...pose].map(String));
    const data=fs.readFileSync(raw);
    if(data.length!==sx*sy*4)throw Error('Incorrect bake size: '+data.length+' expected '+sx*sy*4);
    if(preview||single)foliageStats(layer+' '+i,data);
    const ox=sx*(frame%savedCols), oy=sy*Math.floor(frame/savedCols);
    for(let row=0;row<sy;row++)data.copy(sheet,((oy+row)*X+ox)*4,row*sx*4,(row+1)*sx*4);
    if(!preview) console.log(layer+' '+i+' '+Math.round((Date.now()-start)/100)/10+' s');
  }
  const bytes=await encode(sheet,X,Y,layer,layer);
  console.log(layer+' sheet: '+X+'×'+Y+' px, '+(bytes.length/1024).toFixed(0)+' KiB, '+((Date.now()-start)/1000).toFixed(2)+' s');
  return 'data:image/webp;base64,'+bytes.toString('base64');
}
(async()=>{
  let atlas={};
  if(build){
    const old=require('path').join(__dirname,'dist','trees-atlas.js');
    if(fs.existsSync(old))atlas=JSON.parse(fs.readFileSync(old,'utf8').trim().match(/=\s*(\{[\s\S]*\});?$/)[1]);
  }
  for(const layer of layers){
    if(layer==='tissue'){
      const size=+option('size',full?256:144);
      const {pixels,width,height}=require('./trees-leaves.cjs')(size,size);
      const data=await encode(pixels,width,height,'tissue','tissue');
      atlas.tissue='data:image/webp;base64,'+data.toString('base64');
      continue;
    }
    if(layer==='bark'){
      const size=+option('size',full?1024:768);
      const pixels=require('./trees-bark.cjs')(size);
      const data=await encode(pixels,size,size,'bark','bark');
      atlas.bark='data:image/webp;base64,'+data.toString('base64');
      continue;
    }
    const data=layer==="visibility"?await bakeVisibility(atlas.visibility):await makeSheet(layer);
    if(layer!=='view')atlas[layer]=data;
  }
  if(build&&option('index')===null){
    const out=path.resolve(__dirname,'dist','trees-atlas.js');
    fs.writeFileSync(out+'.tmp','/* Procedural crown, bough and leaf atlases. Regenerate with trees-bake.cjs. */\nwindow.MeadowTreeAtlas = '+JSON.stringify(atlas)+';\n');
    fs.renameSync(out+'.tmp',out);
  }
})().catch(err=>{console.error(err);process.exit(1)});
