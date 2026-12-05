/* BATCH39 lookup host integration. Classic script IIFE; load after
   index/query/view/controller scripts and the existing main script.
   NOTE: the existing global map keydown handler needs a separate supervisor
   patch adding an early return while '#campusLookupDialog[open]' exists.
   That is not added here; this script registers no global key listeners. */
(function () {
  'use strict';

  var Controller = window.CampusLookupController;
  var Index = window.CampusLookupIndex;
  var Query = window.CampusLookupQuery;
  var View = window.CampusLookupView;

  function fail(msg) { throw new Error('campus lookup host: ' + msg); }

  if (!Controller || !Index || !Query || !View) fail('lookup modules missing');
  if (typeof DATASETS === 'undefined') fail('DATASETS missing');
  if (typeof activeDataset === 'undefined') fail('activeDataset missing');

  var siteLabels = (typeof CAMPUS_MAPPING !== 'undefined' && CAMPUS_MAPPING && CAMPUS_MAPPING.siteLabels) || {};

  /* ---------------- button ---------------- */
  var anchor = document.getElementById('sourceOverviewButton');
  if (!anchor || !anchor.parentNode) fail('sourceOverviewButton missing');

  var button = document.createElement('button');
  button.type = 'button';
  button.id = 'campusLookupOpen';
  button.textContent = '跨楼层查找';
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-controls', 'campusLookupDialog');
  anchor.parentNode.insertBefore(button, anchor);

  /* ---------------- helpers ---------------- */
  function buildingsFor(dataset) {
    var ds = DATASETS[dataset];
    if (!ds || !Array.isArray(ds.buildings)) return [];
    var out = [];
    for (var i = 0; i < ds.buildings.length; i++) {
      var b = ds.buildings[i];
      out.push({ id: String(b.id), label: String(b.building) });
    }
    return out;
  }

  function findBuilding(dataset, buildingId) {
    var ds = DATASETS[dataset];
    if (!ds || !Array.isArray(ds.buildings)) return null;
    for (var i = 0; i < ds.buildings.length; i++) {
      if (String(ds.buildings[i].id) === buildingId) return ds.buildings[i];
    }
    return null;
  }

  function floorKeyOf(dataset, f) {
    return String(dataset === 'scheme2' ? f.sourceLevel : f.id);
  }

  function findFloor(dataset, building, floorKey) {
    if (!building || !Array.isArray(building.floors)) return null;
    for (var i = 0; i < building.floors.length; i++) {
      if (floorKeyOf(dataset, building.floors[i]) === floorKey) return building.floors[i];
    }
    return null;
  }

  function findRoom(floor, spaceId) {
    if (!floor || !Array.isArray(floor.rooms)) return null;
    for (var i = 0; i < floor.rooms.length; i++) {
      if (String(floor.rooms[i].id) === spaceId) return floor.rooms[i];
    }
    return null;
  }

  function focusMap() {
    var target = null;
    if (typeof selId !== 'undefined' && selId !== null && selId !== undefined && typeof svg !== 'undefined' && svg) {
      var list = svg.querySelectorAll('path.room');
      for (var i = 0; i < list.length; i++) {
        if (list[i].dataset && list[i].dataset.roomId === String(selId)) { target = list[i]; break; }
      }
    }
    if (!target) target = (typeof svg !== 'undefined' && svg) ? svg : null;
    if (!target) return;
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  }

  /* ---------------- navigate ---------------- */
  function navigate(record) {
    /* Validate every identity before touching any state. */
    if (!record || typeof record !== 'object') return false;
    var dataset = record.dataset;
    if (dataset !== 'scheme2' && dataset !== 'legacy') return false;
    var kind = record.kind;
    if (kind !== 'view' && kind !== 'space') return false;
    var buildingId = record.buildingId;
    var floorKey = record.floorKey;
    if (typeof buildingId !== 'string' || buildingId === '') return false;
    if (typeof floorKey !== 'string' || floorKey === '') return false;
    var spaceId = record.spaceId;
    if (kind === 'view') {
      if (spaceId !== null) return false;
    } else {
      if (typeof spaceId !== 'string' || spaceId === '') return false;
    }
    var expected = JSON.stringify([dataset, buildingId, floorKey, spaceId]);
    if (record.key !== expected) return false;

    var building = findBuilding(dataset, buildingId);
    if (!building) return false;
    var floor = findFloor(dataset, building, floorKey);
    if (!floor) return false;
    if (kind === 'space') {
      if (!findRoom(floor, spaceId)) return false;
    }

    /* Apply. */
    activeDataset = dataset;
    MODEL = DATASETS[dataset];
    curB = MODEL.buildings.indexOf(building);
    curF = building.floors.indexOf(floor);
    selId = null;

    var modeEl = document.getElementById('sourceMode');
    if (modeEl) modeEl.value = dataset;
    var ckEl = document.getElementById('ckImg');
    if (ckEl) ckEl.checked = false;

    refreshAll();
    if (kind === 'space') {
      if (typeof selectRoom === 'function') selectRoom(spaceId, true);
    }

    if (typeof closeMobileCatalog === 'function') {
      try { closeMobileCatalog(); } catch (e) { /* ignore */ }
    }
    if (typeof SiteNavigation !== 'undefined' && SiteNavigation && typeof SiteNavigation.syncLocation === 'function') {
      SiteNavigation.syncLocation();
    }

    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(function () {
        if (typeof closeMobileCatalog === 'function') {
          try { closeMobileCatalog(); } catch (e) { /* ignore */ }
        }
        focusMap();
      });
    } else {
      focusMap();
    }
    return true;
  }

  /* ---------------- controller ---------------- */
  var instance = Controller.create({
    document: document,
    datasets: DATASETS,
    siteLabels: siteLabels,
    Index: Index,
    Query: Query,
    View: View,
    currentDataset: function () { return activeDataset; },
    onNavigate: navigate
  });

  /* Keep building choices fresh whenever the dialog opens. */
  button.addEventListener('click', function () {
    instance.open(button);
  });

  window.CampusLookupIntegration = {
    open: function () { instance.open(button); },
    navigate: navigate
  };
})();
