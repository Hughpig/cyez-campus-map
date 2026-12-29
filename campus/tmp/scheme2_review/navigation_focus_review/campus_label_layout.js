(function (root, factory) {
  if (typeof module === 'object' && module && typeof module.exports === 'object') {
    module.exports = factory();
  } else {
    root.CampusLabelLayout = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

  var RING_DISTANCES = [0, 18, 32, 48, 64, 88, 112];
  var OFFSETS = [
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [1, 1], [1, -1], [-1, 1], [-1, -1]
  ];

  function isFiniteNumber(v) {
    return typeof v === 'number' && isFinite(v);
  }

  function fail(msg) {
    throw new Error('CampusLabelLayout: ' + msg);
  }

  function validateViewport(viewport) {
    if (!viewport || typeof viewport !== 'object') fail('viewport must be an object');
    var w = viewport.width;
    var h = viewport.height;
    if (!isFiniteNumber(w) || !isFiniteNumber(h) || w <= 0 || h <= 0) {
      fail('viewport width and height must be finite positive numbers');
    }
    var padding = viewport.padding === undefined ? 8 : viewport.padding;
    var gap = viewport.gap === undefined ? 5 : viewport.gap;
    if (!isFiniteNumber(padding) || padding < 0) fail('viewport padding must be finite non-negative');
    if (!isFiniteNumber(gap) || gap < 0) fail('viewport gap must be finite non-negative');
    var blockers = viewport.blockers === undefined ? [] : viewport.blockers;
    if (!Array.isArray(blockers)) fail('viewport blockers must be an array');
    for (var i = 0; i < blockers.length; i++) {
      var b = blockers[i];
      if (!b || ![b.x,b.y,b.width,b.height].every(isFiniteNumber) || b.width < 0 || b.height < 0) {
        fail('invalid blocker at index ' + i);
      }
    }
    return { width: w, height: h, padding: padding, gap: gap, blockers: blockers };
  }

  function validateItems(items) {
    if (!Array.isArray(items)) fail('items must be an array');
    var seen = Object.create(null);
    var out = [];
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (!it || typeof it !== 'object') fail('item at index ' + i + ' must be an object');
      if (typeof it.id !== 'string' || it.id.length === 0) fail('item at index ' + i + ' has invalid id');
      if (Object.prototype.hasOwnProperty.call(seen, it.id)) fail('duplicate id: ' + it.id);
      seen[it.id] = true;
      var a = it.anchor;
      if (!Array.isArray(a) || a.length !== 2 || !isFiniteNumber(a[0]) || !isFiniteNumber(a[1])) {
        fail('item ' + it.id + ' has invalid anchor');
      }
      if (!isFiniteNumber(it.width) || !isFiniteNumber(it.height) || it.width <= 0 || it.height <= 0) {
        fail('item ' + it.id + ' has invalid width/height');
      }
      out.push({ id: it.id, anchor: [a[0], a[1]], width: it.width, height: it.height });
    }
    return out;
  }

  function overlaps(a, b, gap) {
    return a.x < b.x + b.width + gap &&
      a.x + a.width + gap > b.x &&
      a.y < b.y + b.height + gap &&
      a.y + a.height + gap > b.y;
  }

  function clamp(v, lo, hi) {
    if (hi < lo) return lo;
    if (v < lo) return lo;
    if (v > hi) return hi;
    return v;
  }

  function layout(items, viewport) {
    var vp = validateViewport(viewport);
    var list = validateItems(items);
    if (list.length === 0) return [];

    var minX = vp.padding;
    var minY = vp.padding;
    var maxX = vp.width - vp.padding;
    var maxY = vp.height - vp.padding;
    var availW = maxX - minX;
    var availH = maxY - minY;

    var placedBoxes = vp.blockers.slice();
    var result = [];

    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      var ax = item.anchor[0];
      var ay = item.anchor[1];
      var w = item.width;
      var h = item.height;

      var base = { id: item.id, x: null, y: null, width: w, height: h, anchor: [ax, ay], placed: false };

      if (ax < minX || ax > maxX || ay < minY || ay > maxY) {
        result.push(base);
        continue;
      }

      if (w > availW || h > availH) {
        result.push(base);
        continue;
      }

      var bestBox = null;
      var bestDist = Infinity;

      for (var r = 0; r < RING_DISTANCES.length; r++) {
        var d = RING_DISTANCES[r];
        for (var k = 0; k < OFFSETS.length; k++) {
          var ox = OFFSETS[k][0] * d;
          var oy = OFFSETS[k][1] * d;
          var rawX = ax + ox - w / 2;
          var rawY = ay + oy - h / 2;
          var x = clamp(rawX, minX, maxX - w);
          var y = clamp(rawY, minY, maxY - h);
          var box = { x: x, y: y, width: w, height: h };

          var bad = false;
          for (var p = 0; p < placedBoxes.length; p++) {
            if (overlaps(box, placedBoxes[p], vp.gap)) { bad = true; break; }
          }
          if (bad) continue;

          var cx = x + w / 2;
          var cy = y + h / 2;
          var ddx = cx - ax;
          var ddy = cy - ay;
          var dist = ddx * ddx + ddy * ddy;
          if (dist < bestDist) {
            bestDist = dist;
            bestBox = box;
          }
        }
      }

      if (bestBox) {
        placedBoxes.push(bestBox);
        result.push({
          id: item.id,
          x: bestBox.x,
          y: bestBox.y,
          width: w,
          height: h,
          anchor: [ax, ay],
          placed: true
        });
      } else {
        result.push(base);
      }
    }

    return result;
  }

  return { layout: layout };
});
