// Deposit subpixel point samples into a linear density texture, then map density to ink.
// All points keep their own UV seed when they move from one surface to another.
function createInkRenderer(canvas) {
 const gl=canvas.getContext('webgl2',{antialias:false,depth:false,alpha:true,premultipliedAlpha:false});
 if(!gl)return null;
 function program(vertex,fragment){
  const p=gl.createProgram();
  for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
   const s=gl.createShader(type);gl.shaderSource(s,'#version 300 es\nprecision highp float;\nprecision highp int;\n'+src);
   gl.compileShader(s);
   if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
   gl.attachShader(p,s);gl.deleteShader(s);
  }
  gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  return p;
 }
 const deposit=program(`
 uniform highp sampler2D surface;
 uniform vec4 view;
 uniform float twist;
 uniform ivec2 grid;
 flat out float weight;
 uint state;
 float rand(){
  state=state*1664525u+1013904223u;
  uint n=(state^(state>>16u))*2246822519u;
  return float(n^(n>>13u))*(1./4294967296.);
 }
 void main(){
  state=uint(gl_VertexID)*747796405u+2891336453u;
  float layer=rand();
  vec2 uv=vec2(rand(),rand())*vec2(grid);
  if(layer<.68)uv.y=(floor(uv.y*1.75)+.12*rand())/1.75;
  ivec2 cell=min(ivec2(uv),grid-1);
  vec2 f=fract(uv);
  vec3 a=mix(texelFetch(surface,cell,0).xyz,texelFetch(surface,cell+ivec2(1,0),0).xyz,f.x);
  vec3 b=mix(texelFetch(surface,cell+ivec2(0,1),0).xyz,texelFetch(surface,cell+ivec2(1,1),0).xyz,f.x);
  vec3 v=mix(a,b,f.y);
  float spread=layer<.84?.00032:layer<.942?.012:layer<.99?.067:.2;
  vec2 dust=vec2(rand()+rand()+rand(),rand()+rand()+rand())-1.5;
  vec2 xy=v.xy+2.*spread*view.z*mat2(1.,-twist,twist,1.)*dust;
  gl_Position=vec4(xy/view.xy*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
  gl_PointSize=2.;
  weight=(.22+.78*rand())*(layer>.95?1.6:1.)*view.w*max(.16,1.4-1.09*v.z);
 }`,`
 flat in float weight;
 out vec4 ink;
 void main(){
  vec2 tent=1.-abs(gl_PointCoord*2.-1.);
  ink=vec4(weight*tent.x*tent.y/24.,0.,0.,0.);
 }`);
 const composite=program(`
 void main(){
  vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
  gl_Position=vec4(p,0.,1.);
 }`,`
 uniform highp sampler2D density;
 uniform vec3 tone[4];
 out vec4 color;
 void main(){
  float d=texelFetch(density,ivec2(gl_FragCoord.xy),0).r*24.;
  float shade=min(2.999,log(1.+d*.52)*1.24);
  int i=int(shade);
  color=vec4(mix(tone[i],tone[i+1],fract(shade))/255.,1.-exp(-d*2.05));
 }`);
 function texture(){
  const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  return tex;
 }
 const mesh=texture(),density=texture(),target=gl.createFramebuffer();
 const view=gl.getUniformLocation(deposit,'view'),twist=gl.getUniformLocation(deposit,'twist');
 const grid=gl.getUniformLocation(deposit,'grid'),tone=gl.getUniformLocation(composite,'tone[0]');
 let w,h,packed;
 return (x,y,z,U,V,zoom,blur,tilt,colors)=>{
  if(gl.isContextLost())return;
  if(w!==canvas.width||h!==canvas.height){
   w=canvas.width;h=canvas.height;gl.viewport(0,0,w,h);
   gl.bindTexture(gl.TEXTURE_2D,density);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
   gl.bindFramebuffer(gl.FRAMEBUFFER,target);
   gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,density,0);
  }
  if(!packed)packed=new Float32Array(x.length*4);
  for(let i=0;i<x.length;i++){packed[i*4]=x[i];packed[i*4+1]=y[i];packed[i*4+2]=z[i]}
  gl.bindTexture(gl.TEXTURE_2D,mesh);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,U+1,V+1,0,gl.RGBA,gl.FLOAT,packed);
  gl.bindFramebuffer(gl.FRAMEBUFFER,target);gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(deposit);gl.uniform2i(grid,U,V);
  const count=Math.round(clamp(1150000*(zoom/370)**2,210000,3200000));
  gl.uniform4f(view,w,h,blur,1.26*(zoom/370)**1.95*1150000/count);gl.uniform1f(twist,tilt);
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.drawArrays(gl.POINTS,0,count);
  gl.disable(gl.BLEND);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.bindTexture(gl.TEXTURE_2D,density);gl.useProgram(composite);gl.uniform3fv(tone,colors.flat());
  gl.drawArrays(gl.TRIANGLES,0,3);
 };
}
