(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.NavigationFocusIdentity = api;
  }
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  var KINDS = { building: true, floor: true, room: true, 'room-list': true };
  var DATASETS = { legacy: true, scheme2: true };

  function isNonEmptyString(v) {
    return typeof v === 'string' && v.length > 0;
  }

  function readProp(obj, name) {
    if (obj === null || obj === undefined) return undefined;
    if (typeof obj !== 'object' && typeof obj !== 'function') return undefined;
    var desc = Object.getOwnPropertyDescriptor(obj, name);
    if (desc) {
      if (!('value' in desc)) return undefined;
      return desc.value;
    }
    var proto = Object.getPrototypeOf(obj);
    while (proto !== null) {
      desc = Object.getOwnPropertyDescriptor(proto, name);
      if (desc) {
        if (!('value' in desc)) return undefined;
        return desc.value;
      }
      proto = Object.getPrototypeOf(proto);
    }
    return undefined;
  }

  function readContext(context) {
    if (context === null || typeof context !== 'object') return null;
    var dataset = readProp(context, 'dataset');
    var buildingId = readProp(context, 'buildingId');
    var floorKey = readProp(context, 'floorKey');
    var spaceId = readProp(context, 'spaceId');
    if (typeof dataset !== 'string' || !DATASETS.hasOwnProperty(dataset)) return null;
    if (!isNonEmptyString(buildingId) || !isNonEmptyString(floorKey)) return null;
    if (spaceId !== null && !isNonEmptyString(spaceId)) return null;
    return {
      dataset: dataset,
      buildingId: buildingId,
      floorKey: floorKey,
      spaceId: spaceId
    };
  }

  function readSnapshot(snapshot) {
    if (snapshot === null || typeof snapshot !== 'object') return null;
    var kind = readProp(snapshot, 'kind');
    var key = readProp(snapshot, 'key');
    var dataset = readProp(snapshot, 'dataset');
    var buildingId = readProp(snapshot, 'buildingId');
    var floorKey = readProp(snapshot, 'floorKey');
    if (typeof kind !== 'string' || !KINDS.hasOwnProperty(kind)) return null;
    if (!isNonEmptyString(key)) return null;
    if (typeof dataset !== 'string' || !DATASETS.hasOwnProperty(dataset)) return null;
    if (!isNonEmptyString(buildingId) || !isNonEmptyString(floorKey)) return null;
    return {
      kind: kind,
      key: key,
      dataset: dataset,
      buildingId: buildingId,
      floorKey: floorKey
    };
  }

  function capture(kind, key, context) {
    if (typeof kind !== 'string' || !KINDS.hasOwnProperty(kind)) return null;
    if (!isNonEmptyString(key)) return null;
    var ctx = readContext(context);
    if (!ctx) return null;
    return {
      kind: kind,
      key: key,
      dataset: ctx.dataset,
      buildingId: ctx.buildingId,
      floorKey: ctx.floorKey
    };
  }

  function resolve(snapshot, currentContext) {
    var snap = readSnapshot(snapshot);
    if (!snap) return null;
    var ctx = readContext(currentContext);
    if (!ctx) return null;
    if (snap.dataset !== ctx.dataset) return null;

    if (snap.kind === 'building') {
      if (ctx.buildingId !== snap.key) return null;
    } else if (snap.kind === 'floor') {
      if (ctx.buildingId !== snap.buildingId) return null;
      if (ctx.floorKey !== snap.key) return null;
    } else {
      if (ctx.buildingId !== snap.buildingId) return null;
      if (ctx.floorKey !== snap.floorKey) return null;
      if (ctx.spaceId !== snap.key) return null;
    }

    return { kind: snap.kind, key: snap.key };
  }

  return { capture: capture, resolve: resolve };
});
