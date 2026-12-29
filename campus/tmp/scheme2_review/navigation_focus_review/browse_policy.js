// CampusBrowsePolicy: pure browse/label ordering policy (no DOM, deps, storage, network).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else if (root) {
    root.CampusBrowsePolicy = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CAM_ALWAYS = 'cam-055';
  var EAST_EXIT = 'cam-055';
  var MAJOR_AREA = 18000;
  var MIN_SIDE_PX = 32;
  var ZOOM_PPU = 0.85;

  function normId(v) {
    return v == null ? '' : String(v).trim().toLowerCase();
  }

  // Choose floor id exactly "1F" (case-insensitive, trimmed); else fallback 0.
  function defaultFloorIndex(building) {
    var floors = building && building.floors;
    if (!Array.isArray(floors)) return 0;
    for (var i = 0; i < floors.length; i++) {
      var f = floors[i];
      if (f && normId(f.id) === '1f') return i;
    }
    return 0;
  }

  function isFiniteNumber(v) {
    return typeof v === 'number' && isFinite(v);
  }

  // Accept polygons as arrays of {x, y} points or [x, y] pairs;
  // coordinates must be actual finite numbers. Return {x, y} pairs.
  function points(raw) {
    if (!Array.isArray(raw)) return [];
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      var p = raw[i];
      if (Array.isArray(p)) {
        if (p.length >= 2 && isFiniteNumber(p[0]) && isFiniteNumber(p[1])) {
          out.push({ x: p[0], y: p[1] });
        }
      } else if (p && typeof p === 'object' && isFiniteNumber(p.x) && isFiniteNumber(p.y)) {
        out.push({ x: p.x, y: p.y });
      }
    }
    return out;
  }

  function shoelace(pts) {
    if (pts.length < 3) return 0;
    var sum = 0;
    for (var i = 0; i < pts.length; i++) {
      var a = pts[i], b = pts[(i + 1) % pts.length];
      sum += a.x * b.y - b.x * a.y;
    }
    return Math.abs(sum) / 2;
  }

  function minSide(pts) {
    if (pts.length < 3) return 0;
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (var i = 0; i < pts.length; i++) {
      if (pts[i].x < minX) minX = pts[i].x;
      if (pts[i].x > maxX) maxX = pts[i].x;
      if (pts[i].y < minY) minY = pts[i].y;
      if (pts[i].y > maxY) maxY = pts[i].y;
    }
    return Math.min(maxX - minX, maxY - minY);
  }

  function isMajor(room) {
    if (room.linkTo) return true;
    var area = shoelace(points(room.polygon));
    if (Array.isArray(room.parts)) {
      for (var i = 0; i < room.parts.length; i++) area += shoelace(points(room.parts[i]));
    }
    return area >= MAJOR_AREA;
  }

  function isEastExit(room) {
    return normId(room.id) === EAST_EXIT;
  }

  function isAlwaysShown(room) {
    return normId(room.id) === CAM_ALWAYS;
  }

  // Decide whether a room should appear as a label at current zoom.
  // Secondary parcels (all non-flagged, non-selected, non-east rooms) need
  // sufficient size: minSide*ppu >= 32 or ppu >= 0.85.
  function passesVisibility(room, ppu, selected) {
    if (selected || isAlwaysShown(room) || isEastExit(room) || isMajor(room)) return true;
    if (ppu >= ZOOM_PPU) return true;
    return minSide(points(room.polygon)) * ppu >= MIN_SIDE_PX;
  }

  // Return a NEW array of original room objects in priority order; input untouched.
  function labelItems(rooms, options) {
    var opts = options || {};
    var ppu = isFiniteNumber(opts.pixelsPerUnit) ? opts.pixelsPerUnit : 0;
    var selId = opts.selectedId == null ? null : String(opts.selectedId);
    if (!Array.isArray(rooms)) return [];

    var groups = [[], [], [], []];
    for (var i = 0; i < rooms.length; i++) {
      var room = rooms[i];
      if (!room || typeof room !== 'object') continue;
      var selected = selId !== null && String(room.id) === selId;
      var eastExit = isEastExit(room);
      if (room.nameOrigin === 'unlabeled' && !selected && !eastExit) continue;
      if (!passesVisibility(room, ppu, selected)) continue;
      var g = selected ? 0 : eastExit ? 1 : isMajor(room) ? 2 : 3;
      groups[g].push(room);
    }
    return groups[0].concat(groups[1], groups[2], groups[3]);
  }

  return { defaultFloorIndex: defaultFloorIndex, labelItems: labelItems };
});
