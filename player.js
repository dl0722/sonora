'use strict';
const $=s=>document.querySelector(s),audio=new Orchestra(),canvas=$('#scene'),form=new Sculpture(canvas);
const panel=$('#panel'), seek=$('#seek'),wave=$('#wave canvas'),vol=$('#volume'),toggle=$('#toggle');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
const pad=n=>String(n).padStart(2,'0');
const clamp=(v,min=0,max=1)=>Math.max(min,Math.min(max,v));
let dirty=true;
let loop=false,favorites=[],volume=.72,muted=false,intensity=.72,toastTimer;
try{favorites=JSON.parse(localStorage.getItem('sonora.saves')||'[]');if(!Array.isArray(favorites))favorites=[]}catch{}
function toast(msg){
 $('#message').textContent=msg;$('#message').classList.add('show');clearTimeout(toastTimer);
 toastTimer=setTimeout(()=>$('#message').classList.remove('show'),1500);
}
function button(el,icon,text,shortcut=''){
 el.querySelector('use').setAttribute('href','#'+icon);
 el.setAttribute('aria-label',text);el.title=text+shortcut;
}
function updatePlay(){button(toggle,audio.playing?'pause':'play',audio.playing?'暂停':'播放',' (空格)')}
function play(){
 if(audio.playing)audio.pause();
 else{if(audio.position>=audio.score.seconds)audio.position=0;audio.start()}
 updatePlay();
}
function showLike(){
 const saved=favorites.includes(audio.index);
 button($('#like'),'heart',saved?'取消收藏':'收藏');$('#like').setAttribute('aria-pressed',saved);
}
$('#like').onclick=()=>{
 const i=audio.index,removing=favorites.includes(i);
 favorites=removing?favorites.filter(k=>k!==i):[...favorites,i];
 try{localStorage.setItem('sonora.saves',JSON.stringify(favorites.filter(n=>n<4)))}catch{}
 showLike();toast(removing?'已取消收藏':'已收藏到曲目列表');
};
function showTrack(){
 const s=audio.score;
 document.documentElement.style.setProperty('--accent',s.color);
 const title=$('h1'),[a,b]=s.title.split(' ');
 title.classList.toggle('local',!!s.buffer);title.title=s.title;
 title.classList.toggle('long',s.title.replace(/[^\x00-\xff]/g,'xx').length>16);
 if(s.buffer)title.textContent=s.title;else title.replaceChildren(a,form.stage?' ':document.createElement('br'),b);
 title.setAttribute('aria-label',s.title);$('.count').textContent=pad(scores.length);
 $('#number').textContent=pad(audio.index+1);$('#genre').textContent=s.genre;
 $('#bpm').textContent=s.format||s.bpm+' BPM';$('#duration').textContent=clock(s.seconds);
 document.title=s.title+' — Sonora®';
 if(panel.open&&!$('#levels').hidden)mixer();
 seek.max=s.seconds;showKeys();showLike();updatePlay();makeWave();progress(true);
}
function choose(index,start=audio.playing){
 const n=(index+scores.length)%scores.length;
 audio.beforeChange?.();audio.pause();audio.position=0;audio.index=n;
 spin=tilt=0;form.switchTo(n);
 if(reduced.matches)form.transition=0;
 audio.changed?.();if(start)audio.start();
 showTrack();
 if(!form.stage&&!reduced.matches)$('.meta').animate([{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'none'}],{duration:430,easing:'ease-out'});
 dirty=true;
}
audio.onend=()=>{if(loop){audio.position=0;audio.start()}else choose(audio.index+1,true)};
toggle.onclick=play;
$('#prevTrack').onclick=()=>choose(audio.index-1);
$('#nextTrack').onclick=()=>choose(audio.index+1);
$('#loop').onclick=()=>{
 loop=!loop;$('#loop').classList.toggle('single',loop);button($('#loop'),'repeat',loop?'单曲循环':'列表循环');toast($('#loop').title);
};
function fill(el){el.style.setProperty('--fill',el.value+'%')}
function setVolume(){
 let v=muted?0:volume;audio.setVolume(v);vol.value=Math.round(v*100);fill(vol);
 button($('#mute'),v?'speaker':'muted',v?'静音':'取消静音',' (M)');
}
vol.oninput=()=>{volume=+vol.value/100;muted=false;setVolume()};
$('#mute').onclick=()=>{if(!volume){volume=.72;muted=false}else muted=!muted;setVolume()};
const full=$('#fullscreen');
function updateFull(){
 const on=!!document.fullscreenElement||document.body.classList.contains('simulated');
 document.body.classList.toggle('focus',on);
 form.stage=on&&!document.body.classList.contains('editing');
 showTrack();resize();
 button(full,on?'shrink':'expand',on?'退出全屏':'全屏',' (F)');
}
full.onclick=async()=>{
 if(document.fullscreenElement)await document.exitFullscreen();
 else if(document.body.classList.contains('simulated'))document.body.classList.remove('simulated');
 else try{await document.documentElement.requestFullscreen()}catch{document.body.classList.add('simulated')}
 updateFull();
};
document.addEventListener('fullscreenchange',updateFull);

