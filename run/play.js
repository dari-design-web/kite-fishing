'use strict';

(() => {
  const byId = id => document.getElementById(id);
  const draw = harbor(byId('scene'));
  const scene = byId('scene');
  let game, screen = 'home', elapsed = 0, last = 0, end = 0, raf = 0;
  let messageTime = 0, audio, finger;
  const sound = byId('sound');
  const recordKey = 'kite-run-harbor-01';
  const energyBar = byId('energy').querySelector('i');
  const effects = {
    step:[370], fly:[392,622,880], land:[170], ready:[720], wall:[190,242],
    clean:[659,880], cut:[523,784], kick:[493,659,987,1318],
    miss:[212,122], won:[523,659,784,1047,1318], lost:[392,330,247]
  };
  function primeAudio() {
    if (!window.AudioContext || sound.getAttribute('aria-pressed') === 'false') return;
    audio ??= new AudioContext();
    if (audio.state==='suspended') audio.resume().catch(()=>{});
  }
  function effect(name, text) {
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
    (effects[name]||[]).forEach((note,i)=>{
      const at=audio.currentTime+i*(name==='wall'?.21:.085);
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
  function finish() {
    const s=game.state;
    const won=s.outcome==='won';
    const stars=won?1+(s.short?1:0)+(s.short && !s.hits && !s.detours?1:0):0;
    let best;
    try {
      const old=Number(localStorage.getItem(recordKey));
      if (old>0 && old<Course.deadline) best=old;
      if(won && (!best || s.t<best)) {
        best=s.t;
        localStorage.setItem(recordKey,String(best));
      }
    } catch { /* Storage is optional in embedded browsers. */ }
    byId('face').src=won?'../travel/assets/kite_hello.png':'../games/pounce/assets/kite_hurt.webp';
    byId('portrait').className=s.outcome;
    byId('headline').textContent=won?'搶回雨帽了！':'海鷗飛上船了';
    byId('stars').textContent=won?'★'.repeat(stars)+'☆'.repeat(3-stars):'';
    byId('summary').textContent=s.t.toFixed(1)+' 秒　'+(s.short?'貨櫃捷徑':'碼頭外圈')+'　蹬牆 '+s.kicks+' 次';
    let reason;
    if (won) reason=stars===3?'抄近路、零碰撞、彎道全對！':!s.short?'第二面牆蹬出去，就能多一星！':'下一趟避開所有碰撞，兩個彎都切進去。';
    else if (!s.late && s.gap<=.2) reason='最後要跟雨帽跑同一條線。看地上的黃色箭頭！';
    else if (!s.short && s.lost<5) reason='靠右飛上第二面牆，再上滑蹬出去，能省 3 秒。';
    else reason=s.lastError || '留意路面箭頭，提前切到黃帽子那一線。';
    byId('reason').textContent=reason;
    byId('best').textContent=best?'本機最快　'+best.toFixed(2)+' 秒':'';
    show('result');
  }
  function paint(dt) {
    const s=game.state;
    draw(s,elapsed,end);
    const digits=byId('seconds');
    digits.textContent=Math.max(0,Course.deadline-s.t).toFixed(1);
    digits.style.color=s.t>31?'#ffdb55':'white';
    byId('fill').style.width=Math.min(100,(s.pos+s.lead)/3.6)+'%';
    byId('rival').style.left=Math.min(100,(s.gap+s.pos+s.lead)/3.6)+'%';
    messageTime-=dt;
    if(messageTime<=0) byId('feedback').textContent='';
    const hint=game.prompt();
    const prompt=byId('prompt');
    if(prompt.textContent!==hint) prompt.textContent=hint;
    const wall=s.wall>=0;
    byId('mode').textContent=wall?'蹬牆':s.air?'飛行':s.rest?'回氣':'短飛';
    const energy=wall?Math.min(1,s.wallTime/.35):s.air?s.air/Course.flight:1-s.rest/.8;
    energyBar.style.width=(energy*100)+'%';
    energyBar.style.background=wall?'#ffdb55':s.rest?'#91afc1':s.air && energy<.25?'#ff8753':'#48efe5';
  }
  function loop(now) {
    if(screen!=='race') return;
    const dt=Math.min(.1, Math.max(0,(now-last)/1000));
    last=now;
    elapsed+=dt;
    let left=dt;
    while(left>1e-8) {
      const step=Math.min(1/120,left);
      game.tick(step);
      left-=step;
    }
    if(game.state.outcome) end+=dt;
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
    game=Course.create(effect);
    elapsed=messageTime=end=0;
    effect('clean');
    paint(0);
    resume();
  }
  function pause() {
    if(screen!=='race' || game.state.outcome) return;
    cancelAnimationFrame(raf);
    show('paused');
  }
  byId('start').onclick=start;
  byId('how').onclick=()=>show('guide');
  byId('back').onclick=()=>show('home');
  byId('pause').onclick=pause;
  function primaryAction() {
    if (screen==='paused') resume();
    else if (screen==='guide' || screen==='result') start();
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
    if(screen!=='race' || !e.isPrimary) return;
    scene.setPointerCapture(e.pointerId);
    finger={id:e.pointerId,x:e.clientX,y:e.clientY};
  });
  function drag(e) {
    if(!finger || e.pointerId!==finger.id) return;
    const dx=e.clientX-finger.x, dy=e.clientY-finger.y;
    if(Math.max(Math.abs(dx),Math.abs(dy))<Math.max(18,scene.clientWidth*.058)) return;
    game.swipe(Math.abs(dx)>Math.abs(dy)?dx<0?'left':'right':dy<0?'up':'down');
    finger=null;
  }
  scene.addEventListener('pointermove',drag);
  scene.addEventListener('pointerup',e=>{drag(e); if(finger?.id===e.pointerId) finger=null});
  scene.addEventListener('pointercancel',()=>{finger=null});
  window.addEventListener('keydown',e=>{
    if(e.repeat) return;
    if(e.key==='Escape') {
      if(screen==='paused') resume();
      else pause();
    }
    if(screen==='race' && ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)) {
      e.preventDefault();
      game.swipe(e.key.slice(5).toLowerCase());
    }
  });
})();
