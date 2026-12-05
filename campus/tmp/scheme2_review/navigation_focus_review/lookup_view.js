(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CampusLookupView = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var DATASET_LABELS = { scheme2: '方案二图纸', legacy: '原站资料' };
  var KIND_LABELS = [['all', '楼层和空间'], ['view', '仅楼层'], ['space', '仅空间']];

  function str(v) { return String(v == null ? '' : v); }

  function isValidResult(result) {
    return result && typeof result === 'object' && Array.isArray(result.items);
  }

  function buildHref(rec) {
    var params = new URLSearchParams();
    params.set('dataset', str(rec.dataset));
    params.set('building', str(rec.buildingId));
    params.set('floor', str(rec.floorKey));
    if (rec.spaceId != null) params.set('space', str(rec.spaceId));
    return 'viewer.html#' + params.toString();
  }

  function metadataText(rec) {
    var parts = [str(rec.buildingLabel), str(rec.floorLabel), str(rec.basis)];
    var page = rec.sourcePage;
    if (typeof page === 'number' && isFinite(page) && Math.floor(page) === page) {
      parts.push('来源页 p' + page);
    }
    return parts.join(' · ');
  }

  function create(config) {
    var cfg = config || {};
    var doc = cfg.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) throw new Error('CampusLookupView.create requires a document');

    var onChange = typeof cfg.onChange === 'function' ? cfg.onChange : function () {};
    var onSelect = typeof cfg.onSelect === 'function' ? cfg.onSelect : function () {};
    var onPage = typeof cfg.onPage === 'function' ? cfg.onPage : function () {};
    var onClose = typeof cfg.onClose === 'function' ? cfg.onClose : function () {};

    var opener = null;
    var restoreRequested = false;
    var buildings = [];
    var lastResult = null;

    function el(tag, attrs, text) {
      var node = doc.createElement(tag);
      if (attrs) {
        Object.keys(attrs).forEach(function (k) {
          if (k === 'className') node.className = attrs[k];
          else if (k === 'text') node.textContent = attrs[k];
          else node.setAttribute(k, attrs[k]);
        });
      }
      if (text != null) node.textContent = text;
      return node;
    }

    function withLabel(textText, id, control) {
      var wrap = el('div', { className: 'campus-lookup-field' });
      var label = el('label', { 'for': id, className: 'campus-lookup-label' }, textText);
      wrap.appendChild(label);
      wrap.appendChild(control);
      return wrap;
    }

    var dialog = el('dialog', { id: 'campusLookupDialog', className: 'campus-lookup-dialog', 'aria-labelledby': 'campusLookupTitle' });

    var header = el('div', { className: 'campus-lookup-topbar' });
    header.appendChild(el('h2', { id: 'campusLookupTitle', className: 'campus-lookup-title' }, '跨楼层查找'));
    var closeBtn = el('button', { id: 'campusLookupClose', type: 'button', className: 'campus-lookup-close' }, '关闭');
    header.appendChild(closeBtn);
    dialog.appendChild(header);

    var queryInput = el('input', { id: 'campusLookupQuery', type: 'search', maxlength: '128', className: 'campus-lookup-input', autocomplete: 'off', spellcheck: 'false' });
    var queryRow = el('div', { className: 'campus-lookup-row' });
    queryRow.appendChild(withLabel('查找', 'campusLookupQuery', queryInput));
    dialog.appendChild(queryRow);

    var datasetSel = el('select', { id: 'campusLookupDataset', className: 'campus-lookup-select' });
    [['scheme2', '方案二图纸'], ['legacy', '原站资料']].forEach(function (p) {
      datasetSel.appendChild(el('option', { value: p[0] }, p[1]));
    });

    var buildingSel = el('select', { id: 'campusLookupBuilding', className: 'campus-lookup-select' });

    var kindSel = el('select', { id: 'campusLookupKind', className: 'campus-lookup-select' });
    KIND_LABELS.forEach(function (p) {
      kindSel.appendChild(el('option', { value: p[0] }, p[1]));
    });

    var filters = el('div', { className: 'campus-lookup-filters' });
    filters.appendChild(withLabel('数据', 'campusLookupDataset', datasetSel));
    filters.appendChild(withLabel('楼栋', 'campusLookupBuilding', buildingSel));
    filters.appendChild(withLabel('范围', 'campusLookupKind', kindSel));
    dialog.appendChild(filters);

    var status = el('p', { id: 'campusLookupStatus', 'role': 'status', 'aria-live': 'polite', className: 'campus-lookup-status' });
    dialog.appendChild(status);

    var results = el('ol', { id: 'campusLookupResults', className: 'campus-lookup-results' });
    dialog.appendChild(results);

    var pager = el('div', { className: 'campus-lookup-pager' });
    var prevBtn = el('button', { id: 'campusLookupPrev', type: 'button', className: 'campus-lookup-page-btn', disabled: '' }, '上一页');
    var nextBtn = el('button', { id: 'campusLookupNext', type: 'button', className: 'campus-lookup-page-btn', disabled: '' }, '下一页');
    pager.appendChild(prevBtn);
    pager.appendChild(nextBtn);
    dialog.appendChild(pager);

    dialog.appendChild(el('p', { className: 'campus-lookup-disclaimer' }, '结果用于查阅图纸，现状用途与通行仍待核。'));

    var elements = {
      dialog: dialog, query: queryInput, dataset: datasetSel, building: buildingSel,
      kind: kindSel, status: status, results: results, prev: prevBtn, next: nextBtn, close: closeBtn
    };

    function fillBuildings(list) {
      buildings = Array.isArray(list) ? list.slice() : [];
      var current = buildingSel.value;
      while (buildingSel.firstChild) buildingSel.removeChild(buildingSel.firstChild);
      buildingSel.appendChild(el('option', { value: '' }, '全部楼栋'));
      buildings.forEach(function (b) {
        if (!b || b.id == null) return;
        buildingSel.appendChild(el('option', { value: str(b.id) }, str(b.label)));
      });
      var ok = current === '' || buildings.some(function (b) { return b && str(b.id) === current; });
      buildingSel.value = ok ? current : '';
    }

    function render(result, query) {
      var q = str(query);
      lastResult = isValidResult(result) ? result : { total: 0, items: [], offset: 0, limit: 25, tooLong: false };
      var res = lastResult;
      while (results.firstChild) results.removeChild(results.firstChild);

      var items = Array.isArray(res.items) ? res.items : [];
      var total = typeof res.total === 'number' && isFinite(res.total) ? res.total : items.length;
      var offset = typeof res.offset === 'number' && isFinite(res.offset) ? res.offset : 0;
      var limit = typeof res.limit === 'number' && isFinite(res.limit) && res.limit > 0 ? res.limit : 25;

      var rangeText = '共 ' + total + ' 项，显示第 ' + (offset + 1) + '–' + (offset + items.length) + ' 项';
      if (res.tooLong) {
        status.textContent = '查询请控制在128个字符以内';
      } else if (q.trim() === '') {
        status.textContent = '浏览楼层，或输入图纸名称、楼名和编号' + (items.length > 0 ? '；' + rangeText : '；没有匹配结果');
      } else if (total === 0 || items.length === 0) {
        status.textContent = '没有匹配结果';
      } else {
        status.textContent = rangeText;
      }

      items.forEach(function (rec) {
        if (!rec) return;
        var li = el('li', { className: 'campus-lookup-result' });
        var a = el('a', { className: 'campus-lookup-link', href: buildHref(rec) }, str(rec.label));
        a.addEventListener('click', function (ev) {
          if (ev.defaultPrevented) return;
          if (ev.button !== 0) return;
          if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
          ev.preventDefault();
          onSelect(rec);
        });
        li.appendChild(a);
        var meta = el('span', { className: 'campus-lookup-meta' });
        if (rec.spaceId != null) {
          meta.appendChild(el('span', { className: 'campus-lookup-id' }, str(rec.spaceId)));
          meta.appendChild(doc.createTextNode(' · '));
        }
        meta.appendChild(doc.createTextNode(metadataText(rec)));
        li.appendChild(meta);
        results.appendChild(li);
      });

      var hasItems = !res.tooLong && items.length > 0;
      var atStart = !hasItems || offset <= 0;
      var atEnd = !hasItems || offset + items.length >= total;
      prevBtn.disabled = atStart;
      nextBtn.disabled = atEnd;
    }

    function doClose(restore) {
      if (!dialog.open) {
        opener = null;
        restoreRequested = false;
        return;
      }
      restoreRequested = !!restore;
      if (typeof dialog.close === 'function') dialog.close();
      else {
        dialog.removeAttribute('open');
        handleClosed();
      }
    }

    function handleClosed() {
      var shouldRestore = restoreRequested;
      var target = opener;
      restoreRequested = false;
      opener = null;
      if (shouldRestore && target && typeof target.focus === 'function') {
        try { target.focus(); } catch (e) { /* ignore */ }
      }
      onClose();
    }

    dialog.addEventListener('close', handleClosed);
    dialog.addEventListener('cancel', function (ev) {
      ev.preventDefault();
      doClose(true);
    });
    closeBtn.addEventListener('click', function () { doClose(true); });

    queryInput.addEventListener('input', function () { onChange('query', queryInput.value); });
    datasetSel.addEventListener('change', function () {
      buildingSel.value = '';
      onChange('dataset', datasetSel.value);
    });
    buildingSel.addEventListener('change', function () { onChange('buildingId', buildingSel.value); });
    kindSel.addEventListener('change', function () { onChange('kind', kindSel.value); });

    prevBtn.addEventListener('click', function () { if (!prevBtn.disabled) onPage(-1); });
    nextBtn.addEventListener('click', function () { if (!nextBtn.disabled) onPage(1); });

    var body = doc.body || doc.documentElement;
    body.appendChild(dialog);

    function open(opts) {
      var o = opts || {};
      opener = o.opener && typeof o.opener.focus === 'function' ? o.opener : null;
      restoreRequested = false;
      queryInput.value = '';
      kindSel.value = 'all';
      datasetSel.value = DATASET_LABELS[o.dataset] ? o.dataset : 'scheme2';
      fillBuildings(Array.isArray(o.buildings) ? o.buildings : []);
      buildingSel.value = '';
      render(null, '');
      if (typeof dialog.showModal === 'function') {
        try { dialog.showModal(); } catch (e) { dialog.setAttribute('open', ''); }
      } else {
        dialog.setAttribute('open', '');
      }
      try { queryInput.focus(); } catch (e) { /* ignore */ }
    }

    function close(opts) {
      var o = opts || {};
      doClose(o.restoreFocus === false ? false : true);
    }

    function setBuildings(list) {
      fillBuildings(Array.isArray(list) ? list : []);
    }

    function getFilters() {
      return {
        dataset: datasetSel.value,
        buildingId: buildingSel.value,
        kind: kindSel.value,
        query: queryInput.value
      };
    }

    return {
      open: open,
      close: close,
      setBuildings: setBuildings,
      getFilters: getFilters,
      render: render,
      elements: elements
    };
  }

  return { create: create };
});