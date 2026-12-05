(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.CampusBrowseMemory = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : (typeof window !== 'undefined' ? window : this)), function () {
  'use strict';

  function isFiniteNumber(v) {
    return typeof v === 'number' && isFinite(v);
  }

  function isPlainObject(v) {
    if (v === null || typeof v !== 'object' || Array.isArray(v)) return false;
    var proto = Object.getPrototypeOf(v);
    return proto === Object.prototype || proto === null;
  }

  function projectViewBox(vb) {
    if (!isFiniteNumber(vb.x) || !isFiniteNumber(vb.y) ||
        !isFiniteNumber(vb.w) || !isFiniteNumber(vb.h) ||
        !(vb.w > 0) || !(vb.h > 0)) {
      return null;
    }
    return { x: vb.x, y: vb.y, w: vb.w, h: vb.h };
  }

  function normalize(snapshot) {
    if (!isPlainObject(snapshot)) return null;
    if (snapshot.dataset !== 'legacy') return null;
    if (snapshot.buildingId !== 'legacy-campus') return null;
    var spaceId = snapshot.spaceId;
    if (spaceId !== null && !(typeof spaceId === 'string' && spaceId.length > 0)) return null;
    if (!isPlainObject(snapshot.viewBox)) return null;
    var viewBox = projectViewBox(snapshot.viewBox);
    if (viewBox === null) return null;
    return {
      dataset: 'legacy',
      buildingId: 'legacy-campus',
      spaceId: spaceId,
      viewBox: viewBox
    };
  }

  function cloneSnapshot(s) {
    return {
      dataset: s.dataset,
      buildingId: s.buildingId,
      spaceId: s.spaceId,
      viewBox: { x: s.viewBox.x, y: s.viewBox.y, w: s.viewBox.w, h: s.viewBox.h }
    };
  }

  function create() {
    var stored = null;

    function remember(snapshot) {
      var normalized;
      try {
        normalized = normalize(snapshot);
      } catch (e) {
        return false;
      }
      if (normalized === null) return false;
      stored = normalized;
      return true;
    }

    function read() {
      return stored === null ? null : cloneSnapshot(stored);
    }

    function clear() {
      stored = null;
    }

    return { remember: remember, read: read, clear: clear };
  }

  return { create: create };
});
