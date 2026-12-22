/* Cartes 3D de TSAGRO France : la France en relief et le globe.
   Aucune bibliothèque. Données : carte3d.json (contours, fleuves, positions), carte3d-relief.webp (altitudes), carte3d-ombre.webp (ombres).
   TSA3D.france(el, choisir, secours) et TSA3D.globe(el, choisir, secours) rendent une promesse ; en cas d'échec, la page garde ses cartes 2D. */
window.TSA3D=(function(){
'use strict';
const R=Math.PI/180,still=matchMedia('(prefers-reduced-motion:reduce)').matches,mix=(a,b,k)=>a+(b-a)*k;
const mk=(gl,v,f)=>{const p=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,'precision highp float;'+f]]){const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))console.error(gl.getShaderInfoLog(o));gl.attachShader(p,o)}gl.linkProgram(p);return p};
const buffer=(gl,d)=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(d),gl.STATIC_DRAW);return b};
/* boucle d'animation : active seulement quand la carte est à l'écran */
function loop(el,step){let on=false,last=0;const f=n=>{if(!on)return;const dt=Math.min(.05,(n-last)/1000||.016);last=n;step(dt);requestAnimationFrame(f)};
 let seen=false;const sync=()=>{const w=seen&&!document.hidden;if(w&&!on){on=true;last=performance.now();requestAnimationFrame(f)}else if(!w)on=false};
 new IntersectionObserver(e=>{seen=e[e.length-1].isIntersecting;sync()}).observe(el);document.addEventListener('visibilitychange',sync)}
/* glisser + toucher, commun aux deux cartes */
function drag(cv,o){let h=false,x=0,y=0,m=0;cv.addEventListener('pointerdown',e=>{h=true;m=0;x=e.clientX;y=e.clientY;cv.setPointerCapture(e.pointerId);cv.classList.add('drag');o.hold(true)});
 cv.addEventListener('pointermove',e=>{const r=cv.getBoundingClientRect();if(!h){if(e.pointerType==='mouse')cv.classList.toggle('hit',o.over(e.clientX-r.left,e.clientY-r.top));return}const a=e.clientX-x,b=e.clientY-y;m+=Math.abs(a)+Math.abs(b);o.move(a,b);x=e.clientX;y=e.clientY});
 const u=e=>{if(!h)return;h=false;cv.classList.remove('drag');o.hold(false);if(e.type==='pointerup'&&m<8){const r=cv.getBoundingClientRect();o.tap(e.clientX-r.left,e.clientY-r.top)}};cv.addEventListener('pointerup',u);cv.addEventListener('pointercancel',u);cv.addEventListener('pointerleave',()=>o.over(-1,-1))}
function place(list,W,H){const box=[];for(const t of list){let ok=t.v;const b=[t.x,t.y,t.x+t.w,t.y+t.h];if(ok&&(b[0]<4||b[1]<4||b[2]>W-4||b[3]>H-34||box.some(o=>b[0]<o[2]+2&&b[2]>o[0]-2&&b[1]<o[3]+2&&b[3]>o[1]-2)))ok=false;if(ok)box.push(b);t.e.style.opacity=ok?1:0;t.e.style.transform=`translate(${t.x}px,${t.y}px)`}}


let data=null;const load=()=>data||(data=fetch('carte3d.json').then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).catch(e=>{data=null;throw e}));
let lib=null;const build=D3=>{if(lib)return lib;
/* ---------- France en relief réel (altitudes SRTM30+) ---------- */
const mapXY=(lo,la)=>lo>50?[-.7+(lo-55.53)*.933*3/5.6,-.7+(la+21.12)*3/5.6]:[(lo-2.2)*Math.cos(46.4*R)/5.6,(la-46.2)/5.6];
const inPoly=(p,x,y)=>{let c=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const a=p[i],b=p[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])c=!c}return c};
const FR=D3.t3.regions,T3=D3.t3,regAt=(x,y)=>FR.findIndex(r=>r.p.some(p=>inPoly(p,x,y)));
const BOX=FR.map(r=>{const q=r.p.reduce((a,b)=>a.length>b.length?a:b),X=q.map(p=>p[0]),Y=q.map(p=>p[1]),a=Math.min(...X),b=Math.max(...X),c=Math.min(...Y),d=Math.max(...Y);return {x:(a+b)/2,y:(c+d)/2,w:(b-a)/2,h:(d-c)/2}});
const loadImg=s=>new Promise((ok,no)=>{const i=new Image;i.onload=()=>ok(i);i.onerror=no;i.src=s});
const DEM=Promise.all([loadImg('carte3d-relief.webp'),loadImg('carte3d-ombre.webp')]);
const EX=.125,NEAR=.02,FAR=12;
const NOISE=`float hs(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}`;
const CAMGL=`uniform vec4 rot;uniform vec3 tgt;uniform vec4 pj;uniform sampler2D hm;
float ht(vec2 p){float v=texture2D(hm,vec2(p.x,-p.y)*.5+.5).r;return ${EX}*pow(v,1.64);}
uniform float isl;
vec4 cam0(vec3 p){p-=tgt;float X=p.x*rot.x-p.y*rot.y,Y=p.x*rot.y+p.y*rot.x,V=Y*rot.z+p.z*rot.w,Z=p.z*rot.z-Y*rot.w,w=pj.z-Z;return vec4(X*pj.x,V*pj.y+pj.w*w,w*${((FAR+NEAR)/(FAR-NEAR)).toFixed(6)}-${(2*FAR*NEAR/(FAR-NEAR)).toFixed(6)},w);}
/* isl : 0 = France seule, 1 = La Réunion seule */
vec4 cam(vec3 p){return abs(step(p.x,-.53)*step(p.y,-.45)-isl)>.5?vec4(2.,2.,2.,1.):cam0(p);}`;

