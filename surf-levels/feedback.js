// Surf's original Web Audio, spray particles, popups and reduced-motion controls.
class SurfFeedback {
  static cues = {
    down:       { air: 1300, body: [210, 125], tail: [150, 110], level: 0.14 },
    launch:     { air: 6000, body: [230, 920], tail: [750, 1530], level: 0.40, priority: 3 },
    skim:       { air: 2600, body: [440, 392], tail: [580, 495], level: 0.13 },
    perfect:    { air: 3800, body: [330, 330], tail: [495, 495], level: 0.56, priority: 2 },
    fever:      { air: 4600, body: [523, 784], tail: [988, 1046], level: 0.46, priority: 2 },
    feverEnd:   { air: 1900, body: [620, 325], tail: [320, 185], level: 0.34, priority: 2 },
    milestone:  { air: 2400, body: [523, 659], tail: [784, 988], level: 0.32, priority: 2 },
    fish:       { air: 4200, body: [710, 1160], tail: [1520, 1370], level: 0.42, priority: 4 },
    landmark:   { air: 2100, body: [659, 784], tail: [988, 1046], level: 0.23 },
    gull:       { air: 2500, body: [784, 1046], tail: [1175, 988], level: 0.21 },
    comboBreak: { air: 1150, body: [311, 247], tail: [247, 196], level: 0.19 },
    crash:      { air: 1900, body: [208, 85], tail: [135, 78], level: 0.54, priority: 3 },
    drag:       { air: 900, body: [196, 132], tail: [140, 104], level: 0.24 },
    dive:       { air: 5200, body: [392, 587], tail: [784, 880], level: 0.30, priority: 2 },
    flag:       { air: 3050, body: [659, 988], tail: [988, 1318], level: .45, priority: 4 },
    gate:       { air: 1840, body: [523, 659], tail: [784, 1046], level: .43, priority: 4 },
    drum:       { air: 460, body: [155, 48], tail: [230, 82], level: .79, priority: 4 },
    drumMiss:   { air: 2600, body: [260, 190], tail: [320, 220], level: .18 },
    release:    { air: 1750, body: [310, 235], tail: [400, 320], level: .12 },
    end:        { air: 1160, body: [152, 53], tail: [99, 49], level: 0.60, priority: 3 }
  };

  constructor() {
    this.sound = true;
    this.reduced = false;
    this.context = null;
    this.voices = new Set();
    this.featherStamps = new Map();
    this.particles = Array.from({ length: 150 }, () => ({ life: 0 }));
    this.popups = Array.from({ length: 6 }, () => ({ life: 0 }));
    this.reset();
  }

  reset() {
    this.clock = 0;
    this.trauma = 0;
    this.impactAt = 0;
    this.impactDirection = 0;
    this.springAt = -2;
    this.springKind = '';
    this.perfects = 0;
    this.particleCursor = 0;
    this.divePops = 0;
    this.prize = null;
    this.lastSound = { down: -1, skim: -1, launch: -1 };
    this.particles.forEach(p => { p.life = 0; });
    this.popups.forEach(p => { p.life = 0; });
    this.quiet();
  }

