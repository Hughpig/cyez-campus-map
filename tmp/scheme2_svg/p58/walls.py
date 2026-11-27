# -*- coding: utf-8 -*-
"""分段墙线检测：只看某矩形范围内的长直线段。
用法: python walls.py PAGE x1,y1,x2,y2 [minlen]
"""
import sys, os
import numpy as np, cv2

def read_img(p):
    return cv2.imdecode(np.fromfile(p, np.uint8), cv2.IMREAD_COLOR)

page = sys.argv[1]
x1, y1, x2, y2 = [int(v) for v in sys.argv[2].split(',')]
minlen = int(sys.argv[3]) if len(sys.argv) > 3 else 200
d = os.path.join('tmp', 'scheme2_svg', 'p' + page)
img = read_img(os.path.join(d, 'page.png'))
g = cv2.cvtColor(img[y1:y2, x1:x2], cv2.COLOR_BGR2GRAY)
dark = (g < 130).astype(np.uint8)
h, w = dark.shape

# 竖线：逐列找连续段
print('--- VERTICAL segments')
for x in range(w):
    col = dark[:, x]
    i = 0
    while i < h:
        if col[i]:
            j = i
            while j + 1 < h and col[j + 1]:
                j += 1
            if j - i + 1 >= minlen:
                print('x=%d y=%d..%d len=%d' % (x + x1, i + y1, j + y1, j - i + 1))
            i = j + 1
        else:
            i += 1