const cen=k=>{const q=FR[k].p.reduce((a,b)=>a.length>b.length?a:b);let A=0,X=0,Y=0;q.forEach((a,i)=>{const b=q[(i+1)%q.length],c=a[0]*b[1]-b[0]*a[1];A+=c;X+=(a[0]+b[0])*c;Y+=(a[1]+b[1])*c});return [X/3/A,Y/3/A]};
function Terrain(root,pick,bad){
 const onPick=(i,j)=>pick(i<0?'':FR[i].n,j>=0?P[j].t:'');
 const cv=root.querySelector('canvas'),tg=root.querySelector('.tags'),gl=cv.getContext('webgl',{antialias:true,alpha:true});
 let W=1,H=1,dpr=1,cap=2,slow=0,sel=-1,city=-1,held=false,idle=9,t=0,ready=false,hd=null,HN=1,focus=0,draw=()=>{},setMask=()=>{};
 const RE=FR.findIndex(r=>r.n==='La Réunion'),ins=root.querySelector('.inset');let isl=0,swap=false,V0=null;
 const F=2.7,home=(q=isl)=>{const a=W/H;return q?{x:-.705,y:-.715,yaw:.25,pit:.92,d:Math.max(.17*F/a,.15*F)+.24}:{x:.045,y:-.05,yaw:-.10,pit:.76,d:Math.max(1.05*F/a+.12,F*.80+.3)}};
 const c={x:0,y:0,yaw:-.5,pit:.35,d:6},g={x:0,y:0,yaw:.2,pit:.86,d:4};
 const hAt=(x,y)=>{if(!hd)return 0;const u=Math.max(0,Math.min(HN-1,((x*.5+.5)*HN)|0)),v=Math.max(0,Math.min(HN-1,((-y*.5+.5)*HN)|0));return EX*Math.pow(hd[(v*HN+u)*4]/255,1.64)};
 const lift=()=>isl?.04:W/H<1?.13:.05;
 const proj=(x,y,z)=>{x-=c.x;y-=c.y;z-=.02;const cy=Math.cos(c.yaw),sy=Math.sin(c.yaw),cp=Math.cos(c.pit),sp=Math.sin(c.pit),X=x*cy-y*sy,Y=x*sy+y*cy,V=Y*cp+z*sp,Z=z*cp-Y*sp,w=c.d-Z;return [W/2*(1+X*F/(W/H)/w),H/2*(1-V*F/w-lift()),w]};
 const reg=(x,y)=>{const i=regAt(x,y);return (i===RE)===!!isl?i:-1};
 const unproj=(px,py)=>{const a=(px/W*2-1)*(W/H)/F,b=((1-py/H*2)-lift())/F,cp=Math.cos(c.pit),sp=Math.sin(c.pit);let z=.03,X=0,Y=0;for(let i=0;i<5;i++){const k=z-.02;/* V=b*w, w=d-Z */const y=(b*(c.d-k*cp)-k*sp)/(cp-b*sp),w=c.d-(k*cp-y*sp),x=a*w,cy=Math.cos(c.yaw),sy=Math.sin(c.yaw);X=x*cy+y*sy+c.x;Y=-x*sy+y*cy+c.y;z=hAt(X,Y)}return [X,Y]};

 if(!gl)throw Error('webgl');
 cv.addEventListener('webglcontextlost',e=>{e.preventDefault();ready=false;bad()});
 DEM.then(([ih,is])=>{
  const k=document.createElement('canvas');HN=k.width=k.height=ih.width;const kx=k.getContext('2d',{willReadFrequently:true});kx.drawImage(ih,0,0);hd=kx.getImageData(0,0,HN,HN).data;
  const tex=(u,src,mip)=>{const x=gl.createTexture();gl.activeTexture(gl.TEXTURE0+u);gl.bindTexture(gl.TEXTURE_2D,x);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src);for(const[a,b]of[[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_MIN_FILTER,mip?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,a,b);if(mip)gl.generateMipmap(gl.TEXTURE_2D)};
  const shape=(n,rs,blur)=>{const e=document.createElement('canvas');e.width=e.height=n;const x=e.getContext('2d');x.fillStyle='#000';x.fillRect(0,0,n,n);x.fillStyle=x.strokeStyle='#fff';x.lineWidth=n*.0012;for(const r of rs)for(const p of r.p){x.beginPath();p.forEach((q,i)=>x[i?'lineTo':'moveTo']((q[0]*.5+.5)*n,(-q[1]*.5+.5)*n));x.closePath();x.fill();if(!blur)x.stroke()}return e};
  tex(0,k);tex(1,is);tex(2,shape(2048,FR));tex(3,shape(64,FR,1),1);tex(4,shape(4,[]));
  setMask=i=>{gl.activeTexture(gl.TEXTURE4);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,shape(1024,[FR[i]],1));line.sel=i<0?0:line.of[i]};
  /* sol : grille limitée à la France */
  const N=W<700?260:340,ext=gl.getExtension('OES_element_index_uint'),n=ext?N:180,V=[],I=[],id=new Map();
  const cell=2/n,in2=new Uint8Array((n+1)*(n+1)),mk1=shape(n+1,FR).getContext('2d').getImageData(0,0,n+1,n+1).data;for(let i=0;i<in2.length;i++)in2[i]=mk1[i*4]>8;
  const vx=(i,j)=>{const q=j*(n+1)+i;if(!id.has(q)){id.set(q,V.length/2);V.push(i*cell-1,1-j*cell)}return id.get(q)};
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const q=j*(n+1)+i;let near=0;for(let a=-1;a<=2;a++)for(let b=-1;b<=2;b++)near|=in2[q+a*(n+1)+b]||0;if(near){const a=vx(i,j),b=vx(i+1,j),e=vx(i,j+1),f=vx(i+1,j+1);I.push(a,e,b,b,e,f)}}
  const idx=gl.createBuffer(),IA=ext?new Uint32Array(I):new Uint16Array(I);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,idx);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,IA,gl.STATIC_DRAW);const vb=buffer(gl,V);
  /* tranche : bord de la France jusqu'au socle */
  const SW=[];for(const l of T3.outer){let L=0;const A=l.reduce((s,p,i)=>{const q=l[(i+1)%l.length];return s+p[0]*q[1]-q[0]*p[1]},0)>0?1:-1;for(let i=0;i<l.length-1;i++){const a=l[i],b=l[i+1],d=Math.hypot(b[0]-a[0],b[1]-a[1])||1e-6,m=Math.ceil(d/.008);for(let s=0;s<m;s++){const p=[mix(a[0],b[0],s/m),mix(a[1],b[1],s/m)],q=[mix(a[0],b[0],(s+1)/m),mix(a[1],b[1],(s+1)/m)],nx=A*(b[1]-a[1])/d,ny=-A*(b[0]-a[0])/d,e=L+d/m;for(const[o,z,u]of[[p,0,L],[q,0,e],[q,1,e],[p,0,L],[q,1,e],[p,1,L]])SW.push(o[0],o[1],z,nx,ny,u);L=e}}}
  const sb=buffer(gl,SW);
  /* tracés posés sur le relief : rubans d'épaisseur constante à l'écran */
  const ribbon=(ls,step)=>{const o=[];for(const l0 of ls){const l=[];for(let i=0;i<l0.length-1;i++){const a=l0[i],b=l0[i+1],m=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/step));for(let s=0;s<m;s++)l.push([mix(a[0],b[0],s/m),mix(a[1],b[1],s/m)])}l.push(l0[l0.length-1]);let L=0;
   for(let i=0;i<l.length-1;i++){const a=l[i],b=l[i+1],p=l[i-1]||[2*a[0]-b[0],2*a[1]-b[1]],q=l[i+2]||[2*b[0]-a[0],2*b[1]-a[1]],e=L+Math.hypot(b[0]-a[0],b[1]-a[1]);const A=s=>[a[0],a[1],b[0]-p[0],b[1]-p[1],s,L],B=s=>[b[0],b[1],q[0]-a[0],q[1]-a[1],s,e];o.push(...A(-1),...A(1),...B(1),...A(-1),...B(1),...B(-1));L=e}}return o};
  const mkL=(ls,st)=>{const d=ribbon(ls,st);return [buffer(gl,d),d.length/6]};
  const line={in:mkL(T3.inner,.006),out:mkL(T3.outer,.006),riv:mkL(T3.riv,.006),sel:0,of:FR.map(r=>mkL(r.p.map(p=>[...p,p[0]]),.006))};
  /* programmes */
   const pg=mk(gl,`attribute vec2 a;varying vec2 p;varying float z;${CAMGL}void main(){p=a;z=ht(a);gl_Position=cam(vec3(a,z));}`,`varying vec2 p;varying float z;uniform sampler2D hm,sd,ma,sm;uniform float son,zoom;${NOISE}
float h(vec2 q){float v=texture2D(hm,vec2(q.x,-q.y)*.5+.5).r;return ${EX}*pow(v,1.64);}
void main(){vec2 uv=vec2(p.x,-p.y)*.5+.5;if(texture2D(ma,uv).r<.5)discard;
 float v=texture2D(hm,uv).r,alt=v*v*4810.,e=.0032;
 vec2 G=vec2(h(p+vec2(e,0.))-h(p-vec2(e,0.)),h(p+vec2(0.,e))-h(p-vec2(0.,e)))/(2.*e);
 float slope=length(G),near=smoothstep(.0,1.,zoom);
 float b0=fbm(p*26.),b1=fbm(p*90.+7.),b2=fbm(p*300.+3.);
 /* micro-relief : plus fort en montagne */
 float mE=.0012,rg=.25+min(slope*1.6,1.6);vec2 mg=vec2(fbm((p+vec2(mE,0.))*150.)-fbm((p-vec2(mE,0.))*150.),fbm((p+vec2(0.,mE))*150.)-fbm((p-vec2(0.,mE))*150.));
 vec3 n=normalize(vec3(-G*1.9-mg*rg*.6,1.));
 /* parcelles agricoles */
 vec2 fq=mat2(.94,.34,-.34,.94)*p*mix(120.,210.,near)+vec2(b0*2.2,b1*1.2);vec2 fi=floor(fq);float fr=hs(fi),fs=hs(fi+9.1);vec2 fe=abs(fract(fq)-.5);float hedge=smoothstep(.40,.49,max(fe.x,fe.y));
 vec3 field=mix(vec3(.36,.52,.17),vec3(.60,.68,.27),fr);field=mix(field,vec3(.70,.66,.36),step(.80,fs)*.75);field=mix(field,vec3(.26,.42,.13),step(fs,.25)*.7);
 field*=.93+.10*sin((fq.x*(fr>.5?1.:0.)+fq.y*(fr>.5?0.:1.))*34.)*near;field=mix(field,vec3(.13,.24,.08),hedge*.55);
 vec3 forest=mix(vec3(.07,.17,.055),vec3(.17,.31,.09),b2*.9+b1*.3);
 float wood=smoothstep(.50,.60,b0*.62+b1*.30+smoothstep(.10,.55,slope)*.28+smoothstep(350.,1100.,alt)*.12);
 vec3 col=mix(field,forest,wood);
 vec3 alp=mix(vec3(.30,.43,.15),vec3(.47,.52,.24),b1);col=mix(col,alp,smoothstep(1350.,1800.,alt+b1*500.-250.));
 vec3 rock=mix(vec3(.36,.33,.28),vec3(.57,.54,.48),b2);col=mix(col,rock,max(smoothstep(1.0,1.9,slope+b2*.5)*.75,smoothstep(1850.,2350.,alt+b1*600.-300.)));
 col=mix(col,vec3(.95,.97,1.),smoothstep(2250.,2750.,alt+b1*700.-350.+n.y*160.));
 vec3 L=normalize(vec3(-.60,.52,.62));float d=max(dot(n,L),0.),s=texture2D(sd,uv).r;
 col*=(.36+vec3(1.16,1.10,.95)*d*1.08)*mix(.55,1.20,s)+vec3(.02,.035,.05);
 if(son>0.){float k=texture2D(sm,uv).r;vec3 off=mix(vec3(dot(col,vec3(.3,.6,.1))),col,.35)*.60;col=mix(col,mix(off,col*1.10+vec3(.015,.03,0.),k),son);}
 gl_FragColor=vec4(pow(col,vec3(.90)),1.);}`);
  const ps=mk(gl,`attribute vec3 a;attribute vec3 b;varying vec3 q;varying float l;${CAMGL}void main(){float z=mix(-.085,ht(a.xy),a.z);q=vec3(b.z,z,a.z);vec2 n=vec2(b.x*rot.x-b.y*rot.y,b.x*rot.y+b.y*rot.x);l=.5+.5*dot(n,normalize(vec2(-.7,-.7)));gl_Position=cam(vec3(a.xy,z));}`,`varying vec3 q;varying float l;${NOISE}void main(){float s=fbm(vec2(q.x*26.,q.y*110.)),r=fbm(vec2(q.x*140.,q.y*30.));vec3 c=mix(vec3(.050,.085,.085),vec3(.155,.19,.175),s*.8+r*.35);c+=vec3(.05,.06,.045)*smoothstep(.45,.55,fract(q.y*46.+s*1.6))*.5;c=mix(c,vec3(.20,.15,.085),smoothstep(-.012,.004,q.y)*.8);gl_FragColor=vec4(c*(.40+.85*l)*(.55+.45*smoothstep(-.085,.0,q.y)),1.);}`);
  const pl=mk(gl,`attribute vec4 a;attribute vec2 b;uniform vec3 st;uniform float asp;varying vec3 u;${CAMGL}void main(){float z=ht(a.xy)+.0016;vec4 c=cam(vec3(a.xy,z));vec2 d=normalize(a.zw)*.002;vec4 e=cam(vec3(a.xy+d,z));vec2 k=(e.xy/e.w-c.xy/c.w)*vec2(asp,1.);k=length(k)>1e-7?normalize(k):vec2(1.,0.);vec2 o=vec2(-k.y/asp,k.x)*b.x*st.x;c.xy+=o*c.w;c.z-=st.z*c.w;u=vec3(b,0.);gl_Position=c;}`,`varying vec3 u;uniform vec4 col;uniform vec2 dash;void main(){float a=1.-smoothstep(.62,1.,abs(u.x));if(dash.x>0.)a*=smoothstep(.0,.12,.60-abs(fract(u.y/dash.x)-.5)*1.0-.26);gl_FragColor=vec4(col.rgb,1.)*col.a*a;}`);
  const pq=mk(gl,`attribute vec2 a;varying vec2 p;${CAMGL}void main(){p=a*1.7;gl_Position=cam0(vec3(p,-.09));}`,`varying vec2 p;uniform sampler2D bl;uniform float isl;void main(){vec2 uv=vec2(p.x-.035,-p.y-.05)*.5+.5;float s=0.;for(int i=0;i<12;i++){float a=float(i)*2.4,r=.006*float(i);vec2 k=clamp(uv+vec2(cos(a),sin(a))*r,0.,1.);s+=texture2D(bl,k,2.).r*step(abs(step(k.x,.25)*step(.70,k.y)-isl),.5);}gl_FragColor=vec4(0.,.02,.025,1.)*(s/12.*.75);}`);
  const pc=mk(gl,`attribute vec2 a;uniform vec4 o;uniform float asp;varying vec2 p;${CAMGL}void main(){p=a;vec4 c=cam0(o.xyz);c.xy+=a*vec2(pj.x,pj.y)*o.w*vec2(1.,.55);gl_Position=c;}`,`varying vec2 p;uniform vec2 cs;uniform float al;${NOISE}void main(){float r=length(p*vec2(1.,1.15));float n=fbm(p*1.9+cs+vec2(cs.y,0.)),m=fbm(p*4.6+cs*2.);float a=smoothstep(.30,.72,n*1.15+m*.35-r*r*.62);vec3 c=mix(vec3(.62,.69,.72),vec3(1.),smoothstep(-.5,.5,p.y+m*.6-.2));gl_FragColor=vec4(c,1.)*a*al*smoothstep(1.,.75,r);}`);
  const quad=buffer(gl,[-1,-1,1,-1,-1,1,1,1]);
  const CL=[[.62,-.02,.22,.36],[.50,-.24,.21,.26],[-.12,-.62,.17,.28],[.12,-.72,.18,.22],[-.86,.62,.16,.27],[.62,.74,.18,.26]];
  const U=new Map(),un=(p,k)=>{let m=U.get(p);if(!m)U.set(p,m={});return k in m?m[k]:m[k]=gl.getUniformLocation(p,k)};
  const use=p=>{gl.useProgram(p);const c=V0.c,w=V0.w/V0.h;gl.uniform1f(un(p,'isl'),V0.isl);gl.uniform4f(un(p,'rot'),Math.cos(c.yaw),Math.sin(c.yaw),Math.cos(c.pit),Math.sin(c.pit));gl.uniform3f(un(p,'tgt'),c.x,c.y,.02);gl.uniform4f(un(p,'pj'),F/w,F,c.d,V0.main?lift():0);['hm','sd','ma','bl','sm'].forEach((k,i)=>{const l=un(p,k);if(l)gl.uniform1i(l,i)})};
  const at=(p,l,b,str)=>{for(let i=0;i<4;i++)gl.disableVertexAttribArray(i);gl.bindBuffer(gl.ARRAY_BUFFER,b);for(const[n,s,o]of l){const q=gl.getAttribLocation(p,n);if(q<0)continue;gl.enableVertexAttribArray(q);gl.vertexAttribPointer(q,s,gl.FLOAT,false,str*4,o*4)}};
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthFunc(gl.LEQUAL);
  const strip=(b,px,col,ds,bias)=>{use(pl);gl.uniform3f(un(pl,'st'),px/V0.h,0,bias);gl.uniform1f(un(pl,'asp'),V0.w/V0.h);gl.uniform4f(un(pl,'col'),...col);gl.uniform2f(un(pl,'dash'),ds,0);at(pl,[['a',4,0],['b',2,4]],b[0],6);gl.drawArrays(gl.TRIANGLES,0,b[1])};
  const scene=()=>{const c=V0.c,main=V0.main;gl.depthMask(true);
   gl.disable(gl.DEPTH_TEST);use(pq);at(pq,[['a',2,0]],quad,2);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);gl.enable(gl.DEPTH_TEST);
   const z=Math.max(0,Math.min(1,(2.6-c.d)/1.7));
   use(ps);at(ps,[['a',3,0],['b',3,3]],sb,6);gl.drawArrays(gl.TRIANGLES,0,SW.length/6);
   use(pg);gl.uniform1f(un(pg,'son'),main&&!isl?focus:0);gl.uniform1f(un(pg,'zoom'),z);at(pg,[['a',2,0]],vb,2);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,idx);gl.drawElements(gl.TRIANGLES,IA.length,ext?gl.UNSIGNED_INT:gl.UNSIGNED_SHORT,0);
   gl.depthMask(false);const q=(W<700?.8:1)*(main?1:.62);
   strip(line.riv,(1.2+z*2)*q,[.45,.74,.82,.62],0,.0006);
   strip(line.in,(5+z*1.4)*q,[.03,.08,.05,.55],0,.0012);strip(line.in,(3.1+z*.8)*q,[1,.98,.88,.96],.021*(1-z*.55),.0016);
   strip(line.out,1.6*q,[.90,.95,.72,.55],0,.0012);
   if(main&&!isl&&line.sel&&focus>.02){strip(line.sel,9*q,[.79,.95,.23,.28*focus],0,.0018);strip(line.sel,3.6*q,[.85,1,.35,focus],0,.002)}
   gl.disable(gl.DEPTH_TEST);use(pc);at(pc,[['a',2,0]],quad,2);const ca=Math.max(0,1-z*1.5)*.88;if(ca>0&&main&&!V0.isl)CL.forEach((o,i)=>{gl.uniform4f(un(pc,'o'),o[0]+(still?0:Math.sin(t*.06+i*2)*.05),o[1],o[2],o[3]*.8);gl.uniform2f(un(pc,'cs'),i*3.7+(still?0:t*.018),i*1.9);gl.uniform1f(un(pc,'al'),ca);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)})};
  draw=()=>{gl.viewport(0,0,cv.width,cv.height);gl.depthMask(true);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);V0={c,w:W,h:H,isl,main:true};scene();
   /* encart : l'île à part, ou la France quand on est sur l'île */
   const x=ins.offsetLeft,y=ins.offsetTop,w=ins.offsetWidth,h=ins.offsetHeight-ins.lastElementChild.offsetHeight,B=[x*dpr,(H-y-h)*dpr,w*dpr,h*dpr].map(Math.round);
   gl.enable(gl.SCISSOR_TEST);gl.scissor(...B);gl.viewport(...B);gl.depthMask(true);gl.clearColor(.035,.105,.12,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   const a=w/h,o=isl?{x:.02,y:-.03,yaw:-.07,pit:.70,d:Math.max(1.02*F/a,.98*F)+.2}:{x:-.705,y:-.715,yaw:still?.25:t*.16,pit:.86,d:Math.max(.165*F/a,.14*F)+.08};
   V0={c:o,w,h,isl:1-isl,main:false};scene();gl.disable(gl.SCISSOR_TEST)};
  ready=true;root.classList.add('ok');if(sel>=0&&!isl)setMask(sel)}).catch(bad);

 /* épingles */
 const PIN='<svg viewBox="0 0 30 40" width="30" height="40"><path d="M15 39C12 30 2 25 2 14.500a13 13 0 0126 0C28 25 18 30 15 39z"/><circle cx="15" cy="14.500" r="5.500"/></svg>';
 let P=[];const add=l=>{P.forEach(p=>p.e.remove());P=l.map((p,i)=>{const e=document.createElement('div');e.className='pin';e.innerHTML=(p.n!=null?'<u>'+p.n+'</u>':PIN)+'<em></em>';e.lastChild.textContent=p.t;tg.append(e);return {...p,i,e,s:0,w:0}});P.forEach(p=>{p.w=p.e.lastChild.offsetWidth})};
 const size=()=>{dpr=Math.min(devicePixelRatio||1,cap,root.clientWidth<700?1.75:2);W=root.clientWidth;H=root.clientHeight;if(!W)return;cv.width=W*dpr;cv.height=H*dpr;P.forEach(p=>{p.w=p.e.lastChild.offsetWidth});if((sel<0||isl)&&!moved)Object.assign(g,home())};
 let moved=false;
 const fly=()=>{idle=9;moved=false;const a=W/H;if(city>=0){const p=P[city];Object.assign(g,isl?{...home(),pit:1.02}:{x:p.x,y:p.y+.015,yaw:.30,pit:1.10,d:.72})}else if(isl)Object.assign(g,home());else if(sel>=0){const b=BOX[sel];Object.assign(g,{x:b.x,y:b.y,yaw:.12,pit:.98,d:Math.max((b.w*1.22+.03)*F/a,(b.h*.95+.03)*F)+.22})}else Object.assign(g,home())};
 const clampG=()=>{g.d=Math.max(.45,Math.min(home().d*1.15,g.d));const[a,b,e,f]=isl?[-.85,-.55,-.86,-.58]:[-.95,.95,-.95,.95];g.x=Math.max(a,Math.min(b,g.x));g.y=Math.max(e,Math.min(f,g.y))};
 const zoomBy=(k,px,py)=>{moved=true;if(px!=null&&k<1){const q=unproj(px,py),s=1-k;g.x+=(q[0]-g.x)*s;g.y+=(q[1]-g.y)*s}g.d*=k;g.pit=mix(1.12,.86,Math.min(1,g.d/home().d));clampG()};
 /* gestes : un doigt déplace ou fait tourner, deux doigts zooment */
 const pt=new Map();let mv=0,pd=0,pa=0;
 cv.addEventListener('pointerdown',e=>{if(!pt.size)mv=0;pt.set(e.pointerId,[e.clientX,e.clientY]);cv.setPointerCapture(e.pointerId);cv.classList.add('drag');held=true;pd=0});
 cv.addEventListener('pointermove',e=>{if(!pt.has(e.pointerId)){if(e.pointerType==='mouse'){const r=cv.getBoundingClientRect(),q=unproj(e.clientX-r.left,e.clientY-r.top);cv.classList.toggle('hit',reg(q[0],q[1])>=0&&!isl)}return}
  const o=pt.get(e.pointerId),dx=e.clientX-o[0],dy=e.clientY-o[1];pt.set(e.pointerId,[e.clientX,e.clientY]);mv+=Math.abs(dx)+Math.abs(dy);
  if(pt.size>1){const[a,b]=[...pt.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]),an=Math.atan2(a[1]-b[1],a[0]-b[0]);if(pd){zoomBy(pd/d);let q=an-pa;if(q>3)q-=6.283;if(q<-3)q+=6.283;g.yaw-=q;c.yaw-=q}pd=d;pa=an;return}
  if(mv<5)return;moved=true;if(c.d>home().d*.72||e.shiftKey){g.yaw+=dx*.006;c.yaw+=dx*.006;g.pit=Math.max(.2,Math.min(1.25,g.pit-dy*.004))}
  else{const k=c.d/F/H*2,x=-dx*k,y=dy*k/Math.cos(c.pit)*.8,cy=Math.cos(c.yaw),sy=Math.sin(c.yaw),X=x*cy+y*sy,Y=-x*sy+y*cy;g.x+=X;g.y+=Y;clampG();c.x+=X;c.y+=Y}});
 const up=e=>{if(!pt.delete(e.pointerId))return;pd=0;if(pt.size)return;held=false;cv.classList.remove('drag');if(e.type==='pointerup'&&mv<8){const r=cv.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;let b=null;for(const p of P)if(p.on&&x>p.px-18&&x<p.px+20+p.w&&y>p.py-44&&y<p.py+6)b=p;if(b)onPick(b.r,b.i);else{const q=unproj(x,y),i=reg(q[0],q[1]);if(!isl){if(i>=0)onPick(i===sel&&city<0?-1:i,-1);else if(sel>=0)onPick(-1,-1)}}}};
 cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
 cv.addEventListener('wheel',e=>{if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();const r=cv.getBoundingClientRect();zoomBy(Math.exp(e.deltaY*.006),e.clientX-r.left,e.clientY-r.top)},{passive:false});
 cv.addEventListener('dblclick',e=>e.preventDefault());
 root.querySelector('.zb')?.addEventListener('click',e=>{const b=e.target.closest('button');if(b)zoomBy(+b.dataset.z)});
 loop(root,dt=>{if(!ready)return;t+=dt;
  /* téléphone lent : on baisse la finesse jusqu'à retrouver de la fluidité */
  slow=mix(slow,dt,.06);if(t>1.5&&slow>.034&&dpr>.8){cap=Math.max(.8,dpr*.78);slow=.02;size()}
  const k=still?1:1-Math.exp(-dt*(t<3?1.5:2.7)),sw=still||moved||held?0:Math.sin(t*.25)*(sel<0?.07:.05);
  if(swap)return draw();
  c.x=mix(c.x,g.x,k);c.y=mix(c.y,g.y,k);c.d=Math.exp(mix(Math.log(c.d),Math.log(g.d),k));c.pit=mix(c.pit,g.pit,k);c.yaw=mix(c.yaw,g.yaw+sw,k);focus=mix(focus,sel>=0?1:0,still?1:k*1.4);
  cv.style.touchAction=c.d<home().d*.72?'none':'pan-y';draw();
  /* épingles : les principales d'abord, les autres apparaissent en zoomant */
  const RB=W<700?14:19,box=[],IN=[0,ins.offsetTop-4,ins.offsetLeft+ins.offsetWidth+4];for(const p of P){const q=proj(p.x,p.y,hAt(p.x,p.y));p.px=q[0];p.py=q[1]}
  for(const p of [...P].sort((a,b)=>(b.i===city)-(a.i===city)||(b.r===sel)-(a.r===sel)||(b.w0||0)-(a.w0||0))){const cnt=p.n!=null,b=cnt?[p.px-RB,p.py-RB,p.px+RB,p.py+RB]:[p.px-15,p.py-40,p.px+16+p.w,p.py+2];let ok=t>1.1&&!swap&&(p.r===RE)===!!isl&&!(b[0]<IN[2]&&b[3]>IN[1])&&b[0]>2&&b[2]<W-2&&b[1]>2&&b[3]<H-2&&!box.some(o=>b[0]<o[2]&&b[2]>o[0]&&b[1]<o[3]&&b[3]>o[1]);if(cnt&&city<0&&sel>=0&&p.r!==sel)ok=false;if(ok)box.push(b);p.on=ok;p.s=mix(p.s,ok?1:0,still?1:Math.min(1,dt*9));
   p.e.style.opacity=p.s;p.e.style.transform=`translate(${p.px.toFixed(1)}px,${p.py.toFixed(1)}px) scale(${(.6+.4*p.s).toFixed(3)})`;p.e.style.zIndex=Math.round(p.py);p.e.classList.toggle('cur',p.i===city||(cnt&&p.r===sel));p.e.classList.toggle('dim',sel>=0&&p.r!==sel)}});
 new ResizeObserver(size).observe(root);size();document.fonts?.ready.then(size);
 const say=()=>{ins.lastElementChild.innerHTML=isl?'<b>France</b><small>Revenir à la carte</small>':'<b>La Réunion</b><small>Océan Indien, à 9\u00a0400\u00a0km de Paris</small>';ins.setAttribute('aria-label',isl?'Revenir à la carte de France':"Voir La Réunion, dans l'océan Indien")};say();
 ins.addEventListener('click',()=>onPick(isl?-1:RE,-1));
 let tm=0;
 const rb=root.querySelector('.rb');rb.addEventListener('click',()=>onPick(-1,-1));
 return {pins:l=>{add(l.map(p=>{const i=FR.findIndex(f=>f.n===p.r);if(i<0)return null;let x,y;if(p.ll)[x,y]=mapXY(...p.ll);else{const q=cen(i);x=q[0];y=q[1]}return {t:p.t||'',n:p.n,x,y,r:i,w0:p.w||0}}).filter(Boolean))},
 set:(rn,cn)=>{const i=rn?FR.findIndex(f=>f.n===rn):-1,j=cn?P.findIndex(p=>p.t===cn):-1;root.classList.toggle('sel',i>=0);const ch=i!==sel,ni=i===RE?1:0;const go=()=>{sel=i;city=j;if(ch&&ready&&i>=0&&!isl)setMask(i);fly()};
  if(ni===isl&&!swap)return go();
  /* on ne traverse pas l'océan : fondu, puis arrivée sur l'autre carte */
  swap=true;root.classList.add('sw');clearTimeout(tm);tm=setTimeout(()=>{isl=ni;swap=false;focus=0;say();go();Object.assign(c,{...g,d:g.d*1.7,pit:g.pit-.35,yaw:g.yaw-.6});root.classList.remove('sw')},still?0:280)}};
}

