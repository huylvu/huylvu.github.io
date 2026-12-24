"""Night version of the painting: suits, shirts and floor swap light for dark; heads and hands keep their colours.
Needs numpy, opencv. crowd_heads_mask.png marks heads and hands (white = keep)."""
from pathlib import Path
import cv2
import numpy as np
R = Path(__file__).resolve().parents[1]
im=cv2.imread(str(R/'site/crowd.webp')); H,W=im.shape[:2]; s=W/1400
lab=cv2.cvtColor(im.astype(np.float32)/255,cv2.COLOR_BGR2LAB); L,a,b=[lab[:,:,i] for i in range(3)]
m=cv2.imread(str(R/'scripts/crowd_heads_mask.png'),0).astype(np.float32)/255
yy,xx=np.mgrid[0:H,0:W]/s
def st(e0,e1,x):
    t=np.clip((x-e0)/(e1-e0),0,1); return t*t*(3-2*t)
rng=np.random.default_rng(1); nz=cv2.resize(cv2.GaussianBlur(rng.normal(size=(H//6,W//6)).astype(np.float32),(0,0),1.1),(W,H),interpolation=cv2.INTER_CUBIC); nz/=nz.std()
k=(1-m)*st(-.22,.22,(yy-176)/70+nz*.30)*st(118,140,yy)
nl=np.clip(97-93*(L/100)**.84,4,96)
for x0,x1,y0,y1 in((1088,1126,815,931),(360,396,862,931),(1258,1276,752,775)): z=(xx>x0)&(xx<x1)&(yy>y0)&(yy<y1); nl[z]=np.maximum(nl,np.minimum(L+15,82))[z]; wl=st(40,90,nl)
out=np.dstack([L*(1-k)+nl*k, a*(1-k)+(a*.6+1.*wl)*k, b*(1-k)+(b*.6+5.5*wl)*k]).astype(np.float32)
# sky: pale paint becomes night, the coloured lines stay and glow
sl=np.clip(4+(93-L)*1.25,3,78); far=np.minimum(L,np.clip(100-L,4,60)); w=1-st(104,150,yy); f=(1-st(150,176,yy))*(1-k)
for i,(v,g) in enumerate(((sl,far),(a*1.7,a*.8),(b*1.35-7*w,b*.8))): out[:,:,i]=(out[:,:,i]*(1-f)+g*f)*(1-w)+v*w
o=np.clip(cv2.cvtColor(out,cv2.COLOR_LAB2BGR)*255,0,255).astype(np.uint8)
cv2.imwrite(str(R/'site/crowd-night.webp'),o,[cv2.IMWRITE_WEBP_QUALITY,80])
cv2.imwrite(str(R/'site/crowd-night-small.webp'),cv2.resize(o,(1500,round(1500*H/W)),interpolation=cv2.INTER_AREA),[cv2.IMWRITE_WEBP_QUALITY,78])
