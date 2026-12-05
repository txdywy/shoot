"""Photo-based illustration of LeBron James for the roster card (v6).

Usage: python build.py SOURCE.jpg OUTPUT.webp   (Pillow, numpy, opencv-python-headless)
SOURCE.jpg is "LeBron James Dec 2012 3.jpg" (scott mecum, CC BY 2.0), see README.md.
Likeness comes from the photo: segmentation, denoise, edge-aware smoothing, then the face's
tones are mapped onto the painted skin palette sampled from the other roster cards
(Durant, Kobe, Lillard, Jordan) so it reads as the same illustration family, with the
beard and features kept from the photo. The kit is repainted as the game's 2012-13 Miami
white home #6 with the white headband. Region outlines are in a 1000px frame of the
square crop (490, 240)-(1960, 1710) of the original 2592x3872 file.
"""
import sys
from pathlib import Path
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
SRC, DST = map(Path, sys.argv[1:3])
with Image.open(SRC) as photo:
    crop = photo.convert('RGB').crop((490, 240, 1960, 1710)).resize((1000, 1000), Image.LANCZOS)
src = np.asarray(crop).astype(np.float32) / 255

PERSON = [(450,82),(520,78),(585,92),(625,122),(645,165),(648,220),(655,300),(660,380),(652,450),(645,500),(635,540),(630,560),
 (700,575),(760,598),(840,640),(920,680),(980,720),(1000,760),(1000,1000),(0,1000),(0,600),(60,560),(150,528),(215,515),(265,512),
 (300,500),(322,460),(318,440),(300,430),(285,400),(275,350),(278,305),(290,295),(288,260),(300,200),(330,150),(380,110)]
