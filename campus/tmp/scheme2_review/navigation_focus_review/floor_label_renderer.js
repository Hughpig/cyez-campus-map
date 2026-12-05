(function () {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';

  function isFiniteNumber(v) {
    return typeof v === 'number' && isFinite(v);
  }

  function clear(svg) {
    if (!svg || typeof svg.querySelector !== 'function') return;
    var existing = svg.querySelector('#floorLabels');
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
  }

  function render(svg, items, box, blockers) {
    if (!svg || typeof svg.ownerDocument === 'undefined' || !svg.ownerDocument) return null;
    var doc = svg.ownerDocument;
    if (typeof doc.createElementNS !== 'function') return null;
    if (typeof svg.getBoundingClientRect !== 'function') return null;
    if (!window.FloorLabelLayout || typeof window.FloorLabelLayout.layout !== 'function') return null;

    clear(svg);

    if (!box || !isFiniteNumber(box.x) || !isFiniteNumber(box.y) ||
        !isFiniteNumber(box.w) || !isFiniteNumber(box.h) || box.w <= 0 || box.h <= 0) return null;

    var rect = svg.getBoundingClientRect();
    if (!rect || !isFiniteNumber(rect.width) || !isFiniteNumber(rect.height) ||
        rect.width <= 0 || rect.height <= 0) return null;

    var scale = Math.max(box.w / rect.width, box.h / rect.height);
    var originX = box.x - (rect.width * scale - box.w) / 2;
    var originY = box.y - (rect.height * scale - box.h) / 2;
    if (!isFiniteNumber(scale) || scale <= 0 ||
        !isFiniteNumber(originX) || !isFiniteNumber(originY)) return null;

    var group = doc.createElementNS(SVG_NS, 'g');
    group.setAttribute('id', 'floorLabels');
    group.setAttribute('pointer-events', 'none');
    group.setAttribute('aria-hidden', 'true');
    group.setAttribute('transform', 'translate(' + originX + ' ' + originY + ') scale(' + scale + ')');
    svg.appendChild(group);

    var list = Array.isArray(items) ? items : [];
    var entries = [];
    var i, j;

    for (i = 0; i < list.length; i++) {
      var item = list[i];
      if (!item || typeof item.id === 'undefined') continue;
      var lines = Array.isArray(item.lines) ? item.lines : [];
      if (!item.anchor || !isFiniteNumber(item.anchor[0]) || !isFiniteNumber(item.anchor[1])) continue;

      var text = doc.createElementNS(SVG_NS, 'text');
      text.setAttribute('font-family', 'inherit');
      text.setAttribute('font-size', '12px');
      text.setAttribute('font-weight', item.selected ? '600' : '500');
      text.setAttribute('text-anchor', 'middle');
      text.setAttribute('fill', item.selected ? '#ffffff' : '#edf1f7');
      text.setAttribute('paint-order', 'stroke');
      text.setAttribute('stroke', '#14161a');
      text.setAttribute('stroke-width', '2.5px');
      text.setAttribute('stroke-linejoin', 'round');
      text.setAttribute('pointer-events', 'none');

      var tspans = [];
      for (j = 0; j < lines.length; j++) {
        var ts = doc.createElementNS(SVG_NS, 'tspan');
        ts.setAttribute('x', '0');
        ts.setAttribute('dy', j === 0 ? '0' : '14');
        ts.textContent = String(lines[j]);
        text.appendChild(ts);
        tspans.push(ts);
      }

      group.appendChild(text);
      entries.push({ item: item, text: text, tspans: tspans, lineCount: lines.length });
    }

    for (i = 0; i < entries.length; i++) {
      var maxLine = 0;
      var tsps = entries[i].tspans;
      for (j = 0; j < tsps.length; j++) {
        var len = 0;
        if (typeof tsps[j].getComputedTextLength === 'function') {
          len = tsps[j].getComputedTextLength();
        }
        if (isFiniteNumber(len) && len > maxLine) maxLine = len;
      }
      entries[i].width = maxLine + 8;
      entries[i].height = entries[i].lineCount * 14 + 4;
    }

    var layoutItems = [];
    for (i = 0; i < entries.length; i++) {
      var e = entries[i];
      layoutItems.push({
        id: e.item.id,
        width: e.width,
        height: e.height,
        anchor: [(e.item.anchor[0] - originX) / scale, (e.item.anchor[1] - originY) / scale],
        area: isFiniteNumber(e.item.area) ? e.item.area / (scale * scale) : 0,
        selected: e.item.selected === true
      });
    }

    var result = window.FloorLabelLayout.layout(layoutItems, {
      width: rect.width,
      height: rect.height,
      padding: 8,
      gap: 4,
      minArea: 120,
      blockers: Array.isArray(blockers) ? blockers : []
    });

    var placed = Object.create(null);
    if (Array.isArray(result)) {
      for (i = 0; i < result.length; i++) {
        if (result[i] && typeof result[i].id !== 'undefined') placed[String(result[i].id)] = result[i];
      }
    } else if (result && typeof result === 'object') {
      var keys = Object.keys(result);
      for (i = 0; i < keys.length; i++) placed[keys[i]] = result[keys[i]];
    }

    for (i = 0; i < entries.length; i++) {
      var ent = entries[i];
      var pos = placed[String(ent.item.id)];
      if (!pos || pos.placed !== true) {
        if (ent.text.parentNode) ent.text.parentNode.removeChild(ent.text);
        continue;
      }
      var lx = isFiniteNumber(pos.x) ? pos.x : 0;
      var ly = isFiniteNumber(pos.y) ? pos.y : 0;
      var lw = isFiniteNumber(pos.width) ? pos.width : ent.width;
      var lh = isFiniteNumber(pos.height) ? pos.height : ent.height;
      var centerX = lx + lw / 2;
      var textY = ly + 2 + 11;

      var wrap = doc.createElementNS(SVG_NS, 'g');
      wrap.setAttribute('data-floor-label-for', String(ent.item.id));
      wrap.setAttribute('data-full-name', ent.item.name == null ? '' : String(ent.item.name));
      wrap.setAttribute('data-layout-x', String(lx));
      wrap.setAttribute('data-layout-y', String(ly));
      wrap.setAttribute('data-layout-width', String(lw));
      wrap.setAttribute('data-layout-height', String(lh));

      ent.text.setAttribute('x', String(centerX));
      ent.text.setAttribute('y', String(textY));
      for (j = 0; j < ent.tspans.length; j++) {
        ent.tspans[j].setAttribute('x', String(centerX));
      }

      group.removeChild(ent.text);
      wrap.appendChild(ent.text);
      group.appendChild(wrap);
    }

    return group;
  }

  window.FloorLabelRenderer = { render: render, clear: clear };
})();
