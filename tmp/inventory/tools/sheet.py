# -*- coding: utf-8 -*-
"""方案二单页房间提取 v2：墙线切分（替代 v1 的"蓝色连通域=房间"）。

v1 的错误假设
-------------
蓝色是**整层地面填色**，教室之间只隔窗带/墙带，走廊与门厅连通成一个大连通域。
`connectedComponents(blue)` 只能抠出厕所、电梯、楼梯等被墙完全围住的小间（p54 只出 4 个），
教室全部丢失。

v2 思路
-------
1. **墨线** = gray<150。墙线是长直线，窗带是"黑白相间短线"，家具/文字是零碎块。
2. 分别做**长横向闭运算**（补窗带横向断点）和**长纵向闭运算**，合并成"墙带"。
   这样做是因为窗带在墙上开一排小口，横墙闭运算能补上；竖墙同理。
3. **房间候选** = 蓝色 − 墙带，再做小闭运算补门洞造成的口子。
4. 连通域 → 外轮廓 → 直角吸附 → 面积过滤。
5. 输出每个候选的 bbox/area/长宽比/是否接触外墙，供人工或 LLM 分类。

用法
----
    python tmp/inventory/tools/sheet.py --page 54
    python tmp/inventory/tools/sheet.py --page 54 --debug     # 额外出墙带/候选掩膜
    python tmp/inventory/tools/sheet.py --page 54 --nocache   # 用已有 page.png，不重渲

产出（tmp/scheme2_svg/pNN/ 下）
    page.png          600dpi 全页（已存在则复用）
    walls.png         墙带掩膜（调试用）
    rooms_v2.json     房间候选（未命名、未分类）
    overlay_v2.png    编号叠加图
"""
import argparse, json, os, sys, io
import numpy as np
import cv2

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
PDF = os.path.join(ROOT, 'docs', '曹杨第二中学改扩建工程建筑设计方案二.pdf')
OUT_ROOT = os.path.join(ROOT, 'tmp', 'scheme2_svg')


def read_img(path):
    return cv2.imdecode(np.fromfile(path, np.uint8), cv2.IMREAD_COLOR)


def write_img(path, img):
    ok, buf = cv2.imencode(os.path.splitext(path)[1], img)
    if not ok:
        raise RuntimeError('imencode failed: ' + path)
    buf.tofile(path)


def render(page, dpi):
    import fitz
    doc = fitz.open(PDF)
    pix = doc[page - 1].get_pixmap(dpi=dpi)
    arr = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
    arr = cv2.cvtColor(arr, cv2.COLOR_RGBA2BGR if pix.n == 4 else cv2.COLOR_RGB2BGR)
    return arr


FILL_MODES = {
    # 楼板/房间填色。p54 等楼层平面是浅蓝(H≈102,S≈124)；p16 车库是橙黄(H≈21,S≈94)。
    'blue': lambda h, s, v: (s > 60) & (v > 90) & (v < 250) & (h >= 90) & (h <= 115),
    'warm': lambda h, s, v: (s > 60) & (s < 200) & (v > 90) & (h >= 10) & (h <= 35),
    'any':  lambda h, s, v: (s > 55) & (s < 210) & (v > 90),
}


def fill_mask(img, mode='any'):
    """房间/楼板填色掩膜（通用彩色填充）。

    v1 只认浅蓝，结果 p16 车库（橙黄填充）一个房间都抠不出来。
    彩色图纸的填充是唯一的"面"信息，色相随图不同，所以按饱和度筛 + 可选色相档。
    """
    h, s, v = cv2.split(cv2.cvtColor(img, cv2.COLOR_BGR2HSV))
    h, s, v = h.astype(int), s.astype(int), v.astype(int)
    m = FILL_MODES[mode](h, s, v).astype(np.uint8)
    return cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))


def blue_mask(img):
    """向后兼容别名（默认只取蓝）。"""
    return fill_mask(img, 'blue')


def wall_mask(img, line_len=45, close_len=80, dilate=3, ink_thr=150):
    """墙带：先留长直线，再沿方向补断口。三步走（p54 调参实证）

    1. **开运算留长线**（line_len=90）：墨线里墙/窗带是长直线，文字与家具是短块，
       开运算后只留 ≥90px 的横/竖直线段。文字"教室(1)"的笔画最长不过 40px，被清掉。
    2. **沿方向闭运算**（close_len=160）：墙线在窗带、门洞处断开，同方向的闭运算把
       ≤160px 的断口补上。这一步做得很"凶"：**门洞必须补死**，否则蓝色地面会从门
       洞漏过去，整层连成一块（这就是 v1/v2 首版失败的原因——门洞是真实缺口，不是噪声）。
    3. **膨胀 7px**：补运算后的线只有 1~2px 宽，膨胀让它的厚度接近真实墙线，
       免得蓝色在墙缝里连通。

    不用"对原始墨线直接闭运算"：那样会把文字、门弧和墙连成一片（p54 实测整栋糊死）。
    """
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    ink = (gray < ink_thr).astype(np.uint8)
    h = cv2.morphologyEx(ink, cv2.MORPH_OPEN, np.ones((1, line_len), np.uint8))
    v = cv2.morphologyEx(ink, cv2.MORPH_OPEN, np.ones((line_len, 1), np.uint8))
    lines = cv2.bitwise_or(h, v)
    h2 = cv2.morphologyEx(lines, cv2.MORPH_CLOSE, np.ones((1, close_len), np.uint8))
    v2 = cv2.morphologyEx(lines, cv2.MORPH_CLOSE, np.ones((close_len, 1), np.uint8))
    wall = cv2.bitwise_or(h2, v2)
    if dilate > 1:
        wall = cv2.dilate(wall, np.ones((dilate, dilate), np.uint8))
    return wall


