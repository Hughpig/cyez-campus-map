(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.FieldCatalog = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function isNonemptyString(value) {
    return typeof value === 'string' && value.length > 0;
  }

  function isOwn(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function isNonemptyLevel(value) {
    if (typeof value === 'string') return value.length > 0;
    return typeof value === 'number' && Number.isFinite(value);
  }

  function invalid() {
    return new Error('数据格式无效');
  }

  function buildDataset(datasetName, datasetConfig) {
    if (!isPlainObject(datasetConfig)) throw invalid();
    var buildings = datasetConfig.buildings;
    if (!Array.isArray(buildings)) throw invalid();

    var result = [];
    var seenBuildings = Object.create(null);

    for (var i = 0; i < buildings.length; i += 1) {
      var building = buildings[i];
      if (!isPlainObject(building)) throw invalid();
      if (!isNonemptyString(building.id)) throw invalid();
      if (!isNonemptyString(building.building)) throw invalid();
      if (!Array.isArray(building.floors)) throw invalid();
      if (seenBuildings[building.id]) throw invalid();
      seenBuildings[building.id] = true;

      var seenFloors = Object.create(null);

      for (var j = 0; j < building.floors.length; j += 1) {
        var floor = building.floors[j];
        if (!isPlainObject(floor)) throw invalid();
        if (!isNonemptyString(floor.id)) throw invalid();
        if (!Array.isArray(floor.rooms)) throw invalid();

        var floorKey;
        if (datasetName === 'scheme2') {
          if (!isNonemptyLevel(floor.sourceLevel)) throw invalid();
          floorKey = String(floor.sourceLevel);
        } else {
          floorKey = floor.id;
        }

        if (seenFloors[floorKey]) throw invalid();
        seenFloors[floorKey] = true;

        var seenRooms = Object.create(null);
        var spaces = [];

        for (var k = 0; k < floor.rooms.length; k += 1) {
          var room = floor.rooms[k];
          if (!isPlainObject(room)) throw invalid();
          if (!isNonemptyString(room.id)) throw invalid();
          if (!isNonemptyString(room.name)) throw invalid();
          if (seenRooms[room.id]) throw invalid();
          seenRooms[room.id] = true;
          spaces.push({ id: room.id, name: room.name });
        }

        result.push({
          dataset: datasetName,
          buildingId: building.id,
          buildingName: building.building,
          floorKey: floorKey,
          floorName: floor.id,
          spaces: spaces
        });
      }
    }

    return result;
  }

  function build(datasets) {
    if (!isPlainObject(datasets)) throw invalid();
    if (!isOwn(datasets, 'scheme2')) throw invalid();
    if (!isOwn(datasets, 'legacy')) throw invalid();

    var legacy = buildDataset('legacy', datasets.legacy);
    var scheme2 = buildDataset('scheme2', datasets.scheme2);

    return legacy.concat(scheme2);
  }

  var TARGET_KEYS = ['dataset', 'buildingId', 'floorKey', 'spaceId'];

  function isValidTarget(target) {
    if (!isPlainObject(target)) return false;
    var keys = Object.keys(target);
    if (keys.length !== TARGET_KEYS.length) return false;
    for (var i = 0; i < TARGET_KEYS.length; i += 1) {
      if (!isOwn(target, TARGET_KEYS[i])) return false;
    }
    if (!isNonemptyString(target.dataset)) return false;
    if (!isNonemptyString(target.buildingId)) return false;
    if (!isNonemptyString(target.floorKey)) return false;
    if (target.spaceId !== null && !isNonemptyString(target.spaceId)) return false;
    return true;
  }

  function resolve(catalog, target) {
    if (!isValidTarget(target)) return null;
    if (!Array.isArray(catalog)) return null;

    for (var i = 0; i < catalog.length; i += 1) {
      var entry = catalog[i];
      if (!isPlainObject(entry)) continue;
      if (entry.dataset !== target.dataset) continue;
      if (entry.buildingId !== target.buildingId) continue;
      if (entry.floorKey !== target.floorKey) continue;
      if (!Array.isArray(entry.spaces)) continue;

      var spaceName = null;
      if (target.spaceId === null) {
        spaceName = null;
      } else {
        var found = false;
        for (var j = 0; j < entry.spaces.length; j += 1) {
          var space = entry.spaces[j];
          if (!isPlainObject(space)) continue;
          if (space.id === target.spaceId) {
            found = true;
            break;
          }
        }
        if (!found) return null;
        spaceName = null;
        for (var m = 0; m < entry.spaces.length; m += 1) {
          var s = entry.spaces[m];
          if (isPlainObject(s) && s.id === target.spaceId) {
            spaceName = typeof s.name === 'string' ? s.name : null;
            break;
          }
        }
      }

      return {
        target: {
          dataset: target.dataset,
          buildingId: target.buildingId,
          floorKey: target.floorKey,
          spaceId: target.spaceId
        },
        buildingName: entry.buildingName,
        floorName: entry.floorName,
        spaceName: spaceName
      };
    }

    return null;
  }

  function href(target) {
    if (!isValidTarget(target)) throw invalid();
    var params = new URLSearchParams();
    params.set('dataset', target.dataset);
    params.set('building', target.buildingId);
    params.set('floor', target.floorKey);
    if (target.spaceId !== null) {
      params.set('space', target.spaceId);
    }
    return 'viewer.html#' + params.toString();
  }

  return { build: build, resolve: resolve, href: href };
});
