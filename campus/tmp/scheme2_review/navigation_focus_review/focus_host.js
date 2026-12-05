(function(root){
  'use strict';
  const doc=document,sidebar=doc.getElementById('sidebar'),main=doc.getElementById('main');
  const opener=doc.getElementById('mobileCatalog'),detail=doc.getElementById('detail'),canvas=doc.getElementById('svg');
  const media=matchMedia('(max-width:700px)'),identity=root.NavigationFocusIdentity;
  let origin=null,openForDetails=false,drawer;
  canvas.setAttribute('tabindex','-1');canvas.setAttribute('aria-label','楼层地图');
  detail.setAttribute('tabindex','-1');detail.setAttribute('role','region');
  function context(){
    return {dataset:activeDataset,buildingId:MODEL.buildings[curB].id,
      floorKey:String(activeDataset==='scheme2'?curData().sourceLevel:curData().id),spaceId:selId??null};
  }
  function find(descriptor){
    if(!descriptor)return null;
    const kinds={
      building:['button.bldBtn','buildingId'],floor:['button.flBtn','floorKey'],
      room:['path.room','roomId'],'room-list':['button.roomItem','roomId']
    },spec=kinds[descriptor.kind];
    return spec?Array.from(doc.querySelectorAll(spec[0])).find(el=>el.dataset[spec[1]]===descriptor.key)||null:null;
  }
  function visible(el){return !!(el&&el.isConnected&&el.getClientRects().length&&!el.closest('[inert]')&&getComputedStyle(el).visibility!=='hidden');}
  function detailTarget(){
    const room=curData().rooms.find(r=>r.id===selId);
    detail.setAttribute('aria-label',room?'空间详情：'+room.name:'空间详情');
    return openForDetails&&room?detail:doc.getElementById('mobileClose');
  }
  function returnTarget(){
    const d=identity.resolve(origin,context());
    return d&&(d.kind==='room'||d.kind==='room-list')?find({kind:'room',key:d.key})||opener:opener;
  }
  opener.addEventListener('click',()=>{openForDetails=false;origin=null;},true);
  drawer=root.NavigationDrawerFocus.install({
    doc,sidebar,main,opener,detail,media,onClose:closeMobileCatalog,
    getInitialTarget:detailTarget,getReturnTarget:returnTarget
  });
  root.NavigationFocusBridge.install({
    doc,readContext:context,identity,
    onCapture(snapshot){
      const room=snapshot.kind==='room'||snapshot.kind==='room-list';
      openForDetails=room;origin=room?snapshot:null;
    },
    onAfter(snapshot){
      const d=identity.resolve(snapshot,context());
      if(media.matches&&sidebar.getAttribute('data-open')==='true'){
        drawer.refresh();
        if(d&&(d.kind==='room'||d.kind==='room-list'))detailTarget().focus({preventScroll:true});
        return;
      }
      const target=find(d);
      if(visible(target))target.focus({preventScroll:true});
      else (media.matches?opener:canvas).focus({preventScroll:true});
    }
  });
  // Existing left/right shortcuts rebuild the floor without a click.
  // Restore a stable map focus only after that existing navigation succeeds.
  doc.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||doc.querySelector('dialog[open]')||
       (media.matches&&sidebar.getAttribute('data-open')==='true')||
       !['ArrowLeft','ArrowRight'].includes(e.key)||
       ![doc.body,canvas].includes(e.target)&&!e.target.closest?.('path.room'))return;
    const next=curF+(e.key==='ArrowLeft'?-1:1),floors=floorsOf(curB);
    if(next<0||next>=floors.length)return;
    const before=context(),floorKey=String(activeDataset==='scheme2'?floors[next].sourceLevel:floors[next].id);
    requestAnimationFrame(()=>{
      const now=context(),active=doc.activeElement;
      if(now.dataset!==before.dataset||now.buildingId!==before.buildingId||now.floorKey!==floorKey||
         doc.querySelector('dialog[open]')||
         (active&&active!==doc.body&&active!==canvas&&active.isConnected))return;
      canvas.focus({preventScroll:true});
    });
  },true);
  root.NavigationFocusHost={refresh:()=>drawer.refresh()};
})(globalThis);
