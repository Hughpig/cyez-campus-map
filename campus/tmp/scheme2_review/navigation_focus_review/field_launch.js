(function(){
 'use strict';
 const a=document.getElementById('fieldRecordLink');
 function update(){
  const target=new URLSearchParams({dataset:activeDataset,building:MODEL.buildings[curB].id,floor:String(activeDataset==='scheme2'?curData().sourceLevel:curData().id)});
  if(selId!==null&&selId!==undefined)target.set('space',selId);
  a.href='field.html#'+target.toString();
 }
 a.addEventListener('click',update);
 a.addEventListener('auxclick',update);
 a.addEventListener('contextmenu',update);
 a.addEventListener('focus',update);
 a.addEventListener('pointerenter',update);
 update();
})();
