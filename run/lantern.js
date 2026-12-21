'use strict';

// The road and the stacked cargo share a depth buffer. Batch the stage into one draw.
// The transparent foreground projects the illustrated actors through the same camera.
function quayMesh(canvas,texture){
  const gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:true});
  if(!gl){
    const ctx=canvas.getContext('2d');
    const queue=[];
    return {
      begin(){ctx.clearRect(0,0,canvas.width,canvas.height);queue.length=0},
      quad(a,b,c,d,color,tex){queue.push({v:[a,b,c,d],z:a[2]+b[2]+c[2]+d[2],color:tex?(tex===1?'#cc8c50':'#137aae'):color})},
      end(){
        ctx.save();ctx.scale(canvas.width/390,canvas.height/844);
        queue.sort((a,b)=>b.z-a.z);
        for(const q of queue){
          ctx.beginPath();for(const p of q.v)ctx.lineTo(p[0],p[1]);
          ctx.closePath();ctx.fillStyle=ctx.strokeStyle=q.color;ctx.fill();ctx.stroke();
        }
        ctx.restore();
      }
    };
  }
  const program=gl.createProgram();
  function shader(type,src){
    const obj=gl.createShader(type);gl.shaderSource(obj,src);gl.compileShader(obj);
    if(!gl.getShaderParameter(obj,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(obj));
    gl.attachShader(program,obj);
  }
  shader(gl.VERTEX_SHADER,`
    attribute vec3 pos;
    attribute vec3 rgb;
    attribute vec3 uv;
    varying vec3 color,coord;
    varying float haze;
    void main(){
      gl_Position=vec4((pos.x/195.-1.)*pos.z,(1.-pos.y/422.)*pos.z,pos.z*1.003-1.,pos.z);
      coord=uv;color=rgb;haze=smoothstep(42.,127.,pos.z)*.64;
    }`);
  shader(gl.FRAGMENT_SHADER,`
    precision mediump float;
    varying vec3 color,coord;
    varying float haze;
    uniform sampler2D atlas;
    void main(){
      vec3 paint=color;
      if(coord.z>0.5){
        vec3 tex=texture2D(atlas,coord.xy).rgb;
        if(coord.z<1.5)tex=mix(tex,vec3(.88,.65,.39),smoothstep(0.,.5,haze)*.93);
        paint*=tex;
      }
      gl_FragColor=vec4(mix(paint,vec3(.79,.92,1.),haze),1.);
    }`);
  gl.linkProgram(program);gl.useProgram(program);
  const buffer=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  const data=new Float32Array(9*6*4096);
  gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW);
  for(const [k,offset] of [['pos',0],['rgb',12],['uv',24]]){
    const pos=gl.getAttribLocation(program,k);
    gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,3,gl.FLOAT,false,36,offset);
  }
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,texture);
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
  let cursor=0;
  function vertex(p,u,v,tex,r,g,b){
    data[cursor++]=p[0];data[cursor++]=p[1];data[cursor++]=p[2];
    data[cursor++]=r;data[cursor++]=g;data[cursor++]=b;
    data[cursor++]=u;data[cursor++]=v;data[cursor++]=tex;
  }
  return {
    begin(){
      gl.viewport(0,0,canvas.width,canvas.height);cursor=0;
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    },
    quad(a,b,c,d,color,tex=0){
      const n=parseInt(color.slice(1),16),r=(n>>16)/255,g=(n>>8&255)/255,h=(n&255)/255;
      const v0=tex===2?.998:.495,v1=tex===2?.504:.003;
      vertex(a,0,v0,tex,r,g,h);vertex(b,1,v0,tex,r,g,h);vertex(c,1,v1,tex,r,g,h);
      vertex(c,1,v1,tex,r,g,h);vertex(d,0,v1,tex,r,g,h);vertex(a,0,v0,tex,r,g,h);
    },
    end(){
      gl.bufferSubData(gl.ARRAY_BUFFER,0,data.subarray(0,cursor));
      gl.drawArrays(gl.TRIANGLES,0,cursor/9);
    }
  };
}
async function quay(){
  const load=src=>new Promise((resolve,reject)=>{
    const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=src;
  });
  const [port,atlas,pier,anchor,dusk]=await Promise.all([load('keelung.webp'),load('sprites.webp'),load('pier.webp'),load('anchor.webp'),load('dusk.webp')]);
  const canvases=['vista','track','scene'].map(id=>document.getElementById(id));
  const [sky,world,canvas]=canvases;
  const bg=sky.getContext('2d'),ctx=canvas.getContext('2d');
  let mesh=quayMesh(world,pier);
  world.addEventListener('webglcontextlost',ev=>{ev.preventDefault();document.getElementById('pause').click()});
  world.addEventListener('webglcontextrestored',()=>{mesh=quayMesh(world,pier)});
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  function resize(){
    const scale=Math.min(2,devicePixelRatio||1);
    for(const el of canvases){
      el.width=Math.round(canvas.clientWidth*scale);el.height=Math.round(canvas.clientHeight*scale);
    }
    for(const c of [ctx,bg])c.setTransform(canvas.width/390,0,0,canvas.height/844,0,0);
    ctx.lineCap=ctx.lineJoin='round';
  }
  resize();new ResizeObserver(resize).observe(canvas);
  const clamp=Surge.limit,pi=Math.PI;
  let s,z0,h0,yaw,pitch,roll,zoom,cx,horizon,cp,sp,kick=0,bank=0,focus=0;
  const height=z=>1.9*Math.sin(z*.034)+3.6*Math.sin(z*.016)+3.5*Math.exp(-(((z-271)/22)**2))+4*Math.exp(-(((z-678)/21)**2));
  const path=z=>9*Math.sin(z*.024)+5*Math.sin(z*.046);
  function point(z,x=0,y=0){
    const dz=z-z0;
    const depth=Math.max(1.15,dz+8.2);
    const f=zoom/depth;
    const u=(path(z)-path(z0)-yaw*dz+x-cx)*f;
    const v=(6.65+pitch*dz-height(z)+h0-y)*f;
    return [195+cp*u-sp*v,horizon+sp*u+cp*v,depth,f];
  }
  function sea(){
    bg.save();bg.translate(195,horizon);bg.rotate(roll*.68);
    const drift=clamp(yaw*280,-156,156);
    const night=clamp((s.b-55)/21,0,1);
    function panorama(...coords){
      if(night<1)bg.drawImage(port,...coords);
      if(night>0){bg.globalAlpha=night;bg.drawImage(dusk,...coords);bg.globalAlpha=1}
    }
    panorama(-466-drift,-353,932,525);
    for(let i=0;i<4;i++){
      const w=966+i*133,h=142+18*i;
      bg.save();bg.translate(-w/2-drift+8*Math.sin(i+s.t),170+i*142+i*(i-1)*9+(i%2?0:h));
      bg.scale(1,i%2?1:-1);panorama(0,665,1672,276,0,-1,w,h+2);bg.restore();
    }
    const tint=bg.createLinearGradient(0,85,0,575);
    tint.addColorStop(0,'#008ac300');tint.addColorStop(1,'#033968af');
    bg.fillStyle=tint;bg.fillRect(-300,83,600,660);
    bg.fillStyle='#e6ffffa6';
    for(let i=0;i<72;i++){
      const t=(i*.618+z0*.006)%1;
      bg.fillRect((i*83)%540-270,40+t*t*504,1+t*18,1+t);
    }
    bg.restore();
  }
  function flat(z,d,l,r,y,color,tex=0){
    mesh.quad(point(z,l,y),point(z,r,y),point(z+d,r,y),point(z+d,l,y),color,tex);
  }
  function front(z,l,r,y,h,color,tex=0){
    mesh.quad(point(z,l,y),point(z,r,y),point(z,r,y+h),point(z,l,y+h),color,tex);
  }
  function side(z,d,x,y,h,color,tex=0){
    mesh.quad(point(z,x,y),point(z+d,x,y),point(z+d,x,y+h),point(z,x,y+h),color,tex);
  }
  function container(z,dir,wall,warm){
    const x=(wall?2.97:3.97)*dir,l=Math.min(x,x+dir*3.5),r=l+3.5;
    const h=wall?4.65:3.75,d=wall?10:9.65;
    const paint=warm?'#dd5023':wall?'#006fbf':'#06477a';
    side(z,d,x,0,h,warm?'#de7240':'#ffffff',warm?0:2);
    if(warm)for(let i=0;i<14;i++)side(z+i*.68,.14,x-dir*.035,0,h,paint);
    side(z,d,x-dir*.05,h-.09,.1,'#ffe3b2');
    side(z,d,x-dir*.06,.08,.19,wall?'#39fff9':'#102d46');
    flat(z,d,l,r,h,'#bacbce');
    if(z>=z0-2 && (!wall || Surge.walls.some(w=>z===w.a*10))){
      front(z,l,r,-.45,h+.45,paint);
      for(const off of [.15,.68,1.65,1.84,2.85,3.28])front(z-.025,l+off,l+off+.065,0,h,'#a2d0dc');
      front(z-.05,l+.22,l+.58,h-.6,.22,'#ffdf39');
    }
    if(wall){
      side(z,d,x-dir*.065,2.56,.12,'#64ffff');
      for(let i=0;i<4;i++)side(z+i*2.5,1.35,x-dir*.068,1.36,.25,'#cffeff');
      flat(z,d,dir*1.32,dir*2.97,.058,'#13bebb');
    }
  }
  function stage(){
    mesh.begin();
    const boat=z=>z>=290&&z<410;
    for(let i=Math.floor((z0-5)/5)+22;i>=Math.floor((z0-12)/5);i--){
      const z=i*5;
      if(z+5<z0-4.3){
        const w=Surge.walls.find(w=>z>=w.a*10&&z<w.b*10);
        if(w && i%2===0 && z+10>z0-4.3)container(z,w.dir,true,false);
        continue;
      }
      if((z>=275&&z<285)||(z>=685&&z<695)||(z>=1015&&z<1025))continue;
      const wall=Surge.walls.find(w=>z>=w.a*10&&z<w.b*10);
      const w=boat(z)?3.36:3.24;
      flat(z,5,-w,w,0,s.power?'#fff1a9':z>755?'#abb6e8':boat(z)?'#eafaff':'#fff9ef',1);
      front(z,-w,w,-.45,.45,boat(z)?'#dd452a':'#693f27');
      for(const dir of [-1,1]){
        flat(z,5,dir*(w-.25),dir*w,.026,boat(z)?'#e8482f':i%2?'#193752':'#ffce28');
        flat(z,5,dir*(w-.29),dir*(w-.25),.04,'#fffde1');
        flat(z,2.45,dir*.96,dir*1.02,.03,'#fef2c3');
        if(wall && wall.dir===dir){
          if(i%2===0)container(z,dir,true,false);
          continue;
        }
        const a=dir*w;
        side(z,5,a,.67,.065,z>755?'#55edff':boat(z)?'#ffffff':'#deb778');
        if(z>755){
          flat(z,5,dir*2.82,dir*2.95,.06,i%2?'#3adaff':'#ffb934');
          if(i%4===0&&!wall){
            front(z,a-.07,a+.07,.65,3.5,'#143263');
            front(z,a-.21,a+.21,3.65,.89,'#ffe072');
            front(z,a-.32,a+.32,4.49,.18,'#e45930');
          }
        }
        side(z,5,a,.31,.037,'#583927');
        front(z,a-.096,a+.096,-.11,1.03,'#173955');
        front(z-.04,a-.11,a+.11,.73,.16,'#fff3ad');
        if(i%2===0 && !boat(z) && (i+dir*2)%6!==0 && (z<60||z>105&&z<269||z>410&&z<505||z>565&&z<665||z>730&&z<793||z>894&&z<954||z>1026&&z<1070)){
          flat(z,10,dir*3.2,dir*8,-.3,'#234465');
          container(z,dir,false,(i/2+dir)%3===0);
        }
        if(boat(z)){
          side(z,5,dir*3.48,-.96,1.1,'#d4eef6');
          if(z>=335&&z<360){
            const edge=dir*3.27;
            side(z,5,edge,0,4.15,'#f1eee1');
            side(z,5,edge-dir*.023,.69,.34,'#eb4a23');
            side(z,5,edge-dir*.04,3.91,.39,'#13406b');
            for(let j=0;j<3;j++)side(z+j*1.67,1.34,edge-dir*.05,2.15,1.22,'#215e7f');
            if(z===335){
              front(z,edge,dir*6,0,4.23,'#fff9df');
              front(z-.1,dir*3.5,dir*5.7,2.15,1.3,'#176398');
              front(z-.1,dir*3.4,dir*6,.72,.36,'#ec4937');
            }
          }
          if(i%4===0){
            front(z,a-.06,a+.06,.65,5.2,'#ffe5ba');
            front(z,a-.8,a+.8,5.12,.66,'#e74823');
            front(z-.02,a-.71,a+.71,5.36,.13,'#fff3dd');
          }
        }
      }
      if(i%8===0 && z>20 && (z<800 || z>1020&&z<1070) && !wall){
        for(const dir of [-1,1])front(z,dir*3.29,dir*3.52,0,8.5,'#17496c');
        front(z,-3.54,3.54,8.18,.42,boat(z)?'#f04b25':'#087497');
        for(let k=-3;k<4;k++)front(z-.05,k-.34,k+.34,8.24,.15,k%2?'#ffea58':'#f5fffc');
      }
    }
    mesh.end();
  }
  const sprites={
    stride:[55,46,327,346],step:[455,45,340,340],glide:[839,76,398,273],
    gull:[34,437,364,370],leap:[439,465,355,316],snap:[839,562,404,202],
    crate:[55,878,313,331],barrel:[453,877,346,327],ring:[857,867,370,348]
  };
  function sprite(key,x,y,w,h,angle=0,flip=1){
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(flip,1);
    ctx.drawImage(atlas,...sprites[key],-w*.5,-h,w,h);ctx.restore();
  }
  function ellipse(x,y,w,h,fill,a=0){
    ctx.fillStyle=fill;ctx.beginPath();ctx.ellipse(x,y,w,h,a,0,pi*2);ctx.fill();
  }
  function line(pts,color,width=0){
    ctx.beginPath();for(const p of pts)ctx.lineTo(p[0],p[1]);
    if(width){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()}
    else{ctx.fillStyle=color;ctx.fill()}
  }
  function label(str,x,y,size,color){
    ctx.textAlign='center';ctx.font='italic 1000 '+size+'px system-ui';
    ctx.strokeStyle='#082745';ctx.lineWidth=Math.max(2,size*.19);
    ctx.strokeText(str,x,y);ctx.fillStyle=color;ctx.fillText(str,x,y);
  }
  function chevron(z,lane,dir,bright){
    const [x,y,,f]=point(z,lane);
    ctx.save();ctx.translate(x,y);ctx.rotate(roll+dir*pi*.5);
    const pts=[[-.54*f,.15*f],[0,-.24*f],[.54*f,.15*f]];
    line(pts,'#143c55',f*.24);line(pts,bright?'#fff16a':'#84ffff',f*.145);ctx.restore();
  }
  function hazard(e){
    const z=e.b*10,d=e.b-s.b;
    const [x,y,,f]=point(z);
    if(e.type==='crab'){
      if(e.x===null)return;
      const lane=e.x*2,from=e.lanes[0]*3.9;
      const q=clamp((3.25-d-.35)/1.96,0,1);
      const [tx,ty]=point(z,lane);
      const [sx,sy]=point(z,from);
      line([point(z-2,lane-1),point(z-2,lane+1),point(z+2,lane+1),point(z+2,lane-1)],'#f4231bbb');
      for(let j=-2;j<2;j++)line([point(z+j,lane-.9),point(z+j+.8,lane+.9)],'#ffefacaa',.06*f);
      if(q<1){
        for(let j=0;j<24;j++){
          const a=pi*j/24,r=((s.t*2.8+j*.718)%1);
          ellipse(sx+f*r*Math.cos(a)*1.8,sy-f*4*r*(1-r)*Math.sin(a)*1.9,.07*f,.13*f,'#b5faff');
        }
        label('!',tx,ty-.14*f,f*1.15,'#ffed59');
        sprite('leap',sx+(tx-sx)*q,sy+(ty-sy)*q-f*2.56*Math.sin(q*pi),f*3.2,f*2.85,(q-.5)*.62+roll);
      }else{
        ellipse(tx,ty,1.14*f,.25*f,'#85242299');
        sprite('snap',tx,ty,2.58*f,f*(1.32+Math.sin(s.t*19)*.12),roll);
      }
    }else if(e.type==='fish'||e.type==='drum'){
      for(const a of e.lanes){
        const [xx,yy]=point(z,2*a);
        ellipse(xx,yy,f*.98,.25*f,'#50281388',roll);
        sprite(e.type==='fish'?'crate':'barrel',xx,yy,f*1.89,f*1.87,roll);
      }
    }else if(e.type==='sea'||e.type==='wave'||e.type==='rope'){
      if(e.type==='rope'){
        const cable=[point(z,-3.25,1.22),point(z,0,.84),point(z,3.25,1.22)];
        line(cable,'#9d261d',f*.24);ctx.setLineDash([f*.47,f*.38]);line(cable,'#fff9d5',f*.16);ctx.setLineDash([]);
      }else if(e.type==='wave'){
        for(let i=-9;i<=9;i++){
          const [u,v]=point(z,i*.37);
          const h=f*(1.52+.26*Math.sin(i+s.t*9));
          ellipse(u,v-h*.52,.58*f,h*.62,i%2?'#009fd9':'#00bce9');
          ellipse(u,v-h,.56*f,.32*f,'#ebffff');
          ellipse(u,v-h*1.36,.094*f,.14*f,'white');
        }
      }
      for(let i=1;i<=3;i++)if(z-i*4>z0)chevron(z-i*4,0,0,true);
    }else if(e.type==='roof'){
      const [u,v]=point(z,0,1.89);
      ctx.save();ctx.translate(u,v);ctx.rotate(roll);
      for(let i=0;i<12;i++){
        const l=(i-6)*.56*f;
        ctx.fillStyle=i%2?'#fff4cf':'#ed462b';ctx.fillRect(l,-f*1.4,.57*f,f*1.4);
        ellipse(l+.28*f,0,.28*f,.23*f,ctx.fillStyle);
      }
      ctx.restore();chevron(z-2,0,2,true);
    }
  }
  function extras(){
    const display=[];
    const add=(b,op)=>{if(b>s.b-.18&&b<s.b+6.6)display.push([b,op])};
    for(const w of Surge.walls){
      for(let j=0;j<6;j++)add(w.a+j*.77,()=>{
        const z=(w.a+j*.77)*10;
        const [x,y,,f]=point(z,2.8*w.dir,2.04);
        ellipse(x,y,.18*f,.28*f,'#fff5a4',w.dir*.5);
        for(let i=-1;i<=1;i++)ellipse(x+i*.13*f,y-.32*f,.052*f,.11*f,'#fffad8');
        if(j>=4 && s.b>=w.a+2.95)chevron(z,1.87*w.dir,-w.dir,true);
      });
      for(let j=1;j<=3;j++)add(w.a-j*.57,()=>chevron((w.a-j*.57)*10,2*w.dir,0,false));
    }
    for(let j=Math.floor(s.b);j<s.b+6;j++){
      if(j!==28 && j!==69 && j!==102 && j%2===0 && !Surge.walls.some(w=>j>=w.a&&j<=w.b))add(j,()=>{
        const [x,y,,f]=point(j*10,j%4===0?3.15:-3.15,.25);
        sprite('ring',x,y,f*.99,f*.94,roll);
      });
      if(j>=149&&j<=155)add(j,()=>chevron(j*10,0,0,true));
    }
    for(const hoop of s.rings)if(!hoop.used)add(hoop.b,()=>{
      const [x,y,,f]=point(hoop.b*10,hoop.x*2,1.18);
      ctx.save();ctx.translate(x,y);ctx.rotate(roll);
      ctx.shadowColor='#ffac00';ctx.shadowBlur=9;
      for(const [color,w] of [['#aa5103',.18],['#ffdc37',.13],['#fff9b8',.04]]){
        ctx.beginPath();ctx.arc(0,0,.74*f,0,pi*2);ctx.strokeStyle=color;ctx.lineWidth=f*w;ctx.stroke();
      }
      label('✦',0,f*.17,.55*f,'#ffdb58');ctx.restore();
    });
    for(const e of s.events)if(!e.broken && e.b>=s.b)add(e.b,()=>hazard(e));
    for(const n of s.notes)if(!n.used)add(n.b,()=>{
      const [x,y,,f]=point(n.b*10,n.x*2,.3+.13*Math.sin(s.t*11));
      ctx.save();ctx.shadowBlur=15;ctx.shadowColor='#ffd900';
      ellipse(x,y-.75*f,1.08*f,1.08*f,'#ffae15ee');
      sprite('crate',x,y,1.6*f,1.6*f,roll);
      label('★',x,y-.15*f,f,'#ffeb39');ctx.restore();
    });
    display.sort((a,b)=>b[0]-a[0]).forEach(item=>item[1]());
  }
  function player(end){
    const [floorX,y,,f]=point(z0,s.x*2);
    const [x,py]=point(z0,s.wall?s.wall*2.92:s.x*2,s.wall?1.85:s.y*2.57);
    const lean=s.wall?-s.wall*1.44:clamp(.067*s.dx,-.46,.46);
    const step=Math.sin(z0*1.02);
    if(!s.wall && !(Math.abs(s.b-28)<.5 || Math.abs(s.b-69)<.5 || Math.abs(s.b-102)<.5))ellipse(floorX,y,42-s.y*17,11-s.y*5,'#16224155',roll);
    ctx.save();ctx.translate(x,py);ctx.rotate(lean+roll);
    if(s.power){
      ctx.shadowColor='#ffbf13';ctx.shadowBlur=14;
      const flap=Math.sin(s.t*13)*21;
      for(const dir of [-1,1]){
        ctx.save();ctx.scale(dir,1);
        for(let i=6;i>=0;i--){
          const a=176-i*10-i*i*.84,b=-158+i*23+flap;
          const grad=ctx.createLinearGradient(40,-54,a,b);
          grad.addColorStop(0,'#fc7418');grad.addColorStop(.46,'#ffca17');grad.addColorStop(1,'#fffbe3');
          ctx.beginPath();ctx.moveTo(24,-55);
          ctx.quadraticCurveTo(91,-73,a,b);
          ctx.quadraticCurveTo(a-26,b+70,42,-27);
          ctx.closePath();ctx.fillStyle=grad;ctx.fill();
          ctx.strokeStyle='#f4930b';ctx.lineWidth=2;ctx.stroke();
          ctx.beginPath();ctx.moveTo(52,-47);ctx.quadraticCurveTo(a-40,b+43,a-4,b+7);
          ctx.strokeStyle='#fff991';ctx.stroke();
        }
        ctx.restore();
      }
    }
    if(s.air || s.power)sprite('glide',0,s.dive?0:-6,153,103,0);
    else sprite(Math.abs(step)<.45?'step':'stride',0,-(1-Math.abs(step))*8,99,104,0,step<0?-1:1);
    if(s.end==='won')art(0,0,-98,94,-.08);
    ctx.restore();
    if(s.air&&!s.wall){
      line([[x-28,py+12],[x+28,py+12]],'#07365d',6);
      line([[x-28,py+12],[x-28+56*Math.min(1,s.air/Surge.flight),py+12]],'#66ffe9',4);
    }
    if(!reduced)for(let i=0;i<14;i++){
      const t=(i*.72+s.t*4)%1,dir=i%2?-1:1;
      ctx.globalAlpha=1-t;
      ellipse(x+dir*(11+t*(s.power?96:44)),py+t*61,3+t*5,2+t*5,s.power||s.wall?'#ffef45':'white');
    }
    ctx.globalAlpha=1;
  }
  function art(which,x,y,w,angle=0){
    const [u,v,a,b]=[[10,84,611,475],[642,9,572,613],[4,636,618,595],[626,665,628,557]][which];
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);
    ctx.drawImage(anchor,u,v,a,b,-w/2,-w*b/a/2,w,w*b/a);ctx.restore();
  }
  function fight(){
    const boss=s.b>=108 && (s.boss||s.b-s.down<2.5);
    if(!boss)return;
    const gone=s.boss?0:clamp((s.b-s.down)/2.5,0,1);
    const intro=clamp((s.b-108)/2.4,0,1);
    const bx=195+Math.sin(s.t*2.6)*43+(reduced?0:s.flash*Math.sin(s.t*46)*19);
    const by=267+Math.cos(s.t*5)*7-200*(1-intro)+275*gone*gone;
    ctx.save();ctx.globalAlpha=1-gone;
    if(s.flash>.1){ctx.shadowColor='#fff48c';ctx.shadowBlur=34}
    art(3,bx,by,177+26*s.flash+13*Math.sin(s.t*4),gone*6+.046*Math.sin(s.t*6));
    ctx.restore();
    if(!s.boss)return;
    for(let j=0;j<3;j++){
      const x=bx+(j-1)*38;
      line([[x-14,by-87],[x+14,by-87]],'#072845',14);
      line([[x-13,by-87],[x+13,by-87]],j<s.boss?'#ff5a34':'#456582',8);
    }
    const o=s.orb;
    if(!o)return;
    const t=clamp(1-(o.at-s.b)/4.55,0,1);
    const [px,py]=point(z0,o.x*2,1.02);
    const back=o.used?Math.min(1,(s.t-o.returned)*4):0;
    if(back===1)return;
    const k=t*(1-back),x=bx+(px-bx)*k,y=by+(py-by)*k;
    const bright=o.warn||o.used;
    const c=bright?'#ffd225':'#ff432d',r=14+k*22;
    ctx.save();ctx.shadowColor=c;ctx.shadowBlur=20;
    line([[x,y],[x+(bx-px)*.12,y+(by-py)*.12]],c,15);
    ellipse(x,y,r+3,r+3,'#fffac9');
    ellipse(x,y,r,r,bright?'#ff9b11':'#a52637');
    ellipse(x,y,r*.79,r*.79,c);
    ellipse(x-r*.29,y-r*.38,r*.23,r*.13,'#fffde0',-.58);
    ctx.restore();
    if(bright&&!o.used){
      ctx.beginPath();ctx.arc(x,y,r+7+(1-t)*50,0,pi*2);ctx.strokeStyle='#fff491';ctx.lineWidth=3;ctx.stroke();
      label('擊',x,y+9,26,'#fff');
    }else if(!o.used)label('!',x,y+8,24,'white');
  }
  function blade(){
    const a=s.slash;
    if(a){
      const q=1-a.life/.29,flying=a.kind==='blade',dive=a.kind==='slam';
      const [x,y,,k]=point(z0+q*(flying?23:10),a.x*(flying?2:1),dive?0:1+a.y);
      const r=k*(flying?1.24:2+q*3);
      ctx.save();ctx.globalAlpha=1-q*q;ctx.translate(x,y);ctx.rotate(roll);
      ctx.shadowColor=dive?'#ffce27':'#00eaff';ctx.shadowBlur=13;
      for(let n=0;n<2;n++){
        ctx.beginPath();
        ctx.ellipse(0,n*14,r,r*(flying?.56:.23),0,flying?pi:0,pi*2);
        ctx.strokeStyle=n===0?'#fff':dive?'#ffcc23':'#29edff';ctx.lineWidth=n===0?7:4;ctx.stroke();
      }
      ctx.restore();
    }
    for(const p of s.sparks){
      const t=1-p.life/.42;
      for(const slot of p.x){
        const [x,y,,f]=point(Math.max(z0,p.z*10),slot*2,1);
        ctx.save();ctx.globalAlpha=1-t;
        for(let i=0;i<16;i++){
          const a=i*2.4;
          const dx=f*t*(1+i%5)*Math.cos(a),dy=f*t*(4*Math.sin(a)-2+4*t);
          line([[x+dx*.4,y+dy*.4],[x+dx,y+dy]],['#ffe13b','#fff','#5ffbff'][i%3],f*.18);
        }
        ctx.restore();
      }
    }
  }
  const pops=[];
  function pulse(kind,text,n){
    if(kind==='beat')return;
    if(n||kind==='miss'||kind==='burst'||kind==='won'){
      pops.push({kind,n,life:0,x:s?point(z0,s.x*2)[0]:195,y:s?point(z0,s.x*2,s.y*2.5)[1]:620});
      if(['perfect','burst','smash','miss','kick','counter','slam','sweep'].includes(kind))kick=1;
    }
  }
  function draw(state,dt,end){
    s=state;z0=s.b*10;h0=height(z0);kick=Math.max(0,kick-dt*6);
    yaw=(path(z0+6)-path(z0-6))/12;
    pitch=(height(z0+5)-height(z0-5))/10*.78;
    bank+=(s.wall-bank)*Math.min(1,dt*7);
    focus+=(Number(s.air>0)*s.y-focus)*Math.min(1,dt*11);
    roll=reduced?0:clamp((path(z0+16)-path(z0)-yaw*16)*.047+s.dx*.009+bank*.115,-.27,.27);
    cp=Math.cos(roll);sp=Math.sin(roll);
    cx=s.x*1.02;
    zoom=reduced?452:457-41*Math.min(1,s.power*2)-16*s.fast-11*kick;
    horizon=251+pitch*120-focus*14+(reduced?0:Math.sin(s.t*51)*7*kick);
    sea();stage();ctx.clearRect(0,0,390,844);
    if(s.b<108 || (s.down && s.b-s.down>2.5)){
      const near=clamp((s.b-147)/5,0,1);
      const [gx]=point(z0+15,s.b>146?0:2.28*Math.sin(s.t*1.65));
      const gy=211+Math.sin(s.t*5)*9+near*198;
      if(s.b<149)art(2,clamp(gx,62,328),gy,99+near*70+60*Math.max(0,1-s.t),Math.sin(s.t*5)*.08);
      else if(s.end!=='won')art(0,195+Math.sin(s.t*5)*(1-near)*89,gy+near*47,90+near*24,-.19+Math.sin(s.t*7)*.15);
    }
    extras();fight();blade();
    if(!reduced){
      for(let i=0;i<36;i++){
        const m=(i*.618+s.t*(s.power?3.7:1.8))%1;
        const a=i*2.4,r=(.5+.55*m),u=Math.cos(a)*251,v=Math.sin(a)*550;
        line([[195+u*r,333+v*r],[195+u*(r+.17),333+v*(r+.17)]],s.power?'#fff386ba':s.fast?'#efffff95':'#ffffff52',s.power?3:1.5);
      }
    }
    player(end);
    for(let j=pops.length-1;j>=0;j--){
      const p=pops[j];p.life+=dt;const t=p.life/.68;
      if(t>1){pops.splice(j,1);continue}
      ctx.globalAlpha=Math.min(1,(1-t)*3);
      if(p.n)label('+'+p.n,clamp(p.x+(p.x<195?1:-1)*65,55,335),p.y-64-107*t,p.n>=200?34:23,p.n>=200?'#fff566':'white');
      if(!reduced&&p.kind!=='clear')for(let i=0;i<22;i++){
        const a=i*2.4,d=(i%7+4)*25*t;
        const x=p.x+d*Math.cos(a),y=p.y-61+d*Math.sin(a)+t*t*121;
        ctx.save();ctx.translate(x,y);ctx.rotate(i+t*7);
        if(p.kind==='smash'&&i%2===0){
          ctx.fillStyle='#9b4616';ctx.fillRect(-12,-4,24,9);
          ctx.fillStyle='#ffbd57';ctx.fillRect(-11,-4,22,5);
        }else{
          ctx.fillStyle=['#ffe50b','white','#ff8820','#22f2fa'][i%4];
          ctx.fillRect(-4,-3,9,13);
        }
        ctx.restore();
      }
      ctx.globalAlpha=1;
    }
    if(s.power||s.pain){
      ctx.save();ctx.lineWidth=12;ctx.shadowBlur=29;
      ctx.shadowColor=ctx.strokeStyle=s.pain?'#ff462d':'#ffda2d';
      ctx.strokeRect(0,0,390,844);ctx.restore();
    }
  }
  return {draw,pulse,reset(){pops.length=0;kick=bank=focus=0}};
}
