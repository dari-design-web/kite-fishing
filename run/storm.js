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
  const recordKey = 'kite-run-storm-04';
  const energyBar = byId('energy').querySelector('i');
  const effects = {
    counter:[220,440,659,988],blade:[880,493],slam:[196,98],sweep:[262,523,880],warning:[196,147],heal:[494,622,740],ring:[988,1318],early:[293],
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
    if(['miss','perfect','burst','smash','counter'].includes(name)&&navigator.vibrate&&document.hasFocus())navigator.vibrate(name==='burst'?[27,25,32]:16);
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
    if (['blade','sweep','counter','slam','step','fly','burst','kick','splash','smash','dive','perfect'].includes(name)) whoosh(name);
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
    byId('practice').hidden=next!=='guide' && !(next==='result' && game.s.b>=108);
    byId('action').textContent=next==='paused'?'繼續跑':next==='result'?'再追一次':'開始追逐';
  }
  function finish(){
    const s=game.s,won=s.end==='won';
    let best=0;
    try{
      best=Number(localStorage.getItem(recordKey))||0;
      if(won && !s.practice && s.score>best){best=s.score;localStorage.setItem(recordKey,best)}
    }catch{}
    if(!won)byId('face').src='../games/pounce/assets/kite_hurt.webp';
    byId('portrait').className=s.end;
    byId('headline').textContent=won?'搶回金羽帽了！':!s.hp?'小鳶摔了一跤':s.boss?'蟹船長守住了！':'海鷗溜走了！';
    const full=s.blade&&s.slam&&s.sweep;
    const stars=won?1+Number(s.smashes>=5)+Number(s.smashes>=5&&full&&s.hits<=1):0;
    byId('stars').textContent=won?'★'.repeat(stars)+'☆'.repeat(3-stars):'';
    byId('summary').textContent=s.score+' 分 ‧ '+s.t.toFixed(1)+' 秒 ‧ 反擊 '+(3-s.boss)+' / 3\n風刃 '+s.blade+'　俯衝 '+s.slam+'　橫掃 '+s.sweep+'\n撞破 '+s.smashes+' 個　金環 '+s.hoops+' 枚';
    byId('summary').style.whiteSpace='pre-line';
    byId('reason').textContent=!won?s.reason:stars===1?'下趟破壞五個目標，拿第二星！':stars===2?'三種招式都打中，且受傷不超過一次，拿三星！':'三招全中！最高 '+s.peak+' 連擊。';
    byId('best').textContent=best?'本機最高　'+best+' 分':'';
    if(s.practice){
      byId('stars').textContent='';
      byId('best').textContent='練習模式　不列入最高分';
      if(won)byId('reason').textContent='反擊成功！試試從東岸碼頭一路跑到底。';
    }
    show('result');
    if(s.practice)byId('action').textContent='從頭挑戰';
  }
  const hearts=byId('hearts');
  hearts.innerHTML='<span>♥</span>'.repeat(4);
  function paint(dt){
    const s=game.s;
    view.draw(s,dt,end);
    byId('seconds').textContent=s.score;
    byId('chain').textContent=s.chain>1?s.chain+' 連擊':'';
    byId('fill').style.width=Math.min(100,s.b/152*100)+'%';
    byId('rival').style.left=Math.min(100,(s.b+3.1)/152*100)+'%';
    for(let i=0;i<4;i++)hearts.children[i].classList.toggle('empty',i>=s.hp);
    byId('speed').querySelector('strong').textContent=Math.round(s.rate*36);
    byId('speed').classList.toggle('boost',!!(s.power||s.fast));
    messageTime-=dt;
    if(messageTime<=0)byId('feedback').textContent='';
    const hint=game.hint();
    byId('prompt').textContent=hint;
    byId('prompt').classList.toggle('alert',hint.includes('紅區')||!!s.orb?.locked);
    byId('hud').classList.toggle('fire',!!s.power);
    const battle=s.b>=108&&s.boss>0;
    byId('sector').textContent=battle?'蟹船長　'+(3-s.boss)+'/3':(s.b<29?'東岸碼頭':s.b<60?'漁船甲板':s.b<95?'夜港燈火':s.b<108?'防波堤':'搶回金羽帽')+'  ◉ '+s.hoops%3+'/3';
    byId('prompt').classList.toggle('parry',!!s.orb?.warn&&!s.orb.used);
    byId('hud').classList.toggle('battle',battle);
    byId('mode').textContent=battle?(s.cool?'回氣':'反擊'):(s.b>=108?'追帽':s.power?'覺醒 '+s.power.toFixed(1)+'s':'覺醒');
    energyBar.style.width=(battle?100*(1-s.cool/.52):s.b>=108?100*(s.b-108)/44:s.power?s.power*25:s.charge)+'%';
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
    if(end>1.05) finish();
    else raf=requestAnimationFrame(loop);
  }
  function resume() {
    show('race');
    last=performance.now();
    cancelAnimationFrame(raf);
    raf=requestAnimationFrame(loop);
  }
  function start(practice=false) {
    primeAudio();
    view.reset();game=Surge.create(effect,practice);
    document.querySelector('.test').textContent=practice?'打王練習':'V4 試跑';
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
  byId('start').onclick=()=>start();
  byId('practice').onclick=()=>start(true);
  byId('how').onclick=()=>show('guide');
  byId('back').onclick=()=>{document.querySelector('.test').textContent='V4 試跑';show('home')};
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
    finger={id:e.pointerId,x:e.clientX,y:e.clientY,launch:-1,sx:e.clientX,sy:e.clientY,time:game.s.t,moved:false};
  });
  function drag(e){
    if(!finger||finger.id!==e.pointerId)return;
    if(Math.hypot(e.clientX-finger.sx,e.clientY-finger.sy)>11)finger.moved=true;
    const dx=e.clientX-finger.x,dy=e.clientY-finger.y;
    const w=scene.clientWidth;
    if(game.s.t-finger.launch<.13){finger.x=e.clientX;finger.y=e.clientY;return}
    if(Math.abs(dy)>Math.max(20,w*.075)&&Math.abs(dy)>Math.abs(dx)*.84){
      game.act(dy<0?'up':'down');
      finger.x=e.clientX;finger.y=e.clientY;
    }else if(finger.moved&&Math.abs(dx)>1.4){
      const wasWall=game.s.wall;
      game.aim(game.s.aim+dx/(w*.244));
      if(wasWall && !game.s.wall)finger.launch=game.s.t;
      finger.x=e.clientX;
      if(Math.abs(dx)>Math.abs(dy))finger.y=e.clientY;
    }
  }
  scene.addEventListener('pointermove',drag);
  scene.addEventListener('pointerup',e=>{drag(e);if(finger?.id===e.pointerId){if(!finger.moved && game.s.t-finger.time<.39)game.act('tap');finger=null}});
  scene.addEventListener('pointercancel',()=>{finger=null});
  window.addEventListener('keydown',e=>{
    if(e.repeat) return;
    if(screen==='race'&&e.code==='Space'){e.preventDefault();game.act('tap');return}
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
