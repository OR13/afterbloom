"""Draw original industrial studies, fit a periodic RBF decoder per structure."""
from PIL import Image,ImageDraw
import random, math, numpy as np, base64
def art(t,v):
 r=random.Random(t*61+v)
 im=Image.new('RGBA',(64,80));d=ImageDraw.Draw(im)
 def b(x,y,w,h,k):d.rectangle((x,y,x+w-1,y+h-1),'#'+k)
 def l(x,y,a,z,k):d.line((x,y,a,z),'#'+k)
 def poly(p,k):d.polygon(p,'#'+k)
 dark='0a101b'; edge='78929b';red='ff4420';hot='ff943d';sun='ffe49a';cyan='78f3ed'
 steel=('344557','1b2737','566775');rust=('854335','462730','b26645');white=('717d80','344350','99a5a0')
 def block(x,y,s,h,col=steel,lit=False):
  a,m,j=col;q=s//2
  poly([(x-s,y-q),(x+s,y-q),(x+s,y),(x,y+q),(x-s,y)],dark)
  for dx in range(-s,s):
   z=y-abs(dx)//2+q-1
   b(x+dx,z-h,h and 1,h,a if dx<0 else m)
   if dx%4==0:b(x+dx,z-h,1,h,'172434')
   if lit:
    for f in range(4,h,6):
     if dx%4!=0:b(x+dx,z-f,1,2,r.choice([hot,hot,sun]) if r.random()>.22 else '462a23')
  poly([(x,y-h-q),(x+s,y-h),(x,y-h+q),(x-s,y-h)],j)
  l(x-s,y-h,x,y-h+q,edge);l(x,y-h+q,x+s,y-h,'495869')
  for _ in range(s):
   dx=r.randint(-s+2,s-2);b(x+dx,y-h-r.randint(0,max(0,q-abs(dx)//2)),1,1,m)
 def tube(x,y,s,h):
  for a in range(-s,s+1):b(x+a,y-h,1,h,['151d2b','69443a','ab6550','81534b','3b3136','252430','0c1420'][int((a+s)*6/(2*s))])
  for j in range(0,h,8):
   b(x-s-1,y-h+j,2*s+3,2,dark);b(x-s,y-h+j,2*s,1,'786359')
  b(x-s,y-h,2*s,1,'c67653');b(x-s+1,y-h,2*s-2,1,'291d2b')
 def mast(x,y,h):
  b(x,y-h,1,h,dark);b(x+1,y-h+5,1,h-5,edge)
  for j in range(6,h,5):b(x-1,y-j,4,1,dark)
  b(x-1,y-h,3,2,red);b(x,y-h,1,1,sun)
 x=32;y=67
 if t==0:
  block(x,y,14,8,steel,True);block(x,y-8,10,9,rust,True)
  block(x-2,y-17,7,6,white);b(26,44,10,2,dark);b(27,44,8,1,cyan)
  mast(30,44,26);mast(35,44,15)
  l(30,26,19,56,dark);l(31,28,44,55,dark)
  for j in range(4):b(29-j,31+j*3,4+j*2,1,'4e6474')
  block(22,68,5,6,rust);b(20,64,2,2,hot)
 if t==1:
  block(x,y,14,7,steel,True)
  tube(26,58,3,30);tube(34,59,3,23);tube(40,60,2,17)
  block(30,68,8,8,rust,True)
  for j in range(4):b(25+j*3,58,2,3,dark)
 if t==2:
  block(32,67,10,6,rust);block(32,60,6,14,steel)
  block(32,46,8,5,rust,True)
  l(26,42,35,26,dark);l(35,26,57,40,dark);l(35,26,19,40,dark)
  for a in range(20,57,5):
   l(a,38,a+3,42,'b17842');l(a+3,42,a+5,38,'744431')
  b(18,37,42,2,'d28a47');b(18,42,42,2,'6a402f');b(17,38,8,7,'503331')
  b(56,42,1,17,dark);b(55,58,3,4,hot);b(55,59,3,1,dark);b(58,36,2,1,red)
 if t==3:
  block(32,67,13,4,steel)
  block(30,63,9,4,rust)
  # A squat capstan, striped bumpers and two paired line guides
  for y,k in [(59,dark),(57,'94a8a4'),(56,'425863'),(55,'152633'),(53,'b78a51'),(52,'35434a')]:
   d.ellipse((24,y-2,36,y+2),'#'+k)
  b(28,51,5,2,'92aaaa')
  for x in [21,38]:
   b(x,59,4,6,dark);b(x,58,4,2,'e5a042');b(x+1,61,2,2,'957046')
  for x in range(26,39,4): b(x,65,2,1,hot)
  b(31,68,4,1,cyan)
 if t==4:
  block(32,67,14,13,rust,True);block(32,54,10,7,steel,True)
  tube(25,48,3,17);tube(37,48,3,21)
  b(24,59,8,8,dark);b(25,61,6,5,hot);b(26,63,4,3,sun)
  for j in range(3):b(34,57+j*3,8,1,dark)
 if t==5:
  block(32,67,13,7,white,True);block(32,60,5,27,steel,True);mast(32,60,34)
  for j in [0,8,16]:
   block(32,58-j,8,3,steel);b(25,55-j,6,1,cyan)
  l(21,26,32,34,edge);l(32,34,42,22,edge)
  poly([(21,25),(32,30),(42,22),(34,35),(29,35)],'638299')
  l(32,30,26,20,cyan);b(25,20,3,2,cyan)
 if t==6:
  for x,h in [(27,38),(39,29),(32,23)]:
   block(x,64+(x==32)*5,8,h,steel,True);block(x,64+(x==32)*5-h,6,3,white)
  mast(27,24,10)
 if t==7:
  block(32,67,15,11,steel,True)
  for j in range(4):block(32,56-j*10,12-j*2,10,steel,True)
  mast(32,16,12);b(32,16,2,45,red);b(32,17,1,42,sun)
 # Satellite equipment and individual roof weathering
 if v%2: mast(22,62,8+v)
 if v%3: block(40,68,4,3+v%4,rust if v%2 else steel)
 for j in range(4):b(19+r.randrange(4),65+r.randrange(4),2,1,r.choice(['4e5152','242636','7e5845']))
 return np.asarray(im,dtype=float)
# Smooth interpolation of premultiplied color in a circular style space.
n=8
x=np.arange(n)*2*math.pi/n
kernel=np.exp(5*(np.cos(x[:,None]-x)-1))
weights=[]
for t in range(8):
 samples=np.stack([art(t,v) for v in range(n)])
 samples[:,:,:,:3]*=samples[:,:,:,3:]/255
 w=np.linalg.solve(kernel+np.eye(n)*.0001,samples.reshape(n,-1))
 weights.append(w)
w=np.stack(weights).reshape(64,80,64,4)
print(w.min(),w.max())
# Encode signed weights into a lossless RGBA-independent RGB atlas.
arr=np.clip(np.round(w/2)+80,0,255).astype('uint8')
im=Image.fromarray(arr.reshape(-1,256)).convert('RGB')
import io
b=io.BytesIO();im.save(b,format='PNG',optimize=True)
open('src/model.js','w').write("const weights='data:image/png;base64,"+base64.b64encode(b.getvalue()).decode()+"';")
