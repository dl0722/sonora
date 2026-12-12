'use strict';
const art=$('#art'), desk=$('#desk'), tools=$('#tools'), keys=$('#keys');
const patterns=new WeakMap();
let tool='play',editing=false,armed=false,loopState,paint=null,current=-1;
function beginPattern(){
 const s=audio.score;
 if(!patterns.has(s)){
  const rows=[s.buffer?[]:s.kicks,s.buffer?[]:[4,12],s.hat||[]];
  patterns.set(s,{active:false,rows:rows.map(row=>Array.from({length:16},(_,i)=>row.includes(i))),
   notes:Array.from({length:16},()=>[]),history:[]});
 }
 loopState=patterns.get(s);
 audio.custom=loopState.active;
 $('#workTitle').textContent=s.title;
 $('#tempo').textContent=(s.buffer?'自由叠奏 · ':'')+s.bpm+' BPM';
 drawGrid();
}
function guide(){
 $('#guide').textContent=armed?'录入中 · 在雕塑上滑奏或按 1–8，每 16 步循环叠加。':
 loopState.notes.some(notes=>notes.length)?'点旋律格删除该步，重新录入可继续叠加。':'点亮鼓点或滑动连画，按播放试听。';
}
function updateLayout(){
 document.body.classList.toggle('editing',editing);
 $('#studio').setAttribute('aria-pressed',editing);
 if(editing){$('.workhead').append($('.controls'));$('#pads').append(keys)}
 else{$('.info').append($('.controls'));$('.info').before(keys)}
 form.stage=!editing&&document.body.classList.contains('focus');
 showTrack();resize();
}
$('#studio').onclick=()=>{
 editing=!editing;
 if(!editing)record(false);
 updateLayout();
};

