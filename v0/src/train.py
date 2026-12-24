"""Train the local decoder on simple industrial shells, independent of function."""
import math, numpy as np, base64, io
from PIL import Image,ImageDraw
from pathlib import Path

def art(t,v):
 # Luminance encodes the material ramp. All forms share one deck anchor.
 im=Image.new('RGBA',(64,80));d=ImageDraw.Draw(im)
 def tone(k):return (k,k,k,255)
 def box(x,y,w,h,k):d.rectangle((x,y,x+w-1,y+h-1),tone(k))
 def poly(p,k):d.polygon(p,tone(k))
 def drum(x,y,r,h):
  def lid(y,k):d.ellipse((x-r,y-r//2,x+r,y+r//2),tone(k))
  lid(y,33);box(x-r,y-h,2*r+1,h,65)
  box(x-r+1,y-h,r+2,h,140);box(x-r+3,y-h,2,h,174)
  lid(y-h,226)
 def block(x,y,r,h):
  q=r//2
  poly([(x-r,y-h),(x-r,y),(x,y+q),(x,y-h+q)],145)
  poly([(x+r,y-h),(x+r,y),(x,y+q),(x,y-h+q)],72)
  poly([(x,y-h-q),(x+r,y-h),(x,y-h+q),(x-r,y-h)],225)
  d.line((x-r,y-h,x,y-h+q),tone(250))
 x=32;y=66
 # Periodic changes of proportion are small to preserve crisp edges.
 a=round(2*math.cos(math.pi*v/4));b=round(2*math.sin(math.pi*v/4))
 if t==0:block(x,y,12+a,16+b)
 if t==1:drum(x,y,11+a,17+b)
 if t==2:
  block(x,y,13,7);block(x+a,y-7,8,11+b)
 if t==3:
  block(x,y,13,5);drum(x-a,y-5,8,10+b)
 if t==4:
  block(x-5,y-2,8,16+a);block(x+6,y,7,11+b)
 if t==5:
  drum(x,y,12,6);block(x+a,y-6,8,11+b)
 if t==6:
  block(x,y,13,6);block(x-a,y-6,11,4);block(x+a,y-10,6,9+b)
 if t==7:
  drum(x-5,y-1,7,17+a);drum(x+6,y+1,6,12+b)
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
Path(__file__).with_name('model.js').open('w').write("const weights='data:image/png;base64,"+base64.b64encode(b.getvalue()).decode()+"';")
