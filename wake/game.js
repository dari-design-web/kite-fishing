(function (host) {
  'use strict';

  const SIDE = ['左', '右'];
  const switchLock = 0.22;

  function emit(s, type, lane, text, targetLane = lane, delta = 0) {
    s.event = { id: s.event.id + 1, type, lane, targetLane, text, at: s.t, delta, reason: text };
    return type;
  }

  function phase(s, name, seconds) {
    s.phase = name;
    // First catches recover four wingbeats before the bird attempts a crossing.
    const launchEnergy = s.energy + (name === 'cross' ? 0 : rewards.catch.energy);
    s.canCross = name !== 'rest' && s.hasCross && launchEnergy > s.crossCost;
    if (name === 'cross' && !s.canCross) seconds = s.crossLead;
    s.windowTotal = seconds;
    s.windowLeft = seconds;
    s.crossReady = false;
  }

  function planRound(s) {
    const previous = s.lane;
    s.round += 1;
    if (s.round === 2 || s.sameLaneCount >= 2) {
      s.lane = 1 - previous;
    } else {
      s.lane = s.random() < 0.5 ? 0 : 1;
    }
    s.secondLane = 1 - s.lane;
    s.sameLaneCount = s.lane === previous ? s.sameLaneCount + 1 : 1;
    s.hasCross = s.round === 3 || (s.round > 3 && (s.withoutCross >= 2 || s.random() < 0.70));
    s.headwind = s.hasCross && s.round >= 8;
    s.crossCost = s.headwind ? 14 : 0;
    s.withoutCross = s.hasCross ? 0 : s.withoutCross + 1;
    s.hasShoalChoice = false;
    if (s.round > 3 && s.hasCross) {
      s.hasShoalChoice = s.crossesSinceChoice >= 2 || s.random() < 0.25;
      s.crossesSinceChoice = s.hasShoalChoice ? 0 : s.crossesSinceChoice + 1;
    }

    // Difficulty follows encounters. Each cue retains a readable minimum duration.
    const pressure = Math.min(1, Math.max(0, (s.round - 4) / 15));
    s.fishWindow = s.round <= 3 ? [4.4, 4.5, 3.9][s.round - 1] : 1.75 - 1.06 * pressure + s.random() * 0.18;
    s.crossLead = s.round === 3 ? 0.86 : 0.53 + s.random() * 0.42;
    s.crossWindow = s.round === 3 ? 1.7 : 1.14 - 0.60 * pressure + s.random() * 0.15;
  }

  function create(random = Math.random) {
    const s = {
      random, mode: 'playing', t: 0, score: 0, energy: 100, round: 0,
      lane: -1, secondLane: -1, sameLaneCount: 0, withoutCross: 0, crossesSinceChoice: 2,
      fish: 0, doubles: 0, shoals: 0, windBanks: 0, misses: 0, combo: 0, bestCombo: 0, catches: 0,
      wrong: 0, early: 0, timeouts: 0, lastMiss: null, lastScore: null,
      lockedUntil: 0, event: { id: 0 }
    };
    planRound(s);
    phase(s, 'fish', s.fishWindow);
    emit(s, 'start', s.lane, '點有銀魚的尾流');
    return s;
  }

  function rest(s) {
    phase(s, 'rest', 0.62);
  }

  function miss(s, type, lane, target, text) {
    s.misses += 1;
    if (type === 'timeout') s.timeouts += 1;
    else s[type] += 1;
    s.combo = 0;
    const cost = s.round <= 3 ? 12 : 21;
    s.energy = Math.max(0, s.energy - cost);
    emit(s, type, lane, text, target);
    s.lastMiss = s.event;
    rest(s);
    if (s.energy === 0) {
      s.mode = 'over';
      emit(s, 'over', lane, text, target);
    }
    return type;
  }

  function catchFish(s, lane, type) {
    s.combo += 1;
    s.bestCombo = Math.max(s.bestCombo, s.combo);
    s.fish += type === 'shoal' ? 3 : 1;
    if (type === 'double') s.doubles += 1;
    else s.catches += 1;
    if (type === 'shoal') s.shoals += 1;
    const reward = rewards[type];
    const value = reward.score + Math.min(8, Math.floor((s.combo - 1) / 2));
    s.score += value;
    const windCrossing = type === 'double' && s.headwind;
    const wingChange = windCrossing ? -s.crossCost : reward.energy;
    const previousEnergy = s.energy;
    s.energy = Math.min(100, s.energy + wingChange);
    emit(s, type, lane, windCrossing ? '逆風雙撈！' : reward.text, lane, value);
    s.event.energyDelta = s.energy - previousEnergy;
    s.lastScore = s.event;
    if (type === 'catch' && s.hasCross) {
      phase(s, 'cross', s.crossLead + s.crossWindow);
      s.lockedUntil = s.t + switchLock;
    } else {
      rest(s);
    }
    return type;
  }

  const rewards = {
    catch: { score: 10, energy: 4, text: '銀魚入爪' },
    double: { score: 34, energy: 10, text: '借流雙撈！' },
    shoal: { score: 18, energy: 18, text: '穩收魚群，翼力回升' }
  };

  function tap(s, lane) {
    if (s.mode !== 'playing' || (lane !== 0 && lane !== 1) || s.t < s.lockedUntil) return null;
    if (s.phase === 'fish') {
      if (lane === s.lane) return catchFish(s, lane, 'catch');
      if (s.hasShoalChoice) return catchFish(s, lane, 'shoal');
      return miss(s, 'wrong', lane, s.lane, '撲錯邊，魚在' + SIDE[s.lane] + '浪');
    }
    if (s.phase === 'cross') {
      if (!s.canCross) return null;
      if (lane !== s.secondLane) return miss(s, 'wrong', lane, s.secondLane, '第二群魚在' + SIDE[s.secondLane] + '浪');
      if (!s.crossReady) return miss(s, 'early', lane, s.secondLane, '切線太早，兩道浪還沒交會');
      return catchFish(s, lane, 'double');
    }
    return null;
  }

  function advance(s) {
    if (s.phase === 'fish') {
      miss(s, 'timeout', s.lane, s.lane, SIDE[s.lane] + '浪的魚已下潛');
    } else if (s.phase === 'cross') {
      const windBank = !s.canCross;
      if (windBank) s.windBanks += 1;
      emit(s, 'banked', s.lane, windBank ? '翼力不足穿越逆風，先收一口' : '收爪，帶回一口');
      rest(s);
    } else if (s.phase === 'rest') {
      planRound(s);
      const wait = s.round === 2 ? 5 - s.t : s.round === 3 ? 11 - s.t : 0.36 + s.random() * 0.48;
      phase(s, 'waiting', Math.max(0, wait));
    } else {
      phase(s, 'fish', s.fishWindow);
    }
  }

  function update(s, dt) {
    if (!Number.isFinite(dt) || dt <= 0) return s;
    while (dt > 0 && s.mode === 'playing') {
      const step = Math.min(dt, s.windowLeft);
      s.t += step;
      dt -= step;
      s.windowLeft -= step;
      if (s.windowLeft < 1e-9) advance(s);
      else if (s.phase === 'cross') s.crossReady = s.canCross && s.windowLeft <= s.crossWindow + 1e-9;
    }
    return s;
  }

  host.WakeGame = { create, update, tap };
})(typeof window === 'undefined' ? globalThis : window);
