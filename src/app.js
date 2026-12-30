// 句间 · 本地字幕校时台
(() => {
  'use strict';
  const K=window.CueTime, rail=window.CueRail, {paint,icon}=window.CueArt;
  const $=id=>document.getElementById(id);
  const on=(id,event,fn)=>$(id).addEventListener(event,fn);
  const click=(id,fn)=>on(id,'click',fn);
  const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
  const video=$('video');
  const stamp=ms=>K.format(ms,'short');
  const displayName=s=>s.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').slice(0,240);
  const sel=()=>doc.cues[selected];
  const PAGE_SIZE=64;
  let doc=K.read(window.COAST_SUBTITLES), saved=doc, selected=0, name='过岬.srt', sample=true;
  let mediaType='sample', mediaUrl='', mediaDuration=24000, mediaName='过岬 · 内置无声样片';
  let analysis=K.analyze(doc.cues,mediaDuration), page=0, onlyProblems=false;
  let current=0, duration=24000, running=false, frame=0, lastTick=0, auditionEnd=null;
  let muted=true, captions=true, messageTimer, draft=false, active=[], importing=false;
  const before=[],after=[], rows=new Map();
  const editable=['start','end','text'];
  // Tab 完成原生滚动后再比较。提示只换位置，不清空辅助技术正在读取的文本。
  function clearFocusArea() {
    const tip=$('toast'),focused=keyFocus();
    if (!focused||!tip.classList.contains('active')) return;
    const a=focused.getBoundingClientRect(),b=tip.getBoundingClientRect();
    if (a.left<b.right+5&&a.right>b.left-5&&a.top<b.bottom+5&&a.bottom>b.top-5) {
      const top=Math.max(18,Math.min($('surface').getBoundingClientRect().top+10,a.top-b.height-8));
      tip.style.insetBlock=tip.style.insetBlock?'':'max('+top+'px, env(safe-area-inset-top, 0px)) auto';
    }
  }
  function notify(text) {
    clearTimeout(messageTimer);
    $('toast').textContent=text;
    $('toast').style.insetBlock='';
    $('toast').classList.add('active');
    if (keyFocus()) requestAnimationFrame(clearFocusArea);
    messageTimer=setTimeout(()=>$('toast').classList.remove('active'),3500);
  }
  function showError(error) {
    notify(error instanceof Error?error.message:String(error));
  }
  function openBox(id,focus) {
    stopPlaying();
    if (document.body.classList.contains('theater')) theater(false);
    $(id).showModal();
    if (focus) $(focus).focus();
  }
  for (const btn of document.querySelectorAll('[data-close]')) {
    btn.addEventListener('click',()=>btn.closest('dialog').close('cancel'));
  }
  function changed() {return saved!==doc||draft;}
  // 仅接续键盘焦点。点击或触摸按钮后不强制拉回输入框。
  function keyFocus() {
    const el=document.activeElement;
    return el?.matches(':focus-visible')?el:null;
  }
  function focusNear(el) {
    if (!el||el.disabled||!document.hasFocus()) return;
    el.focus({preventScroll:true});
    el.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
  }
  // 先按字幕对象跟踪插入或排序前的原句。纯时间或文字编辑会替换对象。
  function rememberRow() {
    const row=keyFocus();
    if (!row?.matches('#list button[data-index]')) return;
    const prior=doc.cues,index=Number(row.dataset.index);
    return ()=>{
      if (row.isConnected||(document.activeElement&&document.activeElement!==document.body)) return;
      const exact=doc.cues.indexOf(prior[index]);
      const next=exact>=0?exact:prior.length===doc.cues.length?index:selected;
      focusNear(rows.get(next)||rows.get(selected)||rows.values().next().value||$(doc.cues.length?'search':'add'));
    };
  }
  let edited='text';
  function steps() {
    const from=keyFocus();
    $('undo').disabled=!before.length&&!draft;
    $('redo').disabled=!after.length||draft;
    $('dirty').hidden=!changed();
    $('apply').disabled=!draft;
    $('revert').hidden=!draft;
    if (from===$('undo')&&from.disabled) focusNear($('redo').disabled?$(edited):$('redo'));
    else if (from===$('redo')&&from.disabled) focusNear($('undo'));
    else if (!draft&&(from===$('apply')||from===$('revert'))) focusNear($(edited));
  }
  function historyState() {return {doc,selected};}
  function record(next,index=selected,resetFilter=false) {
    if (next===doc.cues) return;
    before.push(historyState());
    if (before.length>60) before.shift();
    after.length=0;
    doc={...doc,cues:next};
    selected=next.length?clamp(index,0,next.length-1):-1;
    if (resetFilter) clearFilter();
    refresh();
  }
  function moveHistory(source,destination,label) {
    const restore=rememberRow();
    if (draft) {
      const initial=doc;
      if (!commit()) return;
      // 例如 00:03.200 与 00:00:03.200 等值，只需恢复输入格式。
      if (doc===initial) {notify('已还原输入格式。');return;}
    }
    if (!source.length) return;
    stopPlaying(); destination.push(historyState());
    ({doc,selected}=source.pop());
    clearFilter();refresh();restore?.();
    notify(label);
  }
  function clearFilter() {
    onlyProblems=false;$('search').value='';page=0;
  }
  function refresh(reset=false) {
    const from=keyFocus();
    analysis=K.analyze(doc.cues,mediaDuration);
    duration=Math.max(1,mediaDuration||analysis.reach||5000);
    current=clamp(current,0,duration);
    $('duration').textContent=stamp(duration);
    $('duration').parentElement.classList.toggle('long',duration>=3600000);
    $('fileLabel').textContent=name;
    $('fileLabel').title=name;
    $('sampleTag').hidden=!sample;
    $('count').textContent=doc.cues.length;
    $('issues').textContent=analysis.count||'';
    for (const id of ['sync','save','audit']) $(id).disabled=!doc.cues.length;
    $('add').disabled=doc.cues.length>=K.MAX_CUES;
    populate();
    renderList(true);
    rail.refresh({duration,cues:doc.cues,analysis,selected},current,reset);
    timeline(current);
    if (from===$('remove')&&from.disabled) focusNear($('add'));
    else if (from===$('merge')&&from.disabled) focusNear($('text'));
  }
  function populate() {
    const q=sel();
    draft=false;
    $('index').textContent=q?selected+1:'—';
    $('editorTitle').firstChild.nodeValue=q?'编辑第 ':'尚无字幕';
    $('editorTitle').lastChild.nodeValue=q?' 句':'';
    $('index').hidden=!q;
    $('start').value=q?K.format(q.start):'';
    $('end').value=q?K.format(q.end):'';
    $('text').value=q?.text||'';
    $('text').placeholder=q?'写下这句字幕':'点击「加一句」或导入字幕';
    for (const id of [...editable,'split','markIn','markOut','remove','audition']) $(id).disabled=!q;
    $('merge').disabled=!q||selected===doc.cues.length-1;
    $('prev').disabled=selected<=0;
    $('next').disabled=!q||selected===doc.cues.length-1;
    clearErrors();meter();steps();
  }
  function clearErrors() {
    $('fieldError').textContent='';
    editable.forEach(id=>$(id).removeAttribute('aria-invalid'));
  }
  function meter() {
    const n=Array.from($('text').value.replace(/\s/g,'')).length;
    $('textMeter').textContent=sel()?n+' 字':'';
    try {
      const length=K.parse($('end').value)-K.parse($('start').value);
      $('length').textContent=length>0?(length/1000).toFixed(3)+' 秒':'';
    } catch { $('length').textContent=''; }
  }
  function fieldChanged(event) {
    if (event) edited=event.target.id;
    const q=sel();
    draft=!!q&&($('start').value!==K.format(q.start)||$('end').value!==K.format(q.end)||$('text').value!==q.text);
    clearErrors();meter();steps();caption();
  }
  function commit() {
    if (!draft) return true;
    let field='start';
    try {
      clearErrors();
      const start=K.parse($('start').value);
      field='end';
      const end=K.parse($('end').value);
      if (end<=start) throw new Error('结束时间必须晚于开始时间。');
      field='text';
      const cue=K.checkCue({...sel(),start,end,text:$('text').value});
      const prev=sel();
      if (start===prev.start&&end===prev.end&&cue.text===prev.text) populate();
      else record(K.insert(doc.cues,selected,1,[cue]));
      return true;
    } catch (e) {
      $('fieldError').textContent=e.message;
      $(field).setAttribute('aria-invalid','true');$(field).focus();
      return false;
    }
  }
  function node(tag,cls,text) {
    const el=document.createElement(tag);
    if (cls) el.className=cls;
    if (text!==undefined) el.textContent=text;
    return el;
  }
  function matches() {
    const term=$('search').value.trim().normalize('NFKC').toLocaleLowerCase('zh');
    const out=[];
    for (let i=0;i<doc.cues.length;i++) {
      if (onlyProblems&&!analysis.issues[i].length) continue;
      if (term&&!doc.cues[i].text.normalize('NFKC').toLocaleLowerCase('zh').includes(term)) continue;
      out.push(i);
    }
    return out;
  }
  function renderList(focusIndex=false) {
    const result=matches();
    const filtered=onlyProblems||$('search').value.trim();
    $('resultBar').hidden=!filtered;
    $('resultCount').textContent=(onlyProblems?'有问题的字幕 · ':'匹配 ')+result.length+' 句';
    const pages=Math.max(1,Math.ceil(result.length/PAGE_SIZE));
    if (focusIndex&&result.includes(selected)) page=Math.floor(result.indexOf(selected)/PAGE_SIZE);
    page=clamp(page,0,pages-1);
    $('pager').hidden=pages===1;
    $('pageNo').textContent=(page+1)+' / '+pages;
    $('earlier').disabled=page===0;
    $('later').disabled=page+1>=pages;
    $('none').hidden=!!result.length;
    $('list').hidden=!result.length;
    $('none').textContent=doc.cues.length?'没有匹配的字幕。':'还没有字幕，试试加一句。';
    rows.clear();
    const fragment=document.createDocumentFragment();
    for (const i of result.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE)) {
      const q=doc.cues[i],li=node('li'),btn=node('button');
      btn.type='button';btn.dataset.index=i;
      if (i===selected) btn.setAttribute('aria-current','true');
      const number=node('span','line-number',String(i+1).padStart(2,'0'));
      const when=node('span','stamp');
      when.append(stamp(q.start),icon('arrow'),node('span','sr','至'),stamp(q.end));
      const problem=node('span','line-tag',analysis.issues[i].join(' · '));
      const text=K.plain(q.text)||q.text;
      const wording=node('bdi','wording',text.length>600?Array.from(text).slice(0,550).join('')+'…':text);
      btn.append(number,when,problem,wording);
      btn.classList.toggle('is-now',active.includes(i));
      li.append(btn);fragment.append(li);rows.set(i,btn);
    }
    $('list').replaceChildren(fragment);
    if (focusIndex) revealSelection();
    else $('list').scrollTop=0;
  }
  function revealSelection() {
    const row=rows.get(selected),list=$('list');
    if (!row||list.clientHeight>=list.scrollHeight) return;
    const rect=row.getBoundingClientRect(),area=list.getBoundingClientRect();
    if (rect.bottom>area.bottom) list.scrollTop+=rect.bottom-area.bottom;
    if (rect.top<area.top) list.scrollTop-=area.top-rect.top;
  }
  function choose(i,focus=false) {
    const from=keyFocus();
    if (!doc.cues[i]||!commit()) return;
    stopPlaying();
    const last=rows.get(selected);
    last?.removeAttribute('aria-current');
    selected=i;
    if (!rows.has(i)) {
      if (onlyProblems||$('search').value.trim()) clearFilter();
      renderList(true);
    }
    rows.get(i)?.setAttribute('aria-current','true');
    populate();
    rail.refresh({duration,cues:doc.cues,analysis,selected},current);
    seek(sel().start);
    revealSelection();
    let editNow=false;
    if ((focus||!from)&&matchMedia('(max-width:840px)').matches && !document.body.classList.contains('theater')) {
      const top=$('editor').getBoundingClientRect().top, end=$('editor').getBoundingClientRect().bottom;
      if (top<0||end>window.innerHeight) {
        editNow=true;
        $('editor').scrollIntoView({block:'end'});
      }
    }
    if (focus) focusNear(editNow?$('start'):rows.get(i));
    else if (from===$('next')&&from.disabled) focusNear($('prev'));
    else if (from===$('prev')&&from.disabled) focusNear($('next'));
    if (sel().start>duration) notify('这句在视频结束之后，可编辑时间再预览。');
  }

  // 当前正在播放的字幕与正在编辑的句子分开，播放不会抢走光标。
  function caption() {
    let showing=active;
    if (draft&&sel()) {
      try {
        const a=K.parse($('start').value),b=K.parse($('end').value);
        showing=active.filter(i=>i!==selected);
        if (a<=current&&current<b) showing=[selected,...showing].slice(0,3);
      } catch { /* 输入未完成时继续预览上一个有效位置。 */ }
    }
    const next=captions?showing.slice().reverse().map(i=>K.plain(draft&&i===selected?$('text').value:doc.cues[i]?.text||'')).join('\n'):'';
    if ($('caption').textContent!==next) $('caption').textContent=next;
  }
  function timeline(ms) {
    current=clamp(Math.round(ms),0,duration);
    const previous=active;
    active=analysis.at(current);
    for (const n of previous) if (!active.includes(n)) rows.get(n)?.classList.remove('is-now');
    for (const n of active) if (!previous.includes(n)) rows.get(n)?.classList.add('is-now');
    $('now').textContent=stamp(current);
    rail.track(current);
    caption();
  }
  function seek(ms) {
    const next=clamp(Math.round(ms),0,duration);
    if (mediaType!=='none') {
      try {video.currentTime=next/1000;}
      catch { /* 在加载元数据后重试。 */ }
    }
    timeline(next);
    lastTick=performance.now();
  }
  function transport() {
    paint($('play'),running?'pause':'play');
    $('play').setAttribute('aria-label',running?'暂停':'播放');
    $('play').title=(running?'暂停':'播放')+' · 空格键';
    $('audio').disabled=mediaType!=='user';
    $('audio').title=mediaType==='user'?(muted?'开启视频声音':'静音'):(mediaType==='sample'?'内置样片无声':'未加载视频');
    $('audio').setAttribute('aria-label',$('audio').title);
    paint($('audio'),muted?'mute':'sound');
    video.muted=muted;
  }
  function stopPlaying() {
    running=false;auditionEnd=null;
    cancelAnimationFrame(frame);
    if (!video.paused) video.pause();
    transport();
  }
  let virtualStart=0, virtualBase=0, attempt=0;
  function tick(t) {
    if (!running) return;
    const ms=mediaType==='none'?virtualBase+(t-virtualStart)*Number($('speed').value):video.currentTime*1000;
    const end=auditionEnd??duration;
    if (ms>=end||video.ended&&mediaType!=='none') {
      stopPlaying();seek(end);return;
    }
    if (t-lastTick>=15) {timeline(ms);lastTick=t;}
    frame=requestAnimationFrame(tick);
  }
  async function play(until=null) {
    if (current>=duration) seek(0);
    const ticket=++attempt;
    running=true;auditionEnd=until;
    transport();lastTick=performance.now();
    virtualStart=lastTick;virtualBase=current;
    if (mediaType!=='none') {
      try { video.playbackRate=Number($('speed').value); await video.play(); }
      catch (e) {
        if (ticket===attempt&&running) {
          stopPlaying();
          notify('视频无法播放。请检查浏览器支持的编码，或只导入字幕。');
        }
        return;
      }
    }
    if (ticket===attempt&&running) frame=requestAnimationFrame(tick);
  }
  function togglePlayback() {
    if (running) stopPlaying();
    else if (commit()) play();
  }
  function previewOne() {
    if (!commit()||!sel()) return;
    if (sel().start>=duration) return notify('字幕在视频范围之外，请先调整时间。');
    stopPlaying();seek(sel().start);
    play(Math.min(duration,sel().end));
  }
  function theater(enable) {
    const last=document.body.classList.contains('theater');
    document.body.classList.toggle('theater',enable);
    for (const item of document.querySelectorAll('header,footer,.edit,.sheet,.skip')) item.inert=enable;
    const label=enable?'退出放大预览':'放大预览';
    $('expand').setAttribute('aria-label',label);$('expand').title=label;
    paint($('expand'),enable?'shrink':'expand');
    if (last!==enable) $('expand').focus({preventScroll:true});
  }
  function setMedia(kind,file,ms=0) {
    const old=mediaUrl;
    stopPlaying();
    mediaType=kind;muted=true;mediaUrl='';
    mediaDuration=kind==='sample'?24000:ms;
    mediaName=kind==='sample'?'过岬 · 内置无声样片':kind==='user'?displayName(file.name):'选择本地视频';
    current=0;
    if (kind==='sample') {
      video.poster='media/coast.jpg';video.src='media/coast.mp4';
    } else {
      video.removeAttribute('poster');
      if (kind==='user') {
        mediaUrl=URL.createObjectURL(file);video.src=mediaUrl;
      } else video.removeAttribute('src');
    }
    video.hidden=kind==='none';$('emptyVideo').hidden=kind!=='none';
    video.setAttribute('aria-label',kind==='sample'?'过岬，内置无声动画':mediaName);
    $('mediaName').textContent=mediaName;$('pickMedia').title=mediaName+' · 更换视频';
    video.load();transport();
    if (old) URL.revokeObjectURL(old);
  }
  on('video','loadedmetadata',()=>{
    if (mediaType==='none') return;
    if (!(video.duration>0&&video.duration*1000<=K.MAX)) {
      fallback('无法读取有效时长，已切换到纯字幕预览。');return;
    }
    const next=Math.round(video.duration*1000);
    if (next!==mediaDuration) {
      mediaDuration=next;
      updateMediaScope();
    }
    video.playbackRate=Number($('speed').value);
    if (!running) seek(current);
  });
  function updateMediaScope() {
    analysis=K.analyze(doc.cues,mediaDuration);
    duration=Math.max(1,mediaDuration||analysis.reach||5000);
    $('duration').textContent=stamp(duration);
    $('duration').parentElement.classList.toggle('long',duration>=3600000);
    $('issues').textContent=analysis.count||'';
    renderList(true);rail.refresh({duration,cues:doc.cues,analysis,selected},current,true);
    timeline(current);
  }
  function fallback(message) {
    if (mediaType==='none') return;
    setMedia('none');updateMediaScope();notify(message);
  }
  on('video','error',()=>{
    if (video.error&&mediaType!=='none') fallback('视频解码失败。字幕已保留，可继续校时或换一个视频。');
  });
  // 某些 WebKit 宿主会降低动画回调频率。以真实媒体时钟为准，不模拟视频进度。
  on('video','timeupdate',()=>{
    if (!running||mediaType==='none'||performance.now()-lastTick<120) return;
    const time=video.currentTime*1000, end=auditionEnd??duration;
    if (time>=end) {stopPlaying();seek(end);return;}
    timeline(time);lastTick=performance.now();
  });
  on('video','ended',()=>{if (running) {stopPlaying();timeline(duration);}});
  on('video','pause',()=>{if (running&&video.paused&&!video.ended&&mediaType!=='none') stopPlaying();});
  click('surface',togglePlayback);click('play',togglePlayback);
  click('audition',previewOne);
  click('prev',()=>choose(selected-1));click('next',()=>choose(selected+1));
  click('audio',()=>{muted=!muted;transport();});
  click('cc',()=>{captions=!captions;$('cc').setAttribute('aria-pressed',String(captions));caption();});
  click('expand',()=>theater(!document.body.classList.contains('theater')));
  on('seek','input',()=>{stopPlaying();seek(Number($('seek').value));});
  on('seek','keydown',e=>{
    if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key)) return;
    e.preventDefault();e.stopPropagation();stopPlaying();
    const dir=['ArrowLeft','ArrowDown'].includes(e.key)?-1:1;
    seek(e.key==='Home'?0:e.key==='End'?duration:current+dir*(e.shiftKey?1000:100));
  });
  on('speed','change',()=>{
    if (mediaType!=='none') video.playbackRate=Number($('speed').value);
    else {virtualBase=current;virtualStart=performance.now();}
  });

  // 逐句编辑。先校验整次操作，再写入可回退的版本。
  editable.forEach(id=>{
    on(id,'input',fieldChanged);
    on(id,'focus',stopPlaying);
  });
  click('apply',()=>{if (commit()) notify('已应用到当前字幕。');});
  click('revert',()=>{populate();caption();});
  click('undo',()=>moveHistory(before,after,'已撤销。'));
  click('redo',()=>moveHistory(after,before,'已重做。'));
  function mark(id) {
    stopPlaying();edited=id;$(id).value=K.format(current);fieldChanged();
  }
  click('markIn',()=>mark('start'));click('markOut',()=>mark('end'));
  click('split',()=>{
    const pos=$('text').selectionStart;
    if (!commit()||!sel()) return;
    stopPlaying();
    try {
      record(K.split(doc.cues,selected,current,pos),selected+1,true);
      notify('已从指针处分为两句。');
    } catch (e) {showError(e);}
  });
  click('merge',()=>{
    if (!commit()||!sel()) return;
    stopPlaying();
    try {record(K.merge(doc.cues,selected),selected,true);notify('已合并为两行字幕。');}
    catch (e) {showError(e);}
  });
  click('remove',()=>{
    if (!sel()) return;
    stopPlaying();
    const hadDraft=draft;
    const go=()=>{
      record(K.insert(doc.cues,selected,1,[]),selected,true);
      notify('已删除这句，可撤销。');
    };
    if (hadDraft||sel().notes?.length||sel().id||sel().settings) {
      confirmAction('删除当前这句？',hadDraft?'这句尚未应用的文字和时间会丢失。撤销只会恢复上次应用的内容。':'这句的标识、布局或附带注释也会移除。可通过撤销恢复。','删除这句').then(ok=>{if (ok) go();});
    } else go();
  });
  function addCue() {
    if (!commit()) return;
    stopPlaying();
    let start=current;
    const at=analysis.at(start);
    if (at.length&&sel()&&at.includes(selected)) start=sel().end;
    if (start>=K.MAX) return notify('时间轴已到上限，请把指针向前移动。');
    if (mediaDuration&&start>=duration) return notify('视频已结束，请把指针移到有空隙的位置。');
    const following=analysis.order.find(i=>doc.cues[i].start>start);
    const end=Math.min(mediaDuration||K.MAX,start+2000,doc.cues[following]?.start??K.MAX);
    if (end<=start) return notify('这个位置没有足够的显示时间。');
    const next=following??doc.cues.length;
    try {
      const cue={start,end,text:'新字幕',id:'',settings:'',notes:[]};
      record(K.insert(doc.cues,next,0,[cue]),next,true);
      seek(start);$('text').focus();$('text').select();
      if (analysis.issues[next]?.length) notify('新字幕与已有字幕重叠，可调整起止时间。');
    } catch(e){showError(e);}
  }
  click('add',addCue);
  on('list','click',e=>{
    const btn=e.target.closest('button[data-index]');
    if (btn) choose(Number(btn.dataset.index),e.detail===0);
  });
  on('search','input',()=>{page=0;renderList();});
  click('clear',()=>{clearFilter();renderList(true);$('search').focus();});
  function turn(delta) {
    page+=delta;renderList();
    const first=$('list').querySelector('button');
    if (first) first.focus();
  }
  click('earlier',()=>turn(-1));click('later',()=>turn(1));

  // 检查不会自动修剪。重叠在对白字幕中可以是有意设计。
  function report() {
    const {overlaps,unsorted,outside,count}=analysis;
    const text=[doc.cues.length+' 句，'+(count?count+' 句需要复核。':'未发现时间冲突。')];
    if (unsorted) text.push(unsorted+' 处开始时间倒序。');
    if (overlaps) text.push(overlaps+' 句与更早开始的字幕重叠。');
    if (outside) text.push(outside+' 句超过视频时长。');
    if (!mediaDuration) text.push('未载入视频，未检查视频时长。');
    $('report').textContent=text.join(' ');
    $('auditError').textContent='';
    $('filter').disabled=!count;
    $('sort').disabled=!unsorted;
    $('trim').disabled=!overlaps;
  }
  click('audit',()=>{if(commit()){report();openBox('auditBox');}});
  function resolve(trim) {
    try {
      const old=sel(), seq=K.ordered(doc.cues);
      const sorted=trim?K.trimOverlaps(doc.cues):seq;
      record(sorted,seq.indexOf(old),true);report();
      $('auditBox').close();
      notify(trim?'已排序并修剪重叠，可撤销。':'已按开始时间排序，可撤销。');
    } catch(e) {$('auditError').textContent=e.message;}
  }
  click('sort',()=>resolve(false));click('trim',()=>resolve(true));
  click('filter',()=>{
    clearFilter();onlyProblems=true;renderList();
    $('auditBox').close();$('list').querySelector('button')?.focus();
  });

  // 批量校时。预览与应用调用完全相同的变换。
  const byPoints=()=>document.querySelector('[name=method]:checked').value==='fit';
  function scope() {
    const last=doc.cues.length-1;
    switch ($('range').value) {
      case 'one':return [selected,selected];
      case 'rest':return [selected,last];
      case 'custom':return [Number($('first').value)-1,Number($('last').value)-1];
      default:return [0,last];
    }
  }
  let pending=null;
  function estimate() {
    const fit=byPoints();
    $('fitPane').hidden=!fit;$('shiftPane').hidden=fit;
    $('fromTo').hidden=$('range').value!=='custom';
    pending=null;$('doSync').disabled=true;
    $('estimate').textContent='';$('syncError').textContent='';
    try {
      const [start,end]=scope(), range=[start,end], old=doc.cues;
      const next=fit?K.sync(old,...['a','b','c','d'].map(id=>K.parse($(id).value)),range):
        K.shift(old,K.delta($('offset').value),range);
      const delta=next.reduce((n,q,i)=>n+Number(q.start!==old[i].start||q.end!==old[i].end),0);
      const summary=K.analyze(next,mediaDuration);
      const text=['调整 '+delta+' 句。', '第 '+(start+1)+' 句开始　'+stamp(old[start].start)+' → '+stamp(next[start].start), '第 '+(end+1)+' 句结束　'+stamp(old[end].end)+' → '+stamp(next[end].end)];
      if (summary.count) text.push('调整后有 '+summary.count+' 句需要复核时间。');
      $('estimate').textContent=text.join('\n');
      if (delta) {pending=next;$('doSync').disabled=false;}
    } catch(e) {$('syncError').textContent=e.message;}
  }
  click('sync',()=>{
    if (!commit()||!sel()) return;
    const a=doc.cues[analysis.order[0]].start,c=analysis.reach;
    $('first').max=$('last').max=doc.cues.length;
    $('first').value=selected+1;$('last').value=doc.cues.length;
    $('a').value=$('b').value=K.format(a);
    $('c').value=$('d').value=K.format(c);
    $('range').value='all';
    $('offset').value='+0.500';
    document.querySelector('[name=method][value=shift]').checked=true;
    estimate();openBox('syncBox','offset');$('offset').select();
  });
  on('syncBox','input',estimate);
  on('range','change',estimate);
  for (const [id,step] of [['minus',-100],['plus',100]]) click(id,()=>{
    try {
      const next=K.delta($('offset').value)+step;
      $('offset').value=(next>0?'+':'')+(next/1000).toFixed(3);
      estimate();
    } catch(e) {$('syncError').textContent=e.message;$('offset').focus();}
  });
  click('setB',()=>{$('b').value=K.format(current);estimate();});
  click('setD',()=>{$('d').value=K.format(current);estimate();});
  click('doSync',()=>{
    estimate();if (!pending) return;
    record(pending,selected,true);pending=null;
    $('syncBox').close();seek(sel().start);notify('已应用校时，可撤销。');
  });
  on('syncBox','close',()=>{if (!$('syncBox').open) pending=null;});

  // 文件只由浏览器的 File API 读取。先解析、验证，再替换工作区。
  function confirmAction(title,detail,action) {
    const dialog=$('confirmBox');
    $('confirmTitle').textContent=title;
    $('confirmNote').textContent=detail;
    $('confirm').textContent=action;
    return new Promise(resolve=>{
      dialog.addEventListener('close',()=>resolve(dialog.returnValue==='yes'),{once:true});
      dialog.returnValue='';
      dialog.showModal();
    });
  }
  click('confirm',()=>$('confirmBox').close('yes'));
  const canReplace=()=>!changed()||confirmAction('替换当前字幕？','有修改尚未导出。替换后无法恢复当前字幕和编辑历史。','继续替换');
  let pickedSub=null,pickedMedia=null;
  const videoFile=f=>f&&(f.type.startsWith('video/')||/\.(mp4|mov|ogv|m4v|mkv|webm|avi)$/i.test(f.name));
  const subFile=f=>f&&/\.(srt|vtt|webvtt)$/i.test(f.name);
  function pickSummary(resetFresh=true) {
    $('importError').textContent='';
    const fresh=!!pickedMedia&&!pickedSub;
    $('freshChoice').hidden=!fresh;
    if (resetFresh) $('fresh').checked=fresh&&sample&&!changed();
    $('encoding').disabled=!pickedSub;
    const labels=[];
    if (pickedSub) labels.push('字幕 '+displayName(pickedSub.name));
    if (pickedMedia) labels.push('视频 '+displayName(pickedMedia.name));
    $('picked').textContent=labels.join(' · ')||'可一次选择一份字幕和一个视频。字幕上限 4 MiB。';
    $('load').disabled=!(pickedSub||pickedMedia);
  }
  function openFiles(files=[],media=false) {
    $('subs').value='';$('media').value='';
    pickedSub=null;pickedMedia=null;
    $('encoding').value='auto';
    let issue='';
    for (const file of files) {
      if (subFile(file)&&!pickedSub) pickedSub=file;
      else if (videoFile(file)&&!pickedMedia) pickedMedia=file;
      else issue='每次可选择一个视频和一份 SRT 或 WebVTT 字幕，请重新选择。';
    }
    if (issue) pickedSub=pickedMedia=null;
    pickSummary();
    $('importError').textContent=issue;
    openBox('importBox',media?'media':files.length&&!issue?'load':'subs');
  }
  on('subs','change',()=>{pickedSub=$('subs').files[0]||null;pickSummary();});
  on('media','change',()=>{pickedMedia=$('media').files[0]||null;pickSummary();});
  click('open',()=>openFiles());click('pickMedia',()=>openFiles([],true));
  function probe(file) {
    return new Promise((resolve,reject)=>{
      if (!videoFile(file)) return reject(new Error('请打开浏览器支持的本地视频。'));
      const test=document.createElement('video'),url=URL.createObjectURL(file);
      const tidy=()=>{
        clearTimeout(timer);
        test.onloadedmetadata=null;test.onerror=null;
        test.removeAttribute('src');test.load();URL.revokeObjectURL(url);
      };
      const fail=()=>{tidy();reject(new Error('无法读取这段视频。请使用本机能播放的 MP4、MOV 或 WebM 视频。'));};
      const timer=setTimeout(fail,12000);
      test.onloadedmetadata=()=>{
        const ms=Math.round(test.duration*1000);
        if (!test.videoWidth||!test.videoHeight||!(ms>0&&ms<=K.MAX)) return fail();
        tidy();resolve(ms);
      };
      test.onerror=fail;test.preload='metadata';test.muted=true;test.playsInline=true;test.src=url;
    });
  }
  function replaceDocument(next,label,isSample) {
    doc=next;saved=next;
    selected=doc.cues.length?0:-1;sample=isSample;name=label;
    before.length=after.length=0;
    clearFilter();current=0;captions=true;$('cc').setAttribute('aria-pressed','true');
  }
  function busyImport(value) {
    importing=value;
    for (const id of ['subs','media','encoding','fresh','load']) $(id).disabled=value;
    for (const btn of $('importBox').querySelectorAll('[data-close]')) btn.disabled=value;
    $('load').textContent=value?'正在读取…':'打开文件';
    if (!value) $('encoding').disabled=!pickedSub;
  }
  on('importBox','cancel',e=>{if(importing)e.preventDefault();});
  on('importBox','close',()=>{
    // 旧弹窗的 close 事件可能晚于下一次 showModal，不能误清空新文件。
    if ($('importBox').open) return;
    pickedSub=pickedMedia=null;
    $('subs').value='';$('media').value='';$('picked').textContent='';
  });
  click('load',async()=>{
    if (importing||!(pickedSub||pickedMedia)) return;
    const sub=pickedSub,clip=pickedMedia;
    const fresh=clip&&!sub&&$('fresh').checked;
    const encoding=$('encoding').value;
    $('importError').textContent='';
    busyImport(true);
    try {
      let next=null;
      if (sub) {
        if (!subFile(sub)) throw new Error('请打开扩展名为 .srt 或 .vtt 的字幕文件。');
        if (sub.size>K.MAX_BYTES) throw new Error('字幕超过 4 MiB，请先拆分。');
        next=K.read(K.decode(await sub.arrayBuffer(),encoding));
      } else if (fresh) {
        next={kind:'srt',header:'WEBVTT',preamble:[],tail:[],cues:[]};
      }
      const length=clip?await probe(clip):0;
      if (next&&!await canReplace()) return;
      if (!next&&draft&&!commit()) {
        $('importBox').close();$('editor').scrollIntoView({block:'center'});
        notify('请先修正当前字幕或选择还原，再更换视频。');return;
      }
      if (next) replaceDocument(next,sub?displayName(sub.name):'新字幕.srt',false);
      if (clip) setMedia('user',clip,length);
      else if (mediaType==='sample') setMedia('none');
      refresh(true);
      seek(next?0:(sel()?.start??0));
      $('importBox').close();
      notify(next&&!doc.cues.length?'视频已打开，点「加一句」创建字幕。':'已在本机打开。');
    } catch (e) {$('importError').textContent=e.message;}
    finally {busyImport(false);}
  });
  click('reset',async()=>{
    stopPlaying();
    if (!await canReplace()) return;
    replaceDocument(K.read(window.COAST_SUBTITLES),'过岬.srt',true);
    $('speed').value='1';setMedia('sample');refresh(true);seek(0);
    window.scrollTo(0,0);
    if (keyFocus()===$('reset')) focusNear($('play'));
    notify('已打开内置示例。');
  });
  let dragDepth=0;
  const filesDragged=e=>Array.from(e.dataTransfer?.types||[]).includes('Files');
  function dropEnd() {dragDepth=0;$('drop').hidden=true;}
  document.addEventListener('dragenter',e=>{
    if (!filesDragged(e)) return;
    e.preventDefault();dragDepth++;
    if (!document.querySelector('dialog[open]')) $('drop').hidden=false;
  });
  document.addEventListener('dragleave',()=>{if (--dragDepth<=0) dropEnd();});
  document.addEventListener('dragover',e=>{if(filesDragged(e))e.preventDefault();});
  document.addEventListener('drop',e=>{
    if (!filesDragged(e)) return;
    e.preventDefault();dropEnd();
    if (document.querySelector('dialog[open]')) return;
    openFiles([...e.dataTransfer.files]);
  });
  window.addEventListener('blur',dropEnd);
  window.addEventListener('beforeunload',e=>{
    if (changed()) {e.preventDefault();e.returnValue=true;}
  });

  // 导出始终另存为副本。WebVTT → SRT 若有格式损失，保留未完整导出提示。
  let output=null;
  function prepare() {
    const kind=$('format').value;
    const incompatible=kind==='srt'&&K.metadata(doc);
    $('lossRow').hidden=!incompatible;
    $('bomRow').hidden=kind!=='srt';
    $('download').disabled=true;
    $('example').textContent='';$('example').hidden=true;
    $('fileHint').textContent='';$('saveError').textContent='';output=null;
    try {
      const label=K.filename(name,kind);
      const content=K.write(doc,kind,incompatible&&$('loss').checked);
      const bom=kind==='srt'&&$('bom').checked?'\uFEFF':'';
      const blob=new Blob([bom,content],{type:kind==='srt'?'application/x-subrip;charset=utf-8':'text/vtt;charset=utf-8'});
      if (blob.size>K.MAX_BYTES) throw new Error('加入字节标记后超过 4 MiB，请关闭该选项。');
      $('fileHint').textContent=label+'　·　'+doc.cues.length+' 句　·　UTF-8'+(analysis.count?'。建议先检查 '+analysis.count+' 句的时间。':'');
      $('example').textContent=content.slice(0,680)+(content.length>680?'\n…':'');
      $('example').hidden=false;
      output={blob,label,incompatible};
      $('download').disabled=false;
    } catch(e) {$('saveError').textContent=e.message;}
  }
  function openSave() {
    const restore=rememberRow();
    if (!doc.cues.length||!commit()) return;
    restore?.();
    $('format').value=doc.kind;$('loss').checked=false;$('bom').checked=false;
    prepare();openBox('saveBox','format');
  }
  click('save',openSave);
  for (const id of ['format','bom','loss']) on(id,'change',()=>{
    if (id==='format') $('loss').checked=false;
    prepare();
  });
  on('saveBox','close',()=>{if ($('saveBox').open) return;output=null;$('example').textContent='';$('fileHint').textContent='';});
  click('download',()=>{
    if (!output) return;
    const {blob,label,incompatible}=output;
    const url=URL.createObjectURL(blob),link=document.createElement('a');
    link.href=url;link.download=label;
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
    if (!incompatible) {saved=doc;steps();}
    $('saveBox').close();
    notify(incompatible?'已请求下载 SRT。请另存 WebVTT 以保留格式。':'已请求下载，请在下载列表中确认副本。');
  });
  click('help',()=>openBox('helpBox'));
  document.addEventListener('keydown',e=>{
    if (e.defaultPrevented||e.isComposing||e.altKey||document.querySelector('dialog[open]')) return;
    const key=e.key.toLowerCase();
    if (key==='tab'&&$('toast').classList.contains('active')) requestAnimationFrame(clearFocusArea);
    const mod=e.metaKey||e.ctrlKey;
    const target=e.target;
    if (e.repeat&&key==='enter'&&target.matches('#undo,#redo,#prev,#next,#add,#play')) {e.preventDefault();return;}
    const typing=target.matches('input,textarea,select,[contenteditable=true]');
    if (mod&&key==='s') {e.preventDefault();openSave();return;}
    if (mod&&key==='enter'&&editable.includes(target.id)) {
      e.preventDefault();
      if (commit()) notify('已应用到当前字幕。');
      return;
    }
    if (key==='escape'&&document.body.classList.contains('theater')) {theater(false);return;}
    if (typing) return;
    if (mod&&(key==='z'||key==='y')) {
      e.preventDefault();$(key==='y'||e.shiftKey?'redo':'undo').click();return;
    }
    if (mod) return;
    if (key===' '&&!target.closest('button,a')) {
      e.preventDefault();if (!e.repeat) togglePlayback();
    } else if (key==='arrowleft'||key==='arrowright') {
      e.preventDefault();stopPlaying();
      seek(current+(key==='arrowleft'?-1:1)*(e.shiftKey?1000:100));
    } else if (key==='['||key===']') {
      e.preventDefault();choose(selected+(key==='['?-1:1),!!target.closest('#list'));
    } else if (key==='/'&&!document.body.classList.contains('theater')) {
      e.preventDefault();$('search').focus();$('search').select();
    }
  });
  document.addEventListener('visibilitychange',()=>{
    if (document.visibilityState==='hidden') stopPlaying();
  });
  refresh(true);
  transport();
  document.body.classList.add('ready');
  if (video.error) fallback('示例视频未能播放。字幕仍可编辑，请尝试更换视频。');
})();
