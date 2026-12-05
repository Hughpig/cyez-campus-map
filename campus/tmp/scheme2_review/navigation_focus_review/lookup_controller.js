(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CampusLookupController = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var LIMIT = 25;
  var DATASETS = ['scheme2', 'legacy'];

  function fail(msg) { throw new Error('CampusLookupController: ' + msg); }
  function isFn(v) { return typeof v === 'function'; }
  function recordKey(rec) {
    return JSON.stringify([rec.dataset, rec.buildingId, rec.floorKey, rec.spaceId]);
  }
  function copyRecord(rec) {
    return {
      key: rec.key,
      kind: rec.kind,
      dataset: rec.dataset,
      buildingId: rec.buildingId,
      buildingLabel: rec.buildingLabel,
      floorKey: rec.floorKey,
      floorLabel: rec.floorLabel,
      spaceId: rec.spaceId,
      label: rec.label,
      sourcePage: rec.sourcePage,
      basis: rec.basis,
      aliases: rec.aliases.slice()
    };
  }

  function create(deps) {
    deps = deps || {};
    var document = deps.document;
    var datasets = deps.datasets;
    var siteLabels = deps.siteLabels;
    var Index = deps.Index;
    var Query = deps.Query;
    var View = deps.View;
    var currentDataset = deps.currentDataset;
    var onNavigate = deps.onNavigate;

    if (!document) fail('document required');
    if (!Index || !isFn(Index.buildIndex)) fail('Index.buildIndex required');
    if (!Query || !isFn(Query.search)) fail('Query.search required');
    if (!View || !isFn(View.create)) fail('View.create required');

    var built = Index.buildIndex(datasets, siteLabels || {});
    if (!Array.isArray(built)) fail('buildIndex must return array');

    var keyMap = Object.create(null);
    var state = {
      dataset: null,
      buildingId: '',
      kind: 'all',
      query: '',
      offset: 0
    };
    var opener = null;
    var isOpen = false;

    function freezeRec(rec, i) {
      if (!rec || typeof rec !== 'object') fail('record ' + i + ' invalid');
      if (rec.kind !== 'view' && rec.kind !== 'space') fail('record ' + i + ' kind');
      if (DATASETS.indexOf(rec.dataset) === -1) fail('record ' + i + ' dataset');
      if (typeof rec.buildingId !== 'string' || rec.buildingId === '') fail('record ' + i + ' buildingId');
      if (typeof rec.floorKey !== 'string' || rec.floorKey === '') fail('record ' + i + ' floorKey');
      if (rec.kind === 'space' && (typeof rec.spaceId !== 'string' || rec.spaceId === '')) fail('record ' + i + ' spaceId');
      if (rec.kind === 'view' && rec.spaceId !== null) fail('record ' + i + ' view spaceId');
      if (typeof rec.key !== 'string' || rec.key === '' || rec.key !== recordKey(rec)) fail('record ' + i + ' key');
      if (keyMap[rec.key]) fail('duplicate key ' + rec.key);

      var aliases = Array.isArray(rec.aliases) ? rec.aliases.slice() : [];
      for (var a = 0; a < aliases.length; a++) {
        if (typeof aliases[a] !== 'string') fail('record ' + i + ' alias type');
      }
      Object.freeze(aliases);

      var frozen = Object.freeze({
        key: rec.key, kind: rec.kind, dataset: rec.dataset,
        buildingId: rec.buildingId, buildingLabel: rec.buildingLabel,
        floorKey: rec.floorKey, floorLabel: rec.floorLabel,
        spaceId: rec.spaceId, label: rec.label,
        sourcePage: rec.sourcePage, basis: rec.basis,
        aliases: aliases
      });
      keyMap[rec.key] = frozen;
      return frozen;
    }

    var frozenIndex = Object.freeze(built.map(freezeRec));

    function resolveDataset() {
      var d = null;
      if (isFn(currentDataset)) {
        try { d = currentDataset(); } catch (e) { d = null; }
      }
      return DATASETS.indexOf(d) !== -1 ? d : 'scheme2';
    }

    function buildingChoices(dataset) {
      var seen = Object.create(null);
      var list = [];
      for (var i = 0; i < frozenIndex.length; i++) {
        var r = frozenIndex[i];
        if (r.dataset !== dataset) continue;
        if (seen[r.buildingId]) continue;
        seen[r.buildingId] = true;
        list.push({ id: r.buildingId, label: r.buildingLabel });
      }
      return list;
    }

    function runSearch() {
      var result = Query.search(frozenIndex, state.query, {
        dataset: state.dataset,
        buildingId: state.buildingId || undefined,
        kind: state.kind,
        limit: LIMIT,
        offset: state.offset
      });
      var limit = result && typeof result.limit === 'number' ? result.limit : LIMIT;
      if (limit > 0 && typeof result.offset === 'number') {
        state.offset = result.offset;
      } else if (limit > 0) {
        state.offset = 0;
      }
      view.render(result, state.query);
    }

    function resetOffset() { state.offset = 0; }

    function onFilterChange(field, value) {
      if (field === 'query') {
        state.query = typeof value === 'string' ? value : '';
        resetOffset();
      } else if (field === 'dataset') {
        if (DATASETS.indexOf(value) === -1) return;
        state.dataset = value;
        state.buildingId = '';
        resetOffset();
        var choices = buildingChoices(state.dataset);
        if (view && isFn(view.setBuildings)) {
          view.setBuildings(choices);
        }
      } else if (field === 'buildingId') {
        state.buildingId = typeof value === 'string' ? value : '';
        resetOffset();
      } else if (field === 'kind') {
        if (value !== 'all' && value !== 'view' && value !== 'space') return;
        state.kind = value;
        resetOffset();
      } else {
        return;
      }
      runSearch();
    }

    function onPage(delta) {
      if (delta === -1 || delta === 1) {
        state.offset = Math.max(0, state.offset + delta * LIMIT);
      } else {
        return;
      }
      runSearch();
    }

    function matchesTuple(src, rec) {
      if (!src || typeof src !== 'object') return false;
      if (typeof src.key !== 'string' || src.key === '') return false;
      if (src.kind !== 'view' && src.kind !== 'space') return false;
      if (src.kind !== rec.kind) return false;
      if (src.key !== rec.key || src.key !== recordKey(src)) return false;
      if (src.dataset !== rec.dataset) return false;
      if (src.buildingId !== rec.buildingId) return false;
      if (src.floorKey !== rec.floorKey) return false;
      if (src.spaceId !== rec.spaceId) return false;
      return true;
    }

    function onSelect(selected) {
      if (!selected || typeof selected !== 'object') return;
      if (typeof selected.key !== 'string') return;
      if (!Object.prototype.hasOwnProperty.call(keyMap, selected.key)) return;
      var rec = keyMap[selected.key];
      if (!rec || rec !== frozenIndex[frozenIndex.indexOf(rec)]) return;
      if (!matchesTuple(selected, rec)) return;
      if (!isFn(onNavigate)) return;
      var copy = copyRecord(rec);
      var navigated = false;
      try { navigated = onNavigate(copy); } catch (e) { navigated = false; }
      if (navigated === true) {
        closeWith({ restoreFocus: false });
      }
    }

    function onClose() {
      isOpen = false;
      opener = null;
    }

    var view = View.create({
      document: document,
      onChange: onFilterChange,
      onSelect: onSelect,
      onPage: onPage,
      onClose: onClose
    });

    function closeWith(opts) {
      if (view && isFn(view.close)) view.close(opts || {});
      isOpen = false;
      opener = null;
    }

    function open(openerEl) {
      opener = openerEl || null;
      isOpen = true;
      state.dataset = resolveDataset();
      state.buildingId = '';
      state.kind = 'all';
      state.query = '';
      state.offset = 0;
      var choices = buildingChoices(state.dataset);
      if (view && isFn(view.open)) {
        view.open({
          dataset: state.dataset,
          buildings: choices,
          opener: opener
        });
      }
      runSearch();
    }

    return {
      open: open,
      close: function () { closeWith({}); },
      index: frozenIndex
    };
  }

  return { create: create };
});
