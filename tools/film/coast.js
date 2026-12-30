/* 《过岬》  24 s / 720 帧。全部景物由下列几何与波形绘制。 */
(() => {
  "use strict";
  const W=1280, H=720, Y=385, SUN=356, LIGHT=1014;
  const {sin,cos,exp,PI,min,max,pow}=Math;
  const lerp=(a,b,u)=>a+(b-a)*u;
  const rgba=(r,g,b,a=1)=>"rgba("+[r,g,b,a].join(",")+")";
  let state=134, g;
  function rand(){state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296}
  function layer(w=W,h=H){
    const c=document.createElement("canvas"); c.width=w; c.height=h; return c;
  }
  function use(c){g=c.getContext("2d"); g.lineJoin="round"; g.lineCap="round"}
  function rect(x,y,w,h,ink){g.fillStyle=ink; g.fillRect(x,y,w,h)}
  function oval(x,y,rx,ry,ink){
    g.fillStyle=ink; g.beginPath(); g.ellipse(x,y,rx,ry,0,0,2*PI); g.fill();
  }
  function poly(p,ink){
    g.fillStyle=ink; g.beginPath(); g.moveTo(p[0],p[1]);
    for(let i=2;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);
    g.closePath();g.fill();
  }
  function line(x,y,r,s,width,ink){
    g.strokeStyle=ink;g.lineWidth=width;g.beginPath();g.moveTo(x,y);g.lineTo(r,s);g.stroke();
  }
  function path(commands,ink){g.fillStyle=ink;g.fill(new Path2D(commands))}
  function linear(x,y,r,s,...colors){
    const f=g.createLinearGradient(x,y,r,s);
    colors.forEach((color,i)=>f.addColorStop(i/(colors.length-1),color));
    return f;
  }
  function glow(x,y,r,a,b){
    const f=g.createRadialGradient(x,y,1,x,y,r);
    f.addColorStop(0,a);f.addColorStop(1,b);rect(x-r,y-r,2*r,2*r,f);
  }
  function noise(amplitude){
    const {width:w,height:h}=g.canvas;
    const raw=g.getImageData(0,0,w,h),d=raw.data;
    for(let i=0;i<d.length;i+=4){
      if(!d[i+3]) continue;
      const a=(rand()+rand()-1)*amplitude;
      d[i]+=a;d[i+1]+=a;d[i+2]+=a;
    }
    g.putImageData(raw,0,0);
  }
  // 分段山脊，在较近的山坡上增加细密、稳定的剪影起伏。
  function ridge(points,color,weight,seed){
    let p=[-10,Y+2];
    for(let i=0;i<points.length-2;i+=2){
      const [x0,y0,x1,y1]=points.slice(i,i+4);
      for(let x=x0;x<x1;x+=2){
        let y=lerp(y0,y1,(x-x0)/(x1-x0));
        y+=weight*(.75*sin(x*.065+seed)+.36*sin(.19*x)+.21*sin(.37*x)+.36*(rand()-.5));
        p.push(x,y);
      }
    }
    p.push(W+10,Y+2);
    poly(p,color);
  }
  function sky(){
    rect(0,0,W,Y+2,linear(0,0,0,Y,"#80adc2","#afd0d9","#dfe3d7","#ffe7bf"));
    glow(SUN,230,370,"#ffe1adbc","#ffead800");
    // 高层云被风拉长，云底取暖色。
    for(const [x,y,w,h] of [[31,128,363,17],[134,180,430,14],[587,110,311,10],
      [750,207,364,19],[1187,157,301,24],[659,235,254,6],[321,272,380,8]]){
      for(let i=0;i<48;i++){
        const q=rand()*2-1,k=1-q*q;
        oval(x+w*q*.42,y+h*(rand()-.6)*k-5*q,w*(.02+.19*rand())*k,
              (1+rand()*h*.34)*k,rgba(255,250,228,.025+.052*rand()));
      }
    }
    glow(SUN,230,167,"#fff3cfae","#ffefa400");
    oval(SUN,230,35,35,"#fff9de");
    ridge([-6,244,90,269,148,294,203,301,283,333,374,331,442,300,488,310,574,265,
           641,288,749,245,811,265,862,241,928,258,1002,245,1090,288,1228,249,1290,274],
          linear(0,255,0,Y,"#a6bfc7","#e5d7bc"),4,2.5);
    ridge([-6,290,108,294,181,324,274,338,360,356,420,330,452,326,528,307,591,324,
           657,302,745,321,814,292,894,296,985,278,1103,325,1290,337],
          linear(0,292,0,Y,"#85aab7","#c4cfc5"),3.6,.2);
    ridge([-6,263,35,267,90,296,163,302,238,341,282,349,355,375,407,374,475,360,
           513,342,587,350,649,333,698,343,790,313,848,324,887,292,961,316,1116,349,1290,361],
          linear(0,258,0,Y,"#628c9c","#a2bdbd"),3.4,1.6);
    ridge([-6,289,55,306,82,324,117,329,174,365,211,375,247,376,301,385,480,389,
           592,376,671,372,713,351,752,352,802,337,842,343,873,335,915,343,1009,365,1290,357],
          linear(0,285,0,Y,"#467385","#789fa5"),2.8,2.2);
    ridge([-6,330,33,347,73,368,124,377,150,383,319,390,658,388,726,375,785,373,
           816,364,869,351,936,343,975,368,1116,366,1290,371],"#587f89",2,6);
    glow(SUN,301,278,"#ffe3ab91","#fffbd800");
    rect(0,Y-24,W,26,linear(0,Y-24,0,Y,"#fff9dc00","#fff1cf24"));
    noise(8);
  }
  function pine(x,y,h,color){
    line(x,y,x-.04*h,y-h,h*.028,"#364944");
    for(let i=0;i<11;i++){
      const q=i/11,w=h*(.27-.09*rand())*(1-q);
      const v=y-h*(.23+q*.74),c=x-.04*h*q;
      poly([c,v-h*.29*(1-q),c+w,v,c+.3*w,v-.026*h,c+.48*w,v+.02*h,c-w*1.1,v+.03*h],color);
    }
  }
  function house(x,y,k,roof){
    g.save();g.translate(x,y);g.scale(k,k);
    rect(0,-32,65,33,"#d1c6a7");
    rect(0,-29,26,30,"#fff1c9");
    poly([-3,-30,13,-46,29,-30], "#fff1c9");
    poly([13,-46,53,-46,69,-29,28,-29],roof);
    line(-3,-30,13,-46,3,"#a34932");line(13,-46,29,-30,3,"#a34932");
    rect(28,-29,37,3,"#727365");
    rect(44,-55,7,14,"#a86246");rect(43,-56,9,3,"#77473a");
    for(const a of [4,17,32,45,57]){rect(a,-21,5,8,"#547079");rect(a+2,-21,1,8,"#baa986")}
    rect(10,-13,6,14,"#495f61");rect(0,-3,65,4,"#746b58");
    g.restore();
  }
  function tower(){
    g.save();g.translate(LIGHT,281);
    const dark="#263f49", brick="#ae3e26";
    // 塔身锥度、明暗交界、窗洞和塔基。
    poly([-32,3,-19,-144,19,-144,32,3],
      linear(-28,0,26,0,"#ffeac6","#fff6dd","#ede4cb","#b4b9aa","#849d9b"));
    poly([-25,-72,-22,-110,22,-110,25,-72],
      linear(-26,0,24,0,"#f78752","#e45937","#cf442a","#a23b2e","#793229"));
    poly([-20,-136,-19,-145,19,-145,21,-126], "#5b6b67aa");
    poly([-33,2,-31,-8,31,-8,33,2], "#7c8780");
    for(const y of [-121,-91,-58,-33]){
      rect(-3,y,6,10,"#faf1d089");rect(-2,y,5,9,dark);rect(-1,y+1,1,6,"#829997");
    }
    path("M -8,1 V -15 A 7,7 0 0 1 6,-15 V 1 Z", dark);
    rect(-6,-15,9,16,"#714e3b");rect(-5,-14,2,15,"#b97649");
    poly([-26,-146,26,-146,19,-137,-19,-137],"#53666a");
    rect(-32,-150,64,5,dark);
    for(let j=-30;j<=30;j+=6)rect(j,-163,1.5,14,dark);
    rect(-31,-164,62,2,dark);rect(-30,-158,60,1,dark);
    rect(-17,-175,34,25,dark);
    rect(-15,-175,30,19,linear(-15,0,16,0,"#bd7542","#ffe3a0","#ffd36a","#af5325"));
    for(let j=-16;j<=16;j+=8)rect(j,-175,1.4,19,dark);
    rect(-22,-179,44,4,dark);
    poly([-23,-179,-8,-191,8,-191,23,-179],brick);
    poly([-20,-180,-7,-191,0,-191,-3,-180],"#ea7950");
    rect(-5,-196,10,5,dark);line(0,-196,0,-209,1.8,dark);oval(0,-209,2.2,2.2,dark);
    g.restore();
  }

  function coast(){
    for(const [x,y,h] of [[934,318,29],[947,307,19],[1132,289,44],[1146,302,65],
      [1162,297,51],[1199,303,69],[1219,288,73],[1245,282,87],[1275,284,100]])
      pine(x,y,h,"#315357");
    house(1104,287,.67,"#a9442e");house(1041,285,1.02,"#c05031");tower();
    // 斜照的草甸与基岩。
    const land=[789,451,816,427,860,402,878,370,906,364,920,335,953,322,967,295,1001,275,1046,275,
     1080,279,1119,277,1152,266,1185,268,1226,246,1268,252,1290,246,1290,508,1204,511,1132,500,
     1099,503,1049,478,1002,479,946,462,929,472,867,450];
    poly(land,"#314c55");
    const facets=[
      ["#496267",789,451,828,425,867,396,884,373,921,349,909,397,877,419,863,450],
      ["#b3a680",789,451,832,415,852,411,878,375,897,366,882,396,856,419,826,427],
      ["#2a454d",834,449,866,420,873,413,904,399,925,347,968,346,939,398,929,442,916,464],
      ["#6d7d72",891,403,934,327,983,315,962,369,927,404,912,448,889,456,914,406],
      ["#b39b73",913,363,926,332,983,312,970,341,943,356,941,368,925,375,942,343],
      ["#39535b",956,366,980,322,1007,299,1039,326,1002,373,984,379,955,421,926,444],
      ["#70857a",939,438,961,395,990,358,1065,314,1098,329,1064,353,1030,365,1037,379,982,409,960,441],
      ["#223e47",984,462,1026,397,1070,350,1134,290,1168,314,1104,381,1091,422,1026,459],
      ["#898c73",1025,413,1071,345,1103,329,1126,292,1153,294,1089,365,1071,372,1064,394],
      ["#526764",1110,402,1120,359,1155,292,1200,299,1166,361,1152,404,1130,422],
      ["#253f4b",1064,473,1116,409,1166,387,1177,342,1220,271,1290,270,1290,502,1206,509],
      ["#496566",1151,457,1186,373,1230,288,1270,280,1198,378,1194,405],
      ["#657365",1240,391,1260,313,1290,276,1290,357],
      ["#153644",1055,479,1077,461,1126,441,1178,462,1213,421,1290,416,1290,501,1202,507,1139,496],
      ["#61756a",989,473,1013,431,1039,418,1030,446,1008,463],
      ["#273f46",895,457,930,418,954,420,967,449,936,473]
    ];
    for(const [ink,...verts] of facets)poly(verts,ink);
    poly([881,368,914,340,946,318,972,290,1002,277,1050,274,1103,282,1147,268,1190,262,1232,253,1290,242,
      1290,297,1258,311,1218,313,1187,330,1148,305,1113,304,1070,333,1031,325,1012,313,972,328,926,339],
      linear(1055,261,1079,342,"#c4b778","#8d955e","#597053"));
    poly([885,367,954,312,1000,278,1049,276,1002,292,981,315,940,330],"#e5c876");
    poly([1069,332,1120,291,1160,284,1199,267,1290,246,1290,320,1261,294,1220,318,1174,299,1142,312,1124,304],"#365b4d");
    path("M1003,282 Q974,291 1003,300 T988,315 L983,317 Q1017,305 994,301 Q971,292 1003,282","#f2deb2");
    for(let j=0;j<25;j++){
      const x=907+rand()*401,y=321-(x-945)*.14+rand()*12;
      if(x>970&&x<1105)continue;
      const h=3+rand()*8;
      oval(x,y,h*1.3,h,"#435d46");oval(x-2,y-3,h*.95,h*.72,"#687541");
    }
    for(const x of [1170,1190,1203,1234,1251,1262,1282])pine(x,291+rand()*13,44+rand()*57,"#213f3e");
    for(let j=0;j<16;j++){
      const x=936+j*12,y=339-36*sin((x-908)*.009);
      if(j<4||j>8){
        line(x,y,x,y-9,1.7,"#545844");line(x,y-6,x+12,y-7-3*cos((x-908)*.009),1,"#545844");
      }
    }
    for(let j=0;j<1050;j++){
      const x=811+rand()*469,y=320+rand()*179;
      if(y>431+(x-890)*.11)continue;
      if(y<435-1.02*(x-811)+32*rand()||x>1260&&y<326)continue;
      const l=rand()*23;
      line(x,y,x-l*.55,y+l,.35+rand()*1.6,rand()<.46?"#efdba224":"#1d35442d");
    }
    for(const [x,y,w,h] of [[757,447,23,7],[805,445,41,17],[841,456,35,14],[891,462,63,19],
      [958,475,33,13],[1039,484,43,23],[1102,498,59,30],[1180,509,92,38],[1270,518,70,31]]){
      poly([x-w,y,x-.54*w,y-.57*h,x-.19*w,y-h,x+.4*w,y-.91*h,x+w,y,x+.2*w,y+4],"#203d49");
      poly([x-w,y,x-.54*w,y-.57*h,x-.19*w,y-h,x+.24*w,y-.91*h,x-.27*w,y-.48*h],"#73857c");
    }
    noise(13);
  }
  function boat(c,t){
    use(c);g.clearRect(0,0,c.width,c.height);
    g.save();g.translate(105,178);g.rotate(.026*sin(t*1.9)+.012*sin(3.3*t));
    const ink="#1f3545";
    line(4,-158,4,-12,2,ink);line(-58,-12,4,-151,.8,"#596569");line(4,-153,72,-14,.9,"#665849");
    path("M 3,-150 Q -20,-89 -56,-37 Q -34,-34 1,-37 Z",linear(-60,-98,4,-96,"#fff5ce","#fff4d6","#c5c4ab"));
    path("M 10,-139 L 67,-24 Q 34,-32 9,-31 Q 22,-84 10,-139",linear(8,-71,70,-100,"#fff8da","#ffe6ba","#eab782"));
    line(-59,-34,5,-34,2.2,"#6f664f");
    for(let j=0;j<4;j++)line(-47+j*11,-54-21*j,1,-52-21*j,.6,"#8c84644a");
    g.beginPath();g.moveTo(3,-155);g.quadraticCurveTo(-4,-160,-15,-154+1.6*sin(t*7));g.lineTo(3,-150);g.fillStyle="#c14626";g.fill();
    poly([-38,-13,-27,-24,-4,-24,8,-17,29,-18,33,-13],"#f8dca4");
    rect(-26,-22,13,5,ink);rect(-10,-22,8,5,ink);
    path("M -68,-17 Q 14,-10 79,-21 L 59,-1 Q -2,5 -53,0 Z",ink);
    path("M -68,-17 Q 14,-10 79,-21 L 75,-17 Q 19,-7 -66,-14 Z","#f6d283");
    path("M -57,-4 Q 0,-1 62,-5 L 58,-1 L -53,0 Z","#b34a2e");
    for(const x of [-43,-34,-25,-16])oval(x,-9,1.4,1.4,"#f1d39e");
    g.restore();
  }

  function gull(x,y,size,t){
    g.save();g.translate(x,y);
    const k=size/32,flap=sin(t*6.4)*(.5+.5*sin(t*1.3))-.15;
    g.scale(k,k);g.rotate(.085*sin(t*2));
    const edge="#36505c",white="#f8efd9";
    for(const side of [-1,1]){
      g.save();g.scale(side,1);
      const lift=flap*7-6,tip=flap*13-3;
      g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(6,lift-3,11,lift);g.lineTo(21,tip);g.lineTo(10,lift+2);g.lineTo(0,2);
      g.fillStyle=edge;g.fill();g.restore();
    }
    oval(1,0,4,1.5,white);line(1,1.4,6,1,1,edge);
    g.restore();
  }
  function beacon(t){
    const u=(t-17),x=LIGHT,y=115;
    g.save();
    g.translate(x,y);g.rotate(-.43+.04*u);
    const f=g.createLinearGradient(0,0,-790,0);
    f.addColorStop(0,rgba(255,234,168,.33*exp(-u*u*.19)));
    f.addColorStop(1,"#fff9d600");
    poly([-1,-1,-790,-44,-790,64,-1,2],f);g.restore();
    glow(x,y,26,"#ffbc497f","#ffc93500");
    glow(x,y,59,rgba(254,196,91,.38*exp(-u*u*.4)),"#ffc93500");
    oval(x,y,4+2*exp(-u*u),4+2*exp(-u*u),"#fff4be");
  }
  const skyLayer=layer(),land=layer(),ship=layer(210,194),water=layer(),tideline=layer();
  use(skyLayer);sky();use(land);coast();use(water);
  rect(0,Y,W,H-Y,linear(0,Y,0,H,"#84b5bc","#518e9a","#356f82","#275568","#173b51"));
  // 左岸水色由远处山脊的镜像加深。
  g.save();
  for(let y=0;y<125;y+=2){
    g.globalAlpha=.33*(1-y/125);
    g.drawImage(skyLayer,0,Y-y-2,W,2,-16+13*sin(1.3*y),Y+y,W+32,2);
  }
  g.restore();
  for(let j=0;j<700;j++){
    const d=rand(),x=rand()*W,y=Y+335*d*d;
    const a=.38*exp(-pow((x-SUN)/(60+d*178),2))*(1-d*.74);
    if(a>.01)oval(x,y,rand()*(3+d*68),.5+rand()*1.35,rgba(244,198,133,a));
  }
  // 沿海岸的实际高度逐列镜像，使倒影与远近不一的礁石接壤。
  use(tideline);g.scale(1,-1);
  for(let x=708;x<W;x+=2){
    const y=447+max(0,x-791)*.154;
    g.drawImage(land,x,y-118,2,118,x,-y-118,2,118);
  }
  const wavelets=Array.from({length:1050},()=>({
    x:rand()*(W+100)-50,d:rand(),phase:rand()*PI*2,f:.7+rand()*1.6,
    span:2+rand()*58,light:rand(),strength:.2+rand()*.8
  }));
  function reflection(image,x,y,sw,sh,h,k,t,fade,step=2){
    g.save();
    for(let q=0;q<h;q+=step){
      const d=q/h,dy=sh-q/k;
      const dx=(2+10*d)*(sin(q*.47+t*1.8)+.48*cos(q*1.03+t*2.1));
      g.globalAlpha=fade*(1-.77*d)*(.67+.3*sin(q*.56+t*1.2));
      g.drawImage(image,0,max(0,dy-step/k),sw,step/k,x+dx,y+q,sw*k,step+.5);
    }
    g.restore();
  }
  function sea(t){
    g.drawImage(water,0,0);
    g.save();
    for(let y=444;y<630;y+=2){
      const q=(y-444)/186;
      const shift=(3+12*q)*(sin(y*.47+t*1.8)+.48*cos(y*1.03+t*2.1));
      g.globalAlpha=.80*(1-q)*(.7+.28*sin(y*.56+t*1.2));
      g.drawImage(tideline,700,y,580,2,700+shift,y,580,2.6);
      if(shift<0)g.drawImage(tideline,1263,y,17,2,W+shift,y,17,2.6);
    }
    g.restore();
    for(const wave of wavelets){
      const {x,d,phase,f,span,light,strength}=wave,u=f*t+phase;
      const xx=x+(1+d*7)*sin(.7*u),yy=Y+332*d*d+sin(u)*d;
      const gleam=exp(-pow((x-SUN)/(35+d*105),2))*(1-.87*d);
      const a=(1+.76*cos(u))*strength;
      const w=(1+d*span)*(.83+.25*sin(u+.6));
      if(gleam>.20&&light>.33){
        oval(xx,yy,w*.58,.50+d*1.09,rgba(255,235,177,min(.96,gleam*1.95*a)));
      }else{
        const col=light>.60?rgba(225,252,245,a*(.13+.2*(1-d))):rgba(15,50,70,a*.17);
        oval(xx,yy,w,.39+d*1.52,col);
      }
    }
    for(let j=0;j<115;j++){
      const q=j/115,z=Y+q*128,xx=SUN+sin(71*j)*(20+75*q),l=.5+.5*cos(j*3.2+t*(1+j%5*.37));
      oval(xx+3*sin(j+.9*t),z,1+l*(6+14*q),.45+q*.92,rgba(255,242,202,l*(1-q*.67)));
    }
    for(let j=0;j<12;j++){
      const x=(j*187+1.6*t)%1410-110;
      line(x,Y+3+j*.92,x+53+21*sin(j*6+t*.4),Y+3+j*.92,.68,"#fff3d383");
    }
  }
  function draw(t,canvas){
    boat(ship,t);use(canvas);
    g.drawImage(skyLayer,0,0);sea(t);g.drawImage(land,0,0);beacon(t);
    for(let j=0;j<132;j++){
      const k=j%9,x=775+(j*71)%532+5*cos(t*1.64+j),y=447+max(0,x-817)*.154+k+2*sin(j+t);
      const a=.3+.25*sin(t*1.6+j);
      oval(x,y,1+5*(1+cos(t+j)),.68,rgba(215,242,225,a));
    }
    for(let j=0;j<3;j++){
      const a=j*2.7;
      gull(118+t*39.5-j*46,187+132*exp(-pow((t-8)/3.6,2))-j*26+10*sin(.64*t+a),27-j*5,t+a);
    }
    for(let j=0;j<4;j++)gull(511+j*26+t*14.7,151+19*sin(t*.6+j*.6)-j*9,9+j%3*2,t+j*3);
    const size=1-.009*t;
    const bx=225+30*t-.455*t*t,by=504-1.55*t+1.13*sin(t*2.2)+.45*sin(t*4.5);
    for(let j=0;j<88;j++){
      const d=((j/88+.29*t)%1),y=by+2+6*sin(51*j)*d;
      oval(bx-49*size-118*d,y,1+3.5*sin(j+t)**2,.7+sin(t+j)**2,rgba(236,243,222,.44*(1-d)));
    }
    reflection(ship,bx-105*size,by+2,210,179,106*size,size,t,.62,2);
    g.drawImage(ship,bx-105*size,by-178*size,210*size,194*size);
    for(let j=0;j<25;j++){
      const d=(.19*t+j/25)%1;
      oval(bx+(65-122*d)*size,by+sin(j+t)*2,1+5*d,.66,rgba(237,242,224,.26+.2*cos(j+t)));
    }
    // 近景系泊浮标随浪升沉，灯塔的暖色在海上出现第二次。
    const x=517+1.4*sin(.88*t),y=553+1.9*sin(t*2.2+1.6);
    oval(x,y+3,26,3,"#163d4d85");
    for(let j=2;j<17;j++)oval(x+4*sin(t*2+j),y+j*1.9,11-j*.56,.82,rgba(246,112,52,.34-j*.018));
    g.save();g.translate(x,y);g.rotate(.106*sin(t*2.2));
    poly([-11,-3,-5,-14,5,-14,12,-3,10,2,-9,2],"#bd4225");
    poly([-11,-3,-5,-14,-1,-14,-4,-3],"#f49352");
    rect(-7,-10,14,3,"#f0d7a1");rect(-2,-25,4,11,"#293f43");rect(-3,-28,6,5,"#e57641");
    rect(-12,-3,24,4,"#212f38");g.restore();
    oval(x-12,y+2,8,.75,"#eeeecd");oval(x+14,y+2,10,.8,"#fff5d387");
  }
  const screen=document.querySelector("canvas");
  window.frame=(number)=>{draw(number/30,screen);return screen.toDataURL("image/png").split(",")[1]};
  draw(0,screen);
})();
