// Each score uses sixteenth-note steps. Chords are voiced above a separate bass root.
const scores=[
 {title:'Solar Bloom',genre:'Organic House',bpm:108,bars:72,color:'#ff501b',
  chords:[[38,53,57,60,64,69],[34,53,57,62,65,69],[41,53,57,60,67,72],[36,52,55,60,62,67]],
  order:[0,1,2,3,0,1,3,3],scale:[62,65,67,69,72,74,77,79],
  phrase:[0,69,3,72,6,76,10,74,14,69,19,65,22,69,26,72,29,67,32,69,38,72,42,79,46,77,51,76,54,72,60,67],
  kicks:[0,4,8,12],bass:[0,6,10,14],hat:[2,6,10,14],swing:.07,delay:.75},
 {title:'Blue Hour',genre:'Ambient Garage',bpm:88,bars:60,color:'#2662ee',
  chords:[[35,54,57,62,66,73],[31,54,57,59,62,66],[38,54,57,61,64,69],[33,52,57,59,61,66]],
  order:[1,1,0,0,2,2,3,3],scale:[59,62,64,66,69,71,74,76],
  phrase:[0,74,6,69,11,66,18,62,23,66,26,69,32,71,35,74,40,78,46,76,54,71,60,66],
  kicks:[0,7,10],bass:[0,7,13],hat:[2,5,10,13,15],swing:.23,delay:.75},
 {title:'Jade Drift',genre:'Deep Minimal',bpm:120,bars:80,color:'#009675',
  chords:[[33,55,60,64,69,71],[36,55,59,62,64,67],[38,53,57,60,64,69],[29,53,57,60,64,67]],
  order:[0,0,1,2,0,0,3,2],scale:[60,62,64,67,69,72,74,76],
  phrase:[0,64,2,69,5,72,8,64,11,67,14,69,16,76,21,72,24,71,30,67,32,67,34,72,37,74,40,67,43,71,46,74,48,76,54,72,58,69,62,64],
  kicks:[0,4,8,12],bass:[2,5,7,10,14],hat:[2,6,9,10,14],swing:.12,delay:.5},
 {title:'Soft Static',genre:'Lo-fi Beats',bpm:76,bars:56,color:'#9053df',
  chords:[[39,55,58,62,65,70],[38,53,57,60,65,69],[31,53,58,62,69,74],[36,55,58,62,63,67]],
  order:[0,1,2,2,0,1,3,3],scale:[58,60,62,65,67,70,72,74],
  phrase:[0,70,6,74,9,77,15,74,18,69,22,65,28,62,32,65,35,67,39,70,46,67,50,62,56,58,61,60],
  kicks:[0,6,10,15],bass:[0,6,10],hat:[0,2,4,6,8,10,12,14],swing:.29,delay:1}
];
scores.forEach(s=>{s.seconds=s.bars*240/s.bpm;s.notes=new Map();for(let i=0;i<s.phrase.length;i+=2)s.notes.set(s.phrase[i],s.phrase[i+1])});
function arrangement(s,bar){
 const intro=bar<4, end=s.bars-bar, bridge=bar>=32&&bar<40;
 return {drums:!bridge&&end>4?intro?.49:1:0,bass:bar>=2&&end>4&&(!bridge||bar>=38),
  lift:bar>=12&&!bridge&&end>8,lead:bar%16<12||bridge,pad:end<3?.54:1};
}
class Orchestra{
 constructor(){
  this.index=0;this.position=0;this.playing=false;this.levels=[.82,.78,.76,.88];this.volume=.72;this.localLevels=[.8,.5,.5,.5];
 }
 get score(){return scores[this.index]}
 get time(){return this.playing?Math.max(0,this.ctx.currentTime-this.epoch):this.position}
 init(){
  if(this.ctx){if(this.ctx.state==='suspended')this.ctx.resume();return}
  const c=this.ctx=new AudioContext();
  this.master=c.createGain();this.master.gain.value=this.volume;
  const limit=this.limit=c.createDynamicsCompressor();
  limit.threshold.value=-12;limit.knee.value=9;limit.ratio.value=5;limit.attack.value=.004;limit.release.value=.15;
  this.channels=this.levels.map(v=>this.gain(v,limit));
  limit.connect(this.master);this.master.connect(c.destination);
  this.noise=c.createBuffer(1,c.sampleRate,c.sampleRate);
  let data=this.noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
  const impulse=c.createBuffer(2,c.sampleRate*2.5,c.sampleRate);
  for(let k=0;k<2;k++){let ch=impulse.getChannelData(k);for(let j=0;j<ch.length;j++)ch[j]=(Math.random()*2-1)*Math.pow(1-j/ch.length,4)}
  const verb=c.createConvolver();verb.buffer=impulse;
  verb.connect(this.gain(.19,limit));this.verb=verb;
  this.live=this.gain(.82,limit);this.live.connect(verb);
  this.ctx.resume();
 }
 gain(v,to){const g=this.ctx.createGain();g.gain.value=v;if(to)g.connect(to);return g}
 setLevel(i,v){this.levels[i]=v;this.channels?.[i].gain.setTargetAtTime(v,this.ctx.currentTime,.016)}
 setLocal(i,v){
  this.localLevels[i]=v;
  if(!this.localBus)return;
  const value=i?(v-.5)*20:v;
  this.localBus[i].gain.setTargetAtTime(value,this.ctx.currentTime,.02);
 }
 setVolume(v){this.volume=v;this.master?.gain.setTargetAtTime(v,this.ctx.currentTime,.016)}
 start(){
  if(this.playing)return;
  this.init();const c=this.ctx,s=this.score;
  if(s.buffer){
   const source=this.fileSource=c.createBufferSource();source.buffer=s.buffer;
   this.localBus=[this.gain(this.localLevels[0],this.limit)];
   let tail=source;
   ['lowshelf','peaking','highshelf'].forEach((type,i)=>{
    const band=c.createBiquadFilter();band.type=type;
    band.frequency.value=[200,1200,4500][i];band.gain.value=(this.localLevels[i+1]-.5)*20;
    tail.connect(band);tail=band;this.localBus.push(band);
   });
   tail.connect(this.localBus[0]);
   this.epoch=c.currentTime-this.position;this.playing=true;this.startLoop?.();
   source.onended=()=>{if(this.fileSource===source){this.pause();this.onend()}};
   source.start(0,this.position);return;
  }
  this.bus=this.channels.map(g=>this.gain(1,g));
  const delay=c.createDelay(2);delay.delayTime.value=60/s.bpm*s.delay;
  const filter=c.createBiquadFilter();filter.frequency.value=2350;
  delay.connect(filter);filter.connect(this.gain(.31,delay));filter.connect(this.gain(.33,this.bus[0]));
  this.echo=delay;
  this.send=this.gain(.36,this.verb);
  this.channels[0].connect(this.send);this.channels[1].connect(this.send);
  this.epoch=c.currentTime+.034-this.position;
  this.step=Math.ceil(this.position*s.bpm/15-.0001);
  this.playing=true;
  // Restore the sustained chord underneath a seek into the middle of a bar.
  if(this.step%16&&this.step<s.bars*16)this.pad(this.step>>4,c.currentTime+.03,(16-this.step%16)*15/s.bpm);
  this.startLoop?.();this.pump();this.timer=setInterval(()=>this.pump(),45);
 }
 pause(){
  if(!this.playing)return;
  this.position=Math.min(this.score.seconds,this.time);this.playing=false;clearInterval(this.timer);this.stopLoop?.();
  if(this.fileSource){
   const source=this.fileSource,master=this.localBus[0],at=this.ctx.currentTime;
   source.onended=null;master.gain.setTargetAtTime(0,at,.008);source.stop(at+.05);
   setTimeout(()=>{source.disconnect();master.disconnect()},110);
   this.fileSource=null;this.localBus=null;return;
  }
  const c=this.ctx,bus=this.bus,echo=this.echo,send=this.send;
  this.channels[0].disconnect(send);this.channels[1].disconnect(send);
  bus.forEach(g=>g.gain.setTargetAtTime(0,c.currentTime,.008));
  setTimeout(()=>{bus.forEach(g=>g.disconnect());echo.disconnect();send.disconnect()},100);
 }
 seek(t){const resume=this.playing;this.pause();this.position=t;if(resume)this.start()}
 pump(){
  const s=this.score,dt=15/s.bpm,c=this.ctx;
  if(this.time>=s.seconds){this.pause();this.onend();return}
  if(this.step*dt<this.time-.24)this.step=Math.ceil(this.time/dt);
  while(this.step<s.bars*16&&this.epoch+this.step*dt<c.currentTime+.32){
   let at=this.epoch+this.step*dt+(this.step%2)*s.swing*dt;
   this.schedule(this.step++,Math.max(c.currentTime+.002,at));
  }
 }
 tone(bus,t,hz,type,vol,attack,decay,fall=0,pan=0,echo=false){
  const c=this.ctx,o=c.createOscillator(),g=this.gain(0);
  o.type=type;o.frequency.value=hz;
  if(fall){o.frequency.setValueAtTime(hz,t);o.frequency.exponentialRampToValueAtTime(fall,t+.105)}
  const env=g.gain;env.setValueAtTime(0,t);env.linearRampToValueAtTime(vol,t+attack);
  env.exponentialRampToValueAtTime(.00008,t+attack+decay);
  let dest=g;
  if(pan){dest=c.createStereoPanner();dest.pan.value=pan;g.connect(dest)}
  dest.connect(bus);if(echo)dest.connect(this.echo);
  o.connect(g);o.start(t);o.stop(t+attack+decay+.015);
 }
 hiss(t,hz,vol,dur,type='highpass',dest=this.bus[3]){
  const c=this.ctx,o=c.createBufferSource(),f=c.createBiquadFilter(),g=this.gain(0,dest);
  f.type=type;f.frequency.value=hz;f.Q.value=.66;o.buffer=this.noise;
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.003);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  o.connect(f);f.connect(g);o.start(t,Math.random()*.55);o.stop(t+dur+.01);
 }
 note(n){return 440*2**((n-69)/12)}
 bell(bus,n,t,v,pan,live=false){
  let hz=this.note(n),tail=[1.38,2.53,.85,1.52,1.25][this.index];
  this.tone(bus,t,hz,'sine',v,.008,tail,0,pan,!live);
  this.tone(bus,t,hz*2.003,'sine',v*.32,.004,tail*.43,0,pan);
  this.tone(bus,t,hz*[3,4.01,5,3.98,3][this.index],'sine',v*.14,.003,.19,0,pan);
  if(live)this.tone(bus,t,hz*.5,'triangle',v*.3,.014,2,0,-pan);
 }
 strike(k,x,velocity=1){this.init();this.bell(this.live,this.score.scale[k],this.ctx.currentTime+.008,.205*velocity,x*1.4-.7,true)}
 chord(bar){const s=this.score;return s.chords[s.order[bar%8]]}
 pad(bar,t,len){
  const notes=this.chord(bar),part=arrangement(this.score,bar);
  for(let i=1;i<notes.length;i++){
   const hz=this.note(notes[i]),pan=(i-3)*.31;
   const roll=this.index===3?.034:.013;
   this.tone(this.bus[1],t+i*roll,hz,this.index===1?'sine':'triangle',.062*part.pad,.055,len*1.53,0,pan);
   this.tone(this.bus[1],t+i*roll,hz*1.003,'sine',.053*part.pad,.19,len*1.77,0,-pan);
  }
 }
 schedule(step,t){
  const s=this.score,k=step%16,bar=step>>4,b=60/s.bpm,part=arrangement(s,bar),ch=this.chord(bar),[lead,pad,bass,drum]=this.bus;
  if(!k)this.pad(bar,t,b*4);
  if(s.kicks.includes(k)&&part.drums){
   this.tone(drum,t,146,'sine',.62*part.drums,.004,.58,49);
   this.hiss(t,3400,.054*part.drums,.045);
  }
  if(part.drums&&bar>=4){
   if(k===4||k===12){
    this.hiss(t,1600,.19,.19,'bandpass');this.hiss(t+.014,4600,.075,.14);
    this.tone(drum,t,182,'sine',.105,.004,.12);
   }
   if(s.hat.includes(k))this.hiss(t,7800,k%4===2?.09:.043,k===14?.23:.108);
   if(part.lift&&k%2&&bar%4>1)this.hiss(t,5300,.028,.057);
  }
  if(part.bass&&s.bass.includes(k)){
   let n=ch[0]+(k===14&&bar%2?12:0);
   this.tone(bass,t,this.note(n),'sine',.246,.022,b*(k===0?2:1.14));
   this.tone(bass,t,this.note(n+12),'triangle',.065,.013,b*.95);
  }
  let melody=s.notes.get(step%64);
  if(melody&&part.lead&&bar<s.bars-2){
   if(bar%16>=8)melody=ch[2+((step>>1)%4)]+12;
   this.bell(lead,melody,t,k===0?.155:.122,Math.sin(step)*.34);
  }
  if(part.lift&&k%4===2)this.bell(lead,ch[1+((bar+k)%5)]+12,t,.053,Math.cos(step)*.6);
  if(bar===s.bars-2&&!k)this.bell(lead,ch[3],t,.14,0);
 }
}
