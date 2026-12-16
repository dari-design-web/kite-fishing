(() => {
  'use strict';
  const {courses,Run} = window.SurfLevels;
  const $ = id => document.getElementById(id);
  const stage = $('stage');
  const canvas = $('surface');
  const scene = new LevelScene(canvas);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const recordKey = 'kite.surfLevels.progress.v2';
  const soundKey = 'kite.surfLevels.sound.v1';
  const categories = {harbor:'學飛', flag:'飛高', fish:'收集', race:'飛遠', boss:'打王'};
  const stationTitles = c => c.name.split('・').pop();
  function read(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  }
  function write(key,value) {
    try { localStorage.setItem(key,JSON.stringify(value)); } catch { /* A private session can still play all five stages. */ }
  }
  function cleanRecords(value) {
    const out = {};
    if (!value || typeof value !== 'object') return out;
    for (const c of courses) {
      const saved = value[c.id];
      if (saved && Number.isInteger(saved.stars) && saved.stars >= 1 && saved.stars <= 3) {
        out[c.id] = {stars:saved.stars, time:Number.isFinite(saved.time) && saved.time>0 ? saved.time : null};
      }
    }
    return out;
  }
  let records = cleanRecords(read(recordKey));
  const priorRoute = cleanRecords(read('kite.surfLevels.progress.v1'));
  const unlocked = id => id === 1 || !!records[id-1] || !!priorRoute[id-1];
  let selected = courses.find(c => unlocked(c.id) && !records[c.id]) || courses[0];
  let mode = 'map', run = null, clock = 0, sinceFinish = 0, frameId = 0, last = null;
  let pointer = null, keyboard = false, sound = read(soundKey) !== false;
  const setText = (el,text) => { if (el.textContent !== String(text)) el.textContent=String(text); };
  const seconds = t => window.SurfLevels.displayTime(t) + ' 秒';
  const stars = n => '★'.repeat(n) + '☆'.repeat(3-n);
  function selectCourse(c) {
    selected=c;
    $('starGuide').open=false;
    setText($('courseType'), categories[c.kind]+'　／　'+c.place);
    setText($('coursePB'), records[c.id]?.time ? '本機最快 '+seconds(records[c.id].time) : '');
    setText($('briefTitle'),stationTitles(c));
    setText($('briefText'),c.brief);
    const rules = c.starTips.map(rule=>{const li=document.createElement('li');li.textContent=rule;return li;});
    $('starRules').replaceChildren(...rules);
    $('start').disabled=!unlocked(c.id);
    setText($('start'),unlocked(c.id) ? '出發乘浪　↗' : '先取得上一站的第一顆星');
    for(const button of $('stations').children) button.setAttribute('aria-current',String(Number(button.dataset.course)===c.id));
  }
  function mapView() {
    stopFinger();
    scene.quiet();
    if(frameId)cancelAnimationFrame(frameId);
    frameId=0;last=null;run=null;
    change('map');
    const stations=courses.map(c=>{
      const b=document.createElement('button'),stamp=document.createElement('span'),names=document.createElement('span');
      const title=document.createElement('strong'),place=document.createElement('small'),mark=document.createElement('span');
      b.type='button';b.dataset.course=String(c.id);b.className='stop';
      stamp.className='stamp';stamp.textContent=String(c.id);
      title.textContent=c.name;place.textContent=categories[c.kind];names.append(title,place);
      mark.className=unlocked(c.id)?'stars':'locked';
      mark.textContent=unlocked(c.id)?stars(records[c.id]?.stars||0):'待解鎖';
      b.append(stamp,names,mark);
      b.addEventListener('click',()=>selectCourse(c));
      return b;
    });
    $('stations').replaceChildren(...stations);
    const total=Object.values(records).reduce((n,r)=>n+r.stars,0);
    setText($('totalStars'),'★ '+total+' / '+(courses.length*3));
    selectCourse(selected);
  }
  function change(next) {
    mode=next;stage.dataset.screen=next;
    $('map').hidden=next!=='map';
    $('hud').hidden=next!=='play' && next!=='outro';
    $('teach').hidden=next!=='play';
    $('paused').hidden=next!=='pause';$('result').hidden=next!=='result';
  }
  function stopFinger() {
    if(pointer!==null && canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
    pointer=null;keyboard=false;
    if(run && !run.result) run.cancelInput();
  }
  function start() {
    if(!unlocked(selected.id))return;
    stopFinger();scene.reset();scene.unlock();
    run=new Run(selected.id);clock=0;last=null;sinceFinish=0;
    change('play');
    setText($('flightName'),selected.name);
    updateHUD();scene.draw(run,clock,{playing:true,reduced:reduceMotion.matches});
    canvas.focus({preventScroll:true});schedule();
  }
  function updateHUD() {
    setText($('progress'),run.hudDetail);
    const left=Math.max(0,selected.limit-run.realTime);
    setText($('timeLeft'),Math.ceil(left-1e-8)+' 秒');
    $('timeLeft').classList.toggle('urgent',left<=5);
    setText($('streak'),run.combo>=2?'連續完美 ×'+run.combo:'完美 '+run.perfects+' 次');
    const pct=run.goal>0?Math.round(Math.max(0,Math.min(1,run.progress/run.goal))*100):0;
    const bar=$('goalBar');
    if(bar.getAttribute('aria-valuenow')!==String(pct)){
      bar.setAttribute('aria-valuenow',String(pct));
      bar.firstElementChild.style.transform='scaleX('+pct/100+')';
    }
    const hints={harbor:'下坡按住，看到菱形放手起飛',flag:'紅浪谷底放手，飛上屋脊取幡',fish:'先張翅接魚，飛起後再按住可以俯衝',race:'下坡按住加速，搶在雨前進港',boss:'紅浪放手起跳，鼓面亮起時按住下壓'};
    const hint=run.hint || (clock<4 ? hints[selected.kind] : '');
    if(hint) {
      setText($('teach'),hint);$('teach').hidden=false;
    } else $('teach').hidden=true;
  }
  function saveResult(r) {
    if(!r.win)return;
    function best(id,entry) {
      const old=records[id];
      const times=[old?.time,entry.time].filter(Number.isFinite);
      records[id]={stars:Math.max(old?.stars||0,entry.stars),time:times.length?Math.min(...times):null};
    }
    for(const [id,saved] of Object.entries(cleanRecords(read(recordKey))))best(id,saved);
    best(selected.id,r);
    write(recordKey,records);
  }
  function showResult() {
    const r=run.result;
    change('result');
    setText($('resultCourse'),selected.name);
    setText($('resultTime'),seconds(r.time));
    setText($('starAward'),stars(r.stars));$('starAward').setAttribute('aria-label',r.stars+' 顆星');
    setText($('outcome'),r.win?(selected.kind==='boss'?'雷雲散了':'航站完成'):'再試一趟');
    setText($('resultMetric'),r.metric);
    setText($('reason'),r.reason);
    setText($('nextStar'),!r.win?'過關目標：'+selected.starTips[0]:r.stars<3?'下一顆星：'+selected.starTips[r.stars]:'三星到手');
    const following=courses.find(c=>c.id===selected.id+1);
    $('next').hidden=!r.win || !following;
    if(following)setText($('next'),'下一站　'+following.place+' →');
  }
  function frame(ts) {
    frameId=0;
    if(mode!=='play' && mode!=='outro')return;
    const dt=last===null?0:Math.min(selected.limit+1,Math.max(0,(ts-last)/1000));
    last=ts;clock+=dt;
    if(mode==='play') {
      // Account for visible time even when a low-end phone drops frames.
      let remaining=dt;
      while(remaining>0 && !run.result) {
        const step=Math.min(remaining,0.25);
        run.update(step);
        remaining-=step;
      }
      for(const event of run.events.splice(0))scene.event(event,run);
      updateHUD();
      if(run.result){
        stopFinger();saveResult(run.result);change('outro');
        sinceFinish=run.result.win ? 0.8 : 0;
      }
    } else sinceFinish-=dt;
    scene.draw(run,clock,{playing:mode==='play',reduced:reduceMotion.matches});
    if(mode==='outro'&&sinceFinish<=0)showResult();
    if(mode==='play'||mode==='outro')schedule();
  }
  function schedule() { if(!frameId)frameId=requestAnimationFrame(frame); }
  function pause() {
    if(mode!=='play')return;
    stopFinger();scene.quiet();change('pause');last=null;
    if(frameId)cancelAnimationFrame(frameId);frameId=0;
  }
  function resume() {
    if(mode!=='pause')return;
    change('play');last=null;scene.unlock();canvas.focus({preventScroll:true});schedule();
  }
  function soundButton() {
    scene.setSound(sound);
    $('sound').setAttribute('aria-pressed',String(sound));
    $('sound').setAttribute('aria-label',sound?'關閉音效':'開啟音效');
    setText($('sound'),sound?'♪':'♩');
  }
  canvas.addEventListener('pointerdown',e=>{
    if(mode!=='play'||pointer!==null||!e.isPrimary||e.button!==0)return;
    e.preventDefault();pointer=e.pointerId;
    if(e.isTrusted)canvas.setPointerCapture(e.pointerId);
    if(!keyboard)run.input(true);
  });
  canvas.addEventListener('pointerup',e=>{
    if(e.pointerId!==pointer)return;
    pointer=null;if(mode==='play'&&!keyboard)run.input(false);
  });
  const cancel=e=>{if(e.pointerId===pointer){pointer=null;if(!keyboard && mode==='play')run.cancelInput();}};
  canvas.addEventListener('pointercancel',cancel);canvas.addEventListener('lostpointercapture',cancel);
  document.addEventListener('keydown',e=>{
    if(e.code==='Escape'){if(mode==='play')pause();else if(mode==='pause')resume();return;}
    if(e.code==='Space' && mode==='play' && document.activeElement===canvas){
      e.preventDefault();if(!e.repeat&&!keyboard){keyboard=true;if(pointer===null)run.input(true);}
    }
  });
  document.addEventListener('keyup',e=>{
    if(e.code==='Space'&&keyboard){keyboard=false;if(pointer===null&&mode==='play')run.input(false);}
  });
  $('start').addEventListener('click',start);$('retry').addEventListener('click',start);
  $('pauseRetry').addEventListener('click',start);$('pause').addEventListener('click',pause);
  $('resume').addEventListener('click',resume);
  $('next').addEventListener('click',()=>{
    const next=courses.find(c=>c.id===selected.id+1);
    if(next&&unlocked(next.id)){selected=next;start();}
  });
  $('pauseMap').addEventListener('click',mapView);$('backMap').addEventListener('click',mapView);
  $('sound').addEventListener('click',()=>{sound=!sound;write(soundKey,sound);soundButton();if(sound)scene.unlock();else scene.quiet();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){if(mode==='outro')showResult();else pause();}last=null;});
  window.addEventListener('blur',()=>{if(mode==='play')pause();});
  function resize() {
    const rect=canvas.getBoundingClientRect();
    if(rect.width&&rect.height){scene.resize(rect.width,rect.height,Math.min(2,devicePixelRatio||1));if(run)scene.draw(run,clock,{playing:mode==='play',reduced:reduceMotion.matches});}
  }
  new ResizeObserver(resize).observe(stage);
  reduceMotion.addEventListener('change',()=>scene.setReduced(reduceMotion.matches));
  scene.setReduced(reduceMotion.matches);soundButton();resize();mapView();
  if(navigator.webdriver) {
    Object.defineProperty(window,'__surfLevels',{value:Object.freeze({
      view:()=>scene.view, snapshot:()=>({mode,id:selected.id,time:run?.realTime,progress:run?.progress,goal:run?.goal,result:run?.result||null})
    })});
  }
})();
