# -*- coding: utf-8 -*-
"""裁图放大核验小工具。
用法: python crop.py PAGE x1,y1,x2,y2 [zoom] [outname]
"""
import sys, os
import numpy as np, cv2

def read_img(p):
    return cv2.imdecode(np.fromfile(p, np.uint8), cv2.IMREAD_COLOR)

def write_img(p, img):
    ok, buf = cv2.imencode(os.path.splitext(p)[1], img)
    buf.tofile(p)

def main():
    page = sys.argv[1]
    x1, y1, x2, y2 = [int(v) for v in sys.argv[2].split(',')]
    zoom = float(sys.argv[3]) if len(sys.argv) > 3 else 2.5
    out = sys.argv[4] if len(sys.argv) > 4 else 'check_%d_%d_%d_%d.png' % (x1, y1, x2, y2)
    d = os.path.join('tmp', 'scheme2_svg', 'p' + page)
    img = read_img(os.path.join(d, 'page.png'))
    c = img[y1:y2, x1:x2]
    c = cv2.resize(c, None, fx=zoom, fy=zoom, interpolation=cv2.INTER_CUBIC)
    write_img(os.path.join(d, out), c)
    print(os.path.join(d, out), c.shape)

if __name__ == '__main__':
    main()
