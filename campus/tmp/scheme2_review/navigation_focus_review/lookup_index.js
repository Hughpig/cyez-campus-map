(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.CampusLookupIndex = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this), function () {
  'use strict';

  var DATASETS = ['scheme2', 'legacy'];
  var FIELDS = ['key', 'kind', 'dataset', 'buildingId', 'buildingLabel', 'floorKey', 'floorLabel', 'spaceId', 'label', 'sourcePage', 'basis', 'aliases'];

  function normalize(value) {
    return String(value === null || value === undefined ? '' : value)
      .normalize('NFKC')
      .toLowerCase()
      .trim()
      .replace(/\s+/g, ' ');
  }

  function requireIdentity(value, what) {
    var t = typeof value;
    if (t === 'string') {
      if (value.trim().length === 0) throw new TypeError('CampusLookupIndex: missing ' + what);
      return value;
    }
    if (t === 'number') {
      if (!isFinite(value)) throw new TypeError('CampusLookupIndex: invalid ' + what);
      return String(value);
    }
    throw new TypeError('CampusLookupIndex: missing ' + what);
  }

  function pageOf(floor, dataset) {
    var p = dataset === 'scheme2' ? floor.sourcePage : floor.pdfPage;
    return (typeof p === 'number' && Number.isInteger(p)) ? p : null;
  }

  function labelText(value) {
    if (value === null || value === undefined) return '';
    return String(value).replace(/\r\n|\r|\n/g, ' · ');
  }

  function nonBlankText(value) {
    if (value === null || value === undefined) return null;
    if (typeof value !== 'string' && typeof value !== 'number') return null;
    var s = labelText(value);
    return s.trim().length > 0 ? s : null;
  }

  function copyAliases(aliases) {
    var out = [];
    if (!Array.isArray(aliases)) return out;
    for (var i = 0; i < aliases.length; i++) {
      if (typeof aliases[i] === 'string') out.push(aliases[i]);
    }
    return out;
  }

  function buildIndex(datasets, siteLabels) {
    if (!datasets || typeof datasets !== 'object') throw new TypeError('CampusLookupIndex: datasets required');
    var sites = (siteLabels && typeof siteLabels === 'object') ? siteLabels : {};
    var out = [];
    var seen = Object.create(null);

    function push(rec) {
      if (seen[rec.key]) throw new Error('CampusLookupIndex: duplicate record ' + rec.key);
      seen[rec.key] = true;
      out.push(rec);
    }

    for (var d = 0; d < DATASETS.length; d++) {
      var dataset = DATASETS[d];
      var pack = datasets[dataset];
      var buildings = (pack && Array.isArray(pack.buildings)) ? pack.buildings : [];
      for (var bi = 0; bi < buildings.length; bi++) {
        var b = buildings[bi];
        if (!b || typeof b !== 'object') throw new TypeError('CampusLookupIndex: invalid building in ' + dataset);
        var buildingId = requireIdentity(b.id, 'building id');
        var buildingLabel = requireIdentity(b.building, 'building label');
        var buildingAliases = copyAliases(b.aliases);
        var floors = Array.isArray(b.floors) ? b.floors : [];
        for (var fi = 0; fi < floors.length; fi++) {
          var f = floors[fi];
          if (!f || typeof f !== 'object') throw new TypeError('CampusLookupIndex: invalid floor in ' + dataset);
          var floorId = requireIdentity(f.id, 'floor id');
          var floorKey = dataset === 'scheme2' ? requireIdentity(f.sourceLevel, 'floor sourceLevel') : floorId;
          var info = typeof SiteReview !== 'undefined' && SiteReview.floorInfo(buildingId, floorKey);
          var floorLabel = info ? info.label : String(f.id);
          var sourcePage = pageOf(f, dataset);

          push({
            key: JSON.stringify([dataset, buildingId, floorKey, null]),
            kind: 'view',
            dataset: dataset,
            buildingId: buildingId,
            buildingLabel: buildingLabel,
            floorKey: floorKey,
            floorLabel: floorLabel,
            spaceId: null,
            label: floorLabel,
            sourcePage: sourcePage,
            basis: '楼层视图',
            aliases: buildingAliases.slice()
          });

          var rooms = Array.isArray(f.rooms) ? f.rooms : [];
          for (var ri = 0; ri < rooms.length; ri++) {
            var r = rooms[ri];
            if (!r || typeof r !== 'object') throw new TypeError('CampusLookupIndex: invalid room in ' + dataset);
            var spaceId = requireIdentity(r.id, 'room id');
            var label;
            var basis;
            if (dataset === 'scheme2' && b.sourceCampus === true) {
              var site = sites[spaceId];
              var siteText = nonBlankText(site);
              if (siteText !== null) label = siteText;
              else {
                var srcLabel = nonBlankText(r.sourceLabel);
                label = srcLabel !== null ? srcLabel : '未标注空间';
              }
              basis = '来源总图';
            } else if (dataset === 'scheme2') {
              var src2 = nonBlankText(r.sourceLabel);
              if (src2 !== null) {
                label = src2;
                basis = '图纸原文';
              } else {
                label = '未标注空间';
                basis = '未标注';
              }
            } else {
              label = String(r.name);
              basis = '原站资料';
            }
            push({
              key: JSON.stringify([dataset, buildingId, floorKey, spaceId]),
              kind: 'space',
              dataset: dataset,
              buildingId: buildingId,
              buildingLabel: buildingLabel,
              floorKey: floorKey,
              floorLabel: floorLabel,
              spaceId: spaceId,
              label: label,
              sourcePage: sourcePage,
              basis: basis,
              aliases: copyAliases(b.aliases).concat(copyAliases(r.aliases))
            });
          }
        }
      }
    }
    return out;
  }

  return Object.freeze({
    normalize: normalize,
    buildIndex: buildIndex,
    FIELDS: Object.freeze(FIELDS.slice())
  });
});
