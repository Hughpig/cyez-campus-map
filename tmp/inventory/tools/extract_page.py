# -*- coding: utf-8 -*-
"""方案二 PDF 单页结构化提取工具。

用法:
    python tmp/inventory/tools/extract_page.py --page 54 --dpi 600
    python tmp/inventory/tools/extract_page.py --page 54 --dpi 600 --bbox 900,1400,6100,3800

产出 (tmp/scheme2_svg/pNN/ 下):
    page.png            该页渲染（缓存，已按 bbox 裁切）
    blue_mask.png       房间填色掩膜（蓝）
    line_mask.png       墨线掩膜（黑粗线=墙，含门洞弧）
    rooms_auto.json     自动房间多边形（未命名，按连通域）
    overlay.png         核验用叠加图（多边形描边 + 编号）

设计要点（踩过的坑见 tmp/方案二转录_进度.md §5）:
  * 中文路径必须 imdecode(np.fromfile(...))
  * 蓝色掩膜用 HSV + BGR 双条件，避开页面底部蓝渐变条
  * 连通域取外轮廓后用 approxPolyDP(eps=1.5) 简化，再做直角吸附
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
    ext = os.path.splitext(path)[1]
    ok, buf = cv2.imencode(ext, img)
    if not ok:
        raise RuntimeError('imencode failed for ' + path)
    buf.tofile(path)


def render(page, dpi):
    import fitz
    doc = fitz.open(PDF)
    pix = doc[page - 1].get_pixmap(dpi=dpi)
    arr = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
    if pix.n == 4:
        arr = cv2.cvtColor(arr, cv2.COLOR_RGBA2BGR)
    else:
        arr = cv2.cvtColor(arr, cv2.COLOR_RGB2BGR)
    return arr


def blue_mask(img):
    """房间填色。方案二图纸房间填充为浅蓝 (约 BGR 210,180,150)，避开底部装饰蓝条。"""
    b, g, r = (img[:, :, i].astype(np.int16) for i in range(3))
    m = ((b > 150) & (b - r > 30) & (g - r > 10) & (b - g > 5) & (b < 250)).astype(np.uint8)
    # ⚠ 不要用 5x5 闭运算：图上有淡蓝虚线与房间连通，闭运算会把整层楼糊成一坨（p54 实测 21→1 个连通域）
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    return m


def line_mask(img):
    """墨线：墙/门/字都是黑。用阈值 + 轻微闭运算连断点。"""
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    m = (gray < 120).astype(np.uint8) * 255
    return m


def snap_rect(pts, tol=14):
    """把接近水平的边拉平、接近竖直的边拉直（图纸本来就正交，弧形墙另走分支）。"""
    pts = [list(map(float, p)) for p in pts]
    n = len(pts)
    for _ in range(3):
        for i in range(n):
            x1, y1 = pts[i]
            x2, y2 = pts[(i + 1) % n]
            if abs(x2 - x1) < tol and abs(x2 - x1) * 1.0 >= 0:
                mx = (x1 + x2) / 2
                pts[i][0] = pts[(i + 1) % n][0] = mx
            if abs(y2 - y1) < tol:
                my = (y1 + y2) / 2
                pts[i][1] = pts[(i + 1) % n][1] = my
    return pts


def extract_rooms(img, offset=(0, 0), min_area=3000):
    m = blue_mask(img)
    n, lab, stats, cent = cv2.connectedComponentsWithStats(m, 8)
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
        ap = cv2.approxPolyDP(c, 1.5, True)
        pts = ap.reshape(-1, 2).astype(float)
        if len(pts) < 3:
            continue
        pts = snap_rect(pts)
        area = abs(cv2.contourArea(np.array(pts, np.float32)))
        if area < min_area:
            continue
        rooms.append({
            'autoId': len(rooms) + 1,
            'polygon': [[round(p[0] + offset[0], 1), round(p[1] + offset[1], 1)] for p in pts],
            'bbox': [int(x + offset[0]), int(y + offset[1]), int(w), int(h)],
            'fillPx': int(a),
            'areaPx': round(area, 1),
            'centroid': [round(cent[i][0] + offset[0], 1), round(cent[i][1] + offset[1], 1)],
        })
    rooms.sort(key=lambda r: (round(r['centroid'][1] / 60), r['centroid'][0]))
    for k, r in enumerate(rooms):
        r['autoId'] = k + 1
    return rooms, m


def draw_overlay(img, rooms):
    ov = img.copy()
    for r in rooms:
        pts = np.array(r['polygon'], np.int32)
        cv2.polylines(ov, [pts], True, (0, 0, 255), 3)
        cx, cy = int(r['centroid'][0]), int(r['centroid'][1])
        cv2.putText(ov, str(r['autoId']), (cx - 20, cy + 8), cv2.FONT_HERSHEY_SIMPLEX, 1.2, (0, 0, 255), 3)
    return ov


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--page', type=int, required=True)
    ap.add_argument('--dpi', type=int, default=600)
    ap.add_argument('--bbox', default=None, help='x1,y1,x2,y2 in rendered px')
    ap.add_argument('--min-area', type=int, default=3000)
    ap.add_argument('--force', action='store_true')
    a = ap.parse_args()

    outdir = os.path.join(OUT_ROOT, 'p%02d' % a.page)
    os.makedirs(outdir, exist_ok=True)
    page_png = os.path.join(outdir, 'page.png')

    if a.force or not os.path.exists(page_png):
        img = render(a.page, a.dpi)
        if a.bbox:
            x1, y1, x2, y2 = [int(v) for v in a.bbox.split(',')]
            img = img[y1:y2, x1:x2].copy()
        write_img(page_png, img)
        print('rendered', img.shape)
    else:
        img = read_img(page_png)

    off = (0, 0)
    if a.bbox:
        off = (int(a.bbox.split(',')[0]), int(a.bbox.split(',')[1]))

    rooms, bm = extract_rooms(img, off, a.min_area)
    write_img(os.path.join(outdir, 'blue_mask.png'), bm * 255)
    write_img(os.path.join(outdir, 'line_mask.png'), line_mask(img))
    json.dump({'page': a.page, 'dpi': a.dpi, 'bbox': a.bbox, 'rooms': rooms},
              open(os.path.join(outdir, 'rooms_auto.json'), 'w', encoding='utf-8'),
              ensure_ascii=False, indent=1)
    write_img(os.path.join(outdir, 'overlay.png'), draw_overlay(img, rooms))
    print('rooms', len(rooms), '->', outdir)


if __name__ == '__main__':
    main()
