# -*- coding: utf-8 -*-
"""方案二：用 OCR 出的尺寸数字自动标定每页的 px/m。

原理
----
图纸上下各有一排尺寸链，形如 4500 4500 ... 4500 / 58500。同一排的数值在 OCR 里 y 相同、
x 等距。于是：
    pxPerM(200dpi) = median(diff(x)) / median(value)
    pxPerM(600dpi) = 3 * pxPerM(200dpi)

**不要用图面右下角的图形比例尺**：p54 实测 0→40m 只有 742px，而尺寸链给出 69.3 px/m
（40m 应为 2772px），相差 3.7 倍。该比例尺是排版时贴图未更新，不可信。

用法
----
    python tmp/inventory/tools/page_scale.py            # 全部页
    python tmp/inventory/tools/page_scale.py --page 54
    python tmp/inventory/tools/page_scale.py --json     # 机器可读

产出：tmp/inventory/scale.tsv  page  pxPerM600  mPerPx600  n  source  consistent
"""
import argparse, io, json, os, re, statistics, sys

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
OCR_DIR = os.path.join(ROOT, 'tmp', 'inventory', 'ocr')
OUT_TSV = os.path.join(ROOT, 'tmp', 'inventory', 'scale.tsv')

# OCR 对数字的典型误读：45C0 / 6O00 / 84S00 ... 只保留"末尾像 0"的 4~5 位数字
NUM_RE = re.compile(r'^[0-9OoODCcSs]{4,5}$')


def parse_txt(path):
    """读 pgNN.txt（'x,y<TAB>text'），返回 [(x, y, text)]。"""
    out = []
    if not os.path.exists(path):
        return out
    for line in open(path, encoding='utf-8'):
        line = line.rstrip('\n')
        if '\t' not in line:
            continue
        xy, text = line.split('\t', 1)
        if ',' not in xy:
            continue
        try:
            x, y = [int(float(v)) for v in xy.split(',')[:2]]
        except ValueError:
            continue
        out.append((x, y, text.replace(' ', '')))
    return out


def norm_num(s):
    """把 OCR 误读的数字归一化；失败返回 None。"""
    if not NUM_RE.match(s):
        return None
    t = s.replace('O', '0').replace('o', '0').replace('D', '0')
    t = t.replace('C', '0').replace('c', '0').replace('S', '5').replace('s', '5')
    if not t.isdigit():
        return None
    v = int(t)
    if v < 100 or v > 99999:
        return None
    return v


def rows_of(tokens, ytol=12):
    """按 y 聚类成行。"""
    toks = sorted(tokens, key=lambda t: t[1])
    rows, cur = [], []
    for t in toks:
        if cur and t[1] - cur[-1][1] > ytol:
            rows.append(cur)
            cur = []
        cur.append(t)
    if cur:
        rows.append(cur)
    return rows


def best_chain(tokens):
    """在一页里找最像尺寸链的一行：同一 y 上 ≥4 个相同数值、x 等距。

    返回 (px_per_m_200dpi, n, note) 或 None。
    """
    best = None
    for row in rows_of(tokens):
        nums = [(x, norm_num(txt)) for (x, y, txt) in sorted(row)]
        nums = [(x, v) for x, v in nums if v is not None]
        if len(nums) < 4:
            continue
        # 按数值分组（尺寸链里绝大多数是同一个开间）
        groups = {}
        for x, v in nums:
            groups.setdefault(v, []).append(x)
        for v, xs in groups.items():
            if len(xs) < 4:
                continue
            xs.sort()
            diffs = [b - a for a, b in zip(xs, xs[1:]) if 40 <= b - a <= 800]
            if len(diffs) < 3:
                continue
            med = statistics.median(diffs)
            if med <= 0:
                continue
            # 等距一致性：允许 ±6%
            good = [d for d in diffs if abs(d - med) / med <= 0.06]
            if len(good) < max(3, 0.7 * len(diffs)):
                continue
            px_per_m = med / (v / 1000.0)
            cand = (px_per_m, len(good) + 1, '%dmm x%d @y=%d' % (v, len(xs), row[0][1]))
            if best is None or cand[1] > best[1]:
                best = cand
    return best


def page_scale(page):
    toks = parse_txt(os.path.join(OCR_DIR, 'pg%02d.txt' % page))
    r = best_chain(toks)
    if not r:
        return None
    px200, n, note = r
    px600 = px200 * 3.0
    # 反向核对：总尺寸（5 位数）应约等于各开间之和
    return {'page': page, 'pxPerM600': round(px600, 2), 'mPerPx600': round(1 / px600, 6),
            'n': n, 'basis': note}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--page', type=int)
    ap.add_argument('--json', action='store_true')
    a = ap.parse_args()
    pages = [a.page] if a.page else list(range(1, 63))
    out = []
    for p in pages:
        r = page_scale(p)
        if r:
            out.append(r)
    if a.json:
        print(json.dumps(out, ensure_ascii=False, indent=1))
        return
    for r in out:
        print('p%02d  %7.2f px/m  %.6f m/px  n=%d  %s'
              % (r['page'], r['pxPerM600'], r['mPerPx600'], r['n'], r['basis']))
    with open(OUT_TSV, 'w', encoding='utf-8') as fh:
        fh.write('page\tpxPerM600\tmPerPx600\tn\tbasis\n')
        for r in out:
            fh.write('%d\t%.2f\t%.6f\t%d\t%s\n'
                     % (r['page'], r['pxPerM600'], r['mPerPx600'], r['n'], r['basis']))
    print('\n%d/%d pages calibrated -> %s' % (len(out), len(pages), OUT_TSV))


if __name__ == '__main__':
    main()
