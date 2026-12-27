// The offline page and the optional Node command use the same matching and reporting rules.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./field_schema.js'), require('./field_catalog.js'),
      require('./field_files.js'), require('./site_review.js'));
  } else {
    root.FieldHandoff = factory(root.FieldSchema, root.FieldCatalog, root.FieldFiles, SiteReview);
  }
})(globalThis, function (schema, catalog, files, review) {
  'use strict';
  const MAX_FILES = 10000;
  const MAX_READ = 1024 ** 3;
  const states = {
    matched: '已匹配', missing: '缺少原件', mismatch: '同名不符', unreadable: '读取失败',
    text_only: '仅文字', ready: '已登记的原件齐全', needs_attention: '有文件需要处理'
  };
  const categories = {name:'名称', boundary:'边界', opening:'门口', connection:'连接', other:'其他'};
  const keyOf = file => JSON.stringify([file.name, file.size, file.sha256]);
  const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;

  async function prepare(bytes, data) {
    if (bytes.byteLength > schema.MAX_BYTES) throw new Error('记录文件不能超过 2 MiB。');
    let text;
    try { text = new TextDecoder('utf-8', {fatal:true}).decode(bytes); }
    catch { throw new Error('记录文件需要使用 UTF-8 编码。'); }
    const {envelope, notice} = schema.parseSupported(text, data);
    if (!envelope.records.length) throw new Error('这份 JSON 没有记录。请先在现场记录页保存并导出。');
    if (!globalThis.crypto?.subtle) throw new Error('当前浏览器无法校验文件。请在本机直接打开离线包或使用 HTTPS。');
    const hash = await crypto.subtle.digest('SHA-256', bytes);
    const recordsJsonSha256 = Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
    const needs = new Map();
    const records = envelope.records.map(record => {
      const target = record.target;
      const loc = catalog.resolve(data.catalog, target);
      const floor = review.floorInfo(target.buildingId, target.floorKey)?.label || loc.floorName;
      const levels = target.buildingId.endsWith('-campus') ? [loc.buildingName] :
        [target.dataset === 'legacy' ? '原站' : '方案二旧图', loc.buildingName, floor];
      const location = [...levels, loc.spaceName || (levels.length === 1 ? '全图' : '整层')].join(' / ');
      const attachmentIds = record.attachments.map(file => {
        const key = keyOf(file);
        if (!needs.has(key)) needs.set(key, {id:needs.size + 1, name:file.name, size:file.size,
          sha256:file.sha256, recordIds:[]});
        const req = needs.get(key);
        req.recordIds.push(record.id);
        return req.id;
      });
      return {...record, location, attachmentIds};
    });
    return {recordsJsonSha256, sourceBytes:bytes.byteLength, baseline:envelope.baseline,
      exportedAt:envelope.exportedAt, notice, records, requirements:[...needs.values()]};
  }

  // One read per candidate, including when a photo is referenced by several observations.
  async function check(input, originals, options = {}) {
    const list = Array.from(originals);
    if (list.length > MAX_FILES) throw new Error('一次最多核对 10,000 个文件，请分批选择。');
    const requirements = input.requirements.map(item => ({...item, matches:[]}));
    const exact = new Map(requirements.map(item => [keyOf(item), item]));
    const sizes = new Map();
    for (const item of requirements) {
      if (!sizes.has(item.name)) sizes.set(item.name, new Set());
      sizes.get(item.name).add(item.size);
    }
    const issues = [...(options.issues || [])];
    const rejected = [];
    const seen = new Set(), failures = new Set(), candidates = [];
    let ignored = 0, hashedFiles = 0, hashedBytes = 0, planned = 0;
    for (const file of list) {
      if (!sizes.has(file.name)) { ignored++; continue; }
      const path = file.webkitRelativePath || file.name;
      seen.add(file.name);
      if (!sizes.get(file.name).has(file.size)) {
        rejected.push({name:file.name, path, size:file.size, reason:'大小不符'});
        continue;
      }
      planned += file.size;
      if (planned > MAX_READ) throw new Error('待校验的文件超过 1 GiB，请分批选择。本次没有生成报告。');
      candidates.push({file, path});
    }
    candidates.sort((a,b) => compare(a.path,b.path));
    const ensureActive = () => { if (options.signal?.aborted) throw new Error('已取消核对。'); };
    ensureActive();
    for (const [index,{file,path}] of candidates.entries()) {
      options.progress?.(index + 1, candidates.length);
      let actual;
      try { [actual] = await files.inspect([file]); }
      catch {
        ensureActive();
        failures.add(file.name);
        issues.push({path,reason:'无法读取或校验，请重新选择原件'});
        continue;
      }
      ensureActive();
      hashedFiles++;
      hashedBytes += file.size;
      const match = exact.get(keyOf(actual));
      if (match) {
        match.matches.push(path);
        if (file.size === 0) issues.push({path, reason:'空文件与登记相符，请确认是否遗漏原件'});
      }
      else rejected.push({name:file.name,path,size:file.size,sha256:actual.sha256,reason:'内容不符'});
    }
    rejected.sort((a,b) => compare(a.path,b.path));
    const summary = {records:input.records.length, requirements:requirements.length, matched:0,
      missing:0, mismatch:0, unreadable:0, duplicates:0, textOnly:0, ignored, hashedFiles, hashedBytes,
      rejected:rejected.length, issues:issues.length};
    for (const item of requirements) {
      item.status = item.matches.length ? 'matched' : failures.has(item.name) ? 'unreadable' :
        seen.has(item.name) ? 'mismatch' : 'missing';
      summary[item.status]++;
      summary.duplicates += Math.max(0, item.matches.length - 1);
    }
    const records = input.records.map(record => {
      const status = !record.attachmentIds.length ? 'text_only' : record.attachmentIds.every(id =>
        requirements[id-1].status === 'matched') ? 'matched' : 'needs_attention';
      if (status === 'text_only') summary.textOnly++;
      return {...record,status};
    });
    const status = issues.length || rejected.length || summary.matched !== requirements.length ? 'needs_attention' :
      requirements.length ? 'ready' : 'text_only';
    return {schemaVersion:'campus-field-handoff/2',generatedAt:new Date().toISOString(), ...input,
      status,summary,records,requirements,rejected,issues};
  }

  // Treat names and free text as literal Markdown text, including in multi-line observations.
  function plain(text) {
    return String(text).replace(/[\r\n\t]+/g,' ').replace(/[!#&*<>[\]\\_\x60|~]/g, ch => '&#'+ch.charCodeAt(0)+';');
  }
  function markdown(report) {
    const s = report.summary;
    const lines = ['# 校园现场原件核对', '', '**'+states[report.status]+'**', '',
      '只核对所选原件与登记信息是否一致。现场情况仍需人工核实。', '',
      '记录 '+s.records+' 条，含纯文字 '+s.textOnly+' 条。登记原件 '+s.requirements+' 份，已匹配 '+s.matched+
        ' 份，缺少 '+s.missing+' 份，同名不符 '+s.mismatch+' 份，无法读取 '+s.unreadable+' 份。',
      '多出的副本 '+s.duplicates+' 份，同名且未匹配的文件 '+s.rejected+' 份，未登记跳过 '+s.ignored+' 份。', '',
      '核对时间 '+report.generatedAt, '', '记录文件 SHA-256 '+report.recordsJsonSha256];
    if (new Set(report.requirements.map(item => item.name)).size < s.requirements) lines.push('', '同一文件名可能对应不同原件。请逐项查看大小和 SHA-256。');
    if (report.notice) lines.push('',report.notice);
    if (report.rejected.length || report.issues.length) {
      lines.push('', '## 需要复查的文件', '');
      for (const item of [...report.issues,...report.rejected]) lines.push('- '+plain(item.path)+' · '+plain(item.reason));
    }
    lines.push('', '## 登记原件');
    if (!s.requirements) lines.push('', '本次仅有文字记录。');
    for (const item of report.requirements) {
      lines.push('', '### '+item.id+' · '+plain(item.name)+' · '+states[item.status], '',
        item.size+' 字节 · SHA-256 '+item.sha256, '');
      for (const path of item.matches) lines.push('- '+plain(path));
    }
    lines.push('', '## 现场观察');
    for (const record of report.records) {
      lines.push('', '### '+plain(record.location), '', plain(record.id)+' · '+categories[record.category]+
        ' · '+(record.observedOn || '未填日期')+' · '+states[record.status], '',
        ...record.observation.split(/\r\n?|\n/).map(line => '> '+plain(line)));
      if (record.proposal) lines.push('', '修改建议　'+plain(record.proposal));
      if (record.attachmentIds.length) lines.push('', '对应原件编号 '+record.attachmentIds.join('、'));
    }
    return lines.join('\n')+'\n';
  }
  return {prepare,check,markdown,states,categories,MAX_FILES};
});