def snap_rect(pts, tol=10):
    pts = [list(map(float, p)) for p in pts]
    n = len(pts)
    for _ in range(3):
        for i in range(n):
            j = (i + 1) % n
            if j == i:
                continue
            dx, dy = pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]
            if abs(dx) < tol and abs(dy) > tol:
                mx = (pts[i][0] + pts[j][0]) / 2
                pts[i][0] = pts[j][0] = mx
            elif abs(dy) < tol and abs(dx) > tol:
                my = (pts[i][1] + pts[j][1]) / 2
                pts[i][1] = pts[j][1] = my
    return pts


def extract(img, line_len=45, close_len=80, dilate=3, min_area=1000, fill='auto'):
    if fill == 'auto':
        # 自动择档：取面积最大的填色档（楼层平面蓝、车库黄，二者不会同时大量出现）
        fill = max(FILL_MODES, key=lambda k: int(fill_mask(img, k).sum()))
    bm = fill_mask(img, fill)
    wm = wall_mask(img, line_len, close_len, dilate)
    seed = (bm & (1 - wm)).astype(np.uint8)
    seed = cv2.morphologyEx(seed, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    n, lab, stats, cent = cv2.connectedComponentsWithStats(seed, 4)
    rooms = []
    for i in range(1, n):
        x, y, w, h, a = stats[i]
        if a < min_area:
            continue
        comp = ((lab == i).astype(np.uint8)) * 255
        cnts, _ = cv2.findContours(comp, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        if not cnts:
            continue
        c = max(cnts, key=cv2.contourArea)
        ap = cv2.approxPolyDP(c, 2.0, True)
        pts = snap_rect(ap.reshape(-1, 2).astype(float))
        area = abs(cv2.contourArea(np.array(pts, np.float32)))
        if area < min_area:
            continue
        rooms.append({
            'autoId': 0,
            'polygon': [[round(p[0], 1), round(p[1], 1)] for p in pts],
            'bbox': [int(v) for v in (x, y, w, h)],
            'areaPx': round(area, 1),
            'fillPx': int(a),
            'solidity': round(float(a) / max(area, 1), 3),
            'aspect': round(max(w, h) / max(min(w, h), 1), 2),
            'centroid': [round(cent[i][0], 1), round(cent[i][1], 1)],
        })
    rooms.sort(key=lambda r: (round(r['centroid'][1] / 80), r['centroid'][0]))
    for k, r in enumerate(rooms):
        r['autoId'] = k + 1
    return rooms, bm, wm, seed


def draw_overlay(img, rooms):
    ov = img.copy()
    for r in rooms:
        pts = np.array(r['polygon'], np.int32)
        cv2.polylines(ov, [pts], True, (0, 0, 255), 3)
        cx, cy = int(r['centroid'][0]), int(r['centroid'][1])
        cv2.putText(ov, str(r['autoId']), (cx - 20, cy + 10),
                    cv2.FONT_HERSHEY_SIMPLEX, 1.6, (0, 0, 255), 4)
    return ov


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--page', type=int, required=True)
    ap.add_argument('--dpi', type=int, default=300)
    ap.add_argument('--line-len', type=int, default=45)
    ap.add_argument('--close-len', type=int, default=80)
    ap.add_argument('--dilate', type=int, default=3)
    ap.add_argument('--min-area', type=int, default=1000)
    ap.add_argument('--fill', default='auto', choices=['auto'] + list(FILL_MODES))
    ap.add_argument('--force', action='store_true')
    ap.add_argument('--debug', action='store_true')
    a = ap.parse_args()

    outdir = os.path.join(OUT_ROOT, 'p%02d' % a.page)
    os.makedirs(outdir, exist_ok=True)
    page_png = os.path.join(outdir, 'page.png')
    if a.force or not os.path.exists(page_png):
        img = render(a.page, a.dpi)
        write_img(page_png, img)
        print('rendered', img.shape)
    else:
        img = read_img(page_png)

    rooms, bm, wm, seed = extract(img, a.line_len, a.close_len, a.dilate, a.min_area, a.fill)
    json.dump({'page': a.page, 'dpi': a.dpi, 'params': {k: v for k, v in vars(a).items()}, 'rooms': rooms},
              open(os.path.join(outdir, 'rooms_v2.json'), 'w', encoding='utf-8'),
              ensure_ascii=False, indent=1)
    write_img(os.path.join(outdir, 'overlay_v2.png'), draw_overlay(img, rooms))
    if a.debug:
        write_img(os.path.join(outdir, 'walls.png'), wm * 255)
        write_img(os.path.join(outdir, 'seed.png'), seed * 255)
    print('p%02d rooms=%d' % (a.page, len(rooms)))
    for r in rooms:
        print('  %2d  area=%8.0f  aspect=%5.2f  solidity=%.2f  bbox=%s'
              % (r['autoId'], r['areaPx'], r['aspect'], r['solidity'], r['bbox']))


if __name__ == '__main__':
    main()
