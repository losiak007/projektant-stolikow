"""Dachy z chmury lasera: płaszczyzny -> mapa etykiet -> wielokąty z ostrymi krawędziami."""
import numpy as np
from scipy import ndimage as nd
from scipy.spatial import cKDTree
KR=.25
def plaszczyzna(P):
    c=P.mean(0); A=np.c_[P[:,:2]-c[:2],np.ones(len(P))]; s,*_=np.linalg.lstsq(A,P[:,2],rcond=None); return np.array([s[0],s[1],s[2]-s[0]*c[0]-s[1]*c[1]])
zp=lambda p,x,y: p[0]*x+p[1]*y+p[2]
def gora(P):
    """tylko wierzch: bez punktów na ścianach i pod okapem"""
    t=cKDTree(P[:,:2]); n=t.query_ball_point(P[:,:2],.4); return np.array([P[i,2].max()-P[k,2]<.55 for k,i in enumerate(n)])
def segmenty(P,rng,minp=18):
    """kolejne płaszczyzny: najlepsza z losowych próbek, tylko spójny kawałek"""
    t=cKDTree(P); _,nb=t.query(P,k=min(14,len(P))); Q=P[nb]; C=Q-Q.mean(1,keepdims=True); w,v=np.linalg.eigh(np.einsum('nki,nkj->nij',C,C)); n=v[:,:,0]; n*=np.sign(n[:,2:]+1e-9); gl=np.sqrt(np.maximum(w[:,0],0)/nb.shape[1]); L=np.zeros(len(P),int); PL=[]; wol=np.ones(len(P),bool); o=P[:,:2].min(0)-1; ij=((P[:,:2]-o)/.35).astype(int); sz=ij.max(0)+3; zle=0
    while wol.sum()>=minp and len(PL)<40 and zle<6:
        W=np.flatnonzero(wol&(gl<.09)&(n[:,2]>.25))
        if len(W)<minp//2: break
        s=rng.choice(W,min(90,len(W)),replace=False); nn=n[s]; d=np.abs((P[None,W]-P[s][:,None])@nn[:,:,None])[...,0]; ok=(d<.13)&((nn@n[W].T)>.96); k=np.argmax(ok.sum(1)); I=W[ok[k]]
        if len(I)<minp//2: zle+=1; continue
        for _ in range(3):
            p=plaszczyzna(P[I]); np_=np.array([-p[0],-p[1],1]); np_/=np.linalg.norm(np_); r=np.abs(P[:,2]-zp(p,P[:,0],P[:,1]))*np_[2]; J=np.flatnonzero(wol&(r<.14)&((n@np_>.9)|(gl>.09)|(r<.05)))
            if len(J)<minp: break
            m=np.zeros(sz,bool); m[ij[J,0],ij[J,1]]=1; lab,_n=nd.label(nd.binary_closing(np.pad(m,1),np.ones((3,3)))[1:-1,1:-1],np.ones((3,3))); l=lab[ij[J,0],ij[J,1]]; c=np.bincount(l,minlength=2); c[0]=0; J=J[l==c.argmax()]; I=J
        if len(J)<minp: zle+=1; wol[s[k]]=0; continue
        PL.append(plaszczyzna(P[I])); L[I]=len(PL); wol[I]=0
    return L,PL
def etykiety(P,L,PL,mask,o):
    """każde oczko dostaje płaszczyznę najbliższych punktów; granicę ciągłych połaci wyznacza ich przecięcie"""
    ny,nx=mask.shape; yy,xx=np.nonzero(mask); X=o[0]+(xx+.5)*KR; Y=o[1]+(yy+.5)*KR; m=L>0; t=cKDTree(P[m,:2]); lp=L[m]; d,i=t.query(np.c_[X,Y],k=min(7,m.sum())); d=d.reshape(len(X),-1); i=i.reshape(len(X),-1); G=np.zeros((len(X),len(PL)+1)); np.add.at(G,(np.arange(len(X))[:,None].repeat(i.shape[1],1),lp[i]),1/(d+.12)); E=np.zeros(mask.shape,int); E[yy,xx]=G.argmax(1)
    for _ in range(4):                                     # wygładzenie: większość w otoczeniu
        S=np.stack([nd.uniform_filter((E==k).astype('f4'),5,mode='constant') for k in range(len(PL)+1)]); S[0]=-1; E=np.where(mask,S.argmax(0),0)
    for k in range(1,len(PL)+1):                           # drobne odpryski oddajemy sąsiadom
        lab,n=nd.label(E==k)
        if n:
            c=np.bincount(lab.ravel()); c[0]=0
            for q in range(1,n+1):
                if c[q]*KR*KR<1.1 or (q!=c.argmax() and c[q]*KR*KR<2):
                    z=lab==q; b=nd.binary_dilation(z)&~z; s=E[b]; s=s[s>0]
                    if len(s): E[z]=np.bincount(s).argmax()
    return E
