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
      // A running tide keeps ordinary swells readable. The rain sprint has a
      // broader speed range so carried momentum changes the finish.
      this.racing=this.course.kind==='race';
      this.tide=this.racing?372:475; this.topSpeed=this.racing?595:527;
      this.x=0; this.y=-RADIUS; this.vx=this.racing?418:485; this.vy=0;
      this.time=0; this.realTime=0; this.distance=0; this.acc=0; this.freeze=0; this.slow=0;
      this.onWater=true; this.skimming=false; this.held=false; this.holdAge=0;
      this.armed=-1; this.smallHop=false; this.spent=-1; this.powered=-1; this.pushWave=-1; this.protectedWave=-1;
      this.lastWet=0; this.flightFromLaunch=false; this.lastLaunchWave=-1; this.airPressed=false;
      this.rodeDown=-1; this.rideTime=0; this.lastImpact=-10; this.crashes=0; this.lastMiss='';
      this.perfects=0; this.launches=0; this.preciseRelease=false;
      this.combo=0; this.maxCombo=0; this.comboRatio=0; this.fever=0; this.dives=0;
      this.targetWave=0; this.targetValley=this.waves[0].valleyX; this.comboDeadline=0;
      this.events=[]; this.ended=false; this.result=null;
      this.hits=0; this.misses=0; this.flagGap=Infinity;
      this.rainGap=this.course.id===4?this.course.limit:0;
      this.lampCharge=false; this.lastBossMiss=''; this.hintUntil=0; this.hintText='';
      this.pressedAt=-Infinity; this.lastReleaseAt=-Infinity; this.diveCatches=0;
      this.targets=(this.course.marks||[]).map((mark,i)=>{
        const wave=this.waves[mark.wave], x=wave.launchX+mark.offset;
        const y=this.wave(wave.launchX).y - mark.elevation + (mark.kind==='drum'?mark.ry*.35:-RADIUS);
        return {...mark,id:mark.kind+'-'+(i+1),x,y,active:true,hit:false,phase:mark.backup?'reserve':'waiting'};
      });
      if(this.racing)this.targets.push({id:'harbor-gate',kind:'gate',x:start,y:0,rx:30,ry:160,wave:this.waves.length-1,active:true,hit:false,phase:'waiting'});
      this.goal=this.racing?Math.ceil(start/PX_PER_M):3;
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
      const ax=w*.28, ahead=Math.max(1190,this.vx);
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
        this.holdAge=0; this.skimming=false; this.armed=-1; this.pressedAt=this.x;
        this.airPressed=!this.onWater && this.flightFromLaunch;
        return;
      }
      this.airPressed=false;
      const w=this.wave(this.x), delta=(this.x-w.valleyX)/this.vx;
      this.lastReleaseAt=this.x;
      const charged=this.holdAge>=.09 && this.powered===w.index;
      const early=this.earlyWindow()+(this.course.id===1&&this.holdAge<.3?.08:0);
      const lowDrum=this.course.kind==='boss' && this.hits===0 &&
        this.targets.some(t=>t.active&&t.wave===w.index&&t.phase!=='reserve');
      const windowEarly=lowDrum ? .68 : .43, windowLate=lowDrum ? .60 : .42;
      if(charged && this.spent!==w.index && (this.onWater||this.time-this.lastWet<=.08) &&
         delta>=-windowEarly && delta<=windowLate) {
        this.armed=w.index;
        this.lastGoodRelease=delta; this.smallHop=lowDrum && (delta<-.43||delta>.42);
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
      this.spent=w.index; this.armed=-1; this.launches++; this.lampCharge=true;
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
      this.vx=Math.min(this.topSpeed,this.vx+(this.preciseRelease?78:50));
      this.vy=this.vx*w.slope-clamp((w.end-w.start)*100/this.vx,65,230)-60-(this.smallHop ? Math.max(220,w.kick*.72) : w.kick);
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
      const chosenDive=this.airPressed;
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
      // A deliberate dive can land on the approach to the next swell. It
      // costs some speed, but does not consume that swell's unused release.
      if(chosenDive && this.x < w.valleyX-this.vx*.18 && angle>50*Math.PI/180){
        this.vx=Math.max(this.tide,this.vx*.92);
      }else if(this.held&&angle>50*Math.PI/180)this.crash(w,'撞浪');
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
      const headwind=(this.vx-this.tide)*.43;
      if(this.onWater){
        const tangent=gravity*.105*w.slope/(1+w.slope*w.slope);
        const push=this.held&&w.slope>0?this.vx*(this.racing ? .12 : .18):0;
        this.vx+=(tangent+push-headwind)*dt;
      }else this.vx-=headwind*.6*dt;
      this.vx=clamp(this.vx,this.tide,this.topSpeed);
      const oldX=this.x, oldY=this.y;
      this.x+=this.vx*dt;
      const after=this.wave(this.x), floor=after.y-RADIUS;
      if(this.skimming){
        this.y=floor-7;this.vy=this.vx*after.slope;this.ride(after,dt);
        if(this.vx<600){this.skimming=false;this.onWater=true;this.y=floor;}
      }else if(this.onWater){
        this.lastWet=this.time;this.y=floor;this.vy=this.vx*after.slope;this.ride(after,dt);
        if(this.armed===after.index&&this.x>=after.launchX)this.launch(after);
        else if(this.held&&this.x>after.valleyX+Math.max(.49*(after.end-after.valleyX), this.course.kind==='boss'&&this.hits===0 ? this.vx*.60 : 0))this.crash(after,'撞上浪背');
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

    setHint(text,seconds=1.4) {
      this.hintText=text; this.hintUntil=this.realTime+seconds;
    }
    get hint() { return this.realTime<this.hintUntil?this.hintText:''; }
    get strikingDrum() {
      if(this.course.kind!=='boss')return null;
      const target=this.targets.find(t=>t.active&&t.section===this.hits&&t.phase!=='reserve');
      if(!target)return null;
      if(this.armed===target.wave||(this.flightFromLaunch&&this.lastLaunchWave===target.wave))return target;
      // The next ramp's marker would appear as soon as we pass the valley.
      // A charged rider can still release here for this strike.
      return this.onWater&&this.held&&this.powered===target.wave&&this.spent!==target.wave&&
        this.x>=this.waves[target.wave].valleyX ? target : null;
    }

    drumAdvice(target) {
      if(target.takeoffMiss)return target.takeoffMiss;
      if(!target.rose){
        if(target.foldedEarly)return target.section===0 ? '太早收翅：第一擊先張翅，小跳就能碰鼓' : '太早收翅：飛到鼓緣上方再按住';
        return '太低：下坡按住，在紅點放手起跳';
      }
      if(target.section===0)return this.lastGoodRelease>0 ? '太晚：在紅點放手，小跳就能敲第一鼓' : '太早：滑到紅點再放手敲鼓';
      if(!target.pressed || this.pressedAt>target.x+target.rx*.4)return '太晚：鳥爪到鼓邊時就按住';
      return '太早：飛到鼓面上方再收翅';
    }

    collect(target) {
      target.hit=true;target.active=false;target.phase='hit';target.preciseLaunch=this.preciseRelease;
      this.hits++;
      if(target.kind==='fish'&&this.airPressed)this.diveCatches++;
      if(target.kind==='flag')this.flagGap=Infinity;
      if(target.kind==='gate')this.lampCharge=false;
      for(const other of this.targets)if(other.active&&other.section===target.section){
        other.active=false;other.phase='spent';
      }
      const names={gate:'點亮港燈',flag:'摘到風幡',fish:'接到飛魚',drum:'敲中雷鼓'};
      this.emit(target.kind,this.hits,names[target.kind],target);
      const stop={gate:.07,fish:.09,flag:.12,drum:[.12,.14,.18][this.hits-1]};
      this.freeze=Math.max(this.freeze,stop[target.kind]);
      if(this.hits===this.goal)this.finish(true);
    }

    contacts(oldX,oldY) {
      if(this.skimming || this.racing)return;
      for(const target of this.targets){
        if(target.kind==='gate' || !target.active || target.phase!=='open' || target.section!==this.hits)continue;
        // Both visible fish belong to one school. The front fish catches an
        // early dive; the tail stays in place for a later descent.
        const nearX=target.x-(target.schoolSpan||0);
        const dx=this.x-clamp(this.x,nearX,target.x),dy=this.y-target.y;
        if(target.kind==='drum'&&this.airPressed&&this.lastLaunchWave===target.wave&&
           this.pressedAt<target.x-target.rx&&this.vy<0)target.foldedEarly=true;
        if(Math.abs(dx)>target.rx+this.vx*STEP)continue;
        if(target.kind==='drum') {
          const top=target.y-target.ry*.35;
          target.rose=target.rose||this.y+RADIUS<top;
          target.pressed=target.pressed||this.airPressed;
          if(!this.flightFromLaunch||this.lastLaunchWave!==target.wave)continue;
          // The first low drum catches a descending hop. Subsequent blows need
          // an airborne press and a downward crossing of the painted skin.
          if(target.section>0&&!this.airPressed)continue;
          if(this.vy<=0||oldY+RADIUS>top||this.y+RADIUS<top)continue;
          const fraction=clamp((top-RADIUS-oldY)/(this.y-oldY),0,1);
          if(Math.abs(oldX+(this.x-oldX)*fraction-target.x)>target.rx)continue;
        }else{
          if(!this.flightFromLaunch||this.lastLaunchWave!==target.wave)continue;
          if(target.kind==='flag')this.flagGap=Math.min(this.flagGap,Math.max(0,dy-target.ry));
          if((dx/target.rx)**2+(dy/target.ry)**2>1)continue;
        }
        this.collect(target);return;
      }
    }

    advanceMission() {
      if(this.ended)return;
      const remaining=Math.max(0,this.course.limit-this.realTime);
      if(this.racing){
        this.rainGap=remaining;
        this.targets[0].phase='open';
        if(this.x>=this.finishX)this.finish(true);
        // Even a full tailwind at the speed ceiling could no longer make port.
        else if(this.x+this.topSpeed*remaining<this.finishX)this.finish(false);
        return;
      }
      for(const target of this.targets){
        if(!target.active||target.phase==='reserve'||target.section!==this.hits)continue;
        const wave=this.waves[target.wave];
        if(target.kind==='flag' && Math.abs(this.x-target.x)<=target.rx){
          this.flagGap=Math.min(this.flagGap,Math.max(0,this.y-target.y-target.ry));
        }
        const latest=target.kind==='drum'&&target.section===0 ? .60 : .42;
        const chargedLamp=target.kind==='gate'&&this.lampCharge;
        const lostTakeoff=!chargedLamp&&this.lastLaunchWave!==wave.index && this.armed!==wave.index &&
          this.x>wave.valleyX+this.vx*(latest+.01);
        const landedShort=target.kind!=='gate' && this.lastLaunchWave===wave.index && this.onWater;
        if(lostTakeoff||landedShort||this.x>target.x+target.rx){
          target.active=false;target.phase='miss';this.misses++;
          if(target.kind==='drum'&&lostTakeoff){
            const early=this.lastReleaseAt>=wave.start && this.lastReleaseAt<wave.valleyX-this.vx*.42;
            target.takeoffMiss=early?'太早：到紅點再放手':
              this.held?'太晚：到紅點就鬆手':'太低：下坡按住，到紅點放手';
            this.emit('drumHint',0,target.takeoffMiss,target);
          }
          const label=target.kind==='drum'?this.drumAdvice(target):'錯過';
          if(target.kind==='drum'){this.lastBossMiss=label;this.setHint(label);}
          this.emit(target.kind+'Miss',this.misses,label,target);
          const backup=this.targets.find(other=>other.section===target.section&&other.phase==='reserve');
          if(!backup){this.finish(false);return;}
          backup.phase='warning';
          continue;
        }
        if(this.x>=wave.valleyX-this.vx*.34)target.phase='open';
        else if(this.x>=wave.valleyX-1550)target.phase='warning';
        if(target.low&&!target.taught&&target.phase==='warning'){
          this.setHint('低魚來了：起飛後再按住收翅',3);target.taught=true;
        }
        // Bank the short interval between the jump and flying through its lamp.
        if(chargedLamp && this.x>=target.x-target.rx*.3){
          this.collect(target);return;
        }
      }
      // A final airborne recovery can land just beyond the last authored swell.
    }

    get progress() {
      return this.racing?(this.result?.win?this.goal:Math.min(this.goal,Math.floor(this.distance))):this.hits;
    }
    get hudDetail() {
      switch(this.course.id){
        case 1:return '港燈 '+this.hits+'／3 盞';
        case 2:return '屋脊風幡 '+this.hits+'／3 面';
        case 3:return '飛魚 '+this.hits+'／3 群';
        case 4:return '距港門 '+Math.max(0,Math.ceil((this.finishX-this.x)/PX_PER_M))+' m';
        default:return '雷鼓 '+this.hits+'／3 擊';
      }
    }

    finish(win) {
      if(this.ended)return;
      this.ended=true;this.cancelInput();
      const time=this.realTime, meters=Math.max(0,Math.ceil((this.finishX-this.x)/PX_PER_M));
      const n=this.hits, p=this.perfects;
      let stars=0,reason='',metric=this.hudDetail;
      switch(this.course.id){
        case 1:
          reason=win?'三盞燈點亮，出港！':'漏了第 '+(n+1)+' 盞燈：下坡按住，谷底放手';
          if(win)stars=1+Number(p>=2)+Number(p>=4);break;
        case 2:
          reason=win?'三色幡到手！':Number.isFinite(this.flagGap)&&this.flagGap>0?'再高 '+Math.ceil(this.flagGap/PX_PER_M)+' m 就碰到風幡':'漏了第 '+(n+1)+' 面幡：紅浪起飛後張翅飛高';
          if(win)stars=1+Number(p>=2)+Number(this.misses===0&&p>=4);break;
        case 3:
          reason=win?'三群飛魚都接到了！':'還差 '+(3-n)+' 群：高魚張翅，低魚收翅';
          if(win)stars=1+Number(this.diveCatches>0)+Number(this.diveCatches>0&&this.misses===0);break;
        case 4:
          metric=displayTime(time)+' 秒 · '+(win?'到港':'還差 '+meters+' m');
          reason=win?'搶在雨線之前抵達':'雨線截住航道：在下一道谷底放手蓄速';
          if(win)stars=1+Number(p>=2)+Number(p>=4);break;
        case 5:
          reason=win?'第三聲鼓響，雷雲散去':this.lastBossMiss||'太低：下坡按住，在紅點放手起跳';
          if(win)stars=1+Number(this.misses<=1)+Number(this.misses===0&&this.targets.filter(t=>t.hit&&t.preciseLaunch).length>=2);break;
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
