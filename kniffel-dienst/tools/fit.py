import numpy as np, itertools, json
V=np.fromfile('/tmp/v.bin','<f4').reshape(8192,64)
rng=np.random.default_rng(1)
# plausible states: u drawn from typical counts in the closed upper boxes
M=[];U=[]
for m in range(8192):
    n=40
    cl=[i for i in range(6) if not m>>i&1]
    u=np.zeros(n,int)
    for i in cl: u+= (i+1)*rng.choice([0,1,2,3,4,5],n,p=[.03,.12,.33,.35,.15,.02])
    M+= [m]*n; U+=list(np.minimum(u,63))
M=np.array(M);U=np.array(U)
def feats(M,U):
    b=((M[:,None]>>np.arange(13))&1).astype(float)
    F=[np.ones(len(M))]+[b[:,i] for i in range(13)]+[b[:,i]*b[:,j] for i,j in itertools.combinations(range(13),2)]
    k=b[:,:6].sum(1).astype(int); cap=(b[:,:6]*np.arange(1,7)).sum(1)
    x=np.where(U>=63,0,np.where(cap>0,(63-U)/np.maximum(cap,1),5)); x=np.clip(x,0,5)*2
    lo=np.minimum(x.astype(int),9);fr=x-lo
    B=np.zeros((len(M),77));r=np.arange(len(M))
    B[r,k*11+lo]+=1-fr;B[r,k*11+lo+1]+=fr
    return np.column_stack(F+[B])
F=feats(M,U);y=V[M,U]
cnt=np.array([bin(m).count('1') for m in M]);w=1/np.sqrt(np.array([__import__('math').comb(13,c) for c in cnt]))
A=F*w[:,None];sol=np.linalg.solve(A.T@A+1e-3*np.eye(F.shape[1]),A.T@(y*w))
e=F@sol-y
print('rmse w',np.sqrt((e**2*w**2).sum()/(w**2).sum()))
for c in range(0,14): s=cnt==c;print(c,round(float(np.sqrt((e[s]**2).mean())),2),end=' | ')
json.dump([round(float(x)*10) for x in sol],open('/tmp/model.json','w'),separators=(',',':'))
print(len(sol),open('/tmp/model.json').read())
