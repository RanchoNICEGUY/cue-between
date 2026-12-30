// 每次变更或换窗口时才重绘画布。逐帧更新的指针独立于轨道。
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const rail=$('rail'), canvas=$('timeline'), seek=$('seek');
  const ctx=canvas.getContext('2d'), knob=$('needle'), zoom=$('viewSpan');
  const {format}=window.CueTime;
  const {paint}=window.CueArt;
  let state=null, start=0, stop=0, focus=false, current=0;
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const colors=window.matchMedia('(forced-colors: active)');
  function updateScope(time,force) {
    if (!state) return;
    const span=Math.min(state.duration,state.duration>180000?30000:8000);
    const step=focus && span<state.duration;
    if (step && (force||time<start||time>stop)) {
      start=clamp(time-Math.round(span*.35),0,state.duration-span);
      stop=start+span;
    } else if (!step) {
      start=0;stop=state.duration;
    } else return;
    seek.min=start;seek.max=stop;
    zoom.disabled=span>=state.duration;
    zoom.setAttribute('aria-pressed',String(Boolean(step)));
    zoom.title=step?'还原整条时间轴':'放大当前时间段';
    zoom.setAttribute('aria-label',zoom.title);
    paint(zoom,step?'zoomOut':'zoom');
    draw();
  }
  function draw() {
    if (!state||stop<=start||!ctx) return;
    const w=rail.clientWidth,h=rail.clientHeight;
    if (!w||!h) return;
    const dpr=clamp(window.devicePixelRatio||1,1,3);
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const span=stop-start, scale=w/span;
    const step=[100,200,250,500,1000,2000,3000,5000,10000,15000,30000,60000,120000,300000,600000,900000,1800000,3600000,7200000,14400000,28800000,57600000,115200000].find(n=>n*scale>=(stop>=3600000?86:55)) || span;
    ctx.font='11px ui-monospace, SFMono-Regular, Consolas, monospace';
    const ink=colors.matches?'CanvasText':'#526674';
    ctx.fillStyle=colors.matches?'Canvas':'#fff';
    ctx.fillRect(0,0,w,h);
    ctx.fillStyle=colors.matches?'CanvasText':'#e7edf1';
    ctx.fillRect(0,29,w,27);
    for (let t=Math.ceil(start/step)*step;t<=stop;t+=step) {
      const x=Math.round((t-start)*scale);
      const text=format(t,'short').replace(/\.000$/,'').replace(/(\.\d+?)0+$/,'$1');
      const tw=ctx.measureText(text).width;
      ctx.fillStyle=ink;
      ctx.fillText(text,clamp(x-tw/2,0,w-tw),14);
      ctx.fillRect(clamp(x,0,w-1),19,1,6);
      for (let j=1;j<=3;j++) {
        ctx.fillStyle=colors.matches?'CanvasText':'#bcc9d1';
        ctx.fillRect(Math.round(x+j*step*scale/4),22,1,3);
      }
    }
    const {cues,analysis,selected}=state;
    function segment(i) {
      const q=cues[i];
      if (!q||q.end<=start||q.start>=stop) return;
      const x=Math.max(0,(q.start-start)*scale), right=Math.min(w,(q.end-start)*scale);
      const width=Math.max(1,right-x-1.25), chosen=i===selected;
      ctx.fillStyle=colors.matches?(chosen?'Highlight':'Canvas'):(chosen?'#115976':'#c1dbe7');
      if (typeof ctx.roundRect==='function') {
        ctx.beginPath(); ctx.roundRect(x,29,width,27,Math.min(4,width/2));ctx.fill();
      } else ctx.fillRect(x,29,width,27);
      if (analysis.issues[i].length) {
        ctx.fillStyle=colors.matches?'LinkText':'#a1391c';
        ctx.fillRect(x,53,width,3);
      }
      const label=String(i+1).padStart(2,'0');
      if (ctx.measureText(label).width+12<width) {
        ctx.fillStyle=colors.matches?(chosen?'HighlightText':'CanvasText'):(chosen?'white':'#284a5c');
        ctx.fillText(label,x+6,46);
      }
    }
    for (const index of analysis.order) {
      if (cues[index].start>=stop) break;
      if (index!==selected) segment(index);
    }
    segment(selected);
  }
  function track(time,force=false) {
    current=time;
    if (force||time<start||time>stop) updateScope(time,true);
    seek.value=String(time);
    seek.setAttribute('aria-valuetext',format(time,'short'));
    knob.style.left=(100*clamp((time-start)/(stop-start||1),0,1))+'%';
  }
  function refresh(next,time,reset=false) {
    state=next;
    if (reset||state.duration<=8000) focus=false;
    track(time,true);
  }
  zoom.addEventListener('click',()=>{focus=!focus;track(current,true);});
  if (typeof ResizeObserver==='function') new ResizeObserver(draw).observe(rail);
  else window.addEventListener('resize',draw);
  colors.addEventListener?.('change',draw);
  window.CueRail=Object.freeze({refresh,track});
})();
