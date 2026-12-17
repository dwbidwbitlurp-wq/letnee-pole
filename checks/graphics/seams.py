import os,itertools,sys,io,json,base64
os.environ['OPENBLAS_NUM_THREADS']='1'
from pathlib import Path
from PIL import Image
import numpy as np
from scipy.ndimage import map_coordinates,gaussian_filter
for v in [1,2,4]:
 p=Path(sys.argv[1])/('panorama-%s.js'%v);s=p.read_text();obj=json.loads(s[s.index(' = {"')+3:s.rindex(';')]);faces=[]
 for b in obj['faces']:
  im=np.asarray(Image.open(io.BytesIO(base64.b64decode(b.split(',')[1]))).convert('RGB')).astype('float32');faces.append(gaussian_filter(im,(1.4,1.4,0)))
 def sample(f,d):
  x,y,z=d;u,ww=[(x/-z,-y/abs(z)),(-x/z,-y/z),(z/x,-y/np.abs(x)),(z/x,-y/np.abs(x)),(x/np.abs(y),-z/y),(x/np.abs(y),-z/y)][f]
  im=faces[f];n=im.shape[0];k=n/(2*np.tan(np.deg2rad(obj['fov'])/2));xx=(n-1)*.5+k*u;yy=(n-1)*.5+k*ww
  return np.stack([map_coordinates(im[:,:,q],[yy,xx],order=1) for q in range(3)],axis=1)
 fs={(0,1):2,(0,-1):3,(1,1):4,(1,-1):5,(2,1):1,(2,-1):0};pairs=[]
 for a,b in itertools.combinations(range(3),2):
  c=3-a-b
  for s,t in itertools.product([-1,1],repeat=2):
   dirs=np.empty((3,1000));dirs[a]=s;dirs[b]=t;dirs[c]=np.linspace(-.97,.97,1000)
   f,g=fs[a,s],fs[b,t];delta=np.mean(np.abs(sample(f,dirs)-sample(g,dirs)),axis=1);pairs.append(delta)
   print(v,f,g,'p50,p90',np.round(np.percentile(delta,[50,90]),1))
 d=np.concatenate(pairs);print('VIEW',v,'all edge channels p50,p90,p99',np.round(np.percentile(d,[50,90,99]),1), 'above 35/255',np.mean(d>35))
