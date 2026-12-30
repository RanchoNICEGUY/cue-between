// 图标只来自本文件的固定路径。用户输入和字幕永不作为 SVG 或 HTML 解析。
(() => {
  'use strict';
  const shapes = {
    undo:'M9 5 3 11l6 6M3 11h11c4 0 6 2 6 6v2',
    redo:'m15 5 6 6-6 6m6-6H10c-4 0-6 2-6 6v2',
    help:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M9.3 9a2.8 2.8 0 1 1 4.2 2.5c-1 .6-1.5 1.1-1.5 2.1M12 17v.1',
    open:'M3 20V6q0-2 2-2h5l2 3h7q2 0 2 2v1M3 20l2.8-9h16l-3 9Z',
    save:'M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
    prev:'M5 5v14M18 5l-10 7 10 7Z',
    next:'M19 5v14M6 5l10 7-10 7Z',
    play:'m7.5 4.5 12 7.5-12 7.5Z',
    pause:'M7 5h3v14H7zM14 5h3v14h-3Z',
    mute:'M11 5 6 9H3v6h3l5 4ZM16 10l5 5m0-5-5 5',
    sound:'M11 5 6 9H3v6h3l5 4ZM15 9q3 3 0 6M18 6q6 6 0 12',
    cc:'M5 5h14q3 0 3 3v8q0 3-3 3H5q-3 0-3-3V8q0-3 3-3ZM10 10q-4-2-4 2t4 2M18 10q-4-2-4 2t4 2',
    expand:'M4 9V4h5M15 4h5v5M4 15v5h5M15 20h5v-5',
    shrink:'M9 4v5H4M20 9h-5V4M9 20v-5H4M20 15h-5v5',
    zoom:'M17 10.5A6.5 6.5 0 1 1 4 10.5a6.5 6.5 0 0 1 13 0M15 15l6 6M7.5 10.5h6M10.5 7.5v6',
    zoomOut:'M17 10.5A6.5 6.5 0 1 1 4 10.5a6.5 6.5 0 0 1 13 0M15 15l6 6M7.5 10.5h6',
    film:'M3 5h18v14H3ZM7 5v14M17 5v14M3 10h4M3 14h4M17 10h4M17 14h4',
    swap:'M3 8h16l-4-4M21 16H5l4 4',
    adjust:'M4 8h5m4 0h7M4 16h9m4 0h3M12.8 8a2.4 2.4 0 1 1-4.8 0 2.4 2.4 0 0 1 4.8 0ZM17 16a2.4 2.4 0 1 1-4.8 0 2.4 2.4 0 0 1 4.8 0Z',
    split:'M12 3v4m0 3v4m0 3v4M8 7H3v10h5M16 7h5v10h-5',
    merge:'M3 12h18M7 8l4 4-4 4M17 8l-4 4 4 4M4 4h16M4 20h16',
    trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',
    in:'M9 4H5v16h4M20 12H9m5-5-5 5 5 5',
    out:'M15 4h4v16h-4M4 12h11m-5-5 5 5-5 5',
    audition:'M4 5v14M20 5v14M9 7l7 5-7 5Z',
    check:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M8 12l3 3 5-6',
    plus:'M12 5v14M5 12h14',
    search:'M17 10.5A6.5 6.5 0 1 1 4 10.5a6.5 6.5 0 0 1 13 0M15 15l6 6',
    lock:'M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5ZM12 14v3',
    close:'M6 6l12 12M6 18 18 6',
    arrow:'M3 12h18m-6-5 6 5-6 5'
  };
  const ns = 'http://www.w3.org/2000/svg';
  function icon(name) {
    const svg=document.createElementNS(ns,'svg');
    for (const [attr,value] of Object.entries({
      viewBox:'0 0 24 24','aria-hidden':'true',focusable:'false',
      fill:['play','pause'].includes(name)?'currentColor':'none',stroke:'currentColor',
      'stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round'
    })) svg.setAttribute(attr,value);
    const path=document.createElementNS(ns,'path');
    path.setAttribute('d',shapes[name]);
    svg.append(path);
    return svg;
  }
  function paint(node,name) {
    if (node.dataset.i===name && node.firstElementChild?.namespaceURI===ns) return;
    if (node.firstElementChild?.namespaceURI===ns) node.firstElementChild.remove();
    node.prepend(icon(name));node.dataset.i=name;
  }
  document.querySelectorAll('[data-i]').forEach(el=>paint(el,el.dataset.i));
  window.CueArt=Object.freeze({icon,paint});
})();
