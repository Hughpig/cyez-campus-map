# -*- coding: utf-8 -*-
"""单页转录自检：自交 / 覆盖率 / 未命名 / 与自动抠图匹配率。

用法: python tmp/inventory/tools/check_sheet.py --page 54
"""
import argparse, json, os, sys, io
import numpy as np

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))


def poly_area(p):
    if len(p) < 3:
        return 0.0
    x = np.array([v[0] for v in p]); y = np.array([v[1] for v in p])
    return abs(float(np.dot(x, np.roll(y, -1)) - np.dot(y, np.roll(x, -1)))) / 2


def seg_int(p1, p2, p3, p4):
    def o(a, b, c):
        v = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        return 0 if abs(v) < 1e-9 else (1 if v > 0 else -1)
    o1, o2, o3, o4 = o(p1, p2, p3), o(p1, p2, p4), o(p3, p4, p1), o(p3, p4, p2)
    return o1 != o2 and o3 != o4 and o1 != 0 and o2 != 0 and o3 != 0 and o4 != 0


def self_intersects(poly):
    n = len(poly)
    for i in range(n):
        a1, a2 = poly[i], poly[(i + 1) % n]
        for j in range(i + 2, n):
            if (j + 1) % n == i:
                continue
            b1, b2 = poly[j], poly[(j + 1) % n]
            if seg_int(a1, a2, b1, b2):
                return True
    return False


def point_in(p, poly):
    inside = False
    n = len(poly)
    j = n - 1
    for i in range(n):
        xi, yi = poly[i]; xj, yj = poly[j]
        if (yi > p[1]) != (yj > p[1]):
            xin = (xj - xi) * (p[1] - yi) / (yj - yi + 1e-12) + xi
            if p[0] < xin:
                inside = not inside
        j = i
    return inside


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--page', type=int, required=True)
    a = ap.parse_args()
    d = os.path.join(ROOT, 'tmp', 'scheme2_svg', 'p%02d' % a.page)
    jf = os.path.join(d, 'p%02d.json' % a.page)
    if not os.path.exists(jf):
        print('MISSING', jf)
        return 1
    data = json.load(open(jf, encoding='utf-8'))
    rooms = data.get('rooms', [])
    outline = data.get('outline', {}).get('polygon') or []
    errs = 0

    for r in rooms:
        if self_intersects(r['polygon']):
            print('[SELF-INTERSECT]', r.get('id'), r.get('name'))
            errs += 1
    if outline and self_intersects(outline):
        print('[SELF-INTERSECT] outline')
        errs += 1

    a_out = poly_area(outline) if outline else 0
    a_room = sum(poly_area(r['polygon']) for r in rooms)
    print('rooms=%d  roomArea=%.0f  outlineArea=%.0f' % (len(rooms), a_room, a_out))
    if a_out > 0:
        cov = a_room / a_out
        flag = 'OK' if 0.72 <= cov <= 0.99 else '<<< CHECK'
        print('coverage=%.3f %s' % (cov, flag))
        if not (0.72 <= cov <= 0.99):
            errs += 1

    unnamed = [r for r in rooms if r.get('name') in ('未识别房间', '', None)]
    print('unnamed=%d' % len(unnamed))

    auto = os.path.join(d, 'rooms_auto.json')
    if os.path.exists(auto):
        au = json.load(open(auto, encoding='utf-8'))['rooms']
        hit = 0
        for r in rooms:
            xs = [v[0] for v in r['polygon']]; ys = [v[1] for v in r['polygon']]
            c = ((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2)
            if any(point_in(c, x['polygon']) for x in au):
                hit += 1
        print('auto-match=%d/%d' % (hit, len(rooms)))

    print('ERRORS', errs)
    return 1 if errs else 0


if __name__ == '__main__':
    sys.exit(main())
