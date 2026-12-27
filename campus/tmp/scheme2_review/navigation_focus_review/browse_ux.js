(function () {
  'use strict';
  const bar = document.getElementById('topbar');
  const toggle = document.createElement('button');
  toggle.id = 'desktopCatalogToggle';
  toggle.type = 'button';
  toggle.setAttribute('aria-controls', 'sidebar');
  toggle.setAttribute('aria-expanded', 'true');
  toggle.textContent = '收起目录';
  bar.prepend(toggle);
  toggle.addEventListener('click', () => {
    const collapsed = document.body.classList.toggle('catalog-collapsed');
    toggle.setAttribute('aria-expanded', String(!collapsed));
    toggle.textContent = collapsed ? '展开目录' : '收起目录';
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  });
  const hint = document.createElement('div');
  hint.id = 'campusLabelHint';
  hint.textContent = '缩小看主要楼名，放大看更多标注 · 归属及通行待现场核验';
  bar.append(hint);
  function refreshHint() {
    hint.hidden = !(activeDataset === 'legacy' && MODEL.buildings[curB].id === 'legacy-campus');
  }
  new MutationObserver(refreshHint).observe(document.getElementById('tbTitle'), {childList:true,subtree:true});
  refreshHint();
})();
