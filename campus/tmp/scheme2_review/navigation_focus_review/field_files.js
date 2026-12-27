(function (global) {
  'use strict';

  var MAX_FILES_LIMIT = 10;
  var MAX_BYTES_LIMIT = 26214400;

  function fail(message) {
    throw new Error(message || '文件校验失败，请检查后重试');
  }

  function isSafeInt(value) {
    return typeof value === 'number' && Number.isSafeInteger(value);
  }

  function hasControlChar(str) {
    return /[\u0000-\u001f\u007f]/.test(str);
  }

  function isFileLike(item) {
    return item !== null &&
      typeof item === 'object' &&
      typeof item.name === 'string' &&
      typeof item.size === 'number' &&
      typeof item.type === 'string' &&
      typeof item.arrayBuffer === 'function';
  }

  function toBytes(buffer) {
    try {
      return new Uint8Array(buffer);
    } catch (e) {
      return null;
    }
  }

  function toHex(buffer) {
    var bytes = toBytes(buffer);
    if (!bytes) return null;
    var out = '';
    for (var i = 0; i < bytes.length; i++) {
      var h = bytes[i].toString(16);
      out += h.length === 1 ? '0' + h : h;
    }
    return out;
  }

  function getSubtle() {
    var c = global && global.crypto;
    var subtle = c && c.subtle;
    if (!subtle || typeof subtle.digest !== 'function') {
      fail('当前环境不支持安全摘要计算（WebCrypto 不可用），无法校验文件');
    }
    return subtle;
  }

  async function inspect(input, options) {
    var opts = options && typeof options === 'object' ? options : {};
    var maxFiles = opts.maxFiles;
    var maxBytes = opts.maxBytes;

    if (maxFiles === undefined) maxFiles = MAX_FILES_LIMIT;
    if (maxBytes === undefined) maxBytes = MAX_BYTES_LIMIT;

    if (!isSafeInt(maxFiles) || maxFiles < 1 || maxFiles > MAX_FILES_LIMIT) {
      fail('参数 maxFiles 无效');
    }
    if (!isSafeInt(maxBytes) || maxBytes < 1 || maxBytes > MAX_BYTES_LIMIT) {
      fail('参数 maxBytes 无效');
    }

    var list;
    try {
      if (input === null || input === undefined) fail();
      if (typeof input.length === 'number' && typeof input !== 'string') {
        list = Array.from(input);
      } else {
        fail();
      }
    } catch (e) {
      if (e instanceof Error && e.message) throw e;
      fail('文件列表格式无效');
    }

    if (!Array.isArray(list)) fail('文件列表格式无效');
    if (list.length > maxFiles) {
      fail('文件数量超过上限');
    }

    var seen = new Set();
    var meta = [];

    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      if (!isFileLike(item)) fail('存在无效的文件项');

      var name = item.name;
      var size = item.size;
      var type = item.type;

      if (typeof name !== 'string' || name.length === 0) fail('文件名为空或无效');
      if (/[\/\\]/.test(name)) fail('文件名包含非法路径字符');
      if (hasControlChar(name)) fail('文件名包含控制字符');

      // Filename only (no path); UTF-16 code units capped at 255.
      if (name.length > 255) fail('文件名过长');

      if (!isSafeInt(size) || size < 0 || size > maxBytes) fail('文件大小无效或超过上限');
      if (typeof type !== 'string' || type.length > 100 || hasControlChar(type)) fail('文件类型字符串无效');

      meta.push({ name: name, size: size, type: type });
    }

    var subtle = getSubtle();
    var results = [];

    for (var j = 0; j < meta.length; j++) {
      var m = meta[j];
      var bytes;
      try {
        var buffer = await list[j].arrayBuffer();
        bytes = toBytes(buffer);
      } catch (e) {
        fail('无法读取文件内容');
      }
      if (!bytes) fail('无法读取文件内容');
      if (bytes.length !== m.size) fail('文件大小与读取内容不一致');

      var digestBuf;
      try {
        digestBuf = await subtle.digest('SHA-256', bytes);
      } catch (e) {
        fail('文件摘要计算失败');
      }

      var hex = toHex(digestBuf);
      if (!hex || !/^[0-9a-f]{64}$/.test(hex)) fail('文件摘要计算失败');

      var dupKey = m.name + '\u0000' + hex;
      if (seen.has(dupKey)) fail('存在重复文件');
      seen.add(dupKey);

      results.push({
        name: m.name,
        size: m.size,
        sha256: hex,
        mediaType: m.type
      });
    }

    return results;
  }

  if (typeof module === 'object' && module.exports) module.exports = { inspect };
  else global.FieldFiles = { inspect };
})(typeof window !== 'undefined' ? window : globalThis);
