// Offline comparison on the scheme 3 campus overview only. No changes to the model.
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const map = byId('svg'), toggle = byId('imageryToggle'), tools = byId('imageryTools');
  const mode = byId('imageryMode'), outlines = byId('imageryOutlines');
  const divider = byId('imageryDivider'), drag = byId('imageryDrag');
  const site = byId('imagerySite');
  const hint = byId('campusLabelHint'), normalHint = hint.textContent;
  const credit = 'Esri World Imagery · 2026 年归档，拍摄日期未核。斜纹区无影像，屋顶与墙线可能有偏差。';
  const source = 'sources/campus_imagery.jpg';
  // tools/overlay_sat.py, model_to_mosaic_matrix(), georef_affine v2, 2048 × 2048.
  // The image is drawn with the inverse transform, in the 1528 × 1080 map frame.
  const toMap = new DOMMatrix([0.943030863116, -0.060925927735, 0.050623669559,
    0.980220732037, 716.858152741, 777.521133919]).inverse();
  const isCampus = () => activeDataset === 'legacy' && MODEL.buildings[curB]?.id === 'legacy-campus';
  const initial = new URLSearchParams(location.search).get('imagery');
  let enabled = isCampus() && ['split','full'].includes(initial), full = enabled && initial === 'full';
  let fraction = 50, pointer = null, layer = null, clip, background, lines, seam;
  let loaded = false, failed = false;
  const marks = new Map();
  const active = () => enabled && isCampus();
  const svgNode = (tag, attrs = {}) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k,v] of Object.entries(attrs)) node.setAttribute(k,v);
    return node;
  };

  // Browse the same selectable overview sites without following building links into a floor.
  const priority = new Map([['cam-009','⑥ '],['cam-019','⑦ ']]);
  const campus = DATASETS.legacy.buildings.find(b => b.id === 'legacy-campus');
  const sites = [...campus.floors[0].rooms].sort((a,b) => Number(priority.has(b.id))-Number(priority.has(a.id)));
  for (const room of sites) site.add(new Option((priority.get(room.id) || '') + room.name,room.id));

  function prepare() {
    if (activeDataset !== 'legacy') enabled = failed = false;
    const on = active();
    byId('main').classList.toggle('has-imagery',on);
    toggle.hidden = !isCampus();
    toggle.setAttribute('aria-pressed',String(on));
    toggle.textContent = on ? '退出对照' : '影像对照';
    tools.hidden = !on;
    byId('ckImg').disabled = byId('imgOp').disabled = on && full;
    byId('ckImg').parentElement.title = on && full ? '切回左右对照可在地图一侧查看原图。' : '';
    mode.textContent = full ? '左右对照' : '全幅影像';
    divider.hidden = !on || full || !loaded;
    if (divider.hidden) pointer = null;
    hint.textContent = on ? (loaded ? credit : '正在读取本地影像…') :
      failed && isCampus() ? '无法读取影像。请检查离线包是否完整，或点击“影像对照”重试。' : normalHint;
    hint.classList.toggle('imagery-error',failed && isCampus());
    // Keep ordinary deep links free of imagery settings on floors and historical plans.
    const url = new URL(location.href);
    const value = on ? (full ? 'full' : 'split') : null;
    if (url.searchParams.get('imagery') !== value) {
      if (value) url.searchParams.set('imagery',value);
      else url.searchParams.delete('imagery');
      try { history.replaceState(history.state,'',url); } catch { /* Some local-file viewers disallow this. */ }
    }
  }

  function makeLayer() {
    const g = svgNode('g',{id:'imageryLayer','aria-hidden':'true','pointer-events':'none',visibility:'hidden'});
    const defs = svgNode('defs');
    const mask = svgNode('clipPath',{id:'imageryClip',clipPathUnits:'userSpaceOnUse'});
    clip = svgNode('rect');
    mask.append(clip);
    const hatch = svgNode('pattern',{id:'imageryHatch',width:14,height:14,patternUnits:'userSpaceOnUse'});
    hatch.append(svgNode('rect',{width:14,height:14,fill:'#171e27'}),
      svgNode('path',{d:'M0,14 L14,0',stroke:'#303c49','stroke-width':1}));
    defs.append(mask,hatch);
    const group = svgNode('g',{'clip-path':'url(#imageryClip)'});
    background = svgNode('rect',{fill:'url(#imageryHatch)'});
    const photo = svgNode('image',{id:'imageryPhoto',width:2048,height:2048,
      transform:toMap.toString(),preserveAspectRatio:'none'});
    lines = svgNode('g',{id:'imageryLines'});
    for (const room of curData().rooms) {
      const path = svgNode('path',{d:SiteGeometry.pathData(room),'data-site':room.id});
      lines.append(path);
      marks.set(room.id,path);
    }
    group.append(background,photo,lines);
    seam = svgNode('line',{stroke:'#e9fcfb','stroke-width':2,'vector-effect':'non-scaling-stroke'});
    g.append(defs,group,seam);
    photo.addEventListener('load', () => {
      if (g !== layer) return;
      loaded = true;
      g.removeAttribute('visibility');
      prepare();
      move();
    },{once:true});
    photo.addEventListener('error', () => {
      if (g !== layer) return;
      g.remove();
      layer = null;
      marks.clear();
      enabled = loaded = false;
      failed = true;
      prepare();
    },{once:true});
    photo.setAttribute('href',source);
    return g;
  }

  // The split stays fixed on screen while the plan, image and contours move together.
  function move() {
    if (!active() || !layer?.isConnected) return;
    const rect = map.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const box = visibleMapBox();
    const ratio = full ? 0 : fraction / 100;
    const x = box.x + box.w * ratio;
    for (const el of [clip,background]) {
      el.setAttribute('x',x);
      el.setAttribute('y',box.y);
      el.setAttribute('width',box.w * (1-ratio));
      el.setAttribute('height',box.h);
    }
    seam.setAttribute('display',full ? 'none' : 'inline');
    if (full) return;
    seam.setAttribute('x1',x); seam.setAttribute('x2',x);
    seam.setAttribute('y1',box.y); seam.setAttribute('y2',box.y+box.h);
    divider.style.left = fraction+'%';
    divider.querySelector('.map-side').hidden = rect.width*ratio < 64;
    divider.querySelector('.photo-side').hidden = rect.width*(1-ratio) < 90;
    drag.setAttribute('aria-valuenow',fraction);
    drag.setAttribute('aria-valuetext','地图 '+fraction+'%，卫星影像 '+(100-fraction)+'%');
  }

  function redraw() {
    if (!active()) { layer?.remove(); return; }
    if (!layer) layer = makeLayer();
    site.value = selId || '';
    // Insert between the basemap and labels. All hit testing stays on the original rooms.
    const anchor = map.querySelector('#lblG, #openG, #xyGridG');
    if (layer.parentNode !== map) map.insertBefore(layer,anchor);
    if (outlines.checked) lines.removeAttribute('visibility');
    else lines.setAttribute('visibility','hidden');
    for (const [id,path] of marks) {
      path.classList.toggle('is-selected',id === selId);
      path.classList.remove('is-hover');
    }
    move();
  }

  function setMode(on, whole) {
    enabled = on;
    failed = false;
    full = whole;
    prepare();
    redraw();
  }
  function focusSite(id) {
    if (!isCampus() || selId !== id) return;
    const room = curData().rooms.find(r => r.id === id);
    if (!room) return;
    closeMobileCatalog();
    const rect = map.getBoundingClientRect();
    const aspect = rect.width / rect.height;
    // Include the surroundings even for small entrance symbols.
    vb = CampusBrowseView.focus([room.polygon,...(room.parts || [])].flat(),aspect,
      Math.max(265,180*aspect),Math.max(4000,180*aspect));
    applyVB();
  }
  function compareSite(id) {
    if (!isCampus() || selId !== id) return;
    fraction = 50;
    outlines.checked = true;
    setMode(true,false);
    focusSite(id);
    toggle.focus({preventScroll:true});
  }
  function place(percent) {
    fraction = Math.max(0,Math.min(100,Math.round(percent)));
    move();
  }
  function pointerMove(e) {
    if (pointer !== e.pointerId) return;
    const rect = map.getBoundingClientRect();
    if (rect.width) place((e.clientX-rect.left)*100/rect.width);
  }
  drag.addEventListener('pointerdown',e => {
    if (e.button !== 0 || pointer !== null) return;
    byId('tooltip').style.display = 'none';
    pointer = e.pointerId;
    drag.setPointerCapture(pointer);
    drag.focus({preventScroll:true});
  });
  drag.addEventListener('pointermove',pointerMove);
  for (const event of ['lostpointercapture','pointerup','pointercancel']) {
    drag.addEventListener(event,e => { if (e.pointerId === pointer) pointer = null; });
  }
  drag.addEventListener('dblclick',() => place(50));
  drag.addEventListener('keydown',e => {
    const step = e.shiftKey ? 10 : 2;
    const values = {ArrowLeft:fraction-step, ArrowRight:fraction+step, ArrowDown:fraction-step,
      ArrowUp:fraction+step, Home:0, End:100, PageUp:fraction+10, PageDown:fraction-10};
    if (!Object.hasOwn(values,e.key)) return;
    e.preventDefault();
    place(values[e.key]);
  });
  for (const event of ['pointerover','pointerout','focusin','focusout']) {
    map.addEventListener(event,e => {
      if (!active()) return;
      const path = marks.get(e.target.dataset?.roomId);
      if (path) path.classList.toggle('is-hover',event === 'pointerover' || event === 'focusin');
    });
  }
  toggle.addEventListener('click',() => {
    if (!enabled) fraction = 50;
    setMode(!enabled,false);
  });
  mode.addEventListener('click',() => {
    if (full && (fraction === 0 || fraction === 100)) fraction = 50;
    setMode(true,!full);
  });
  site.addEventListener('change',() => {
    if (!active()) return;
    const id = site.value;
    if (!id) {
      selectRoom(null,false);
      byId('resetView').click();
    } else {
      selectRoom(id,false);
      focusSite(id);
    }
  });
  outlines.addEventListener('change',redraw);
  hint.setAttribute('role','status');
  if (typeof ResizeObserver === 'function') new ResizeObserver(move).observe(map);
  window.CampusImagery = {prepare,redraw,move,compareSite};
  prepare();
  redraw();
  if (active() && selId) focusSite(selId);
})();