// Derive the overview from the score: section dynamics, drum hits and melodic accents.
let peaks=[],waveTime=-1;
function makeWave(){
 const dpr=Math.min(devicePixelRatio,2),w=wave.clientWidth,h=wave.clientHeight;
 wave.width=w*dpr;wave.height=h*dpr;
 const s=audio.score, count=Math.max(1,Math.round(w/(w<500?3:4)));
 peaks=Array.from({length:count},(_,i)=>{
  if(s.buffer){
   const start=Math.floor(i/count*s.energy.length),end=Math.ceil((i+1)/count*s.energy.length);
   let peak=0;
   for(let j=start;j<end;j++)peak=Math.max(peak,s.energy[j]);
   return Math.min(.97,.05+peak*.9);
  }
  let step=Math.floor(i/count*s.bars*16),bar=step>>4,part=arrangement(s,bar);
  let seed=Math.sin(67.73*i+audio.index*3.56)*4337.27;seed-=Math.floor(seed);
  let amp=.26+part.drums*.18+(part.lift?.14:0)+(part.bass?.12:0)+(s.notes.has(step%64)&&part.lead?.16:0);
  if(s.kicks.includes(step%16))amp+=.12;
  amp*=.72+.28*Math.sin(i*42/count+audio.index)*Math.sin(i*11/count);
  return Math.min(.91,(.12+amp*(.23+.84*seed))*Math.min(1,(count-i)/9,i/7+.27));
 });
 waveTime=-1;
}
function waveform(value){
 const ctx=wave.getContext('2d'),w=wave.width,h=wave.height,dx=w/peaks.length;
 ctx.clearRect(0,0,w,h);
 const progressX=w*value;
 for(let i=0;i<peaks.length;i++){
  let x=(i+.5)*dx,bar=Math.max(peaks[i]*h,2);
  ctx.fillStyle=x<progressX?audio.score.color:'#999993';
  ctx.fillRect(Math.round(x-dx*.24),Math.round((h-bar)/2),Math.max(1,Math.round(dx*.48)),Math.round(bar));
 }
 ctx.fillStyle=audio.score.color;ctx.fillRect(Math.min(progressX,w-2),0,Math.max(2,devicePixelRatio*2),h);
}
let draggingSeek=false,wasPlaying=false;
function progress(force=false){
 const t=draggingSeek?+seek.value:Math.min(audio.time,audio.score.seconds);
 if(!force&&Math.abs(t-waveTime)<.065)return;
 waveTime=t;if(!draggingSeek)seek.value=t;
 $('#elapsed').textContent=clock(t);seek.setAttribute('aria-valuetext',clock(t)+' / '+clock(audio.score.seconds));waveform(t/audio.score.seconds);
}
seek.onpointermove=e=>{
 let v=clamp(e.offsetX/seek.clientWidth);$('output').textContent=clock(audio.score.seconds*v);$('output').style.left=v*100+'%';
};
seek.onpointerdown=e=>{
 draggingSeek=true;wasPlaying=audio.playing;audio.pause();seek.setPointerCapture(e.pointerId);
};
seek.oninput=()=>{if(!draggingSeek)audio.seek(+seek.value);progress(true)};
function endSeek(){
 if(!draggingSeek)return;
 draggingSeek=false;audio.seek(+seek.value);if(wasPlaying)audio.start();updatePlay();progress(true);
}
seek.onpointerup=seek.onpointercancel=seek.onlostpointercapture=endSeek;
function openPanel(queue){
 $('#heading').textContent=queue?'曲目列表':'混音台';
 $('#tracks').hidden=!queue;$('#import').hidden=!queue;$('#levels').hidden=queue;
 $('#import span').textContent=scores.length===5?'替换本地音乐':'导入本地音乐';
 if(!panel.open)panel.showModal();
}
$('#queue').onclick=()=>{
 const list=$('#tracks');list.replaceChildren();
 scores.forEach((s,n)=>{
  const row=document.createElement('button');row.className='song';row.setAttribute('aria-current',audio.index===n);
  row.innerHTML='<canvas aria-hidden="true"></canvas><strong><small></small></strong>'+
   (favorites.includes(n)?'<svg class="saved"><use href="#heart"/></svg>':'')+'<time>'+clock(s.seconds)+'</time>';
  row.querySelector('strong').prepend(document.createTextNode(s.title));
  row.querySelector('small').textContent=s.genre+' · '+(s.format||s.bpm+' BPM');row.title=s.title;
  row.onclick=()=>{panel.close();choose(n,true)};list.append(row);
  const mini=new Sculpture(row.querySelector('canvas'),true);mini.idx=n;mini.resize();mini.draw();
 });
 openPanel(true);
};
const defaults=[...audio.levels,intensity],localDefaults=[...audio.localLevels,intensity];
['旋律','和弦','低音','鼓组','动效强度'].forEach((name,i)=>{
 const div=document.createElement('label');div.className='level';div.innerHTML=name+'<input type="range" min="0" max="100"><span></span>';
 const slider=div.querySelector('input');slider.setAttribute('aria-label',name);slider.value=Math.round(defaults[i]*100);
 slider.oninput=()=>{
  fill(slider);div.querySelector('span').textContent=slider.value+'%';
  if(i===4){intensity=+slider.value/100;dirty=true}
  else if(audio.score.buffer){
   audio.setLocal(i,+slider.value/100);
   if(i)div.querySelector('span').textContent=Number(((slider.value-50)/5).toFixed(1))+'dB';
  }else audio.setLevel(i,+slider.value/100);
 };slider.oninput();$('#levels').append(div);
});
const reset=document.createElement('button');reset.className='reset';reset.textContent='恢复默认';
reset.onclick=()=>document.querySelectorAll('.level input').forEach((el,i)=>{el.value=Math.round((audio.score.buffer?localDefaults:defaults)[i]*100);el.oninput()});
$('#levels').append(reset);
function mixer(){
 const local=!!audio.score.buffer;
 const names=local?['原曲音量','低频','中频','高频']:['旋律','和弦','低音','鼓组'];
 document.querySelectorAll('.level input').forEach((el,i)=>{
  const name=names[i]||'动效强度';el.parentNode.firstChild.nodeValue=name;el.setAttribute('aria-label',name);
  el.value=Math.round((i===4?intensity:(local?audio.localLevels:audio.levels)[i])*100);el.oninput();
 });
}
$('#mixer').onclick=()=>{mixer();openPanel(false)};
$('#dismiss').onclick=()=>panel.close();
panel.onclick=e=>{
 const rect=panel.getBoundingClientRect();
 if(e.target===panel&&(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom))panel.close();
};