def grabcut_person(src):
    m = Image.new('L', (1000, 1000), 0); ImageDraw.Draw(m).polygon(PERSON, fill=255); m = np.asarray(m)
    k = lambda r: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2*r+1, 2*r+1))
    gc = np.full(m.shape, cv2.GC_BGD, np.uint8)
    gc[cv2.dilate(m, k(25)) > 0] = cv2.GC_PR_BGD
    gc[m > 0] = cv2.GC_PR_FGD
    gc[cv2.erode(m, k(22)) > 0] = cv2.GC_FGD
    img = cv2.cvtColor((src*255).astype(np.uint8), cv2.COLOR_RGB2BGR)
    cv2.grabCut(img, gc, None, np.zeros((1,65)), np.zeros((1,65)), 6, cv2.GC_INIT_WITH_MASK)
    out = np.where((gc == cv2.GC_FGD) | (gc == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)
    n, lab, stats, _ = cv2.connectedComponentsWithStats(out)
    out = np.where(lab == 1 + np.argmax(stats[1:, 4]), 255, 0).astype(np.uint8)
    n, lab, stats, _ = cv2.connectedComponentsWithStats(255 - out)
    for i in range(1, n):
        if stats[i, 4] < 3000: out[lab == i] = 255
    out = cv2.morphologyEx(out, cv2.MORPH_OPEN, k(3)); out = cv2.morphologyEx(out, cv2.MORPH_CLOSE, k(5))
    return out > 127
person=grabcut_person(src)
def poly(pts,w=None):
    m=Image.new('L',(1000,1000),0); d=ImageDraw.Draw(m)
    if w: d.line(pts,fill=255,width=w,joint='curve')
    else: d.polygon(pts,fill=255)
    return np.asarray(m)>127
band=poly([(270,320),(270,250),(290,190),(325,140),(380,100),(450,72),(520,66),(590,80),(635,115),(660,165),(665,232),
          (640,226),(610,205),(560,193),(500,197),(440,212),(390,236),(340,266),(305,300)])&person
jersey=poly([(215,512),(265,512),(300,620),(350,720),(440,805),(500,760),(560,680),(605,600),(612,562),(650,560),(760,598),
            (790,700),(805,850),(815,1000),(40,1000),(55,800),(70,690),(90,590),(100,558),(160,528)])&person
hair=band&poly([(270,240),(288,230),(305,185),(340,145),(390,115),(450,97),(510,90),(570,95),(615,115),(640,145),(652,180),(700,180),(700,0),(270,0)])
band=band&~hair
skin=person&~band&~jersey&~hair

def box(x,r): return cv2.boxFilter(x,-1,(2*r+1,2*r+1))
def guided(I,p,r,eps):
    mI,mp=box(I,r),box(p,r); a=(box(I*p,r)-mI*mp)/(box(I*I,r)-mI*mI+eps); b=mp-a*mI
    return box(a,r)*I+box(b,r)

# ---------- skin ----------
img8=(src*255).astype(np.uint8)
dn=cv2.fastNlMeansDenoisingColored(img8,None,6,6,7,21).astype(np.float32)/255
L=cv2.cvtColor(dn,cv2.COLOR_RGB2GRAY)
# fill non-skin with neighbouring skin so filters don't bleed band/jersey into face
skin8=skin.astype(np.uint8)
Lf=cv2.inpaint((L*255).astype(np.uint8),(~skin).astype(np.uint8)*255,5,cv2.INPAINT_TELEA).astype(np.float32)/255
base=Lf.copy()
for r,e in ((6,4e-4),(10,6e-4)):
    base=guided(base,base,r,e)
detail=Lf-cv2.GaussianBlur(Lf,(0,0),5)
FG=1.8
SC=1.0
fine=cv2.GaussianBlur(detail,(0,0),1.9)   # drop pore/noise grain
# sculpt: boost large-scale planes of the face
big=base-cv2.GaussianBlur(base,(0,0),25)
base=base+SC*big
# palette from the roster's painted skin
pix=[]
for f in ['v1/durant','v1/kobe','v4/lillard','v1/jordan']:
    a=np.asarray(Image.open(ROOT/'public/portraits'/(f+'.webp')).convert('RGBA')).astype(np.float32)/255
    hsv=cv2.cvtColor((a[...,:3]*255).astype(np.uint8),cv2.COLOR_RGB2HSV)
    m=(a[...,3]>0.99)&(((hsv[...,0]>=2)&(hsv[...,0]<=24)&(hsv[...,1]>40))|((hsv[...,2]<80)&(hsv[...,0]<=24)&(hsv[...,1]>20))); m[112:]=False
    pix.append(a[...,:3][m])
pix=np.concatenate(pix); pl=pix@np.array([.299,.587,.114])
order=np.argsort(pl); pix=pix[order]
N=64; lut=np.array([pix[int(i*len(pix)/N):int((i+1)*len(pix)/N)].mean(0) for i in range(N)])
# smooth lut along luminance
k=np.array([1,2,3,2,1],np.float32); k/=k.sum()
lut=np.stack([np.convolve(np.pad(lut[:,c],2,mode='edge'),k,'valid') for c in range(3)],1)
# map base luminance quantile -> palette
q=base[skin]; qs=np.sort(q)
def quant(x): return np.clip(np.searchsorted(qs,x)/len(qs),0,1)
TONE=-0.2
t=quant(base)
t=np.clip(t**(1.0+TONE),0,1)
idx=t*(N-1); i0=np.floor(idx).astype(int); i1=np.minimum(i0+1,N-1); w=(idx-i0)[...,None]
col=lut[i0]*(1-w)+lut[i1]*w
# detail as luminance modulation
# calmer forehead and cheeks, full detail around eyes, nose, mouth and beard
feat=poly([(430,262),(670,250),(670,560),(560,590),(430,560),(420,420)])
fw=0.30+0.70*cv2.GaussianBlur(feat.astype(np.float32),(0,0),25)
col=np.clip(col*(1+FG*fw[...,None]*fine[...,None]),0,1)
# soft paint pass: edge-aware smoothing of the colour itself
for c in range(3):
    col[...,c]=guided(Lf,col[...,c].astype(np.float32),3,2e-4)*0.6+col[...,c]*0.4
# keep a little of the photo's own hue variation (lips, ears)
lab_o=cv2.cvtColor(dn,cv2.COLOR_RGB2LAB); lab_c=cv2.cvtColor(col.astype(np.float32),cv2.COLOR_RGB2LAB)
for c in (1,2):
    o=lab_o[...,c]; dev=o-np.median(o[skin]); dev=cv2.GaussianBlur(dev,(0,0),4)
    lab_c[...,c]+=0.45*dev
col=np.clip(cv2.cvtColor(lab_c,cv2.COLOR_LAB2RGB),0,1)
out=np.zeros_like(src); out[skin]=col[skin]

SAT=1.05
hsv=cv2.cvtColor(out,cv2.COLOR_RGB2HSV); hsv[...,1]*=SAT; out=cv2.cvtColor(hsv,cv2.COLOR_HSV2RGB)
yy,xx=np.mgrid[0:1000,0:1000].astype(np.float32)
lum=cv2.cvtColor(dn,cv2.COLOR_RGB2GRAY)
# shadow cast by the band on the forehead, and by the jaw on the neck
bd=cv2.distanceTransform((~band).astype(np.uint8),cv2.DIST_L2,5)
fsh=np.exp(-bd/10)*(yy<330)
out[skin]*= (1-0.35*fsh[skin])[:,None]
neckm=poly([(300,500),(420,555),(520,575),(640,540),(640,660),(300,660)])
nsh=cv2.GaussianBlur(neckm.astype(np.float32),(0,0),16)*np.clip((640-yy)/90,0,1)
out[skin]*=(1-0.25*nsh[skin])[:,None]

# ---------- headband ----------
bl=cv2.GaussianBlur(lum,(0,0),4)
v=bl[band]; lo,hi=np.percentile(v,3),np.percentile(v,97)
fold=np.clip((bl-lo)/(hi-lo+1e-6),0,1)
dist=cv2.distanceTransform(band.astype(np.uint8),cv2.DIST_L2,5)
# vertical position inside the band (0 top edge .. 1 lower edge), from distance to the hair/top vs lower edge
top=cv2.distanceTransform((~(hair|~person|(yy<60))).astype(np.uint8),cv2.DIST_L2,5)
low=cv2.distanceTransform((~skin).astype(np.uint8),cv2.DIST_L2,5)
vpos=top/(top+low+1e-6)
shade=0.86+0.10*fold+0.06*np.sin(np.clip(vpos,0,1)*np.pi)-0.10*np.clip(vpos-0.6,0,1)/0.4
shade*= 0.90+0.10*np.clip(dist/10,0,1)
# side falloff (band wraps round the head; light from front-right)
side=np.clip((xx-280)/120,0,1)
shade*=0.84+0.16*side
white=np.array([0.965,0.958,0.94],np.float32); cool=np.array([0.76,0.78,0.85],np.float32)
tt=np.clip((shade-0.70)/0.30,0,1)[...,None]
bandc=cool*(1-tt)+white*tt
bandc*=np.clip(shade,0.7,1.0)[...,None]**0.5
out[band]=bandc[band]
# NBA logo, redrawn clean (blue | red tag with a white player silhouette)
def logo_layer(cx,cy,w,h,ang):
    S=4; L=Image.new('RGBA',(w*S,h*S),(0,0,0,0)); d=ImageDraw.Draw(L)
    d.rounded_rectangle([0,0,w*S-1,h*S-1],radius=w*S//5,fill=(200,16,46,255))
    d.rounded_rectangle([0,0,w*S//2,h*S-1],radius=w*S//5,fill=(29,66,138,255))
    d.rectangle([w*S//4,0,w*S//2,h*S-1],fill=(29,66,138,255))
    d.ellipse([w*S*0.42,h*S*0.10,w*S*0.62,h*S*0.24],fill=(255,255,255,255))
    d.line([(w*S*0.50,h*S*0.26),(w*S*0.46,h*S*0.55),(w*S*0.58,h*S*0.90)],fill=(255,255,255,255),width=int(w*S*0.14))
    d.line([(w*S*0.48,h*S*0.32),(w*S*0.30,h*S*0.18)],fill=(255,255,255,255),width=int(w*S*0.10))
    L=L.rotate(ang,resample=Image.BICUBIC,expand=True)
    L=L.resize((L.width//S,L.height//S),Image.LANCZOS)
    full=Image.new('RGBA',(1000,1000),(0,0,0,0)); full.paste(L,(int(cx-L.width/2),int(cy-L.height/2)),L)
    return np.asarray(full).astype(np.float32)/255
lgl=logo_layer(538,121,24,58,34)
la_=lgl[...,3:4]*band[...,None]
out=out*(1-la_)+lgl[...,:3]*la_*0.97

# ---------- hair ----------
hl=cv2.GaussianBlur(lum,(0,0),1.5)
hc=np.array([0.15,0.11,0.11],np.float32)*(0.8+1.2*np.clip(hl*3,0,0.5))[...,None]
out[hair]=hc[hair]

# ---------- jersey ----------
patch=poly([(150,740),(270,740),(270,870),(150,870)])|poly([(625,760),(690,760),(690,870),(625,870)])|poly([(150,880),(720,880),(720,1000),(150,1000)])
bj=cv2.inpaint((np.clip(lum,0,1)*255).astype(np.uint8),(patch*255).astype(np.uint8),9,cv2.INPAINT_TELEA).astype(np.float32)/255
bj=cv2.GaussianBlur(bj,(0,0),7)
v=bj[jersey&~patch]; lo,hi=np.percentile(v,5),np.percentile(v,95)
sj=np.clip((bj-lo)/(hi-lo+1e-6),0,1)
jd=cv2.distanceTransform(jersey.astype(np.uint8),cv2.DIST_L2,5)
edge=np.clip(jd/70,0,1)
chin=np.exp(-(((xx-450)/130)**2+((yy-620)/60)**2))
lightv=0.79+0.10*edge+0.16*sj-0.16*chin
lightv+=0.05*np.clip((xx-300)/400,0,1)
jw=np.array([0.955,0.948,0.925],np.float32); jcool=np.array([0.70,0.72,0.79],np.float32)
tt=np.clip((lightv-0.72)/0.28,0,1)[...,None]
jc=jcool*(1-tt)+jw*tt
out[jersey]=jc[jersey]
RED=(168,19,52); BLK=(30,22,24)
neck=[(262,512),(300,620),(350,720),(400,780),(440,806),(500,760),(560,680),(605,600),(612,560)]
larm=[(215,512),(160,528),(100,558),(90,590),(70,690),(55,800),(40,1000)]
rarm=[(612,560),(650,560),(760,598),(790,700),(805,850),(815,1000)]
trim=Image.new('RGBA',(1000,1000),(0,0,0,0)); d=ImageDraw.Draw(trim)
for pts in (neck,larm,rarm): d.line(pts,fill=BLK+(255,),width=42,joint='curve')
for pts in (neck,larm,rarm): d.line(pts,fill=RED+(255,),width=32,joint='curve')
tr=np.asarray(trim).astype(np.float32)/255
tm=(tr[...,3]>0)&jersey
tshade=(0.78+0.22*sj)*(1-0.15*chin)
out[tm]=(tr[...,:3]*tshade[...,None])[tm]

# ---------- light ink on facial features ----------
g0=cv2.GaussianBlur(Lf,(0,0),1.4); g1=cv2.GaussianBlur(Lf,(0,0),2.4)
dog=(g0-g1)/(cv2.GaussianBlur(Lf,(0,0),8)+0.06)
INK=0.5
lines=np.clip(-dog*10-0.22,0,1)
lines=cv2.GaussianBlur(lines,(0,0),0.8)
face=poly([(330,250),(660,230),(670,560),(330,560)])&skin
ink=np.array([0.13,0.07,0.05],np.float32)
la=np.where(face,lines,0)*INK
out=out*(1-la[...,None])+ink*la[...,None]

# ---------- outlines ----------
def ring(mask,r):
    m=mask.astype(np.uint8); k=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*r+1,2*r+1))
    return (m>0)&~(cv2.erode(m,k)>0)
alpha=cv2.GaussianBlur(person.astype(np.float32),(0,0),1.0)
for msk,a in ((ring(person,5),0.95),((ring(band,3)|ring(jersey,3)|ring(hair,2))&person&~ring(person,7),0.75)):
    mm=cv2.GaussianBlur(msk.astype(np.float32),(0,0),1.0)*a
    out=out*(1-mm[...,None])+ink*mm[...,None]
out=np.clip(out,0,1)
rgba=np.dstack([out,alpha])
im=Image.fromarray((rgba*255).astype(np.uint8),'RGBA')
fr=im.crop((100,5,846,751))
small=fr.resize((320,320),Image.LANCZOS).resize((160,160),Image.LANCZOS)
rgb=small.convert('RGB').filter(ImageFilter.UnsharpMask(radius=0.8,percent=50,threshold=1))
small=Image.merge('RGBA',(*rgb.split(),small.split()[3]))
small.save(DST,'WEBP',quality=90,method=6)
