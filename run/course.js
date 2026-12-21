'use strict';

// Distances are in metres on the outer pier. The inside line rejoins 30 m ahead.
const Course = (() => {
  const finish = 360;
  const deadline = 38;
  const turns = [{ at: 149, dir: -1 }, { at: 231, dir: 1 }];
  const walls = [196, 263];
  const obstacles = [
    { at: 32, kind: 'crate', lane: 0 },
    { at: 73, kind: 'rope' },
    { at: 109, kind: 'rope' },
    { at: 119, kind: 'canopy' },
    { at: 180, kind: 'crate', lane: 0 },
    { at: 213, kind: 'crate', lane: -1 },
    { at: 257, kind: 'crate', lane: 0 },
    { at: 284, kind: 'crate', lane: 1 }
  ];
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const flight = 1.6;
  const length = 11.5;
  const turnWindow = 15;

  function create(effect = () => {}) {
    const s = {
      t: 0, pos: 0, lane: 0, x: 0, y: 0, air: 0, rest: 0, fold: false,
      wall: -1, wallTime: 0, used: -1, buffered: false, kicks: 0,
      turn: 0, steered: false, corner: 0, bend: 0, lost: 0, stun: 0,
      hits: 0, detours: 0, short: false, lead: 0, gap: 18, outcome: '',
      lastError: '', gust: 0, flash: 0, late: false, next: 0
    };
    function turnNow() {
      const bend = turns[s.turn];
      return bend && s.pos >= bend.at - turnWindow && s.pos < bend.at ? bend : null;
    }
    function goalLane() {
      return s.short ? 0 : -1;
    }
    function penalty(seconds, reason, label, crash = false) {
      s.lost += seconds;
      s.stun = seconds;
      if (crash) s.hits++;
      s.lastError = reason;
      s.flash = 0.45;
      effect('miss', label + '  +' + seconds + ' 秒');
    }
    function jump(kick) {
      s.wall = -1;
      s.air = flight;
      s.fold = false;
      if (kick) {
        s.kicks++;
        s.lane = 0;
        s.gust = 1.1;
        if (s.used === 1) s.short = true;
        effect('kick', s.short ? '抄近路！省下 3 秒' : '蹬牆起飛！');
      } else effect('fly');
    }
    function swipe(key) {
      if (s.outcome) return;
      const dir = key === 'left' ? -1 : key === 'right' ? 1 : 0;
      const bend = turnNow();
      if (bend) {
        if (!s.steered && dir === bend.dir) {
          s.steered = true;
          s.lane = 0;
          effect('cut', '漂亮切彎！');
        } else if (dir && !s.steered) {
          effect('hint', bend.dir < 0 ? '往左滑！' : '往右滑！');
        }
        return;
      }
      // During a wall boost the wings remain open over the water. Steering still works.
      if (s.short && s.pos<282 && key==='down') return;
      if (s.wall >= 0) {
        if (key === 'up') {
          if (s.wallTime >= 0.35) jump(true);
          else if (s.wallTime >= 0.20) s.buffered = true;
          else effect('hint', '再踩一步！');
        } else if (dir === -1 || key === 'down') {
          s.wall = -1;
          s.lane = 0;
          s.rest = 0.8;
        }
        return;
      }
      if (dir) {
        s.lane = clamp(s.lane + dir, -1, 1);
        effect('step');
      } else if (key === 'up' && !s.air && s.rest <= 0 && s.y < 0.05) {
        jump(false);
      } else if (key === 'down' && s.air > 0) {
        s.air = Math.min(s.air, 0.16);
        s.fold = true;
      }
    }
    function move(dt) {
      s.x += clamp(s.lane - s.x, -5 * dt, 5 * dt);
      if (s.wall >= 0) {
        s.wallTime += dt;
        if (s.wallTime >= 0.35 && s.wallTime - dt < 0.35) effect('ready');
        if (s.buffered && s.wallTime >= 0.35) jump(true);
        else if (s.pos >= walls[s.wall] + length) {
          s.wall = -1;
          s.rest = 0.8;
          effect('hint', '下回踩穩後往上滑');
        }
      } else if (s.air > 0) {
        s.air = Math.max(0, s.air - dt);
        if (!s.air) {
          s.rest = 0.8;
          effect('land');
        }
      } else s.rest = Math.max(0, s.rest - dt);

      const lift = s.wall >= 0 ? 0.86 : s.air ? Math.min(1, s.air / (s.fold ? 0.16 : 0.32)) : 0;
      s.y += clamp(lift - s.y, -dt * 6, dt * 6);
      walls.forEach((at, index) => {
        if (s.used >= index || s.pos < at || s.pos > at + 1.5 || s.x < 0.68 || s.y < 0.3 || !s.air) return;
        s.wall = s.used = index;
        s.wallTime = 0;
        s.buffered = false;
        s.lane = 1;
        s.air = 0;
        effect('wall');
      });
    }
    function checkRoute() {
      const item = obstacles[s.next];
      if (item && s.pos >= item.at) {
        s.next++;
        if (s.short && item.at===284) return;
        if (item.kind === 'canopy') {
          if (s.y > 0.4) penalty(0.5, '飛過第二道繩後，下滑鑽進雨棚。', '繞上棚頂');
          else effect('clean', '穿過雨棚！');
        } else if (s.y < 0.45 && (item.kind === 'rope' || Math.abs(s.x - item.lane) < 0.56)) {
          if (item.kind === 'rope') penalty(1, '纜繩靠近時往上滑，提早一點起飛。', '絆到繩子', true);
          else penalty(1, '左右滑避開魚箱，也能短飛越過。', '撞到魚箱', true);
        } else if (item.kind === 'rope' && item.at === 73) effect('clean', '飛過去了！');
      }
      const bend = turns[s.turn];
      if (bend && s.pos >= bend.at) {
        if (!s.steered) penalty(1.5, '看到大箭頭後，順著箭頭滑進彎道。', '繞了遠路');
        if (!s.steered) s.detours++;
        s.corner = bend.dir;
        s.bend = 0.85;
        s.steered = false;
        s.turn++;
        s.lane = 0;
      }
    }
    function tick(dt) {
      if (s.outcome) return;
      s.t += dt;
      const delay = Math.min(dt, s.stun);
      s.stun -= delay;
      s.pos += 10 * (dt - delay);
      s.bend = Math.max(0, s.bend - dt);
      s.gust = Math.max(0, s.gust - dt);
      s.flash = Math.max(0, s.flash - dt);
      move(dt);
      checkRoute();
      const gull = 18 + 10 * s.t - 3.8 * Math.max(0, s.t - 28);
      s.lead = s.short ? 30 * clamp((s.pos - 266) / 24, 0, 1) : 0;
      const progress = s.pos + s.lead;
      s.gap = gull - progress;
      const onTarget = Math.abs(s.x - goalLane()) < 0.48;
      if (s.t >= deadline - 1e-7) s.outcome = 'lost';
      else if (progress >= 320 && s.gap <= 0 && onTarget) s.outcome = 'won';
      else if (s.pos > 266 + length && (finish - progress) / 10 + s.t + s.stun >= deadline - 1e-7) {
        s.late = true;
        s.outcome = 'lost';
      }
      if (s.outcome) effect(s.outcome);
    }
    function prompt() {
      const p = s.pos;
      const bend = turnNow();
      if (bend) return s.steered ? '彎道已鎖定' : bend.dir < 0 ? '←  左滑轉彎' : '右滑轉彎  →';
      if (s.short && p<282) return '飛越港灣！';
      if (s.wall >= 0) return s.wallTime < 0.2 ? '噠、噠…' : '↑  再滑一次，蹬牆飛！';
      if (p < 10) return '追上海鷗，搶回雨帽！';
      if (p < 32 && s.lane === 0 && !s.air) return '←  左右滑，閃魚箱  →';
      if (p > 51 && p < 73 && !s.air) return p < 60 ? '前方有纜繩' : '↑  上滑短飛';
      if (p > 88 && p < 109 && !s.air) return p < 96 ? '飛過繩，再鑽棚' : '↑  上滑越過纜繩';
      if (p >= 109 && p < 119 && s.air) return '↓  下滑收翅，鑽雨棚';
      for (const at of walls) {
        if (p >= at - 31 && p < at + 1.5) {
          if (s.lane < 1) return '右滑靠牆  →';
          if (s.air) return '對準白腳印！';
          return p < at - 13 ? '準備飛上右牆' : '↑  上滑飛上牆';
        }
      }
      if (p > 279 && (!s.short || s.gap > 0 || s.lane!==goalLane())) {
        if (s.lane !== goalLane()) return s.lane > goalLane() ? '←  左滑對準雨帽' : '右滑對準雨帽  →';
        return '對準了，追上去！';
      }
      return '';
    }
    return { state: s, tick, swipe, prompt, goalLane, turnNow };
  }
  return { create, walls, turns, obstacles, finish, deadline, flight, length, turnWindow, clamp };
})();
