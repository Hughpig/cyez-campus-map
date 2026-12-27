'use strict';
// Optional offline companion to handoff.html. Uses the same local catalog and checks.
const fs = require('node:fs/promises');
const path = require('node:path');
const runtime = path.resolve(__dirname, '../campus/tmp/scheme2_review/navigation_focus_review');
const {prepare, check, markdown, MAX_FILES} = require(path.join(runtime, 'field_handoff.js'));
const {MAX_BYTES} = require(path.join(runtime, 'field_schema.js'));
const help = [
  '校园现场原件核对 · 第 55 版', '',
  'node tools/verify_field_evidence.cjs --records 记录.json --files 原件目录 --out 新报告目录', '',
  '读取本地记录和原件，生成 handoff.md 和 handoff.json。原件目录内的链接会被跳过并提示。',
  '报告目录的上级必须已存在，报告目录须在原件目录之外且尚未创建。',
  '退出码 0 表示已登记的原件齐全，2 表示需要复查或仅有文字，1 表示操作失败。',
  '核对结果不代表对楼层布局或通行情况的确认。'
].join('\n');

function argumentsFor(argv) {
  const args = new Map();
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i], value = argv[i+1];
    if (!['--records','--files','--out'].includes(key) || args.has(key) || !value || value.startsWith('--')) {
      throw new Error('参数有误，请用 --help 查看说明。');
    }
    args.set(key, path.resolve(value));
  }
  if (args.size !== 3) throw new Error('参数不全，请用 --help 查看说明。');
  return {records:args.get('--records'), root:args.get('--files'), out:args.get('--out')};
}

function inside(dir, name) {
  const rel = path.relative(dir, name);
  return !path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..'+path.sep);
}

async function plainDirectory(dir) {
  let here = path.parse(dir).root;
  for (const part of dir.slice(here.length).split(path.sep).filter(Boolean)) {
    here = path.join(here,part);
    const stat = await fs.lstat(here);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('请选择普通目录，路径中不得包含链接或目录联接。');
  }
}

async function checkOutput(root, out) {
  const parent = path.dirname(out);
  await plainDirectory(parent);
  const realOut = path.join(await fs.realpath(parent),path.basename(out));
  if (inside(root,out) || inside(await fs.realpath(root),realOut)) {
    throw new Error('报告目录不能位于原件目录内。');
  }
  try { await fs.lstat(out); }
  catch (err) { if (err.code === 'ENOENT') return; throw err; }
  throw new Error('报告目录已经存在，请指定一个新目录。');
}

// Limit every read to the original size and detect changes while a file is open.
async function readStable(filename, before) {
  const assertSame = stat => {
    if (!stat.isFile() || stat.isSymbolicLink() ||
        ['size','mtimeMs','ctimeMs','ino','dev'].some(k => stat[k] !== before[k])) {
      throw new Error('文件在核对中发生变化，请重新选择。');
    }
  };
  await plainDirectory(path.dirname(filename));
  assertSame(await fs.lstat(filename));
  const handle = await fs.open(filename,'r');
  try {
    assertSame(await handle.stat());
    const bytes = new Uint8Array(before.size);
    let offset = 0;
    while (offset < bytes.length) {
      const {bytesRead} = await handle.read(bytes,offset,bytes.length-offset,offset);
      if (!bytesRead) throw new Error('文件未读完，请重新核对。');
      offset += bytesRead;
    }
    assertSame(await handle.stat());
    assertSame(await fs.lstat(filename));
    return bytes.buffer;
  } finally { await handle.close(); }
}

async function scan(root) {
  const originals = [], issues = [], todo = [root];
  let entries = 0;
  while (todo.length) {
    const dir = todo.pop();
    await plainDirectory(dir);
    for await (const entry of await fs.opendir(dir)) {
      if (++entries > MAX_FILES) throw new Error('目录中超过 10,000 个条目，请分批核对。');
      const filename = path.join(dir,entry.name);
      const rel = path.relative(root,filename).split(path.sep).join('/');
      let stat;
      try { stat = await fs.lstat(filename); }
      catch { issues.push({path:rel,reason:'无法读取文件信息'}); continue; }
      if (stat.isSymbolicLink() || !(stat.isFile() || stat.isDirectory())) {
        issues.push({path:rel,reason:'已跳过链接或特殊文件'});
      } else if (stat.isDirectory()) {
        todo.push(filename);
      } else {
        originals.push({name:entry.name, webkitRelativePath:rel, size:stat.size, type:'',
          arrayBuffer:() => readStable(filename,stat)});
      }
    }
  }
  return {originals,issues};
}

async function main(argv) {
  if (argv.length === 1 && ['--help','-h'].includes(argv[0])) { console.log(help); return 0; }
  const {records,root,out} = argumentsFor(argv);
  await plainDirectory(root);
  await checkOutput(root,out);
  await plainDirectory(path.dirname(records));
  const stat = await fs.lstat(records);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size > MAX_BYTES) throw new Error('请选择不超过 2 MiB 的普通记录文件。');
  const raw = (await fs.readFile(path.join(runtime, 'field_data.js'),'utf8')).trim();
  const prefix = 'window.FieldEvidenceData=';
  if (!raw.startsWith(prefix) || !raw.endsWith(';')) throw new Error('本地地图目录格式有误。');
  const data = JSON.parse(raw.slice(prefix.length,-1));
  const input = await prepare(await readStable(records,stat),data);
  const {originals,issues} = await scan(root);
  const report = await check(input,originals,{issues});
  const reports = {json:path.join(out,'handoff.json'),markdown:path.join(out,'handoff.md')};
  const body = markdown(report);
  await checkOutput(root,out);
  await fs.mkdir(out);
  await fs.writeFile(reports.json,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  await fs.writeFile(reports.markdown,body,{flag:'wx'});
  console.log(JSON.stringify({status:report.status,summary:report.summary,reports},null,2));
  return report.status==='ready' ? 0 : 2;
}
if (require.main === module) main(process.argv.slice(2)).then(code => { process.exitCode=code; })
  .catch(err => { console.error('核对未完成。'+err.message); process.exitCode=1; });
module.exports = {main};
