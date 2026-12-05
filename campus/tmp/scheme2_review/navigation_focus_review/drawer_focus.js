(function (win) {
  'use strict';

  var FOCUSABLE_SELECTOR =
    'a[href],button,input,select,textarea,[tabindex]';

  var ARIA_LABEL = '\u697c\u680b\u4e0e\u7a7a\u95f4\u8be6\u60c5';

  function saveAttr(el, name) {
    if (!el || typeof el.getAttribute !== 'function') return null;
    return el.getAttribute(name);
  }

  function restoreAttr(el, name, value) {
    if (!el || typeof el.setAttribute !== 'function') return;
    try {
      if (value === null) el.removeAttribute(name);
      else el.setAttribute(name, value);
    } catch (e) { /* ignore */ }
  }

  function restoreInert(el, saved) {
    if (!el) return;
    restoreAttr(el, 'inert', saved);
    try {
      if (saved === null) el.inert = false;
    } catch (e) { /* ignore */ }
  }

  function install(opts) {
    opts = opts || {};
    var doc = opts.doc;
    if (!doc) return null;
    var view = doc.defaultView || win;
    var sidebar = opts.sidebar;
    var main = opts.main;
    var opener = opts.opener;
    var detail = opts.detail || null;
    var media = opts.media;
    var onClose = typeof opts.onClose === 'function' ? opts.onClose : function () {};
    var getInitialTarget = typeof opts.getInitialTarget === 'function'
      ? opts.getInitialTarget : function () { return null; };
    var getReturnTarget = typeof opts.getReturnTarget === 'function'
      ? opts.getReturnTarget : function () { return null; };

    // Saved original attributes at install.
    var origRole = saveAttr(sidebar, 'role');
    var origAriaModal = saveAttr(sidebar, 'aria-modal');
    var origAriaLabel = saveAttr(sidebar, 'aria-label');
    var origTabindex = saveAttr(sidebar, 'tabindex');
    var origOpenerExpanded = saveAttr(opener, 'aria-expanded');
    var origMainInert = saveAttr(main, 'inert');

    // isOpen === currently modal mobile open (media.matches && data-open)
    var isOpen = false;
    var modalApplied = false;  // role/aria-modal/inert currently applied by us
    var destroyed = false;
    var destroyDone = false;
    var observer = null;
    var guard = false;
    var tempTabindex = false;

    function isMobile() {
      try {
        return !!(media && media.matches);
      } catch (e) {
        return false;
      }
    }

    function wantsOpen() {
      if (!sidebar || typeof sidebar.getAttribute !== 'function') return false;
      return sidebar.getAttribute('data-open') === 'true';
    }

    function hasOpenDialog() {
      try {
        return !!doc.querySelector('dialog[open]');
      } catch (e) {
        return false;
      }
    }

    function isConnected(el) {
      if (!el) return false;
      try {
        if (typeof el.isConnected === 'boolean') return el.isConnected;
        return !!(doc.documentElement && doc.documentElement.contains(el));
      } catch (e) {
        return false;
      }
    }

    function contains(el) {
      if (!sidebar || !el) return false;
      try {
        return sidebar === el || sidebar.contains(el);
      } catch (e) {
        return false;
      }
    }

    function isVisible(el) {
      if (!el || typeof el.getClientRects !== 'function') return false;
      try {
        if (!(el.getClientRects().length > 0)) return false;
      } catch (e) {
        return false;
      }
      try {
        var cs = view && view.getComputedStyle ? view.getComputedStyle(el) : null;
        if (cs && cs.visibility === 'hidden') return false;
      } catch (e) { /* ignore */ }
      return true;
    }

    function focusEl(el) {
      if (!el || typeof el.focus !== 'function') return false;
      try {
        el.focus({ preventScroll: true });
        return true;
      } catch (e) {
        return false;
      }
    }

    function isFocusable(el) {
      if (!el || el.disabled) return false;
      var ti;
      try { ti = el.tabIndex; } catch (e) { return false; }
      if (typeof ti !== 'number' || ti < 0) return false;
      return isVisible(el);
    }

    function getFocusables() {
      var out = [];
      if (!sidebar || typeof sidebar.querySelectorAll !== 'function') return out;
      var nodes;
      try { nodes = sidebar.querySelectorAll(FOCUSABLE_SELECTOR); } catch (e) { return out; }
      for (var i = 0; i < nodes.length; i++) {
        if (isFocusable(nodes[i])) out.push(nodes[i]);
      }
      return out;
    }

    function focusSidebarFallback() {
      if (!sidebar) return false;
      var ti;
      try { ti = sidebar.tabIndex; } catch (e) { ti = -1; }
      if (typeof ti !== 'number' || ti < 0) {
        if (!tempTabindex) {
          tempTabindex = true;
          try { sidebar.setAttribute('tabindex', '-1'); } catch (e) { /* ignore */ }
        }
      }
      return focusEl(sidebar);
    }

    function releaseTempTabindex() {
      if (!tempTabindex) return;
      tempTabindex = false;
      restoreAttr(sidebar, 'tabindex', origTabindex);
    }

    function computeInitialTarget() {
      var t = null;
      try { t = getInitialTarget(); } catch (e) { t = null; }
      if (t && isConnected(t) && contains(t) && isVisible(t)) return t;
      var list = getFocusables();
      return list.length ? list[0] : null;
    }

    function redirect() {
      var t = computeInitialTarget();
      if (t) focusEl(t);
      else focusSidebarFallback();
    }

    function runGuarded(fn) {
      if (guard) return;
      guard = true;
      try { fn(); } finally { guard = false; }
    }

    function applyModal() {
      try {
        sidebar.setAttribute('role', 'dialog');
        sidebar.setAttribute('aria-modal', 'true');
        sidebar.setAttribute('aria-label', ARIA_LABEL);
      } catch (e) { /* ignore */ }
      if (main) {
        try { main.inert = true; } catch (e) {
          try { main.setAttribute('inert', ''); } catch (e2) { /* ignore */ }
        }
      }
      if (opener && typeof opener.setAttribute === 'function') {
        try { opener.setAttribute('aria-expanded', 'true'); } catch (e) { /* ignore */ }
      }
      modalApplied = true;
    }

    // Restores sidebar/main modal attributes only (no opener, no tabindex).
    function removeModal() {
      if (modalApplied) {
        restoreAttr(sidebar, 'role', origRole);
        restoreAttr(sidebar, 'aria-modal', origAriaModal);
        restoreAttr(sidebar, 'aria-label', origAriaLabel);
        restoreInert(main, origMainInert);
        modalApplied = false;
      }
    }

    function setOpenerExpanded(value) {
      if (opener && typeof opener.setAttribute === 'function') {
        try { opener.setAttribute('aria-expanded', value); } catch (e) { /* ignore */ }
      }
    }

    function openState() {
      isOpen = true;
      applyModal();
      runGuarded(function () {
        if (hasOpenDialog()) return;
        redirect();
      });
    }

    function closedState() {
      isOpen = false;
      removeModal();
      setOpenerExpanded('false');
      releaseTempTabindex();
      if (!isMobile()) return;
      if (hasOpenDialog()) return;
      runGuarded(function () {
        var t = null;
        try { t = getReturnTarget(); } catch (e) { t = null; }
        if (t && isConnected(t) && isVisible(t)) { focusEl(t); return; }
        if (opener) focusEl(opener);
      });
    }

    // Leaving mobile: drawer is no longer modal, so isOpen must become false.
    // data-open is left untouched. Do not call onClose or move focus.
    function desktopTransition() {
      isOpen = false;
      removeModal();
      setOpenerExpanded('false');
      releaseTempTabindex();
    }

    function refresh() {
      if (destroyed) return;
      if (!isMobile()) {
        if (isOpen || modalApplied) desktopTransition();
        return;
      }
      var want = wantsOpen();
      if (want) {
        if (!isOpen) openState();
        // unchanged open state: never re-focus
        return;
      }
      if (isOpen) closedState();
    }

    function handleKeydown(ev) {
      if (destroyed || !isOpen || !isMobile()) return;
      if (hasOpenDialog()) return;

      var key = ev.key;
      if (key === 'Escape' || key === 'Esc') {
        try { ev.preventDefault(); } catch (e) { /* ignore */ }
        try { ev.stopPropagation(); } catch (e) { /* ignore */ }
        onClose();
        return;
      }
      if (key !== 'Tab') return;

      var active = doc.activeElement;
      var list = getFocusables();

      if (list.length === 0) {
        try { ev.preventDefault(); } catch (e) { /* ignore */ }
        runGuarded(focusSidebarFallback);
        return;
      }

      var first = list[0];
      var last = list[list.length - 1];
      var inList = list.indexOf(active) !== -1;
      var inSidebar = contains(active);
      var isDetail = !!(detail && active === detail);

      if (ev.shiftKey) {
        if (!inSidebar || active === first || isDetail || !inList) {
          try { ev.preventDefault(); } catch (e) { /* ignore */ }
          runGuarded(function () { focusEl(last); });
        }
        return;
      }

      if (!inSidebar || active === last || isDetail || !inList) {
        try { ev.preventDefault(); } catch (e) { /* ignore */ }
        runGuarded(function () { focusEl(first); });
      }
    }

    function handleFocusin(ev) {
      if (destroyed || !isOpen || !isMobile()) return;
      if (hasOpenDialog()) return;
      var target = ev.target;
      if (target === sidebar || contains(target)) return;
      runGuarded(redirect);
    }

    function handleMediaChange() {
      refresh();
    }

    try {
      var MO = view && view.MutationObserver;
      if (typeof MO === 'function' && sidebar) {
        observer = new MO(function () { refresh(); });
        observer.observe(sidebar, { attributes: true, attributeFilter: ['data-open'] });
      }
    } catch (e) {
      observer = null;
    }

    try { doc.addEventListener('keydown', handleKeydown, true); } catch (e) { /* ignore */ }
    try { doc.addEventListener('focusin', handleFocusin, true); } catch (e) { /* ignore */ }
    try {
      if (media && typeof media.addEventListener === 'function') {
        media.addEventListener('change', handleMediaChange);
      } else if (media && typeof media.addListener === 'function') {
        media.addListener(handleMediaChange);
      }
    } catch (e) { /* ignore */ }

    function destroy() {
      if (destroyDone) return;
      destroyDone = true;
      destroyed = true;
      isOpen = false;
      try { if (observer) observer.disconnect(); } catch (e) { /* ignore */ }
      observer = null;
      try { doc.removeEventListener('keydown', handleKeydown, true); } catch (e) { /* ignore */ }
      try { doc.removeEventListener('focusin', handleFocusin, true); } catch (e) { /* ignore */ }
      try {
        if (media && typeof media.removeEventListener === 'function') {
          media.removeEventListener('change', handleMediaChange);
        } else if (media && typeof media.removeListener === 'function') {
          media.removeListener(handleMediaChange);
        }
      } catch (e) { /* ignore */ }
      modalApplied = false;
      restoreAttr(sidebar, 'role', origRole);
      restoreAttr(sidebar, 'aria-modal', origAriaModal);
      restoreAttr(sidebar, 'aria-label', origAriaLabel);
      restoreAttr(sidebar, 'tabindex', origTabindex);
      restoreInert(main, origMainInert);
      restoreAttr(opener, 'aria-expanded', origOpenerExpanded);
      tempTabindex = false;
    }

    refresh();

    return { refresh: refresh, destroy: destroy };
  }

  win.NavigationDrawerFocus = { install: install };
})(typeof window !== 'undefined' ? window : this);
