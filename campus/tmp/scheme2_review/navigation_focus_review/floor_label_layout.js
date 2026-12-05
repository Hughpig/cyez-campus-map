(function (root, factory) {
  if (typeof module === 'object' && module && module.exports) {
    module.exports = factory();
  } else if (root) {
    root.FloorLabelLayout = factory();
  }
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  function isFiniteNumber(v) {
    return typeof v === 'number' && isFinite(v);
  }

  function checkFinite(v, what) {
    if (!isFiniteNumber(v)) {
      throw new Error('FloorLabelLayout: ' + what + ' must be a finite number');
    }
    return v;
  }

  function layout(items, options) {
    if (!Array.isArray(items)) {
      throw new Error('FloorLabelLayout: items must be an array');
    }
    var opts = options == null ? {} : options;
    if (typeof opts !== 'object') {
      throw new Error('FloorLabelLayout: options must be an object');
    }

    var viewW = checkFinite(opts.width === undefined ? NaN : opts.width, 'options.width');
    var viewH = checkFinite(opts.height === undefined ? NaN : opts.height, 'options.height');
    if (!(viewW > 0) || !(viewH > 0)) {
      throw new Error('FloorLabelLayout: options.width and options.height must be > 0');
    }
    var padding = opts.padding === undefined ? 8 : checkFinite(opts.padding, 'options.padding');
    var gap = opts.gap === undefined ? 4 : checkFinite(opts.gap, 'options.gap');
    var minArea = opts.minArea === undefined ? 120 : checkFinite(opts.minArea, 'options.minArea');
    if (padding < 0 || gap < 0 || minArea < 0) {
      throw new Error('FloorLabelLayout: padding, gap, minArea must be >= 0');
    }

    var left = padding;
    var top = padding;
    var right = viewW - padding;
    var bottom = viewH - padding;
    if (!isFinite(right) || !isFinite(bottom)) {
      throw new Error('FloorLabelLayout: viewport inset overflow');
    }

    var rawBlockers = opts.blockers === undefined ? [] : opts.blockers;
    if (!Array.isArray(rawBlockers)) {
      throw new Error('FloorLabelLayout: options.blockers must be an array');
    }
    var blockers = [];
    for (var bi = 0; bi < rawBlockers.length; bi++) {
      var b = rawBlockers[bi];
      if (!b || typeof b !== 'object') {
        throw new Error('FloorLabelLayout: blocker must be an object');
      }
      var bx = checkFinite(b.x, 'blocker.x');
      var by = checkFinite(b.y, 'blocker.y');
      var bw = checkFinite(b.width, 'blocker.width');
      var bh = checkFinite(b.height, 'blocker.height');
      if (bw < 0 || bh < 0) {
        throw new Error('FloorLabelLayout: blocker width/height must be >= 0');
      }
      var bx2 = bx + bw;
      var by2 = by + bh;
      if (!isFinite(bx2) || !isFinite(by2)) {
        throw new Error('FloorLabelLayout: blocker geometry overflow');
      }
      blockers.push({ x: bx, y: by, width: bw, height: bh });
    }

    var n = items.length;
    var seen = new Map();
    var parsed = new Array(n);

    for (var i = 0; i < n; i++) {
      var it = items[i];
      if (!it || typeof it !== 'object') {
        throw new Error('FloorLabelLayout: item must be an object');
      }
      var id = it.id;
      if (typeof id !== 'string' || id.length === 0) {
        throw new Error('FloorLabelLayout: item.id must be a nonempty string');
      }
      if (seen.has(id)) {
        throw new Error('FloorLabelLayout: duplicate item.id ' + id);
      }
      seen.set(id, true);

      var anchor = it.anchor;
      if (!Array.isArray(anchor) || anchor.length !== 2) {
        throw new Error('FloorLabelLayout: item.anchor must be exactly [x,y]');
      }
      var ax = checkFinite(anchor[0], 'item.anchor[0]');
      var ay = checkFinite(anchor[1], 'item.anchor[1]');
      var w = checkFinite(it.width, 'item.width');
      var h = checkFinite(it.height, 'item.height');
      var area = checkFinite(it.area, 'item.area');
      if (!(w > 0) || !(h > 0)) {
        throw new Error('FloorLabelLayout: item.width and item.height must be > 0');
      }
      if (area < 0) {
        throw new Error('FloorLabelLayout: item.area must be >= 0');
      }
      var selected = it.selected;
      if (typeof selected !== 'boolean') {
        throw new Error('FloorLabelLayout: item.selected must be a boolean');
      }

      var x = ax - w / 2;
      var y = ay - h / 2;
      var x2 = x + w;
      var y2 = y + h;
      if (!isFinite(x) || !isFinite(y) || !isFinite(x2) || !isFinite(y2)) {
        throw new Error('FloorLabelLayout: label geometry overflow for id ' + id);
      }

      parsed[i] = {
        id: id,
        index: i,
        selected: selected,
        area: area,
        x: x,
        y: y,
        width: w,
        height: h,
        x2: x2,
        y2: y2
      };
    }

    function separates(a, c) {
      var agx = a.x + a.width + gap;
      var cgx = c.x + c.width + gap;
      var agy = a.y + a.height + gap;
      var cgy = c.y + c.height + gap;
      if (!isFinite(agx) || !isFinite(cgx) || !isFinite(agy) || !isFinite(cgy)) {
        throw new Error('FloorLabelLayout: separation overflow');
      }
      return agx <= c.x || cgx <= a.x || agy <= c.y || cgy <= a.y;
    }

    var records = new Array(n);
    var eligible = [];

    for (var k = 0; k < n; k++) {
      var p = parsed[k];
      var rec = {
        id: p.id,
        placed: false,
        x: p.x,
        y: p.y,
        width: p.width,
        height: p.height,
        reason: null
      };
      records[k] = rec;

      if (!p.selected && p.area < minArea) {
        rec.reason = 'small';
        continue;
      }
      if (!(p.x >= left && p.y >= top && p.x2 <= right && p.y2 <= bottom)) {
        rec.reason = 'outside';
        continue;
      }
      eligible.push(p);
    }

    eligible.sort(function (a, b) {
      if (a.selected !== b.selected) return a.selected ? -1 : 1;
      if (a.area !== b.area) return b.area - a.area;
      return a.index - b.index;
    });

    var placedBoxes = [];

    for (var e = 0; e < eligible.length; e++) {
      var cand = eligible[e];
      var rec2 = records[cand.index];
      var hit = false;

      for (var bj = 0; bj < blockers.length; bj++) {
        if (!separates(cand, blockers[bj])) {
          hit = true;
          rec2.reason = 'blocked';
          break;
        }
      }
      if (!hit) {
        for (var pj = 0; pj < placedBoxes.length; pj++) {
          if (!separates(cand, placedBoxes[pj])) {
            hit = true;
            rec2.reason = 'collision';
            break;
          }
        }
      }
      if (!hit) {
        rec2.placed = true;
        rec2.reason = 'placed';
        placedBoxes.push(cand);
      }
    }

    return records;
  }

  return { layout: layout };
});
