(function(root){
  'use strict';
  function refresh(){
    const canvas=document.getElementById('svg');
    if(!canvas||!root.FloorLabelRenderer)return;
    canvas.querySelectorAll('[data-floor-redundant-marker]').forEach(el=>{
      el.removeAttribute('data-floor-redundant-marker');el.removeAttribute('visibility');
    });
    const native=canvas.querySelector('#lblG'),building=MODEL.buildings[curB];
    const overview=building?.id==='legacy-campus'||building?.id==='scheme2-campus';
    if(overview||!document.getElementById('ckLbl')?.checked||!vb){
      root.FloorLabelRenderer.clear(canvas);
      // CampusLabelHost owns the campus label visibility.
      if(!overview&&native)native.removeAttribute('visibility');
      return;
    }
    const rect=canvas.getBoundingClientRect();
    const blockers=['browseControls','hint'].map(id=>document.getElementById(id)).filter(Boolean).map(el=>el.getBoundingClientRect())
      .filter(r=>r.width>0&&r.height>0).map(r=>({x:r.left-rect.left,y:r.top-rect.top,width:r.width,height:r.height}));
    const items=root.FloorLabelItems.prepare(curData().rooms,SiteGeometry.anchor,SiteGeometry.area,selId);
    const group=root.FloorLabelRenderer.render(canvas,items,vb,blockers);
    if(native){if(group)native.setAttribute('visibility','hidden');else native.removeAttribute('visibility');}
    // The source's plain stair glyph repeats the named stair label at the same
    // position. Hide only that duplicate, only while its room name is visible.
    // Legacy level/connection markers carry other information and stay intact.
    if(group&&activeDataset==='scheme2'){
      const shown=Array.from(group.querySelectorAll('[data-floor-label-for]')).map(el=>({el,room:curData().rooms.find(r=>r.id===el.dataset.floorLabelFor)}))
        .filter(v=>v.room?.nameOrigin==='source_stair_symbol');
      Array.from(canvas.children).filter(el=>el.matches('text.lbl')&&el.textContent==='梯').forEach(marker=>{
        const point=new DOMPoint(+marker.getAttribute('x'),+marker.getAttribute('y'));
        const m=marker.getBoundingClientRect();
        const duplicate=shown.some(({el,room})=>{
          const path=document.getElementById(room.id),t=el.querySelector('text').getBoundingClientRect();
          return path?.isPointInFill(point)&&m.left<t.right&&m.right>t.left&&m.top<t.bottom&&m.bottom>t.top;
        });
        if(duplicate){marker.setAttribute('data-floor-redundant-marker','true');marker.setAttribute('visibility','hidden');}
      });
    }
  }
  root.FloorLabelHost={refresh};
  const canvas=document.getElementById('svg');
  if(canvas&&typeof ResizeObserver==='function')new ResizeObserver(refresh).observe(canvas);
  refresh();
})(globalThis);
