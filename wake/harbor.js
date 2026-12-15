/* Keelung fishing harbour, drawn in CSS pixels. The same curves drive touch and paint. */
(() => {
  'use strict';

  const PI = Math.PI, TAU = PI * 2;
  const ink = '#143a40', warm = '#fff1c2', chalk = '#fff9de';
  const mix = (a, b, u) => a + (b - a) * u;
  const clip = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const smooth = x => { const u = clip(x); return u * u * (3 - 2 * u); };
  const unit = (w, h) => clip(Math.min(w / 390, h / 676), .58, 1.52);
  function poly(c, pts, color) {
    c.beginPath(); c.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.closePath(); c.fillStyle = color; c.fill();
  }
  function line(c, pts, color, width = 1) {
    c.beginPath(); c.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.lineWidth = width; c.strokeStyle = color; c.stroke();
  }
  function oval(c, x, y, rx, ry, color, stroke, weight = 1) {
    c.beginPath(); c.ellipse(x, y, Math.max(.01,rx), Math.max(.01,ry), 0, 0, TAU);
    if (color) { c.fillStyle = color; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = weight; c.stroke(); }
  }
  function rect(c,x,y,w,h,color) { c.fillStyle=color; c.fillRect(x,y,w,h); }
  function rng(seed) {
    return () => { seed = (Math.imul(1664525,seed) + 1013904223) >>> 0; return seed / 4294967296; };
  }
  function crane(c,x,y,k) {
    c.save(); c.translate(x,y); c.scale(k,k);
    const iron='#566d67', shadow='#3f6665', glint='#d4ab7d';
    line(c,[-14,0,-11,-23,2,-24,7,0],shadow,3);
    line(c,[-10,-4,2,-21,-9,-20,4,-5],iron,1.2);
    poly(c,[-13,-22,-12,-31,0,-33,4,-27,3,-21],iron);
    rect(c,-11,-30,4,5,'#e1bb87');
    line(c,[-7,-30,8,-51,36,-69,9,-46,0,-28],shadow,2);
    line(c,[-6,-31,8,-50,35,-69],glint,1);
    line(c,[5,-44,10,-46,9,-50,16,-54,16,-56,23,-60],iron,.8);
    line(c,[34,-67,34,-40],shadow,.7); line(c,[33,-40,33,-37,35,-37],shadow,1.4);
    c.restore();
  }
  function warehouse(c,x,y,k) {
    c.save(); c.translate(x,y); c.scale(k,k);
    // Long fish-market façade, parapet sign, louvres, awnings, concrete quay.
    poly(c,[-95,-41,-71,-58,-1,-56,7,-45,51,-45,61,-37], '#6b7770');
    poly(c,[-75,-54,-4,-52,1,-47,-86,-45], '#d2aa7a');
    rect(c,-91,-40,154,36,'#dfbd8b');
    poly(c,[21,-40,63,-39,63,-4,21,-4], '#ac9075');
    rect(c,-42,-62,52,22,'#c4a380');
    rect(c,-45,-64,57,3,'#f0cf98');
    rect(c,-38,-58,45,13,'#25535a');
    c.fillStyle='#ffe7ae'; c.font='bold 11px "Microsoft JhengHei", sans-serif';c.textAlign='center';c.textBaseline='middle';
    c.fillText('叁 肆 行',-15,-51,41);
    for(let j=0;j<9;j++){
      let z=-87+16*j;
      rect(c,z,-36,11,9,'#4e7773'); rect(c,z+5,-36,1,9,'#c7ae82');
      rect(c,z,-24,11,19,'#42716e');
      for(let l=0;l<4;l++) rect(c,z,-21+4*l,11,.8,'#86a092');
    }
    poly(c,[-96,-26,60,-26,67,-21,-100,-21],'#476e65');
    line(c,[-100,-21,67,-21],'#ecc491',1.8);
    rect(c,-100,-6,181,5,'#a89471'); rect(c,-102,-1,187,4,'#385d5c');
    for(let j=0;j<5;j++)oval(c,-85+j*34,2,2.4,3.2,ink);
    c.restore();
  }
  let cached = null;
  function scenery(c,w,h,scale) {
    const canvas = document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(w*scale)); canvas.height=Math.max(1,Math.round(h*scale));
    const p=canvas.getContext('2d'); p.scale(canvas.width/w,canvas.height/h);
    const rand=rng(341909), horizon=h*.304, k=unit(w,h);
    const sky=p.createLinearGradient(0,0,w*.47,horizon);
    sky.addColorStop(0,'#cda78b');sky.addColorStop(.49,'#f0ba87');sky.addColorStop(1,'#f7d29a');
    rect(p,0,0,w,horizon+8,sky);
    const sunX=w*.695,sunY=horizon-.103*h,sunR=Math.min(w*.101,h*.077);
    oval(p,sunX,sunY,sunR,sunR,'#ffe7a3');
    // Clouds as dry-brush slivers with a translucent, lit lower edge.
    for(let i=0;i<27;i++){
      const x=rand()*w*1.2-w*.1,y=horizon*(.20+rand()*.53),len=w*(.012+rand()*.15);
      poly(p,[x,y,x+len*.4,y-1.6*k,x+len,y-.4*k,x+len*.63,y+1.1*k,x-len*.14,y+1.6*k],'rgba(255,235,180,.37)');
    }
    function mountains(base,amp,tone,phase) {
      const points=[-4,horizon+2,-4,base];
      for(let j=0;j<=80;j++){
        const nx=j/80;
        const bend=(.52*Math.sin(nx*10+phase)+.25*Math.sin(nx*22+phase)+.14*Math.sin(nx*51-phase));
        points.push(nx*w,base+(bend+(rand()-.5)*.11)*amp);
      }
      points.push(w+4,horizon+3); poly(p,points,tone);
    }
    mountains(horizon-h*.062,h*.076,'#b29482',2.7);
    mountains(horizon-h*.043,h*.049,'#889385',.3);
    mountains(horizon-h*.018,h*.032,'#66867c',2.9);
    const quay=horizon-2*k;
    for(let j=0;j<46;j++){
      const x=w*j/46,ww=w*(.012+rand()*.023),hh=(1+rand()*8)*k;
      rect(p,x,quay-hh,ww,hh,['#c0b297','#84988a','#bba68c','#8a9a8c'][j%4]);
      rect(p,x-1,quay-hh,ww+2,1.2*k,'#617f77');
    }
    crane(p,w*.731,quay,k*.62);crane(p,w*.858,quay,k*.84);
    const sk=k*Math.min(1.08,h/(k*715));
    warehouse(p,w*.10,quay,sk*.93);
    rect(p,0,horizon-1,w,3*k,'#69827b');
    const ocean=p.createLinearGradient(0,horizon,w*.15,h);
    ocean.addColorStop(0,'#80b8ad');ocean.addColorStop(.18,'#4b9d9a');ocean.addColorStop(.57,'#247c81');ocean.addColorStop(1,'#11545f');
    rect(p,0,horizon+2*k,w,h-horizon,ocean);
    for(let i=0;i<650;i++){
      const q=rand()**1.6, y=mix(horizon+3*k,h,q);
      const x=rand()*w,l=k*(2+rand()*(8+q*19)),ht=k*(.3+q*.95)*(.5+rand());
      const col=rand()>.46?'rgba(206,225,192,.19)':'rgba(15,86,89,.19)';
      poly(p,[x-l*.6,y+ht,x,y-ht*.4,x+l*.35,y-ht*.5,x+l*.7,y,x+l*.2,y+ht*.45],col);
    }
    // Small tapering slices of reflected sunlight, never competing with the fish.
    for(let i=0;i<190;i++){
      const d=rand()**1.8,y=horizon+3*k+d*h*.38;
      const spread=(.02+.14*d)*w, x=sunX+(rand()+rand()-1)*spread+w*.034*d, len=(1+rand()*13)*(1+d)*k;
      p.globalAlpha=(1-d*.88)*(.12+rand()*.40);
      poly(p,[x-len,y,x+len*.3,y-.9*k,x+len,y,x-len*.28,y+1.2*k],'#f6daa0');
    }
    p.globalAlpha=1;
    // Subtle paper tooth, fixed in place to prevent flicker.
    for(let i=0;i<Math.min(25000,w*h/27);i++){
      p.fillStyle=i%2?'rgba(255,250,220,.065)':'rgba(24,64,64,.055)';
      p.fillRect(rand()*w,rand()*h,.5+rand()*.8,.4+rand()*.75);
    }
    cached={w,h,scale,canvas};
  }
  function layout(w,h,s) {
    const k=unit(w,h),t=s.t||0;
    const left={x:w*.177 + Math.sin(t*.40)*w*.024, y:h*.465+Math.sin(t*.8)*2*k};
    const right={x:w*.811 + Math.sin(t*.34+1.1)*w*.020,y:h*.438+Math.sin(t*.72+1.1)*2*k};
    const cross=!!s.hasCross;
    const points = [
      [[left.x+29*k,left.y+3*k],[w*.39,h*.483],[w*(cross?.28:.53),h*.63],[w*(cross?.89:.10),h*.835]],
      [[right.x-27*k,right.y+3*k],[w*.61,h*.46],[w*(cross?.74:.44),h*.63],[w*(cross?.095:.88),h*.853]]
    ];
    const result={boats:[left,right],points,k,ends:[1,1]};
    if(cross){
      result.crossing=crossingPoint(result);
      const caps=result.crossing.params;
      for(let n=0;n<2;n++){
        const before=caps[n]-.13;
        if(s.phase==='cross'){
          const age=s.windowTotal-s.windowLeft;
          result.ends[n]=age<s.crossLead ? mix(before,caps[n],clip(age/s.crossLead)) :
            mix(caps[n],1,smooth((age-s.crossLead)/.45));
        }else if(s.phase==='fish'||s.phase==='waiting')result.ends[n]=before;
      }
    }
    return result;
  }
  function at(points,t) {
    const v=1-t; return {x:v*v*v*points[0][0]+3*v*v*t*points[1][0]+3*v*t*t*points[2][0]+t*t*t*points[3][0],
      y:v*v*v*points[0][1]+3*v*v*t*points[1][1]+3*v*t*t*points[2][1]+t*t*t*points[3][1]};
  }
  function fishAt(layout,lane,s) {
    // Upper portions stay associated with their hull when the fans interlace.
    return at(layout.points[lane], (s.hasCross?.39:.65)+.018*Math.sin((s.t||0)*.53+lane));
  }
  function target(lane,w,h,s) {return fishAt(layout(w,h,s),lane,s);}
  function segmentDistance(x,y,a,b) {
    const dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy;
    const t=l?clip(((x-a.x)*dx+(y-a.y)*dy)/l):0;
    return Math.hypot(x-a.x-t*dx,y-a.y-t*dy);
  }
  function hitLane(x,y,w,h,s) {
    const l=layout(w,h,s),k=l.k;
    if(s.phase==='cross'&&s.crossReady&&l.crossing){
      const dx=(x-l.crossing.x)/Math.max(28,27*k);
      const dy=(y-l.crossing.y)/Math.max(25,21*k);
      if(dx*dx+dy*dy<=1)return s.secondLane;
    }
    let d=[0,0];
    for(let n=0;n<2;n++) {
      const f=fishAt(l,n,s),b=l.boats[n];
      if(Math.hypot((x-f.x)*.84,y-f.y)<Math.max(26,30*k)) return n;
      if(Math.abs(x-b.x)<Math.max(35,40*k) && y>b.y-44*k && y<b.y+16*k) return n;
      let prev=at(l.points[n],0),best=Infinity;
      for(let i=1;i<=40;i++){
        let p=at(l.points[n],l.ends[n]*i/40); best=Math.min(best,segmentDistance(x,y,prev,p));prev=p;
      }
      d[n]=best;
    }
    if(Math.min(...d)>Math.max(18,21*k))return -1;
    if(Math.abs(d[0]-d[1])<3*k && s.phase==='cross')return s.secondLane;
    return d[0]<=d[1]?0:1;
  }
  function wake(c,points,n,k,t,bright,end) {
    // Split foam edging and staggered scallops form a fan behind the transom.
    const pts=[];
    for(let i=0;i<=42;i++){
      const u=i*end/42,q=at(points,u),near=at(points,u+.001);
      const dx=near.x-q.x,dy=near.y-q.y,len=Math.hypot(dx,dy)||1;
      const taper=1-smooth((u-.83)/.18)*.75;
      pts.push({x:q.x,y:q.y,nx:-dy/len,ny:dx/len,width:(2.5+u*10)*k*taper});
    }
    function trace(z,i0,i1,color,width) {
      const a=[];
      for(let i=i0;i<=i1;i++){
        const q=pts[i],osc=Math.sin(i*.76+t*1.5+n*6)*(.2+i*.025)*k;
        const off=q.width*z+(Math.abs(z)>.1?osc:0);
        a.push(q.x+q.nx*off,q.y+q.ny*off);
      } line(c,a,color,width);
    }
    let area=[];
    pts.forEach(q=>area.push(q.x-q.nx*q.width,q.y-q.ny*q.width));
    [...pts].reverse().forEach(q=>area.push(q.x+q.nx*q.width,q.y+q.ny*q.width));
    const shade=c.createLinearGradient(pts[0].x,pts[0].y,pts[42].x,pts[42].y);
    shade.addColorStop(0,bright?'rgba(242,249,220,.40)':'rgba(229,240,218,.30)');
    shade.addColorStop(.66,'rgba(213,237,213,.17)');
    shade.addColorStop(1,'rgba(198,233,214,0)');
    poly(c,area,shade);
    c.lineCap='round';c.lineJoin='round';
    for(const edge of [-1,1]){
      trace(edge,0,33,'rgba(214,241,215,.48)',1.05*k);
      for(let i=0;i<40;i+=6) trace(edge,i,i+2,bright?'#fbf5cb':'#d6ebd6',(1.7-i*.023)*k);
    }
    trace(0,0,16,'#eff4d3',2*k);
    trace(.23,17,28,'rgba(239,247,220,.68)',1.1*k);
    for(let j=0;j<28;j++){
      const u=((j/28 + (t*.052+n*.024))%1),i=Math.floor(u*41),q=pts[i];
      const off=Math.sin(j*13.8+n)*q.width*.84;
      oval(c,q.x+q.nx*off,q.y+q.ny*off,(.9+1.5*(1-u))*k,.75*k,'rgba(247,249,222,.70)');
    }
  }
  function vessel(c,b,n,k,t,headwind) {
    c.save(); c.translate(b.x,b.y); c.scale(n?-k:k,k);c.rotate(Math.sin(t*1.48+n)*.025);
    oval(c,1,5,34,4,'rgba(14,73,78,.28)');
    const hull=n?'#528e8b':'#c96e49', edge=n?'#ccebd3':'#ffc984';
    // Both boats point away from their trails. Port lugger has an aft rack, starboard seiner a high cabin.
    poly(c,[-38,-8,-24,-5,31,-7,28,2,18,6,-19,5,-30,2],ink);
    poly(c,[-36,-7,-21,-4,29,-6,26,0,-21,2,-29,0],hull);
    line(c,[-33,-6,-20,-3,27,-5],warm,1.5);
    if(!n) {
      poly(c,[-22,-7,-18,-20,-4,-24,7,-20,10,-7], '#f2d49c');
      poly(c,[-18,-11,-15,-18,-8,-19,-8,-11], '#396568');
      poly(c,[-6,-11,-6,-20,0,-20,3,-12], '#28565b');
      poly(c,[-20,-21,-6,-26,8,-22,9,-19,-5,-22], '#a96047');
      line(c,[11,-7,11,-29,24,-24,24,-6],ink,1.4);
      line(c,[11,-27,24,-8,11,-9,24,-24],'#62817c',.9);
      line(c,[-5,-23,-4,-39],ink,1.35);
      const tip=headwind?-17:7;
      poly(c,[-4,-38,tip,-37+Math.sin(t*8)*1.2,-4,-33],'#ef8157');
      oval(c,18,-8,5.7,3.1,'#b29368',ink,1);
    } else {
      poly(c,[-28,-7,-25,-13,2,-14,8,-8], '#edc796');
      poly(c,[-8,-9,-8,-26,4,-31,17,-27,23,-8], '#ffdfaa');
      poly(c,[-7,-24,3,-28,3,-20,-7,-18], '#43676a');
      poly(c,[6,-28,14,-25,17,-19,6,-20], '#27575c');
      poly(c,[-11,-25,3,-32,19,-29,19,-26,3,-29], '#598f84');
      rect(c,11,-34,3,4,ink);line(c,[-21,-13,-22,-31,-9,-15],ink,1.2);
      if(headwind)poly(c,[-22,-31,-12,-32+Math.sin(t*8+.7),-22,-28],'#e7b474');
      line(c,[19,-9,21,-20,27,-20,27,-8],ink,1);
      for(let j=0;j<3;j++)rect(c,-24+j*4,-14,3,3,'#c39058');
    }
    for(const x of [-12,12])oval(c,x,-2.8,2.5,3.15,ink,edge,.65);
    oval(c,-28,-7.1,1.15,1.15,chalk);
    c.restore();
  }
  function wind(c,w,h,k,t) {
    c.save();
    for(let j=0;j<7;j++){
      const phase=(j*.382+t*(.23+(j%3)*.045))%1;
      const x=w*(.96-.94*phase),y=h*(.342+(j%4)*.025)+Math.sin(j+t*.7)*2*k;
      const len=(12+(j%3)*6)*k;
      c.globalAlpha=.56*Math.sin(phase*PI);
      c.strokeStyle=chalk;c.lineWidth=1.25*k;c.beginPath();
      c.moveTo(x+len,y-1.6*k);c.quadraticCurveTo(x+len*.45,y+1.8*k,x,y);c.stroke();
      line(c,[x+len+4*k,y-2*k,x+len+8*k,y-2.4*k],chalk,.9*k);
    }
    c.restore();
  }
  function fish(c,x,y,size,angle,mirror,color='#ddede0') {
    c.save();c.translate(x,y);c.rotate(angle);c.scale((mirror?-1:1)*size,size);
    // Forked caudal fin, triangular dorsal, silver flank, dark eye.
    poly(c,[-8,0,-14,-5,-13,0,-14,4,-8,1], '#9fd3c8');
    poly(c,[-5,-1,-2,-6,3,-3], '#528f92');
    c.beginPath();c.moveTo(-9,0);c.bezierCurveTo(-4,-6,4,-6,10,-1);c.quadraticCurveTo(3,5,-5,3.4);c.closePath();
    c.fillStyle=color;c.fill();c.strokeStyle='#396c73';c.lineWidth=.9;c.stroke();
    line(c,[-6,-.8,-1,-3,4,-3,7,-2],chalk,1.2);
    oval(c,6.3,-1.25,1,1,ink);c.restore();
  }
  function school(c,p,n,k,t,style,progress) {
    c.save();c.translate(p.x,p.y);c.scale(k,k);
    const future=style==='future', submerged=style==='submerged';
    const lone=style==='lone',shoal=style==='shoal';
    const live=style==='live'||style==='double'||lone||shoal,pale=future||submerged;
    const glow=style==='double'?'#ffd38a':'#ffedab';
    const pulse=.5+.5*Math.sin(t*(style==='double'?6:3.7));
    if(live) {
      const halo=c.createRadialGradient(0,1,0,0,1,35);
      halo.addColorStop(0,'rgba(255,232,137,.34)');halo.addColorStop(1,'rgba(255,237,150,0)');
      rect(c,-40,-38,80,75,halo);
    }
    if(!submerged){
      oval(c,0,4,28+3*pulse,12+2*pulse,null,pale?'rgba(211,240,220,.49)':'rgba(249,247,204,.8)',1);
      if(live){
        c.save(); c.beginPath();c.ellipse(0,4,30,15,0,-PI*.97,-PI*.97+TAU*clip(progress,.01,1));
        c.strokeStyle=glow;c.lineWidth=2.2;c.stroke();c.restore();
      }
    }
    c.globalAlpha*=submerged?.42:future?.54:1;
    const flip=!!n,dir=flip?-1:1;
    const group=lone ? [[2,1,1.27,-.4]] : shoal ? [[-12,0,.93,-.46],[4,-5,1.05,-.48],[10,7,.91,-.41]]
      : [[-13,2,.85,-.46],[5,-6,1.02,-.58],[15,4,.71,-.33],[-4,9,.62,-.24]];
    group.forEach(([x,y,sz,a],i)=>{
      const wave=Math.sin(t*(pale?2:3.8)+2.1*i);
      fish(c,x*dir+wave*.8,y+(submerged?6:0)-wave*(pale?.7:2.4),sz,dir*(a+wave*.065),flip,submerged?'#659190':future?'#a9d1c6':'#e4efdf');
    });
    if(live) {
      for(let i=0;i<2;i++){
        const x=(i?22:-23)*dir,y=(i?-13:-5),r=2.5+pulse*1.7;
        poly(c,[x,y-r,x+1,y-1,x+r,y,x+1,y+1,x,y+r,x-1,y+1,x-r,y,x-1,y-1],chalk);
      }
    }
    if(lone||shoal){
      const dx=dir*18;
      oval(c,dx,-17,8.7,8.7,'#214e52',shoal?'#a8e8cc':'#ffd282',1.2);
      if(shoal){
        line(c,[dx,-21,dx,-13],'#beeed2',2);
        line(c,[dx-4,-17,dx+4,-17],'#beeed2',2);
      }else{
        line(c,[dx,-12,dx,-16,dx-4,-20],'#ffd282',1.6);
        line(c,[dx,-16,dx+4,-20],'#ffd282',1.6);
        oval(c,dx-4,-20,1.5,1.5,'#ffe8a6');oval(c,dx+4,-20,1.5,1.5,'#ffe8a6');
      }
    }
    c.restore();
  }
  function crossingPoint(l) {
    // Intersect line segments from the same sampled Béziers used by input.
    let a0=at(l.points[0],.35);
    for(let i=8;i<=19;i++){
      const a1=at(l.points[0],i/20);let b0=at(l.points[1],.35);
      for(let j=8;j<=19;j++){
        const b1=at(l.points[1],j/20),ax=a1.x-a0.x,ay=a1.y-a0.y,bx=b1.x-b0.x,by=b1.y-b0.y;
        const dx=b0.x-a0.x,dy=b0.y-a0.y,det=ax*by-ay*bx;
        if(Math.abs(det)>.00001){
          const u=(dx*by-dy*bx)/det,v=(dx*ay-dy*ax)/det;
          if(u>=0&&u<=1&&v>=0&&v<=1)return {x:a0.x+ax*u,y:a0.y+ay*u,params:[(i-1+u)/20,(j-1+v)/20]};
        }
        b0=b1;
      }
      a0=a1;
    }
    return {...at(l.points[0],.63),params:[.63,.63]};
  }
  function crestSignal(c,l,s,t) {
    const k=l.k,ready=s.phase==='cross'&&s.crossReady,point=l.crossing;
    if(ready){
      const pulse=.5+.5*Math.sin(t*8);
      oval(c,point.x,point.y,(19+3*pulse)*k,(7+2*pulse)*k,null,'#ffe3a5',1.9*k);
      oval(c,point.x,point.y,3.4*k,2.1*k,'#fff0b7');
      splash(c,point,k*.9,s.windowTotal-s.windowLeft-s.crossLead,true);
    }else{
      for(let n=0;n<2;n++){
        const end=at(l.points[n],l.ends[n]);
        c.beginPath();
        c.ellipse(end.x,end.y,7*k,4*k,0,n?-PI*.51:PI*.49,n?PI*.51:PI*1.51);
        c.lineWidth=k*1.8;c.strokeStyle='#e6dec1';c.stroke();
      }
    }
  }
  function kite(c,x,y,k,angle,tuck,claw,carry) {
    c.save();c.translate(x,y);c.rotate(angle);c.scale(k,k);
    const span=1-.48*tuck;
    // Hand-cut primaries, bent wrist, rufous coverts and a deeply notched tail.
    for(const side of [-1,1]){
      c.save();c.scale(side*span,1);c.transform(1,.14*tuck,0,1,0,0);
      poly(c,[0,-5,8,-7,17,-15,27,-19,37,-17,49,-22,47,-18,38,-13,50,-16,46,-12,37,-8,47,-10,42,-6,33,-3,41,-4,34,0,25,2,24,5,16,6,7,3,0,5],'#293a3a');
      poly(c,[2,-4,10,-7,18,-14,27,-17,36,-16,30,-12,19,-9,12,-4,6,-1],'#8a674a');
      poly(c,[9,-1,16,-4,24,-10,33,-13,28,-8,21,-5,15,0],'#af8962');
      line(c,[17,1,22,-3,30,-8],'#726450',1.1);
      line(c,[27,0,31,-4,37,-7],'#716351',.8);
      c.restore();
    }
    poly(c,[-3,5,-6,12,-10,22,-1,18,2,16,11,20,7,10,3,4],'#3e413b');
    line(c,[-7,18,-2,14,0,10],'#947456',1);
    oval(c,0,1,4.9,11,'#665442');
    poly(c,[-4,4,-2,-5,2,-10,4,-3,3,7,0,10],'#a07954');
    oval(c,0,-10,4.3,5,'#b39165');
    poly(c,[-2,-12,0,-16,2,-17,4,-14,2,-12],'#e5bf88');
    oval(c,1.6,-12.6,.7,.7,ink);
    if(claw>.03){
      c.save();c.globalAlpha=clip(claw);
      line(c,[-2,6,-5,12,-8,14,-8,12],'#e3b26d',1.5);
      line(c,[2,6,3,13,6,15,8,13],'#e3b26d',1.5);
      if(carry)fish(c,1,15,.56,-.26,false);
      c.restore();
    }
    c.restore();
  }
  function splash(c,p,k,age,double) {
    if(age<0||age>1.05)return;
    const u=age/1.05;c.save();c.translate(p.x,p.y);c.scale(k,k);
    c.globalAlpha=1-smooth(u);oval(c,0,2,4+31*u,1.5+13*u,null,chalk,1.7);
    for(let j=0;j<(double?15:10);j++){
      const a=j*2.399+1,spread=20+(j%4)*6;
      const x=Math.cos(a)*spread*u, y=Math.sin(a)*11*u-73*u*(1-u)*(1+j%3*.22);
      c.save();c.translate(x,y);c.rotate(Math.cos(a)*.65);
      oval(c,0,0,1.1+(j%3)*.38,2.3+(j%3)*.5,j%4===0&&double?'#ffd48f':chalk);c.restore();
    }
    c.restore();
  }
  let action=null;
  function birdAndEffects(c,l,w,h,s,t) {
    const e=s.event||{},age=s.t-e.at,k=l.k, lane=e.lane===1?1:0;
    const home={x:w*(.46+.05*Math.sin(t*.55)),y:h*.356+Math.sin(t*1.09)*4*k};
    // Hold the encounter's geometry while the rules prepare the next round.
    if(!action||action.state!==s||action.id!==e.id||action.w!==w||action.h!==h){
      const eventState={...s,t:e.at||0};
      const origin=layout(w,h,eventState);
      action={state:s,id:e.id,w,h,origin,p:fishAt(origin,lane,eventState)};
    }
    const {origin,p}=action;
    let x=home.x,y=home.y,rot=.42+.14*Math.sin(t*.73),fold=0,claw=0,sz=.75,carry=false;
    const double=e.type==='double',success=e.type==='catch'||e.type==='shoal'||double,miss=e.type==='wrong'||e.type==='early';
    const linking=e.type==='catch'&&s.phase==='cross';
    if((success||miss)&&age>=0&&(age<1.22||linking)){
      const mid=origin.crossing||p;
      const from=double?{x:mid.x,y:mid.y-12*k}:home;
      const hit=double?.32:.27;
      if(age<hit){
        const a=smooth(age/hit),v=1-a;
        const bend={x:mix(from.x,p.x,double?.58:.7),y:mix(from.y,p.y,double?.27:.24)};
        x=v*v*from.x+2*v*a*bend.x+a*a*p.x;
        y=v*v*from.y+2*v*a*bend.y+a*a*(p.y-8*k);
        rot=Math.atan2(a*(p.x-bend.x)+v*(bend.x-from.x),-(a*(p.y-bend.y)+v*(bend.y-from.y)));
        fold=Math.sin(a*PI)*.78;claw=a;sz=.75+a*.06;
        if(double){
          c.save();c.beginPath();c.moveTo(from.x,from.y);c.quadraticCurveTo(bend.x,bend.y,p.x,p.y);
          c.strokeStyle='rgba(255,215,146,.7)';c.lineWidth=2*k;c.setLineDash([4*k,5*k]);c.stroke();c.restore();
        }
      }else{
        const a=smooth((age-hit)/((linking?s.crossLead:1.22)-hit)),v=1-a;
        if(linking){
          const landing={x:l.crossing.x,y:l.crossing.y-12*k};
          const bend={x:mix(p.x,landing.x,.35),y:mix(p.y,landing.y,.65)};
          x=v*v*p.x+2*v*a*bend.x+a*a*landing.x;
          y=v*v*(p.y-8*k)+2*v*a*bend.y+a*a*landing.y+Math.sin(t*4)*a*2*k;
          rot=mix(lane?-.85:.85,lane?-1.55:1.55,a);
        }else{
          const bend={x:p.x+(lane?-1:1)*w*.13,y:p.y-h*.20};
          x=v*v*p.x+2*v*a*bend.x+a*a*home.x;y=v*v*(p.y-8*k)+2*v*a*bend.y+a*a*home.y;
          rot=mix(lane?-.85:.85,rot,a);
        }
        claw=1-a*.8;carry=success;sz=.81-a*.06;
        if(success)splash(c,p,k,age-hit,double);
        else{
          c.save();c.globalAlpha=1-a;
          oval(c,p.x,p.y,(5+19*a)*k,(2+9*a)*k,null,'#98c7c0',1.4*k);c.restore();
        }
      }
    }
    const seaY=Math.max(h*.38,y+23*k);
    c.save();c.globalAlpha=.12;oval(c,x+10*k,seaY,19*k,3*k,ink);c.restore();
    kite(c,x,y,sz*k,rot,fold,claw,carry);
  }
  function draw(c,s,w,h,clock) {
    if(!s||!(w>0&&h>0))return;
    const scale=clip(c.canvas.width/w,1,2);
    if(!cached||cached.w!==w||cached.h!==h||cached.scale!==scale)scenery(c,w,h,scale);
    c.save();c.drawImage(cached.canvas,0,0,w,h);
    const l=layout(w,h,s),t=Number.isFinite(s.t)?s.t:0,k=l.k;
    const e=s.event||{},age=t-e.at;
    const active=s.phase==='cross'?s.secondLane:s.lane;
    for(let i=0;i<2;i++)wake(c,l.points[i],i,k,t,i===active,l.ends[i]);
    if(s.hasCross && (s.phase==='cross'||s.phase==='fish')){
      crestSignal(c,l,s,t);
    }
    if(s.headwind)wind(c,w,h,k,t);
    for(let i=0;i<2;i++)vessel(c,l.boats[i],i,k,t,s.headwind);
    const fraction=clip(s.windowTotal?s.windowLeft/s.windowTotal:1);
    if(s.phase==='fish'){
      if(s.hasCross)school(c,fishAt(l,s.secondLane,s),s.secondLane,k,t,s.hasShoalChoice?'shoal':'future',fraction);
      school(c,fishAt(l,s.lane,s),s.lane,k,t,s.hasShoalChoice?'lone':'live',fraction);
    }else if(s.phase==='cross'){
      school(c,fishAt(l,s.secondLane,s),s.secondLane,k,t,s.crossReady?'double':'future',fraction);
    }else if((e.type==='wrong'||e.type==='early'||e.type==='timeout')&&age>=0&&age<.55){
      const ghost=fishAt(l,e.targetLane,s),sink=age/.55;
      ghost.y+=9*k*sink;
      c.save();c.globalAlpha=1-smooth(sink);school(c,ghost,e.targetLane,k,t,'submerged',0);c.restore();
    }
    birdAndEffects(c,l,w,h,s,t);
    c.restore();
  }
  window.HarborArt={draw,hitLane,target};
})();