let drag=null,spin=0,tilt=0,last=0,pulse=0;
function showKeys(){
 const container=$('#keys');container.replaceChildren();
 const names=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
 audio.score.scale.forEach((n,k)=>{
  const key=document.createElement('button'),pitch=names[n%12]+(Math.floor(n/12)-1);
  key.innerHTML='<small>'+(k+1)+'</small>'+pitch;
  key.setAttribute('aria-label','演奏 '+pitch+'，数字键 '+(k+1));
  const press=()=>strike(k,.18+k*.09,.5);
  key.onpointerdown=e=>{if(e.button===0){e.preventDefault();press()}};
  key.onclick=e=>{if(!e.detail)press()};
  container.append(key);
 });
}
function lightKey(k){
 const key=$('#keys').children[k];
 clearTimeout(key.revert);key.classList.add('pressed');
 key.revert=setTimeout(()=>key.classList.remove('pressed'),170);
 }
function strike(k,x,y,velocity=1){
 lightKey(k);audio.strike(k,x,velocity);audio.capture?.(k,x,y,velocity);if(!reduced.matches)form.hit(x,y);dirty=true;
 $('#art').classList.add('used');
}

document.addEventListener('keydown',e=>{
 if(panel.open||e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.target.matches('input')&&e.key.startsWith('Arrow'))return;
 if(e.code==='Space'&&e.target.matches('button:focus-visible:not(#toggle)'))return;
 if(e.code==='Space'){
  e.preventDefault();if(!e.repeat)play();
 }else if(e.key==='ArrowLeft')$('#prevTrack').click();
 else if(e.key==='ArrowRight')$('#nextTrack').click();
 else if(e.key.toLowerCase()==='m')$('#mute').click();
 else if(e.key.toLowerCase()==='f')full.click();
 else if(e.key==='Escape'&&document.body.classList.contains('focus'))full.click();
 else if(/^[1-8]$/.test(e.key)&&!e.repeat){const k=+e.key-1;strike(k,.18+k*.09,.48)}
});
function tick(ms){
 requestAnimationFrame(tick);
 const playing=audio.playing,active=playing||drag||form.hits.length||form.transition>0||Math.abs(spin)+Math.abs(tilt)>.0002;
 progress();audio.animateLoop?.();
 if(!dirty&&(reduced.matches||(!intensity&&!form.transition&&!drag&&!form.hits.length)||(!active&&ms-last<47)))return;
 const dt=Math.min(.1,(ms-last)*.001);last=ms;dirty=false;
 if(!drag&&!reduced.matches){
  form.spin+=spin;form.tilt+=tilt;spin*=.9;tilt*=.9;
 }
 const s=audio.score,b=audio.time*s.bpm/60,bar=Math.floor(b/4),part=arrangement(s,bar);
 const frame=Math.min(Math.floor(audio.time*50),(s.energy?.length||1)-1);
 let since=(b%4)-s.kicks.filter(k=>k<=b%4*4).at(-1)/4;
 if(since<0)since=4+b%4;
 const kick=!playing?0:s.buffer?s.beats[frame]:audio.custom?0:Math.exp(-since*7)*part.drums*audio.levels[3];
 pulse=Math.max(kick,pulse*Math.exp(-dt*13));
 const swell=!playing?.04:s.buffer?s.energy[frame]:((Math.sin(b*Math.PI/8)*.26+(part.lift?.48:.05)));
 let speed=playing?(.52+audio.score.bpm*.002)*intensity*1.39:.105*intensity*1.39;
 if(reduced.matches)speed=0;
 form.draw(dt,pulse,swell,intensity*1.36,speed);
 if(!reduced.matches)$('.track svg').style.transform='rotate('+((playing?b*15:form.t*12)%360)+'deg) scale('+(1+pulse*.23)+')';
}
function resize(){if(!canvas.clientWidth||!canvas.clientHeight)return;form.resize();makeWave();progress(true);dirty=true}
new ResizeObserver(resize).observe(canvas);new ResizeObserver(resize).observe(wave);
function paper(){
 let c=document.createElement('canvas');c.width=c.height=160;
 let ctx=c.getContext('2d'),frame=ctx.createImageData(160,160);
 for(let i=3;i<frame.data.length;i+=4)frame.data[i]=Math.random()*142;
 ctx.putImageData(frame,0,0);document.body.style.setProperty('--grain','url('+c.toDataURL()+')');
}
paper();setVolume();showTrack();resize();requestAnimationFrame(tick);

