(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CampusBrowseControls = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function mount(options) {
    if (!options || typeof options !== 'object') {
      throw new Error('mount requires an options object');
    }
    var topbar = options.topbar;
    var canvasWrap = options.canvasWrap;
    var onReturn = options.onReturn;
    var onZoomIn = options.onZoomIn;
    var onZoomOut = options.onZoomOut;
    var onFocus = options.onFocus;

    if (!topbar || typeof topbar.appendChild !== 'function') {
      throw new Error('mount requires a topbar DOM parent');
    }
    if (!canvasWrap || typeof canvasWrap.appendChild !== 'function') {
      throw new Error('mount requires a canvasWrap DOM parent');
    }
    if (typeof onReturn !== 'function') {
      throw new Error('onReturn must be a function');
    }
    if (typeof onZoomIn !== 'function') {
      throw new Error('onZoomIn must be a function');
    }
    if (typeof onZoomOut !== 'function') {
      throw new Error('onZoomOut must be a function');
    }
    if (typeof onFocus !== 'function') {
      throw new Error('onFocus must be a function');
    }

    var doc =
      (topbar.ownerDocument) ||
      (canvasWrap.ownerDocument) ||
      (typeof document !== 'undefined' ? document : null) ||
      null;
    if (!doc || typeof doc.createElement !== 'function') {
      throw new Error('mount requires a document');
    }

    if (doc.getElementById('campusReturnButton') || doc.getElementById('browseControls')) {
      throw new Error('browse controls already mounted');
    }

    var returnButton = doc.createElement('button');
    returnButton.id = 'campusReturnButton';
    returnButton.type = 'button';
    returnButton.textContent = '返回校园总图';
    returnButton.title = '返回本次浏览的校园总图位置';
    returnButton.hidden = true;

    var group = doc.createElement('div');
    group.id = 'browseControls';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', '地图视图控制');

    var zoomIn = doc.createElement('button');
    zoomIn.id = 'browseZoomIn';
    zoomIn.type = 'button';
    zoomIn.textContent = '+';
    zoomIn.setAttribute('aria-label', '放大地图');
    zoomIn.title = '放大地图';

    var zoomOut = doc.createElement('button');
    zoomOut.id = 'browseZoomOut';
    zoomOut.type = 'button';
    zoomOut.textContent = '−';
    zoomOut.setAttribute('aria-label', '缩小地图');
    zoomOut.title = '缩小地图';

    var focusButton = doc.createElement('button');
    focusButton.id = 'browseFocus';
    focusButton.type = 'button';
    focusButton.textContent = '定位所选';
    focusButton.setAttribute('aria-label', '定位所选区域');
    focusButton.title = '放大并居中显示所选区域';

    group.appendChild(zoomIn);
    group.appendChild(zoomOut);
    group.appendChild(focusButton);

    returnButton.addEventListener('click', function () {
      onReturn();
    });
    zoomIn.addEventListener('click', function () {
      onZoomIn();
    });
    zoomOut.addEventListener('click', function () {
      onZoomOut();
    });
    focusButton.addEventListener('click', function () {
      onFocus();
    });

    var stopPointer = function (event) {
      if (event && typeof event.stopPropagation === 'function') {
        event.stopPropagation();
      }
    };
    group.addEventListener('pointerdown', stopPointer);

    topbar.appendChild(returnButton);
    canvasWrap.appendChild(group);

    var destroyed = false;

    function update(state) {
      if (destroyed) {
        throw new Error('browse controls destroyed');
      }
      var s = state || {};
      returnButton.hidden = !s.showReturn;
      focusButton.disabled = !s.canFocus;
    }

    function destroy() {
      if (destroyed) {
        return;
      }
      destroyed = true;
      if (returnButton.parentNode) {
        returnButton.parentNode.removeChild(returnButton);
      }
      if (group.parentNode) {
        group.parentNode.removeChild(group);
      }
    }

    return { update: update, destroy: destroy };
  }

  return { mount: mount };
});
