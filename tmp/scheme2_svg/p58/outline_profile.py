# -*- coding: utf-8 -*-
"""输出蓝色填充的上下边界轮廓（每 N px 采样），用于勾勒外墙。"""
import sys, os
import numpy as np, cv2

page = sys.argv[1] if len(sys.argv) > 1 else '58'
step = int(sys.argv[2]) if len(sys.argv) > 2 else 20
d = os.path.join('tmp', 'scheme2_svg', 'p' + page)
img = cv2.imdecode(np.fromfile(os.path.join(d, 'blue_mask.png'), np.uint8), cv2.IMREAD_GRAYSCALE)
m = img > 127
h, w = m.shape
for x in range(0, w, step):
    col = np.where(m[:, x])[0]
    if len(col) == 0:
        continue
    print('x=%d top=%d bot=%d' % (x, col.min(), col.max()))