function updateDrums(on){
 audio.custom=loopState.active=on;
 if(audio.playing&&!audio.score.buffer)audio.bus[3].gain.setTargetAtTime(on?0:1,audio.ctx.currentTime,.009);
 if(audio.beatBus)audio.beatBus.gain.setTargetAtTime(on?1:0,audio.ctx.currentTime,.009);
 $('#useDrums').setAttribute('aria-pressed',on);
 $('#drums').classList.toggle('bypassed',!on);
}
function percussion(row,t,dest){
 if(row===0)audio.tone(dest,t,154,'sine',.53,.003,.55,47);
 if(row===1){
  audio.hiss(t,1650,.21,.21,'bandpass',dest);
  audio.hiss(t+.014,4500,.081,.15,'highpass',dest);
  audio.tone(dest,t,201,'sine',.09,.004,.12);
 }
 if(row===2)audio.hiss(t,7500,.108,.132,'highpass',dest);
}
function audition(r){
 audio.init();percussion(r,audio.ctx.currentTime+.009,audio.limit);
 if(!reduced.matches)form.hit(.28+r*.21,.45);
 dirty=true;
}
const cells=[],slots=[];
function drawGrid(){
 updateDrums(loopState.active);
 cells.forEach((row,r)=>row.forEach((btn,k)=>btn.setAttribute('aria-pressed',loopState.rows[r][k])));
 slots.forEach((btn,k)=>{
  btn.replaceChildren();
  loopState.notes[k].forEach(({n})=>{
   const bar=document.createElement('b');bar.style.bottom=(4+n*11.5)+'%';btn.append(bar);
  });
 });
 $('#undo').disabled=!loopState.history.length;
 $('#erase').disabled=!loopState.notes.some(x=>x.length);guide();
}
function changeCell(btn,value){
 const r=+btn.dataset.row,k=+btn.dataset.step;
 loopState.rows[r][k]=value;btn.setAttribute('aria-pressed',value);updateDrums(true);
 if(value&&!audio.playing)audition(r);
}
['底鼓','军鼓','踩镲'].forEach((name,r)=>{
 const row=document.createElement('div'),label=document.createElement('button');
 row.className='sequenceRow';row.append(label);label.textContent=name;label.onclick=()=>audition(r);
 $('#drums').append(row);cells[r]=[];
 for(let k=0;k<16;k++){
  const btn=document.createElement('button');btn.dataset.row=r;btn.dataset.step=k;
  btn.setAttribute('aria-label',name+'第 '+(k+1)+' 步');
  btn.onpointerdown=e=>{
   if(e.button!==0)return;
   e.preventDefault();paint={id:e.pointerId,value:!loopState.rows[r][k],last:btn};
   changeCell(btn,paint.value);
  };
  btn.onclick=e=>{if(!e.detail)changeCell(btn,!loopState.rows[r][k])};
  row.append(btn);cells[r].push(btn);
 }
});
document.addEventListener('pointermove',e=>{
 if(!paint||paint.id!==e.pointerId)return;
 const btn=document.elementFromPoint(e.clientX,e.clientY)?.closest('#drums [data-row]');
 if(!btn||btn===paint.last)return;
 const from=paint.last;
 if(from.dataset.row===btn.dataset.row){
  const a=+from.dataset.step,b=+btn.dataset.step;
  for(let j=Math.min(a,b)+1;j<Math.max(a,b);j++)changeCell(cells[+btn.dataset.row][j],paint.value);
 }
 changeCell(btn,paint.value);paint.last=btn;
});
for(const event of ['pointerup','pointercancel'])document.addEventListener(event,()=>paint=null);
$('#randomBeat').onclick=()=>{
 loopState.rows.forEach((row,r)=>row.forEach((v,k)=>{
  row[k]=Math.random()<(r===0?(k%4===0?.87:.11):r===1?(k%8===4?1:.08):(k%2===0?.72:.24));
 }));
 loopState.rows[0][0]=true;loopState.active=true;drawGrid();
 if(!audio.playing)play();
};
$('#emptyBeat').onclick=()=>{loopState.rows.forEach(row=>row.fill(false));loopState.active=true;drawGrid()};
$('#useDrums').onclick=()=>updateDrums(!loopState.active);
function backup(){
 loopState.history.push(loopState.notes.map(row=>row.slice()));
 if(loopState.history.length>25)loopState.history.shift();
}
for(let k=0;k<16;k++){
 const btn=document.createElement('button');btn.setAttribute('aria-label','删除旋律第 '+(k+1)+' 步');
 btn.onclick=()=>{if(loopState.notes[k].length){record(false);backup();loopState.notes[k]=[];drawGrid()}};
 slots.push(btn);$('#sequence').append(btn);
}
function record(on){
 if(on===armed)return;
 armed=on;
 if(on){backup();if(!audio.playing)play();setTool('play',false)}
 $('#arm').setAttribute('aria-pressed',armed);$('#arm').textContent=armed?'结束录入':'循环录入';
 drawGrid();
}
$('#arm').onclick=()=>record(!armed);
$('#undo').onclick=()=>{record(false);if(loopState.history.length)loopState.notes=loopState.history.pop();drawGrid()};
$('#erase').onclick=()=>{record(false);backup();loopState.notes=Array.from({length:16},()=>[]);drawGrid()};
audio.capture=(n,x,y,velocity)=>{
 if(!armed||!audio.playing)return;
 const step=Math.round(audio.time*audio.score.bpm/15)%16;
 const row=loopState.notes[step];
 if(!row.some(note=>note.n===n))row.push({n,x,y,velocity});
 drawGrid();
};
let nextStep=0,loopTimer;
function scheduleLoop(){
 if(!audio.playing)return;
 const dt=15/audio.score.bpm,ctx=audio.ctx,now=ctx.currentTime;
 if(nextStep*dt<audio.time-.12)nextStep=Math.ceil(audio.time/dt);
 while(audio.epoch+nextStep*dt<now+.105&&nextStep*dt<audio.score.seconds){
  const t=Math.max(now+.002,audio.epoch+nextStep*dt),k=nextStep++%16;
  if(loopState.active)loopState.rows.forEach((row,r)=>{if(row[k])percussion(r,t,audio.beatBus)});
  for(const note of loopState.notes[k]){
   audio.bell(audio.noteBus,audio.score.scale[note.n],t,.163*note.velocity,note.x*1.4-.7,true);
  }
 }
}
audio.startLoop=()=>{
 nextStep=Math.ceil(audio.position*audio.score.bpm/15-.00001);
 audio.noteBus=audio.gain(.87,audio.limit);audio.noteBus.connect(audio.verb);
 audio.beatBus=audio.gain(1,audio.channels[3]);
 updateDrums(loopState.active);
 scheduleLoop();loopTimer=setInterval(scheduleLoop,28);
};
audio.stopLoop=()=>{
 clearInterval(loopTimer);record(false);
 for(const bus of [audio.noteBus,audio.beatBus]){
  bus.gain.setTargetAtTime(0,audio.ctx.currentTime,.007);
  setTimeout(()=>bus.disconnect(),100);
 }
 audio.beatBus=null;
};
audio.animateLoop=()=>{
 const step=audio.playing?Math.floor(audio.time*audio.score.bpm/15)%16:-1;
 if(step===current)return;
 for(const row of [...cells,slots]){
  row[current]?.classList.remove('current');row[step]?.classList.add('current');
 }
 current=step;
 if(step<0)return;
 if(loopState.active&&loopState.rows[0][step])pulse=audio.levels[3];
 for(const {n,x,y} of loopState.notes[step]){
  lightKey(n);if(!reduced.matches)form.hit(x,y);
 }
};

