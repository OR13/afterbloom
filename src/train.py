"""Make original pixel studies, then fit per-biome RBF image decoders."""
from PIL import Image,ImageDraw
import random, math, numpy as np, base64
def art(t,v):
 r=random.Random(233*t+v); pick=r.choice; R=r.randint
 im=Image.new('RGBA',(64,80)); d=ImageDraw.Draw(im)
 def c(s):return '#'+s
 def box(x,y,w,h,k): d.rectangle((x,y,x+w-1,y+h-1),c(k))
 def line(x,y,u,w,k,l=1):d.line((x,y,u,w),c(k),l)
 def poly(p,k):d.polygon(p,c(k))
 def oval(x,y,w,h,k):d.ellipse((x-w,y-h,x+w,y+h),c(k))
 def glint(x,y,k='fff5bd'):
  box(x-1,y,3,1,k);box(x,y-2,1,5,k)
 # Deck, two depths of foundation and a broken waterline
 a,b,f,g,h=[
 '395267 324558 556371 1f3249 24354c',
 '21afbb 1992b2 62e1d7 176987 1e5779',
 '199a87 14817c 39c19b 175873 132f53',
 '70ae56 558e59 b7df61 32665d 22445a',
 '847275 716272 b1967c 484358 37334b',
 '298baf 247095 64e6d1 25527a 27385d',
 '6dab55 4f9660 a7db55 336463 243957',
 '6173bd 494d96 95defe 34336b 30285c'][t].split()
 def face(y,k):
  poly([(32,y-21),(63,y-10),(63,y+10),(32,y+21),(0,y+10),(0,y-10)],k)
 face(57,'101e39');face(55,h)
 poly([(0,51),(32,62),(32,75),(0,64)],g)
 for x in range(2,63,3):
  y=68-abs(x-32)*11//32
  box(x,y,R(1,2),R(2,6),pick([h,g,'193356']))
 face(49,'162941');face(48,f);face(47,a)
 for i in range(150):
  x=R(2,58);y=47+R(-1,1)*R(0,18-abs(32-x)//3)
  box(x,y,R(1,4),pick([1,1,2]),pick([b,b,f,a]))
 for x in range(1,63):
  y=67-abs(x-32)*11//32
  box(x,y,1,1,f)
  if t in [2,3,6] and R(0,4)==1:box(x,y,1,R(2,6),pick([a,f]))
 def leaf(x,y,s,colors):
  k,j,m,n=colors.split()
  oval(x,y,s,s*2//3,k);oval(x-1,y-2,s-1,s*2//3-1,j)
  oval(x-2,y-3,max(1,s-2),max(1,s//3),m)
  for i in range(s):
   box(x+R(1-s,s-2),y+R(-s//2,1),R(1,2),1,pick([m,j,n]))
  box(x-3,y-s//2-2,3,1,n)
 lime='164955 32865a 81c345 d6f46c'; mint='114255 138675 30cd94 b9fc8d';pink='893d74 cc5081 ff8591 ffe3aa'
 if t==0:
  for i in range(6):
   x=R(11,51);y=R(39,54);oval(x,y,6,2,'22364c')
   box(x-4,y-3,7,4,'1c2a40');box(x-3,y-4,6,3,pick(['87615c','596473','283c57']));box(x-3,y-4,4,1,'b18365')
  if v%3==0:
   for x,y in [(29,46),(39,48)]:
    oval(x,y,6,3,'112b40');box(x-5,y-12,11,12,'642f43');box(x-4,y-11,6,10,'c85a42')
    for k in [y-8,y-3]:box(x-5,k,11,2,'34354b');box(x-4,k,6,1,'899091')
    oval(x,y-12,5,2,'ee9b61');oval(x,y-12,4,1,'924240')
  elif v%3==1:
   for x in [22,33,44]:
    y=R(25,39);box(x-3,y,7,48-y,'212b42');box(x-2,y,3,47-y,'986555');box(x-2,y,5,2,'ed9357')
   box(17,39,26,10,'283249');box(17,39,26,2,'79515a')
   for x in range(20,42,5):box(x,43,2,2,'ffa656')
  else:
   poly([(14,39),(48,46),(40,52),(19,48)],'251f36');line(14,39,48,46,'cd7449',2)
   box(25,35,12,7,'9a5350');box(27,36,5,3,'25334a');box(32,25,2,10,'252e43');box(32,25,7,3,'ee7542')
 if t==1:
  for i in range(5):
   x=R(14,48);y=R(39,55);line(x-4,y,x+3,y,'9bfff1');box(x+3,y-1,4,1,'f8ffe2')
  for x,y in [(22,46),(36,37),(44,52)]:glint(x,y)
 if t in [2,5]:
  for i in range(12):
   x=R(13,50);y=R(43,55);z=R(6,20)
   oval(x,y,5,2,'165273')
   k,j=pick([('148856','79ee77'),('0e7061','41df96')]) if t==2 else pick([('c32d72','ff7692'),('c5524c','ffa467'),('8e4cad','ee9bff')])
   for dx in [-4,0,4]:
    y1=y-z+R(-3,5);line(x,y,x+dx,y1+3,k,3);box(x+dx-1,y1,3,5,j);box(x+dx-1,y1,2,2,'fff1a6')
  for i in range(7):box(R(13,49),R(22,39),1,2,'9dfffa')
 if t in [3,6,7]:
  for x,y in [(16,44),(38,41),(47,48),(24,52),(38,55)]:leaf(x,y,R(5,9),pick([mint,lime]))
  if t==7:
   poly([(30,52),(18,29),(31,7),(44,28)],'353063');poly([(31,48),(21,28),(31,10),(41,28)],'65e6f9')
   poly([(31,48),(31,10),(41,28)],'a977f6');line(22,28,40,28,'ffffff');glint(31,21)
  else:
   box(28,24,6,24,'432f45');box(29,24,2,23,'a95f42')
   line(31,41,42,28,'563647',3);line(29,36,21,27,'563647',3)
   for x,y,s in [(21,30,10),(40,30,10),(31,25,13),(30,17,9)]:
    leaf(x+R(-2,2),y+R(-3,3),s,pink if t==6 else pick([mint,lime]))
  for i in range(12):box(R(13,49),R(47,54),2,2,pick(['fff9ac','ffb38a','ffffff']))
 if t==4:
  for x in [22,38]:box(x,33,4,16,'45314b');box(x,36,2,13,'e68745')
  poly([(14,26),(48,31),(44,46),(10,41)],'222441')
  for u in range(4):
   for j in range(2):
    x=16+u*8-j*2;y=26+u+j*7
    poly([(x,y),(x+7,y+1),(x+5,y+7),(x-2,y+6)],'efaf70')
    poly([(x,y+1),(x+6,y+2),(x+4,y+6),(x-1,y+5)],pick(['364081','4b63af','2c3c78']))
  glint(41,31)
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