// Analyse local audio in 20 ms windows. The bass envelope supplies impulses,
// while the full-band envelope drives the longer opening motion and overview.
function analyse(buffer){
 const data=buffer.getChannelData(0),step=buffer.sampleRate/50,frames=Math.ceil(buffer.duration*50);
 const energy=new Float32Array(frames),beats=new Float32Array(frames);
 let peak=.0001,average=.01,lp=0,coeff=1-Math.exp(-2*Math.PI*145/buffer.sampleRate);
 for(let i=0;i<frames;i++){
  const start=Math.floor(i*step),end=Math.min(data.length,Math.floor((i+1)*step));
  let sum=0,low=0;
  for(let j=start;j<end;j++){
   const sample=data[j];lp+=coeff*(sample-lp);low+=lp*lp;sum+=sample*sample;
  }
  energy[i]=Math.sqrt(sum/step);peak=Math.max(peak,energy[i]);
  let bass=Math.sqrt(low/step);
  beats[i]=clamp((bass-average)/(average+.025)*.84);
  average=average*.925+bass*.075;
 }
 for(let i=0;i<frames;i++)energy[i]=Math.sqrt(energy[i]/peak);
 return {energy,beats};
}
const picker=$('#file'),add=$('#import');
add.onclick=()=>picker.click();
picker.onchange=()=>{if(picker.files.length)loadSong(picker.files[0]);picker.value=''};
async function loadSong(file){
 if(add.disabled)return;
 add.disabled=true;add.querySelector('span').textContent='正在读取音乐…';
 try{
  audio.init();
  const buffer=await audio.ctx.decodeAudioData(await file.arrayBuffer());
  const extension=file.name.split('.').pop().toUpperCase();
  const song={title:file.name.replace(/\.[^.]+$/,'')||'本地音乐',format:/^[A-Z0-9]{2,5}$/.test(extension)?extension:'AUDIO',
   seconds:buffer.duration,color:'#e7326c',genre:'本地音乐',buffer,scale:[60,62,64,67,69,72,74,76],
   kicks:[0],bpm:100,...analyse(buffer)};
  audio.pause();scores[4]=song;favorites=favorites.filter(n=>n!==4);
  panel.close();choose(4,true);
 }catch{
  if(panel.open)add.querySelector('span').textContent='无法读取，点击重新选择';
  else toast('无法读取该音频，请尝试其他文件');
 }finally{add.disabled=false}
}
document.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault()});
document.addEventListener('drop',e=>{e.preventDefault();const file=e.dataTransfer.files[0];if(file)loadSong(file)});
