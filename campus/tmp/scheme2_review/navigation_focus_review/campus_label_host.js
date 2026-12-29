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
    const items=rooms.map(r=>({id:r.id,name:r.name,entrance:r.type==='entrance',lines:displayLines(r),anchor:SiteGeometry.anchor(r),accent:r.id==='cam-055',labelOffset:r.id==='cam-055'?[48,0]:[0,0]}));
    // Keep the confirmed name above the linework when inspecting a large, fully visible footprint.
    const selected=items.find(item=>item.id===selId);
    if(selected?.entrance){
      // Keep the arrow visible at every zoom. The east gate dot needs its original anchor.
      const box=document.getElementById(selId)?.getBoundingClientRect();
      if(box&&box.width&&box.height){
        selected.drawingTag=true;
        const offsetX=box.width/2+36;
        if(selected.accent&&(box.right+70<=rect.right||box.left-70>=rect.left)){
          selected.labelOffset=[box.right+70<=rect.right?offsetX:-offsetX,0];
        }else{
          const x=(box.left+box.right)/2;
          const y=box.top-30>=rect.top?box.top-20:box.bottom+20;
          const pt=new DOMPoint(x,y).matrixTransform(svg.getScreenCTM().inverse());
          if(selected.accent)selected.labelOffset=[0,y-(box.top+box.bottom)/2];
          else selected.anchor=[pt.x,pt.y];
        }
      }
    }else if(selected&&svg.querySelector('#bgImg:not([opacity="0"])')&&
        !document.getElementById('main').classList.contains('has-imagery')){
      const bounds=document.getElementById(selId)?.getBoundingClientRect();
      const space=selected.lines.length*14+22;
      if(bounds&&bounds.top>=rect.top+space&&bounds.bottom<=rect.bottom&&bounds.width>=136&&
         bounds.left>=rect.left&&bounds.right<=rect.right){
        const inset=Math.min(bounds.width/2,Math.max(...selected.lines.map(s=>s.length))*6+11);
        // Leave the vehicle entrance at the northwest corner of the dormitory visible.
        const x=selected.id==='cam-002'?bounds.right-inset:bounds.left+inset;
        const y=bounds.top-space/2;
        const pt=new DOMPoint(x,y).matrixTransform(svg.getScreenCTM().inverse());
        selected.anchor=[pt.x,pt.y];
        selected.drawingTag=true;
      }
    }
    const obstacles=['browseControls','hint'];
    if(selected?.drawingTag)obstacles.push(selected.id);
    const blockers=obstacles.map(id=>document.getElementById(id)?.getBoundingClientRect())
      .filter(r=>r?.width>0 && r.height>0)
      .map(r=>({x:r.left-rect.left,y:r.top-rect.top,width:r.width,height:r.height}));
    const group=root.CampusLabelRenderer.render(svg,items,vb,blockers);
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
