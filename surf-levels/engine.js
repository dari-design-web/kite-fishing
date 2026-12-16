/* Short-course fork of SurfRun in surf/index.html (claude-surf-r3).
   World coordinates use positive y towards the water. Rendering never drives contacts. */
(() => {
  const STEP = 1 / 120, RADIUS = 13, PX_PER_M = 25;
  const GLIDE_G = 1400, DIVE_G = 4900, MIN_V = 180, MAX_V = 900, FEVER_V = 1170;
  const clamp = (n, a, b) => Math.max(a, Math.min(n, b));
  const { courses } = window.SurfLevels;
  const displayTime = t => (Math.ceil((t-1e-8)*10)/10).toFixed(1);
  window.SurfLevels.displayTime=displayTime;

  function segment(index, start, length, height, fraction, kick = 0) {
    const end = start + length, valleyX = start + length * fraction;
    return {index, start, end, valleyX, height, kick, foam:false, launchX:valleyX + .36 * (end-valleyX)};
  }

  class Run {
    constructor(id) {
      this.course = courses.find(course => course.id === Number(id)) || courses[0];
      let start=0;
      this.waves=this.course.waves.map(([length,height,fraction,kick],i)=>{
        const wave=segment(i,start,length,height,fraction,kick);
        start=wave.end;
        return wave;
      });
      this.finishX=start;
      // One non-playable coastline beyond each edge keeps the camera's surface continuous.
      this.approach=segment(-1,-2000,2000,45,.55);
      this.outlet=segment(this.waves.length,start,3200,65,.52);
      this.x=0; this.y=-RADIUS; this.vx=243; this.vy=0;
      this.time=0; this.realTime=0; this.distance=0; this.acc=0; this.freeze=0; this.slow=0;
      this.onWater=true; this.skimming=false; this.held=false; this.holdAge=0;
      this.armed=-1; this.spent=-1; this.powered=-1; this.pushWave=-1; this.protectedWave=-1;
      this.lastWet=0; this.flightFromLaunch=false; this.lastLaunchWave=-1; this.airPressed=false;
      this.rodeDown=-1; this.rideTime=0; this.lastImpact=-10; this.crashes=0; this.lastMiss='';
      this.perfects=0; this.launches=0; this.preciseRelease=false;
      this.combo=0; this.maxCombo=0; this.comboRatio=0; this.fever=0; this.dives=0;
      this.targetWave=0; this.targetValley=this.waves[0].valleyX; this.comboDeadline=0;
      this.events=[]; this.ended=false; this.result=null;
      this.hits=0; this.misses=0; this.flagGap=Infinity;
      this.rainGap=this.course.id===4?this.course.limit:0;
      this.targets=(this.course.marks||[]).map(([kind,w,offset,altitude,rx,ry],index)=>{
        const x=this.waves[w].launchX+offset, y=this.wave(x).y-RADIUS-altitude;
        return {id:kind+'-'+(index+1),kind,x,y,rx,ry,wave:w,active:true,hit:false,phase:'waiting'};
      });
      if([1,4].includes(this.course.id)){
        this.targets.push({id:'harbor-gate',kind:'gate',x:this.finishX,y:0,rx:30,ry:160,wave:this.waves.length-1,active:true,hit:false,phase:'waiting'});
      }
      this.goal=[2,1,4,Math.ceil(start/PX_PER_M),3][this.course.id-1];
    }

    wave(x) {
      let w;
      if(x<0) w=this.approach;
      else if(x>=this.finishX) w=this.outlet;
      else {
        let lo=0, hi=this.waves.length-1;
        while(lo<hi){const mid=(lo+hi)>>1;if(this.waves[mid].end<=x)lo=mid+1;else hi=mid;}
        w=this.waves[lo];
      }
      const down=x<=w.valleyX, from=down?w.start:w.valleyX;
      const span=down?w.valleyX-w.start:w.end-w.valleyX;
      const phase=clamp((x-from)/span,0,1)*Math.PI;
      const y=w.height*.5*(1+(down?-1:1)*Math.cos(phase));
      const slope=(down?1:-1)*w.height*.5*Math.PI/span*Math.sin(phase);
      return {...w,y,slope};
    }

    nextValley(x) {
      const w=this.wave(x);
      return x<w.valleyX?w.valleyX:this.wave(w.end+.001).valleyX;
    }

    viewGeometry(w=390,h=844) {
      const altitude=Math.max(0,this.wave(this.x).y-this.y-RADIUS);
      const ax=w*.28, ahead=Math.max(970,this.vx);
      const zoom=clamp(1-altitude*.0012,.6,1)*(1-.08*clamp((this.vx-780)/180,0,1));
      const sx=(w-ax-Math.max(21,w*.055))/ahead*zoom, sy=Math.min(h/810,1.12)*.92*zoom;
      return {w,h,width:w,height:h,ax,base:Math.max(h*(.66-.09*clamp(altitude/220,0,1)),h*.20+altitude*sy),sx,sy,tilt:.25};
    }

    earlyWindow(){return this.course.id===1?.18:.15;}
    lateWindow(){return this.course.id===1?.14:.12;}
    aimAfter(x) {
      this.targetValley=this.nextValley(x); this.targetWave=this.wave(this.targetValley).index;
      this.comboDeadline=this.targetValley+this.vx*this.lateWindow();
    }

    emit(type,value=0,label='',target=null) {
      const e={type,value,label,x:target?target.x:this.x,y:target?target.y:this.y,time:this.time};
      if(target)e.targetId=target.id;
      this.events.push(e);
      return e;
    }

    cancelInput() {
      this.held=false; this.holdAge=0; this.airPressed=false;
    }

    input(down) {
      if(this.ended || down===this.held)return;
      this.held=down;
      if(down){
        this.holdAge=0; this.skimming=false; this.armed=-1;
        this.airPressed=!this.onWater && this.flightFromLaunch;
        return;
      }
      this.airPressed=false;
      const w=this.wave(this.x), delta=(this.x-w.valleyX)/this.vx;
      const charged=this.holdAge>=.09 && this.powered===w.index;
      const early=this.earlyWindow()+(this.course.id===1&&this.holdAge<.3?.08:0);
      if(charged && this.spent!==w.index && (this.onWater||this.time-this.lastWet<=.08) &&
         delta>=-.36 && delta<=.34) {
        this.armed=w.index;
        this.preciseRelease=delta>=-early-1e-8 && delta<=this.lateWindow()+1e-8;
      }else if(this.onWater && this.holdAge>=.09 && this.spent!==w.index) {
        this.lastMiss=delta<0?'放早了':'放晚了';
        const near=charged&&Math.abs(delta)<.38;
        if(near&&this.pushWave!==w.index){
          this.vx=Math.min(MAX_V,this.vx+48*(1-Math.abs(delta)/.48)); this.pushWave=w.index;
        }
        if(w.slope<-.1){this.onWater=false;this.vy=this.vx*w.slope-105;}
        if(this.combo && w.index===this.targetWave && this.powered===w.index)this.breakCombo(this.lastMiss);
        this.emit('release',0,this.lastMiss).near=near;
      }
      this.holdAge=0;
    }

    breakCombo(label) {
      if(this.combo)this.emit('comboBreak',this.combo,label);
      this.combo=0; this.comboRatio=0;
    }

    launch(w) {
      this.spent=w.index; this.armed=-1; this.launches++;
      // A close release still launches the bird. Only a precise one extends the combo.
      if(this.preciseRelease){this.perfects++; this.combo++;}
      else this.breakCombo('差一點完美');
      this.maxCombo=Math.max(this.maxCombo,this.combo);
      this.aimAfter(this.x); this.flightFromLaunch=true; this.lastLaunchWave=w.index; this.airPressed=false;
      if(this.preciseRelease)this.emit('perfect',this.combo,'完美');
      this.emit('launch',0,'起飛');
      this.freeze=Math.max(this.freeze,this.combo>=3?.07:.05);
      if(this.combo>0 && this.combo%3===0 && this.fever<=0){
        this.fever=6; this.slow=.4; this.freeze=.10; this.emit('fever',6,'順風！');
      }
      this.vx=Math.min(this.fever?FEVER_V:MAX_V,this.vx+80);
      this.vy=this.vx*w.slope-clamp((w.end-w.start)*100/this.vx,65,230)-60-w.kick;
      this.onWater=false; this.lastWet=this.time;
    }

    crash(w,label,soft=false) {
      if(this.spent===w.index||this.time-this.lastImpact<.35||w.index===this.protectedWave)return;
      this.spent=w.index; this.armed=-1; this.lastImpact=this.time; this.lastMiss=label; this.crashes++;
      this.vx=Math.max(MIN_V,this.vx*(soft?.9:.825)); this.breakCombo(label);
      this.emit('crash',0,label).soft=soft;
    }

    ride(w,dt) {
      if(this.x>=w.valleyX)return;
      if(this.rodeDown!==w.index){this.rodeDown=w.index;this.rideTime=0;}
      this.rideTime+=dt;
    }

    land(w,floor) {
      const angle=Math.abs(Math.atan2(this.vy,this.vx)-Math.atan(w.slope));
      this.onWater=true; this.lastWet=this.time; this.y=floor;
      if(this.flightFromLaunch){
        if(this.combo && (this.targetValley-this.x)/this.vx<.25){
          this.protectedWave=this.targetWave;
          this.aimAfter(Math.max(this.x,this.targetValley)+.001);
          if((this.targetValley-this.x)/this.vx<.25){
            this.protectedWave=this.targetWave;this.aimAfter(this.targetValley+.001);
          }
        }
        this.emit('land',0,'落浪');
      }
      this.flightFromLaunch=false; this.airPressed=false;
      if(this.held&&angle>50*Math.PI/180)this.crash(w,'撞浪');
      else if(angle<25*Math.PI/180){
        this.vx=Math.min(this.fever?FEVER_V:MAX_V,this.vx*1.018);
        if(this.held&&this.x<w.valleyX&&w.slope>.12&&this.spent!==w.index){
          this.dives++; this.emit('dive',this.dives,'俯衝落浪');
        }
      }
      this.vy=this.vx*w.slope;
    }

    physics(dt) {
      this.time+=dt;
      if(this.fever>0){this.fever=Math.max(0,this.fever-dt);if(!this.fever)this.emit('feverEnd',0,'順風結束');}
      const w=this.wave(this.x);
      if(this.held){this.holdAge+=dt;if(this.onWater&&this.x<w.valleyX&&this.holdAge>=.05)this.powered=w.index;}
      const gravity=this.held?DIVE_G:GLIDE_G;
      const headwind=(this.vx-180)*(.055+.22*this.vx/MAX_V);
      if(this.onWater){
        const tangent=gravity*.105*w.slope/(1+w.slope*w.slope);
        const push=this.held&&w.slope>0?this.vx*.18:0;
        this.vx+=(tangent+push-headwind)*dt;
      }else this.vx-=headwind*.6*dt;
      this.vx=clamp(this.vx,MIN_V,this.fever?FEVER_V:MAX_V);
      const oldX=this.x, oldY=this.y;
      this.x+=this.vx*dt;
      const after=this.wave(this.x), floor=after.y-RADIUS;
      if(this.skimming){
        this.y=floor-7;this.vy=this.vx*after.slope;this.ride(after,dt);
        if(this.vx<600){this.skimming=false;this.onWater=true;this.y=floor;}
      }else if(this.onWater){
        this.lastWet=this.time;this.y=floor;this.vy=this.vx*after.slope;this.ride(after,dt);
        if(this.armed===after.index&&this.x>=after.launchX)this.launch(after);
        else if(this.held&&this.x>after.valleyX+.49*(after.end-after.valleyX))this.crash(after,'撞上浪背');
        else if(!this.held&&this.powered!==after.index&&this.x>after.valleyX+.68*(after.end-after.valleyX)&&
                after.index>this.lastLaunchWave+1&&after.index>=2&&this.rodeDown===after.index&&this.rideTime>=.45){
          this.crash(after,'漏了下坡',true);
        }
      }else {
        this.vy+=gravity*dt;this.y+=this.vy*dt;
        this.contacts(oldX,oldY);
        if(this.y>=floor)this.land(after,floor);
      }
      if(this.onWater&&!this.held&&this.armed<0&&this.vx>600){this.skimming=true;this.onWater=false;this.y=floor-7;}
      if(this.combo){
        if(this.x>this.comboDeadline&&this.armed!==this.targetWave&&!this.flightFromLaunch)
          this.breakCombo(this.powered===this.targetWave?'放晚了':'漏了下坡');
        if(this.combo)this.comboRatio=clamp((this.comboDeadline-this.x)/(after.end-after.start),0,1);
      }
      this.distance=this.x/PX_PER_M;
      this.advanceMission();
    }

    contacts(oldX,oldY) {
      if(!this.flightFromLaunch||this.skimming)return;
      for(const t of this.targets){
        if(!t.active||t.kind==='gate'||t.phase!=='open')continue;
        const dx=this.x-t.x,dy=this.y-t.y;
        if(Math.abs(dx)>t.rx+this.vx*STEP)continue;
        if(t.kind==='drum'){
          const top=t.y-t.ry*.35;
          if(!this.held||!this.airPressed||this.vy<=0||oldY+RADIUS>top||this.y+RADIUS<top)continue;
          // Intersect the descending talons with the face, not the cloud's side or belly.
          const fraction=clamp((top-RADIUS-oldY)/(this.y-oldY),0,1);
          if(Math.abs(oldX+(this.x-oldX)*fraction-t.x)>t.rx)continue;
        }else {
          if(t.kind==='flag'&&Math.abs(dx)<t.rx)this.flagGap=Math.min(this.flagGap,Math.max(0,dy-t.ry));
          if((dx/t.rx)**2+(dy/t.ry)**2>1)continue;
        }
        t.hit=true; t.active=false; t.phase='hit'; t.preciseLaunch=this.preciseRelease; this.hits++;
        this.emit(t.kind,this.hits,{drum:'擊破',flag:'拿到風幡',fish:'接到飛魚'}[t.kind],t);
        this.freeze=Math.max(this.freeze,t.kind==='drum'?.105:.045);
        if(this.hits>=this.goal){this.finish(true);return;}
      }
    }

    advanceMission() {
      if(this.ended)return;
      this.rainGap=this.course.id===4?Math.max(0,this.course.limit-this.realTime):0;
      for(const t of this.targets) {
        if(!t.active)continue;
        if(t.kind==='gate'){if(t.x-this.x<1700)t.phase='open';continue;}
        if(this.x>t.x+t.rx){
          t.active=false;t.phase='miss';this.misses++;
          this.emit(t.kind+'Miss',this.misses,'錯過',t);
        }else {
          const wave=this.waves[t.wave];
          if(this.x>=wave.valleyX-this.vx*.20)t.phase='open';
          else if(this.x>=wave.valleyX-Math.max(1400,this.vx*2))t.phase='warning';
        }
      }
      // Once the remaining flags, fish, or drums cannot complete the mission, retry immediately.
      if(this.misses>this.targets.length-this.goal && [2,3,5].includes(this.course.id)){
        this.finish(false);return;
      }
      if(this.x>=this.finishX){
        const win=this.course.id===4 || this.course.id===1&&this.launches>=this.goal;
        const gate=this.targets.find(t=>t.kind==='gate');
        if(gate){gate.active=false;gate.hit=win;gate.phase=win?'hit':'miss';}
        this.finish(win);
      }
    }

    get progress() {
      if(this.course.id===1)return Math.min(this.goal,this.launches);
      if(this.course.id===4)return this.result?.win?this.goal:Math.min(this.goal,Math.floor(this.distance));
      return this.hits;
    }
    get hudDetail() {
      switch(this.course.id){
        case 1:return this.launches>=2?'帶風穿過港門':'親手彈起 '+this.launches+'／2 次';
        case 2:return '風幡 '+this.hits+'／1 面';
        case 3:return '飛魚 '+this.hits+'／4 尾';
        case 4:return '距港門 '+Math.max(0,Math.ceil((this.finishX-this.x)/PX_PER_M))+' m · 雨到 '+Math.ceil(this.rainGap)+' 秒';
        default:return '雲鼓 '+this.hits+'／3 擊';
      }
    }

    finish(win) {
      if(this.ended)return;
      this.ended=true; this.cancelInput();
      const time=this.realTime, meters=Math.max(0,Math.ceil((this.finishX-this.x)/PX_PER_M));
      let stars=0,reason='',metric='';
      switch(this.course.id){
        case 1:
          metric='親手彈起 '+this.launches+' 次，完美 '+this.perfects+' 次';
          reason=win?'帶著海風穿過港門':this.launches<2?'還差 '+(2-this.launches)+' 次彈起，試著在谷底放手':'離出港門還差 '+meters+' m';
          if(win)stars=1+Number(this.perfects>=4)+Number(this.perfects>=6);
          break;
        case 2:
          metric=win?'第 '+(this.targets.find(t=>t.hit).wave+1)+' 浪取幡':'風幡 0／1 面';
          reason=win?'掠過屋脊，抓住風幡':Number.isFinite(this.flagGap)&&this.flagGap>0?'再高 '+Math.ceil(this.flagGap/PX_PER_M)+' m 就碰到風幡':'在紅色跳浪放手後，張開翅膀飛到幡邊';
          if(win)stars=1+Number(this.perfects>=4)+Number(this.targets[0].hit&&this.perfects>=6);
          break;
        case 3:
          metric='接到 '+this.hits+'／4 尾';
          reason=win?'飛魚信件全數送達':'還差 '+(4-this.hits)+' 尾，低飛的魚可以收翅去接';
          if(win)stars=1+Number(this.misses<=1)+Number(this.misses===0);
          break;
        case 4:
          metric=displayTime(time)+' 秒到'+(win?'港':'雨線');
          reason=win?'搶在雨線之前抵達':'雨已封港，還差 '+meters+' m';
          if(win)stars=1+Number(time<=30+1e-8)+Number(time<=27+1e-8);
          break;
        case 5:
          metric='命中 '+this.hits+'／3 鼓';
          reason=win?'第三聲鼓響，雷雲散去':'還差 '+(3-this.hits)+' 鼓，越過鼓前緣時按住下壓';
          if(win)stars=1+Number(this.misses<=1)+Number(this.misses===0 && this.targets.slice(0,3).every(t=>t.preciseLaunch));
          break;
      }
      this.result={win,stars,reason,metric,time};
      this.emit('end',stars,reason);
    }

    update(seconds) {
      if(this.ended)return;
      this.acc+=clamp(seconds,0,.25);
      while(this.acc+1e-10>=STEP&&!this.ended){
        this.acc-=STEP; this.realTime+=STEP;
        const frozen=Math.min(this.freeze,STEP);this.freeze=Math.max(0,this.freeze-frozen);
        const worldStep=STEP-frozen;
        if(worldStep>1e-9){
          const slowDt=Math.min(this.slow,worldStep); this.slow-=slowDt;
          this.physics(worldStep-.65*slowDt);
        }
        if(!this.ended&&this.realTime>=this.course.limit-1e-8)this.finish(false);
      }
    }
  }

  window.SurfLevels.Run=Run;
})();