function Globe(root,pick,bad){
 const GEO=D3.geo;let V=[],P=[],HT=[],tags=[];const onPick=i=>pick(i<0?'':V[i][4]);
 const cv=root.querySelector('canvas'),tg=root.querySelector('.tags'),HOME=[-5.28,6.82];
 const xyz=(lo,la,r=1)=>[r*Math.cos(la*R)*Math.sin(lo*R),r*Math.sin(la*R),r*Math.cos(la*R)*Math.cos(lo*R)],fib=(N,i)=>{const y=1-2*(i+.5)/N,s=Math.sqrt(1-y*y),l=i*137.50776405003785*R;return [s*Math.sin(l),y,s*Math.cos(l)]},dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
 const O=xyz(...HOME),D=[],add=(p,s,k,t=0,n=-1)=>D.push(p[0],p[1],p[2],s,k,t,n);
 const bits=Uint8Array.from(atob(GEO.land),c=>c.charCodeAt(0));for(let i=0;i<GEO.N;i++)if(bits[i>>3]>>(i&7)&1)add(fib(GEO.N,i),.0088,0);
 for(const[k,s]of[[1,GEO.fr],[2,GEO.ci]]){let i=0;for(const d of s.split(' ')){i+=+d;add(fib(GEO.M,i).map(v=>v*1.004),.0033,k)}}
 const LAND=D.length;const marks=()=>{D.length=LAND;const mx=Math.max(1,...V.map(v=>v[3]));P=V.map(v=>xyz(v[1],v[2]));HT=V.map(v=>1.03+.26*Math.sqrt(v[3]/mx));
 P.forEach((p,n)=>{const w=Math.max(.02,Math.acos(Math.min(1,dot(O,p)))),h=.12+w*.2,m=520;for(let i=0;i<=m;i++){const t=i/m,a=Math.sin((1-t)*w)/Math.sin(w),b=Math.sin(t*w)/Math.sin(w),r=mix(1.005,HT[n],t)+h*Math.sin(Math.PI*t);add(O.map((o,j)=>r*(a*o+b*p[j])),.0052,3,t,n)}
  for(let i=0;i<=70;i++)add(p.map(v=>v*mix(1,HT[n],i/70)),.019,5,i/70,n)});
 add(O.map(v=>v*1.008),.022,4,0,-2)};marks();
 const CAM=3.4,K=Math.sqrt(CAM*CAM-1),view={lo:150,la:8,z:.86},goal={lo:-3,la:16,z:1};let sel=-1,W=1,H=1,dpr=1,cx=1,cy=1,rad=1,held=false,idle=9,t=0,draw=()=>{};
 const gl=cv.getContext('webgl',{antialias:true,alpha:true,premultipliedAlpha:true});
 if(!gl)throw Error('webgl');let fresh=()=>{};cv.addEventListener('webglcontextlost',e=>{e.preventDefault();draw=()=>{};bad()});
 {
const ball=mk(gl,'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}',`
uniform vec2 c;uniform float s,D;
void main(){vec2 q=(gl_FragCoord.xy-c)/s;vec3 o=vec3(0.,0.,D),d=normalize(vec3(q,-1.));float b=dot(o,d),k=b*b-(D*D-1.);
 float px=2.2/s,edge=length(q)-1./sqrt(D*D-1.);
 vec3 L=normalize(vec3(-.55,.62,.6));
 float ga=exp(-max(edge,0.)*15.)*.42*(.45+.55*clamp(dot(normalize(q+1e-4),normalize(vec2(-.5,.7)))*.5+.5,0.,1.));
 vec4 glow=vec4(vec3(.72,.93,.5)*ga,ga*.55);
 if(k<=0.){gl_FragColor=glow;return;}
 vec3 n=o+d*(-b-sqrt(k));float l=clamp(dot(n,L),0.,1.),f=pow(1.-clamp(dot(n,-d),0.,1.),3.);
 vec3 h=normalize(L-d);float sp=pow(max(dot(n,h),0.),26.)*.16;
 vec3 col=mix(vec3(.030,.125,.145),vec3(.135,.375,.41),l)+sp+f*vec3(.55,.75,.36)*(.25+.75*l);
 gl_FragColor=mix(vec4(col,1.),glow,smoothstep(-px,px*.2,edge));}`);
const pts=mk(gl,`
attribute vec3 p;attribute vec4 q;uniform vec2 rot,tilt,res,c;uniform float s,D,time,grow,sel,zm;varying vec4 col;varying float ring;
void main(){
 float x=p.x*rot.x+p.z*rot.y,z=p.z*rot.x-p.x*rot.y;vec3 v=vec3(x,p.y*tilt.x-z*tilt.y,p.y*tilt.y+z*tilt.x);
 float m=s/(D-v.z);vec2 xy=c+v.xy*m;gl_Position=vec4(xy/res*2.-1.,0.,1.);
 vec3 o=vec3(0.,0.,D),e=v-o;float L=length(e);vec3 d=e/L;float b=dot(o,d),k=b*b-(D*D-1.);
 float vis=(k>0.&&-b-sqrt(k)<L-.012)?0.:1.;
 float light=.45+.55*clamp(dot(normalize(v),normalize(vec3(-.55,.62,.6)))+.25,0.,1.);
 float dz=pow(max(zm,1.),-.62);float sz=q.x*m*((q.y<.5||q.y>3.5&&q.y<4.5)?dz:1.),face=clamp(v.z*1.6,0.,1.);ring=0.;vec3 org=vec3(1.,.61,.26),lim=vec3(.80,.96,.27);
 float on=abs(q.w-sel)<.5?1.:0.;
 if(q.y<.5)col=vec4(.80,.90,.60,.62*light*face*mix(.7,1.,dz));
 else if(q.y<1.5)col=vec4(.84,1.,.32,1.);
 else if(q.y<2.5)col=vec4(org,1.);
 else if(q.y<3.5){
  float a=sel<-.5?.42:(on>.5?.95:.10);
  float hd=fract(time*.16+(on>.5?0.:q.w*.137)),w=hd*1.25-q.z;float tail=w>0.?exp(-w*13.):0.;if(sel>-.5&&on<.5)tail*=.15;
  col=vec4(mix(mix(org,lim,smoothstep(0.,.75,q.z)),vec3(1.),tail*.65),min(1.,a+tail*.75))*step(q.z,grow);
  sz=max(s*.0017,min(sz,s*.0022))*mix(1.,dz,.55)*(1.+tail*1.3+on*.35);}
 else if(q.y>4.5){col=vec4(on>.5?vec3(1.,.66,.32):vec3(.79,.95,.23),1.);col.rgb*=.55+.45*q.z;col.a=step(q.z,grow*1.02);sz*=dz;}
 else{col=vec4(q.w<-1.5?vec3(1.,.80,.60):vec3(1.),q.w<-1.5?1.:step(.97,grow));if(on>.5||q.w<-1.5){sz*=on>.5?1.9:1.6;ring=1.;}}
 col.a*=vis;gl_PointSize=max(sz,q.y>2.5&&q.y<3.5?1.6:1.2);if(col.a<.004)gl_Position=vec4(2.,2.,0.,1.);
}`,`varying vec4 col;varying float ring;void main(){float r=length(gl_PointCoord-.5)*2.,a=1.-smoothstep(.72,1.,r);if(ring>.5)a=max(1.-smoothstep(.34,.46,r),(smoothstep(.70,.78,r)-smoothstep(.90,1.,r))*.9);gl_FragColor=vec4(col.rgb,1.)*col.a*a;}`);

 const qb=buffer(gl,[-1,-1,3,-1,-1,3]),pb=buffer(gl,D),U=(p,k)=>gl.getUniformLocation(p,k),ap=gl.getAttribLocation(pts,'p'),aq=gl.getAttribLocation(pts,'q'),ab=gl.getAttribLocation(ball,'a'),ub=['c','s','D'].map(k=>U(ball,k)),up=['rot','tilt','res','c','s','D','time','grow','sel','zm'].map(k=>U(pts,k));
 gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
 fresh=()=>{gl.bindBuffer(gl.ARRAY_BUFFER,pb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(D),gl.STATIC_DRAW)};
 draw=()=>{const s=rad*view.z*K*dpr,x=cx*dpr,y=(H-cy)*dpr;gl.viewport(0,0,cv.width,cv.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.disableVertexAttribArray(ap);gl.disableVertexAttribArray(aq);
  gl.useProgram(ball);gl.bindBuffer(gl.ARRAY_BUFFER,qb);gl.enableVertexAttribArray(ab);gl.vertexAttribPointer(ab,2,gl.FLOAT,false,0,0);gl.uniform2f(ub[0],x,y);gl.uniform1f(ub[1],s);gl.uniform1f(ub[2],CAM);gl.drawArrays(gl.TRIANGLES,0,3);
  gl.useProgram(pts);gl.bindBuffer(gl.ARRAY_BUFFER,pb);gl.enableVertexAttribArray(ap);gl.enableVertexAttribArray(aq);gl.vertexAttribPointer(ap,3,gl.FLOAT,false,28,0);gl.vertexAttribPointer(aq,4,gl.FLOAT,false,28,12);
  const a=-view.lo*R,f=view.la*R;gl.uniform2f(up[0],Math.cos(a),Math.sin(a));gl.uniform2f(up[1],Math.cos(f),Math.sin(f));gl.uniform2f(up[2],cv.width,cv.height);gl.uniform2f(up[3],x,y);
  [s,CAM,still?2.6:t,still?1:Math.max(0,Math.min(1,(t-.9)/1.6)),sel,view.z].forEach((v,i)=>gl.uniform1f(up[4+i],v));gl.drawArrays(gl.POINTS,0,D.length/7)}}
 const proj=p=>{const a=-view.lo*R,f=view.la*R,x=p[0]*Math.cos(a)+p[2]*Math.sin(a),z=p[2]*Math.cos(a)-p[0]*Math.sin(a),Y=p[1]*Math.cos(f)-z*Math.sin(f),Z=p[1]*Math.sin(f)+z*Math.cos(f),s=rad*view.z*K/(CAM-Z);return [cx+x*s,cy-Y*s,Z>1/CAM||Math.hypot(x*s,Y*s)>rad*view.z*1.01]};
 const label=()=>{tags.forEach(g=>g.e.remove());tags=V.map((v,i)=>({p:P[i].map(c=>c*HT[i]),i,x0:v[0]+' '+v[3]})).concat({p:O,i:-2,x0:'Yamoussoukro'},{p:xyz(55.53,-21.12,1.01),i:-3,x0:'La Réunion'}).map(g=>{g.e=document.createElement('span');g.e.textContent=g.x0;if(g.i===-2)g.e.className='ci';tg.append(g.e);return g})};label();
 const size=()=>{dpr=Math.min(devicePixelRatio||1,2);W=root.clientWidth;H=root.clientHeight;if(!W)return;cv.width=W*dpr;cv.height=H*dpr;cx=W/2;cy=H*.5;rad=Math.min(W*.42,H*.405);tags.forEach(g=>{g.w=g.e.offsetWidth;g.h=g.e.offsetHeight})};
 const near=(x,y)=>{let b=-1,d=30;tags.forEach(g=>{if(g.i<0)return;const q=proj(g.p),f=proj(P[g.i]);if(!q[2])return;const e=Math.min(Math.hypot(q[0]-x,q[1]-y),Math.hypot(f[0]-x,f[1]-y),(g.e.style.opacity==='1'&&x>g.x&&x<g.x+g.w&&y>g.y&&y<g.y+g.h)?0:99);if(e<d){d=e;b=g.i}});return b};
 drag(cv,{hold:v=>{held=v;idle=0},move:(a,b)=>{const g=57/(rad*view.z);view.lo-=a*g;view.la=Math.max(-70,Math.min(80,view.la+b*g))},over:(x,y)=>x>=0&&near(x,y)>=0,tap:(x,y)=>{const b=near(x,y);if(b>=0)onPick(b===sel?-1:b)}});
 loop(root,dt=>{t+=dt;const k=still?1:1-Math.exp(-dt*2);if(!held){idle+=dt;if(idle>3){view.lo=mix(view.lo,goal.lo+(sel<0&&!still?Math.sin(t*.22)*9:0),k);view.la=mix(view.la,goal.la,k)}}view.z=mix(view.z,goal.z,k);draw();
  tags.forEach(g=>{const q=proj(g.p);g.x=g.i===-3?q[0]-g.w-10:q[0]+13;g.y=q[1]-g.h/2;g.v=q[2];g.e.classList.toggle('on',g.i===sel)});place([...tags].sort((a,b)=>(b.i===sel)-(a.i===sel)),W,H)});
 new ResizeObserver(size).observe(root);size();document.fonts?.ready.then(size);
 root.classList.add('ok');root.querySelector('.rb').addEventListener('click',()=>onPick(-1));
 return {data:l=>{V=l.filter(v=>D3.ll[v[0]]).map(v=>[v[1],...D3.ll[v[0]],v[2],v[0]]);sel=-1;marks();fresh();label();size()},
 set:code=>{const i=code?V.findIndex(v=>v[4]===code):-1;root.classList.toggle('sel',i>=0);sel=i;idle=9;Object.assign(goal,i<0?{lo:-3,la:16,z:1}:{lo:V[i][1]+6,la:V[i][2]-8,z:1.75});while(view.lo-goal.lo>180)view.lo-=360;while(view.lo-goal.lo<-180)view.lo+=360}};
}


return lib={Terrain,Globe}};
const shell=(el,globe)=>{const d=document.createElement('div');d.className='c3d'+(globe?' gl':'');d.innerHTML='<canvas role="img" aria-label="'+(globe?'Globe : une colonne par pays selon le nombre de personnes inscrites':'Carte de France en relief')+'"></canvas><div class="tags" aria-hidden="true"></div><p class="leg">Glisse pour tourner'+(globe?' le globe':', pince pour zoomer')+'</p><button type="button" class="rb">'+(globe?'Tous les pays':'Toute la France')+'</button>'+(globe?'':'<div class="zb"><button type="button" data-z=".62" aria-label="Zoomer">+</button><button type="button" data-z="1.6" aria-label="Dézoomer">−</button></div><button type="button" class="inset"><span></span></button>');el.appendChild(d);return d};
const make=(el,globe,pick,bad)=>load().then(D3=>{const L=build(D3),d=shell(el,globe);const lost=()=>{d.remove();bad&&bad()};try{const m=(globe?L.Globe:L.Terrain)(d,pick,lost);m.el=d;return m}catch(e){d.remove();throw e}});
return {france:(el,p,b)=>make(el,false,p,b),globe:(el,p,b)=>make(el,true,p,b)};
})();
