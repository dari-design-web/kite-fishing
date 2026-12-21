'use strict';

// Route units are metres along the pier. Camera and encounters use the same world coordinates.
const Course = (() => {
  const finish = 540, deadline = 28;
  const flight = 1.12, recovery = 0.44, wallLength = 22, turnWindow = 22;
  const turns = [{ at: 150, dir: -1 }, { at: 353, dir: 1 }];
  const walls = [201, 429];
  const cut = { start: 435, water: 448, land: 458, end: 465, saved: 46 };
  const obstacles = [
    { at: 32, kind: 'crate', lanes: [0] },
    { at: 62, kind: 'crab', side: -1 },
    { at: 89, kind: 'rope' },
    { at: 117, kind: 'barrel', lanes: [-1, 0] },
    { at: 176, kind: 'crate', lanes: [-1, 0] },
    { at: 215, kind: 'barrel', lanes: [0, 1] },
    { at: 247, kind: 'crab', side: 1 },
    { at: 274, kind: 'crate', lanes: [0, 1] },
    { at: 301, kind: 'rope' },
    { at: 318, kind: 'canopy' },
    { at: 384, kind: 'crab', side: -1 },
    { at: 410, kind: 'barrel', lanes: [-1, 0] },
    { at: 452, kind: 'crate', lanes: [0, 1], outside: true },
    { at: 485, kind: 'crab', side: 1, outside: true }
  ];
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const pace = p => 17.5 + Math.min(1,p / 425) * 5.5;
  function create(effect = () => {}) {
    const s = {
      t: 0, pos: 0, speed: pace(0), lane: 0, x: 0, y: 0, air: 0, rest: 0, fold: false,
      wall: -1, wallTime: 0, used: -1, buffered: false, kicks: 0,
      turn: 0, steered: false, corner: 0, bend: 0, brake: 0,
      hits: 0, detours: 0, short: false, lead: 0, gap: 22, outcome: '',
      lastError: '', gust: 0, flash: 0, next: 0, crabLane: null,
      streak: 0, peak: 0, dodges: 0, boost: 0, swipeTime: 0, hitType: ''
    };
    const goalLane = () => s.short ? 0 : -1;
    function turnNow() {
      const bend = turns[s.turn];
      return bend && s.pos >= bend.at - turnWindow && s.pos < bend.at ? bend : null;
    }
    function penalty(kind, label, reason) {
      s.streak = 0;
      s.boost = s.gust = 0;
      s.brake = kind === 'turn' ? 1.3 : 0.86;
      s.hits++;
      s.lastError = reason;
      s.hitType = kind;
      s.flash = 0.42;
      effect('miss',label);
    }
    function clear(label='') {
      s.streak++;
      s.peak = Math.max(s.peak,s.streak);
      if (s.streak % 3 === 0) {
        s.boost = 1.05;
        effect('boost',s.streak + ' 連閃  加速！');
      } else if (label) effect('clean',label);
    }
    function jump(kick) {
      s.wall = -1;
      s.air = flight;
      s.fold = false;
      if (!kick) return effect('fly');
      s.kicks++;
      s.lane = 0;
      s.gust = 1.02;
      if (s.used === 1) s.short = true;
      effect('kick',s.short ? '飛越港灣！' : '蹬牆起飛！');
    }
    function swipe(key) {
      if (s.outcome) return;
      const dir = key === 'left' ? -1 : key === 'right' ? 1 : 0;
      const bend = turnNow();
      if (bend) {
        if (!s.steered && dir === bend.dir) {
          s.steered = true;
          s.lane = 0;
          effect('cut','切進內彎！');
        } else if (dir && !s.steered) {
          effect('hint',bend.dir < 0 ? '往左滑！' : '往右滑！');
        }
        return;
      }
      if (s.short && s.pos < cut.land && key === 'down') return;
      if (s.wall >= 0) {
        if (key === 'up') {
          if (s.wallTime >= .25) jump(true);
          else s.buffered = true;
        } else if (dir === -1 || key === 'down') {
          s.wall = -1;
          s.lane = 0;
          s.rest = recovery;
        }
        return;
      }
      if (dir) {
        const dest = clamp(s.lane + dir,-1,1);
        if (dest !== s.lane) {
          s.lane = dest;
          s.swipeTime = .23;
          effect('step');
        }
      } else if (key === 'up' && !s.air && !s.rest && s.y < .05) jump(false);
      else if (key === 'down' && s.air > 0) {
        s.air = Math.min(s.air,.115);
        s.fold = true;
      }
    }
    function move(dt) {
      s.x += clamp(s.lane-s.x,-7.1*dt,7.1*dt);
      if (s.wall >= 0) {
        s.wallTime += dt;
        if (s.wallTime >= .25 && s.wallTime-dt < .25) effect('ready');
        if (s.buffered && s.wallTime >= .25) jump(true);
        else if (s.pos >= walls[s.wall]+wallLength) {
          s.wall = -1;
          s.rest = recovery;
          effect('hint','踩到腳印再上滑');
        }
      } else if (s.air > 0) {
        s.air = Math.max(0,s.air-dt);
        if (!s.air) {
          s.rest = recovery;
          effect('land');
        }
      } else s.rest = Math.max(0,s.rest-dt);
      const lift = s.wall >= 0 ? .88 : Math.min(1,s.air/(s.fold ? .115 : .24));
      s.y += clamp(lift-s.y,-dt*9,dt*8);
      walls.forEach((at,i) => {
        if (s.used >= i || s.pos < at || s.pos > at+4 || s.x < .65 || s.y < .3 || !s.air) return;
        s.wall = s.used = i;
        s.wallTime = 0;
        s.buffered = false;
        s.lane = 1;
        s.air = 0;
        effect('wall');
      });
    }
    function checkRoute() {
      const item = obstacles[s.next];
      if (item && item.outside && s.short) s.next++;
      else if (item) {
        // A crab commits to one lane before leaving the water. It cannot follow a dodge.
        if (item.kind === 'crab' && s.crabLane === null && item.at-s.pos <= 27) {
          s.crabLane = s.lane;
          effect('splash');
        }
        if (s.pos >= item.at) {
          s.next++;
          const low = s.y < .48;
          if (item.kind === 'crab') {
            if (low && Math.abs(s.x-s.crabLane) < .57) {
              penalty('crab','被夾到了！','看見水花時，離開紅色落點或上滑飛過。');
            } else {
              s.dodges++;
              clear(low ? '閃過蟹鉗！' : '飛過蟹鉗！');
            }
            s.crabLane = null;
          } else if (item.kind === 'canopy') {
            if (s.y > .38) penalty('canopy','撞上雨棚','飛過纜繩後，馬上下滑鑽進雨棚。');
            else clear('低空穿越！');
          } else if (item.kind === 'rope') {
            if (low) penalty('rope','絆到纜繩','纜繩靠近時上滑，飛過三條跑道。');
            else clear();
          } else if (low && item.lanes.some(lane=>Math.abs(s.x-lane)<.56)) {
            penalty(item.kind,item.kind==='crate'?'撞到魚箱':'撞到油桶','左右滑往空道，或直接飛過障礙。');
          } else clear();
        }
      }
      const bend = turns[s.turn];
      if (bend && s.pos >= bend.at) {
        if (!s.steered) {
          s.detours++;
          penalty('turn','錯過彎道','彎道大箭頭亮起時，朝箭頭方向滑。');
        }
        s.corner = bend.dir;
        s.bend = .74;
        s.steered = false;
        s.turn++;
        s.lane = 0;
      }
    }
    // Keep both routes winnable. The gull brakes into the wind on the home stretch.
    function tick(dt) {
      if (s.outcome) return;
      s.t += dt;
      const sprint = Math.max(s.boost,s.gust);
      s.speed = pace(s.pos) * (1 + .24*Math.min(1,sprint*3) - .63*Math.min(1,s.brake*2));
      s.pos += s.speed*dt;
      for (const key of ['bend','gust','flash','brake','boost','swipeTime']) s[key] = Math.max(0,s[key]-dt);
      move(dt);
      checkRoute();
      const gull = s.t < 21 ? 22 + s.t*20.5 : 452.5+(s.t-21)*(finish-452.5)/(deadline-21);
      s.lead = s.short ? cut.saved*clamp((s.pos-cut.start)/(cut.end-cut.start),0,1) : 0;
      const progress = s.pos+s.lead;
      s.gap = gull-progress;
      const aligned = Math.abs(s.x-goalLane()) < .48;
      if (s.hits >= 3 || s.t >= deadline || progress >= finish) s.outcome = 'lost';
      else if (progress >= 510 && s.gap <= 0 && aligned) s.outcome = 'won';
      if (s.outcome) effect(s.outcome);
    }
    function prompt() {
      const p=s.pos;
      const item=obstacles[s.next];
      const bend=turnNow();
      if (bend) return s.steered ? '' : bend.dir<0 ? '←  左滑轉彎' : '右滑轉彎  →';
      if (s.wall >= 0) return '↑  再上滑，蹬牆！';
      if (s.short && p<cut.land) return '';
      if (s.crabLane !== null) {
        if (s.lane!==s.crabLane || s.air>(item.at-p)/s.speed+.12) return '';
        const left=s.lane>0 || (!s.lane && item.side>0);
        const cue=s.air || s.rest || item.at-p>s.speed*.94 ? '螃蟹！快閃' : '閃螃蟹或上滑';
        return left ? '←  '+cue : cue+'  →';
      }
      if (p < 32 && !s.lane && !s.air) return '←  左右滑閃魚箱  →';
      if (item && item.kind==='rope' && item.at-p<18 && !s.air) return '↑  上滑飛過纜繩';
      if (item && item.kind==='canopy' && s.air) return '↓  下滑鑽雨棚';
      for (const at of walls) {
        if (p>=at-44 && p<at+4) {
          if (s.lane<1) return '右滑靠牆  →';
          if (s.air) return '對準白腳印！';
          return p<at-18 ? '準備飛上右牆' : '↑  上滑飛上牆';
        }
      }
      if (item && item.lanes && item.at-p<26 && item.lanes.includes(s.lane) && s.air<.8) {
        return item.lanes.includes(-1) ? '往右閃  →' : '←  往左閃';
      }
      if (p+s.lead>488) {
        if (s.lane !== goalLane()) return s.lane>goalLane() ? '←  左滑對準雨帽' : '右滑對準雨帽  →';
        return '對準了，搶回雨帽！';
      }
      return '';
    }
    return { state:s, tick, swipe, prompt, goalLane, turnNow };
  }
  return { create, walls, turns, obstacles, finish, deadline, flight, recovery, wallLength, turnWindow, clamp, cut };
})();
