(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.CampusLookupQuery = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this), function () {
  'use strict';

  var MAX_QUERY_CODEPOINTS = 128;
  var DEFAULT_LIMIT = 25;
  var MIN_LIMIT = 1;
  var MAX_LIMIT = 50;

  function normalize(value) {
    return String(value == null ? '' : value)
      .normalize('NFKC')
      .toLowerCase()
      .trim()
      .replace(/\s+/g, ' ');
  }

  function countCodepoints(str) {
    var count = 0;
    for (var i = 0; i < str.length; i++) {
      var code = str.charCodeAt(i);
      if (code >= 0xD800 && code <= 0xDBFF && i + 1 < str.length) {
        var next = str.charCodeAt(i + 1);
        if (next >= 0xDC00 && next <= 0xDFFF) {
          i++;
        }
      }
      count++;
    }
    return count;
  }

  function clampLimit(value) {
    if (value === undefined || value === null) {
      return DEFAULT_LIMIT;
    }
    var num = Number(value);
    if (!isFinite(num) || Math.floor(num) !== num) {
      return DEFAULT_LIMIT;
    }
    if (num < MIN_LIMIT) {
      return MIN_LIMIT;
    }
    if (num > MAX_LIMIT) {
      return MAX_LIMIT;
    }
    return num;
  }

  function clampOffset(value) {
    if (value === undefined || value === null) {
      return 0;
    }
    var num = Number(value);
    if (!isFinite(num) || Math.floor(num) !== num || num < 0) {
      return 0;
    }
    return num;
  }

  function readAliases(record) {
    if (!record || !Array.isArray(record.aliases)) {
      return [];
    }
    var out = [];
    for (var i = 0; i < record.aliases.length; i++) {
      var alias = record.aliases[i];
      if (typeof alias === 'string') {
        out.push(normalize(alias));
      }
    }
    return out;
  }

  function termMatches(term, fields) {
    for (var i = 0; i < fields.length; i++) {
      if (fields[i].indexOf(term) !== -1) {
        return true;
      }
    }
    return false;
  }

  function scoreRecord(record, wholeQuery) {
    if (wholeQuery === '') {
      return 0;
    }
    var spaceId = record.spaceId == null ? '' : normalize(record.spaceId);
    var label = normalize(record.label);
    var score;
    if (spaceId !== '' && spaceId === wholeQuery) {
      score = 1000;
    } else if ((record.buildingId === 'scheme2-campus' || record.buildingId === 'legacy-campus') &&
               readAliases(record).includes(wholeQuery)) {
      score = 700;
    } else if (label !== '' && label === wholeQuery) {
      score = 800;
    } else if ((label !== '' && label.indexOf(wholeQuery) === 0) ||
               (spaceId !== '' && spaceId.indexOf(wholeQuery) === 0)) {
      score = 600;
    } else if ((label !== '' && label.indexOf(wholeQuery) !== -1) ||
               (spaceId !== '' && spaceId.indexOf(wholeQuery) !== -1)) {
      score = 300;
    } else {
      score = 100;
    }
    if (record.kind === 'view') {
      score += 40;
    }
    return score;
  }

  function search(index, query, options) {
    if (!Array.isArray(index)) {
      throw new TypeError('CampusLookupQuery.search: index must be an array');
    }
    var opts = options == null ? {} : options;
    if (typeof opts !== 'object') {
      throw new TypeError('CampusLookupQuery.search: options must be an object');
    }
    var dataset = opts.dataset;
    if (dataset !== 'scheme2' && dataset !== 'legacy') {
      throw new RangeError('CampusLookupQuery.search: options.dataset must be scheme2 or legacy');
    }
    var buildingId = opts.buildingId;
    if (buildingId !== undefined && buildingId !== null && buildingId !== '') {
      buildingId = String(buildingId);
    } else {
      buildingId = null;
    }
    var kind = opts.kind === undefined ? 'all' : opts.kind;
    if (kind !== 'all' && kind !== 'view' && kind !== 'space') {
      throw new RangeError('CampusLookupQuery.search: options.kind must be all, view or space');
    }
    var limit = clampLimit(opts.limit);
    var requestedOffset = clampOffset(opts.offset);

    var rawQuery = query == null ? '' : String(query);
    if (countCodepoints(rawQuery) > MAX_QUERY_CODEPOINTS) {
      return { total: 0, items: [], offset: 0, limit: limit, tooLong: true };
    }

    var normalizedQuery = normalize(rawQuery);
    var terms = normalizedQuery === '' ? [] : normalizedQuery.split(' ');
    var isViewOnly = normalizedQuery === '';

    var matched = [];
    for (var i = 0; i < index.length; i++) {
      var record = index[i];
      if (!record || typeof record !== 'object') {
        continue;
      }
      if (record.dataset !== dataset) {
        continue;
      }
      if (buildingId !== null && String(record.buildingId) !== buildingId) {
        continue;
      }
      if (kind === 'view' && record.kind !== 'view') {
        continue;
      }
      if (kind === 'space' && record.kind !== 'space') {
        continue;
      }
      if (isViewOnly) {
        if (record.kind !== 'view') {
          continue;
        }
        matched.push({ record: record, score: 0, order: matched.length, idx: i });
        continue;
      }
      var fields = [
        record.label,
        record.spaceId,
        record.buildingId,
        record.buildingLabel,
        record.floorKey,
        record.floorLabel
      ].map(function (value) { return normalize(value); })
        .concat(readAliases(record));
      var ok = true;
      for (var t = 0; t < terms.length; t++) {
        if (!termMatches(terms[t], fields)) {
          ok = false;
          break;
        }
      }
      if (ok) {
        matched.push({ record: record, score: scoreRecord(record, normalizedQuery), order: i, idx: i });
      }
    }

    matched.sort(function (a, b) {
      if (b.score !== a.score) {
        return b.score - a.score;
      }
      return a.order - b.order;
    });

    var total = matched.length;
    var offset = requestedOffset;
    if (total === 0) {
      offset = 0;
    } else {
      var lastPageStart = Math.floor((total - 1) / limit) * limit;
      if (offset > lastPageStart) {
        offset = lastPageStart;
      }
    }

    var items = [];
    var end = Math.min(total, offset + limit);
    for (var m = offset; m < end; m++) {
      items.push(matched[m].record);
    }

    return {
      total: total,
      items: items,
      offset: offset,
      limit: limit,
      tooLong: false
    };
  }

  return {
    normalize: normalize,
    search: search
  };
});
