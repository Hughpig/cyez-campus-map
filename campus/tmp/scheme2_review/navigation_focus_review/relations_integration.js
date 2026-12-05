/* Batch38 host adapter. SourceRelations renders source references, never map geometry. */
(function () {
  'use strict';
  const data = SOURCE_RELATIONS_DATA;
  const targets = data.entries.flatMap(entry => entry.actions.map(action => action.target));
  const building = () => MODEL.buildings[curB] || null;
  const currentState = siteId => ({dataset: activeDataset, buildingId: building()?.id || null, siteId: siteId || null});
  const equalTarget = (a, b) => a && b && a.buildingId === b.buildingId && String(a.floor) === String(b.floor) && (a.siteId || null) === (b.siteId || null);

  function navigate(target) {
    if (activeDataset !== 'scheme2' || !targets.some(allowed => equalTarget(allowed, target))) return false;
    const b = MODEL.buildings.findIndex(item => item.id === target.buildingId);
    if (b < 0) return false;
    const f = MODEL.buildings[b].floors.findIndex(item => String(item.sourceLevel) === String(target.floor));
    if (f < 0) return false;
    const floor = MODEL.buildings[b].floors[f];
    if (target.siteId && (!MODEL.buildings[b].sourceCampus || !floor.rooms.some(room => room.id === target.siteId))) return false;
    curB = b;
    curF = f;
    selId = null;
    document.getElementById('ckImg').checked = false;
    refreshAll();
    if (target.siteId) selectRoom(target.siteId, false);
    closeMobileCatalog();
    SiteNavigation.syncLocation();
    const destination = target.siteId
      ? Array.from(document.querySelectorAll('#svg path.room')).find(node => node.dataset.roomId === target.siteId)
      : document.getElementById('svg');
    if (destination) {
      if (!destination.hasAttribute('tabindex')) destination.setAttribute('tabindex', '-1');
      destination.focus({preventScroll: true});
    }
    return true;
  }

  const renderer = SourceRelations.create({document, data, onNavigate: navigate});

  function floorHost() {
    let host = document.getElementById('sourceRelationsFloor');
    if (!host) {
      const note = document.getElementById('sourceLocationNote');
      if (!note) return null;
      host = document.createElement('div');
      host.id = 'sourceRelationsFloor';
      note.insertAdjacentElement('afterend', host);
    }
    return host;
  }

  function decorateDetail(room) {
    document.getElementById('sourceRelationsDetail')?.remove();
    if (activeDataset !== 'scheme2' || !CampusSourceUI.isOverview() || !room) return;
    const detail = document.getElementById('detail');
    if (!detail) return;
    const host = document.createElement('div');
    host.id = 'sourceRelationsDetail';
    if (renderer.render(host, currentState(room.id)) > 0) detail.appendChild(host);
  }

  function refresh() {
    const host = floorHost();
    if (host) renderer.render(host, currentState(null));
    if (CampusSourceUI.isOverview()) decorateDetail(curData().rooms.find(room => room.id === selId) || null);
    else document.getElementById('sourceRelationsDetail')?.remove();
  }

  window.SourceRelationIntegration = {refresh, decorateDetail};
  refresh();
})();
