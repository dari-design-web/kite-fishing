/* Each leg follows the same harbour current. Three marked launch ramps carry
   the mission; the lower swell immediately behind each offers one recovery. */
(() => {
  const rampIndices = [1,4,7];
  const lengths = [870,970,960,995,995,1000,1060,1070,985];
  const heights = [64,90,75,78,106,90,85,116,92];
  const timing = [.55,.54,.55,.52,.55,.53,.53,.56,.54];
  function swells(kicks, span=1) {
    return lengths.map((length,i)=>[Math.round(length*span),heights[i],timing[i],kicks[i]||0]);
  }
  // Positions are relative to the lip of the marked swell. Height is measured
  // from that lip, which keeps the target reachable even when the tide changes.
  function groups(kind, offsets, elevations, widths, depths) {
    return rampIndices.flatMap((wave,i)=>[false,true].map(backup=>({
      kind,wave:wave+Number(backup),section:i,backup,offset:offsets[i],
      elevation:kind==='fish'&&i===1&&backup ? elevations[i]+80 : elevations[i]-(backup?10:0),rx:widths[i],ry:depths[i],low:kind==='fish'&&i===1&&!backup,
      schoolSpan:kind==='fish'&&i===1 ? 180 : 0
    })));
  }
  const courses=[
    {id:1,kind:'harbor',name:'叁肆行・出港',place:'叁肆行',
      brief:'在每段航道起飛蓄一口風，經過港燈就點亮。三盞全亮即可出港。',
      starTips:['親手點亮三盞港燈','點亮三燈並完美放手 2 次','點亮三燈並完美放手 4 次'],
      waves:swells([0,180,155,0,225,180,0,250,215]),
      marks:groups('gate',[145,160,175],[15,20,30],[160,165,175],[130,120,110])},
    {id:2,kind:'flag',name:'正濱・屋脊風幡',place:'正濱',
      brief:'順著三道紅浪，一面面摘下屋脊上的三色風幡。',
      starTips:['摘到三色風幡','摘滿時完美放手 2 次','三面首跳都摘到、完美放手 4 次'],
      waves:swells([0,365,345,0,430,405,0,475,460]),
      marks:groups('flag',[190,208,230],[80,111,130],[158,155,147],[70,65,65])},
    {id:3,kind:'fish',name:'和平島・飛魚信差',place:'和平島',
      brief:'三群魚各接一尾。第二群游得低，起飛後再按住就能收翅俯衝。',
      starTips:['接住三群飛魚各一尾','至少一次收翅俯衝接魚','三群都在第一道跳浪接到，並有俯衝接魚'],
      waves:swells([0,335,315,0,420,375,0,465,435]),
      marks:groups('fish',[200,510,225],[75,60,124],[155,238,152],[65,60,65])},
    {id:4,kind:'race',name:'八斗子・趕過雨線',place:'八斗子',
      brief:'在雨線封港前衝過港門。紅浪起飛蓄速，連續抓準谷底能搶星。',
      starTips:['雨到之前衝過港門','抵達時完美放手 2 次','抵達時完美放手 4 次'],
      waves:swells([0,135,0,0,185,0,0,215,0],.96)},
    {id:5,kind:'boss',name:'基隆嶼・敲散雷雲',place:'基隆嶼',
      brief:'三擊敲散雷雲。先用小跳撞開低鼓，再從紅浪上方收翅敲破它。',
      starTips:['打中同一面雷鼓三次','打中三次，至多用一次補擊','三次都首跳命中，其中兩次完美起飛'],
      waves:swells([0,385,360,0,625,600,0,650,625]),
      marks:groups('drum',[320,370,375],[82,110,129],[245,245,245],[52,56,58])}
  ];
  for(const c of courses){c.keyWaves=rampIndices;c.limit=19.75;}
  window.SurfLevels={courses};
})();
