(function(root){
  'use strict';
  const memory=root.CampusBrowseMemory.create();
  let controls=null;
  function isCampus(){return activeDataset==='legacy'&&MODEL.buildings[curB]?.id==='legacy-campus';}
  function snapshot(spaceId){
    return {dataset:activeDataset,buildingId:MODEL.buildings[curB]?.id,spaceId:spaceId??null,viewBox:vb};
  }
  function limits(){
    const rect=svg.getBoundingClientRect();
    if(!(rect.width>0&&rect.height>0))return null;
    return {aspect:rect.width/rect.height,min:60,max:Math.max(4000,contentBBox(curData()).w*8)};
  }
  function refresh(){
    if(!controls)return;
    if(activeDataset!=='legacy')memory.clear();
    else if(isCampus()&&vb)memory.remember(snapshot(selId));
    const selected=curData().rooms.find(r=>r.id===selId);
    controls.update({showReturn:activeDataset==='legacy'&&!isCampus(),canFocus:!!selected});
  }
  function rememberOrigin(siteId){
    if(!isCampus())return;
    const room=curData().rooms.find(r=>r.id===siteId);
    memory.remember(snapshot(room?room.id:selId));
  }
  function zoom(factor){
    const l=limits();if(!l||!vb)return;
    vb=root.CampusBrowseView.zoom(vb,factor,l.aspect,l.min,l.max);applyVB();
  }
  function focusBox(points,aspect,min,max){
    const box=root.CampusBrowseView.focus(points,aspect,min,max);
    if(!isCampus())return box;
    // A short screen may leave less space below a centered site than the
    // height of the zoom controls. Keep the site and its title in view.
    const rect=svg.getBoundingClientRect();
    const controls=document.getElementById('browseControls').getBoundingClientRect();
    const bottom=controls.top-rect.top-10;
    const usable=bottom-(selId==='cam-022'?54:40);
    if(!controls.height||usable<=0)return box;
    const ys=points.map(p=>p[1]);
    const height=Math.max(...ys)-Math.min(...ys);
    const factor=height*rect.height/(box.h*usable);
    const view=factor>1?root.CampusBrowseView.zoom(box,factor,aspect,min,max):box;
    const overflow=(1+height/view.h)*rect.height/2-bottom;
    if(overflow>0)view.y+=overflow*view.h/rect.height;
    return view;
  }
  function focusSelected(){
    const r=curData().rooms.find(r=>r.id===selId),l=limits();
    if(!r||!l)return;
    vb=focusBox([r.polygon,...(r.parts||[])].flat(),l.aspect,l.min,l.max);
    applyVB();closeMobileCatalog();
  }
  function returnCampus(){
    if(activeDataset!=='legacy'||isCampus())return;
    const idx=MODEL.buildings.findIndex(b=>b.id==='legacy-campus');if(idx<0)return;
    const saved=memory.read();
    curB=idx;curF=0;selId=null;
    document.getElementById('ckImg').checked=false;
    refreshAll();
    let selected=null;
    if(saved){
      if(saved.spaceId&&curData().rooms.some(r=>r.id===saved.spaceId)){selected=saved.spaceId;selectRoom(selected,false);}
      const l=limits();
      if(l){vb=root.CampusBrowseView.zoom(saved.viewBox,1,l.aspect,l.min,l.max);applyVB();}
    }
    closeMobileCatalog();SiteNavigation.syncLocation();refresh();
    // Return keyboard focus to the selected shape, without activating its floor link.
    const target=selected?Array.from(svg.querySelectorAll('path.room')).find(p=>p.dataset.roomId===selected):document.getElementById('resetView');
    target?.focus({preventScroll:true});
  }
  root.CampusBrowseHost={refresh,rememberOrigin,focusBox};
  controls=root.CampusBrowseControls.mount({
    topbar:document.getElementById('topbar'),canvasWrap:document.getElementById('canvasWrap'),
    onReturn:returnCampus,onZoomIn:()=>zoom(1/1.3),onZoomOut:()=>zoom(1.3),onFocus:focusSelected
  });
  refresh();
})(globalThis);
