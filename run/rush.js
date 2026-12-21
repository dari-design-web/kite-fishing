'use strict';

(() => {
  const byId = id => document.getElementById(id);
  let view;
  const ready=byId('start');
  quay().then(v=>{view=v;ready.disabled=false;ready.textContent='開始追逐'}).catch(()=>{
    ready.textContent='載入失敗，請重新開啟';
  });
  const scene = byId('scene');
  let game, screen = 'home', last = 0, end = 0, raf = 0;
  let messageTime = 0, audio, finger;
  const sound = byId('sound');
  const recordKey = 'kite-run-surge-03';
  const energyBar = byId('energy').querySelector('i');
  const effects = {
    perfect:[660,990,1320],graze:[554,830],burst:[392,494,587,784,988,1175],smash:[147,392,784],fade:[523,392],dive:[440,247],boost:[494,659,830,987], splash:[270,340,490], step:[370], fly:[392,622,880], land:[170], ready:[720], wall:[190,242],
    clean:[659,880], cut:[523,784], kick:[493,659,987,1318],
    miss:[212,122], won:[523,659,784,1047,1318], lost:[392,330,247]
  };
  function primeAudio() {
    if (!window.AudioContext || sound.getAttribute('aria-pressed') === 'false') return;
    audio ??= new AudioContext();
    if (audio.state==='suspended') audio.resume().catch(()=>{});
  }
  // Swipes and take-offs get short filtered wind tails. Generate the noise buffer once.
  let noise;
  function whoosh(name) {
    if(!noise) {
      noise=audio.createBuffer(1,Math.floor(audio.sampleRate*.62),audio.sampleRate);
      const data=noise.getChannelData(0);
      for(let n=0;n<data.length;n++) data[n]=Math.random()*2-1;
    }
    const source=audio.createBufferSource(), filter=audio.createBiquadFilter();
    const volume=audio.createGain(), at=audio.currentTime;
    source.buffer=noise;
    const duration=name==='step'?.12:name==='burst'?.56:.32;
    filter.type='bandpass';
    filter.frequency.setValueAtTime(name==='splash'?3300:1400,at);
    filter.frequency.exponentialRampToValueAtTime(230,at+duration);
    volume.gain.setValueAtTime(0,at);
    volume.gain.linearRampToValueAtTime(name==='step'?.1:.38,at+.025);
    volume.gain.exponentialRampToValueAtTime(.0001,at+duration);
    source.connect(filter).connect(volume).connect(audio.destination);
    source.start(at);
    source.stop(at+duration);
  }
  function beat(i){
    const at=audio.currentTime,bar=Math.floor(i/8)%4,hot=game.s.power>0;
    const osc=audio.createOscillator(),amp=audio.createGain();
    osc.type=i%2?'sine':'triangle';
    const root=[146.83,174.61,196,220][bar];
    const freq=i%4===0?root/2:i%2?root*[4,6,4,8][(i-1)/2%4]:root;
    osc.frequency.value=freq;
    if(i%4===0)osc.frequency.exponentialRampToValueAtTime(42,at+.12);
    amp.gain.setValueAtTime(i%2?(hot?.055:.024):.11,at);
    amp.gain.exponentialRampToValueAtTime(.0001,at+(i%2?.115:.235));
    osc.connect(amp).connect(audio.destination);osc.start(at);osc.stop(at+.25);
  }
  function effect(name, text, n) {
    if(name==='beat'){
      if(audio && sound.getAttribute('aria-pressed')==='true')beat(n);
      return;
    }
    view?.pulse(name,text,n);
    if(['miss','perfect','burst','smash'].includes(name)&&navigator.vibrate&&document.hasFocus())navigator.vibrate(name==='burst'?[27,25,32]:16);
    if (text) {
      const el=byId('feedback');
      el.textContent=text;
      el.style.color=name==='miss'?'#ffd5b6':'#fff47b';
      messageTime=name==='miss'?1.05:0.8;
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        el.animate([{transform:'scale(.85)'},{transform:'scale(1.1)'},{transform:'scale(1)'}],{duration:260});
      }
    }
    if (sound.getAttribute('aria-pressed')==='false' || !audio) return;
    if (['step','fly','burst','kick','splash','smash','dive','perfect'].includes(name)) whoosh(name);
    (effects[name]||[]).forEach((note,i)=>{
      const at=audio.currentTime+i*(name==='wall'?.15:.068);
      const osc=audio.createOscillator(), volume=audio.createGain();
      osc.frequency.value=note;
      osc.type=name==='miss'?'triangle':'sine';
      volume.gain.setValueAtTime(0,at);
      volume.gain.linearRampToValueAtTime(.095,at+.009);
      volume.gain.exponentialRampToValueAtTime(.0001,at+.17);
      osc.connect(volume).connect(audio.destination);
      osc.start(at);
      osc.stop(at+.19);
    });
  }
  function show(next) {
    screen=next;
    finger=null;
    byId('home').hidden=next!=='home' && next!=='guide';
    byId('hud').hidden=next!=='race';
    byId('pause').hidden=next!=='race';
    byId('tools').hidden=!['home','race'].includes(next);
    byId('dialog').hidden=['home','race'].includes(next);
    for(const id of ['guide','paused','result']) byId(id).hidden=id!==next;
    byId('action').textContent=next==='paused'?'繼續跑':next==='result'?'再追一次':'開始追逐';
  }
  function finish(){
    const s=game.s,won=s.end==='won';
    let best=0;
    try{
      best=Number(localStorage.getItem(recordKey))||0;
      if(won && s.score>best){best=s.score;localStorage.setItem(recordKey,best)}
    }catch{}
    byId('face').src=won?'../travel/assets/kite_hello.png':'../games/pounce/assets/kite_hurt.webp';
    byId('portrait').className=s.end;
    byId('headline').textContent=won?'搶回雨帽了！':s.hits>=3?'小鳶摔了一跤':'海鷗溜走了！';
    const stars=won?1+Number(s.smashes>=3)+Number(s.smashes>=3&&s.grazes>=2&&!s.hits):0;
    byId('stars').textContent=won?'★'.repeat(stars)+'☆'.repeat(3-stars):'';
    byId('summary').textContent=s.score+' 分 ‧ '+s.t.toFixed(1)+' 秒\n擦身 '+s.grazes+' 次　撞破 '+s.smashes+' 個　蹬牆 '+s.kicks+' 次';
    byId('summary').style.whiteSpace='pre-line';
    byId('reason').textContent=!won?s.reason:stars===1?'覺醒時撞破至少 3 個目標，拿第二星！':stars===2?'再挑戰兩次擦身、全程零碰撞！':'漂亮！極限擦身 '+s.perfect+' 次，最高 '+s.peak+' 連擊。';
    byId('best').textContent=best?'本機最高　'+best+' 分':'';
    show('result');
  }
  const hearts=byId('hearts');
  hearts.innerHTML='<span>♥</span>'.repeat(3);
  function paint(dt){
    const s=game.s;
    view.draw(s,dt,end);
    byId('seconds').textContent=s.score;
    byId('chain').textContent=s.chain>1?s.chain+' 連擊':'';
    byId('fill').style.width=Math.min(100,s.b/79*100)+'%';
    byId('rival').style.left=Math.min(100,(s.b+3.1)/79*100)+'%';
    for(let i=0;i<3;i++)hearts.children[i].classList.toggle('empty',i>=3-s.hits);
    byId('speed').querySelector('strong').textContent=Math.round(s.rate*36);
    byId('speed').classList.toggle('boost',!!(s.power||s.fast));
    messageTime-=dt;
    if(messageTime<=0)byId('feedback').textContent='';
    const hint=game.hint();
    byId('prompt').textContent=hint;
    byId('prompt').classList.toggle('alert',hint.includes('紅區'));
    byId('hud').classList.toggle('fire',!!s.power);
    byId('mode').textContent=s.power?'覺醒 '+s.power.toFixed(1)+'s':'覺醒';
    energyBar.style.width=(s.power?s.power*25:s.charge)+'%';
  }
  function loop(now) {
    if(screen!=='race') return;
    const dt=Math.min(.1, Math.max(0,(now-last)/1000));
    last=now;
    let left=dt;
    while(left>1e-8) {
      const step=Math.min(1/120,left);
      game.tick(step);
      left-=step;
    }
    if(game.s.end) end+=dt;
    paint(dt);
    if(end>.78) finish();
    else raf=requestAnimationFrame(loop);
  }
  function resume() {
    show('race');
    last=performance.now();
    cancelAnimationFrame(raf);
    raf=requestAnimationFrame(loop);
  }
  function start() {
    primeAudio();
    view.reset();game=Surge.create(effect);
    messageTime=end=0;
    byId('feedback').textContent='';effect('clean');
    paint(0);
    resume();
  }
  function pause() {
    if(screen!=='race' || game.s.end) return;
    cancelAnimationFrame(raf);
    show('paused');
  }
  byId('start').onclick=start;
  byId('how').onclick=()=>show('guide');
  byId('back').onclick=()=>show('home');
  byId('pause').onclick=pause;
  function primaryAction() {
    if (screen==='paused') resume();
    else if (view && (screen==='guide' || screen==='result')) start();
  }
  // Mobile browsers may suppress the synthetic click immediately after a swipe.
  byId('action').onpointerup=e=>{
    if (e.pointerType==='touch' && e.isPrimary && document.elementFromPoint(e.clientX,e.clientY)===e.currentTarget) primaryAction();
  };
  byId('action').onclick=primaryAction;
  sound.onclick=()=>{
    sound.setAttribute('aria-pressed',String(sound.getAttribute('aria-pressed')!=='true'));
    primeAudio();
    effect('clean');
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden) pause()});
  window.addEventListener('blur',pause);
  scene.addEventListener('pointerdown',e=>{
    if(screen!=='race'||!e.isPrimary)return;
    scene.setPointerCapture(e.pointerId);
    finger={id:e.pointerId,x:e.clientX,y:e.clientY,launch:-1};
  });
  function drag(e){
    if(!finger||finger.id!==e.pointerId)return;
    const dx=e.clientX-finger.x,dy=e.clientY-finger.y;
    const w=scene.clientWidth;
    if(game.s.t-finger.launch<.13){finger.x=e.clientX;finger.y=e.clientY;return}
    if(Math.abs(dy)>Math.max(20,w*.075)&&Math.abs(dy)>Math.abs(dx)*.84){
      game.act(dy<0?'up':'down');
      finger.x=e.clientX;finger.y=e.clientY;
    }else if(Math.abs(dx)>1.4){
      const wasWall=game.s.wall;
      game.aim(game.s.aim+dx/(w*.244));
      if(wasWall && !game.s.wall)finger.launch=game.s.t;
      finger.x=e.clientX;
      if(Math.abs(dx)>Math.abs(dy))finger.y=e.clientY;
    }
  }
  scene.addEventListener('pointermove',drag);
  scene.addEventListener('pointerup',e=>{drag(e);if(finger?.id===e.pointerId)finger=null});
  scene.addEventListener('pointercancel',()=>{finger=null});
  window.addEventListener('keydown',e=>{
    if(e.repeat) return;
    if(e.key==='Escape') {
      if(screen==='paused') resume();
      else pause();
    }
    if(screen==='race' && ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)) {
      e.preventDefault();
      game.act(e.key.slice(5).toLowerCase());
    }
  });
})();
