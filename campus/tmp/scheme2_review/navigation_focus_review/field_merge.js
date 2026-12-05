(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./field_schema.js'));
  } else {
    root.FieldMerge = factory(root.FieldSchema);
  }
}(typeof self !== 'undefined' ? self : this, function (FieldSchema) {
  'use strict';

  function getFieldSchema() {
    if (FieldSchema && typeof FieldSchema.same === 'function') return FieldSchema;
    if (typeof globalThis !== 'undefined' && globalThis.FieldSchema &&
        typeof globalThis.FieldSchema.same === 'function') return globalThis.FieldSchema;
    throw new Error('FieldSchema.same 不可用');
  }

  function assertArray(name, value) {
    if (!Array.isArray(value)) {
      throw new Error(name + ' 必须是数组');
    }
  }

  function indexRecords(name, list) {
    var map = new Map();
    for (var i = 0; i < list.length; i++) {
      var rec = list[i];
      var id = rec && rec.id;
      if (map.has(id)) {
        throw new Error(name + ' 中存在重复的 id: ' + String(id));
      }
      map.set(id, rec);
    }
    return map;
  }

  function compareIds(a, b) {
    var sa = String(a);
    var sb = String(b);
    if (sa < sb) return -1;
    if (sa > sb) return 1;
    return 0;
  }

  function plan(local, incoming) {
    assertArray('local', local);
    assertArray('incoming', incoming);
    var schema = getFieldSchema();

    var localMap = indexRecords('local', local);
    var incomingMap = indexRecords('incoming', incoming);

    var added = [];
    var identical = [];
    var conflicts = [];
    var union = [];

    localMap.forEach(function (rec) {
      union.push(rec);
    });

    incomingMap.forEach(function (incRec, id) {
      if (!localMap.has(id)) {
        added.push(id);
        union.push(incRec);
        return;
      }
      if (schema.same(localMap.get(id), incRec)) {
        identical.push(id);
      } else {
        conflicts.push(id);
      }
    });

    added.sort(compareIds);
    identical.sort(compareIds);
    conflicts.sort(compareIds);

    var records = union.slice();
    records.sort(function (a, b) { return compareIds(a && a.id, b && b.id); });

    return {
      records: JSON.parse(JSON.stringify(records)),
      added: added,
      identical: identical,
      conflicts: conflicts
    };
  }

  return { plan: plan };
}));
