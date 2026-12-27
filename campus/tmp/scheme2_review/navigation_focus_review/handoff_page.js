(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const {prepare, check, markdown, states, categories, MAX_FILES} = FieldHandoff;
  const recordInput = byId('inputRecords'), fileInput = byId('inputFiles'), folderInput = byId('inputFolder');
  const run = byId('compareFiles'), status = byId('checkStatus'), panel = byId('report');
  const fileHint = byId('fileInfo').textContent, recordHint = byId('recordInfo').textContent;
  let parsed = null, report = null, reading = 0, pending = null;
  byId('folderPicker').hidden = !('webkitdirectory' in folderInput);

  function node(tag, text, cls) {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  }
  function message(text, error = false) {
    status.textContent = text;
    status.classList.toggle('error', error);
  }
  function invalidate() {
    pending?.abort(); pending = null;
    run.disabled = !parsed;
    run.textContent = '开始核对';
    panel.hidden = true;
    report = null;
    for (const id of ['counts','summaryNote','exceptions','fileResults','observationResults','reportTitle']) {
      byId(id).replaceChildren();
    }
    message('');
  }
  async function loadRecords() {
    const current = ++reading;
    parsed = null;
    invalidate();
    const info = byId('recordInfo'), notice = byId('versionNotice');
    notice.hidden = true; notice.textContent = '';
    const file = recordInput.files[0];
    info.className = 'selection';
    info.textContent = file ? '正在读取记录…' : recordHint;
    if (!file) return;
    try {
      if (file.size > FieldSchema.MAX_BYTES) throw new Error('记录文件不能超过 2 MiB。');
      const bytes = await file.arrayBuffer();
      if (current !== reading) return;
      const input = await prepare(bytes, FieldEvidenceData);
      if (current !== reading) return;
      parsed = input;
      info.classList.add('selected');
      info.textContent = file.name+' · '+input.records.length+' 条观察 · '+input.requirements.length+' 份原件';
      notice.textContent = input.notice;
      notice.hidden = !input.notice;
      run.disabled = false;
    } catch (e) {
      if (current !== reading) return;
      info.classList.add('error');
      info.textContent = e.message || '无法读取记录，请重新选择。';
    }
  }
  function selectOriginals(source) {
    (source === fileInput ? folderInput : fileInput).value = '';
    invalidate();
    const count = source.files.length;
    const info = byId('fileInfo');
    info.textContent = count ? '已选择 '+count+' 个文件' : fileHint;
    info.classList.toggle('selected', !!count);
  }
  function line(text, state) {
    const top = node('div', undefined, 'item-line');
    const badge = node('span', states[state], 'badge');
    badge.dataset.status = state;
    top.append(node('b',text), badge);
    return top;
  }
  function mapLink(label, href) {
    const link = node('a',label);
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener';
    return link;
  }
  function render(result) {
    const s = result.summary;
    const title = byId('reportTitle');
    title.textContent = result.status === 'text_only' ? '只有文字记录，未登记附件' : states[result.status];
    title.dataset.status = result.status;
    for (const [name, value] of [['已匹配',s.matched],['缺少原件',s.missing],['同名不符',s.mismatch],['重复副本',s.duplicates]]) {
      const cell = node('div');
      cell.append(node('strong',value),node('span',name));
      byId('counts').append(cell);
    }
    byId('summaryNote').textContent = '共 '+s.records+' 条观察，含纯文字 '+s.textOnly+' 条。登记原件 '+s.requirements+
      ' 份，已读取 '+s.hashedFiles+' 个文件，跳过未登记文件 '+s.ignored+' 个。'+(s.issues ? '另有 '+s.issues+' 个问题需要确认。' : '');
    if (s.rejected) byId('summaryNote').textContent += '所选文件中有 '+s.rejected+' 个同名文件与登记信息不符。';
    if (new Set(result.requirements.map(x => x.name)).size < s.requirements) {
      byId('summaryNote').textContent += '有不同的原件使用了相同文件名，请按编号、大小和 SHA-256 逐项核对。';
    }
    const exceptions = byId('exceptions');
    if (s.rejected || s.issues) {
      exceptions.append(node('b','这些文件需要复查'));
      for (const entry of [...result.issues,...result.rejected]) exceptions.append(node('p',entry.path+' · '+entry.reason));
    }
    const fileResults = byId('fileResults');
    const sorted = [...result.requirements].sort((a,b) => Number(a.status==='matched') - Number(b.status==='matched'));
    for (const item of sorted) {
      const li = node('li');
      li.id = 'original-'+item.id;
      li.append(line(item.id+' · '+item.name, item.status));
      li.append(node('p',item.size.toLocaleString('zh-CN')+' 字节 · '+item.recordIds.length+' 条观察引用','meta'));
      for (const path of item.matches) li.append(node('p',path,'paths'));
      const detail = node('details');
      detail.append(node('summary','查看登记的 SHA-256'), node('code',item.sha256));
      li.append(detail);
      fileResults.append(li);
    }
    if (!s.requirements) fileResults.append(node('li','没有登记原件，无法核对附件。','meta'));
    for (const rec of result.records) {
      const li = node('li');
      li.append(line(rec.location,rec.status),node('p',categories[rec.category]+' · '+(rec.observedOn || '未填日期'),'meta'),
        node('p',rec.observation));
      if (rec.proposal) li.append(node('p','修改建议　'+rec.proposal));
      for (const id of rec.attachmentIds) {
        const a = node('a','原件 '+id+' · '+result.requirements[id-1].name);
        a.href = '#original-'+id;
        li.append(a);
      }
      li.append(mapLink('在地图中查看',FieldCatalog.href(rec.target)));
      const match = SiteReview.find(rec.target);
      if (match) {
        const query = new URLSearchParams({review:match.topic.id, pair:match.topic.pairs.indexOf(match.pair)+1});
        li.append(mapLink('对照图纸',FieldCatalog.href(rec.target).replace('viewer.html#','viewer.html?'+query+'#')));
      }
      byId('observationResults').append(li);
    }
    panel.hidden = false;
    title.focus({preventScroll:true});
    if (title.getBoundingClientRect().bottom > window.innerHeight - 120) panel.scrollIntoView({block:'start'});
  }
  async function compare() {
    if (!parsed || pending) return;
    invalidate();
    const task = new AbortController();
    pending = task;
    run.disabled = true;
    run.textContent = '正在核对…';
    try {
      const originals = fileInput.files.length ? fileInput.files : folderInput.files;
      if (originals.length > MAX_FILES) throw new Error('一次最多核对 10,000 个文件，请分批选择。');
      const result = await check(parsed, originals, {signal:task.signal,progress:(n,total) => message('正在核对 '+n+' / '+total)});
      if (task.signal.aborted) return;
      render(result);
      report = result;
      message('核对完成。清空选择可移除本页记录和结果。');
    } catch (e) {
      if (!task.signal.aborted) { invalidate(); message(e.message || '核对失败，请重新选择。', true); }
    } finally {
      if (task === pending) { pending = null; run.disabled = false; run.textContent = '重新核对'; }
    }
  }
  function download(ext) {
    if (!report) return;
    const json = ext === 'json';
    const body = json ? JSON.stringify(report,null,2)+'\n' : markdown(report);
    const blob = new Blob([body],{type:json ? 'application/json;charset=utf-8' : 'text/markdown;charset=utf-8'});
    const a = node('a');
    a.download = 'campus-handoff-'+report.recordsJsonSha256.slice(0,10)+'.'+ext;
    const url = URL.createObjectURL(blob);
    try { a.href = url; document.body.append(a); a.click(); }
    finally { a.remove(); setTimeout(() => URL.revokeObjectURL(url),1000); }
  }
  recordInput.addEventListener('change',loadRecords);
  for (const input of [fileInput,folderInput]) input.addEventListener('change', () => selectOriginals(input));
  run.addEventListener('click',compare);
  byId('saveMd').addEventListener('click', () => download('md'));
  byId('saveJson').addEventListener('click', () => download('json'));
  byId('clearFiles').addEventListener('click', () => {
    recordInput.value = ''; fileInput.value = ''; folderInput.value = '';
    loadRecords(); selectOriginals(fileInput); recordInput.focus();
  });
})();
