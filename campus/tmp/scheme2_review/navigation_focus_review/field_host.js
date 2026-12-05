(function(root){
 'use strict';
 const data=root.FieldEvidenceData,catalog=data.catalog,baseline=data.baseline,doc=document;
 const container=doc.getElementById('fieldApp'),back=doc.getElementById('fieldBack');
 let records=[],attachments=[],fileToken=0,importToken=0,filePending=false,importPending=false,plan=null,previewBase=null,exported='[]';
 const copy=x=>JSON.parse(JSON.stringify(x)),error=e=>e instanceof Error?e.message:'操作未完成，请重试。';
 const envelope=rows=>({schemaVersion:'campus-field-evidence/1',baseline:copy(baseline),exportedAt:new Date().toISOString(),records:copy(rows)});
 const canonical=rows=>root.FieldSchema.validate(envelope(rows),catalog,baseline).records;
 const busy=()=>ui.setBusy(filePending||importPending);
 function discardPreview(){
  importToken++;importPending=false;plan=null;previewBase=null;ui.setImport(null,'');busy();
 }
 function changed(){discardPreview();ui.renderRecords(records);doc.getElementById('fieldCount').textContent=records.length+' 条记录';}
 function updateBack(target){back.href=root.FieldCatalog.resolve(catalog,target)?root.FieldCatalog.href(target):'viewer.html';}
 function add(form){
  if(filePending||importPending)return;
  try{
   const id='field-'+(root.crypto.randomUUID?root.crypto.randomUUID():Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));
   records=canonical([...records,{id,...form,attachments:copy(attachments)}]);
   fileToken++;attachments=[];ui.clearDraft();changed();ui.setStatus('已加入本次记录。请导出 JSON，并保留附件原文件。');
  }catch(e){ui.setStatus(error(e),true);}
 }
 async function files(selected){
  const token=++fileToken;attachments=[];ui.setAttachments([]);filePending=true;busy();
  try{
   const rows=await root.FieldFiles.inspect(selected);
   if(token!==fileToken)return;
   attachments=rows;ui.setAttachments(rows);ui.setStatus(rows.length?'已登记附件校验值；原文件未上传。':'已清空附件。');
  }catch(e){if(token===fileToken){attachments=[];doc.getElementById('fieldFiles').value='';ui.setStatus(error(e),true);}}
  finally{if(token===fileToken){filePending=false;busy();}}
 }
 async function preview(file){
  discardPreview();const token=importToken;
  if(filePending){ui.setStatus('请等待附件检查完成。',true);return;}
  if(!file){ui.setStatus('请先选择记录 JSON。',true);return;}
  if(!Number.isSafeInteger(file.size)||file.size>2097152){ui.setStatus('记录文件不能超过 2 MB。',true);return;}
  importPending=true;busy();
  try{
   const text=await file.text();if(token!==importToken)return;
   const incoming=root.FieldSchema.parse(text,catalog,baseline);
   const candidate=root.FieldMerge.plan(records,incoming.records);
   plan=candidate;previewBase=copy(records);
   ui.setImport(plan,plan.conflicts.length?'存在同编号的不同内容，未合并。请保留两份文件并核对。':'预览已完成，确认后才会加入本次记录。');
   ui.setStatus('导入预览不会修改地图。');
  }catch(e){if(token===importToken){plan=null;previewBase=null;ui.setImport(null,'');ui.setStatus(error(e),true);}}
  finally{if(token===importToken){importPending=false;busy();}}
 }
 function apply(){
  if(filePending||importPending||!plan||plan.conflicts.length)return;
  try{
   if(!root.FieldSchema.same(records,previewBase))throw new Error('本次记录已变化，请重新预览。');
   const next=canonical(plan.records),count=plan.added.length;
   records=next;changed();doc.getElementById('fieldImport').value='';
   ui.setStatus('已合并 '+count+' 条新记录。请导出保存。');
  }catch(e){discardPreview();ui.setStatus(error(e),true);}
 }
 function exportRecords(){
  if(filePending||importPending)return;
  let url;
  try{
   const payload=root.FieldSchema.validate(envelope(records),catalog,baseline);
   const blob=new Blob([JSON.stringify(payload,null,2)+'\n'],{type:'application/json;charset=utf-8'});
   url=URL.createObjectURL(blob);const a=doc.createElement('a');a.href=url;a.download='campus-field-evidence-'+new Date().toISOString().slice(0,10)+'.json';
   doc.body.append(a);a.click();a.remove();exported=JSON.stringify(records);
   ui.setStatus('已发起 JSON 下载。请确认文件已保存，并连同附件原文件一起提供。');
  }catch(e){ui.setStatus(error(e),true);}
  finally{if(url)setTimeout(()=>URL.revokeObjectURL(url),1000);}
 }
 const ui=root.FieldView.mount({
  doc,container,catalog,onTargetChange:updateBack,onAdd:add,onFiles:files,
  onExport:exportRecords,onImportPreview:preview,onImportApply:apply,
  onImportCancel:discardPreview,onRemove:id=>{records=records.filter(r=>r.id!==id);changed();ui.setStatus('已从本次记录中移除。');}
 });
 const params=new URLSearchParams(location.hash.slice(1)),target={dataset:params.get('dataset'),buildingId:params.get('building'),floorKey:params.get('floor'),spaceId:params.get('space')};
 if(target.dataset==='legacy'&&target.buildingId==='legacy-campus'&&target.floorKey==='总图'&&target.spaceId==='cam-008')target.spaceId='cam-001';
 const resolved=root.FieldCatalog.resolve(catalog,target);
 ui.setTarget(resolved?resolved.target:null);updateBack(ui.readForm().target);changed();
 if(location.hash&&!resolved)ui.setStatus('链接中的位置不在当前资料中，请重新选择楼栋与视图。',true);
 root.addEventListener('beforeunload',e=>{
  const form=ui.readForm();
  if(JSON.stringify(records)!==exported||form.observation||form.proposal||attachments.length||filePending||importPending){e.preventDefault();e.returnValue='';}
 });
 // No globals expose mutable records or alter the campus model.
})(globalThis);
