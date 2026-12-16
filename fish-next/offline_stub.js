/* 小鳶捕魚 測試版（fish-next）專用：取代正式版的 shared/kite_core.js、kite_lb.js、kite_board.js。
   測試版不呼叫任何點數、LIFF、排行榜或網路 API；送分／排行榜／告示板全部改成本機假函式，只在主控台記一筆「測試版不送分」。
   不讀、不寫正式版的會員資料（kiteMember1）。 */
(function () {
  'use strict';
  var told = {};
  function note(k, msg, data) { if (told[k] && k !== 'reportPlay') return; told[k] = 1; try { console.info('[小鳶捕魚 測試版] ' + msg, data || ''); } catch (e) {} }
  window.KITE_TEST_BUILD = 'fish-next';
  window.KiteCore = {
    test: true,
    reportPlay: function (a) { note('reportPlay', '測試版不送分', a && { game: a.game, level: a.level, score: a.score }); return { test: true, counted: false, tier: false, score: a ? a.score : 0 }; },
    rankAround: function (game, level, fn) { note('rank', '測試版不進排行榜'); return { res: fn ? fn() : null, test: true }; },
    rankText: function () { return ''; },
    gameToday: function () { return { total: 0, claim: 0, next: null, test: true }; },
    cfg: function () { return { triesPerLevel: 1, test: true }; }
  };
  window.KiteLB = { button: function () { note('lb', '測試版：排行榜關閉'); } };
  window.KiteBoard = { start: function () { note('board', '測試版：告示板委託關閉'); }, ev: function () {} };
})();
