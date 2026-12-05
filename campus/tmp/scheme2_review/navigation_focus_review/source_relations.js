(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SourceRelations = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function safeHref(href) {
    if (typeof href !== 'string' || !href || href !== href.trim()) return null;
    if (/^[A-Za-z][A-Za-z0-9+.\-]*:/.test(href) || href.charAt(0) === '/') return null;
    if (/[\\\u0000-\u001f\u007f]/.test(href) || href.indexOf('//') >= 0) return null;
    try {
      if (new URL(href, 'https://source.invalid/review/').origin !== 'https://source.invalid') return null;
    } catch (error) { return null; }
    return href;
  }

  function clickHandler(event, onNavigate, target) {
    if (!event || event.button !== 0 || event.defaultPrevented) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (typeof onNavigate !== 'function') return;
    event.preventDefault();
    onNavigate(copyTarget(target));
  }

  function copyTarget(target) {
    var out = {};
    for (var k in target) {
      if (Object.prototype.hasOwnProperty.call(target, k)) out[k] = target[k];
    }
    return out;
  }

  function create(opts) {
    opts = opts || {};
    var doc = opts.document;
    var data = opts.data;
    var onNavigate = opts.onNavigate;

    function el(tag, cls, text) {
      var node = doc.createElement(tag);
      if (cls) node.className = cls;
      if (text != null) node.textContent = String(text);
      return node;
    }

    function matches(entry, state) {
      if (!state || state.dataset !== 'scheme2') return false;
      var m = entry && entry.match;
      if (!m || typeof m.buildingId !== 'string' || !m.buildingId) return false;
      if (m.buildingId !== state.buildingId) return false;
      if (m.siteId != null) return m.siteId === state.siteId;
      return true;
    }

    function buildAction(action) {
      var target = action.target || {};
      var params = new URLSearchParams();
      params.set('dataset', 'scheme2');
      params.set('building', String(target.buildingId));
      params.set('floor', String(target.floor));
      if (target.siteId != null) params.set('space', String(target.siteId));
      var a = el('a', 'source-relation-action', action.label);
      a.setAttribute('data-relation-action', String(action.id));
      a.setAttribute('href', 'viewer.html#' + params.toString());
      a.addEventListener('click', function (event) {
        clickHandler(event, onNavigate, target);
      });
      return a;
    }

    function buildEvidence(entry) {
      var det = el('details', 'source-relation-evidence');
      var sum = el('summary', null, '查看图纸依据');
      det.appendChild(sum);
      var list = Array.isArray(entry.evidence) ? entry.evidence : [];
      for (var i = 0; i < list.length; i++) {
        var ev = list[i] || {};
        var href = safeHref(ev.href);
        if (!href) continue;
        var a = el('a', 'source-relation-evidence-link', ev.label || href);
        a.setAttribute('href', href);
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener');
        det.appendChild(a);
      }
      return det;
    }

    function buildCard(entry) {
      var card = el('section', 'source-relation-card');
      card.setAttribute('data-relation-entry', String(entry.id));
      card.setAttribute('data-relation-id', String(entry.relationId));
      var h = el('h3', 'source-relation-title', entry.title);
      h.setAttribute('tabindex', '-1');
      card.appendChild(h);
      if (entry.summary != null) card.appendChild(el('p', 'source-relation-summary', entry.summary));
      if (entry.limitation != null) card.appendChild(el('p', 'source-relation-limit', entry.limitation));
      var actions = Array.isArray(entry.actions) ? entry.actions : [];
      if (actions.length) {
        var wrap = el('div', 'source-relation-actions');
        for (var i = 0; i < actions.length; i++) {
          if (actions[i]) wrap.appendChild(buildAction(actions[i]));
        }
        card.appendChild(wrap);
      }
      card.appendChild(buildEvidence(entry));
      return card;
    }

    function clear(host) {
      if (!host) return;
      while (host.firstChild) host.removeChild(host.firstChild);
      host.hidden = true;
    }

    function render(host, state) {
      if (!host) return 0;
      clear(host);
      var entries = data && Array.isArray(data.entries) ? data.entries : [];
      var count = 0;
      for (var i = 0; i < entries.length; i++) {
        var entry = entries[i];
        if (!entry || !matches(entry, state)) continue;
        host.appendChild(buildCard(entry));
        count++;
      }
      if (count === 0) {
        clear(host);
      } else {
        host.hidden = false;
      }
      return count;
    }

    return { render: render, clear: clear };
  }

  return { create: create };
});
