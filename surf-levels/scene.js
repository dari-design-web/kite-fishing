// Harbor painting, parallax bands, swell rendering and kite animation from surf/index.html.
(function() {
  'use strict';
  const tau = Math.PI * 2;
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const wrap = (n, span) => (n % span + span) % span;
  const loaded = im => im && im.complete && im.naturalWidth > 0;

  function line(ctx, points, color, width) {
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i+1]);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  function dot(ctx, x, y, radius, color) {
    ctx.beginPath(); ctx.arc(x, y, radius, 0, tau); ctx.fillStyle = color; ctx.fill();
  }

  // ---- Painted harbor backdrop -------------------------------------------------------------
  // R2 flipped every other tile (twin towers, a 1 px seam) and rescaled two full-screen images each
  // frame. R3 bakes every band once per screen size into a seamless, non-mirrored loop at device
  // resolution: the painting's right end cross-fades into its own left start (18% of its width).
  // A frame then only copies whole pixels, cropped to what the swell leaves visible.
  // Bands without transparency are baked into opaque canvases so the blit can skip blending.
  const LOOP_OVERLAP=.18,FAR_ROWS=[0,.5],EDGE_ROWS=[.438,.492],FRONT_ROWS=[.492,1],FRONT_FEATHER=[.438,.491];
  let backdrop=null;
  function bakeLoop(img,W,H,rows,feather){
    const ov=Math.round(W*LOOP_OVERLAP),P=W-ov,y0=Math.floor(rows[0]*H),bh=Math.ceil(rows[1]*H)-y0;
    const out=document.createElement('canvas');out.width=P;out.height=bh;
    const g=out.getContext('2d',{alpha:!!feather});g.imageSmoothingQuality='high';g.drawImage(img,0,-y0,W,H);
    const seam=document.createElement('canvas');seam.width=ov;seam.height=bh;
    const s=seam.getContext('2d');s.imageSmoothingQuality='high';s.drawImage(img,-P,-y0,W,H);
    s.globalCompositeOperation='destination-in';
    const fade=s.createLinearGradient(0,0,ov,0);fade.addColorStop(0,'#000');fade.addColorStop(1,'rgba(0,0,0,0)');
    s.fillStyle=fade;s.fillRect(0,0,ov,bh);g.drawImage(seam,0,0);
    if(feather){
      g.globalCompositeOperation='destination-in';
      const v=g.createLinearGradient(0,0,0,bh),a=clamp((feather[0]*H-y0)/bh,0,1),b=clamp((feather[1]*H-y0)/bh,a,1);
      v.addColorStop(0,'rgba(0,0,0,0)');v.addColorStop(a,'rgba(0,0,0,0)');v.addColorStop(b,'#000');v.addColorStop(1,'#000');
      g.fillStyle=v;g.fillRect(0,0,P,bh);
    }
    return {canvas:out,period:P,top:y0,height:bh};
  }
  function backdropFor(img,dw,dh,dpr){
    const W=Math.round(dw*dpr),H=Math.round(dh*dpr);
    if(!backdrop||backdrop.W!==W||backdrop.H!==H||backdrop.img!==img){
      backdrop={W,H,img,far:bakeLoop(img,W,H,FAR_ROWS),
        edge:bakeLoop(img,W,H,EDGE_ROWS,FRONT_FEATHER),front:bakeLoop(img,W,H,FRONT_ROWS)};
    }
    return backdrop;
  }
  function blitLoop(ctx,loop,leftDev,topDev,bottomDev,alpha){
    const P=loop.period,c=loop.canvas,Wc=ctx.canvas.width;
    const y=Math.round(topDev),sy=Math.max(0,-y),dy=Math.max(0,y);
    const rows=Math.min(loop.height-sy,Math.round(bottomDev)-dy);
    if(rows<=0||alpha<=0)return;
    let x=Math.round(leftDev)%P;if(x>0)x-=P;
    ctx.globalAlpha=alpha;
    for(;x<Wc;x+=P){
      const sx=Math.max(0,-x),dx=Math.max(0,x),cols=Math.min(P-sx,Wc-dx);
      if(cols>0)ctx.drawImage(c,sx,sy,cols,rows,dx,dy,cols,rows);
    }
    ctx.globalAlpha=1;
  }

  // ---- Landmark silhouettes: painted once into small layers, never filled flat ---------------
  const routes=[
    [[-55,0],[-48,-8],[-29,-10],[-23,-21],[-4,-19],[3,-10],[18,-14],[33,-4],[52,0]],
    [[-53,0],[-41,-7],[-39,-16],[-22,-18],[-20,-13],[-8,-16],[5,-19],[21,-13],[48,0]],
    [[-55,0],[-28,-5],[-18,-11],[2,-13],[23,-9],[45,-3],[55,0]],
    [[-55,0],[-38,-9],[-32,-22],[-19,-19],[-17,-10],[-9,-6],[0,-14],[9,-15],[14,-8],[44,0]],
    [[-60,0],[-42,-9],[-21,-28],[-1,-44],[16,-39],[27,-22],[34,-10],[58,0]],
    [[-60,0],[-53,-8],[-42,-7],[-32,-15],[-20,-14],[-13,-9],[0,-12],[20,-7],[55,0]],
    [[-49,0],[-23,-13],[-12,-32],[3,-29],[12,-27],[21,-10],[48,0]],
    [[-59,0],[-36,-12],[-27,-12],[-16,-25],[-6,-26],[13,-15],[38,-10],[56,0]],
    [[-58,0],[-42,-12],[-22,-23],[-3,-25],[11,-22],[29,-11],[55,0]],
    [[-53,0],[-36,-13],[-20,-12],[-2,-4],[17,-8],[31,-20],[44,-13],[58,0]]
  ];
  const headlands=new Map();
  function seeded(n){return ()=>{n=n+0x6D2B79F5|0;let t=Math.imul(n^n>>>15,1|n);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
  function ridge(g,pts,sx,sy,dx,open=false){
    // Rounded through the midpoints, so a cape reads as a hill rather than a polygon.
    const q=pts.map(([x,y])=>[x*sx+dx,y*sy]);g.beginPath();g.moveTo(q[0][0],q[0][1]);
    for(let i=1;i<q.length-1;i++)g.quadraticCurveTo(q[i][0],q[i][1],(q[i][0]+q[i+1][0])/2,(q[i][1]+q[i+1][1])/2);
    g.lineTo(q[q.length-1][0],q[q.length-1][1]);if(!open)g.closePath();
  }
  function paintRidge(g,pts,rand,{sx=1,sy=1.35,dx=0,tex=null}={}){
    const peak=Math.min(...pts.map(q=>q[1]))*sy;
    ridge(g,pts,sx,sy,dx);
    let gr=g.createLinearGradient(0,peak,0,0);gr.addColorStop(0,'#8db36a');gr.addColorStop(.55,'#4f7f55');gr.addColorStop(1,'#5d6a60');
    g.fillStyle=gr;g.fill();
    g.save();g.clip();
    if(tex&&loaded(tex)){
      // Borrow brushwork from the painted Keelung Islet: its opaque lower slopes (green over gray cliffs).
      const ox=150+Math.floor(rand()*40);
      g.globalAlpha=.9;g.drawImage(tex,ox,128,230,76,-62*sx+dx,peak-2,124*sx,-peak+3);g.globalAlpha=1;
    }
    // Sun from the upper left, shade on the right flank, so the cape has a lit face and a dark face.
    const side=g.createLinearGradient(-60*sx+dx,0,60*sx+dx,0);
    side.addColorStop(0,'rgba(255,228,160,.28)');side.addColorStop(.5,'rgba(255,228,160,0)');side.addColorStop(1,'rgba(18,48,50,.34)');
    g.fillStyle=side;g.fillRect(-80,-80,160,82);
    g.restore();
    ridge(g,pts,sx,sy,dx,true);g.strokeStyle='rgba(255,240,196,.42)';g.lineWidth=.8;g.stroke();
  }
  function headlandArt(index,art,dpr,scale){
    const k=(index-1)%routes.length,sprite=k===4?art.islet:k===6?art.lighthouse:null;
    const key=k+'|'+dpr+'|'+scale.toFixed(3)+'|'+(sprite&&loaded(sprite)?1:0)+(loaded(art.islet)?1:0);
    if(headlands.has(key))return headlands.get(key);
    const BW=160,BH=96,AX=80,AY=66,c=document.createElement('canvas');
    c.width=Math.ceil(BW*scale*dpr);c.height=Math.ceil(BH*scale*dpr);
    const g=c.getContext('2d'),rand=seeded(k*977+31),pts=routes[k];
    g.scale(scale*dpr,scale*dpr);g.translate(AX,AY);g.lineCap=g.lineJoin='round';
    // Low sea haze behind the cape lifts it off the painted town; a pale back range adds a second depth.
    let gr;
    g.save();g.scale(1,.3);gr=g.createRadialGradient(0,-20,4,0,-20,80);
    gr.addColorStop(0,'rgba(236,242,234,.55)');gr.addColorStop(1,'rgba(236,242,234,0)');
    g.fillStyle=gr;g.fillRect(-80,-120,160,130);g.restore();
    ridge(g,pts,1.12,1.0,12);
    g.save();g.clip();
    if(loaded(art.islet))g.drawImage(art.islet,170+Math.floor(rand()*60),120,200,86,-60,-46,150,48);
    gr=g.createLinearGradient(0,-44,0,0);gr.addColorStop(0,'rgba(178,204,198,.72)');gr.addColorStop(1,'rgba(214,228,218,.6)');
    g.fillStyle=gr;g.fillRect(-80,-60,160,62);g.restore();
    let reflect=null;
    if(sprite&&loaded(sprite)&&k===4){
      // Keelung Islet: the painted landmark sprite itself.
      g.drawImage(sprite,63,69,415,137,-66,-44,132,44);reflect=()=>g.drawImage(sprite,63,69,415,137,-66,-44,132,44);
    }else if(sprite&&loaded(sprite)&&k===6){
      // Xiandong: a low cape with the Keelung lighthouse on its breakwater.
      paintRidge(g,pts,rand,{sy:.8,dx:-14,tex:art.islet});
      g.drawImage(sprite,85,23,371,230,0,-52,84,52);reflect=()=>ridge(g,pts,1,.8,-14);
    }else if(k===5){
      // Zhengbin harbor: the row of colorful houses on the quay.
      paintRidge(g,pts,rand,{sy:.9,tex:art.islet});
      const colors=['#e7a07b','#dca0a4','#e6c77c','#7fb0b6','#a5b393','#f2dcae','#c98f7a'];
      for(let i=0;i<8;i++){
        const x=-50+i*12.5,hh=12+((i*7)%5)*2.2,col=colors[i%colors.length];
        g.fillStyle=col;g.fillRect(x,-hh,11.4,hh);
        g.fillStyle='rgba(60,50,48,.55)';g.beginPath();g.moveTo(x-.6,-hh);g.lineTo(x+5.7,-hh-4.2);g.lineTo(x+12,-hh);g.fill();
        g.fillStyle='rgba(255,250,225,.85)';
        for(let r=0;r<2;r++)for(let q=0;q<2;q++)g.fillRect(x+2.2+q*4.6,-hh+3+r*4.6,2.2,2.4);
      }
      reflect=()=>{g.fillRect(-51,-18,101,18)};
    }else{
      paintRidge(g,pts,rand,{tex:art.islet});reflect=()=>ridge(g,pts,1,1.35,0);
    }
    // Soft reflection, a broken surf line and a band of sea mist seat the cape on the water.
    g.save();g.scale(1,-.3);g.globalAlpha=.22;g.fillStyle='#2f6863';reflect();
    if(k!==4&&k!==5)g.fill();g.restore();
    g.beginPath();for(let x=-56;x<54;x+=5+rand()*4){g.moveTo(x,.6);g.quadraticCurveTo(x+2,-.9,x+4.2,.6)}
    g.strokeStyle='rgba(248,255,240,.85)';g.lineWidth=1;g.stroke();
    g.save();g.scale(1,.16);gr=g.createRadialGradient(0,-10,4,0,-10,78);
    gr.addColorStop(0,'rgba(240,246,236,.6)');gr.addColorStop(1,'rgba(240,246,236,0)');
    g.fillStyle=gr;g.fillRect(-80,-100,160,130);g.restore();
    const item={canvas:c,ax:AX*scale,ay:AY*scale,w:BW*scale,h:BH*scale};
    headlands.set(key,item);return item;
  }
  function morning(ctx, art, w, h, run, clock, camera) {
    const bg = run.course.id>=4 && loaded(art.sunset) ? art.sunset : art.harbor;
    let horizon = h * .485;
    if (loaded(bg)) {
      const scale = Math.max((w + 24) / bg.naturalWidth, (h + 12) / bg.naturalHeight);
      const dw = bg.naturalWidth * scale, dh = bg.naturalHeight * scale;
      const top = clamp(horizon - dh*.545, h-dh, 0);
      horizon = top + dh*.545;
      const m=ctx.getTransform(),dpr=m.a||1,a=backdropFor(bg,dw,dh,dpr);
      const farX=m.e+((w-dw)/2-run.x*.02)*dpr,frontX=m.e+((w-dw)/2-run.x*.06)*dpr,topDev=m.f+top*dpr;
      const under=m.f+Math.min(h,(camera.surfaceBottom??h)+4)*dpr;
      ctx.save();ctx.setTransform(1,0,0,1,0,0);
      blitLoop(ctx,a.far,farX,topDev+a.far.top,under,1);
      blitLoop(ctx,a.edge,frontX,topDev+a.edge.top,under,1);
      blitLoop(ctx,a.front,frontX,topDev+a.front.top,under,1);
      ctx.restore();
    } else {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#a6cdcf'); sky.addColorStop(.4, '#ffe4a2');
      sky.addColorStop(.52, '#85b6ac'); sky.addColorStop(1, '#1d736c');
      ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
    }
    if (loaded(art.islet)) {
      const iw = Math.min(127, w*.26), x = w - wrap(run.x*.017 + w*.08, w + iw);
      ctx.save(); ctx.globalAlpha = .58;
      ctx.drawImage(art.islet, 60, 35, 424, 204, x, horizon - iw*.34, iw, iw*.42);
      ctx.restore();
    }
    const place=[1,6,4,7,5][run.course.id-1]||1;
    const head=headlandArt(place,art,ctx.getTransform().a||1,Math.min(1.55,w/300));
    const capeX=w*.83-run.x*.009;
    ctx.drawImage(head.canvas,capeX-head.ax,horizon-head.ay,head.w,head.h);
    if(run.x>0){
      const bx=w-wrap(run.x*.25,w+150),by=horizon+10+Math.sin(clock*2)*1.4;
      ctx.save();ctx.translate(bx,by);
      ctx.fillStyle='#b95e41';ctx.beginPath();ctx.moveTo(-4,5);ctx.lineTo(-1,-3);ctx.lineTo(2,-3);ctx.lineTo(5,5);ctx.fill();
      line(ctx,[0,0,0,-11],'#305d62',1.5);dot(ctx,0,-12,2,'#f6d291');
      line(ctx,[-8,6,9,6],'#dbe6c6',1.3);ctx.restore();
    }
    // Distant reflections stay low contrast so only the playable wave carries a white edge.
    // R4: 16 strokes batched into 4 twinkle groups (each stroke call has a fixed cost on software canvases).
    ctx.lineWidth=1.3;
    for (let g = 0; g < 4; g++) {
      ctx.beginPath();
      for (let i = g; i < 16; i += 4) {
        const x = wrap(i*93.75 - run.x*.055, w+58)-29, y = horizon + 5 + wrap(i*21.4, Math.max(18,h*.102));
        ctx.moveTo(x,y);ctx.lineTo(x+3+(i%5)*2,y);
      }
      ctx.strokeStyle='rgba(255,247,204,'+(.13 + .13*(.5+.5*Math.sin(clock*.9+g*1.6)))+')';ctx.stroke();
    }
  }

  // Sample the swell once per frame, before the backdrop, so the backdrop can stop where the sea starts.
  function surface(run, camera, project) {
    const {w,h,ax,sx} = camera;
    const left = run.x - ax / sx, spacing = w > 800 ? 6 : 4;
    const edge = [];
    let top = h, bottom=0;
    for (let px = -6; px < w + spacing + 6; px += spacing) {
      const world = left + px / sx;
      const wave = run.wave(world), point = project(world,wave.y);
      edge.push({x:px,y:point.y, world, wave}); top=Math.min(top,point.y);bottom=Math.max(bottom,point.y);
    }
    camera.surfaceTop=top;camera.surfaceBottom=bottom;camera.spacing=spacing;
    return edge;
  }
  function ocean(ctx, run, clock, camera, project, reduced, edge) {
    const {w,h,sx,spacing} = camera,top=camera.surfaceTop;
    const face = ctx.createLinearGradient(0, Math.min(top,h-1), 0, h);
    face.addColorStop(0, '#43bbaf'); face.addColorStop(.20, '#279c9e');
    face.addColorStop(.57, '#166d79'); face.addColorStop(1, '#104451');
    ctx.beginPath(); ctx.moveTo(edge[0].x, edge[0].y);
    for (let i=1; i<edge.length; i++) ctx.lineTo(edge[i].x,edge[i].y);
    ctx.lineTo(w+10,h+10); ctx.lineTo(-10,h+10); ctx.closePath();
    ctx.fillStyle = face; ctx.fill();
    // No clip: every layer below is drawn under the surface line at its own x (a clip cost a full-screen mask).
    ctx.save();

    // The near face gets a translucent band following the exact terrain silhouette.
    ctx.beginPath(); ctx.moveTo(edge[0].x,edge[0].y);
    for (const p of edge) ctx.lineTo(p.x,p.y);
    for (let i=edge.length-1;i>=0;i--) {
      const p=edge[i], curl=3+3*Math.cos(p.world*.038);
      ctx.lineTo(p.x,p.y+8+curl+Math.min(12,Math.abs(p.wave.slope)*13));
    }
    ctx.closePath(); ctx.fillStyle='rgba(171,247,218,.44)'; ctx.fill();
    if(!reduced){
      // Lower-sea depth: light shafts, deep swell stripes, a fish school (flat fills). R5: lite mode keeps the stripes
      // (one thin stroke) and the fish, so the lower sea never turns into a flat slab; only the shafts drop out.
      const lite=camera.lite;ctx.beginPath();
      for(let i=0;i<(lite?0:3);i++){
        const x=wrap(i*171-run.x*.05,w+160)-40,y=edge[clamp(Math.floor((x+6)/spacing),0,edge.length-1)].y+8,y2=Math.min(h,y+240);
        ctx.moveTo(x,y);ctx.lineTo(x+18+i*6,y);ctx.lineTo(x-22+i*4,y2);ctx.lineTo(x-58,y2);ctx.closePath();
      }
      ctx.fillStyle='rgba(196,255,236,.075)';ctx.fill();
      ctx.lineWidth=lite?6:12;
      for(const [d,a] of lite?[[150,.065],[235,0]]:[[150,.07],[235,.05]]){
        if(!lite||a)ctx.beginPath();
        for(let i=0;i<edge.length;i+=lite?4:2){const p=edge[i],y=p.y+d+Math.sin(p.world*.012+clock*.3)*5;if(i)ctx.lineTo(p.x,y);else ctx.moveTo(p.x,y)}
        if(!lite||!a){ctx.strokeStyle='rgba(160,240,220,'+(a||.065)+')';ctx.stroke()}
      }
      ctx.beginPath();
      const deep=Math.max(camera.surfaceBottom+70,h*.8);
      for(let i=0;i<8;i++){
        const x=wrap(i*61+clock*13-run.x*.3,w+90)-45,y=deep+(i*37)%54+Math.sin(clock*.8+i)*4;
        if(y>h-6)continue;
        ctx.moveTo(x+7,y);ctx.ellipse(x,y,7,2.6,0,0,tau);ctx.moveTo(x-6,y);ctx.lineTo(x-11,y-3);ctx.lineTo(x-11,y+3);ctx.closePath();
      }
      ctx.fillStyle='rgba(9,50,60,.32)';ctx.fill();
    }

    for (let band=0;band<(reduced?2:5);band++) {
      const depth=16+band*21;
      ctx.beginPath();
      for(let i=0;i<edge.length;i++){
        const p=edge[i],phase=p.world*.022+band*1.75;
        const y=p.y+depth+Math.sin(phase)*3+Math.sin(phase*.41+clock*.55)*2.3;
        if(i===0)ctx.moveTo(p.x,y);else ctx.lineTo(p.x,y);
      }
      ctx.lineWidth=band===0?1.4:1;
      ctx.strokeStyle=band===0?'rgba(214,255,218,.46)':'rgba(111,210,195,.24)';
      ctx.setLineDash([17+band*3,32+band*6,5,22]);ctx.lineDashOffset=-run.x*sx*.28+band*15;ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.lineWidth=1.2;
    for(let pass=0;pass<2;pass++){
      ctx.beginPath();
      for(let i=0;i<(reduced?14:32);i++){
        if((i%5===0)!==(pass===0))continue;
        const px=wrap(i*47.63-run.x*.12,w+50)-25;
        const j=clamp(Math.floor((px+6)/spacing),0,edge.length-1), p=edge[j];
        const y=p.y+16+wrap(i*37.5,Math.max(22,h-top-28));
        if(y>h || y<p.y+11)continue;
        ctx.moveTo(px,y);ctx.lineTo(px+2,y-1.5);ctx.lineTo(px+4+i%3,y-1);
      }
      ctx.strokeStyle=pass===0?'#92d4b885':'#8fd6cd58';ctx.stroke();
    }
    ctx.restore();

    // The lip joins the left and right slopes without painting over either one.
    ctx.beginPath(); ctx.moveTo(edge[0].x,edge[0].y);
    for(const p of edge)ctx.lineTo(p.x,p.y);
    ctx.strokeStyle='#126e78';ctx.lineWidth=5;ctx.stroke();
    ctx.strokeStyle=run.fever>0?'#ffecaa':'#e4fff1';ctx.lineWidth=2.5;ctx.stroke();
    const peaks=[];
    for(let i=1;i<edge.length;i++){
      const p=edge[i], previous=edge[i-1];
      if (p.wave.index!==previous.wave.index && previous.world>=0) peaks.push(project(p.wave.start,0));
    }
    for(let k=0;k<4;k++) {
      const phase=reduced ? k*.25 : wrap(clock*1.15+k*.251,1), x=phase*13-2, y=-Math.sin(phase*Math.PI)*6, r=1.65-phase*.85;
      ctx.beginPath();for(const q of peaks){ctx.moveTo(q.x+x+r,q.y+y);ctx.arc(q.x+x,q.y+y,r,0,tau)}
      ctx.fillStyle='rgba(245,255,225,'+(.7-phase*.55)+')';ctx.fill();
    }
    // R4 (F12): a foam ring stays on the water where each perfect launched, fading over 4 s.
    for(const m of camera.marks||[]){
      const age=camera.now-m.t,q=project(m.x,run.wave(m.x).y);
      if(age>4||q.x<-40||q.x>w+40)continue;
      ctx.beginPath();ctx.ellipse(q.x,q.y+3,14+age*7,3+age*1.2,0,0,tau);ctx.strokeStyle='rgba(240,255,236,'+(.55*(1-age/4))+')';ctx.lineWidth=1.6;ctx.stroke();
    }
    // A foamy shoulder is unique to the difficult wave types.
    ctx.beginPath();
    for(let i=2;i<edge.length-2;i++){
      const p=edge[i], s=p.wave;
      if(!s.foam||p.world<s.valleyX+(s.end-s.valleyX)*.62||i%3!==0)continue;
      ctx.moveTo(p.x-3,p.y+4);ctx.quadraticCurveTo(p.x-1,p.y+2,p.x+2,p.y+4);
    }
    ctx.strokeStyle='#d6f6d9';ctx.lineWidth=1.9;ctx.stroke();

  }
  // The one-frame white flash uses a pre-whitened copy of the sheet; a canvas filter cost a full layer per frame.
  const whites=new Map();
  function whiteSheet(img){
    if(whites.has(img))return whites.get(img);
    const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;
    const g=c.getContext('2d');g.drawImage(img,0,0);g.globalCompositeOperation='source-in';g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);
    whites.set(img,c);return c;
  }
  const glideBounds=[[51,46,150,128],[38,32,148,128],[31,45,181,128],[48,45,163,139]];
  const diveBounds=[[31,64,158,122],[49,43,170,128],[33,62,175,117],[38,12,155,136],[45,11,154,127],[27,44,169,125]];
  function kite(ctx,run,art,project,clock,held,reduced,mode,feedback) {
    const p=project(run.x,run.y), wave=run.wave(run.x), water=project(run.x,wave.y);
    if(run.result && !run.result.win && loaded(art.face)){
      ctx.save();ctx.translate(p.x,p.y+1);ctx.rotate(.12);
      ctx.drawImage(art.face,192,0,192,192,-45,-36,85,70);
      for(let i=0;i<4;i++)line(ctx,[-17+i*9,-15+i%2*5,-20+i*9,-7+i%2*5],'#b8e5e8',1.6);
      ctx.restore();return;
    }
    if(run.result?.win && loaded(art.cheer)){
      ctx.drawImage(art.cheer,p.x-25,p.y-28,50,48);
      return;
    }
    const down=held||run.held;
    const speed=clamp((run.vx-180)/800,0,1);
    const t=reduced?0:clock, frameTime=t*(down?6:4.8);
    const bounds=down?diveBounds:glideBounds;
    const frame=Math.floor(frameTime)%bounds.length,src=bounds[frame],sprite=down?art.pounce:art.glide;
    const pen=down?'#fff1b7':'#e0fff4';
    if(run.onWater) {
      ctx.save();ctx.translate(p.x,water.y);
      const left=-17;
      for(let pass=0;pass<2;pass++){
        ctx.beginPath();
        for(let i=pass;i<(down?9:6);i+=2){
          const u=wrap(t*(1.2+speed)+i*.177,1), x=left-u*(25+speed*22), y=-Math.sin(u*Math.PI)*(4+i%3*3), r=Math.max(.7,(1-u)*2.8);
          ctx.moveTo(x+r,y);ctx.arc(x,y,r,0,tau);
        }
        ctx.fillStyle=pass?'#e9fff1b0':'#f5f1bcbb';ctx.fill();
      }
      line(ctx,[-4,0,-19,1.3,-30,0],pen,1.8);ctx.restore();
    }else{
      // R4: the bird's shadow on the swell shows how high it flies.
      const sw=clamp(1-(water.y-p.y)/320,.25,1);
      ctx.beginPath();ctx.ellipse(p.x,water.y+3,4+16*sw,1+3*sw,0,0,tau);ctx.fillStyle='rgba(8,50,58,'+(.34*sw)+')';ctx.fill();
      for(let i=0;i<3;i++){
        const tail=18+i*6, y=p.y-2+i*4, dy=clamp(run.vy/140,-3,3);
        line(ctx,[p.x-tail-11-speed*16,y-dy,p.x-tail,y], i===0?'#e8ffffa8':'#e8ffff62',1.3);
      }
    }
    if(run.fever>0){
      ctx.save();ctx.translate(p.x,p.y);
      const length=86+speed*62;
      for(let i=0;i<4;i++){
        const yy=4.8*i-7;
        ctx.beginPath();ctx.moveTo(-10,yy);ctx.quadraticCurveTo(-length*.47,yy-7,-length-i*2,yy+Math.sin(t*4+i)*4);
        ctx.strokeStyle=['#fff5bce8','#ffcf6ec9','#ff9d65a3','#e6fff0b5'][i];ctx.lineWidth=2.2-i*.28;ctx.stroke();
      }
      ctx.restore();
    }
    ctx.save();
    const ahead=project(run.x+1,run.y+(run.onWater?wave.slope:run.vy/run.vx));
    const tilt=clamp(Math.atan2(ahead.y-p.y,ahead.x-p.x)*.58,-.6,.7);
    ctx.translate(p.x,p.y+(mode==='intro'&&!reduced?Math.sin(t*2.1)*1.1:0));ctx.rotate(tilt);
    const age=feedback.clock-feedback.springAt;
    if(!reduced&&age>=0&&age<.12){
      const f=1-age/.12,back=2.70158*f*f*f-1.70158*f*f;
      const launching=feedback.springKind==='launch';ctx.scale(1+(launching?.20:-.20)*back,1+(launching?-.15:.20)*back);
    }
    if(loaded(sprite)){
      // R3: 1.45× (about 46 px across, was 32) so squash, flash and the face read on a phone.
      // The 5 px lift keeps the larger belly resting on the water instead of sinking into it.
      const sh=src[3]-src[1],sw=src[2]-src[0],scale=.47;
      // Use the original 192 px cells. A small common anchor keeps the beak steady through the flap.
      const sheet=!reduced&&feedback.springKind==='launch'&&age<.034?whiteSheet(sprite):sprite;
      ctx.drawImage(sheet,frame*192+src[0],src[1],sw,sh,(src[0]-104)*scale,(src[1]-88)*scale-5,sw*scale,sh*scale);
    }else{
      ctx.fillStyle='#784731';ctx.beginPath();ctx.ellipse(0,0,13,9,-.2,0,tau);ctx.fill();
      dot(ctx,8,-4,6,'#b57a4a');dot(ctx,10,-5.5,1.5,'#172a2a');
      line(ctx,[13,-4,17,-3,13,-1],'#ffc458',2);line(ctx,[-8,-1,-18,-13,-13,2],'#633a30',3);
    }
    ctx.restore();
    if(!reduced&&feedback.springKind==='launch'&&age>=0&&age<.3){
      // The perfect lands on the bird: a gold ring bursts out of it.
      const u=age/.3,r=22+u*62;
      ctx.beginPath();ctx.arc(p.x,p.y-4,r,0,tau);ctx.strokeStyle='rgba(255,214,102,'+(1-u)*.95+')';ctx.lineWidth=4*(1-u)+1;ctx.stroke();
      ctx.beginPath();ctx.arc(p.x,p.y-4,r*.72,0,tau);ctx.strokeStyle='rgba(255,255,236,'+(1-u)*.7+')';ctx.lineWidth=2;ctx.stroke();
    }
  }
  function storm(ctx,run,w,h,t,reduced,deathAge){
    const level=clamp((10-run.rainGap)/10,0,1);
    const swallow=run.ended?clamp(deathAge/.4,0,1):0;
    const reach=w*(.078+.392*level+.53*swallow);
    const front=ctx.createLinearGradient(0,0,Math.max(1,reach),0);
    front.addColorStop(0,'rgba(27,49,71,'+(.64+.25*level)+')');
    front.addColorStop(.62,'rgba(50,79,94,'+(.44+.27*level)+')');front.addColorStop(1,'rgba(66,96,101,0)');
    ctx.fillStyle=front;ctx.fillRect(0,0,reach,h);
    ctx.beginPath();
    const count=Math.round(12+level*(reduced?12:50)+swallow*18);
    for(let i=0;i<count;i++){
      const y=wrap(i*71+t*(reduced?0:160+i%4*20),h+36)-18;
      const px=wrap(i*47.31+y*.07,reach)-4, len=6+i%4*3;
      ctx.moveTo(px,y);ctx.lineTo(px-3-len*.24,y+len);
    }
    ctx.strokeStyle='rgba(221,240,235,'+(.2+level*.25)+')';ctx.lineWidth=1.2;ctx.stroke();
  }

  // One full-screen wash per frame: tailwind warmth and the rain's gray are merged into a single fill
  // (R2 painted a day tint, a rain gray and a fever warmth as up to three separate full-screen layers).
  function wash(ctx,run,w,h,deathAge){
    // R4: the gray starts at a 6 s gap (the rain band itself shows from 10 s), so a pilot held at the 7 s cap keeps
    // a clear picture; the tailwind's warmth is the composited CSS layer (#game.fever::after), not a canvas fill.
    const level=clamp((6-run.rainGap)/6,0,1),swallow=run.ended?clamp(deathAge/.4,0,1):0;
    const ag=Math.min(.95,.55*level+.21*swallow);
    if(ag<.004)return;
    ctx.fillStyle='rgba(46,62,80,'+ag.toFixed(3)+')';ctx.fillRect(0,0,w,h);
  }
  function wind(ctx,run,w,h,t,reduced){
    const gust=run.time>=60&&Math.sin(run.time*.34)>.84;
    const pace=clamp((run.vx-600)/480,0,1);
    if(!pace&&!run.fever&&!gust||reduced)return;
    // R4: the breathing gold frame is CSS (#game.fever::after, composited); the speed lines are two strokes, not twelve.
    const fever=run.fever>0;
    for(let pass=0;pass<2;pass++){
      ctx.beginPath();
      for(let i=0;i<(fever?12:gust?8:6);i++){
        if((i%3===0)!==(pass===0))continue;
        const x=w-wrap(run.x*.42+i*99,w+125), y=h*(.15+wrap(i*.143+.05, .8)), len=18+pace*40+(i%3)*7;
        ctx.moveTo(x,y);ctx.lineTo(x+len,y-len*.075);
      }
      ctx.lineWidth=pass?1.25:2;ctx.strokeStyle=fever?'rgba(255,239,173,.7)':'rgba(222,250,252,'+(.22+.22*pace)+')';ctx.stroke();
    }
  }

  const paths = {
    harbor: '../travel/assets/wipe/harbor_morning.jpg',
    sunset: '../travel/assets/wipe/harbor_sunset.jpg',
    islet: '../games/assets/stack/lm_islet.webp',
    lighthouse: '../games/assets/stack/lm_lighthouse.webp',
    glide: '../games/pounce/assets/kite_glide.webp',
    pounce: '../games/pounce/assets/kite_pounce.webp',
    face: '../games/pounce/assets/kite_hurt.webp',
    cheer: '../games/pounce/assets/kite_face_cheer.webp',
    fish: '../photo/assets/fish_small_v2.webp'
  };

  function caption(ctx, label, x, y, color = '#fff4ca', align = 'center') {
    ctx.font = 'bold 14px system-ui,sans-serif';
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3.6;
    ctx.strokeStyle = '#233e42';
    ctx.strokeText(label,x,y);
    ctx.fillStyle = color;
    ctx.fillText(label,x,y);
  }

  function waveCue(ctx,run,project,camera,edge,time,reduced) {
    const here=run.wave(run.x);
    const wave=run.x<=here.valleyX?here:run.wave(here.end+.01);
    const at=project(wave.valleyX,run.wave(wave.valleyX).y);
    const striking=run.strikingDrum;
    if(run.result||wave.index>=run.course.waves.length||(striking&&wave.index>striking.wave)){
      return {...at,visible:false,armed:false};
    }
    const key=run.course.keyWaves ? run.course.keyWaves.includes(wave.index) : wave.kick>0;
    const color=key?'#ff8c63':'#f2c557';
    const showSlope=key||run.course.id===1&&here.index<2;
    if(showSlope) {
      const samples=edge.filter(p=>p.world>=wave.start&&p.world<=wave.valleyX);
      if(samples.length>1) {
        ctx.beginPath();
        ctx.moveTo(samples[0].x,samples[0].y);
        for(const p of samples) ctx.lineTo(p.x,p.y);
        ctx.strokeStyle=color;
        ctx.lineWidth=6;
        ctx.stroke();
        ctx.strokeStyle='#fff4ce';
        ctx.lineWidth=1.8;
        ctx.stroke();
      }
    }
    const visible=at.x>2&&at.x<camera.w-4&&at.y>0&&at.y<camera.h;
    if(visible) {
      const pulse=reduced?0:.5+.5*Math.sin(time*4.4);
      ctx.save();
      ctx.translate(at.x,at.y);
      ctx.beginPath();ctx.ellipse(0,1,13+pulse*2,4.5,0,0,tau);
      ctx.fillStyle='#28646a';ctx.fill();ctx.lineWidth=2;ctx.strokeStyle=color;ctx.stroke();
      ctx.beginPath();ctx.moveTo(0,-17);ctx.lineTo(5,-10);ctx.lineTo(0,-3);ctx.lineTo(-5,-10);ctx.closePath();
      ctx.fillStyle='#fff4af';ctx.fill();ctx.strokeStyle='#925832';ctx.lineWidth=1.4;ctx.stroke();
      if(showSlope && at.x>70 && at.x<camera.w-24) caption(ctx,key?'起跳':'放手',0,21);
      ctx.restore();
    }
    return {...at,visible,armed:run.armed===wave.index};
  }

  function ellipse(ctx,x,y,rx,ry,fill,stroke,width=1) {
    ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,tau);
    if(fill){ctx.fillStyle=fill;ctx.fill()}
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()}
  }

  // Geometric hit areas can be much taller than their screen width on a portrait phone.
  // Paint their outer edge at the actual projected extents and the named object at its center.
  function objectiveRing(ctx,target,color,time) {
    const {x,y,rx,ry}=target;
    ctx.save();
    ctx.translate(x,y);
    ellipse(ctx,0,0,rx,ry,'rgba(255,239,155,.07)','rgba(40,75,72,.36)',3);
    ctx.setLineDash([5,6]);ctx.lineDashOffset=-time*12;
    ellipse(ctx,0,0,rx,ry,null,color,1.7);
    ctx.restore();
  }

  function flag(ctx,target,surfaceY,time) {
    const {x,y,rx,ry}=target;
    const mastX=x+Math.max(10,rx*.58),base=y+Math.max(29,ry*.8);
    // The pole sits on a Zhengbin roof ridge. Its little quay recedes with the flag.
    const roof=['#cf7663','#c18e65','#63a6a0'][(target.section||0)%3];
    ctx.save();ctx.translate(mastX,base);
    ctx.fillStyle=roof;ctx.fillRect(-27,6,53,20);
    ctx.fillStyle='#6e5048';ctx.beginPath();ctx.moveTo(-33,9);ctx.lineTo(-5,-3);ctx.lineTo(31,5);ctx.lineTo(31,9);ctx.closePath();ctx.fill();
    line(ctx,[-33,8,-5,-3,31,5],'#fff0c0',2);
    for(const wx of [-20,-7,7]){ctx.fillStyle='#485d62';ctx.fillRect(wx,13,7,8);ctx.fillStyle='#f9d89b';ctx.fillRect(wx+1,13,2,6);}
    ctx.fillStyle='#586867';ctx.fillRect(-32,26,66,3);ctx.restore();
    line(ctx,[mastX,base,mastX,y-ry*.55],'#544637',4);
    line(ctx,[mastX-1,base,mastX-1,y-ry*.55],'#e4bc88',1.3);
    dot(ctx,mastX,y-ry*.55,3,'#ffdf95');
    const lift=Math.sin(time*5)*2;
    ctx.beginPath();ctx.moveTo(mastX,y-ry*.45);
    ctx.bezierCurveTo(x+3,y-8,x-rx*.3,y-ry*.62+lift,x-rx*.85,y-ry*.3+lift);
    ctx.lineTo(x-rx*.50,y+lift);ctx.lineTo(x-rx*.86,y+ry*.23+lift);
    ctx.bezierCurveTo(x-rx*.26,y+ry*.05,x+2,y+ry*.34,mastX,y+ry*.15);ctx.closePath();
    ctx.fillStyle=['#b53f36','#c08836','#287f81'][(target.section||0)%3];ctx.fill();ctx.strokeStyle='#ffdf9f';ctx.lineWidth=2;ctx.stroke();
    line(ctx,[x-5,y-4+lift,x,y+lift,x+6,y-5+lift],'#ffdd8c',2);
  }

  function fish(ctx,target,art,time) {
    const {x,y}=target;
    ctx.save();ctx.translate(x,y);
    ctx.rotate(-.1+Math.sin(time*4+target.wave)*.05);
    // Light bellies disappear against the painted harbor windows. A local blue-green
    // halo and a short broken wake keep each flying fish distinct from the fishing boats.
    const halo=ctx.createRadialGradient(0,0,7,0,0,29);
    halo.addColorStop(0,'rgba(16,87,93,.80)');
    halo.addColorStop(.67,'rgba(28,106,109,.55)');
    halo.addColorStop(1,'rgba(35,115,116,0)');
    ellipse(ctx,0,0,29,24,halo,null);
    line(ctx,[-30,5,-24,4],'#fff2c9',1.8);
    line(ctx,[-34,9,-27,8],'#b9f2e6',1.4);
    if(loaded(art.fish))ctx.drawImage(art.fish,-23,-14,46,28);
    else{
      ellipse(ctx,0,0,12,6,'#d0debc','#294e55',1.5);
      line(ctx,[-9,0,-18,-7,-17,6,-9,0],'#6aacab',3);
    }
    dot(ctx,15,-13,2.5,'#fff3bf');
    line(ctx,[15,-18,15,-9],'#fff2bd',1.5);
    // The transparent pectoral fin is a visible wing on the existing local fish sprite.
    ctx.beginPath();ctx.moveTo(-1,0);ctx.quadraticCurveTo(-15,-22,-23,-21);
    ctx.quadraticCurveTo(-21,-7,-6,2);ctx.closePath();
    ctx.fillStyle='rgba(188,241,227,.86)';ctx.fill();ctx.strokeStyle='#376f7a';ctx.lineWidth=1.4;ctx.stroke();
    line(ctx,[-19,-17,-10,-6,-3,0],'#fbffed',1);
    ctx.restore();
  }

  function school(ctx,tail,head,art,time) {
    const headRX=tail.rx*head.scale,headRY=tail.ry*head.scale;
    const tailRX=tail.rx*tail.scale,tailRY=tail.ry*tail.scale;
    // The halo joins the two real contact centres. Each end retains its own
    // perspective as the fish approach and the connecting swim lane opens.
    ctx.save();ctx.beginPath();ctx.moveTo(head.x,head.y-headRY);ctx.lineTo(tail.x,tail.y-tailRY);
    ctx.bezierCurveTo(tail.x+1.33*tailRX,tail.y-tailRY,tail.x+1.33*tailRX,tail.y+tailRY,tail.x,tail.y+tailRY);
    ctx.lineTo(head.x,head.y+headRY);
    ctx.bezierCurveTo(head.x-1.33*headRX,head.y+headRY,head.x-1.33*headRX,head.y-headRY,head.x,head.y-headRY);
    ctx.closePath();ctx.fillStyle='rgba(255,239,155,.07)';ctx.fill();
    ctx.lineWidth=2.4;ctx.strokeStyle='rgba(40,75,72,.36)';ctx.stroke();
    ctx.setLineDash([5,6]);ctx.lineDashOffset=-time*12;
    ctx.lineWidth=1.6;ctx.strokeStyle='#fff2b8';ctx.stroke();ctx.restore();
    for(const [point,size] of [[tail,.76],[head,.90]]) {
      ctx.save();ctx.translate(point.x,point.y);
      ctx.scale(point.scale*size,point.scale*size);
      fish(ctx,{x:0,y:0,wave:tail.wave},art,time);
      ctx.restore();
    }
  }

  function gate(ctx,target,waterY,race,time) {
    // Racing crosses the gate's front post. In the harbour lesson the lantern
    // itself is the contact, so seat it at the authored target centre.
    const x=race?target.x:target.x-25;
    const y=race?waterY+2:target.y+77;
    const top=y-90,other=x+51,sway=Math.sin(time*3)*1.5;
    // Harbor pennants mark a finish line that accepts any passing altitude.
    ctx.save();
    ctx.setLineDash([5,7]);line(ctx,[x,top-86,x,top],'#ffe59b',1.8);ctx.setLineDash([]);
    for(const [px,py] of [[other,y-16],[x,y]]) {
      line(ctx,[px,py,px,py-90],'#564737',5);
      line(ctx,[px-1,py,px-1,py-90],'#e7c786',1.5);
      dot(ctx,px,py-91,3.5,'#fce5a8');
      ellipse(ctx,px,py,7,3,'#407d77','#fff1c9',1.3);
    }
    line(ctx,[x,top+3,x+23,top+3,other,top-13],'#5b5345',3.3);
    line(ctx,[x,top+3,x+23,top+3,other,top-13],'#f3da9b',1.6);
    for(let i=0;i<5;i++){
      const t=i/5,px=x+51*t,py=top+3-16*t*t;
      ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(px+9,py-1);ctx.lineTo(px+4+sway,py+15);ctx.closePath();
      ctx.fillStyle=i%2?'#fff3c2':race?'#287b81':'#bb4b38';ctx.fill();
      ctx.strokeStyle='rgba(75,57,45,.72)';ctx.lineWidth=.8;ctx.stroke();
    }
    if(race)caption(ctx,'港門',x+23,top-21);
    else {
      const lanternX=x+25, lanternY=top+13;
      line(ctx,[lanternX,top+1,lanternX,lanternY-8],'#695543',2.2);
      ellipse(ctx,lanternX,lanternY,8,9,'#ffc35b','#795638',1.8);
      dot(ctx,lanternX-2,lanternY-2,3,'#fff4c6');
    }
    ctx.restore();
  }

  function cloudLobe(ctx,x,y,size,top,bottom) {
    const g=ctx.createLinearGradient(0,y-size,0,y+size);
    g.addColorStop(0,top);g.addColorStop(1,bottom);
    ellipse(ctx,x,y,size,size*.78,g,null);
  }

  // One persistent thunderhead and one lacquered drum. The two braided arms
  // extend to the drum's projected strike line when it comes within reach.
  const kingPaint = new Map();
  function kingBody(damage) {
    if(kingPaint.has(damage))return kingPaint.get(damage);
    const art=document.createElement('canvas');
    art.width=640;art.height=360;
    const g=art.getContext('2d');
    g.scale(2,2);g.translate(160,89);g.lineJoin=g.lineCap='round';
    const cloud=g.createLinearGradient(0,-66,15,70);
    cloud.addColorStop(0,'#b7a8c6');cloud.addColorStop(.36,'#716784');cloud.addColorStop(.8,'#414965');cloud.addColorStop(1,'#303c53');
    g.beginPath();g.moveTo(-126,27);
    g.bezierCurveTo(-168,20,-153,-19,-125,-18);g.bezierCurveTo(-128,-50,-96,-61,-79,-44);
    g.bezierCurveTo(-69,-79,-32,-77,-16,-61);g.bezierCurveTo(6,-87,46,-77,55,-55);
    g.bezierCurveTo(83,-77,112,-56,109,-36);g.bezierCurveTo(134,-44,151,-29,143,-11);
    g.bezierCurveTo(174,3,148,39,128,31);g.bezierCurveTo(123,59,94,66,72,55);
    g.bezierCurveTo(52,79,15,75,0,61);g.bezierCurveTo(-29,81,-60,74,-66,59);
    g.bezierCurveTo(-93,70,-117,54,-118,44);g.bezierCurveTo(-142,50,-148,35,-126,27);g.closePath();
    g.fillStyle=cloud;g.fill();g.strokeStyle='#34364f';g.lineWidth=4;g.stroke();
    // Render sunlit banks and dark folds into the stamp once per damage phase.
    for(const [cx,cy,r] of [[-107,2,25],[-75,-14,28],[-37,-35,31],[8,-39,27],[50,-25,27],[90,-12,28],[116,12,21]]){
      g.beginPath();g.arc(cx,cy,r,Math.PI*1.12,Math.PI*1.88);
      g.lineWidth=3.2;g.strokeStyle='rgba(239,217,216,.45)';g.stroke();
    }
    for(const side of [-1,1]){
      g.save();g.scale(side,1);
      g.beginPath();g.moveTo(68,34);g.bezierCurveTo(115,48,130,14,106,10);g.bezierCurveTo(87,7,85,29,100,27);
      g.strokeStyle='#41425e';g.lineWidth=11;g.stroke();g.strokeStyle='#9e93ac';g.lineWidth=3.2;g.stroke();
      g.beginPath();g.moveTo(16,-3);g.quadraticCurveTo(38,6,67,-11);g.quadraticCurveTo(44,22,23,12);g.closePath();
      g.fillStyle=damage===2?'#fff3a1':'#f5d179';g.fill();g.lineWidth=3;g.strokeStyle='#373747';g.stroke();
      ellipse(g,39,7,3.1,5,'#403547',null);
      line(g,[14,-7,33,-5,55,-13,67,-12],'#393449',7);
      line(g,[16,-10,32,-9,55,-17],'#d3a888',2.5);
      g.restore();
    }
    g.beginPath();g.moveTo(-23,37);g.quadraticCurveTo(-4,25,5,30);g.quadraticCurveTo(14,25,27,34);
    g.strokeStyle='#303247';g.lineWidth=5;g.stroke();
    // A weathered three-prong crown identifies the same king across all three attacks.
    g.beginPath();g.moveTo(-30,-58);g.lineTo(-43,-83);g.lineTo(-18,-71);g.lineTo(-2,-87);
    g.lineTo(12,-69);g.lineTo(34,-83);g.lineTo(25,-56);g.closePath();
    g.fillStyle='#d7a85f';g.fill();g.strokeStyle='#5a4a51';g.lineWidth=2.5;g.stroke();
    line(g,[-26,-60,-3,-58,24,-60],'#fff0ad',2.6);
    if(damage>0){
      const crack=[10,-68,-5,-42,7,-31,-8,-8,4,5,-7,23];
      line(g,crack,'#352f48',8);line(g,crack,'#ffe2a0',3.2);
      line(g,[7,-31,26,-37,39,-51],'#f4c07f',2.5);
    }
    if(damage===2){
      const crater=[-3,-43,9,-31,20,-30,14,-13,23,-9,12,3,14,15,1,11,-12,22,-10,5,-20,-2,-9,-15,-13,-20,-4,-26];
      g.beginPath();g.moveTo(crater[0],crater[1]);for(let i=2;i<crater.length;i+=2)g.lineTo(crater[i],crater[i+1]);g.closePath();
      g.lineWidth=9;g.strokeStyle='#503447';g.stroke();g.lineWidth=4;g.strokeStyle='#ffd497';g.stroke();
      g.globalCompositeOperation='destination-out';g.fill();g.globalCompositeOperation='source-over';
      line(g,[-10,12,-22,30,-19,40,-37,58],'#ffd497',2.6);
    }
    kingPaint.set(damage,art);return art;
  }

  function kingFrame(run,c,t,bursts,clock,reduced) {
    const latest=bursts.at(-1), age=latest?Math.max(0,clock-latest.time):Infinity;
    const recoil=reduced?0:age<.48?(1-age/.48)*Math.sin(age*18)*9:0;
    return {x:c.w*.60+(reduced?0:Math.sin(t*.82)*c.w*.021),
      y:c.h*.278+(reduced?0:Math.sin(t*1.5)*5)-recoil,
      width:c.w*.72,damage:Math.min(2,run.hits),scatter:run.hits>=3?clamp(age/.8,0,1):0};
  }
  function drawKingBody(ctx,k,reduced) {
    const paint=kingBody(k.damage), width=k.width, height=width*paint.height/paint.width;
    if(!k.scatter){
      ctx.drawImage(paint,k.x-width/2,k.y-height/2,width,height);
      return;
    }
    for(let part=0;part<3;part++){
      const a=part*paint.width/3,b=(part+1)*paint.width/3;
      const side=part-1,u=k.scatter,anchor=(side*width)/3;
      ctx.save();ctx.translate(k.x+anchor+side*u*(reduced?8:width*.51),k.y-u*(reduced?4:21+Math.abs(side)*19));
      if(!reduced)ctx.rotate(side*u*.4);
      ctx.globalAlpha=Math.max(0,1-u*u);
      ctx.drawImage(paint,a,0,b-a,paint.height,-width/6,-height/2,width/3+.15,height);
      ctx.restore();
    }
  }
  function kingArm(ctx,king,faceX,faceY,side,time) {
    const startX=king.x+side*king.width*.31,startY=king.y+king.width*.12;
    const endX=faceX+side*11,endY=faceY+12;
    const bow=(Math.abs(endY-startY)*.18+7)*side;
    ctx.beginPath();ctx.moveTo(startX,startY);
    ctx.bezierCurveTo(startX+bow,startY+12, endX+bow, endY-32, endX,endY);
    ctx.lineCap='round';
    ctx.strokeStyle='#464760';ctx.lineWidth=13;ctx.stroke();
    ctx.strokeStyle='#94839b';ctx.lineWidth=6;ctx.stroke();
    ctx.setLineDash([5,10]);ctx.lineDashOffset=-time*15;
    ctx.strokeStyle='#d7b176';ctx.lineWidth=3;ctx.stroke();ctx.setLineDash([]);
  }

  function drumSkin(ctx,target,hits,open) {
    const halfFace=target.rx;
    ctx.save();ctx.translate(target.x,target.faceY);ctx.transform(1,-target.tilt,0,1,0,0);
    const deep=clamp(halfFace*.47,8,22),skin=clamp(halfFace*.18,4.5,9);
    ctx.beginPath();ctx.moveTo(-halfFace,0);ctx.lineTo(-halfFace*.88,deep*.70);
    ctx.quadraticCurveTo(0,deep*1.5,halfFace*.88,deep*.7);ctx.lineTo(halfFace,0);ctx.closePath();
    ctx.fillStyle='#9c5139';ctx.fill();ctx.strokeStyle='#433242';ctx.lineWidth=2.3;ctx.stroke();
    for(let i=-3;i<3;i++)line(ctx,[i*halfFace/3,3,(i+.45)*halfFace/3,deep*.81,(i+.9)*halfFace/3,3],'#f4c481',1.7);
    ellipse(ctx,0,0,halfFace,skin,open?'#fff09e':'#d8b787','#693f3a',2.8);
    ellipse(ctx,0,-.5,halfFace*.84,skin*.66,null,open?'#d67d39':'#9c7047',1.3);
    if(hits>=1)line(ctx,[-halfFace*.44,-skin*.64,-3,-2,-7,1,halfFace*.12,skin*.7],'#523846',2);
    if(hits>=2)ellipse(ctx,halfFace*.16,0,halfFace*.15,skin*.65,'#413c55','#f8cd87',1.5);
    ctx.restore();
  }

  function diveSign(ctx,x,y,held) {
    ctx.save();ctx.translate(x,y);
    ctx.beginPath();ctx.roundRect(-16,-13,32,24,9);ctx.fillStyle='#164f65';ctx.fill();ctx.lineWidth=2;ctx.strokeStyle='#eaf8cf';ctx.stroke();
    ctx.beginPath();ctx.moveTo(-3.5,-9);ctx.lineTo(3.5,-9);ctx.lineTo(3.5,0);ctx.lineTo(9,0);ctx.lineTo(0,8);ctx.lineTo(-9,0);ctx.lineTo(-3.5,0);ctx.closePath();
    ctx.fillStyle='#78f1e2';ctx.fill();ctx.restore();
    caption(ctx,held?'俯衝':'按住俯衝',x,y-25,'#fff6da');
  }

  // Perspective foreshortens only the distant approach. As the bird reaches
  // a target, that object's near rendering is the exact collision projection.
  function approaching(p,c) {
    const knee=c.w*.73;
    if(p.x<=knee)return {x:p.x,y:p.y,scale:1};
    const delta=p.x-knee, near=Math.exp(-delta/(c.w*.45));
    const span=c.w*.19;
    return {x:knee+span*(1-Math.exp(-delta/span)),y:c.h*.47+near*(p.y+delta*c.tilt-c.h*.47),scale:.46+.54*near};
  }

  function impact(ctx,fx,clock,project,reduced) {
    const age=clock-fx.time,life=fx.final?.86:.48;
    if(age<0||age>=life)return;
    const u=age/life,p=project(fx.x,fx.y);
    const x=fx.screenX+(p.x-fx.screenX)*.43,y=fx.screenY+(p.y-fx.screenY)*.6;
    ctx.save();ctx.translate(x,y);ctx.globalAlpha=Math.min(1,(1-u)*2);
    if(fx.final&&!reduced) {
      for(let i=0;i<6;i++) {
        const dx=(i-2.5)*(12+u*23),dy=15+Math.sin(i*1.8)*13-u*24;
        cloudLobe(ctx,dx,dy,(1-u)*11+2,'#96869f','#595268');
      }
    }
    ellipse(ctx,0,0,15+u*(reduced?10:52),7+u*(reduced?6:26),null,'#ffe39c',3*(1-u)+1);
    for(let i=0;i<(reduced?3:8);i++) {
      const a=i*tau/8-.4,r=12+u*33,dx=Math.cos(a),dy=Math.sin(a);
      line(ctx,[dx*r,dy*r*.68,dx*(r+10),dy*(r+10)*.68],'#fff5d5',2.4);
    }
    // Only the final impact splits the instrument. Earlier strikes leave their scar.
    if(fx.final)for(const sign of [-1,1]) {
      ctx.save();ctx.translate(sign*(5+u*(reduced?5:25)),u*7);
      ctx.rotate(sign*u*.72);
      ctx.beginPath();ctx.moveTo(0,-5);ctx.quadraticCurveTo(sign*26,-7,sign*22,3);ctx.quadraticCurveTo(sign*16,12,0,8);
      ctx.lineTo(sign*5,4);ctx.lineTo(-sign,1);ctx.lineTo(sign*4,-1);ctx.closePath();
      ctx.fillStyle='#efcb91';ctx.fill();ctx.strokeStyle='#8e5440';ctx.lineWidth=2;ctx.stroke();ctx.restore();
    }
    ctx.restore();
  }

  class LevelScene {
    constructor(canvas) {
      this.canvas=canvas;
      this.ctx=canvas.getContext('2d',{alpha:false});
      this.art={};
      for(const [name,path] of Object.entries(paths)){
        const img=new Image();this.art[name]=img;img.src=path;
      }
      this.feedback=new SurfFeedback();
      this.reset();
      const rect=canvas.getBoundingClientRect();
      this.resize(rect.width||390,rect.height||844,window.devicePixelRatio||1);
    }
    resize(w,h,dpr=1) {
      this.w=Math.max(1,w);this.h=Math.max(1,h);this.dpr=clamp(dpr,.5,2);
      const width=Math.round(this.w*this.dpr),height=Math.round(this.h*this.dpr);
      if(this.canvas.width!==width)this.canvas.width=width;
      if(this.canvas.height!==height)this.canvas.height=height;
    }
    reset() {
      this.feedback.reset();
      this.clock=null;this.bursts=[];this.marks=[];this.view={};this.hitCount=0;
    }
    unlock(){this.feedback.unlock()}
    quiet(){this.feedback.quiet()}
    setSound(enabled){this.feedback.setSound(enabled)}
    setReduced(enabled){this.feedback.setReduced(enabled)}
    event(e,run) {
      if(!e)return;
      const f=this.feedback;
      if(e.type==='end'&&run.result?.win){
        if(run.course.kind!=='boss')f.play('milestone');
        return;
      }
      if(e.type==='perfect')this.marks.push({x:e.x??run.x,t:f.clock});
      if(e.type==='drum') {
        this.hitCount++;
        const target=run.targets.find(item=>item.id===e.targetId);
        const faceY=e.y-(target?.ry||0)*.35;
        const p=this.projection?this.projection(e.x,faceY):{x:this.w*.35,y:this.h*.54};
        this.bursts.push({x:e.x,y:faceY,screenX:p.x,screenY:p.y,time:f.clock,final:this.hitCount>=3});
      }
      f.event(e,run);
    }
    draw(run,clock,{playing=true,reduced=this.feedback.reduced}={}) {
      if(!run)return;
      const ctx=this.ctx,w=this.w,h=this.h,f=this.feedback;
      if(this.clock!==null)f.tick(clamp(clock-this.clock,0,.10));
      this.clock=clock;
      const c=run.viewGeometry(w,h);
      const project=(x,y)=>({x:c.ax+(x-run.x)*c.sx,y:c.base+y*c.sy-(x-run.x)*c.sx*c.tilt});
      this.projection=project;
      const t=reduced?0:clock;
      this.marks=this.marks.filter(m=>f.clock-m.t<4);
      this.bursts=this.bursts.filter(e=>f.clock-e.time<.9);
      Object.assign(c,{marks:this.marks,now:f.clock,lite:this.dpr<=1,flash:-1});
      ctx.setTransform(this.dpr,0,0,this.dpr,0,0);
      ctx.save();ctx.lineJoin=ctx.lineCap='round';
      const shake=f.shake();ctx.translate(shake.x,shake.y);
      const edge=surface(run,c,project);
      morning(ctx,this.art,w,h,run,t,c);
      ocean(ctx,run,t,c,project,reduced,edge);
      if(run.course.kind==='race'){wash(ctx,run,w,h,0);storm(ctx,run,w,h,t,reduced,0)}
      if(playing)wind(ctx,run,w,h,t,reduced);
      const valley=waveCue(ctx,run,project,c,edge,t,reduced);
      const bird=project(run.x,run.y);
      Object.assign(bird,{held:run.held,onWater:run.onWater,waterY:project(run.x,run.wave(run.x).y).y});
      if(!run.result&&run.armed>=0&&bird.onWater){
        const r=reduced?20:20+1.6*Math.sin(t*19);
        ellipse(ctx,bird.x-1,bird.y+1,r,r*.77,'rgba(255,224,141,.20)','#ffe698',2.4);
        line(ctx,[bird.x+13,bird.y-17,bird.x+20,bird.y-24,bird.x+26,bird.y-24],'#fff4bf',2.1);
      }
      const targets=[];
      const king=run.course.kind==='boss'?kingFrame(run,c,t,this.bursts,f.clock,reduced):null;
      const target=!run.result && run.targets.find(item=>item.active && item.phase!=='reserve' && item.x>=run.x-item.rx*1.7);
      let boss=null,dive=null,drum=null;
      if(target) {
        const p=project(target.x,target.y),near=approaching(p,c);
        const head=target.schoolSpan ? approaching(project(target.x-target.schoolSpan,target.y),c) : null;
        const q={...near,id:target.id,kind:target.kind,phase:target.phase,wave:target.wave,section:target.section,
          rx:Math.max(3,target.rx*c.sx),ry:Math.max(3,target.ry*c.sy)};
        q.visible=q.x+q.rx>0&&q.y+q.ry>0&&q.y-q.ry<h;
        targets.push(q);
        if(q.kind==='drum') {
          boss=q;
          const surface=project(target.x,target.y-target.ry*.35);
          // Bring the single drum down from the king's hands, then use world
          // coordinates all the way across the bird's playable lane.
          const advance=clamp((p.x-c.w*.73)/(c.w*.57),0,1);
          const atRestX=king.x+king.width*.12,atRestY=king.y+king.width*.31;
          const slide=advance*advance*(3-2*advance);
          const faceX=(1-slide)*near.x+slide*atRestX, faceY=(1-slide)*approaching(surface,c).y+slide*atRestY;
          const size=(1-slide)*q.rx*near.scale+slide*king.width*.13;
          drum={x:faceX,faceY,rx:size,tilt:(1-slide)*c.tilt};
          const lastStrike=this.bursts.at(-1);
          if(lastStrike) {
            const recoil=clamp((f.clock-lastStrike.time)/.45,0,1),eased=recoil*recoil*(3-2*recoil);
            drum.x=lastStrike.screenX+(drum.x-lastStrike.screenX)*eased;
            drum.faceY=lastStrike.screenY+(drum.faceY-lastStrike.screenY)*eased;
          }
          q.x=drum.x;q.y=drum.faceY+q.ry*.35;q.faceY=drum.faceY;q.tilt=drum.tilt;
        }
        if(q.kind==='fish'||q.kind==='drum') {
          const canDive=q.kind==='drum' ? target.section>0 && run.lastLaunchWave===target.wave : target.low;
          const mid=head ? project(target.x-target.schoolSpan/2,target.y) : p;
          const dx=mid.x-bird.x,above=bird.y<(drum?drum.faceY:mid.y)+6;
          q.diveCue=Boolean(canDive && !run.onWater && run.flightFromLaunch && above &&
            dx>=-q.rx && dx<=Math.max(52,c.sx*run.vx*.82+q.rx*.45) && (q.phase==='open'||q.phase==='warning'));
          if(q.diveCue)dive=head ? {...q,x:(q.x+head.x)/2,y:(q.y+head.y)/2} : q;
        }
        if(head)school(ctx,q,head,this.art,t);
        if(q.visible && !king && !head) {
          // Translate into local coordinates so the entire flagstaff, quay,
          // school or port gate follows the same perspective as its target.
          ctx.save();ctx.translate(q.x,q.y);ctx.scale(near.scale,near.scale);
          const local={...q,x:0,y:0};
          let water=(approaching(project(target.x,run.wave(target.x).y),c).y-q.y)/near.scale;
          if(q.kind==='flag'){objectiveRing(ctx,local,'#ffdfa4',t);flag(ctx,local,water,t)}
          if(q.kind==='fish'){objectiveRing(ctx,local,'#fff2b8',t);fish(ctx,local,this.art,t)}
          if(q.kind==='gate')gate(ctx,local,water,run.course.kind==='race',t);
          ctx.restore();
        }
      }
      if(king) {
        if(!run.result?.win) {
          // Keep the very same drum in hand even during recovery or timeout.
          drum??={x:king.x+king.width*.12,faceY:king.y+king.width*.31,rx:king.width*.13,tilt:0};
          for(const side of [-1,1])kingArm(ctx,king,drum.x+side*drum.rx*.55,drum.faceY,side,t);
        }
        drawKingBody(ctx,king,reduced);
        if(!run.result?.win)drumSkin(ctx,drum,run.hits,boss?.phase==='open');
      }
      if(dive) {
        const y=clamp((dive.faceY??dive.y)-dive.ry-21,Math.min(h*.28,115),h-64);
        diveSign(ctx,clamp(dive.x,44,w-44),y,run.held);
      }
      kite(ctx,run,this.art,project,t,run.held,reduced,playing?'play':'intro',f);
      for(const hit of this.bursts)impact(ctx,hit,f.clock,project,reduced);
      f.draw(ctx,project,{width:w,height:h,bird,goalArt:this.art,floor:h-62,reserveTop:Math.min(h*.24,105)});
      const worldDelta=10/c.sx;
      const onWave=x=>project(x,run.wave(x).y);
      const waveLeft=onWave(run.x-worldDelta),waveRight=onWave(run.x+worldDelta);
      this.view={bird,valley,targets,boss,waveLeft,waveRight,downhill:waveRight.y>waveLeft.y,width:w,height:h};
      ctx.restore();
    }
  }
  window.LevelScene=LevelScene;
})();
