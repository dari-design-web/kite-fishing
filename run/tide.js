'use strict';

// Ten metres per beat. The music, animation and contact planes share one clock.
const Surge=(()=>{
  const limit=(x,a,b)=>Math.min(b,Math.max(a,x));
  const walls=[{a:22,b:27,dir:1},{a:63,b:68,dir:-1},{a:96,b:101,dir:1}];
  const route=[
    [4,'fish',0],[8,'crab',-1],[11,'rope'],[14,'drum',-1,0],
    [17,'fish',1],[20,'fish',-1,0],[24,'drum',0,1],[27,'fish',-1,0,1],[28,'sea'],
    [31,'fish',1],[34,'crab',1],[37,'rope'],[39,'roof'],
    [42,'drum',0,-1],[45,'crab',-1],[48,'fish',0,1],[51,'drum',-1],
    [54,'wave'],[57,'fish',0],[60,'crab',1],[62,'drum',0,1],
    [65,'fish',0,-1],[68,'drum',-1,0,1],[69,'sea'],[72,'fish',-1],[75,'rope'],[77,'roof'],
    [81,'fish',-1,0,1],[85,'crab',-1],[88,'drum',0],[91,'wave'],
    [94,'fish',0,1],[98,'drum',0,1],[101,'fish',-1,0,1],[102,'sea'],[105,'crab',1],
    [119,'drum',1,0],[125,'fish',-1,0],[131,'rope'],[137,'crab',1],
    [143,'fish',-1,1],[149,'wave']
  ];
  const flight=1.08;
  function create(fx=()=>{},practice=false){
    const events=route.map(([b,type,...lanes])=>({b,type,lanes,x:null}));
    const s={b:0,t:0,x:0,aim:0,y:0,dx:0,air:0,rest:0,wall:0,wallAt:0,spent:-1,
      hits:0,pain:0,fast:0,rate:2.28,score:0,charge:0,power:0,grace:0,bursts:0,
      freeze:0,grazes:0,smashes:0,chain:0,peak:0,kicks:0,perfect:0,end:'',reason:'',
      hp:4,blade:0,slam:0,sweep:0,slash:null,sparks:[],cool:0,boss:3,round:0,orb:null,flash:0,down:0,hoops:0,
      rings:[[32,0],[44,1],[50,-1],[71,0],[79,0],[83,1],[87,-1],[90,1],[93,-1],[96,1],[103,0],[110,0],[121,-1],[127,1],[133,0],[139,-1],[145,0]].map(([b,x])=>({b,x})),
      index:0,events,notes:[],dive:false};
    s.practice=practice;
    if(practice){
      s.b=107;
      s.index=events.findIndex(e=>e.b>=108);
      for(const r of s.rings)r.used=r.b<s.b;
    }
    function earn(amount,add,kind,label){
      s.chain++;
      s.peak=Math.max(s.chain,s.peak);
      const n=Math.round(amount*(1+Math.min(10,s.chain-1)*.05));
      s.score+=n;
      fx(kind,label,n);
      if(s.power<=0 && s.b<108){
        s.charge+=add;
        if(s.charge>=100 && s.b>=96){s.charge=0;s.score+=600;fx('kick','終點衝刺！',600);s.fast=1.15}
        else if(s.charge>=100){
          s.charge=0;s.bursts++;s.power=4;
          // Bonus targets follow a slalom. A miss never costs health.
          s.notes=Array.from({length:8},(_,i)=>({b:s.b+2+i*1.13,x:[0,1,1,0,-1,-1,0,1][i],used:false}));
          fx('burst','黑鳶覺醒！撞金箱');
        }
      }
    }
    function strike(kind){
      const wide=kind!=='blade';
      const orb=s.orb;
      const early=!wide&&orb&&!orb.used&&!orb.warn;
      if(early && orb.early){
        if(!orb.locked)fx('early','連點太早，快閃！');
        orb.locked=true;
      }
      if(!wide&&s.cool>0){
        if(early)orb.early=true;
        return;
      }
      if(!wide)s.cool=.52;
      const charged=orb&&!orb.used&&!orb.locked&&orb.at-s.b<=2.05&&orb.at>s.b;
      s.slash={kind,x:s.x,life:.29,y:s.y};
      fx(kind);
      if(charged){
        orb.used=true;orb.returned=s.t;s.boss--;s.freeze=.08;
        s.score+=s.boss?500:1400;s.flash=.42;
        if(!s.boss){s.down=s.b;s.fast=1.25}
        fx('counter',s.boss?'反擊！還差 '+s.boss+' 下':'蟹船長落水！',s.boss?500:1400);
        return;
      }
      const before=s.smashes;
      const reach=kind==='sweep'?3.3:wide?3.05:s.b<4?4.05:3.05;
      for(const e of events){
        const d=e.b-s.b;
        if(e.b<s.b||e.broken||!['fish','drum','crab'].includes(e.type))continue;
        if(d>reach)break;
        const locations=e.type==='crab'?(e.x===null?[]:[e.x]):e.lanes;
        if(!locations.length)continue;
        if(!wide&&!locations.some(x=>Math.abs(x-s.x)<.64))continue;
        e.broken=true;
        s.smashes+=locations.length;s[kind]++;
        s.sparks.push({z:e.b,x:locations.slice(),life:.42});
        earn(wide?280:145,wide?13:8,'smash',kind==='sweep'?'旋翼橫掃！':wide?'俯衝震波！':'風刃命中！');
        if(!wide)break;
      }
      // Allow one early swing. A second tap on red after a miss leaves only a dodge.
      if(early&&!orb.locked&&before===s.smashes){
        orb.early=true;
        fx('early','等砲彈變金色！');
      }
    }
    function duel(prev){
      if(prev<108&&s.b>=108){
        s.hp=Math.min(4,s.hp+1);s.charge=0;s.power=0;s.notes=[];s.cool=0;
        fx('warning','蟹船長來了！');
      }
      if(s.b<108||s.b>=147||!s.boss)return;
      // Each cannonball locks once. Gold is a timed parry, red can still be dodged.
      const at=116+s.round*6;
      if(!s.orb && s.round<6 && s.b>=at-4.55){
        s.orb={at,x:s.x,used:false,warn:false};fx('warning');
      }
      if(!s.orb)return;
      const o=s.orb;
      if(!o.locked&&!o.warn&&at-s.b<=2.05){o.warn=true;fx('ready')}
      if(s.b>=at){
        if(!o.used){
          if(Math.abs(s.x-o.x)<.61&&s.y<.5){
            s.hits++;s.hp--;s.pain=.53;s.chain=0;
            fx('miss','被砲彈打中了！');
          }else fx('land','閃過了！金色時點按反擊');
          s.reason='等砲彈變金色，點一下畫面把它打回去。';
          if(!s.hp)s.end='lost';
        }
        s.round++;s.orb=null;
      }
    }
    function jump(kick){
      s.air=flight;s.dive=false;s.rest=0;
      if(kick){s.air=1.42;s.wall=0;s.aim=0;s.fast=.68;s.kicks++;earn(240,12,'kick','蹬牆飛越！');strike('sweep')}
      else fx('fly');
    }
    function aim(x){
      if(s.end)return;
      s.aim=limit(x,-1.18,1.18);
      if(s.wall && s.aim*s.wall<.45) jump(true);
    }
    function act(dir){
      if(s.end)return;
      if(dir==='tap'){strike('blade');return}
      if(dir==='up'){
        if(s.wall)jump(true);
        else if(!s.air && s.rest<.06)jump(false);
      }else if(dir==='down' && !s.wall && s.air && !s.dive){
        s.air=Math.min(s.air,.12);s.dive=true;fx('dive');strike('slam');
      }else if(dir==='left'||dir==='right')aim(Math.round(s.aim)+(dir==='left'?-1:1));
    }
    function contact(e){
      const ground=e.type==='sea'||e.type==='rope'||e.type==='wave';
      const ceiling=e.type==='roof';
      const gap=e.type==='crab'?Math.abs(s.x-e.x)-.53:Math.min(...e.lanes.map(x=>Math.abs(s.x-x)-.54));
      const high=s.y>(e.type==='wave'?.54:.42);
      const hit=ceiling?s.y>.4:!high&&(ground||gap<0);
      if(s.power>0){
        if(hit){s.smashes++;earn(320,0,'smash','破風！')}
        else earn(80,0,'clear');
      }else if(hit && s.grace>0){
        fx('land','羽翼護身！');
      }else if(hit){
        s.hp--;s.hits++;s.chain=0;s.pain=.53;s.fast=0;
        s.reason=ceiling?'飛過纜繩就下滑，收翅鑽過雨棚。':ground?'在黃箭頭前上滑，飛過'+({sea:'斷橋。',rope:'纜繩。',wave:'巨浪。'})[e.type]:e.type==='crab'?'水花一冒就拉開，螃蟹只會落在紅區。':'拖到空隙或上滑，飛過擋路的貨物。';
        fx('miss',ceiling?'快收翅！':ground?'飛得太低！':e.type==='crab'?'被夾到了！':'撞上貨物！');
      }else{
        const margin=ceiling?.4-s.y:high?s.y-(e.type==='wave'?.54:.42):gap;
        const close=(!ceiling||s.dive)&&margin<.245;
        if(close){
          const tight=margin<.115;
          s.grazes++;if(tight){s.perfect++;s.freeze=.079}
          s.fast=tight?.56:.32;
          earn(tight?420:220,tight?18:12,tight?'perfect':'graze',tight?'極限擦身！':'擦身！');
        }else earn(60,7,'clear',ground?'飛越！':ceiling?'俯衝穿越！':'');
      }
      if(!s.hp)s.end='lost';
    }
    function tick(dt){
      if(s.end)return;
      s.t+=dt;
      if(s.freeze>0){s.freeze-=dt;dt*=.32}
      const rate=2.24+.34*Math.min(s.b/98,1)+(s.power>0?.52:s.fast>0?.24:0)-.88*s.pain/.53;
      const prev=s.b;
      s.rate=rate;s.b+=dt*rate;
      if(Math.floor(s.b*2)>Math.floor(prev*2))fx('beat','',Math.floor(s.b*2));
      for(const key of ['pain','fast','power','rest','grace','cool','flash'])s[key]=Math.max(0,s[key]-dt);
      if(s.slash && (s.slash.life-=dt)<=0)s.slash=null;
      for(const p of s.sparks)p.life-=dt;
      while(s.sparks.length&&s.sparks[0].life<=0)s.sparks.shift();
      for(const ring of s.rings){
        if(!ring.used && ring.b<=s.b){
          ring.used=true;
          if(Math.abs(s.x-ring.x)<.55){
            s.hoops++;const heal=s.hoops%3===0&&s.hp<4;
            if(heal)s.hp++;
            s.score+=150;fx(heal?'heal':'ring',heal?'收集三環，補一心！':'',150);
          }
        }
      }
      duel(prev);
      if(!s.power && s.notes.length){s.notes=[];s.grace=.46;fx('fade','收翼，繼續追！')}
      const oldX=s.x;
      s.x+=limit(s.aim-s.x,-8.4*dt,8.4*dt);
      s.dx+=( (s.x-oldX)/dt-s.dx)*Math.min(1,dt*16);
      for(const w of walls){
        if(s.b>=w.a && s.b<w.b-1 && s.spent<w.a && s.x*w.dir>.80){
          s.wall=w.dir;s.wallAt=w.a;s.spent=w.a;s.air=0;s.aim=w.dir*1.14;
          fx('wall','踩穩了！');
        }
        if(s.wall && s.wallAt===w.a && s.b>=w.b){
          s.wall=0;s.aim=0;fx('land');
        }
      }
      if(s.air>0){
        s.air=Math.max(0,s.air-dt);
        if(!s.air){s.rest=.27;fx('land')}
      }
      const y=s.wall?.88:Math.min(1,s.air/(s.dive?.12:.27));
      s.y+=limit(y-s.y,-dt*10,dt*7.7);
      const e=events[s.index];
      if(e && e.type==='crab' && e.x===null && e.b-s.b<3.25){e.x=s.x;fx('splash')}
      if(e && s.b>=e.b){if(!e.broken)contact(e);s.index++}
      for(const n of s.notes){
        if(!n.used && s.b>=n.b){
          n.used=true;
          if(Math.abs(n.x-s.x)<.6){s.smashes++;earn(280,0,'smash','連破！')}
        }
      }
      if(!s.end && s.b>=147 && s.boss){s.end='lost';s.reason='還差 '+s.boss+' 次反擊！砲彈變金色再點，三次就能破防。'}
      if(!s.end && s.b>=152 && Math.abs(s.x)<.55){s.end='won';s.score+=500+s.hp*250}
      else if(!s.end && s.b>=155){s.reason='最後一段，把小鳶拖到中間接住帽子！';s.end='lost'}
      if(s.end)fx(s.end);
    }
    function hint(){
      if(s.end)return '';
      const e=events[s.index],z=e?e.b-s.b:99;
      if(s.b>=149)return '拖到中間，接住雨帽！';
      if(s.orb&&!s.orb.used)return s.orb.locked?'快拖開！這球只能閃避':s.orb.warn?'點一下！反彈砲彈':'準備！等砲彈變金色';
      if(s.b>=108&&s.b<112)return '金色時點一下，反擊三次';
      if(s.power>.5)return '撞金箱！左右拖動連破';
      if(s.wall)return s.b-s.wallAt<2.95?'沿牆跑，等箭頭亮':'往中間滑，旋翼橫掃！';
      if(s.b<.96&&!e.broken)return '點一下畫面，發射風刃';
      if(s.b<4&&!e.broken)return '點一下畫面，風刃破箱！';
      if(s.b<8 && s.b>=4.95 && !e.broken)return '左右拖動躲螃蟹，或點按反擊';
      if(s.b>=11 && s.b<14 && s.air && !e.broken)return '↓ 下滑俯衝，震碎油桶';
      if(s.b>28.3 && s.b<31)return '穿過三個金環補一心';
      if(s.b>77 && s.b<81 && !e.broken)return s.air?(z>3.05?'等箱子靠近再俯衝':'↓ 俯衝震碎整排！'):'↑ 上滑再下滑，俯衝破箱';
      if(e.type==='crab'&&e.x!==null&&z<=3.05&&!e.broken&&Math.abs(e.x-s.aim)<.54)return '紅區有螃蟹，快閃或點按！';
      if(z<2.15 && !s.air && ['rope','sea','wave'].includes(e.type))return '↑ 上滑飛過'+({rope:'纜繩',wave:'巨浪',sea:'斷橋'})[e.type];
      if(e.type==='roof'&&s.air)return '↓ 下滑收翅';
      for(const w of walls){
        if(s.b>w.a-2 && s.b<w.a+1.6 && s.spent<w.a)return w.dir>0?'靠右跑上牆 →':'← 靠左跑上牆';
      }
      return '';
    }
    return {s,aim,act,tick,hint};
  }
  return {limit,create,walls,flight};
})();
