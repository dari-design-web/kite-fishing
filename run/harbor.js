'use strict';

function harbor(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const image = src => {
    const img = new Image();
    img.src = src;
    return img;
  };
  const port = image('../travel/assets/wipe/harbor_morning.jpg');
  const wings = image('../fly/assets/kite_u_flap.webp');
  const width = 390, height = 844;
  const tau = Math.PI * 2;
  const clamp = Course.clamp;
  let time, s, turn, curve, endTime;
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
  function skyline() {
    box(0,0,390,844,'#14aebe');
    const drift = 26*Math.sin(s.pos*0.017) - 55*turn;
    if (port.naturalWidth) ctx.drawImage(port,-94+drift,-130,580,774);
    const sky=gradient(0,204,'#0085da','#57d7ff00');
    sky.addColorStop(.55,'#3bbef9');
    box(0,0,390,204,sky);
    const sea=gradient(288,635,'#14b9c61a','#008796');
    box(0,288,390,400,sea);
    for (let i=0;i<47;i++) {
      const x=(i*173+time*3)%400;
      const y=310+((i*71+s.pos*1.2)%236);
      oval(x,y,3+i%10,.9+i%2*.5,'#e4ffff9c');
    }
    // Ship at the end of the pier.
    const dock=clamp((s.pos+s.lead-260)/90,0,1);
    local(47+drift+60*dock,294,0.78 + 0.74*dock);
    path([[-104,-20],[85,-20],[71,0],[-102,0]],'#08608a');
    path([[-94,-53],[40,-53],[76,-29],[85,-26],[85,-16],[-96,-16]],'#fffdf2');
    for (let row=0;row<3;row++) {
      const y=-47+row*9;
      box(-85,y,130+row*11,4,'#318aa8');
      for(let x=-70;x<44+row*11;x+=8) box(x,y,2,5,'white');
    }
    box(-35,-70,23,17,'#f25c38');
    box(-35,-70,23,5,'#24405c');
    box(-10,-65,3,12,'white');
    box(20,-76,2,23,'white');
    path([[22,-75],[36,-72],[22,-67]],'#ff4a25');
    ctx.restore();
    local(320+drift,290,1);
    path([[0,0],[15,-93],[36,0],[25,0],[15,-55],[8,0]],'#dd6a2b');
    path([[-64,-73],[58,-73],[58,-64],[-64,-67]],'#ff9f19');
    path([[-58,-74],[15,-104],[55,-74]],'#af561b',2);
    path([[15,-104],[15,-68]],'#ffab22',5);
    path([[-42,-68],[-42,-32]],'#34506b',1);
    box(-56,-32,29,12,'#eb4830');
    box(10,-64,19,14,'#f99e1b');
    box(12,-62,10,7,'#214764');
    ctx.restore();
    if (s.pos<140 || s.pos>240) {
      const signX=70+drift*.16;
      local(signX,200,1);
      ctx.fillStyle='#fffff5';
      ctx.strokeStyle='#326271';
      ctx.lineWidth=3;
      ctx.font='900 15px Arial';
      ctx.textAlign='center';
      ctx.strokeText('K E E L U N G',0,0);
      ctx.fillText('K E E L U N G',0,0);
      ctx.restore();
    }
  }
  // Projection is shared by lane markings, collisions' visual anchors and walls.
  function point(z,lane=0,up=0) {
    const k=10/(10+Math.max(-4.4,z));
    const ahead=curve?Math.max(0,z-curve.distance):0;
    const shifted=curve?curve.dir*ahead*k*19*clamp(curve.distance/6,0,1):0;
    const x=195+shifted + lane*116*k + turn*clamp(z/18,0,1)*102;
    return [x,245+(383-up)*k,k];
  }
  function strip(a,b,left,right,color,lift=0) {
    path([point(a,left,lift),point(b,left,lift),point(b,right,lift),point(a,right,lift)],color);
  }
  function bypass() {
    // From the upper line the outside route is visible along the left edge of the inlet.
    for(let at=291;at>=266;at--) {
      const z=at-s.pos;
      if(z< -4) continue;
      const offset=d=>-5*Math.sin(Math.PI*clamp((d-266)/26,0,1));
      const left=offset(at), right=offset(at+1);
      path([point(z,left-1.61),point(z+1,right-1.61),point(z+1,right+1.61),point(z,left+1.61)],'#c2996c');
      path([point(z,left+1.6),point(z+1,right+1.6)],at%2?'#ffdc43':'#1f5465',6);
    }
  }
  function boardwalk() {
    if(s.short) bypass();
    const from = Math.floor(s.pos);
    for(let j=64;j>=-5;j--) {
      const z=from+j-s.pos;
      if (z < -5.4) continue;
      const i=from+j;
      if (s.short && i>=272 && i<282) continue;
      strip(z,z+1.04,-1.71,1.71,'#995e3a');
      strip(z,z+.965,-1.69,1.69,['#efba77','#f4c787','#f1b574','#f4be7a'][Math.abs(i)%4]);
      strip(z+.91,z+.962,-1.61,1.61,'#ffe3a2');
      const seam=((i*17%23)-11)/10;
      strip(z,z+1,seam,seam+.015,'#bd8150');
      for(const side of [-1,1]) {
        const edge=side*1.53;
        strip(z,z+1.02,edge,edge+side*.18,i%4<2?'#214660':'#ffc63d',4);
        strip(z,z+1.02,edge-side*.035,edge,'#fff5dc',4);
        if (i%4<2) strip(z,z+1.02,.48*side,.52*side,'#fff7d7');
      }
      if (i%5===0) strip(z+.52,z+.61,-1.45,1.45,'#bc764633');
    }
    if (s.pos > 250) {
      const lane = s.short?0:-1;
      for(let at=300;at<=357;at+=5) {
        const z=at-s.pos;
        if(z<0 || z>34) continue;
        const [x,y,k]=point(z,lane);
        local(x,y,k);
        path([[-28,0],[0,-15],[28,0]],'#fff9bc',9);
        path([[-28,0],[0,-15],[28,0]],'#ffb215',5);
        ctx.restore();
      }
    }
  }
  function bollard(z,side,ring) {
    const [x,y,k]=point(z,side*1.59);
    local(x,y,k);
    oval(0,0,17,6,'#442f3470');
    box(-8,-47,16,48,'#164962');
    box(-5,-40,5,38,'#357089');
    box(-8,-31,16,10,'#ffd850');
    box(-12,-51,24,8,'#193c51');
    oval(0,-51,12,4,'#6e98ae');
    if (ring) {
      ctx.translate(-side*9,-30);
      for(let i=0;i<8;i++) {
        ctx.beginPath();
        ctx.arc(0,0,18,i*tau/8,(i+1)*tau/8);
        ctx.lineWidth=9;
        ctx.strokeStyle=i%2?'#ff5b2c':'#fff8e6';
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  function container(z,side,size,wall,color) {
    const edge=side*(wall?1.36:1.8), top=wall?202:131;
    const a=point(z,edge), b=point(z+size,edge);
    // A floating pontoon supports the stacked containers alongside the pier.
    if(!wall) {
      const outside=edge+side*1.65;
      strip(z-.28,z+size+.28,edge-side*.27,outside,'#18384c',-12);
      strip(z-.28,z+size+.28,edge-side*.27,outside,'#6d96a0');
    }
    const c=point(z+size,edge,top), d=point(z,edge,top);
    path([a,b,c,d],color);
    path([a,b,c,d,a],'#1a415e',3*b[2]);
    for(let j=.35;j<size;j+=.62) {
      const base=point(z+j,edge,9), high=point(z+j,edge,top-9);
      path([base,high],'#092f4d4d',base[2]*5);
      path([point(z+j+.16,edge,9),point(z+j+.16,edge,top-9)],'#ffedcc47',base[2]*2);
    }
    for (const y of [6,top-6]) path([point(z,edge,y),point(z+size,edge,y)],'#ffeeadac',3*b[2]);
    if(z>0) {
      const [x,y,k]=a;
      local(x,y,k);
      ctx.scale(side,1);
      box(0,-top,151,top,color);
      box(0,-top,151,top,'#153b5552');
      for (const ix of [5,35,73,108,145]) {
        box(ix,-top,4,top,'#15384aaa');
        box(ix,-top,2,top,'#e6ecde');
      }
      box(10,-top+17,19,13,'#ffd344');
      ctx.restore();
    }
    if(!wall) return;
    strip(z,z+size,.58,1.38,'#037a9952');
    for(let j=.5;j<size;j+=1.2) {
      const [x,y,k]=point(z+j,edge,66+j*6);
      local(x-6*k,y,k*.86,-.34);
      oval(0,0,7,10,'#fffdec',.8);
      for(let n=-1;n<=1;n++) oval(n*6-1,-13+Math.abs(n)*2,2.6,4,'white',n*.4);
      ctx.restore();
    }
    for (let j=4;j<=11;j+=3) {
      const [x,y,k]=point(z-j,1);
      local(x,y,k);
      path([[-26,0],[0,-19],[26,0]],'#007d8a',13);
      path([[-26,0],[0,-19],[26,0]],'#fffdf0',7);
      ctx.restore();
    }
  }
  function obstacle(item,z) {
    const [x,y,k]=point(z,item.lane||0);
    local(x,y,k);
    if (item.kind==='crate') {
      oval(0,-1,63,13,'#773e2c66');
      box(-45,-66,90,65,'#8e3e1c');
      box(-42,-62,84,56,'#c25d2c');
      for (let j=0;j<4;j++) box(-36,-57+j*14,72,10,'#ea853c');
      path([[-45,-66],[-33,-79],[32,-79],[45,-66]],'#ffce71');
      for (const l of [-41,34]) box(l,-63,7,59,'#fcb55a');
      path([[-30,-13],[29,-55]],'#a44821',11);
      path([[-30,-15],[29,-57]],'#ffbe53',8);
      box(-46,-67,92,7,'#fff2bd');
      oval(0,-34,16,16,'#fff8d6');
      oval(0,-34,13,13,'#ec4830');
      box(-8,-36,16,5,'white');
    } else if (item.kind==='rope') {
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
    local(x,y-35*k,Math.max(.45,k));
    ctx.scale(dir,1);
    for(let i=-1;i<=1;i++) {
      const dx=i*81;
      box(dx-35,-42,70,66,'#123d55');
      box(dx-32,-39,64,60,s.steered?'#0e9e83':active?'#ffb62e':'#edf8f8');
      path([[dx-10,-29],[dx+12,-9],[dx-10,12]],s.steered?'white':'#133953',12);
    }
    ctx.restore();
  }
  function pennant(z, name) {
    const [x,y,k]=point(z,-1.48);
    local(x,y,k);
    box(-2,-225,5,225,'#324c53');
    box(0,-221,47,121,'#fffbe6');
    box(3,-218,41,115,'#e85532');
    ctx.fillStyle='#fffbe6';
    ctx.font='900 27px "Microsoft JhengHei",sans-serif';
    ctx.textAlign='center';
    Array.from(name).forEach((c,i)=>ctx.fillText(c,23,-189+i*34));
    ctx.restore();
  }
  function track() {
    const objects=[];
    const add=(z,draw)=>objects.push({z,draw});
    for(let i=0;i<=400;i+=6) {
      const z=i-s.pos;
      if(z< -4 || z>56 || (s.short && i>=272 && i<282)) continue;
      add(z,()=>bollard(z,-1,i%24===0));
      if (Course.walls.every(at=>i<at-3 || i>at+13)) add(z,()=>bollard(z,1,false));
    }
    for (const at of [9,55,95,163,202,246,294,323]) {
      const z=at-s.pos;
      if(z> -4 && z<32) add(z,()=>pennant(z,'叁肆行'));
    }
    for(const [i,at] of [4,16,43,59,86,94,134,162,172,222,246,305,330].entries()) {
      const z=at-s.pos;
      if(z> -11 && z<52) add(z,()=>container(z,1,7,false,['#057dbe','#ec6040','#008d90'][i%3]));
    }
    for(const at of Course.walls) {
      const z=at-s.pos;
      if(z> -15 && z<49) add(z,()=>container(z,1,Course.length,true,'#087897'));
    }
    for (const item of Course.obstacles) {
      const z=item.at-s.pos;
      if(s.short && item.at===284) continue;
      if(z>0 && z<49) add(z,()=>obstacle(item,z));
    }
    if (curve && curve.distance<26) add(curve.distance,()=>arrow(curve,curve.distance));
    objects.sort((a,b)=>b.z-a.z);
    objects.forEach(obj=>obj.draw());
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
  function gull() {
    const near=clamp(1-s.gap/21,0,1);
    const lift=clamp(time/1.15,0,1);
    const escape=s.outcome==='lost'?endTime:0;
    const lane = s.pos>273 ? s.short?0:-1 : Math.sin(time*1.3)*.85;
    const [gx,y]=point(clamp(s.gap,0,30),lane);
    const x=s.short ? gx-95*clamp((s.pos-266)/13,0,1)*clamp((301-s.pos)/11,0,1) : gx;
    const size=.8+.51*near;
    const altitude=95 + Math.sin(time*4)*6+near*34;
    const launchX=195+Math.sin(lift*Math.PI)*80;
    local(launchX*(1-lift)+x*lift-escape*148,490*(1-lift)+Math.min(y-altitude,435)*lift-escape*182,
      (size+.55*(1-lift))*(1-escape*.48));
    const beat=Math.sin(time*10)*.68;
    for (const side of [-1,1]) {
      local(4,-3,1,side*beat);
      ctx.scale(side,1);
      path([[0,-3],[27,-21],[55,-17],[30,-12],[12,8],[0,7]],'#426483');
      path([[0,-4],[27,-22],[45,-18],[28,-14],[12,5],[0,6]],'#fffef3');
      ctx.restore();
    }
    oval(0,0,19,13,'#aec8d5');
    oval(-3,-3,18,12,'#fffef3');
    oval(-14,-9,12,12,'white');
    oval(-18,-10,2.3,3,'#193047');
    path([[-24,-8],[-34,-4],[-22,-2]],'#f18d06');
    if (s.outcome!=='won') {
      path([[-29,-4],[-37,21],[-17,22],[-29,-4]],'#b5580c',2);
      hat(-28,35,.94,Math.sin(time*6)*.2);
    }
    ctx.restore();
  }
  // A stride is anchored at the ground (or container), not at the sprite centre.
  // Solve the two leg segments from the ankle back to the moving hip.
  function leg(side, phase, hipY) {
    const lift = Math.max(0, Math.sin(phase));
    const footX = side*(13 + 3*lift);
    const footY = -5 - 16*lift;
    const hipX = side*10;
    const dx = footX - hipX, dy = footY - hipY;
    const distance = Math.hypot(dx,dy);
    const offset = side*Math.sqrt(Math.max(0, 14*14 - distance*distance/4));
    const knee = [hipX + dx/2 + offset*dy/distance, hipY + dy/2 - offset*dx/distance];
    const joints = [[hipX,hipY],knee,[footX,footY]];
    path(joints,'#6b3821',9);
    path(joints,'#efa628',5);
    local(footX,footY,1,-side*(.19+.4*lift));
    oval(0,0,10,6,'#733a16');
    oval(0,-1,9,5,'#ffb92c');
    for(let toe=-1;toe<=1;toe++) {
      oval(toe*5,2,2.9,4,'#e38d17',-.33*toe);
      oval(toe*5,4,1.4,2,'#613921');
    }
    ctx.restore();
  }
  function runPose(phase, lean, wall) {
    const stride=Math.sin(phase);
    const bob=4*Math.abs(stride);
    const shoulderSwing=.22*stride;
    leg(-1,phase,-27-bob);
    leg(1,phase+Math.PI,-27-bob);
    // Rotate the body above the feet, then fan the tail and wings at their roots.
    local(0,-30-bob,1,lean);
    local(0,-2,1,-lean*.65+.09*stride);
    for(const side of [-1,1]) {
      path([[0,0],[6*side,0],[17*side,23],[0,17]],'#4d271d');
      path([[2*side,2],[6*side,2],[14*side,19],[2*side,15]],'#875039');
    }
    ctx.restore();
    oval(0,-15,28,31,'#512d21');
    oval(0,-15,26,29,gradient(-40,15,'#df9b5a','#884127'));
    for(const side of [-1,1]) {
      const spread=wall?.72:.32;
      local(18*side,-25,1,side*spread+shoulderSwing);
      ctx.scale(side,1);
      for(let n=0;n<4;n++) {
        oval(6+n*4,16-n*5,9,21,'#49271e',-.44);
        oval(6+n*4,15-n*5,7.4,19,['#684030','#784831','#875039','#a4653e'][n],-.44);
        oval(4+n*4,10-n*4,5,9,'#f1c593',-.44);
      }
      ctx.restore();
    }
    for(const i of [-1,0,1]) oval(i*8,-7,5,8,'#c78553',i*.21);
    // The neck counter-rotates when banking, so the head keeps looking forward.
    local(0,-21,1,-.55*lean+(wall?.34:-.045*stride));
    oval(0,-19,34,32,'#603019');
    oval(0,-20,32,29,gradient(-47,9,'#f9bb77','#a3582e'));
    for(const side of [-1,1]) for(let i=0;i<4;i++) {
      oval(side*(26-i*4),-15+i*4,5,9,'#ffe6bd',side*.44);
    }
    for(let i=0;i<3;i++) {
      const tx=-17+i*10;
      const ty=-44-i*2;
      ctx.fillStyle='#eda769';
      ctx.lineWidth=1.8;
      ctx.strokeStyle='#683719';
      ctx.beginPath();
      ctx.moveTo(tx,ty+2);
      ctx.quadraticCurveTo(tx-1,ty-7,tx-8,ty-9);
      ctx.quadraticCurveTo(tx+2,ty-11,tx+13,ty+2);
      ctx.stroke();
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();
  }
  function bird(end) {
    const onWall=s.wall>=0;
    const [x,y]=point(0,s.x);
    const phase=onWall ? Math.PI*s.wallTime/.21 : s.pos*2.3;
    const py=y-s.y*121;
    if(onWall) oval(349,py,13,36,'#12364b88',-.35);
    else oval(x,y,42-13*s.y,11-3*s.y,'#582a275c');
    if (!reduced) {
      for(let i=0;i<9;i++) {
        const a=(i/9+time*2.8)%1;
        const side=i%2?-1:1;
        ctx.globalAlpha=1-a;
        if(onWall) oval(x+23+a*19,py-8+a*41,3,6,'#fff177',-.4);
        else if (!s.air) oval(x+side*(12+29*a),y+19*a,3+7*a,3+4*a,'#fff7d5');
        else path([[x+side*(31+a*32),py-35+a*38],[x+side*(50+a*31),py+5+a*38]],'#fffde7',2);
      }
      ctx.globalAlpha=1;
    }
    const bank=clamp((s.lane-s.x)*.38 + .2*turn,-.45,.45);
    local(onWall?349:x,py,1,onWall?-1.08:s.air?bank:0);
    if (s.air && wings.naturalWidth && !onWall) {
      const frame=Math.floor(time*(s.air<.4?17:10))%4;
      ctx.drawImage(wings,frame*128,0,128,112,-72,-105,144,126);
    } else {
      runPose(phase,bank+(s.flash>0?Math.sin(time*46)*.24:0),onWall);
    }
    if(s.outcome==='won') {
      const catchTime=clamp(end/.38,0,1);
      hat((s.short?-105:-30)*(1-catchTime),-102-75*(1-catchTime)-Math.sin(catchTime*Math.PI)*98,1.48,.14);
    }
    ctx.restore();
  }
  function draw(state,elapsed,end=0) {
    s=state;
    endTime=end;
    time=elapsed;
    turn=reduced?0:s.corner*s.bend;
    const ahead=Course.turns[s.turn];
    curve=ahead?{dir:ahead.dir,distance:ahead.at-s.pos}:null;
    skyline();
    boardwalk();
    track();
    gull();
    bird(end);
    if (s.gust>0 && !reduced) {
      for(let i=0;i<19;i++) {
        const a=i*2.4;
        const r=1+(i/19+time*3)%1;
        path([[195+Math.sin(a)*143*r,420+Math.cos(a)*222*r],[195+Math.sin(a)*195*r,420+Math.cos(a)*349*r]],'#ffffffaa',2);
      }
    }
    if(s.outcome==='won') {
      for(let i=0;i<38;i++) {
        const angle=i*2.41;
        const distance=(26+(i%6)*7)*end*6;
        const x=195+Math.cos(angle)*distance;
        const y=450+Math.sin(angle)*distance+210*end*end;
        local(x,y,1,angle+end*9);
        box(-3,-6,6,12,['#ffd626','#28eac2','#ff6951','#fffcec'][i%4]);
        ctx.restore();
      }
    }
    if(s.flash>0) box(0,0,390,844,'rgba(255,100,45,'+s.flash*.42+')');
  }
  return draw;
}
