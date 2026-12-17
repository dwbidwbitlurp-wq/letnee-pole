"""Measure region RGB medians for two images of a matched camera, excluding UI."""
import argparse
from PIL import Image, ImageOps
import numpy as np
BOXES = {
1: {"верхнее небо":(.04,.08,.28,.22), "дымка над горизонтом":(.40,.39,.62,.48),"освещённый склон":(.27,.565,.34,.60),"ближние кроны":(.05,.64,.20,.74),"луг на переднем плане":(.27,.83,.73,.975)},
2: {"небо слева":(.07,.55,.26,.68), "листва справа":(.86,.43,.98,.66), "горы вдали":(.04,.90,.30,.96)},
3: {"верхнее небо":(.03,.06,.15,.25), "дымка над горизонтом":(.44,.42,.55,.47),"освещённый склон":(.03,.52,.11,.54),"ближние кроны":(.16,.60,.28,.70),"луг на переднем плане":(.30,.81,.76,.98)},
4: {"нижняя часть облака":(.67,.20,.82,.26), "средний тон крон":(.47,.68,.71,.83), "глубокая тень":(.78,.74,.92,.92)},
}
def read(p):
    return ImageOps.exif_transpose(Image.open(p)).convert("RGB")
def median(im, box):
    w,h=im.size
    x0,y0,x1,y1=box
    a=np.asarray(im.crop((int(x0*w),int(y0*h),int(x1*w),int(y1*h))))
    return np.rint(np.median(a.reshape(-1,3),axis=0)).astype(int)
p=argparse.ArgumentParser()
p.add_argument("view",type=int,choices=BOXES)
p.add_argument("original")
p.add_argument("render")
ns=p.parse_args()
a,b=read(ns.original),read(ns.render)
for name,box in BOXES[ns.view].items():
    x,y=median(a,box),median(b,box)
    print(f"{name}: оригинал {x.tolist()}, рендер {y.tolist()}, Δ RGB {(y-x).tolist()}")
