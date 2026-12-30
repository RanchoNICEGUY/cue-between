// 句间。全部时间均为整数毫秒。浏览器与命令行测试共用相同逻辑。
(function (host, factory) {
  'use strict';
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else host.CueTime = api;
})(globalThis, function () {
  'use strict';
  const MAX = 359999999; // 最大 99:59:59.999，两种输出格式共享上限。
  const MAX_BYTES = 4194304, MAX_CUES = 20000, MAX_TEXT = 20000;
  function fail(message) { throw new Error(message); }
  const two = n => String(n).padStart(2,'0');
  function validTime(n) {
    if (!Number.isSafeInteger(n) || n<0 || n>MAX) fail('时间超出范围。可用范围从 00:00:00.000 到 99:59:59.999。');
    return n;
  }
  function format(n, kind='edit') {
    validTime(n);
    const hh=Math.floor(n/3600000), mm=Math.floor(n/60000)%60, ss=Math.floor(n/1000)%60;
    const front=kind==='short' && hh===0?'':two(hh)+':';
    return front+two(mm)+':'+two(ss)+(kind==='srt'?',':'.')+String(n%1000).padStart(3,'0');
  }
  function parse(value) {
    const s=String(value).normalize('NFKC').trim();
    const m=/^(?:(\d{1,2}):)?([0-5]?\d):([0-5]\d)(?:[,.](\d{1,3}))?$/.exec(s);
    if (!m) fail('时间格式有误，请按 00:00:04.200 或 00:04.200 填写。');
    return validTime(((Number(m[1]||0)*60+Number(m[2]))*60+Number(m[3]))*1000+Number((m[4]||'').padEnd(3,'0')));
  }
  function delta(value) {
    const s=String(value).normalize('NFKC').trim().replace('−','-');
    if (!/^[+-]?(?:\d{1,6}(?:[.,]\d{1,3})?|[.,]\d{1,3})$/.test(s)) fail('请输入以秒为单位的调整量，精确到三位小数。');
    return Math.round(Number(s.replace(',','.'))*1000);
  }
  function decode(buffer, encoding='auto') {
    const bytes=buffer instanceof Uint8Array?buffer:new Uint8Array(buffer);
    if (bytes.length>MAX_BYTES) fail('字幕文件超过 4 MiB，请先拆分。');
    const type=encoding==='auto'?(bytes[0]===0xff && bytes[1]===0xfe?'utf-16le':bytes[0]===0xfe && bytes[1]===0xff?'utf-16be':'utf-8'):encoding;
    let text;
    try { text=new TextDecoder(type,{fatal:true}).decode(bytes); }
    catch { fail('没有按所选编码读出文字。若是旧版中文字幕，可选择 GB18030 再导入。'); }
    if (text.includes('\0')) fail('文件含二进制数据，请确认是字幕文件并选择正确的文字编码。');
    return text;
  }
  function checkCue(cue) {
    validTime(cue.start);validTime(cue.end);
    if (cue.end<=cue.start) fail('结束时间必须晚于开始时间。');
    if (!cue.text || !cue.text.trim()) fail('字幕不能为空。要移除这一句，请用删除。');
    if (cue.text.length>MAX_TEXT) fail('单句超过 20,000 个字符，请先拆分。');
    if (cue.text.split('\n').some(line=>!line.trim())) fail('句首、句尾或两行之间不能留空行。');
    if (/[\0\r\ud800-\udfff]/u.test(cue.text)) fail('字幕文字含有孤立回车、无效字符或不完整的字形。');
    if (/^\s*(?:\d+:)?\d{1,2}:\d{2}[,.]\d+\s*-->/m.test(cue.text)) fail('正文中不能另起一行写入时间轴，请把它拆成独立字幕。');
    if (/<(?:\d+:)?\d{2}:\d{2}\.\d{3}>/.test(cue.text)) fail('暂不支持逐字时间戳。请先导出普通字幕，以免校时后文字错位。');
    return cue;
  }
  function read(source) {
    if (typeof source!=='string') fail('无法读取字幕文本。');
    if (new TextEncoder().encode(source).length>MAX_BYTES) fail('字幕文本的 UTF-8 大小超过 4 MiB，请先拆分。');
    const normalized=source.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/^\n+|\n+$/g,'');
    if (!normalized.trim()) fail('没有读到字幕。');
    if (/[\ud800-\udfff]/u.test(normalized)) fail('文件中的文字不完整。');
    if (normalized.includes('\0')) fail('请导入文本格式的字幕。');
    const vtt=/^WEBVTT(?:[ \t]|\n|$)/.test(normalized);
    const groups=normalized.split(/\n(?:[ \t]*\n)+/);
    const header=vtt?groups.shift():'WEBVTT';
    if (vtt && header.includes('-->')) fail('WEBVTT 文件头和第一段字幕之间需要空行。');
    const cues=[], preamble=[];
    let notes=[];
    for (let i=0;i<groups.length;i++) {
      const block=groups[i].replace(/\n+$/,'');
      if (!block.trim()) continue;
      if (vtt && /^(NOTE(?:[\t \n]|$)|(?:STYLE|REGION)(?:[ \t]*\n|$))/.test(block) && block.includes('-->')) fail('WebVTT 备注、样式或区域中有时间箭头，请检查是否缺少空行。');
      if (vtt && /^NOTE(?:[\t \n]|$)/.test(block)) { notes.push(block); continue; }
      if (vtt && /^(STYLE|REGION)(?:[ \t]*\n|$)/.test(block)) {
        if (cues.length) fail('WebVTT 样式或区域定义必须位于第一句之前。');
        preamble.push(...notes,block);notes=[];continue;
      }
      const lines=block.split('\n');
      const id=lines[0].includes('-->')?'':lines.shift();
      const timing=lines.shift()||'';
      const at='第 '+(cues.length+1)+' 句';
      if (!vtt && id && !/^\d+$/.test(id.trim())) fail(at+'前有无法识别的内容。请选择 SRT 或 WebVTT 文件。');
      const match=/^\s*((?:\d{1,2}:)?[0-5]?\d:[0-5]\d[,.]\d{1,3})[ \t]*-->[ \t]*((?:\d{1,2}:)?[0-5]?\d:[0-5]\d[,.]\d{1,3})([ \t]+.*)?$/.exec(timing);
      if (!match) fail(at+'的时间行不完整。请检查开始、结束时间和箭头。');
      if (match[3]?.includes('-->')) fail(at+'的时间行只能有一个箭头。');
      if (!vtt && match[3]?.trim()) fail(at+'含不支持的 SRT 定位信息。请移除定位设置后再试。');
      if (lines.some(s=>/^\s*(?:\d+:)?\d{1,2}:\d{2}[,.]\d+\s*-->/.test(s))) fail(at+'与下一句之间缺少空行。');
      const cue={start:parse(match[1]),end:parse(match[2]),text:lines.join('\n'),id:vtt?id:'',settings:(match[3]||'').trim(),notes};
      try { checkCue(cue); }
      catch (e) { fail(at+'，'+e.message); }
      cues.push(cue);notes=[];
      if (cues.length>MAX_CUES) fail('一次最多处理 20,000 句。请拆成多个文件。');
    }
    if (!cues.length) fail('没有找到有效的字幕时间行。');
    return {kind:vtt?'vtt':'srt',header,preamble,tail:notes,cues};
  }
  function metadata(doc) {
    return doc.header!=='WEBVTT'||doc.preamble.length>0||doc.tail.length>0||doc.cues.some(c=>c.id||c.settings||c.notes?.length);
  }
  function plain(text) {
    // 预览只返回纯文本。不会把字幕、样式或元数据作为 HTML 执行。
    return text.replace(/<\/?(?:i|b|u|v|c|lang|rt|ruby)(?:\.[^ >\n]*)?(?:\s[^>\n]*)?>/gi,'')
      .replace(/<(?:\d{2}:)?\d\d:\d\d\.\d{3}>/g,'')
      .replace(/&(amp|lt|gt|nbsp|lrm|rlm);/g,(_,k)=>({amp:'&',lt:'<',gt:'>',nbsp:'\u00a0',lrm:'\u200e',rlm:'\u200f'})[k]);
  }
  function write(doc,kind,allowLoss=false) {
    if (!['srt','vtt'].includes(kind)) fail('不支持这种导出格式。');
    if (doc.cues.length>MAX_CUES) fail('一次最多处理 20,000 句。请拆成多个文件。');
    if (!doc.cues.length) fail('至少需要一句字幕才能导出。');
    if (kind==='srt' && metadata(doc) && !allowLoss) fail('SRT 无法保留 WebVTT 的标识、注释和布局设置，请先确认导出范围。');
    const vtt=kind==='vtt';
    const parts=vtt?[doc.header,...doc.preamble]:[];
    for (let i=0;i<doc.cues.length;i++) {
      const cue=checkCue(doc.cues[i]);
      if (vtt && i && cue.start<doc.cues[i-1].start) fail('导出 WebVTT 前请先按开始时间排序。');
      if (vtt && cue.text.includes('-->')) fail('WebVTT 正文中不能包含 -->。请检查第 '+(i+1)+' 句。');
      if (vtt && cue.notes?.length) parts.push(...cue.notes);
      const id=vtt?cue.id:String(i+1);
      const timing=format(cue.start,kind)+' --> '+format(cue.end,kind)+(vtt && cue.settings?' '+cue.settings:'');
      parts.push((id?id+'\n':'')+timing+'\n'+cue.text);
    }
    if (vtt) parts.push(...doc.tail);
    const result=parts.join('\n\n')+'\n';
    const output=vtt?result:result.replace(/\n/g,'\r\n');
    if (new TextEncoder().encode(output).length>MAX_BYTES) fail('导出后的 UTF-8 文件超过 4 MiB。请减少文字或分段导出。');
    return output;
  }
  function transform(cues, range, fn) {
    const [first,last]=range||[0,cues.length-1];
    if (!Number.isInteger(first)||!Number.isInteger(last)||first<0||first>last||last>=cues.length) fail('请选择有效的字幕范围。');
    return cues.map((c,i)=>i<first||i>last?c:checkCue({...c,start:Math.round(fn(c.start)),end:Math.round(fn(c.end))}));
  }
  function shift(cues,ms,range) {
    if (!Number.isSafeInteger(ms)) fail('调整量必须是整数毫秒。');
    return transform(cues,range,t=>t+ms);
  }
  function sync(cues,a,b,c,d,range) {
    [a,b,c,d].forEach(validTime);
    if (c<=a || d<=b) fail('第二个校准点的原时间与目标时间都要晚于第一个。');
    // 在整数域内完成运算，先算浮点比例会在半毫秒处错一格。
    const denominator=BigInt(c-a), span=BigInt(d-b), origin=BigInt(b)*denominator;
    return transform(cues,range,t=>{
      const value=origin+BigInt(t-a)*span;
      if (value<0n || value>BigInt(MAX)*denominator) fail('校准后时间超出可用范围，请检查校准点或调整范围。');
      return Number((2n*value+denominator)/(2n*denominator));
    });
  }
  function insert(cues,index,remove,added) {
    if (cues.length-remove+added.length>MAX_CUES) fail('字幕条数已达 20,000 句上限。');
    if (!Number.isInteger(index)||!Number.isInteger(remove)||index<0||remove<0||index+remove>cues.length) fail('字幕操作范围有误。');
    const next=cues.slice();next.splice(index,remove,...added.map(checkCue));return next;
  }
  function cutAt(text,point) {
    const units=typeof Intl.Segmenter==='function'?Array.from(new Intl.Segmenter('zh',{granularity:'grapheme'}).segment(text),s=>s.segment):Array.from(text);
    if (units.length<2) fail('这句只有一个字，请先补充文字再拆分。');
    let n=0,choice=null,diff=Infinity;
    for (const unit of units.slice(0,-1)) {
      n+=unit.length;
      const d=Math.abs(n-point);
      if (d>diff) continue;
      const l=text.slice(0,n).trimEnd(),r=text.slice(n).trimStart();
      if (!l||!r) continue;
      diff=d;choice=[l,r];
    }
    if (!choice) fail('分割点两侧都需要有文字。');
    return choice;
  }
  function split(cues,i,at,pos) {
    const cue=cues[i];
    validTime(at);
    if (!cue||at<=cue.start||at>=cue.end) fail('请把时间指针移到所选字幕的起止时间之间。');
    if (/<[^>\n]*>|&(?:#\d+|#x[\da-f]+|[a-z]+);/i.test(cue.text)) fail('这句含有格式标记。请先移除标记再拆分，避免产生残缺标签。');
    const mark=pos>0&&pos<cue.text.length?pos:cue.text.length*(at-cue.start)/(cue.end-cue.start);
    const [left,right]=cutAt(cue.text,mark);
    return insert(cues,i,1,[{...cue,end:at,text:left},{...cue,start:at,text:right,id:'',notes:[]}]);
  }
  function merge(cues,i) {
    const a=cues[i],b=cues[i+1];
    if (!a || !b) fail('已经到最后一句。');
    if (b.id || b.settings!==a.settings || b.notes?.length) fail('下一句的标识、备注或样式需要单独保留，无法直接合并。');
    return insert(cues,i,2,[{...a,start:Math.min(a.start,b.start),end:Math.max(a.end,b.end),text:a.text+'\n'+b.text}]);
  }
  function ordered(cues) { return [...cues].sort((a,b)=>a.start-b.start); }
  function trimOverlaps(cues) {
    const seq=ordered(cues);
    return seq.map((c,i)=>{
      if (i===seq.length-1 || c.end<=seq[i+1].start) return c;
      if (seq[i+1].start===c.start) fail('有两句同时开始，请先单独调整其中一句。');
      return checkCue({...c,end:seq[i+1].start});
    });
  }
  function analyze(cues,limit=0) {
    const issues=cues.map(()=>[]), order=cues.map((_,i)=>i).sort((a,b)=>cues[a].start-cues[b].start);
    const prefix=[];
    let active=-1,reach=-1,overlaps=0,unsorted=0,outside=0;
    for (const i of order) {
      const cue=cues[i];
      if (i>0 && cues[i-1].start>cue.start) { issues[i].push('顺序');unsorted++; }
      if (cue.start<reach) {
        if (!issues[active].includes('重叠')) issues[active].push('重叠');
        issues[i].push('重叠');overlaps++;
      }
      if (cue.end>reach) { reach=cue.end;active=i; }
      if (limit && cue.end>limit+1) {issues[i].push('超时');outside++;}
      prefix.push(reach);
    }
    function at(t) {
      let lo=0,hi=order.length;
      while (lo<hi) {
        const mid=(lo+hi)>>1;
        if (cues[order[mid]].start<=t)lo=mid+1;
        else hi=mid;
      }
      const result=[];
      for (let j=lo-1;j>=0 && prefix[j]>t;j--) {
        const i=order[j];
        if (cues[i].end>t) result.push(i);
        if (result.length===3) break;
      }
      return result;
    }
    return {issues,order,overlaps,unsorted,outside,count:issues.filter(l=>l.length).length,reach:Math.max(0,reach),at};
  }
  function filename(name,kind) {
    if (!['srt','vtt'].includes(kind)) fail('不支持这种导出格式。');
    const raw=String(name||'字幕').split(/[\\/]/).pop().replace(/\.(srt|vtt|webvtt)$/i,'');
    const stem=Array.from(raw.replace(/[\x00-\x1f\x7f<>:"|?*\u202a-\u202e\u2066-\u2069]/g,'').trim().replace(/^\.+|\.+$/g,'')).slice(0,95).join('');
    const suffix='-已校对.'+kind;
    // 文件系统通常按 UTF-8 字节限制单个文件名长度。
    const encoder=new TextEncoder();
    let safe='', size=encoder.encode(suffix).length;
    for (const ch of stem) {
      size+=encoder.encode(ch).length;
      if (size>255) break;
      safe+=ch;
    }
    return (safe||'字幕')+suffix;
  }
  return Object.freeze({MAX,MAX_CUES,MAX_BYTES,MAX_TEXT,parse,format,delta,decode,read,write,plain,checkCue,shift,sync,insert,split,merge,ordered,trimOverlaps,analyze,filename,metadata});
});
