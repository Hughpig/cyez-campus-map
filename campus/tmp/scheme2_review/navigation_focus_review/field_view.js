(function (root) {
'use strict';
var DATASETS = [
{ value: 'legacy', label: '校园与原站资料' },
{ value: 'scheme2', label: '历史方案二' }
];
var CATEGORIES = [
{ value: '', label: '（请选择）' },
{ value: 'name', label: '名称' },
{ value: 'boundary', label: '边界' },
{ value: 'opening', label: '门口' },
{ value: 'connection', label: '连接' },
{ value: 'other', label: '其他' }
];
var FLOOR_ALL = '整层/总图';
function el(doc, tag, props) {
var node = doc.createElement(tag);
var key;
if (props) {
for (key in props) {
if (!Object.prototype.hasOwnProperty.call(props, key)) continue;
var v = props[key];
if (v == null) continue;
if (key === 'text') node.textContent = String(v);
else if (key === 'className') node.className = String(v);
else if (key === 'value') node.value = String(v);
else if (key.indexOf('on') === 0 && typeof v === 'function') node.addEventListener(key.slice(2), v);
else node.setAttribute(key, String(v));
}
}
for (var i = 3; i < arguments.length; i++) {
var c = arguments[i];
if (c == null) continue;
if (Array.isArray(c)) { for (var j = 0; j < c.length; j++) if (c[j] != null) node.appendChild(c[j]); }
else if (typeof c === 'string') node.appendChild(doc.createTextNode(c));
else node.appendChild(c);
}
return node;
}
function option(doc, value, label) {
return el(doc, 'option', { value: value, text: label });
}
function fillSelect(sel, items, placeholder, currentValue) {
var doc = sel.ownerDocument;
sel.textContent = '';
sel.appendChild(option(doc, '', placeholder));
var i;
for (i = 0; i < items.length; i++) sel.appendChild(option(doc, items[i].value, items[i].label));
var found = false;
for (i = 0; i < sel.options.length; i++) if (sel.options[i].value === currentValue) found = true;
sel.value = found ? currentValue : '';
}
function mount(opts) {
opts = opts || {};
var doc = opts.doc;
var container = opts.container;
var catalog = Array.isArray(opts.catalog) ? opts.catalog : [];
var cb = {
target: opts.onTargetChange, add: opts.onAdd, export: opts.onExport,
preview: opts.onImportPreview, apply: opts.onImportApply,
cancel: opts.onImportCancel, files: opts.onFiles, remove: opts.onRemove
};
function call(name, arg) { if (typeof cb[name] === 'function') cb[name](arg); }
function entriesFor(dataset, buildingId) {
var out = [];
for (var i = 0; i < catalog.length; i++) {
var e = catalog[i];
if (!e || e.dataset !== dataset) continue;
if (buildingId != null && e.buildingId !== buildingId) continue;
out.push(e);
}
return out;
}
function buildingList(dataset) {
var out = [];
var seen = Object.create(null);
var list = entriesFor(dataset);
for (var i = 0; i < list.length; i++) {
var id = list[i].buildingId;
if (seen[id]) continue;
seen[id] = true;
out.push({ value: id, label: String(list[i].buildingName || id) });
}
return out;
}
function floorList(dataset, buildingId) {
var out = [];
var list = buildingId == null ? [] : entriesFor(dataset, buildingId);
for (var i = 0; i < list.length; i++) {
out.push({ value: list[i].floorKey, label: String(list[i].floorName || list[i].floorKey) });
}
return out;
}
function spaceList(dataset, buildingId, floorKey) {
var out = [];
var list = (buildingId == null || floorKey == null) ? [] : entriesFor(dataset, buildingId);
for (var i = 0; i < list.length; i++) {
if (list[i].floorKey !== floorKey) continue;
var spaces = Array.isArray(list[i].spaces) ? list[i].spaces : [];
for (var j = 0; j < spaces.length; j++) {
out.push({ value: spaces[j].id, label: String(spaces[j].name || spaces[j].id) });
}
}
return out;
}
function resolveEntry(target) {
for (var i = 0; i < catalog.length; i++) {
var e = catalog[i];
if (e.dataset === target.dataset && e.buildingId === target.buildingId && e.floorKey === target.floorKey) return e;
}
return null;
}
function spaceNameOf(e, spaceId) {
if (spaceId == null) return FLOOR_ALL;
var spaces = (e && Array.isArray(e.spaces)) ? e.spaces : [];
for (var i = 0; i < spaces.length; i++) if (spaces[i].id === spaceId) return String(spaces[i].name || spaces[i].id);
return FLOOR_ALL;
}
function currentTarget() {
return {
dataset: fDataset.value || null,
buildingId: fBuilding.value || null,
floorKey: fFloor.value || null,
spaceId: fSpace.value ? fSpace.value : null
};
}
function hasExactKeys(obj, keys) {
if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
var own = [];
for (var k in obj) {
if (!Object.prototype.hasOwnProperty.call(obj, k)) continue;
if (keys.indexOf(k) < 0) return false;
if (obj[k] === undefined || (obj[k] === null && k !== 'spaceId')) return false;
own.push(k);
}
if (own.length !== keys.length) return false;
for (var i = 0; i < keys.length; i++) if (own.indexOf(keys[i]) < 0) return false;
return true;
}
function datasetLabel(value) {
for (var i = 0; i < DATASETS.length; i++) if (DATASETS[i].value === value) return DATASETS[i].label;
return '';
}
/* ---- elements ---- */
var root = el(doc, 'div', { className: 'field-view' });
var hint = el(doc, 'div', {
className: 'field-hint',
text: '关闭或刷新页面前，请导出记录。JSON 只保存附件信息，请另存照片和图纸原件。'
});
var title = el(doc, 'h3', { text: '现场证据记录' });
var form = el(doc, 'form', { className: 'field-form', novalidate: 'novalidate' });
function labeled(id, labelText, control, required) {
var lab = el(doc, 'label', { 'for': id, text: labelText + (required ? '（必填）' : '') });
return el(doc, 'div', { className: 'field-row' }, lab, control);
}
var fDataset = el(doc, 'select', { id: 'fieldDataset' });
fDataset.appendChild(option(doc, '', '（请选择）'));
for (var d = 0; d < DATASETS.length; d++) fDataset.appendChild(option(doc, DATASETS[d].value, DATASETS[d].label));
var fBuilding = el(doc, 'select', { id: 'fieldBuilding' });
var fFloor = el(doc, 'select', { id: 'fieldFloor' });
var fSpace = el(doc, 'select', { id: 'fieldSpace' });
var fCategory = el(doc, 'select', { id: 'fieldCategory' });
for (var c = 0; c < CATEGORIES.length; c++) fCategory.appendChild(option(doc, CATEGORIES[c].value, CATEGORIES[c].label));
var fDate = el(doc, 'input', { id: 'fieldDate', type: 'date' });
var fObservation = el(doc, 'textarea', { id: 'fieldObservation', maxlength: '4000', required: 'required', rows: '4' });
var fProposal = el(doc, 'textarea', { id: 'fieldProposal', maxlength: '4000', rows: '3' });
var fFiles = el(doc, 'input', { id: 'fieldFiles', type: 'file', multiple: 'multiple' });
var bAdd = el(doc, 'button', { id: 'fieldAdd', type: 'button', text: '保存到本次记录' });
var bExport = el(doc, 'button', { id: 'fieldExport', type: 'button', text: '导出记录JSON' });
var attachmentsList = el(doc, 'ul', { id: 'fieldAttachments', className: 'field-attachments' });
var recordsList = el(doc, 'ol', { id: 'fieldRecords', className: 'field-records' });
var fImport = el(doc, 'input', { id: 'fieldImport', type: 'file', accept: '.json,application/json' });
var bPreview = el(doc, 'button', { id: 'fieldPreview', type: 'button', text: '预览导入' });
var bApply = el(doc, 'button', { id: 'fieldApply', type: 'button', text: '确认合并', disabled: 'disabled' });
var bCancel = el(doc, 'button', { id: 'fieldCancel', type: 'button', text: '取消预览', disabled: 'disabled' });
var importSummary = el(doc, 'div', { className: 'field-import-summary' });
var importConflicts = el(doc, 'ul', { className: 'field-import-conflicts' });
var statusEl = el(doc, 'div', { id: 'fieldStatus', role: 'status', 'aria-live': 'polite', className: 'field-status' });
var importSection = el(doc, 'fieldset', { className: 'field-import' },
el(doc, 'legend', { text: '导入合并（仅预览，不自动修改地图）' }),
el(doc, 'div', { className: 'field-row' }, el(doc, 'label', { 'for': 'fieldImport', text: '导入预览文件' }), fImport),
el(doc, 'div', { className: 'field-actions' }, bPreview, bApply, bCancel),
importSummary, importConflicts);
form.appendChild(labeled('fieldDataset', '数据集', fDataset, true));
form.appendChild(labeled('fieldBuilding', '建筑', fBuilding));
form.appendChild(labeled('fieldFloor', '楼层', fFloor));
form.appendChild(labeled('fieldSpace', '空间', fSpace));
form.appendChild(labeled('fieldCategory', '类别', fCategory, true));
form.appendChild(labeled('fieldDate', '观察日期', fDate));
form.appendChild(labeled('fieldObservation', '现场观察', fObservation, true));
form.appendChild(labeled('fieldProposal', '建议修改（可留空）', fProposal));
form.appendChild(labeled('fieldFiles', '附件', fFiles));
form.appendChild(el(doc, 'div', { className: 'field-actions' }, bAdd, bExport));
form.appendChild(el(doc, 'div', { className: 'field-block' }, el(doc, 'div', { text: '已选附件：' }), attachmentsList));
root.appendChild(hint);
root.appendChild(title);
root.appendChild(form);
root.appendChild(el(doc, 'h3', { text: '本次记录' }));
root.appendChild(recordsList);
root.appendChild(importSection);
root.appendChild(statusEl);
container.appendChild(root);
/* ---- state ---- */
var busy = false;
var plan = null;
function refreshApplyCancel() {
var conflicts = plan && Array.isArray(plan.conflicts) ? plan.conflicts.length : 0;
bApply.disabled = busy || !plan || conflicts > 0;
bCancel.disabled = !plan && !busy;
}
function refreshDownstream(notify) {
var ds = fDataset.value || null;
var bld = fBuilding.value || null;
fillSelect(fBuilding, buildingList(ds), '（请选择建筑）', bld);
bld = fBuilding.value || null;
fillSelect(fFloor, floorList(ds, bld), '（请选择楼层）', fFloor.value);
var flr = fFloor.value || null;
fillSelect(fSpace, spaceList(ds, bld, flr), FLOOR_ALL, fSpace.value);
if (notify) call('target', currentTarget());
}
fDataset.addEventListener('change', function () {
fBuilding.textContent = '';
fFloor.textContent = '';
fSpace.textContent = '';
refreshDownstream(true);
});
fBuilding.addEventListener('change', function () {
fFloor.textContent = '';
fSpace.textContent = '';
refreshDownstream(true);
});
fFloor.addEventListener('change', function () {
fSpace.textContent = '';
refreshDownstream(true);
});
fSpace.addEventListener('change', function () { call('target', currentTarget()); });
fFiles.addEventListener('change', function () {
call('files', Array.prototype.slice.call(fFiles.files || []));
});
function doAdd() {
if (busy) return;
call('add', readForm());
}
bAdd.addEventListener('click', doAdd);
bExport.addEventListener('click', function () { call('export'); });
form.addEventListener('submit', function (ev) {
if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
doAdd();
});
fImport.addEventListener('change', function () {
call('cancel');
});
bPreview.addEventListener('click', function () {
call('preview', fImport.files && fImport.files.length ? fImport.files[0] : null);
});
bApply.addEventListener('click', function () { call('apply'); });
bCancel.addEventListener('click', function () { call('cancel'); });
/* ---- API ---- */
function validTarget(t) {
if (!hasExactKeys(t, ['dataset', 'buildingId', 'floorKey', 'spaceId'])) return false;
if (typeof t.dataset !== 'string' || typeof t.buildingId !== 'string' || typeof t.floorKey !== 'string') return false;
var entry = resolveEntry(t);
if (!entry) return false;
if (t.spaceId == null) return true;
if (typeof t.spaceId !== 'string') return false;
var spaces = Array.isArray(entry.spaces) ? entry.spaces : [];
for (var i = 0; i < spaces.length; i++) if (spaces[i].id === t.spaceId) return true;
return false;
}
function setTarget(target) {
var t = (target && typeof target === 'object') ? target : null;
if (!t || !validTarget(t)) {
for (var i = 0; i < catalog.length; i++) {
if (catalog[i] && catalog[i].dataset === 'legacy') {
t = { dataset: 'legacy', buildingId: catalog[i].buildingId, floorKey: catalog[i].floorKey, spaceId: null };
break;
}
}
}
if (!t || resolveEntry(t) == null) return;
fDataset.value = t.dataset;
fillSelect(fBuilding, buildingList(t.dataset), '（请选择建筑）', t.buildingId);
fillSelect(fFloor, floorList(t.dataset, t.buildingId), '（请选择楼层）', t.floorKey);
fillSelect(fSpace, spaceList(t.dataset, t.buildingId, t.floorKey), FLOOR_ALL, t.spaceId == null ? '' : t.spaceId);
}
function readForm() {
return {
target: currentTarget(),
category: fCategory.value || null,
observedOn: fDate.value ? fDate.value : null,
observation: fObservation.value,
proposal: fProposal.value
};
}
function clearDraft() {
fObservation.value = '';
fProposal.value = '';
fDate.value = '';
if (fFiles.value !== undefined) fFiles.value = '';
setAttachments([]);
}
function renderRecords(records) {
recordsList.textContent = '';
var list = Array.isArray(records) ? records : [];
for (var i = 0; i < list.length; i++) {
var r = list[i] || {};
var t = r.target || {};
var entry = resolveEntry(t);
var loc = entry
? [datasetLabel(t.dataset), entry.buildingName, entry.floorName, spaceNameOf(entry, t.spaceId)].join(' / ')
: '（位置未找到）';
var cat = r.category;
for (var k = 0; k < CATEGORIES.length; k++) if (CATEGORIES[k].value === cat) cat = CATEGORIES[k].label;
var li = el(doc, 'li', { className: 'field-record' },
el(doc, 'div', { className: 'field-record-loc', 'data-dataset': String(t.dataset || ''), 'data-dataset-label': datasetLabel(t.dataset), 'data-floor-name': entry ? String(entry.floorName || entry.floorKey) : '', text: loc }),
el(doc, 'div', { className: 'field-record-cat', text: '类别：' + (cat || '') }),
el(doc, 'div', { text: r.observation || '' }));
if (r.observedOn) li.appendChild(el(doc, 'div', { text: '日期：' + r.observedOn }));
if (r.proposal) li.appendChild(el(doc, 'div', { text: '建议：' + r.proposal }));
var names = Array.isArray(r.attachments) ? r.attachments : [];
if (names.length) {
var ul = el(doc, 'ul', { className: 'field-record-files' });
for (var a = 0; a < names.length; a++) ul.appendChild(el(doc, 'li', { text: String(names[a] && names[a].name ? names[a].name : names[a]) }));
li.appendChild(ul);
}
var id = r.id != null ? String(r.id) : String(i);
var rem = el(doc, 'button', { type: 'button', text: '删除', 'data-remove-id': id });
rem.disabled = busy;
rem.addEventListener('click', function () {
var thisId = this.getAttribute('data-remove-id');
call('remove', thisId);
});
li.appendChild(rem);
recordsList.appendChild(li);
}
}
function setImport(nextPlan, message) {
plan = nextPlan || null;
importSummary.textContent = '';
importConflicts.textContent = '';
if (message) importSummary.appendChild(el(doc, 'div', { text: String(message) }));
if (plan) {
var added = Array.isArray(plan.added) ? plan.added : [];
var identical = Array.isArray(plan.identical) ? plan.identical : [];
var conflicts = Array.isArray(plan.conflicts) ? plan.conflicts : [];
importSummary.appendChild(el(doc, 'div', {
text: '新增：' + added.length + '　相同：' + identical.length + '　冲突：' + conflicts.length
}));
if (conflicts.length) {
importConflicts.appendChild(el(doc, 'li', { text: '冲突记录：' }));
for (var i = 0; i < conflicts.length; i++) importConflicts.appendChild(el(doc, 'li', { text: String(conflicts[i]) }));
}
}
refreshApplyCancel();
}
function setStatus(message, error, importing) {
var parent = importing ? importSection : form;
if (statusEl.parentNode !== parent) parent.appendChild(statusEl);
statusEl.textContent = message == null ? '' : String(message);
statusEl.className = 'field-status field-block' + (error ? ' error' : '');
}
function setAttachments(rows) {
attachmentsList.textContent = '';
var list = Array.isArray(rows) ? rows : [];
for (var i = 0; i < list.length; i++) {
var row = list[i] || {};
var sha = row.sha256 ? String(row.sha256).slice(0, 12) : '';
var size = row.size != null ? String(row.size) : '';
attachmentsList.appendChild(el(doc, 'li', {
className: 'field-attachment',
text: String(row.name || '') + (size ? '（' + size + ' 字节）' : '') + (sha ? ' 校验：' + sha : '')
}));
}
}
function setBusy(value) {
busy = !!value;
bAdd.disabled = busy;
fFiles.disabled = busy;
bExport.disabled = busy;
bPreview.disabled = busy;
var rems = recordsList.querySelectorAll ? recordsList.querySelectorAll('button[data-remove-id]') : [];
for (var i = 0; i < rems.length; i++) rems[i].disabled = busy;
refreshApplyCancel();
}
return {
readForm: readForm,
setTarget: setTarget,
clearDraft: clearDraft,
renderRecords: renderRecords,
setImport: setImport,
setStatus: setStatus,
setAttachments: setAttachments,
setBusy: setBusy,
element: root
};
}
root.FieldView = { mount: mount };
})(typeof window !== 'undefined' ? window : this);
