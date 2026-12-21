'use strict';

function harbor(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const image = src => {
    const img = new Image();
    img.src = src;
    return img;
  };
  const port = image('keelung.webp');
  const atlas = image('sprites.webp');
  const pier = image('pier.webp');
  const width = 390, height = 844;
  const tau = Math.PI * 2;
  const clamp = Course.clamp;
  let time, s, turn, curve, endTime, pan, focal, rush;
  function resize() {
    const scale = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(canvas.clientWidth * scale);
    canvas.height = Math.round(canvas.clientHeight * scale);
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    ctx.lineJoin = ctx.lineCap = 'round';
  }
  resize();
  new ResizeObserver(resize).observe(canvas);

  function box(x,y,w,h,color) {
    ctx.fillStyle = color;
    ctx.fillRect(x,y,w,h);
  }
  function oval(x,y,w,h,color,angle=0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x,y,w,h,angle,0,tau);
    ctx.fill();
  }
  function path(points, color, stroke=0) {
    ctx.beginPath();
    for (const pt of points) ctx.lineTo(pt[0],pt[1]);
    if (stroke) {
      ctx.lineWidth=stroke;
      ctx.strokeStyle=color;
      ctx.stroke();
    } else {
      ctx.fillStyle=color;
      ctx.closePath();
      ctx.fill();
    }
  }
  function gradient(y1,y2,a,b) {
    const g=ctx.createLinearGradient(0,y1,0,y2);
    g.addColorStop(0,a);
    g.addColorStop(1,b);
    return g;
  }
  function local(x,y,scale,angle=0) {
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(scale,scale);
    ctx.rotate(angle);
  }

  // Tight sprite bounds keep the same talon position throughout the run cycle.
  const sprites = {
    stride:[55,46,327,346], step:[455,45,340,340], glide:[839,76,398,273],
    gull:[34,437,364,370], leap:[439,465,355,316], snap:[839,562,404,202],
    crate:[55,878,313,331], barrel:[453,877,346,327], ring:[857,867,370,348]
  };
  function sprite(name,x,y,w,h) {
    if(!atlas.naturalWidth) return;
    const [sx,sy,sw,sh]=sprites[name];
    ctx.drawImage(atlas,sx,sy,sw,sh,x-w/2,y-h,w,h);
  }
  function skyline() {
    box(-48,-60,490,980,'#0676a3');
    if(!port.naturalWidth) return;
    const drift=92*Math.sin(s.pos*.018+.28)+turn*67;
    const left=-185-drift;
    ctx.drawImage(port,left,-28,760,428);
    // Mirror the ripples at the seam. Broader swells and more parallax near the camera.
    let surface=399.6;
    for (let i=0;i<4;i++) {
      const h=125+19*i, w=830+i*123;
      ctx.save();
      ctx.translate(195-drift*(1.03+i*.08)+9*Math.sin(time*.72+i),surface+(i%2?0:h));
      ctx.scale(1,i%2?1:-1);
      ctx.drawImage(port,0,668,1672,273,-w/2,-.6,w,h+1.2);
      ctx.restore();
      surface+=h;
    }
    const tint=gradient(298,791,'#0098ce0a','#00396ac0');
    box(-50,298,490,620,tint);
    for(let i=0;i<63;i++) {
      const t=(i*.618+s.pos*.008)%1;
      const x=(i*197+time*6)%456-32;
      const y=287+t*t*447;
      ctx.globalAlpha=.62+.3*Math.sin(i+time*6);
      oval(x,y,1+t*8,.6+t*1.4,'#e3ffff');
    }
    ctx.globalAlpha=1;
  }
  // Keep every dynamic object on the same ribbon of track, including the crab warnings.
  function point(z,lane=0,up=0) {
    const k=focal/(focal+Math.max(-6.7,z));
    const d=curve ? Math.max(0,z-curve.distance) : 0;
    const bend=curve ? curve.dir*d*k*16*clamp(curve.distance/8,0,1) : 0;
    const swing=clamp(z/35,0,1);
    const sweep=46*Math.sin(s.pos*.046+z*.026)*swing;
    return [195+lane*117*k+pan*k+bend+sweep+turn*swing*122,232+(413-up)*k,k];
  }
  function strip(a,b,left,right,color,up=0) {
    path([point(a,left,up),point(b,left,up),point(b,right,up),point(a,right,up)],color);
  }
  function deck() {
    const far=Math.floor(s.pos)+90;
    // Narrow perspective slices give the boards continuous forward motion, even through a bend.
    for(let i=far;i>=s.pos-7;i--) {
      if (s.short && i>=Course.cut.water && i<Course.cut.land) continue;
      const z=i-s.pos;
      const steps=z<9?5:z<25?2:1;
      for (let n=0;n<steps;n++) {
        const a=z+n/steps, b=a+1/steps;
        if (a< -6.4) continue;
        const [x,y,k]=point(a), [,top]=point(b);
        const sy=(7-((i%8+8)%8))*78 + (steps-1-n)*78/steps;
        if(pier.naturalWidth) ctx.drawImage(pier,0,sy,1254,78/steps,x-186*k,top-.65,372*k,y-top+1.2);
      }
      for(const dir of [-1,1]) {
        const edge = dir*1.49;
        strip(z,z+1.04,edge,edge+.15*dir,(i%2)?'#23384b':'#ffbc19',5);
        strip(z,z+1.04,edge,edge-.026*dir,'#fff1bd',5);
        if ((i+80)%4<2) strip(z,z+1.02,dir*.48,dir*.52,'#fffbdddc');
      }
      if(z>24) strip(z,z+1.08,-1.49,1.49,'rgba(255,243,215,'+Math.min(.72,(z-24)*.011)+')');
    }
    if(s.pos+s.lead>442) {
      for(let at=492;at<=540;at+=5) {
        const z=at-s.pos-s.lead;
        if (z<0 || z>40) continue;
        const [x,y,k]=point(z,s.short?0:-1);
        local(x,y,k);
        path([[-30,0],[0,-16],[30,0]],'#8e5408',12);
        path([[-30,0],[0,-16],[30,0]],'#ffed5b',8);
        ctx.restore();
      }
    }
  }
  function rail(z,side,index) {
    const [x,y,k]=point(z,side*1.62);
    const next=point(z+6,side*1.62,53);
    const mid=point(z+3,side*1.62,23);
    ctx.beginPath();
    ctx.moveTo(x,y-53*k);
    ctx.quadraticCurveTo(mid[0],mid[1],next[0],next[1]);
    ctx.strokeStyle='#5a4336';
    ctx.lineWidth=6*k;
    ctx.stroke();
    ctx.strokeStyle='#f3c28b';
    ctx.lineWidth=3*k;
    ctx.stroke();
    local(x,y,k);
    path([[0,0],[-side*90,25],[-side*100,23],[-side*10,-2]],'#5c301e40');
    box(-10,-61,20,61,'#193f57');
    box(-8,-60,7,58,'#3f7884');
    box(-10,-37,20,10,'#ffce42');
    oval(0,-60,11,4,'#f1edcb');
    if(index%3===0) sprite('ring',0,6,75,71);
    ctx.restore();
  }
  function container(z,wall,warm) {
    const size=wall?Course.wallLength:13;
    const edge=wall?1.36:1.86;
    const top=wall?221:161;
    const a=point(z,edge),b=point(z+size,edge);
    const c=point(z+size,edge,top),d=point(z,edge,top);
    if(!wall) {
      strip(z,z+size,1.48,edge+.03,'#b7733c',2);
      strip(z,z+.7,1.48,edge+1.48,'#4a322a',-7);
      for(const side of [edge+.05,edge+1.22]) {
        const [x,y,k]=point(z,side);
        box(x,y,k*14,k*36,'#143e52');
        oval(x+6*k,y+36*k,28*k,3*k,'#8ae4ed');
      }
    }
    path([a,b,c,d],'#086696');
    strip(z,z+size,edge-.22,edge+1.63,'#304864',-9);
    if (pier.naturalWidth) {
      // Draw the corrugation as upright strips on a receding vertical plane.
      const slices=wall?76:38;
      for(let i=slices-1;i>=0;i--) {
        const start=z+size*i/slices;
        const near=point(start,edge), far=point(start+size/slices,edge);
        const up=point(start,edge,top);
        if (near[0]<=far[0] || far[0]>440) continue;
        ctx.drawImage(pier,1254*(1-(i+1)/slices),630,1254/slices,623,far[0]-.5,up[1],near[0]-far[0]+1,near[1]-up[1]);
      }
    }
    if(warm) path([a,b,c,d],'#f56127bb');
    path([d,c],'#fff3be',3*b[2]);
    if(z>0) {
      const [x,y,k]=a;
      local(x,y,k);
      if(pier.naturalWidth) ctx.drawImage(pier,0,630,620,623,0,-top,161,top);
      box(0,-top,161,top,warm?'#df4c1dd6':'#11264d70');
      for(const bar of [4,31,71,92,132,154]) {
        box(bar,-top,5,top,'#073654a8');
        box(bar,-top,2,top,'#f8d7ae');
      }
      box(11,-top+20,15,10,'#fdde60');
      ctx.restore();
    }
    if(!wall) return;
    path([a,b,c,d],'#11fff2',3);
    strip(z,z+size,.58,1.37,'#0ac7b566');
    for(let i=0;i<size;i+=1.9) {
      const [x,y,k]=point(z+i,edge,85+i*3.5);
      local(x-6*k,y,k,-.33);
      oval(0,0,7,11,'#fffde5',.8);
      for(let n=-1;n<=1;n++) oval(n*6-1,-13+Math.abs(n)*2,2.6,4,'white',n*.4);
      ctx.restore();
    }
    for(let dz=4;dz<=18;dz+=4) {
      const [x,y,k]=point(z-dz,1);
      local(x,y,k);
      path([[-33,0],[0,-21],[33,0]],'#006673',17);
      path([[-33,0],[0,-21],[33,0]],'#87fff0',10);
      ctx.restore();
    }
  }
  function pennant(z) {
    const [x,y,k]=point(z,-1.68);
    local(x,y,k);
    box(-3,-235,6,235,'#203c4e');
    box(-1,-234,3,233,'#ffe8b6');
    ctx.transform(1,0,.06*Math.sin(time*6),1,0,0);
    path([[2,-233],[54,-233],[54,-90],[28,-110],[2,-90]],'#d4321b');
    box(3,-227,50,3,'#ffdb63');
    ctx.font='900 33px "Microsoft JhengHei",sans-serif';
    ctx.textAlign='center';
    ctx.fillStyle='#fff4d6';
    Array.from('叁肆行').forEach((c,i)=>ctx.fillText(c,28,-190+i*36));
    ctx.restore();
  }
  function splash(x,y,k,amount) {
    if (reduced) return;
    local(x,y,k);
    for(let j=0;j<24;j++) {
      const f=(amount+j*.067)%1;
      const dx=Math.sin(j*29)*f*110;
      const dy=-(.35+(j%5)*.19)*Math.sin(f*Math.PI)*102;
      oval(dx,dy,(1-f)*7,(1-f)*15,j%2?'#a1faff':'white',Math.sin(j*29)*f);
    }
    for(let i=0;i<3;i++) oval((i-1)*23,0,36,8+Math.sin(i+time*16)*6,'#eaffff');
    ctx.restore();
  }
  function crab(item,z) {
    if(s.crabLane===null || z>27) return;
    const [x,y,k]=point(z,s.crabLane);
    const [sx,sy]=point(z,item.side*2.45,-23);
    const elapsed=1-z/27;
    const jump=clamp((elapsed-.14)/.57,0,1);
    if(elapsed<.58) splash(sx,sy,k*1.4,elapsed);
    // Paint the target in world space from the first splash, before the crab is airborne.
    const a=Math.max(-3,z-3.8);
    strip(a,z+2.4,s.crabLane-.47,s.crabLane+.47,'#ff1a22a8');
    for(let i=0;i<4;i++) {
      const z1=a+i*1.18;
      path([point(z1,s.crabLane-.45),point(z1+1.1,s.crabLane+.45)],'#ffefa1aa',k*5);
    }
    if(jump<1) {
      local(x,y-12*k,k);
      oval(0,-26,31,31,'#fff6ce');
      oval(0,-26,27,27,'#d52018');
      ctx.font='900 50px Arial';
      ctx.textAlign='center';
      ctx.fillStyle='white';
      ctx.fillText('!',0,-8);
      ctx.restore();
      const px=sx+(x-sx)*jump, py=sy+(y-sy)*jump-178*Math.sin(jump*Math.PI)*k;
      local(px,py,k*(1+.35*Math.sin(jump*Math.PI)),item.side*(.5-jump));
      sprite('leap',0,0,152,138);
      ctx.restore();
    } else {
      local(x,y,k);
      oval(0,0,63,16,'#67221580');
      sprite('snap',0,4,148,77+Math.sin(time*22)*6);
      ctx.restore();
    }
  }

  function obstacle(item,z) {
    if(item.kind==='crab') return crab(item,z);
    if(item.lanes) {
      for(const lane of item.lanes) {
        const [x,y,k]=point(z,lane);
        local(x,y,k);
        oval(0,0,60,13,'#5d271c77');
        sprite(item.kind,0,3,106,104);
        ctx.restore();
      }
      return;
    }
    const [x,y,k]=point(z);
    local(x,y,k);
    if (item.kind==='rope') {
      for (const side of [-1,1]) {
        box(164*side-9,-81,18,81,'#b52e19');
        box(164*side-9,-71,18,17,'#ffedac');
        box(164*side-9,-51,18,40,'#eb512b');
      }
      for (let i=-10;i<10;i++) {
        path([[i*16,-36-(i*i)/5],[(i+1)*16,-36-(i+1)**2/5]],'#993519',14);
        path([[i*16,-38-(i*i)/5],[(i+1)*16,-38-(i+1)**2/5]],i%2?'white':'#fc4d32',10);
      }
      path([[-22,-67],[0,-89],[22,-67]],'#0f455e',16);
      path([[-22,-67],[0,-89],[22,-67]],'#ffe447',9);
    } else {
      for (const side of [-1,1]) box(167*side-5,-145,10,145,'#255d6d');
      box(-179,-167,358,37,'#165066');
      for (let j=0;j<13;j++) {
        const col=j%2?'#ff6b47':'#fff2c9';
        box(-182+j*28,-163,28,46,col);
        oval(-168+j*28,-118,14,11,col);
      }
      path([[-21,-94],[0,-75],[21,-94]],'#0b4c5d',14);
      path([[-21,-94],[0,-75],[21,-94]],'#fffcc6',8);
    }
    ctx.restore();
  }
  function arrow(bend,z) {
    const [x,y,k]=point(z,0);
    const dir=bend.dir;
    const active=z<=Course.turnWindow;
    local(x,y-35*k,Math.max(.53,k));
    ctx.scale(dir,1);
    for(let i=-1;i<=1;i++) {
      const dx=i*81;
      box(dx-35,-42,70,66,'#123d55');
      box(dx-32,-39,64,60,s.steered?'#0e9e83':active?'#ffb62e':'#edf8f8');
      path([[dx-10,-29],[dx+12,-9],[dx-10,12]],s.steered?'white':'#133953',12);
    }
    ctx.restore();
  }
  function hat(x,y,scale,angle) {
    local(x,y,scale,angle);
    path([[-18,0],[-12,-19],[13,-19],[18,0]],'#a6510b');
    path([[-16,-1],[-11,-18],[12,-18],[16,-1]],'#ffbc00');
    oval(0,-17,12,4,'#ffec69');
    box(-15,-7,30,4,'#d77b0d');
    oval(0,0,24,7,'#a54a08');
    oval(0,-2,24,6,'#ffda28');
    oval(-6,-3,14,2,'#fff4ae');
    ctx.restore();
  }

  function track() {
    const objects=[];
    const add=(z,draw)=>objects.push({z,draw});
    for(let i=Math.floor(s.pos/6);i<=(s.pos+71)/6;i++) {
      const z=i*6-s.pos;
      if (s.short && i*6>Course.cut.water-6 && i*6<Course.cut.land) continue;
      add(z,()=>rail(z,-1,i));
      if (Course.walls.every(at=>i*6<at-4 || i*6>at+Course.wallLength)) add(z,()=>rail(z,1,i));
      if(i%6===1) add(z,()=>pennant(z));
    }
    for(const at of [11,47,74,95,137,162,231,275,322,340,372,394,472,509]) {
      const z=at-s.pos;
      if(z> -15 && z<58) add(z,()=>container(z,false,at%2===1));
    }
    for(const at of Course.walls) {
      const z=at-s.pos;
      if(z> -Course.wallLength-6 && z<57) add(z,()=>container(z,true,false));
    }
    for(const item of Course.obstacles) {
      const z=item.at-s.pos;
      if(z>0 && z<54 && !(s.short && item.outside)) add(z,()=>obstacle(item,z));
    }
    if(curve && curve.distance<30) add(curve.distance,()=>arrow(curve,curve.distance));
    objects.sort((a,b)=>b.z-a.z);
    objects.forEach(obj=>obj.draw());
  }
  function gull() {
    const flyUp=clamp(time/.72,0,1);
    const escape=s.outcome==='lost'?endTime:0;
    const lane=s.pos+s.lead>461 ? s.short?0:-1 : .85*Math.sin(time*1.7);
    const [gx]=point(11,lane);
    const near=clamp(1-s.gap/36,0,1);
    const x=195+(gx-195)*flyUp-escape*164;
    const target=Course.obstacles[s.next];
    const lift=s.crabLane===null?0:Math.sin(Math.PI*clamp((target.at-s.pos)/27,0,1));
    const y=469-(190-72*near)*flyUp+Math.sin(6*time)*8-escape*194-(62+near*48)*lift;
    const size=75+near*23+68*(1-flyUp);
    local(x,y,1,Math.sin(time*6)*.11);
    if(s.outcome==='won' && atlas.naturalWidth) {
      // Release the hat at the moment the runner intercepts the gull.
      ctx.drawImage(atlas,34,437,364,206,-size/2,-size,size,size*.57);
    } else sprite('gull',0,0,size,size*(1+.048*Math.sin(time*21)));
    ctx.restore();
  }
  function runner(end) {
    const [x,y]=point(0,s.x);
    const wall=s.wall>=0;
    const py=y-139*s.y;
    const step=s.pos*1.79;
    const airborne=s.air>0 && !wall;
    const contact=wall ? point(0,1.36)[0]-12:x;
    if(!wall && !(s.short && s.pos>=Course.cut.water && s.pos<Course.cut.land)) {
      oval(x,y+1,47-17*s.y,12-4*s.y,'#632f2070');
      oval(x,y+1,32-14*s.y,6,'#46241647');
    }
    const lean=clamp((s.lane-s.x)*.52+turn*.3,-.55,.55);
    if(!reduced) {
      for(let i=0;i<15;i++) {
        const a=(i/15+time*3)%1;
        const dir=i%2?-1:1;
        ctx.globalAlpha=(1-a)*.83;
        if(wall) oval(contact+12+a*17,py+a*89,4,7,'#fff487',-.5);
        else if(!airborne) oval(x+dir*(12+54*a),y+a*56,4+6*a,4+4*a,i%3?'#fff5cd':'#fff');
        else path([[x+dir*(50+a*17),py-24+a*34],[x+dir*(68+a*17),py+22+a*71]],'#fffde7',2);
      }
      ctx.globalAlpha=1;
    }
    const angle=wall?-1.09:lean+(s.flash>0?Math.sin(time*52)*.25:0);
    local(contact,py,1,angle);
    if(airborne) {
      const flap=Math.sin(time*19);
      sprite('glide',0,4,150-8*flap,101+13*flap);
    } else {
      // One left and one mirrored right step per cycle, with the airborne passing pose between.
      const stride=wall?Math.PI*s.wallTime/.16:step;
      const contactPhase=Math.sin(stride);
      const pass=Math.abs(contactPhase)<.45;
      const bob=6*(1-Math.abs(contactPhase));
      ctx.scale(contactPhase<0 && !pass?-1:1,1);
      sprite(pass?'step':'stride',0,1-bob,pass?104:100,108-bob*.45);
    }
    ctx.restore();
    if(s.outcome==='won') {
      const t=clamp(end/.36,0,1);
      hat(x,y-102-(1-t)*182-Math.sin(t*Math.PI)*60,1.7,.13);
    }
  }
  function wind() {
    if(reduced) return;
    const strong=Math.min(1,rush+s.swipeTime*2);
    const opacity=.13+strong*.48;
    for(let i=0;i<27;i++) {
      const dir=i%2?1:-1;
      const a=(i*.74+time*(2+.17*(i%7)))%1;
      const x=195+dir*(112+100*a+i%11*3);
      const y=360+(Math.sin(i*29)*320)*(a+.6);
      const tail=.13+strong*.27;
      path([[x,y],[x+(x-195)*tail,y+(y-310)*tail]],'rgba(255,255,255,'+opacity+')',.8+i%3);
    }
  }
  function draw(state,elapsed,end=0) {
    s=state;
    endTime=end;
    time=elapsed;
    turn=reduced?0:s.corner*s.bend;
    const ahead=Course.turns[s.turn];
    curve=ahead?{dir:ahead.dir,distance:ahead.at-s.pos}:null;
    rush=clamp(Math.max(s.gust,s.boost)*2,0,1);
    focal=13.3-(reduced?0:1.9*rush);
    pan=-s.x*25;
    ctx.save();
    if(!reduced) {
      const roll=turn*.083+(s.lane-s.x)*.027;
      const bump=Math.sin(time*56)*s.flash*9;
      ctx.translate(195+bump,407+bump);
      ctx.rotate(roll);
      ctx.translate(-195,-407);
    }
    skyline();
    deck();
    track();
    gull();
    runner(end);
    ctx.restore();
    wind();
    if(s.outcome==='won') {
      for(let i=0;i<42;i++) {
        const angle=i*2.41;
        const distance=(26+(i%6)*7)*end*6;
        local(195+Math.cos(angle)*distance,450+Math.sin(angle)*distance+210*end*end,1,angle+end*9);
        box(-3,-6,6,12,['#ffd626','#28eac2','#ff6951','#fffcec'][i%4]);
        ctx.restore();
      }
    }
    if(s.flash>0) box(0,0,390,844,'rgba(255,90,35,'+s.flash*.56+')');
  }
  return draw;
}
