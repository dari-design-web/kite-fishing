(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const stage = byId('stage');
  const sea = byId('sea');
  const ctx = sea.getContext('2d');
  const burst = byId('burst');
  const signal = byId('signal');
  const bestKey = 'kiteWake.best.v1';
  const soundKey = 'kiteWake.sound.v1';
  const sides = ['左', '右'];
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  function readLocal(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function saveLocal(key, value) {
    try { localStorage.setItem(key, value); } catch { /* The run can still finish when storage is unavailable. */ }
  }
  function best() {
    const value = Number(readLocal(bestKey));
    return Number.isFinite(value) && value > 0 ? value : 0;
  }
  let soundOn = readLocal(soundKey) !== 'off';
  let audio;
  function unlockAudio() {
    if (!soundOn) return;
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!audio && Audio) audio = new Audio();
      if (audio?.state === 'suspended') audio.resume().catch(() => {});
    } catch { /* Audio is optional. */ }
  }
  function setSoundButton() {
    byId('sound').setAttribute('aria-pressed', String(soundOn));
    byId('sound').setAttribute('aria-label', soundOn ? '關閉音效' : '開啟音效');
    byId('sound').textContent = soundOn ? '♪' : '♩';
  }
  function note(from, to, offset, duration, volume, shape = 'sine') {
    if (!audio || !soundOn || audio.state !== 'running') return;
    const at = audio.currentTime + offset;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = shape;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + duration);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(gain).connect(audio.destination);
    osc.onended = () => { osc.disconnect(); gain.disconnect(); };
    osc.start(at);
    osc.stop(at + duration + 0.01);
  }
  function feedback(type) {
    if (type === 'catch' || type === 'double' || type === 'shoal') {
      note(850, 280, 0, .14, .055, 'triangle');
      note(418, 627, .07, .18, .07);
      if (type !== 'catch') {
        note(627, 837, .16, .18, .075);
        note(837, type === 'double' ? 1254 : 940, .26, .24, .06);
        if (!reduceMotion.matches && navigator.vibrate) navigator.vibrate(type === 'double' ? [16, 26, 32] : 18);
      }
    } else if (['wrong', 'early', 'timeout', 'over'].includes(type)) {
      note(210, 104, 0, .19, .065, 'triangle');
    }
  }
  function setText(el, value) {
    if (el.textContent !== String(value)) el.textContent = value;
  }
  const viewEls = { intro: byId('intro'), hud: byId('hud'), deck: byId('deck'), summary: byId('summary') };
  let view = 'title';
  function setView(next) {
    view = next;
    stage.dataset.view = next;
    viewEls.intro.hidden = next !== 'title';
    viewEls.hud.hidden = viewEls.deck.hidden = next !== 'play';
    viewEls.summary.hidden = next !== 'over';
    if (next !== 'play') burst.hidden = true;
  }
  let s = WakeGame.create(() => .42);
  let previousFrame = null;
  let clock = 0;
  let width = 0, height = 0, ratio = 1;
  function resize() {
    const box = sea.getBoundingClientRect();
    width = box.width;
    height = box.height;
    ratio = Math.min(2, devicePixelRatio || 1);
    sea.width = Math.max(1, Math.round(width * ratio));
    sea.height = Math.max(1, Math.round(height * ratio));
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }
  function draw() {
    if (width && height) HarborArt.draw(ctx, s, width, height, reduceMotion.matches && view !== 'play' ? 0 : clock);
  }
  function hint() {
    if (s.phase === 'cross') {
      if (!s.canCross) return '翼力不足穿過逆風，小鳶會帶回這一口';
      if (s.headwind) return s.crossReady ? '換船花 14 翼力，放手就穩收' : '逆風來了，等白浪相交再換船';
      return s.crossReady ? '白浪交會！點另一艘，再撈一口' : '小鳶正切過去，等白浪交會';
    }
    if (s.phase === 'fish') {
      if (s.hasShoalChoice) return s.headwind ? '三魚補 18 翼力，逆風換船花 14' : '魚群補翼力，單魚可接雙撈';
      if (s.headwind) return '逆風尾流，先掠魚再決定要不要換船';
      if (s.round <= 2) return sides[s.lane] + '船尾有魚，點白浪或船鍵';
      return s.hasCross ? '找翻白的魚，留意交會處' : '銀魚翻面了，點那條尾流';
    }
    if (s.lastMiss && s.t - s.lastMiss.at < 1.4) {
      if (s.lastMiss.type === 'wrong') return '魚剛才在' + sides[s.lastMiss.targetLane] + '浪，等下一群';
      return s.lastMiss.text;
    }
    if (s.event.type === 'banked' && s.t - s.event.at < 1.2) return s.event.text;
    return '看兩艘船尾，等銀魚翻面';
  }
  let shownEvent = -1, burstUntil = 0;
  function sync() {
    setText(byId('score'), s.score);
    setText(byId('time'), Math.floor(s.t) + ' 秒');
    const energy = Math.round(s.energy);
    const gauge = byId('gauge');
    if (gauge.getAttribute('aria-valuenow') !== String(energy)) {
      gauge.setAttribute('aria-valuenow', String(energy));
      gauge.classList.toggle('low', energy <= 30);
      gauge.firstElementChild.style.transform = 'scaleX(' + energy / 100 + ')';
    }
    setText(signal, hint());
    const e = s.event;
    if (shownEvent !== e.id) {
      shownEvent = e.id;
      const success = ['catch', 'double', 'shoal'].includes(e.type);
      const loss = ['wrong', 'early', 'timeout'].includes(e.type);
      if (success || loss) {
        feedback(e.type);
        burst.hidden = false;
        burst.dataset.kind = loss ? 'miss' : e.type;
        setText(burst.firstElementChild, loss ? (e.type === 'early' ? '換早了' : e.type === 'timeout' ? '沉下去了' : '撲了空') : e.text);
        let detail = '＋' + e.delta + ' 分';
        if (e.type === 'double') detail += s.headwind ? '・拍翅 −14' : '・兩條白浪，一次收翅';
        if (e.type === 'shoal') detail += '・翼力回升';
        if (e.type === 'wrong') detail = '剛才在' + sides[e.targetLane] + '浪，等下一群';
        else if (loss) detail = e.text;
        setText(burst.lastElementChild, detail);
        burstUntil = s.t + (e.type === 'double' ? 1.15 : .88);
      }
    }
    if (s.t >= burstUntil) burst.hidden = true;
  }
  function finish() {
    const high = Math.max(best(), s.score);
    if (high > best()) saveLocal(bestKey, String(high));
    setText(byId('cause'), s.lastMiss ? s.lastMiss.text + '，翼力用完了。' : '翼力用完了。');
    setText(byId('finalScore'), s.score);
    setText(byId('finalTime'), Math.floor(s.t) + ' 秒');
    setText(byId('finalFish'), s.fish + ' 尾');
    setText(byId('finalDouble'), s.doubles + ' 次');
    setText(byId('best'), high + ' 分');
    feedback('over');
    setView('over');
    byId('again').focus({preventScroll:true});
  }
  function step(stamp) {
    const dt = previousFrame === null ? 0 : Math.max(0, Math.min(.05, (stamp - previousFrame) / 1000));
    previousFrame = stamp;
    if (!document.hidden) {
      clock += dt;
      if (view === 'play') {
        WakeGame.update(s, dt);
        sync();
        if (s.mode === 'over') finish();
      }
      draw();
    }
    requestAnimationFrame(step);
  }
  function begin() {
    unlockAudio();
    s = WakeGame.create();
    previousFrame = null;
    burstUntil = 0;
    shownEvent = -1;
    burst.hidden = true;
    setView('play');
    sync();
    draw();
  }
  function choose(lane) {
    if (view !== 'play' || (lane !== 0 && lane !== 1)) return;
    WakeGame.tap(s, lane);
    sync();
    draw();
    if (s.mode === 'over') finish();
  }
  sea.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    const box = sea.getBoundingClientRect();
    choose(HarborArt.hitLane(e.clientX - box.left, e.clientY - box.top, width, height, s));
  });
  ['port', 'starboard'].forEach((id, lane) => byId(id).addEventListener('click', () => choose(lane)));
  byId('start').addEventListener('click', begin);
  byId('again').addEventListener('click', begin);
  byId('sound').addEventListener('click', () => {
    soundOn = !soundOn;
    saveLocal(soundKey, soundOn ? 'on' : 'off');
    unlockAudio();
    if (!soundOn && audio?.state === 'running') audio.suspend().catch(() => {});
    setSoundButton();
    if (soundOn) note(627, 837, 0, .12, .05);
  });
  addEventListener('keydown', e => {
    if (view === 'play' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      if (!e.repeat) choose(e.key === 'ArrowLeft' ? 0 : 1);
    }
  });
  document.addEventListener('visibilitychange', () => { previousFrame = null; });
  new ResizeObserver(() => { resize(); draw(); }).observe(stage);
  setSoundButton();
  if (best()) byId('previous').textContent = '本機最佳　' + best() + ' 分';
  resize();
  requestAnimationFrame(step);
})();
