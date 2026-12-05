(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.FloorLabelItems = api;
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  var MAX_CODEPOINTS = 10;

  function codePoints(str) {
    var out = [];
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c >= 0xD800 && c <= 0xDBFF && i + 1 < str.length) {
        var d = str.charCodeAt(i + 1);
        if (d >= 0xDC00 && d <= 0xDFFF) {
          out.push(str.slice(i, i + 2));
          i++;
          continue;
        }
      }
      out.push(str.charAt(i));
    }
    return out;
  }

  function splitParagraphs(str) {
    var parts = [];
    var current = '';
    var i = 0;
    while (i < str.length) {
      var ch = str.charAt(i);
      if (ch === '\r') {
        parts.push(current);
        current = '';
        if (str.charAt(i + 1) === '\n') {
          i += 2;
        } else {
          i += 1;
        }
      } else if (ch === '\n') {
        parts.push(current);
        current = '';
        i += 1;
      } else {
        current += ch;
        i += 1;
      }
    }
    parts.push(current);
    return parts;
  }

  function chunkParagraph(str) {
    var cps = codePoints(str);
    if (cps.length === 0) {
      return [''];
    }
    var chunks = [];
    for (var i = 0; i < cps.length; i += MAX_CODEPOINTS) {
      chunks.push(cps.slice(i, i + MAX_CODEPOINTS).join(''));
    }
    return chunks;
  }

  function wrap(name) {
    if (typeof name !== 'string') {
      throw new Error('wrap: name must be a string');
    }
    if (name === '') {
      return [''];
    }
    var paragraphs = splitParagraphs(name);
    var lines = [];
    for (var p = 0; p < paragraphs.length; p++) {
      var chunks = chunkParagraph(paragraphs[p]);
      for (var c = 0; c < chunks.length; c++) {
        lines.push(chunks[c]);
      }
    }
    return lines;
  }

  function isNonblankString(value) {
    return typeof value === 'string' && value.trim() !== '';
  }

  function prepare(rooms, anchorFn, areaFn, selectedId) {
    if (!Array.isArray(rooms)) {
      throw new Error('prepare: rooms must be an array');
    }
    if (typeof anchorFn !== 'function' || typeof areaFn !== 'function') {
      throw new Error('prepare: anchorFn and areaFn must be functions');
    }
    var result = [];
    for (var i = 0; i < rooms.length; i++) {
      var room = rooms[i];
      if (room === null || typeof room !== 'object') {
        continue;
      }
      if (room.nameOrigin === 'unlabeled') {
        continue;
      }
      var name = room.name;
      if (!isNonblankString(name)) {
        continue;
      }
      var id = room.id;
      if (!isNonblankString(id)) {
        throw new Error('prepare: room at index ' + i + ' has no valid id');
      }
      var anchor = anchorFn(room);
      if (!Array.isArray(anchor) || anchor.length !== 2) {
        throw new Error('prepare: anchorFn must return exactly two values for id ' + id);
      }
      var x = anchor[0];
      var y = anchor[1];
      if (typeof x !== 'number' || !isFinite(x) || typeof y !== 'number' || !isFinite(y)) {
        throw new Error('prepare: anchor values must be finite numbers for id ' + id);
      }
      var area = areaFn(room);
      if (typeof area !== 'number' || !isFinite(area) || area < 0) {
        throw new Error('prepare: areaFn must return a finite nonnegative number for id ' + id);
      }
      result.push({
        id: id,
        name: name,
        lines: wrap(name),
        anchor: [x, y],
        area: area,
        selected: room.id === selectedId
      });
    }
    return result;
  }

  return { prepare: prepare, wrap: wrap };
});
