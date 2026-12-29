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
  function imageryHint() {
    if (curData().rooms.some(r => r.id === selId && r.type === 'entrance')) {
      return 'Esri World Imagery · 2026 年归档，拍摄日期未核。出入口仅作定位，现场通行待核。';
    }
    if (selId === 'cam-010' && outlines.checked) {
      return 'Esri World Imagery · 2026 年归档，拍摄日期未核。白色虚线为图示校界。西端屋顶与图纸有差异，范围待核。';
    }
    return selId === 'cam-006' ? 'Esri World Imagery · 2026 年归档，拍摄日期未核。篮球场最东角超出影像范围，斜纹区请对照原图。' : credit;
  }
  const source = 'sources/campus_imagery.jpg';
  // tools/overlay_sat.py, model_to_mosaic_matrix(), georef_affine v2, 2048 × 2048.
  // The image is drawn with the inverse transform, in the 1528 × 1080 map frame.
  const toMap = new DOMMatrix([0.943030863116, -0.060925927735, 0.050623669559,
    0.980220732037, 716.858152741, 777.521133919]).inverse();
  const isCampus = () => activeDataset === 'legacy' && MODEL.buildings[curB]?.id === 'legacy-campus';
  const params = new URLSearchParams(location.search);
  const initial = params.get('imagery');
  const original = byId('ckImg');
  const drawingNotes = new Map([
    ['cam-013', '南边沿两侧楼梯外沿连接，圆形构件附近的分界待核。'],
    ['cam-014', '外缘有小圆角。东侧车库入口图签和台阶的归属待核。'],
    ['cam-020', '沿草坪内圈描绘，外围环带留空。'],
    ['cam-051', '按围墙内的车辆箭头定位。北侧开放情况待核。'],
    ['cam-052', '西侧消防应急口按向右箭头定位，通行待核。'],
    ['cam-053', '门廊斜纹带为车库入口标记，南侧行人入口在其西南方。'],
    ['cam-054', '行人入口按向北箭头定位，东北侧为车库入口标记。'],
    ['cam-055', '金色圆点标在门卫旁的围墙闸口，开放情况待核。'],
    ['cam-001', '主楼和南侧厅体可一起选中，厅体西侧为中央广场。'],
    ['cam-003', '椭圆厅与北侧斜翼共用一段弧线，可分别点选。'],
    ['cam-022', '斜翼沿椭圆厅北弧收边，归属与通行待核。'],
    ['cam-010', '内庭向西开敞，东南弧墙与外侧围墙之间留空。'],
    ['cam-007', '北侧中央内凹，两端为直角退台。南侧平台在外墙之外。'],
    ['cam-006', '东北两片并排，西南一片含缓冲带。场间走道留空。'],
    ['cam-018', '弯道取双线外沿，东侧断线处按相邻线段衔接。'],
    ['cam-011', '体育馆东侧为图示台阶，附楼的图纸另见目录。'],
    ['cam-002', '图签“学生宿舍楼”现为教师宿舍楼，庭院向东开口。'],
    ['cam-015', '粗竖线两侧均属中央广场，东界与文萃楼厅体相接。']
  ]);
  function drawingHint() {
    const note = drawingNotes.get(selId);
    return note ? '方案三参考图 · ' + note : '方案三参考图 · 蓝线为地块轮廓，橙线为选中地块。可取消“名称”查看图签。';
  }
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
    const drawing = isCampus() && !on && original.checked;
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
    hint.textContent = on ? (loaded ? imageryHint() : '正在读取本地影像…') :
      failed && isCampus() ? '无法读取影像。请检查离线包是否完整，或点击“影像对照”重试。' : drawing ? drawingHint() : normalHint;
    hint.classList.toggle('imagery-error',failed && isCampus());
    // Keep ordinary deep links free of imagery settings on floors and historical plans.
    const url = new URL(location.href);
    const value = on ? (full ? 'full' : 'split') : null;
    if (url.searchParams.get('imagery') !== value || url.searchParams.get('drawing') !== (drawing ? '1' : null)) {
      if (drawing) url.searchParams.set('drawing','1');
      else url.searchParams.delete('drawing');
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
    // Use the same perimeter as the overview. Keep it outside room hit testing.
    const perimeter = svgNode('polygon', {
      id:'imageryPerimeter', points:curData().outline.polygon.map(p => p.join(',')).join(' '),
      fill:'none',stroke:'#fff','stroke-width':1.5,'stroke-dasharray':'6 4','vector-effect':'non-scaling-stroke'
    });
    lines.append(perimeter);
    for (const room of curData().rooms) {
      const path = svgNode('path',{d:SiteGeometry.pathData(room),'data-site':room.id});
      lines.append(path);
      if (room.courtDivider) lines.append(makeCourtDivider(room));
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
    if (!active()) {
      layer?.remove();
      if (isCampus() && original.checked && !failed) {
        const text = drawingHint();
        if (hint.textContent !== text) hint.textContent = text;
      }
      return;
    }
    if (!layer) layer = makeLayer();
    if (loaded && hint.textContent !== imageryHint()) hint.textContent = imageryHint();
    site.value = selId || '';
    // Insert between the basemap and labels. All hit testing stays on the original rooms.
    const anchor = map.querySelector('#lblG, #openG, #xyGridG');
    if (layer.parentNode !== map) map.insertBefore(layer,anchor);
    lines.querySelector('#imageryPerimeter').setAttribute('display',selId === 'cam-010' ? 'inline' : 'none');
    if (outlines.checked) lines.removeAttribute('visibility');
    else lines.setAttribute('visibility','hidden');
    for (const [id,path] of marks) {
      path.classList.toggle('is-selected',id === selId);
      path.classList.remove('is-hover');
    }
    // Paint the active shape last on shared boundaries. Keep the court pair together.
    const selected = marks.get(selId);
    if (selected && selected !== lines.lastElementChild) {
      const next = selected.nextElementSibling;
      if (next?.classList.contains('court-divider')) lines.append(selected,next);
      else lines.append(selected);
    }
    move();
  }

  function setMode(on, whole) {
    enabled = on;
    failed = false;
    full = whole;
    prepare();
    redraw();
    window.CampusLabelHost?.refresh();
  }
  function focusSite(id, drawing = false) {
    if (!isCampus() || selId !== id) return;
    const room = curData().rooms.find(r => r.id === id);
    if (!room) return;
    closeMobileCatalog();
    const rect = map.getBoundingClientRect();
    const aspect = rect.width / rect.height;
    // Leave the adjacent steps and exterior linework visible when checking the plan.
    const minimum = drawing ? Math.max(125,158*aspect) : Math.max(265,180*aspect);
    vb = CampusBrowseHost.focusBox([room.polygon,...(room.parts || [])].flat(),aspect,
      minimum,Math.max(4000,minimum));
    applyVB();
  }
  function inspectDrawing(id) {
    if (!isCampus() || (id && id !== selId)) return;
    if (enabled || failed) setMode(false,false);
    byId('imgOp').value = 90;
    original.checked = true;
    original.dispatchEvent(new Event('change'));
    if (id) focusSite(id,true);
    original.focus({preventScroll:true});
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
  original.addEventListener('change',prepare);
  byId('imgOp').addEventListener('input', () => {
    if (isCampus() && original.checked) window.CampusLabelHost?.refresh();
  });
  window.CampusImagery = {prepare,redraw,move,compareSite,inspectDrawing};
  if (!enabled && params.get('drawing') === '1' && isCampus()) inspectDrawing(selId);
  prepare();
  redraw();
  if (active() && selId) focusSite(selId);
})();
