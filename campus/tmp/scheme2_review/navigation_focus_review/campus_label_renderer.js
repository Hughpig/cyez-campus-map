(function (root) {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var GROUP_ID = 'campusLabels';

  function getLayout() {
    var layout = root && root.CampusLabelLayout;
    if (!layout || typeof layout.layout !== 'function') return null;
    return layout;
  }

  function removeGroup(svg) {
    if (!svg || typeof svg.querySelector !== 'function') return;
    var existing = svg.querySelector('#' + GROUP_ID);
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
  }

  function clear(svg) {
    try {
      removeGroup(svg);
    } catch (e) {
      // ignore
    }
  }

  function isFiniteNumber(v) {
    return typeof v === 'number' && isFinite(v);
  }

  function validBox(box) {
    return box && isFiniteNumber(box.x) && isFiniteNumber(box.y) &&
      isFiniteNumber(box.w) && isFiniteNumber(box.h) && box.w > 0 && box.h > 0;
  }

  function applyTextStyle(el) {
    el.setAttribute('font-family', 'inherit');
    el.setAttribute('font-size', '12px');
    el.setAttribute('font-weight', '500');
    el.setAttribute('text-anchor', 'middle');
    el.setAttribute('fill', '#edf1f7');
    el.setAttribute('paint-order', 'stroke');
    el.setAttribute('stroke', '#14161a');
    el.setAttribute('stroke-width', '2.5px');
    el.setAttribute('stroke-linejoin', 'round');
  }

  function buildText(doc, lines) {
    var text = doc.createElementNS(SVG_NS, 'text');
    applyTextStyle(text);
    text.setAttribute('x', '0');
    text.setAttribute('y', '0');
    var tspans = [];
    for (var i = 0; i < lines.length; i++) {
      var tspan = doc.createElementNS(SVG_NS, 'tspan');
      tspan.setAttribute('x', '0');
      tspan.setAttribute('dy', i === 0 ? '0' : '14');
      tspan.textContent = String(lines[i]);
      text.appendChild(tspan);
      tspans.push(tspan);
    }
    return { text: text, tspans: tspans };
  }

  function measureWidth(tspans) {
    var max = 0;
    for (var i = 0; i < tspans.length; i++) {
      var len = 0;
      try {
        len = tspans[i].getComputedTextLength();
      } catch (e) {
        len = 0;
      }
      if (len > max) max = len;
    }
    return max;
  }

  function nearestPointOnBox(cx, cy, lx, ly, lw, lh) {
    var px = Math.max(lx, Math.min(cx, lx + lw));
    var py = Math.max(ly, Math.min(cy, ly + lh));
    return [px, py];
  }

  function render(svg, items, box, blockers) {
    clear(svg);

    var host = root;
    if (!svg || !host || !host.document) return null;
    var doc = host.document;
    if (!validBox(box)) return null;
    if (!items || typeof items.length !== 'number') return null;

    var rect;
    try {
      rect = svg.getBoundingClientRect();
    } catch (e) {
      return null;
    }
    if (!rect || !(rect.width > 0) || !(rect.height > 0)) return null;

    var layout = getLayout();
    if (!layout) return null;

    var scale = Math.max(box.w / rect.width, box.h / rect.height);
    if (!isFiniteNumber(scale) || scale <= 0) return null;
    var originX = box.x - (rect.width * scale - box.w) / 2;
    var originY = box.y - (rect.height * scale - box.h) / 2;

    var group = doc.createElementNS(SVG_NS, 'g');
    group.setAttribute('id', GROUP_ID);
    group.setAttribute('pointer-events', 'none');
    group.setAttribute('aria-hidden', 'true');
    group.setAttribute('transform', 'translate(' + originX + ' ' + originY + ') scale(' + scale + ')');

    // Attach root group BEFORE text measurement so widths are measured in-document.
    svg.appendChild(group);

    var pad = 8;
    var gap = 5;
    var lineHeight = 14;
    var threshold = 12;

    var prepared = [];

    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      if (!item || !item.lines || !item.lines.length) continue;
      if (!item.anchor || item.anchor.length < 2) continue;
      var ax = item.anchor[0];
      var ay = item.anchor[1];
      if (!isFiniteNumber(ax) || !isFiniteNumber(ay)) continue;

      var built = buildText(doc, item.lines);
      if(item.accent){built.text.setAttribute('fill','#ffdc83');built.text.setAttribute('font-weight','700');}
      group.appendChild(built.text);
      prepared.push({
        item: item,
        text: built.text,
        tspans: built.tspans,
        anchor: [ax, ay],
        screenAnchor: [(ax - originX) / scale, (ay - originY) / scale]
      });
    }

    var sizes = [];
    for (var j = 0; j < prepared.length; j++) {
      var p = prepared[j];
      var maxWidth = measureWidth(p.tspans);
      sizes.push({
        width: maxWidth + (p.item.accent || p.item.drawingTag ? 16 : 8),
        height: p.item.lines.length * lineHeight + (p.item.accent || p.item.drawingTag ? 8 : 4)
      });
    }

    var layoutItems = [];
    for (var s = 0; s < prepared.length; s++) {
      var it = prepared[s].item;
      layoutItems.push({
        id: it.id,
        name: it.name,
        anchor: prepared[s].screenAnchor.map(function(v,i){return v + ((it.labelOffset || [0,0])[i] || 0);}),
        width: sizes[s].width,
        height: sizes[s].height
      });
    }

    // Let layout errors propagate; do not mask programming errors.
    var placed = layout.layout(layoutItems, {
      width: rect.width,
      height: rect.height,
      padding: pad,
      gap: gap,
      blockers: blockers
    }) || [];

    var placedById = Object.create(null);
    for (var k = 0; k < placed.length; k++) {
      var pl = placed[k];
      if (pl && pl.id !== undefined && pl.id !== null) placedById[String(pl.id)] = pl;
    }

    var labelCount = 0;

    for (var m = 0; m < prepared.length; m++) {
      var entry = prepared[m];
      var it2 = entry.item;
      var pl2 = placedById[String(it2.id)];

      if (!pl2 || pl2.placed !== true || !isFiniteNumber(pl2.x) || !isFiniteNumber(pl2.y)) {
        if (entry.text.parentNode) entry.text.parentNode.removeChild(entry.text);
        continue;
      }

      var lx = pl2.x;
      var ly = pl2.y;
      var lw = isFiniteNumber(pl2.width) ? pl2.width : sizes[m].width;
      var lh = isFiniteNumber(pl2.height) ? pl2.height : sizes[m].height;

      var cx = lx + lw / 2;
      var cy = ly + lh / 2;

      var anchorScreenX = entry.screenAnchor[0];
      var anchorScreenY = entry.screenAnchor[1];

      var dx = anchorScreenX - cx;
      var dy = anchorScreenY - cy;
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > threshold) {
        var near = nearestPointOnBox(anchorScreenX, anchorScreenY, lx, ly, lw, lh);
        var line = doc.createElementNS(SVG_NS, 'line');
        line.setAttribute('x1', String(anchorScreenX));
        line.setAttribute('y1', String(anchorScreenY));
        line.setAttribute('x2', String(near[0]));
        line.setAttribute('y2', String(near[1]));
        line.setAttribute('stroke', '#a9b4c2');
        line.setAttribute('opacity', '0.7');
        line.setAttribute('stroke-width', '0.8');
        line.setAttribute('pointer-events', 'none');
        line.setAttribute('data-campus-leader', String(it2.id));
        group.insertBefore(line, entry.text);
      }

      var labelGroup = doc.createElementNS(SVG_NS, 'g');
      labelGroup.setAttribute('data-campus-label-for', String(it2.id));
      labelGroup.setAttribute('data-full-name', String(it2.name === undefined ? '' : it2.name));
      labelGroup.setAttribute('data-layout-x', String(lx));
      labelGroup.setAttribute('data-layout-y', String(ly));
      labelGroup.setAttribute('data-layout-width', String(lw));
      labelGroup.setAttribute('data-layout-height', String(lh));

      if(it2.accent){
        var marker=doc.createElementNS(SVG_NS,'circle');
        marker.setAttribute('cx',String(anchorScreenX));marker.setAttribute('cy',String(anchorScreenY));
        marker.setAttribute('r','5');marker.setAttribute('fill','#151a20');
        marker.setAttribute('stroke','#f3cc6b');marker.setAttribute('stroke-width','2');
        marker.setAttribute('data-campus-marker-for',String(it2.id));group.appendChild(marker);
      }
      if(it2.accent || it2.drawingTag){
        var badge=doc.createElementNS(SVG_NS,'rect');
        badge.setAttribute('x',String(lx));badge.setAttribute('y',String(ly));
        badge.setAttribute('width',String(lw));badge.setAttribute('height',String(lh));
        badge.setAttribute('rx','4');badge.setAttribute('fill',it2.accent?'#2c2413':'#182838');
        badge.setAttribute('stroke',it2.accent?'#d6ad51':'#ef581d');badge.setAttribute('stroke-width','1');
        labelGroup.appendChild(badge);
      }
      var textY = ly + (it2.accent || it2.drawingTag ? 15 : 13);
      entry.text.setAttribute('x', String(cx));
      entry.text.setAttribute('y', String(textY));
      for (var t = 0; t < entry.tspans.length; t++) {
        entry.tspans[t].setAttribute('x', String(cx));
      }

      var title = doc.createElementNS(SVG_NS, 'title');
      title.textContent = String(it2.name === undefined ? '' : it2.name);
      labelGroup.appendChild(title);

      if (entry.text.parentNode) entry.text.parentNode.removeChild(entry.text);
      labelGroup.appendChild(entry.text);
      group.appendChild(labelGroup);

      labelCount++;
    }

    var ordered = [];
    var childNodes = Array.prototype.slice.call(group.childNodes);
    for (var n = 0; n < childNodes.length; n++) {
      if (childNodes[n].getAttribute('data-campus-leader') !== null) ordered.push(childNodes[n]);
    }
    for (var q = 0; q < childNodes.length; q++) {
      if (childNodes[q].getAttribute('data-campus-leader') === null) ordered.push(childNodes[q]);
    }
    for (var r = 0; r < ordered.length; r++) group.appendChild(ordered[r]);

    group.setAttribute('data-label-count', String(labelCount));
    svg.appendChild(group);

    return group;
  }

  var api = { render: render, clear: clear };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.CampusLabelRenderer = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
