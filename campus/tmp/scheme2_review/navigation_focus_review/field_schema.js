(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./field_catalog.js'));
  } else {
    root.FieldSchema = factory(root.FieldCatalog);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (FieldCatalog) {
  'use strict';

  var SCHEMA_VERSION = 'campus-field-evidence/1';
  var MAX_RECORDS = 100;
  var MAX_TEXT = 4000;
  var MAX_ATTACHMENTS = 10;
  var MAX_NAME = 255;
  var MAX_SIZE = 26214400;
  var MAX_MEDIA = 100;
  var MAX_BYTES = 2 * 1024 * 1024;
  var ID_RE = /^[a-zA-Z0-9_-]{1,80}$/;
  var HEX64_RE = /^[0-9a-f]{64}$/;
  var DATETIME_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})\.(\d{3})Z$/;
  var DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
  var CATEGORIES = Object.create(null);
  CATEGORIES.name = true;
  CATEGORIES.boundary = true;
  CATEGORIES.opening = true;
  CATEGORIES.connection = true;
  CATEGORIES.other = true;
  var TARGET_KEYS = ['dataset', 'buildingId', 'floorKey', 'spaceId'];

  function fail(msg) {
    throw new Error('现场记录格式错误：' + msg);
  }

  function isObject(v) {
    return v !== null && typeof v === 'object' && !Array.isArray(v);
  }

  function hasOwn(o, k) {
    return Object.prototype.hasOwnProperty.call(o, k);
  }

  function exactKeys(o, keys, where) {
    if (!isObject(o)) fail(where + ' 必须为对象');
    var own = Object.keys(o);
    for (var i = 0; i < own.length; i++) {
      if (keys.indexOf(own[i]) === -1) fail(where + ' 含未知键');
    }
    for (var j = 0; j < keys.length; j++) {
      if (!hasOwn(o, keys[j])) fail(where + ' 缺少必需键');
    }
  }

  function hasBadControl(s, allowLayout) {
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c < 0x20) {
        if (allowLayout && (c === 0x09 || c === 0x0a || c === 0x0d)) continue;
        return true;
      }
      if (c === 0x7f) return true;
    }
    return false;
  }

  function isRealDate(y, m, d) {
    if (y < 1) return false;
    if (m < 1 || m > 12) return false;
    if (d < 1) return false;
    var leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    var days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return d <= days[m - 1];
  }

  function checkBaseline(baseline, where) {
    exactKeys(baseline, ['modelSha256', 'mappingSha256'], where);
    if (typeof baseline.modelSha256 !== 'string' || !HEX64_RE.test(baseline.modelSha256)) fail(where + '.modelSha256 无效');
    if (typeof baseline.mappingSha256 !== 'string' || !HEX64_RE.test(baseline.mappingSha256)) fail(where + '.mappingSha256 无效');
  }

  function checkBaselineEquals(a, b) {
    checkBaseline(a, '基线');
    checkBaseline(b, '期望基线');
    if (a.modelSha256 !== b.modelSha256 || a.mappingSha256 !== b.mappingSha256) {
      fail('基线不匹配，几何数据可能已变更');
    }
  }

  function checkTarget(target, catalog, where) {
    exactKeys(target, TARGET_KEYS, where);
    for (var i = 0; i < TARGET_KEYS.length; i++) {
      var k = TARGET_KEYS[i];
      var v = target[k];
      if (k === 'spaceId' && v === null) continue;
      if (typeof v !== 'string' || v.length === 0) fail(where + '.' + k + ' 必须为非空字符串');
      if (hasBadControl(v, false)) fail(where + '.' + k + ' 含控制字符');
    }
    if (!FieldCatalog || typeof FieldCatalog.resolve !== 'function') fail('缺少目录解析器');
    var resolved;
    try {
      resolved = FieldCatalog.resolve(catalog, {
        dataset: target.dataset,
        buildingId: target.buildingId,
        floorKey: target.floorKey,
        spaceId: target.spaceId
      });
    } catch (e) {
      fail('目标位置无法解析');
    }
    if (!resolved) fail('目标位置未知');
    return {
      dataset: target.dataset,
      buildingId: target.buildingId,
      floorKey: target.floorKey,
      spaceId: target.spaceId
    };
  }

  function checkAttachment(a, where) {
    exactKeys(a, ['name', 'size', 'sha256', 'mediaType'], where);
    if (typeof a.name !== 'string' || a.name.length === 0 || a.name.length > MAX_NAME) fail(where + '.name 无效');
    if (a.name.indexOf('/') !== -1 || a.name.indexOf('\\') !== -1) fail(where + '.name 不得包含路径分隔符');
    if (hasBadControl(a.name, false)) fail(where + '.name 含控制字符');
    if (typeof a.size !== 'number' || !Number.isSafeInteger(a.size) || a.size < 0 || a.size > MAX_SIZE) fail(where + '.size 无效');
    if (typeof a.sha256 !== 'string' || !HEX64_RE.test(a.sha256)) fail(where + '.sha256 无效');
    if (typeof a.mediaType !== 'string' || a.mediaType.length > MAX_MEDIA) fail(where + '.mediaType 无效');
    if (hasBadControl(a.mediaType, false)) fail(where + '.mediaType 含控制字符');
    return { name: a.name, size: a.size, sha256: a.sha256, mediaType: a.mediaType };
  }

  function checkRecord(rec, catalog, seenIds, where) {
    exactKeys(rec, ['id', 'target', 'category', 'observedOn', 'observation', 'proposal', 'attachments'], where);

    if (typeof rec.id !== 'string' || !ID_RE.test(rec.id)) fail(where + '.id 无效');
    if (seenIds.has(rec.id)) fail(where + '.id 重复');
    seenIds.add(rec.id);

    var target = checkTarget(rec.target, catalog, where + '.target');

    if (typeof rec.category !== 'string' || !hasOwn(CATEGORIES, rec.category)) fail(where + '.category 无效');

    var observedOn = rec.observedOn;
    if (observedOn !== null) {
      if (typeof observedOn !== 'string') fail(where + '.observedOn 无效');
      var dm = DATE_RE.exec(observedOn);
      if (!dm || !isRealDate(parseInt(dm[1], 10), parseInt(dm[2], 10), parseInt(dm[3], 10))) fail(where + '.observedOn 不是有效日期');
    }

    if (typeof rec.observation !== 'string') fail(where + '.observation 必须为字符串');
    if (rec.observation.length > MAX_TEXT) fail(where + '.observation 超长');
    if (rec.observation.trim().length === 0) fail(where + '.observation 不得为空');
    if (hasBadControl(rec.observation, true)) fail(where + '.observation 含控制字符');

    if (typeof rec.proposal !== 'string') fail(where + '.proposal 必须为字符串');
    if (rec.proposal.length > MAX_TEXT) fail(where + '.proposal 超长');
    if (hasBadControl(rec.proposal, true)) fail(where + '.proposal 含控制字符');

    if (!Array.isArray(rec.attachments)) fail(where + '.attachments 必须为数组');
    if (rec.attachments.length > MAX_ATTACHMENTS) fail(where + '.attachments 过多');
    var atts = [];
    var seenAtt = new Set();
    for (var i = 0; i < rec.attachments.length; i++) {
      var att = checkAttachment(rec.attachments[i], where + '.attachments[' + i + ']');
      var key = att.sha256 + '\u0000' + att.name;
      if (seenAtt.has(key)) fail(where + '.attachments 存在重复附件');
      seenAtt.add(key);
      atts.push(att);
    }

    return {
      id: rec.id,
      target: target,
      category: rec.category,
      observedOn: observedOn,
      observation: rec.observation,
      proposal: rec.proposal,
      attachments: atts
    };
  }

  function validate(payload, catalog, baseline) {
    if (!isObject(payload)) fail('根必须为对象');
    exactKeys(payload, ['schemaVersion', 'baseline', 'exportedAt', 'records'], '根');

    if (payload.schemaVersion !== SCHEMA_VERSION) fail('schemaVersion 不受支持');

    checkBaselineEquals(payload.baseline, baseline);

    var exportedAt = payload.exportedAt;
    if (typeof exportedAt !== 'string') fail('exportedAt 无效');
    var m = DATETIME_RE.exec(exportedAt);
    if (!m) fail('exportedAt 格式无效');
    var y = parseInt(m[1], 10), mo = parseInt(m[2], 10), d = parseInt(m[3], 10);
    var h = parseInt(m[4], 10), mi = parseInt(m[5], 10), s = parseInt(m[6], 10), ms = parseInt(m[7], 10);
    if (!isRealDate(y, mo, d)) fail('exportedAt 日期无效');
    if (h > 23 || mi > 59 || s > 59) fail('exportedAt 时间无效');
    var dt = new Date(0);
    dt.setUTCFullYear(y, mo - 1, d);
    dt.setUTCHours(h, mi, s, ms);
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d ||
        dt.getUTCHours() !== h || dt.getUTCMinutes() !== mi || dt.getUTCSeconds() !== s ||
        dt.getUTCMilliseconds() !== ms) {
      fail('exportedAt 不是有效时间');
    }
    if (dt.toISOString() !== exportedAt) fail('exportedAt 格式不规范');

    if (!Array.isArray(payload.records)) fail('records 必须为数组');
    if (payload.records.length > MAX_RECORDS) fail('records 过多');

    var seenIds = new Set();
    var records = [];
    for (var i = 0; i < payload.records.length; i++) {
      records.push(checkRecord(payload.records[i], catalog, seenIds, 'records[' + i + ']'));
    }
    records.sort(function (a, b) {
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });

    return {
      schemaVersion: SCHEMA_VERSION,
      baseline: { modelSha256: payload.baseline.modelSha256, mappingSha256: payload.baseline.mappingSha256 },
      exportedAt: exportedAt,
      records: records
    };
  }

  function decode(text) {
    if (typeof text !== 'string') fail('输入必须为文本');
    var bytes;
    try {
      bytes = new TextEncoder().encode(text);
    } catch (e) {
      fail('输入编码无效');
    }
    if (bytes.length > MAX_BYTES) fail('输入超过 2MiB 上限');
    var body = text;
    if (body.charCodeAt(0) === 0xfeff) body = body.slice(1);
    var data;
    try {
      data = JSON.parse(body);
    } catch (e) {
      fail('JSON 解析失败');
    }
    return data;
  }

  function parse(text, catalog, baseline) {
    return validate(decode(text), catalog, baseline);
  }

  // These migrations preserve every target key. A future baseline requires a fresh review.
  function parseSupported(text, data) {
    const raw = decode(text);
    // Each approved source matches both hashes. Versions 54–56 share the same pair.
    const sources = [
      [53, data.compatibleB53], [56, data.compatibleB54to56], [57, data.compatibleB57],
      [58, data.compatibleB58], [59, data.compatibleB59], [60, data.compatibleB60]
    ];
    const prior = sources.find(([, rule]) => rule && same(rule.to, data.baseline) && same(rule.from, raw?.baseline));
    const envelope = validate(raw, data.catalog, prior ? prior[1].from : data.baseline);
    if (!prior) return { envelope, notice: '' };

    const [version] = prior;
    const notices = [];
    if (version === 53) {
      notices.push('第 53 版目录曾把方案二⑦误写为文瑞楼，现显示文心楼。⑥为文瑞楼。');
    } else {
      notices.push('记录来自第 ' + (version === 56 ? '54 至 56' : version) + ' 版。');
    }
    const changes = new Map();
    if (version < 57) {
      notices.push('第 57 版调整了文瑞楼和文心楼的总图描线。');
      changes.set('cam-009', '文瑞楼');
      changes.set('cam-019', '文心楼');
    }
    if (version < 58) {
      notices.push('第 58 版调整了体育馆和教师宿舍楼的总图描线。');
      changes.set('cam-011', '体育馆');
      changes.set('cam-002', '教师宿舍楼');
    }
    if (version < 59) {
      notices.push('第 59 版调整了文杰楼、篮球场和跑道·体育场的总图描线。');
      changes.set('cam-007', '文杰楼');
      changes.set('cam-006', '篮球场');
      changes.set('cam-018', '跑道·体育场');
    }
    if (version < 60) {
      notices.push('第 60 版调整了文萃楼主楼、文景楼椭圆厅与斜翼的共边、公寓楼及外侧围墙。');
      changes.set('cam-001', '文萃楼');
      changes.set('cam-003', '文景楼·椭圆厅');
      changes.set('cam-022', '北侧条形楼与斜翼');
      changes.set('cam-010', '公寓楼');
    }
    notices.push('第 61 版调整了下沉广场、中央花园和草坪的总图描线。位置编号和记录原文保持不变。');
    changes.set('cam-013', '下沉广场');
    changes.set('cam-014', '中央花园');
    changes.set('cam-020', '草坪');
    const sites = new Set();
    for (const {target} of envelope.records) {
      if (target.dataset === 'legacy' && target.buildingId === 'legacy-campus' && changes.has(target.spaceId)) {
        sites.add(changes.get(target.spaceId));
      }
    }
    if (sites.size) notices.push('本次记录涉及' + [...sites].join('、') + '，请对照原图复核边界描述。');
    return { envelope, notice: notices.join('') };
  }

  // A valid collection may exceed the import limit in UTF-8, even without indentation.
  function serialize(envelope) {
    const encoder = new TextEncoder();
    const pretty = JSON.stringify(envelope, null, 2) + '\n';
    if (encoder.encode(pretty).length <= MAX_BYTES) return pretty;
    const compact = JSON.stringify(envelope);
    if (encoder.encode(compact).length <= MAX_BYTES) return compact;
    fail('合计超过 2 MiB，本次操作未更改已有记录。请先导出已有记录，再分批保存。');
  }

  function deepSame(a, b) {
    if (a === b) return true;
    if (a === null || b === null) return false;
    if (typeof a !== typeof b) return false;
    if (typeof a !== 'object') return false;
    var aArr = Array.isArray(a), bArr = Array.isArray(b);
    if (aArr !== bArr) return false;
    if (aArr) {
      if (a.length !== b.length) return false;
      for (var i = 0; i < a.length; i++) {
        if (!deepSame(a[i], b[i])) return false;
      }
      return true;
    }
    var ka = Object.keys(a), kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    for (var j = 0; j < ka.length; j++) {
      if (!hasOwn(b, ka[j])) return false;
      if (!deepSame(a[ka[j]], b[ka[j]])) return false;
    }
    return true;
  }

  function same(a, b) {
    return deepSame(a, b);
  }

  return { validate, parse, same, parseSupported, serialize, MAX_BYTES };
});