def luki(E):
    """łamane graniczne na siatce: (lista węzłów [r,c], lewa etykieta, prawa etykieta)"""
    H,W=E.shape; F=np.pad(E,1); S={}
    def dodaj(a,b,l,p): S.setdefault(a,[]).append((b,l,p)); S.setdefault(b,[]).append((a,p,l))
    for r in range(H+1):
        for c in range(W):
            u,d=F[r,c+1],F[r+1,c+1]                      # krawędź pozioma od (r,c) do (r,c+1): nad u, pod d
            if u!=d: dodaj((r,c),(r,c+1),d,u)
    for r in range(H):
        for c in range(W+1):
            a,b=F[r+1,c],F[r+1,c+1]                      # pionowa od (r,c) do (r+1,c): idąc w dół po lewej jest b
            if a!=b: dodaj((r,c),(r+1,c),a,b)
    wez={k for k,v in S.items() if len(v)!=2 or {v[0][1],v[0][2]}!={v[1][1],v[1][2]}}; uz=set(); A=[]
    def idz(a,b,l,p):
        T=[a,b]; uz.add((a,b)); uz.add((b,a))
        while T[-1] not in wez and T[-1]!=T[0]:
            q=[x for x in S[T[-1]] if x[0]!=T[-2]][0][0]; uz.add((T[-1],q)); uz.add((q,T[-1])); T.append(q)
        A.append((T,l,p))
    for k in sorted(wez):
        for b,l,p in S[k]:
            if (k,b) not in uz: idz(k,b,l,p)
    for k in sorted(S):
        for b,l,p in S[k]:
            if (k,b) not in uz: idz(k,b,l,p)
    return A,wez
def dp(P,tol):
    n=len(P); K={0,n-1}; st=[(0,n-1)]
    while st:
        a,b=st.pop()
        if b-a<2: continue
        u=P[b]-P[a]; l=np.hypot(*u); Q=P[a+1:b]-P[a]; d=np.abs(Q[:,0]*u[1]-Q[:,1]*u[0])/l if l>1e-9 else np.hypot(*Q.T); i=d.argmax()
        if d[i]>tol: K.add(a+1+i); st+=[(a,a+1+i),(a+1+i,b)]
    return sorted(K)
def wielokaty(E,PL,o,kat):
    """pierścienie dla każdej etykiety; wierzchołki wspólne, więc między połaciami nie ma szpar"""
    A,wez=luki(E); W={}; LN={}; ARK=[]
    xy=lambda n: np.array([o[0]+n[1]*KR,o[1]+n[0]*KR],float)
    for T,l,p in A:
        Q=np.array([xy(t) for t in T]); zam=T[0]==T[-1] and T[0] not in wez
        if zam:                                           # pętla bez węzłów: zaczynamy od rogu
            i=np.argmax(((Q-Q.mean(0))**2).sum(1)); T=T[i:-1]+T[:i+1]; Q=np.roll(Q[:-1],-i,0); Q=np.r_[Q,Q[:1]]; h=len(Q)//2; j=np.argmax(((Q-Q[0])**2).sum(1)); K=dp(Q[:j+1],.33); K=K+[j+q for q in dp(Q[j:],.33)[1:]]
        else: K=dp(Q,.33)
        # prosta przecięcia dwóch połaci
        lin=None
        if l and p:
            a,b=PL[l-1],PL[p-1]; dz=np.abs(zp(a,*Q.T)-zp(b,*Q.T)); g=a[:2]-b[:2]; gg=np.hypot(*g)
            if gg>.12:
                n=g/gg; c=(b[2]-a[2])/gg; od=np.abs(Q@n-c)
                if np.median(od)<.45: lin=(n,c,3.); K=[0,len(Q)-1] if od.max()<1.0 or len(Q)<10 else K
        seg=[]
        for a,b in zip(K,K[1:]):
            S=Q[a:b+1]; mid=(S[1:]+S[:-1])/2; c0=mid.mean(0); u=S[-1]-S[0]; dl=np.hypot(*u)
            if lin is not None and np.median(np.abs(mid@lin[0]-lin[1]))<.45: ln=lin
            else:
                if len(mid)>3: w,v=np.linalg.eigh(np.cov((mid-c0).T)); n=v[:,0]
                else: n=np.array([-u[1],u[0]])/max(dl,1e-9)
                f=np.degrees(np.arctan2(n[1],n[0]))-kat; q=round(f/90)*90
                if dl>.7 and abs(f-q)<(10 if dl<4 else 6): f=np.radians(q+kat); n=np.array([np.cos(f),np.sin(f)])
                ln=(n,float(mid@n@np.ones(len(mid))/len(mid)),min(dl,3.))
            seg.append(ln); LN.setdefault(T[a],[]).append(ln); LN.setdefault(T[b],[]).append(ln)
        ARK.append(([T[k] for k in K],l,p))
    for k,L in LN.items():
        x0=xy(k); M=np.eye(2)*.04; b=.04*x0
        for n,c,w in L: M=M+w*np.outer(n,n); b=b+w*c*n
        x=np.linalg.solve(M,b); d=np.hypot(*(x-x0)); W[k]=x if d<.9 else x0+(x-x0)*.9/d
    # pierścienie: łuki tak skierowane, żeby etykieta była po lewej
    R={}
    for K,l,p in ARK:
        if l: R.setdefault(l,[]).append(K)
        if p: R.setdefault(p,[]).append(K[::-1])
    WY={}
    for e,L in R.items():
        start={}; [start.setdefault(q[0],[]).append(q) for q in L]; out=[]
        while start:
            k=next(iter(start)); r=[]; c=k
            while c in start:
                M=start[c]; q=M.pop(0) if len(M)==1 or not r else M.pop(wybierz(r,M,W))
                if not M: del start[c]
                r+=q[:-1]; c=q[-1]
                if c==k: break
            if len(r)>2: out.append(r)
        WY[e]=out
    return W,WY,ARK
