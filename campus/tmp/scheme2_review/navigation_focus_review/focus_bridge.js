(function () {
  'use strict';

  var SELECTOR = "button.bldBtn[data-building-id],button.flBtn[data-floor-key],button.roomItem[data-room-id],path.room[data-room-id]";

  function targetKind(el) {
    if (!el || el.nodeType !== 1) return null;
    if (el.matches && el.matches('button.bldBtn[data-building-id]')) {
      var b = el.getAttribute('data-building-id');
      if (b) return { kind: 'building', key: b };
      return null;
    }
    if (el.matches && el.matches('button.flBtn[data-floor-key]')) {
      var f = el.getAttribute('data-floor-key');
      if (f) return { kind: 'floor', key: f };
      return null;
    }
    if (el.matches && el.matches('button.roomItem[data-room-id]')) {
      var r = el.getAttribute('data-room-id');
      if (r) return { kind: 'room-list', key: r };
      return null;
    }
    if (el.matches && el.matches('path.room[data-room-id]')) {
      var p = el.getAttribute('data-room-id');
      if (p) return { kind: 'room', key: p };
      return null;
    }
    return null;
  }

  function hasOpenDialog(doc) {
    return !!doc.querySelector('dialog[open]');
  }

  function isEligibleActive(doc, el) {
    var active = doc.activeElement;
    if (!active || active === el || active === doc.body || active === doc.documentElement || !active.isConnected) return true;
    if (typeof el.contains === 'function' && el.contains(active)) return true;
    return false;
  }

  function install(opts) {
    if (!opts || typeof opts !== 'object') throw new TypeError('install requires options');
    var doc = opts.doc;
    var readContext = opts.readContext;
    var identity = opts.identity;
    var onCapture = opts.onCapture;
    var onAfter = opts.onAfter;
    if (!doc) throw new TypeError('install requires doc');
    if (typeof readContext !== 'function') throw new TypeError('install requires readContext');
    if (typeof onCapture !== 'function') throw new TypeError('install requires onCapture');
    if (typeof onAfter !== 'function') throw new TypeError('install requires onAfter');
    if (!identity || typeof identity.capture !== 'function') throw new TypeError('install requires identity.capture');

    var frameId = null;
    var destroyed = false;

    function cancelPending() {
      if (frameId !== null) {
        var win = doc.defaultView;
        if (win && typeof win.cancelAnimationFrame === 'function') win.cancelAnimationFrame(frameId);
        frameId = null;
      }
    }

    function schedule(el, snapshot) {
      cancelPending();
      var win = doc.defaultView;
      if (!win || typeof win.requestAnimationFrame !== 'function') return;
      frameId = win.requestAnimationFrame(function () {
        frameId = null;
        if (destroyed) return;
        if (hasOpenDialog(doc)) return;
        if (!isEligibleActive(doc, el)) return;
        onAfter(snapshot, el);
      });
    }

    function snapshotFor(el) {
      var info = targetKind(el);
      if (!info) return null;
      var snapshot;
      try {
        snapshot = identity.capture(info.kind, info.key, readContext());
      } catch (e) {
        return null;
      }
      if (snapshot === null || snapshot === undefined) return null;
      return snapshot;
    }

    function onClick(ev) {
      if (destroyed) return;
      if (ev.button != null && ev.button !== 0) return;
      if (hasOpenDialog(doc)) return;
      var el = ev.target && ev.target.closest ? ev.target.closest(SELECTOR) : null;
      if (!el) return;
      var snapshot = snapshotFor(el);
      if (snapshot === null) return;
      onCapture(snapshot, el);
      schedule(el, snapshot);
    }

    function onKeyDown(ev) {
      if (destroyed) return;
      if (ev.repeat) return;
      if (ev.defaultPrevented) return;
      if (ev.ctrlKey || ev.altKey || ev.metaKey) return;
      var k = ev.key;
      if (!(k === 'Enter' || k === ' ')) return;
      if (hasOpenDialog(doc)) return;
      var el = ev.target && ev.target.closest ? ev.target.closest(SELECTOR) : null;
      if (!el) return;
      var snapshot = snapshotFor(el);
      if (snapshot === null) return;
      onCapture(snapshot, el);
      schedule(el, snapshot);
    }

    doc.addEventListener('click', onClick, true);
    doc.addEventListener('keydown', onKeyDown, true);

    return {
      destroy: function () {
        if (destroyed) return;
        destroyed = true;
        cancelPending();
        doc.removeEventListener('click', onClick, true);
        doc.removeEventListener('keydown', onKeyDown, true);
      }
    };
  }

  window.NavigationFocusBridge = { install: install };
})();
