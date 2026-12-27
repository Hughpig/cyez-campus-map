(function(root){
  'use strict';
  function displayLines(room){
    if(room.id==='cam-055')return ['东出口'];
    if(room.id==='cam-022')return ['北侧条楼与斜翼','归属待核'];
    const name=String(room.name||room.id),chars=Array.from(name);
    if(chars.length<=10)return [name];
    const parts=name.split('·');
    if(parts.length===2&&parts.every(x=>Array.from(x).length<=10))return parts;
    const lines=[];for(let i=0;i<chars.length;i+=10)lines.push(chars.slice(i,i+10).join(''));
    return lines;
  }
  function refresh(){
    const svg=document.getElementById('svg');if(!svg||!root.CampusLabelRenderer)return;
    const native=svg.querySelector('#lblG'),check=document.getElementById('ckLbl');
    const campus=typeof activeDataset!=='undefined'&&activeDataset==='legacy'&&MODEL.buildings[curB]?.id==='legacy-campus';
    if(!campus||!check?.checked||!vb){
      root.CampusLabelRenderer.clear(svg);if(native)native.removeAttribute('visibility');return;
    }
    const rect=svg.getBoundingClientRect();
    const pixelsPerUnit=Math.min(rect.width/vb.w,rect.height/vb.h);
    const rooms=root.CampusBrowsePolicy.labelItems(curData().rooms,{pixelsPerUnit,selectedId:selId});
    const items=rooms.map(r=>({id:r.id,name:r.name,lines:displayLines(r),anchor:SiteGeometry.anchor(r),accent:r.id==='cam-055',labelOffset:r.id==='cam-055'?[48,0]:[0,0]}));
    const group=root.CampusLabelRenderer.render(svg,items,vb);
    if(native){if(group)native.setAttribute('visibility','hidden');else native.removeAttribute('visibility');}
  }
  root.CampusLabelHost={refresh:refresh};
  // The mobile toolbar can wrap after the initial view is fitted.
  // Observe the canvas itself, since that need not trigger window.resize.
  const canvas=document.getElementById('svg');
  if(canvas&&typeof ResizeObserver==='function'){
    const observer=new ResizeObserver(refresh);observer.observe(canvas);
  }
})(globalThis);
