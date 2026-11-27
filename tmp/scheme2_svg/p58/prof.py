# -*- coding: utf-8 -*-
"""投影分析：在区域内找黑色竖线/横线的位置。
用法: python prof.py PAGE x1,y1,x2,y2 [axis] [thresh]
"""
import sys, os
import numpy as np, cv2

def read_img(p):
    return cv2.imdecode(np.fromfile(p, np.uint8), cv2.IMREAD_COLOR)

page = sys.argv[1]
x1, y1, x2, y2 = [int(v) for v in sys.argv[2].split(',')]
axis = sys.argv[3] if len(sys.argv) > 3 else 'v'
th = int(sys.argv[4]) if len(sys.argv) > 4 else 60
d = os.path.join('tmp', 'scheme2_svg', 'p' + page)
img = read_img(os.path.join(d, 'page.png'))
g = cv2.cvtColor(img[y1:y2, x1:x2], cv2.COLOR_BGR2GRAY)
dark = (g < 120).astype(np.uint8)
if axis == 'v':
    prof = dark.sum(axis=0)
    off = x1
else:
    prof = dark.sum(axis=1)
    off = y1
runs = []
i = 0
while i < len(prof):
    if prof[i] >= th:
        j = i
        while j + 1 < len(prof) and prof[j + 1] >= th:
            j += 1
        runs.append((off + i, off + j, int(prof[i:j+1].max())))
        i = j + 1
    else:
        i += 1
for r in runs:
    print('%s run %d-%d max=%d' % (axis, r[0], r[1], r[2]))
