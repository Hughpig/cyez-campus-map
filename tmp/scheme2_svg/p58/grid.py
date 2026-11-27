# -*- coding: utf-8 -*-
"""带坐标网格的裁图核验。
用法: python grid.py PAGE x1,y1,x2,y2 [zoom] [step] [outname]
"""
import sys, os
import numpy as np, cv2

def read_img(p):
    return cv2.imdecode(np.fromfile(p, np.uint8), cv2.IMREAD_COLOR)

def write_img(p, img):
    ok, buf = cv2.imencode(os.path.splitext(p)[1], img)
    buf.tofile(p)

page = sys.argv[1]
x1, y1, x2, y2 = [int(v) for v in sys.argv[2].split(',')]
zoom = float(sys.argv[3]) if len(sys.argv) > 3 else 1.5
step = int(sys.argv[4]) if len(sys.argv) > 4 else 100
out = sys.argv[5] if len(sys.argv) > 5 else 'grid.png'
d = os.path.join('tmp', 'scheme2_svg', 'p' + page)
img = read_img(os.path.join(d, 'page.png'))
c = img[y1:y2, x1:x2].copy()
c = cv2.resize(c, None, fx=zoom, fy=zoom, interpolation=cv2.INTER_CUBIC)
for x in range(x1 - x1 % step + step, x2, step):
    px = int((x - x1) * zoom)
    col = (0, 0, 255) if x % (step * 5) == 0 else (0, 165, 255)
    cv2.line(c, (px, 0), (px, c.shape[0]), col, 1)
    if x % (step * 2) == 0:
        cv2.putText(c, str(x), (px + 3, 24), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 0, 255), 2)
for y in range(y1 - y1 % step + step, y2, step):
    py = int((y - y1) * zoom)
    col = (0, 0, 255) if y % (step * 5) == 0 else (0, 165, 255)
    cv2.line(c, (0, py), (c.shape[1], py), col, 1)
    if y % (step * 2) == 0:
        cv2.putText(c, str(y), (3, py - 3), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 0, 255), 2)
write_img(os.path.join(d, out), c)
print(os.path.join(d, out), c.shape)