def wybierz(r,M,W):                                        # przy styku narożnikami skręcamy tak, żeby nie sklejać dwóch kawałków
    a=np.arctan2(*(W[r[-1]]-W[M[0][0]])[::-1]); k=[(np.arctan2(*(W[m[1]]-W[m[0]])[::-1])-a)%(2*np.pi) for m in M]; return int(np.argmin([x if x>1e-6 else 9 for x in k]))
def pole(R): x,y=R[:,0],R[:,1]; return float((x*np.roll(y,-1)-np.roll(x,-1)*y).sum()/2)
def kierunek(P,mask):
    """główny kierunek budynku z brzegu maski (mod 90)"""
    e=mask&~nd.binary_erosion(mask,np.ones((3,3))); y,x=np.nonzero(e); q=np.c_[x,y]*KR; naj=(0,0)
    for f in np.arange(0,90,1.):
        c,s=np.cos(np.radians(f)),np.sin(np.radians(f)); h=0
        for a in (q@[c,s],q@[-s,c]): b=np.bincount(((a-a.min())/.25).astype(int)).astype(float); b=b+np.r_[b[1:],0]; h+=(b**2).sum()
        if h>naj[0]: naj=(h,f)
    return naj[1]
def budynek(P,rng):
    """P: punkty klasy budynek z jednego skupiska"""
    m=gora(P); P=P[m]
    if len(P)<40: return None
    o=np.floor(P[:,:2].min(0)*4)/4-1; sz=np.ceil((P[:,:2].max(0)-o)/KR).astype(int)+4; M=np.zeros((sz[1],sz[0]),bool); ij=((P[:,:2]-o)/KR).astype(int); M[ij[:,1],ij[:,0]]=1; M=nd.binary_closing(M,nd.iterate_structure(nd.generate_binary_structure(2,1),3)); M=nd.binary_opening(M,np.ones((3,3))); M=nd.binary_fill_holes(M)
    lab,n=nd.label(M)
    if not n: return None
    c=np.bincount(lab.ravel()); c[0]=0; M=np.isin(lab,np.flatnonzero(c*KR*KR>5)); 
    if M.sum()*KR*KR<6: return None
    L,PL=segmenty(P,rng)
    if not PL: return None
    E=etykiety(P,L,PL,M,o); kat=kierunek(P,M); W,WY,ARK=wielokaty(E,PL,o,kat)
    # kominy: małe grupki wyraźnie nad połacią
    ii=((P[:,:2]-o)/KR).astype(int); e=E[ii[:,1].clip(0,E.shape[0]-1),ii[:,0].clip(0,E.shape[1]-1)]; PA=np.array([[0,0,-1e9]]+PL); h=P[:,2]-(PA[e,0]*P[:,0]+PA[e,1]*P[:,1]+PA[e,2]); K=[]; nd_odl=nd.distance_transform_edt(E>0); Z=np.flatnonzero((e>0)&(h>.35)&(h<3))
    if len(Z)>2:
        t=cKDTree(P[Z,:2]); g=np.arange(len(Z))
        for a,b in t.query_pairs(.45): g[g==g[b]]=g[a]
        for q in np.unique(g):
            z=Z[g==q]; r=np.radians(kat); u=np.array([[np.cos(r),np.sin(r)],[-np.sin(r),np.cos(r)]]); s=P[z,:2]@u.T; a,b=s.min(0),s.max(0); w=b-a
            m=((a+b)/2)@u; j=((m-o)/KR).astype(int); wn=nd_odl[min(j[1],E.shape[0]-1),min(j[0],E.shape[1]-1)]*KR; H=float(np.percentile(P[z,2],85)); hh=float(np.percentile(h[z],85))
            if len(z)>=4 and w.max()<2.2 and w.min()<1.1 and wn>.75 and .4<hh<2.6 and w.max()<hh*2.5+.6: w=np.maximum(w,.35)+.08; K.append((*m,*w,r,H,H-hh-.5))
    return dict(o=o,E=E,PL=PL,W=W,WY=WY,ARK=ARK,kat=kat,kom=K,M=M)