// Sculpt in material coordinates. A pull stays attached to the same strands as they move.
function makePull(x,y){
 const [X,Y,Z]=form.projected,mask=new Float32Array(X.length);
 let best=Infinity,nearest=0;
 for(let i=0;i<X.length;i++){
  const d=(X[i]-x*canvas.width)**2+(Y[i]-y*canvas.height)**2;
  if(d<best){best=d;nearest=i}
 }
 const radius=form.zoom*.42;
 for(let i=0;i<X.length;i++){
  const dx=(X[i]-X[nearest])/radius,dy=(Y[i]-Y[nearest])/radius,dz=(Z[i]-Z[nearest])*1.28;
  mask[i]=Math.exp(-dx*dx-dy*dy-dz*dz);
 }
 const pull={mask,x:0,y:0,angle:form.angle||0,spin:form.spin};
 if(form.pulls.length>=18)form.pulls.shift();
 form.pulls.push(pull);return pull;
}
function setTool(name,announce=true){
 endGesture();tool=name;art.dataset.tool=name;
 tools.querySelectorAll('[data-tool]').forEach(el=>{
  el.setAttribute('aria-pressed',el.dataset.tool===name);
  if(announce&&el.dataset.tool===name)toast(el.title);
 });
}
tools.querySelectorAll('[data-tool]').forEach(el=>el.onclick=()=>setTool(el.dataset.tool));
$('#restore').onclick=()=>{
 endGesture();spin=tilt=form.tilt=form.spin=form.t=0;form.scale=1;form.pulls=[];form.hits=[];dirty=true;
};
canvas.addEventListener('wheel',e=>{
 if(e.ctrlKey||e.metaKey)return;
 e.preventDefault();form.scale=clamp(form.scale*Math.exp(-e.deltaY*.001),.52,1.65);dirty=true;
},{passive:false});
function point(e){
 const rect=canvas.getBoundingClientRect();
 return [clamp((e.clientX-rect.left)/rect.width),clamp((e.clientY-rect.top)/rect.height)];
}
function glide(x,y){
 const n=Math.floor(clamp(x*1.17-.085,0,.999)*8);
 if(drag.note===n)return;
 drag.note=n;
 strike(n,x,y,1.24-.68*y);
 const mark=document.createElement('span');mark.className='ripple';
 mark.textContent=keys.children[n].lastChild.textContent;
 mark.style.left=x*100+'%';mark.style.top=y*100+'%';
 art.append(mark);setTimeout(()=>mark.remove(),620);
}
function attract(x,y){
 const ctx=audio.ctx;
 if(!drag.osc){
  drag.osc=ctx.createOscillator();drag.osc.type='triangle';
  drag.gain=audio.gain(0,audio.live);drag.osc.connect(drag.gain);
  drag.osc.start();form.gravity={x,y,age:0};
 }
 form.gravity.x=x;form.gravity.y=y;
 const freq=audio.note(audio.score.scale[Math.min(7,Math.floor(x*8))]-12);
 drag.osc.frequency.setTargetAtTime(freq,ctx.currentTime,.045);
 drag.gain.gain.setTargetAtTime(.04+.11*(1-y),ctx.currentTime,.065);
}
canvas.onpointerdown=e=>{
 if(e.button!==0||drag)return;
 const [x,y]=point(e);
 canvas.setPointerCapture(e.pointerId);
 drag={id:e.pointerId,x,y,spin:form.spin,tilt:form.tilt,mode:e.shiftKey?'rotate':tool};
 spin=tilt=0;dirty=true;
 if(drag.mode==='play')glide(x,y);
 if(drag.mode==='gravity'){audio.init();attract(x,y)}
 if(drag.mode==='pull')drag.pull=makePull(x,y);
};
canvas.onpointermove=e=>{
 if(!drag||drag.id!==e.pointerId)return;
 const [x,y]=point(e),dx=x-drag.x,dy=y-drag.y;
 if(drag.mode==='play')glide(x,y);
 if(drag.mode==='gravity')attract(x,y);
 if(drag.mode==='pull'){
  drag.pull.x=clamp(dx*canvas.width/form.zoom,-1.35,1.35);
  drag.pull.y=clamp(dy*canvas.height/form.zoom,-1.35,1.35);
 }
 if(drag.mode==='rotate'){
  const a=drag.spin+dx*5,b=drag.tilt-dy*5;
  spin=clamp(a-form.spin,-.06,.06);tilt=clamp(b-form.tilt,-.06,.06);
  form.spin=a;form.tilt=b;
 }
 dirty=true;
};
function endGesture(e){
 if(!drag||e?.pointerId!=null&&drag.id!==e.pointerId)return;
 if(drag.osc){
  const now=audio.ctx.currentTime;
  drag.gain.gain.setTargetAtTime(0,now,.035);drag.osc.stop(now+.26);
  if(form.gravity&&!reduced.matches)form.hit(form.gravity.x,form.gravity.y);
  form.gravity=null;
 }
 drag=null;dirty=true;
}
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=endGesture;
window.addEventListener('blur',()=>endGesture());
audio.beforeChange=()=>{endGesture();record(false)};
audio.changed=()=>{current=-1;for(const btn of desk.querySelectorAll('.current'))btn.classList.remove('current');beginPattern()};
document.addEventListener('keydown',e=>{
 if(panel.open||e.altKey||e.metaKey||e.ctrlKey||e.repeat)return;
 if(e.key.toLowerCase()==='e')$('#studio').click();
 if(e.key.toLowerCase()==='r'&&editing)record(!armed);
});
beginPattern();setTool('play',false);