  unlock() {
    if (!this.sound) return;
    try {
      if (!this.context) {
        const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!Audio) return;
        this.context = new Audio();
        this.output = this.context.createGain();
        this.output.gain.value = 0.35;
        this.output.connect(this.context.destination);
        this.noise = this.context.createBuffer(1, Math.ceil(this.context.sampleRate * 0.25), this.context.sampleRate);
        const samples = this.noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      }
      if (this.context.state !== 'running') this.context.resume().catch(() => {});
    } catch {
      // Play remains available when the browser or OS has disabled Web Audio.
    }
  }

  setSound(enabled) {
    this.sound = Boolean(enabled);
    if (!this.sound) this.quiet();
    else if (this.context) this.unlock();
  }

  quiet() {
    for (const v of this.voices) this.cutVoice(v);
    this.cancelHaptic();
  }

  cancelHaptic() {
    if (this.hapticActive) globalThis.navigator?.vibrate?.(0);
    this.hapticActive = false;
  }

  vibrate(pattern) {
    if (!this.reduced && globalThis.navigator?.vibrate?.(pattern)) this.hapticActive = true;
  }

  cutVoice(voice) {
    // Release even a scheduled note before allocating another voice.
    voice.source.onended = null;
    try { voice.source.stop(); } catch {}
    voice.source.disconnect();
    voice.gain.disconnect();
    if (voice.filter) voice.filter.disconnect();
    this.voices.delete(voice);
  }

  setReduced(enabled) {
    this.reduced = Boolean(enabled);
    if (this.reduced) {
      this.cancelHaptic();
      this.trauma = 0;
      this.particles.forEach(p => { p.life = 0; });
    }
  }

  voice(shape, hz, endHz, delay, duration, level, priority = 1) {
    const ac = this.context;
    if (!this.sound || !ac || ac.state !== 'running' || !this.output) return;
    if (this.voices.size >= 8) return;
    const start = ac.currentTime + delay;
    const end = start + duration;
    const gain = ac.createGain();
    let source, filter;
    if (shape === 'spray') {
      source = ac.createBufferSource();
      source.buffer = this.noise;
      filter = ac.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 0.65;
      filter.frequency.setValueAtTime(hz, start);
      filter.frequency.exponentialRampToValueAtTime(endHz, end);
      source.connect(filter);
      filter.connect(gain);
    } else {
      source = ac.createOscillator();
      source.type = shape;
      source.frequency.setValueAtTime(hz, start);
      source.frequency.exponentialRampToValueAtTime(endHz, end);
      source.connect(gain);
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(level, start + Math.min(0.008, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    gain.connect(this.output);
    const voice = { source, gain, filter, priority };
    this.voices.add(voice);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      if (filter) filter.disconnect();
      this.voices.delete(voice);
    };
    source.start(start);
    source.stop(end);
  }

  play(type, beat = 1) {
    if (!this.sound || !this.context || this.context.state !== 'running') return;
    if (type === 'milestone' && this.prize && this.clock - this.prize.born < .16) return;
    const cue = SurfFeedback.cues[type];
    if (!cue) return;
    if (Object.hasOwn(this.lastSound, type)) {
      if (this.clock - this.lastSound[type] < 0.10) return;
      this.lastSound[type] = this.clock;
    }
    const priority = cue.priority || 1;
    // One sweeping breath leaves room for the perfect chime and the tailwind chord.
    if(type==='launch'){
      if(this.voices.size>=8){
        const low=[...this.voices].find(v=>v.priority<priority);
        if(low)this.cutVoice(low);
      }
      this.voice('spray',800,5500,0,.145,.58,priority);
      return;
    }
    const drumNotes = 3 + beat;
    const needed = this.voices.size + (type === 'drum' ? drumNotes : 3) - 8;
    if (needed > 0) {
      const victims = [...this.voices].filter(v => v.priority < priority).sort((a, b) => a.priority - b.priority);
      if (victims.length < needed) return;
      for (let i = 0; i < needed; i++) this.cutVoice(victims[i]);
    }
    if (type === 'drum') {
      // Keep an audible skin/rim attack above the low membrane resonance on small speakers.
      const base = 81 - beat * 7;
      this.voice('spray', 2400, 480, 0, .040, .62, priority);
      this.voice('triangle', 348, 115, .004, .105, .52, priority);
      this.voice('sine', 182, base, .009, .32 + beat * .04, .98, priority);
      for (let i = 0; i < beat; i++) {
        this.voice('triangle', 172 - 18 * i, base + 20, .11 + i * .15, .20, .34 / (i + 1), priority);
      }
      return;
    }
    let semitones = type === 'perfect' ? Math.min(12, Math.max(0, this.perfects - 1)) : 0;
    if (type === 'flag' || type === 'gate' || type === 'fish') semitones = [0, 4, 7][beat - 1] || 0;
    const pitch = 2 ** (semitones / 12);
    // The 22 ms water transient, pitched body and 130 ms overtone tail fit within 195 ms.
    this.voice('spray', cue.air, cue.air * 0.38, 0, 0.022, cue.level * 0.58, priority);
    this.voice('triangle', cue.body[0] * pitch, cue.body[1] * pitch, 0.008, 0.105, cue.level, priority);
    this.voice('sine', cue.tail[0] * pitch, cue.tail[1] * pitch, 0.065, 0.13, cue.level * 0.44, priority);
  }

  burst(x, y, count, kind) {
    if (this.reduced || !Number.isFinite(x) || !Number.isFinite(y)) return;
    // Seed positions stay in world space. The spray's local arc stays legible at every zoom.
    for (let i = 0; i < count; i++) {
      let slots = this.particles.length;
      while (slots-- && this.particles[this.particleCursor].life > 0) {
        this.particleCursor = (this.particleCursor + 1) % this.particles.length;
      }
      const p = this.particles[this.particleCursor];
      if (p.life > 0) return;
      this.particleCursor = (this.particleCursor + 1) % this.particles.length;
      const feather = kind === 'feather';
      const spread = (i + Math.random()) / count;
      p.x = x;
      p.y = y;
      p.dx = 0;
      p.dy = 0;
      p.vx = (spread - 0.60) * (feather ? 100 : 205);
      p.vy = -(feather ? 30 + Math.random() * 76 : 45 + Math.sin(spread * Math.PI) * 110 + Math.random() * 35);
      p.gravity = feather ? 117 : 360;
      p.spin = Math.random() * Math.PI;
      p.turn = (Math.random() - 0.5) * 8;
      p.size = feather ? 4 + Math.random() * 3.5 : 1.2 + Math.random() * 1.9;
      p.kind = kind;
      p.color = feather ? (i % 3 ? '#514641' : '#da9863') : (i % 3 ? '#f9fff5' : '#84edf1');
      p.duration = feather ? 0.44 + Math.random() * 0.16 : 0.34 + Math.random() * 0.25;
      p.life = p.duration;
    }
  }

  popup(e, headline, color) {
    // Reuse a free slot, else the one closest to fading out.
    // A new action replaces its own caption, preserving a just-earned objective.
    if (e.type === 'perfect' || e.reward) {
      this.popups.forEach(q => { if (q.major && (!q.reward || e.reward)) q.life = 0; });
    }
    const p = this.popups.find(q => q.life <= 0) || this.popups.reduce((a, b) => (a.life < b.life ? a : b));
    p.x = e.x;
    p.y = e.y;
    p.ax = null;
    p.ay = null;
    p.slot = 0;
    p.text = String(e.label || headline).slice(0, 24);
    p.detail = '';
    p.color = color;
    p.reward = Boolean(e.reward);
    p.major = p.reward || e.type === 'perfect';
    p.size = p.major && !p.reward ? .80 : 1;
    p.duration = p.reward ? .94 : p.major ? .58 : .75;
    if (p.reward) p.detail = e.detail || '';
    p.life = p.duration;
    p.born = this.clock;
    p.img = null;
  }

  bake(p, ctx) {
    // Each pop is rasterized once at its largest scale; frames only scale and fade the bitmap
    // (stroking 34 px text every frame was one of the costlier draws on slow phones).
    const titleFont = p.major ? '900 34px system-ui, sans-serif' : '800 17px system-ui, sans-serif';
    const detailFont = p.major ? '800 22px system-ui, sans-serif' : '750 15px system-ui, sans-serif';
    ctx.save();
    ctx.font = titleFont; p.tw = ctx.measureText(p.text).width; p.dw = 0;
    if (p.detail) { ctx.font = detailFont; p.dw = ctx.measureText(p.detail).width + 6; }
    ctx.restore();
    p.gw = p.tw + p.dw; p.imgW = p.gw + 14; p.imgH = p.major ? 48 : 28;
    const k = (ctx.getTransform().a || 1) * 1.4 * p.size;
    const c = p.canvas || (p.canvas = (ctx.canvas.ownerDocument || document).createElement('canvas'));
    c.width = Math.ceil(p.imgW * k); c.height = Math.ceil(p.imgH * k);
    const g = c.getContext('2d');
    g.setTransform(k, 0, 0, k, k * p.imgW / 2, k * p.imgH / 2);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = p.major ? 5 : 3.5; g.strokeStyle = p.major ? '#56390e' : '#17383a';
    g.font = titleFont; g.fillStyle = p.color;
    g.strokeText(p.text, -p.dw / 2, 0); g.fillText(p.text, -p.dw / 2, 0);
    if (p.detail) {
      g.font = detailFont; g.fillStyle = '#ffffff';
      const dx = (p.tw + 6) / 2, dy = p.major ? 2 : 1;
      g.strokeText(p.detail, dx, dy); g.fillText(p.detail, dx, dy);
    }
    p.img = c;
  }

  clearPopups() {
    this.popups.forEach(p => { p.life = 0; });
  }

  celebrate(e, run) {
    const beat = Math.max(1, Math.min(3, e.value || 1));
    const styles = {
      gate: ['點亮港燈', '#ffdf83'],
      flag: ['風幡到手', '#ffe191'],
      fish: ['接到飛魚', '#c7fff0'],
      drum: [['鼓面裂了', '鼓面破了', '雷雲散了'][beat - 1], '#ffd283']
    };
    const [label, color] = styles[e.type];
    this.prize = { kind: e.type, x: e.x, y: e.y, born: this.clock, beat };
    this.popup({ ...e, label, reward:true, detail:e.type === 'drum' ? '' : beat + '／' + (run.goal || 3) }, label, color);
    if (e.type === 'drum') {
      this.kick(.66 + .07 * beat, 1.85, beat === 3 ? [28, 38, 22, 42, 39] : [20, 24, 16]);
      this.burst(e.x, e.y, 14 + beat * 2, 'water');
    } else {
      this.kick(e.type === 'fish' ? .40 : .52, 2.1, e.type === 'fish' ? 18 : [12, 15, 16]);
      this.burst(e.x, e.y, e.type === 'fish' ? 12 : 8, 'water');
    }
    this.play(e.type, beat);
  }

  event(e, run) {
    if (!e || typeof e.type !== 'string') return;
    const x = e.x ?? run?.x;
    const y = e.y ?? run?.y;
    switch (e.type) {
      case 'drum':
      case 'flag':
      case 'fish':
      case 'gate':
        this.celebrate(e, run);
        return;
      case 'drumHint':
      case 'drumMiss':
        this.popups.forEach(p => { if (!p.reward) p.life = 0; });
        this.popup({ ...e, x, y }, '擦過鼓面', '#ffe6c4');
        break;
      case 'release':
        this.popup({ ...e, x, y }, '再對準谷底', '#ffe0bd');
        break;
      case 'perfect':
        this.perfects++;
        this.kick(this.perfects>=3?.6:.45,2.36,12);
        this.burst(x, y, 12, 'water');
        this.burst(x, y, 6, 'feather');
        this.popup({ ...e, x, y }, '完美貼浪', '#fff4a6');
        break;
      case 'fever':
        this.kick(.78,2.36,30);
        this.burst(x,y,14,'feather');
        break;
      case 'crash':
      case 'end':
        this.perfects = 0;
        if (!this.reduced && e.soft) {
          // An unpowered downhill is a drag: a soft spray and a dull "pff", no shake.
          this.vibrate(8);
        } else if (!this.reduced) {
          // Hits in the learning swell shake less, matching their halved cost.
          const learn = e.type === 'end' ? 1 : (e.learn ?? 1);
          this.trauma = Math.max(this.trauma, e.type === 'end' ? 1 : Math.sqrt(5 / 9) * (.72 + .28 * learn));
          this.impactAt = this.clock;
          this.impactDirection = e.type === 'end' ? 0 : Math.PI + 0.26;
          this.vibrate(e.type === 'end' ? [45, 65, 95] : 24);
        }
        this.burst(x, y, e.type === 'end' ? 15 : e.soft ? 6 : 10, 'water');
        if (e.soft) { this.play('drag'); return; }
        break;
      case 'comboBreak':
        // The HUD ring flashes instead; a text pop here only collided with the next reward.
        this.perfects = 0;
        break;
      case 'dive':
        this.burst(x, y, 9, 'water');
        if (this.divePops++ < 3) this.popup({ ...e, x, y }, '俯衝落浪', '#c9f3ff');
        break;
      case 'skim':
        this.burst(x, y, 5, 'water');
        if (e.value > 0) this.popup({ ...e, x, y }, '掠浪', '#d9faff');
        break;
      case 'launch':
        this.springAt=this.clock;this.springKind='launch';
        this.burst(x, y, 7, 'water');
        break;
      case 'land':
        this.springAt=this.clock;this.springKind='land';
        break;
      case 'record':
        this.burst(x,y,18,'feather');this.play('milestone');break;
      case 'landmark':
      case 'milestone':
        // The banner names the place; a second canvas label only overlapped the fish pops.
        break;
      case 'gull':
        this.popup({ ...e, x, y }, '避開海鷗', '#d9faff');
        break;
    }
    this.play(e.type);
  }

  kick(strength,direction,ms) {
    if(this.reduced)return;
    this.trauma=Math.max(this.trauma,strength);
    this.impactAt=this.clock;this.impactDirection=direction;
    this.vibrate(ms);
  }

  tick(dt) {
    if (!(dt > 0 && Number.isFinite(dt))) return;
    this.clock += dt;
    this.trauma = Math.max(0, this.trauma - dt * 3.8);
    for (const p of this.particles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      p.dx += p.vx * dt;
      p.dy += p.vy * dt + 0.5 * p.gravity * dt * dt;
      p.vy += p.gravity * dt;
      p.spin += p.turn * dt;
    }
    for (const p of this.popups) if (p.life > 0) p.life -= dt;
  }

  shake() {
    const amplitude = this.reduced ? 0 : 9 * this.trauma ** 2;
    const age = this.clock - this.impactAt;
    const recoil=amplitude*Math.cos(age*47);
    return { x: Math.cos(this.impactDirection) * recoil, y: Math.sin(this.impactDirection) * recoil };
  }

  featherStamp(canvas, color) {
    if (this.featherStamps.has(color)) return this.featherStamps.get(color);
    const stamp = canvas.ownerDocument?.createElement('canvas') ||
      (typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(24, 16) : null);
    if (!stamp) return null;
    stamp.width = 24;
    stamp.height = 16;
    const ink = stamp.getContext('2d');
    if (!ink) return null;
    ink.translate(12, 8);
    ink.fillStyle = color;
    ink.beginPath();
    ink.moveTo(-11, 0);
    ink.quadraticCurveTo(-1, -7, 11, 0);
    ink.quadraticCurveTo(1, 5.5, -11, 0);
    ink.fill();
    ink.strokeStyle = '#f6dbc1';
    ink.lineWidth = 1;
    ink.beginPath();
    ink.moveTo(-9, 0);
    ink.lineTo(4, -0.7);
    ink.stroke();
    this.featherStamps.set(color, stamp);
    return stamp;
  }

  drawCollection(ctx, project, bird, art) {
    const p = this.prize;
    if (!p || this.reduced || (p.kind !== 'flag' && p.kind !== 'fish')) return;
    const age = this.clock - p.born;
    if (age >= .61) return;
    // The caught object pulls free of the mast or slips into the moving beak.
    const a = project(p.x, p.y);
    const u = Math.min(1, age / .33), take = 1 - (1 - u) ** 2;
    const x = a.x + (bird.x + 17 - a.x) * take;
    const y = a.y + (bird.y + 7 - a.y) * take - 14 * Math.sin(Math.PI * take);
    ctx.save(); ctx.translate(x, y);
    ctx.globalAlpha = Math.min(1, (.61 - age) / .16);
    if (p.kind === 'flag') {
      ctx.rotate(-.20 - Math.sin(u * Math.PI) * .30);
      const tail = Math.sin(age * 32) * 5;
      ctx.beginPath(); ctx.moveTo(0,-5);
      ctx.bezierCurveTo(-13,-17,-20,4+tail,-40,tail-5);
      ctx.lineTo(-31,tail+4); ctx.lineTo(-40,tail+13);
      ctx.bezierCurveTo(-17,18+tail,-13,0,0,5);
      ctx.closePath(); ctx.fillStyle = ['#b34134','#277d85','#ce792e'][p.beat - 1];
      ctx.fill(); ctx.strokeStyle = '#ffdc86'; ctx.lineWidth = 2.4; ctx.stroke();
    } else {
      ctx.rotate(-.4 + .7 * take);
      const scale = 1.18 - .58 * take;
      ctx.scale(scale, scale);
      if (art?.fish?.complete && art.fish.naturalWidth) ctx.drawImage(art.fish, -23, -14, 46, 28);
      else {
        ctx.fillStyle = '#b3f4e5'; ctx.strokeStyle = '#285d6c'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(-19,-6); ctx.lineTo(-17,7); ctx.closePath(); ctx.fill();ctx.stroke();
        ctx.beginPath(); ctx.ellipse(0,0,12,6,0,0,Math.PI*2); ctx.fill(); ctx.stroke();
      }
    }
    ctx.restore();
  }

  draw(ctx, project, camera = {}) {
    const width = camera.width || ctx.canvas.clientWidth || ctx.canvas.width;
    const height = camera.height || ctx.canvas.clientHeight || ctx.canvas.height;
    ctx.save();
    ctx.lineCap = 'round';
    // R4: spray streaks are batched into one stroke per color and fade step (eight at most) instead of a
    // save/rotate/fill/restore per particle; feathers keep their own transform (they are few).
    const streaks = this.streaks || (this.streaks = Array.from({ length: 8 }, () => []));
    streaks.forEach(b => { b.length = 0; });
    for (const p of this.particles) {
      if (p.life <= 0) continue;
      const anchor = project(p.x, p.y);
      const x = anchor.x + p.dx;
      const y = anchor.y + p.dy;
      if (x < -16 || x > width + 16 || y < -16 || y > height + 16) continue;
      const alpha = Math.min(1, p.life / (p.duration * 0.4));
      if (p.kind === 'feather') {
        ctx.globalAlpha = alpha;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(p.spin);
        const stamp = this.featherStamp(ctx.canvas, p.color);
        if (stamp) ctx.drawImage(stamp, -p.size, -p.size * 2/3, p.size * 2, p.size * 4/3);
        ctx.restore();
      } else {
        const speed = Math.hypot(p.vx, p.vy) || 1, ux = p.vx / speed, uy = p.vy / speed;
        const back = Math.max(2.5, speed * 0.028), front = p.size * 2.5 - back;
        streaks[(p.color === '#84edf1' ? 4 : 0) + Math.min(3, Math.floor(alpha * 4))].push(x - ux * back, y - uy * back, x + ux * front, y + uy * front);
      }
    }
    ctx.globalAlpha = 1;
    ctx.lineWidth = 2.1;
    streaks.forEach((b, i) => {
      if (!b.length) return;
      ctx.beginPath();
      for (let j = 0; j < b.length; j += 4) { ctx.moveTo(b[j], b[j + 1]); ctx.lineTo(b[j + 2], b[j + 3]); }
      ctx.strokeStyle = i < 4 ? '#f9fff5' : '#84edf1';
      ctx.globalAlpha = ((i % 4) + 1) / 4;
      ctx.stroke();
    });
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    const bird = camera.bird || { x: width * 0.28, y: height * 0.6 };
    this.drawCollection(ctx, project, bird, camera.goalArt);
    // Pops stay under the HUD, and under the place/tailwind banner while it is showing.
    const minTop = Math.max(75, camera.reserveTop || 0), maxBottom = Math.min(height - 58, camera.floor || height);
    const shown = this.popups.filter(p => p.life > 0).sort((a, b) => (b.reward - a.reward) || (b.major - a.major) || (a.born - b.born));
    // The bird itself is the first obstacle: no word is ever drawn over it.
    const placed = [{ x: bird.x, y: bird.y - 4, w: 58, h: 46, bird: true }];
    for (const p of shown) {
      const age = p.duration - p.life, u = Math.min(1, age / p.duration), ease = 1 - (1 - u) * (1 - u);
      if (!p.img) this.bake(p, ctx);
      const groupWidth = p.gw;
      const pop = this.reduced ? 1 : 1 + 0.4 * Math.max(0, 1 - age / 0.08);
      const scale = Math.min((width - 24) / groupWidth, p.size * pop);
      const boxW = groupWidth * scale + 10, boxH = (p.major ? 40 : 22) * scale + 4, step = (p.major ? 44 : 24) * p.size + 2;
      let cx, cy;
      if (p.reward) {
        cx = width / 2;
        cy = maxBottom - 29 - (this.reduced ? 0 : 6 * ease);
      } else if (p.major) {
        // Keep perfects over the foreground water. The sky and upcoming wave stay readable.
        cx = Math.max(boxW / 2 + 10, bird.x - 10);
        cy = maxBottom - 52;
      } else {
        if (p.ax === null) {
          const a = Number.isFinite(p.x) && Number.isFinite(p.y) ? project(p.x, p.y) : bird;
          p.ax = a.x + 14; p.ay = a.y - 40;
        }
        cx = p.ax;
        cy = p.ay - (this.reduced ? 0 : 30 * ease);
      }
      cx = Math.max(boxW / 2 + 6, Math.min(width - boxW / 2 - 6, cx));
      // Lines to try, alternating above and below the spot where the pop was earned.
      const lines = [0, 1, -1, 2, -2, 3, -3];
      const at = slot => Math.max(minTop + boxH / 2, Math.min(maxBottom - boxH / 2, cy - lines[slot] * step));
      let y = at(p.slot);
      const hits = yy => placed.some(r => Math.abs(r.x - cx) < (r.w + boxW) / 2 + 2 && Math.abs(r.y - yy) < (r.h + boxH) / 2 + 2);
      while (p.slot < lines.length - 1 && hits(y)) { p.slot++; y = at(p.slot); }
      // Never overlap: a small pop with no free line waits (invisible) until one clears.
      if (!p.major && hits(y)) continue;
      placed.push({ x: cx, y, w: boxW, h: boxH, major: p.major });
      ctx.globalAlpha = Math.min(1, p.life / 0.22);
      ctx.drawImage(p.img, cx - p.imgW * scale / 2, y - p.imgH * scale / 2, p.imgW * scale, p.imgH * scale);
      ctx.globalAlpha = 1;
    }
    this.layout = placed.filter(r => !r.bird);
    ctx.restore();
  }
}


window.SurfFeedback = SurfFeedback;
