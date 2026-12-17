const koffi=require('koffi'),e=koffi.load('libEGL.so.1'),l=koffi.load('libGLESv2.so.2');
const {GL}=require('@luma.gl/constants'),C=require('@napi-rs/canvas');
const E=(sig,...args)=>e.func(sig)(...args),p='void *',i='int',u='unsigned int',b='unsigned char',f='float',v='void',z='intptr_t';
const native=new Map();
function fn(ret,name,...args){if(!native.has(name)) native.set(name,l.func('gl'+name,ret,args));return native.get(name);}
function setup(w,h,aa=false,legacy=false){
 let d=E('void *eglGetPlatformDisplay(unsigned int, void *, void *)',0x31DD,null,null);
 const err=()=>E('unsigned int eglGetError()').toString(16);
 if(!E('unsigned int eglInitialize(void *, void *, void *)',d,null,null))throw Error('EGL initialize '+err());
 E('unsigned int eglBindAPI(unsigned int)',0x30a0);
 let conf=[null],n=new Int32Array(1);
 const arr=a=>Int32Array.from([...a,0x3038]);
 const choose=aa=>E('unsigned int eglChooseConfig(void *, void *, _Out_ void **, int, void *)',d,arr([0x3033,1,0x3040,0x40,0x3024,8,0x3023,8,0x3022,8,0x3021,8,0x3025,24,...aa?[0x3031,4,0x3032,1]:[]]),conf,1,n);
 if(!choose(false)||!n[0]){aa=false;if(!choose(false)||!n[0])throw Error('EGL config '+err());}
 const surf=E('void *eglCreatePbufferSurface(void *, void *, void *)',d,conf[0],arr([0x3057,w,0x3056,h]));
 const ctx=E('void *eglCreateContext(void *, void *, void *, void *)',d,conf[0],null,arr([0x3098,3]));
 if(!E('unsigned int eglMakeCurrent(void *, void *, void *, void *)',d,surf,surf,ctx))throw Error('EGL context '+err());
 const name = legacy?'WebGLRenderingContext':'WebGL2RenderingContext';
 const gl={[Symbol.toStringTag]:name,constructor:{name},drawingBufferWidth:w,drawingBufferHeight:h,
  getContextAttributes:()=>({antialias:aa,alpha:false,depth:true,stencil:false,premultipliedAlpha:true,preserveDrawingBuffer:true,powerPreference:'high-performance'}),
  getShaderPrecisionFormat:()=>({precision:23,rangeMin:127,rangeMax:127}),isContextLost:()=>false};
 Object.assign(gl,GL,require('gl-constants'));
 function direct(name,ret,...args){let api=fn(ret,name[0].toUpperCase()+name.slice(1),...args);gl[name]=(...a)=>api(...a.map((x,j)=>args[j]===b||typeof x==='boolean'?Number(x||0):(x==null&&args[j]!==p?0:x)));}
 const G={
  enable:[u],disable:[u],hint:[u,u],lineWidth:[f],cullFace:[u],frontFace:[u],depthFunc:[u],depthMask:[b],colorMask:[b,b,b,b],clearColor:[f,f,f,f],clearDepthf:[f],clearStencil:[i],clear:[u],scissor:[i,i,i,i],viewport:[i,i,i,i],activeTexture:[u],blendColor:[f,f,f,f],blendEquation:[u],blendEquationSeparate:[u,u],blendFunc:[u,u],blendFuncSeparate:[u,u,u,u],polygonOffset:[f,f],stencilMask:[u],stencilFunc:[u,i,u],stencilOp:[u,u,u],stencilMaskSeparate:[u,u],stencilFuncSeparate:[u,u,i,u],stencilOpSeparate:[u,u,u,u],sampleCoverage:[f,b],depthRangef:[f,f],
  bindTexture:[u,u],bindBuffer:[u,u],bindFramebuffer:[u,u],bindRenderbuffer:[u,u],bindVertexArray:[u],bindBufferBase:[u,u,u],texParameteri:[u,u,i],texParameterf:[u,u,f],generateMipmap:[u],
  vertexAttribDivisor:[u,u],vertexAttribPointer:[u,i,u,b,i,p],vertexAttribIPointer:[u,i,u,i,p],enableVertexAttribArray:[u],disableVertexAttribArray:[u],renderbufferStorage:[u,u,i,i],renderbufferStorageMultisample:[u,i,u,i,i],
  framebufferRenderbuffer:[u,u,u,u],framebufferTexture2D:[u,u,u,u,i],framebufferTextureLayer:[u,u,u,i,i],texStorage2D:[u,i,u,i,i],texStorage3D:[u,i,u,i,i,i],
  copyTexSubImage2D:[u,i,i,i,i,i,i,i],copyTexImage2D:[u,i,u,i,i,i,i,i],blitFramebuffer:[i,i,i,i,i,i,i,i,u,u],
  attachShader:[u,u],detachShader:[u,u],compileShader:[u],linkProgram:[u],useProgram:[u],deleteProgram:[u],deleteShader:[u],bindAttribLocation:[u,u,'str'],validateProgram:[u],drawArrays:[u,i,i],drawArraysInstanced:[u,i,i,i],drawElements:[u,i,u,p],drawElementsInstanced:[u,i,u,p,i],
  invalidateFramebuffer:[u,i,p],readBuffer:[u],beginQuery:[u,u],endQuery:[u],flush:[],finish:[],readPixels:[i,i,i,i,u,u,p],pixelStorei:[u,i],
  texImage3D:[u,i,i,i,i,i,i,u,u,p],texSubImage3D:[u,i,i,i,i,i,i,i,u,u,p]
 };for(const [name,args] of Object.entries(G))direct(name,v,...args);
 gl.clearDepth=gl.clearDepthf;gl.depthRange=gl.depthRangef;
 for(const [name,ret,args] of [['createShader',u,[u]],['createProgram',u,[]],['getError',u,[]],['checkFramebufferStatus',u,[u]],['getAttribLocation',i,[u,'str']],['getUniformLocation',i,[u,'str']]])direct(name,ret,...args);
 for(const grp of ['Buffer','Texture','Framebuffer','Renderbuffer','VertexArray','Query']){
   const plural=grp==='Query'?'Queries':grp+'s', gen=fn(v,'Gen'+plural,i,p),del=fn(v,'Delete'+plural,i,p);
   gl['create'+grp]=()=>{let x=new Uint32Array(1);gen(1,x);return x[0];};
   gl['delete'+grp]=x=>{if(x)del(1,Uint32Array.of(x));};
 }
 const str=fn('str','GetString',u),numbers=fn(v,'GetIntegerv',u,p),floats=fn(v,'GetFloatv',u,p);
 gl.getParameter=q=>{
   if(q===GL.VERSION)return legacy?'WebGL 1.0 (Mesa GLES)':'WebGL 2.0 (Mesa GLES)';
   if(q===GL.SHADING_LANGUAGE_VERSION)return legacy?'WebGL GLSL ES 1.0':'WebGL GLSL ES 3.00';
   if([GL.VENDOR,GL.RENDERER].includes(q))return str(q);
   const fld=[GL.ALIASED_LINE_WIDTH_RANGE,GL.ALIASED_POINT_SIZE_RANGE,GL.COLOR_CLEAR_VALUE].includes(q);
   const sz=[GL.SCISSOR_BOX,GL.VIEWPORT,GL.COLOR_CLEAR_VALUE].includes(q)?4:([GL.MAX_VIEWPORT_DIMS,GL.ALIASED_POINT_SIZE_RANGE,GL.ALIASED_LINE_WIDTH_RANGE].includes(q)?2:1);
   const out=fld?new Float32Array(sz):new Int32Array(sz);(fld?floats:numbers)(q,out);
   if(q===GL.MAX_TEXTURE_SIZE&&process.env.LEGACY_LIMIT)return Math.min(out[0],1024);
   return sz===1?out[0]:out;
 };
 gl.getExtension=n=>({...{
  'EXT_texture_filter_anisotropic':{TEXTURE_MAX_ANISOTROPY_EXT:0x84fe,MAX_TEXTURE_MAX_ANISOTROPY_EXT:0x84ff},'OES_texture_float_linear':{},'EXT_color_buffer_float':{},'EXT_color_buffer_half_float':{}
 },...legacy?{'ANGLE_instanced_arrays':{drawArraysInstancedANGLE:gl.drawArraysInstanced,drawElementsInstancedANGLE:(m,c,t,o,n)=>gl.drawElementsInstanced(m,c,t,o?BigInt(o):null,n),vertexAttribDivisorANGLE:gl.vertexAttribDivisor},'OES_element_index_uint':{},'OES_standard_derivatives':{},'OES_texture_float':{},'WEBGL_depth_texture':{UNSIGNED_INT_24_8_WEBGL:0x84fa},'OES_vertex_array_object':{createVertexArrayOES:gl.createVertexArray,bindVertexArrayOES:gl.bindVertexArray,deleteVertexArrayOES:gl.deleteVertexArray}}:{}}[n]||null);
 gl.getSupportedExtensions=()=>['EXT_texture_filter_anisotropic','EXT_color_buffer_float','OES_texture_float_linear'];
 for(const what of ['Shader','Program']){
   const get=fn(v,'Get'+what+'iv',u,u,p);
   gl['get'+what+'Parameter']=(o,q)=>{let a=new Int32Array(1);get(o,q,a);return a[0];};
   const log=fn(v,'Get'+what+'InfoLog',u,i,p,p);
   gl['get'+what+'InfoLog']=o=>{let b=Buffer.alloc(16384);log(o,b.length,null,b);return b.toString().split('\0')[0];};
 }
 const ssrc=fn(v,'ShaderSource',u,i,'str *',p);gl.shaderSource=(o,s)=>ssrc(o,1,[s],null);
 for(const [type,real] of [['Attrib','Attrib'],['Uniform','Uniform']]){
   const get=fn(v,'GetActive'+real,u,u,i,p,p,p,p);
   gl['getActive'+type]=(prog,unit)=>{let n=new Int32Array(1),t=new Uint32Array(1),len=new Int32Array(1),b=Buffer.alloc(1024);get(prog,unit,b.length,len,n,t,b);return {name:b.toString('utf8',0,len[0]),type:t[0],size:n[0]};};
 }
 const getq=fn(v,'GetQueryObjectuiv',u,u,p);gl.getQueryParameter=(qo,target)=>{let a=new Uint32Array(1);getq(qo,target,a);return a[0];};
 for(let dim=1;dim<=4;dim++){
  for(let t of ['f','i','ui']){
   const type=t==='f'?f:t==='i'?i:u,cls=t==='f'?Float32Array:t==='i'?Int32Array:Uint32Array;
   direct('uniform'+dim+t,v,i,...Array(dim).fill(type));
   let vf=fn(v,'Uniform'+dim+t+'v',i,i,p);gl['uniform'+dim+t+'v']=(loc,a)=>vf(loc,a.length/dim,a instanceof cls?a:cls.from(a));
  }
  direct('vertexAttrib'+dim+'f',v,u,...Array(dim).fill(f));
  if(dim>1){let mm=fn(v,'UniformMatrix'+dim+'fv',i,i,b,p);gl['uniformMatrix'+dim+'fv']=(loc,trans,a)=>mm(loc,a.length/(dim*dim),+trans,a instanceof Float32Array?a:Float32Array.from(a));}
 }
 const dbl=fn(v,'DrawBuffers',i,p);gl.drawBuffers=a=>dbl(a.length,Uint32Array.from(a));
 const data=fn(v,'BufferData',u,z,p,u),sub=fn(v,'BufferSubData',u,z,z,p);
 gl.bufferData=(target,a,usage,off=0,n)=>{if(typeof a==='number')data(target,a,null,usage);else{const buf=off||n?a.subarray(off,n===undefined?undefined:off+n):a;data(target,buf.byteLength,buf,usage);}};
 gl.bufferSubData=(target,at,a,off=0,n)=>{let buf=off||n?a.subarray(off,n===undefined?undefined:off+n):a;sub(target,at,buf.byteLength,buf);};
 for(const [key,ix] of [['vertexAttribPointer',5],['vertexAttribIPointer',4],['drawElements',3],['drawElementsInstanced',3]]){
  const ff=gl[key];gl[key]=(...a)=>{a[ix]=a[ix]?BigInt(a[ix]):null;return ff(...a);};}
 const ps=gl.pixelStorei;let flip=false,premul=false;
 gl.pixelStorei=(q,a)=>{if(q===GL.UNPACK_FLIP_Y_WEBGL)flip=!!a;else if(q===GL.UNPACK_PREMULTIPLY_ALPHA_WEBGL)premul=!!a;else if(q!==GL.UNPACK_COLORSPACE_CONVERSION_WEBGL)ps(q,+a);};
 const imagePixels=(source)=>{
   const w=source.width,h=source.height;
   let c=source;if(!source.getContext){c=C.createCanvas(w,h);c.getContext('2d').drawImage(source.native||source,0,0);}
   const raw=c.getContext('2d').getImageData(0,0,w,h).data;
   let buf=Buffer.allocUnsafe(w*h*4);
   for(let y=0;y<h;y++){const fy=flip?h-1-y:y;let j=(fy*w)*4,k=y*w*4;if(!premul)buf.set(raw.subarray(j,j+4*w),k);else for(let x=0;x<w;x++,j+=4,k+=4){const a=raw[j+3]/255;buf[k]=Math.round(raw[j]*a);buf[k+1]=Math.round(raw[j+1]*a);buf[k+2]=Math.round(raw[j+2]*a);buf[k+3]=raw[j+3];}}
   return buf;
 };
 const tex=fn(v,'TexImage2D',u,i,i,i,i,i,u,u,p),stex=fn(v,'TexSubImage2D',u,i,i,i,i,i,u,u,p);
 gl.texImage2D=(...a)=>{if(a.length===6){let [tt,lev,int,fmt,typ,im]=a;tex(tt,lev,int,im.width,im.height,0,fmt,typ,imagePixels(im));}else {if(a[8]&& !ArrayBuffer.isView(a[8]))a[8]=imagePixels(a[8]);tex(...a.slice(0,9));}};
 gl.texSubImage2D=(...a)=>{if(a.length===7){let [tt,lev,x,y,fmt,typ,im]=a;stex(tt,lev,x,y,im.width,im.height,fmt,typ,imagePixels(im));}else {if(a[8]&&!ArrayBuffer.isView(a[8]))a[8]=imagePixels(a[8]);stex(...a.slice(0,9));}};
 if(aa){
   // EGL pbuffers lack the browser's implicit read resolve. Implement the
   // same four-sample drawing buffer using two private framebuffer objects.
   const main=gl.createFramebuffer(), resolved=gl.createFramebuffer();
   const makeRB=(fbo,fmt,attachment,samples)=>{
    const rb=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,rb);
    if(samples)gl.renderbufferStorageMultisample(gl.RENDERBUFFER,4,fmt,w,h);
    else gl.renderbufferStorage(gl.RENDERBUFFER,fmt,w,h);
    gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,attachment,gl.RENDERBUFFER,rb);
   };
   makeRB(main,GL.RGBA8,GL.COLOR_ATTACHMENT0,true);makeRB(main,GL.DEPTH_COMPONENT24,GL.DEPTH_ATTACHMENT,true);
   makeRB(resolved,GL.RGBA8,GL.COLOR_ATTACHMENT0,false);
   const bind=gl.bindFramebuffer, db=gl.drawBuffers, rb=gl.readBuffer;
   bind(GL.FRAMEBUFFER,main);gl.bindRenderbuffer(GL.RENDERBUFFER,null);
   let rd=0,dr=0;
   gl.bindFramebuffer=(target,fb)=>{if(target!==GL.READ_FRAMEBUFFER)dr=fb||0;if(target!==GL.DRAW_FRAMEBUFFER)rd=fb||0;bind(target,fb||main);};
   gl.drawBuffers=a=>db(!dr?a.map(x=>x===GL.BACK?GL.COLOR_ATTACHMENT0:x):a);
   gl.readBuffer=x=>rb(!rd&&x===GL.BACK?GL.COLOR_ATTACHMENT0:x);
   for(const name of ['readPixels','copyTexImage2D','copyTexSubImage2D']){
     const real=gl[name];gl[name]=(...a)=>{
       if(rd)return real(...a);
       bind(GL.DRAW_FRAMEBUFFER,resolved);gl.blitFramebuffer(0,0,w,h,0,0,w,h,GL.COLOR_BUFFER_BIT,GL.NEAREST);
       bind(GL.READ_FRAMEBUFFER,resolved);bind(GL.DRAW_FRAMEBUFFER,dr||main);
       const result=real(...a);bind(GL.READ_FRAMEBUFFER,main);return result;
     };
   }
 }
 const traceGet=gl.getError;let traced=0;
 const objectFns=['createProgram','createShader','createBuffer','createTexture','createFramebuffer','createRenderbuffer','createVertexArray','createQuery'];
 for(const key of Object.keys(gl)){
   if(typeof gl[key]!=='function'||['constructor','getExtension'].includes(key)) continue;
   const call=gl[key],returnsObject=objectFns.includes(key);
   gl[key]=(...a)=>{const res=call(...a.map(v=>v?.__glid ?? v));if(process.env.TRACE && key!=='getError'){
      let err=traceGet();if(err&&traced++<20)console.warn('GL_BAD',err.toString(16),key, a.map(x=>typeof x==='number'?x:x?.__glid||typeof x).join(','));
     }return returnsObject&&res?{__glid:res}:res;};
 }
 const proxy=new Proxy(gl,{get:(o,k)=>{if(k in o)return o[k];return undefined;}});
 return proxy;
}
module.exports={setup,C};
