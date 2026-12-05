(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.CampusBrowseView = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : (typeof window !== 'undefined' ? window : this)), function () {
  'use strict';

  function fail(msg) {
    throw new Error(msg);
  }

  function isFiniteNumber(v) {
    return typeof v === 'number' && isFinite(v);
  }

  function validateLimits(aspect, minWidth, maxWidth) {
    if (!isFiniteNumber(aspect) || !(aspect > 0)) {
      fail('aspect must be a finite number > 0');
    }
    if (!isFiniteNumber(minWidth) || !(minWidth > 0)) {
      fail('minWidth must be a finite number > 0');
    }
    if (!isFiniteNumber(maxWidth) || !(maxWidth >= minWidth)) {
      fail('maxWidth must be a finite number >= minWidth');
    }
  }

  function clamp(v, lo, hi) {
    if (v < lo) return lo;
    if (v > hi) return hi;
    return v;
  }

  function finiteOrFail(v, name) {
    if (!isFinite(v)) {
      fail(name + ' is not finite');
    }
    return v;
  }

  function zoom(box, factor, aspect, minWidth, maxWidth) {
    if (box === null || typeof box !== 'object') {
      fail('box must be an object');
    }
    var x = box.x, y = box.y, w = box.w, h = box.h;
    if (!isFiniteNumber(x) || !isFiniteNumber(y)) {
      fail('box.x and box.y must be finite numbers');
    }
    if (!isFiniteNumber(w) || !(w > 0)) {
      fail('box.w must be a finite number > 0');
    }
    if (!isFiniteNumber(h) || !(h > 0)) {
      fail('box.h must be a finite number > 0');
    }
    if (!isFiniteNumber(factor) || !(factor > 0)) {
      fail('factor must be a finite number > 0');
    }
    validateLimits(aspect, minWidth, maxWidth);

    var centerX = x + w / 2;
    var centerY = y + h / 2;
    var rawWidth = w * factor;
    var newWidth = clamp(rawWidth, minWidth, maxWidth);
    var newHeight = newWidth / aspect;
    var newX = centerX - newWidth / 2;
    var newY = centerY - newHeight / 2;

    if (!(newWidth > 0 && newHeight > 0)) fail('zoom dimensions must stay positive');
    finiteOrFail(newWidth, 'new width');
    finiteOrFail(newHeight, 'new height');
    finiteOrFail(newX, 'new x');
    finiteOrFail(newY, 'new y');

    return { x: newX, y: newY, w: newWidth, h: newHeight };
  }

  function focus(polygon, aspect, minWidth, maxWidth) {
    if (!Array.isArray(polygon)) {
      fail('polygon must be an array');
    }
    if (polygon.length < 3) {
      fail('polygon must have at least 3 points');
    }
    validateLimits(aspect, minWidth, maxWidth);

    var minX = Infinity, maxX = -Infinity;
    var minY = Infinity, maxY = -Infinity;
    var i, pt, px, py;

    for (i = 0; i < polygon.length; i++) {
      pt = polygon[i];
      if (!Array.isArray(pt) || pt.length !== 2) {
        fail('each polygon point must be a 2-element array');
      }
      px = pt[0];
      py = pt[1];
      if (!isFiniteNumber(px) || !isFiniteNumber(py)) {
        fail('polygon coordinates must be finite numbers');
      }
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }

    var bboxWidth = maxX - minX;
    var bboxHeight = maxY - minY;

    var padX = Math.max(12, 0.15 * bboxWidth);
    var padY = Math.max(12, 0.15 * bboxHeight);

    var neededWidth = Math.max(
      bboxWidth + 2 * padX,
      (bboxHeight + 2 * padY) * aspect
    );

    var outWidth = clamp(neededWidth, minWidth, maxWidth);
    var outHeight = outWidth / aspect;

    var centerX = (minX + maxX) / 2;
    var centerY = (minY + maxY) / 2;
    var outX = centerX - outWidth / 2;
    var outY = centerY - outHeight / 2;

    if (!(outWidth > 0 && outHeight > 0)) fail('focus dimensions must stay positive');
    finiteOrFail(outWidth, 'focus width');
    finiteOrFail(outHeight, 'focus height');
    finiteOrFail(outX, 'focus x');
    finiteOrFail(outY, 'focus y');

    return { x: outX, y: outY, w: outWidth, h: outHeight };
  }

  return { zoom: zoom, focus: focus };
});
