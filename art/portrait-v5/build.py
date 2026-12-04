"""Photo-based illustration of LeBron James for the roster card (v5).

Usage: python build.py SOURCE.jpg OUTPUT.webp   (Pillow, numpy, opencv-python-headless)
SOURCE.jpg is "LeBron James Dec 2012 3.jpg" (scott mecum, CC BY 2.0), see README.md.
The likeness comes from the photo (segmentation, denoise, edge-preserving paint, ink lines,
colour matched to the existing roster cards); the kit is repainted as the game's 2012-13
Miami white home #6 with the white headband. Region outlines are in a 1000px frame of the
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

person = grabcut_person(src)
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
lum=cv2.cvtColor(src,cv2.COLOR_RGB2GRAY)

# ---- skin: denoise, painterly smooth, colour-match to the roster's painted skin
img8=(src*255).astype(np.uint8)
sm=cv2.fastNlMeansDenoisingColored(img8,None,7,7,7,21)
for _ in range(2): sm=cv2.bilateralFilter(sm,7,22,5)
ep=cv2.edgePreservingFilter(sm,flags=cv2.RECURS_FILTER,sigma_s=18,sigma_r=0.16)
ref=[]
for f,box in [('v1/kobe',(60,50,100,100)),('v4/lillard',(65,55,100,95)),('v1/durant',(65,50,100,95))]:
    a=np.asarray(Image.open(ROOT/'public/portraits'/(f+'.webp')).convert('RGB'))
    ref.append(a[box[1]:box[3],box[0]:box[2]].reshape(-1,3))
ref=np.concatenate(ref)[None].astype(np.uint8)
rl=cv2.cvtColor(ref,cv2.COLOR_RGB2LAB).reshape(-1,3).astype(np.float32)
lab=cv2.cvtColor(ep,cv2.COLOR_RGB2LAB).astype(np.float32)
facebox=poly([(330,240),(640,230),(640,520),(340,520)])&skin
fl=lab[facebox]
mu_s,sd_s=fl.mean(0),fl.std(0); mu_r,sd_r=rl.mean(0),rl.std(0)
gain=sd_r/sd_s; gain[1:]=np.minimum(gain[1:],1.6); gain[0]=min(gain[0],1.35)
lab2=(lab-mu_s)*gain+mu_r
lab2[...,0]+= -4  # keep LeBron a touch deeper than Lillard
lab2=np.clip(lab2,0,255).astype(np.uint8)
p=cv2.cvtColor(lab2,cv2.COLOR_LAB2RGB)
# local contrast for sculpted, painted planes
l=cv2.cvtColor(p,cv2.COLOR_RGB2LAB)
cl=cv2.createCLAHE(clipLimit=1.6,tileGridSize=(6,6)).apply(l[...,0])
l[...,0]=(0.5*l[...,0]+0.5*cl).astype(np.uint8)
p=cv2.cvtColor(l,cv2.COLOR_LAB2RGB)
p=cv2.edgePreservingFilter(p,flags=cv2.RECURS_FILTER,sigma_s=8,sigma_r=0.12).astype(np.float32)/255
# add back mid-frequency detail (features, beard texture) from the lightly denoised photo
d0=cv2.cvtColor(sm,cv2.COLOR_RGB2GRAY).astype(np.float32)/255
det=d0-cv2.GaussianBlur(d0,(0,0),4)
det=cv2.GaussianBlur(det,(0,0),0.9)
p=np.clip(p*(1+1.8*det[...,None]),0,1)
p=np.clip(p*1.06,0,1)
# cast shadow of the jaw onto the neck, plus a little extra warmth
yy,xx=np.mgrid[0:1000,0:1000]/1000.
neck=poly([(300,500),(420,555),(520,575),(640,540),(640,640),(300,640)])
nsh=cv2.GaussianBlur(neck.astype(np.float32),(0,0),18)*np.clip((0.64-yy)/0.1,0,1)
p=p*(1-0.28*nsh[...,None])
hsv=cv2.cvtColor((np.clip(p,0,1)*255).astype(np.uint8),cv2.COLOR_RGB2HSV).astype(np.float32)
hsv[...,1]=np.clip(hsv[...,1]*1.10,0,255)
p=cv2.cvtColor(hsv.astype(np.uint8),cv2.COLOR_HSV2RGB).astype(np.float32)/255
out=np.zeros((1000,1000,3),np.float32)
out[skin]=np.clip(p,0,1)[skin]

# ---- headband: white cloth, shading from photo folds
bl=cv2.GaussianBlur(lum,(0,0),5)
v=bl[band]; lo,hi=np.percentile(v,5),np.percentile(v,95)
sh=np.clip((bl-lo)/(hi-lo+1e-6),0,1)
# simple cylinder shading across band (lighter top-right)
yy,xx=np.mgrid[0:1000,0:1000]/1000.
cyl=np.clip(1.0-0.55*np.clip((yy-0.12)/0.2,0,1)*0+0.0,0,1)
shade=0.90+0.10*sh
white=np.array([0.985,0.978,0.965])
bandc=white[None,None,:]*shade[...,None]
# darker towards lower edge / sides via distance from band border
dist=cv2.distanceTransform(band.astype(np.uint8),cv2.DIST_L2,5)
edge=np.clip(dist/14,0,1)
bandc=bandc*(0.84+0.16*edge[...,None])
bandc=bandc*np.array([1.0,0.99,1.0])
yb=(yy-0.09)/0.17
bandc=bandc*(1.0-0.10*np.clip(yb,0,1)**2)[...,None]
out[band]=bandc[band]
# keep the NBA logo from the photo
logo=poly([(507,98),(537,96),(560,150),(540,156)])  # approx in 1000 grid
logo&=band
out[logo]=np.clip(src[logo]*1.1,0,1)

# ---- hair: short dark crop just above the band
hl=cv2.GaussianBlur(lum,(0,0),1.2)
hc=np.array([0.17,0.12,0.11])[None,None,:]*(0.85+0.9*np.clip(hl[...,None]*3,0,0.5))
out[hair]=hc[hair]

# ---- jersey: white home kit, painted shading (logos on the photo are ignored)
yy,xx=np.mgrid[0:1000,0:1000]/1000.
bj=lum.copy()
patch=poly([(150,740),(270,740),(270,870),(150,870)])|poly([(625,760),(690,760),(690,870),(625,870)])|poly([(150,880),(720,880),(720,1000),(150,1000)])
bj=cv2.inpaint((np.clip(bj,0,1)*255).astype(np.uint8),(patch*255).astype(np.uint8),9,cv2.INPAINT_TELEA).astype(np.float32)/255
bj=cv2.GaussianBlur(bj,(0,0),9)
v=bj[jersey&~patch]; lo,hi=np.percentile(v,5),np.percentile(v,95)
sj=np.clip((bj-lo)/(hi-lo+1e-6),0,1)
jd=cv2.distanceTransform((jersey).astype(np.uint8),cv2.DIST_L2,5)
side=np.clip(jd/90,0,1)            # shade toward armholes and collar
chin=np.exp(-(((xx-0.45)/0.13)**2+((yy-0.62)/0.06)**2))  # chin shadow on chest
lightv=0.80+0.12*side+0.08*sj-0.10*chin
base=np.array([0.975,0.968,0.94]); cool=np.array([0.80,0.82,0.88])
t=np.clip((lightv-0.80)/0.2,0,1)[...,None]
jc=cool*(1-t)+base*t
out[jersey]=np.clip(jc,0,1)[jersey]
sj=np.ones_like(sj)*0.8

# ---- trims (drawn on a layer)
RED=(168,19,52); BLK=(28,20,22)
def stroke(pts,w,col,layer):
    ImageDraw.Draw(layer).line(pts,fill=col,width=w,joint='curve')
neck=[(262,512),(300,620),(350,720),(400,780),(440,806),(500,760),(560,680),(605,600),(612,560)]
larm=[(215,512),(160,528),(100,558),(90,590),(70,690),(55,800),(40,1000)]
rarm=[(612,560),(650,560),(760,598),(790,700),(805,850),(815,1000)]
trim=Image.new('RGBA',(1000,1000),(0,0,0,0))
for pts in (neck,larm,rarm):
    stroke(pts,44,BLK+(255,),trim)
for pts in (neck,larm,rarm):
    stroke(pts,34,RED+(255,),trim)
tr=np.asarray(trim).astype(np.float32)/255
tm=(tr[...,3]>0)&jersey
# shade trims with jersey folds
out[tm]=(tr[...,:3]*(0.85+0.2*sj[...,None]))[tm]

# ---- feature line art on face (XDoG-ish)
g0=cv2.cvtColor(sm,cv2.COLOR_RGB2GRAY).astype(np.float32)/255
g=cv2.GaussianBlur(g0,(0,0),1.6)
g2=cv2.GaussianBlur(g0,(0,0),1.6*1.6)
dog=(g-g2)/(cv2.GaussianBlur(g0,(0,0),8)+0.08)
lines=np.clip(-dog*12-0.16,0,1)
lines=lines**0.8
lines=cv2.GaussianBlur(lines,(0,0),0.8)
face=poly([(290,215),(660,200),(670,560),(290,560)])&skin
la=np.where(face,lines,0)*0.95
ink=np.array([0.16,0.09,0.07])
out=out*(1-la[...,None])+ink*la[...,None]

alpha=person.astype(np.float32)
# soften mask edge
alpha=cv2.GaussianBlur(alpha,(0,0),1.0)
# outline: dark ring around silhouette and around band/jersey boundaries
def ring(mask,r):
    m=mask.astype(np.uint8)
    k=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*r+1,2*r+1))
    return (m>0)&~(cv2.erode(m,k)>0)
outline=ring(person,6)
inner=(ring(band,3)|ring(jersey,3)|ring(hair,2))&person&~ring(person,8)
for msk,a in ((outline,0.95),(inner,0.8)):
    mm=cv2.GaussianBlur(msk.astype(np.float32),(0,0),0.9)*a
    out=out*(1-mm[...,None])+ink*mm[...,None]

rgba=np.dstack([np.clip(out,0,1),alpha])
im=Image.fromarray((rgba*255).astype(np.uint8),'RGBA')
fr=im.crop((100,5,846,751))
# cut bottom flat; remove outline along the bottom edge is fine (outside crop)
small=fr.resize((320,320),Image.LANCZOS).resize((160,160),Image.LANCZOS)
rgb=small.convert('RGB').filter(ImageFilter.UnsharpMask(radius=1.0,percent=70,threshold=1))
small=Image.merge('RGBA',(*rgb.split(),small.split()[3]))
small.save(DST, 'WEBP', quality=90, method=6)
