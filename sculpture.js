// A closed parametric fabric. Points keep their surface coordinates through each change of song.
const Sculpture = (() => {
 const {sin,cos,PI,sqrt,exp,min,max,floor,abs}=Math, TAU=PI*2;
 const palettes=[
  [[255,103,12],[255,67,2],[181,25,1],[55,8,0]],
  [[85,179,255],[25,95,255],[21,39,172],[4,9,48]],
  [[75,204,131],[0,157,114],[0,87,76],[6,33,26]],
  [[214,141,255],[151,67,245],[86,30,154],[29,6,56]],
  [[255,160,115],[255,51,105],[188,9,71],[61,2,42]]
 ];
 const U=312,V=108, stride=U+1;
 const vertexCount=stride*(V+1);
 const points=500000;
 const base=new Uint32Array(points),fu=new Float32Array(points),fv=new Float32Array(points),
  noiseX=new Float32Array(points),noiseY=new Float32Array(points),strength=new Float32Array(points);
 let seed=137; function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 for(let i=0;i<points;i++){
  // Traverse in small tiles to keep adjacent writes close in memory.
  const tile=(i>>7)%288;
  let u=((tile%24)+random())*13,v=((tile/24|0)+random())*9;
  // Fine strands, soft outliers and a sparse suspended cloud.
  let layer=random(), scatter=layer<.83?.00055:layer<.935?.013:layer<.985?.07:.206;
  if(layer<.74)v=(floor(v*1.35)+.09*random())/1.35;
  base[i]=floor(u)+floor(v)*stride; fu[i]=u%1;fv[i]=v%1;
  noiseX[i]=scatter*(random()+random()+random()-1.5)*2;
  noiseY[i]=scatter*(random()+random()+random()-1.5)*2;
  strength[i]=(.22+random()*.78)*(layer>.96?1.45:1);
 }
 
 function surface(x,y,z,idx,t,beat,open,rx,ry){
  const cx=cos(rx),sx=sin(rx),cy=cos(ry),sy=sin(ry);
  for(let j=0;j<=U;j++){
   let u=j*TAU/U;
   let a,b,h,twist,detail,rad;
   if(idx===0){
    let petal=sin(3*u+.55+t*.38), f=cos(5*u-.7-t*.4);
    rad=.66+.105*petal+.048*f+.04*sin(u+t)+.14*open;
    a=.354+.07*cos(3*u-t*.4)+beat*.04;
    b=.475+.056*sin(2*u+t*.6);
    h=.33*sin(2*u-1.35+t*.42)+.17*cos(3*u+t*.55)+.18*f*open;
    twist=2*u+.8+.48*sin(3*u-t*.5)+t*.32;
    detail=.118;
   }else if(idx===1){
    rad=.75+.23*sin(3*u+t*.4);h=.43*cos(3*u+t*.4);
    a=.197+beat*.06;b=.24+.17*open;twist=3*u+t;detail=.035;
   }else if(idx===2){
    rad=.63+.26*cos(2*u+t*.35);
    h=.41*sin(2*u+t*.35);a=.41+.1*sin(2*u+t*.55);b=.22+beat*.06;
    twist=3*u-t*.27+open*1.8;detail=.065;
   }else if(idx===4){
    rad=.69+.11*sin(4*u+t*.46);h=.32*cos(2*u-t*.43);
    a=.38+.08*sin(4*u-t*.32)+beat*.09;b=.285+.13*cos(3*u-t*.23);
    twist=2*u+t*.42+open*.7;detail=.08+.09*open;
   }else{
    rad=.59+.115*sin(6*u+t*.5);h=.23*sin(5*u+t*.2);
    a=.44+beat*.05;b=.4+.115*sin(6*u-t*.25);twist=3*u+t*.26;detail=.12+.06*open;
   }
   const cs=cos(twist),sn=sin(twist);
   for(let k=0,i=j;k<=V;k++,i+=stride){
    let v=k*TAU/V, w=v+.24*sin(2*v+3*u+t*.6);
    let p=a*cos(w)+detail*sin(3*v+4*u+t*.52),q=b*sin(w)+.055*sin(2*v-3*u+t*.68);
    let r=rad+p*cs-q*sn, zz=h+p*sn+q*cs;
    let sweep=.36*zz+.09*sin(u*4+v*2+t*.4);let xx=r*cos(u+sweep),yy=r*sin(u+sweep), X=xx*cy+zz*sy,Z=zz*cy-xx*sy;
    x[i]=X;y[i]=yy*cx-Z*sx;z[i]=yy*sx+Z*cx;
   }
  }
 }
 function mesh(){return Array.from({length:3},()=>new Float32Array(vertexCount))}
 class Form {
  constructor(canvas,thumb=false){
   this.gpu=!thumb&&createInkRenderer(canvas);
   if(!this.gpu)this.ctx=canvas.getContext('2d');
   else{
    canvas.addEventListener('webglcontextlost',e=>e.preventDefault());
    canvas.addEventListener('webglcontextrestored',()=>{this.gpu=createInkRenderer(canvas);dirty=true});
   }
   this.pulls=[];this.scale=1;this.gravity=null;this.canvas=canvas;this.projected=mesh();this.mesh=mesh();this.origin=mesh();this.thumb=thumb;
   this.idx=0;this.t=0;this.spin=0;this.tilt=0;this.palette=palettes[0];this.ramp=new Uint32Array(4096);this.hits=[];
  }
  resize(){
   const w=this.canvas.clientWidth,h=this.canvas.clientHeight;
   const ratio=min(3,(this.gpu?3584:2688)/max(w,h),max(1.4,devicePixelRatio));
   const W=this.thumb?140:Math.round(w*ratio), H=this.thumb?140:Math.round(h*ratio);
   if(W===this.canvas.width&&H===this.canvas.height&&this.frame)return;
   this.canvas.width=W;this.canvas.height=H;
   if(this.gpu)this.frame=true;else{
   this.frame=this.ctx.createImageData(W,H);
   this.buffer=new Uint32Array(this.frame.data.buffer);
   this.density=new Float32Array(W*H);}
   this.zoom=this.thumb?W*.37:min(W*.375,H*.307);
   this.x0=W*(this.thumb||this.stage?.5:.49);this.y0=H*(this.thumb?.5:this.stage?.5:.458);
  }
  switchTo(n){
   this.pulls=[];this.scale=1;this.gravity=null;this.origin.forEach((arr,i)=>arr.set(this.mesh[i]));this.prevColor=this.palette;this.idx=n;this.transition=1;
   this.spin=0;this.tilt=0;this.t=0;
  }
  hit(x,y){this.hits.push([x,y,0]);if(this.hits.length>8)this.hits.shift()}
  draw(dt=0,beat=0,open=0,amount=1,speed=1){
   if(!this.frame)return;
   this.t+=dt*speed;
   const {zoom,x0,y0,projected:[x,y,z],canvas:{width:W,height:H},density:d,buffer:buf,ramp:lut,t,idx}=this;
   let rx=[1.38,.72,1.08,.52,.68][idx]+this.tilt+.12*sin(t*.53),ry=(idx===0?.27:0)+this.spin+.09*sin(t*.8);
   surface(...this.mesh,idx,t+(idx===0?3.4:0),beat*amount,open*amount,rx,ry);
   const [X0,Y0,Z0]=this.mesh;
   if(this.transition>0){
    this.transition=max(0,this.transition-dt/1.05);
    let a=this.transition**2*(3-2*this.transition);
    this.palette=palettes[idx].map((row,i)=>row.map((v,j)=>v+(this.prevColor[i][j]-v)*a));
    for(let i=0;i<vertexCount;i++){
     X0[i]+=(this.origin[0][i]-X0[i])*a;Y0[i]+=(this.origin[1][i]-Y0[i])*a;Z0[i]+=(this.origin[2][i]-Z0[i])*a;
    }
   }else this.palette=palettes[idx];
   const angle=-.39+.08*sin(t*.45),ca=cos(angle),sa=sin(angle),mag=zoom*(1+.046*beat*amount+.035*sin(t*.73));
   let left=W,right=0,top=H,bottom=0;
   for(let i=0;i<vertexCount;i++){
    z[i]=Z0[i];const scale=mag/(1-.17*z[i]),X=X0[i],Y=Y0[i];
    x[i]=x0+scale*(X*ca-Y*sa);
    y[i]=y0+scale*(Y*ca+X*sa);
    left=min(left,x[i]);right=max(right,x[i]);top=min(top,y[i]);bottom=max(bottom,y[i]);
   }
   const fit=this.scale*min(this.stage?1.4:1.14,W*.82/(right-left),H*(this.stage?.82:.67)/(bottom-top))*(1+.037*beat*amount);
   const midX=(right+left)*.5,midY=(bottom+top)*.5;
   for(let i=0;i<vertexCount;i++){
    x[i]=x0+fit*(x[i]-midX);
    y[i]=y0+fit*(y[i]-midY);
   }
   for(const pull of this.pulls){
    const a=angle-pull.angle+this.spin-pull.spin,dx=zoom*(pull.x*cos(a)-pull.y*sin(a)),dy=zoom*(pull.x*sin(a)+pull.y*cos(a));
    for(let i=0;i<vertexCount;i++){x[i]+=dx*pull.mask[i];y[i]+=dy*pull.mask[i]}
   }
   if(this.gravity){
    const {x:gx,y:gy,age}=this.gravity;
    const strength=min(1,age*5);
    for(let i=0;i<vertexCount;i++){
     const dx=x[i]-gx*W,dy=y[i]-gy*H,q=(dx*dx+dy*dy)/(zoom*zoom);
     const v=strength*exp(-q*1.8),turn=v*(2.4+.65*sin(age*4)),length=1-.86*v;
     x[i]=gx*W+length*(dx*cos(turn)-dy*sin(turn));
     y[i]=gy*H+length*(dy*cos(turn)+dx*sin(turn));
    }
    this.gravity.age+=dt;
   }
   this.angle=angle;
   this.hits=this.hits.filter(hit=>(hit[2]+=dt)<1.1);
   for(const [hx,hy,time] of this.hits){
    for(let i=0;i<vertexCount;i++){
     let dx=x[i]-hx*W,dy=y[i]-hy*H,dist=sqrt(dx*dx+dy*dy)+.001;
     let q=(dist/zoom-time*1.52)*7;
     let power=.115*zoom*exp(-q*q-time*2)/dist;
     x[i]+=dx*power;y[i]+=dy*power;
    }
   }
   if(this.gpu)return this.gpu(x,y,z,U,V,zoom,mag*(1+.25*amount*beat),.35*sin(t*.42),this.palette);
   d.fill(0);
   let count=this.thumb?36864:min(points,max(147456,Math.ceil(zoom/355*13)*36864));
   const opacity=this.thumb?.72:points/count*2.19*(zoom/370)**1.65, tilt=.35*sin(t*.42),blur=mag*(1+.25*amount*beat);
   for(let i=0;i<count;i++){
    const a=base[i],b=a+stride,s=fu[i],v=fv[i];
    const px=(x[a]+(x[a+1]-x[a])*s)*(1-v)+(x[b]+(x[b+1]-x[b])*s)*v+blur*(noiseX[i]+tilt*noiseY[i]);
    const py=(y[a]+(y[a+1]-y[a])*s)*(1-v)+(y[b]+(y[b+1]-y[b])*s)*v+blur*(noiseY[i]-tilt*noiseX[i]);
    const ix=px|0,iy=py|0;
    if(ix<1||ix>=W-1||iy<1||iy>=H-1)continue;
    const p=iy*W+ix,fx=px-ix,fy=py-iy;
    const m=opacity*strength[i]*max(.16,1.4-1.09*z[a]);
    d[p]+=m*(1-fx)*(1-fy);d[p+1]+=m*fx*(1-fy);
    d[p+W]+=m*(1-fx)*fy;d[p+W+1]+=m*fx*fy;
   }
   let colors=this.palette;
   for(let i=1;i<4096;i++){
    let q=i/64, mix=min(2.999,Math.log(1+q*.52)*1.24), j=floor(mix),f=mix-j;
    let col=colors[j],other=colors[j+1];
    lut[i]=((col[0]*(1-f)+other[0]*f)|0)|((col[1]*(1-f)+other[1]*f)<<8)|((col[2]*(1-f)+other[2]*f)<<16)|((255*(1-exp(-q*1.9)))<<24);
   }
   for(let i=W;i<buf.length-W;i++){
    const val=d[i]*.98+(d[i+1]+d[i-1]+d[i+W]+d[i-W])*.052;
    buf[i]=lut[min(4095,val*64|0)];
   }
   this.ctx.putImageData(this.frame,0,0);
  }
 }
 return Form;
})();
