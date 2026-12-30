// A real place, drawn: ink lines and watercolour on white paper.
import * as T from "three";
const Q=new URLSearchParams(location.search);
const SHOTS={newyork:{eye:[1330,400,860],at:[-190,70,-150],fov:34,sun:[.62,.62,.48],h:16,up:.2},havana:{eye:[1500,620,1500],at:[0,0,0],fov:30,sun:[.6,.6,.5],h:9},kyiv:{eye:[1300,560,1300],at:[0,20,0],fov:30,sun:[-.6,.55,.5],h:13},ulaanbaatar:{eye:[1100,480,1200],at:[0,10,0],fov:30,sun:[.5,.6,.6],h:8}};
const id=Q.get("p")||"newyork",V=SHOTS[id],phone=innerWidth<760;
const m=await(await fetch(id+".json")).json(),S=m.S,G=m.G;
const ground=(x,z)=>{const u=Math.min(G-1.001,Math.max(0,(x/S+.5)*(G-1))),v=Math.min(G-1.001,Math.max(0,(z/S+.5)*(G-1))),i=u|0,j=v|0,a=u-i,b=v-j,H=m.h;return(H[j*G+i]*(1-a)+H[j*G+i+1]*a)*(1-b)+(H[(j+1)*G+i]*(1-a)+H[(j+1)*G+i+1]*a)*b};
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
// Ground wash, painted on a sheet.
const N=4096,cv=document.createElement("canvas");cv.width=cv.height=N;const g=cv.getContext("2d");g.fillStyle="#f6f3ec";g.fillRect(0,0,N,N);g.setTransform(N/S/2,0,0,N/S/2,N/2,N/2);
const path=(l)=>{for(let i=0;i<l.length;i+=2)g[i?"lineTo":"moveTo"](l[i],l[i+1])};
const area=(as,c)=>{g.fillStyle=c;for(const a of as){g.beginPath();for(const r of a){path(r);g.closePath()}g.fill("evenodd")}};
area(m.sand,"#f3e6c4");area(m.green,"#c9dba6");area(m.wood,"#b4cf96");area(m.water,"#a9d3df");
g.lineCap=g.lineJoin="round";for(const[k,,l]of m.roads){const w={motorway:22,trunk:20,primary:18,secondary:15,tertiary:12}[k]??(/foot|path|step|cycle/.test(k)?2.5:8);g.strokeStyle=w<4?"#e2dccb":"#ffffff";g.lineWidth=w*2;g.beginPath();path(l);g.stroke()}
const gt=new T.CanvasTexture(cv);gt.anisotropy=16;gt.flipY=false;
const water=(()=>{const c=document.createElement("canvas");c.width=c.height=1024;const q=c.getContext("2d",{willReadFrequently:true});q.drawImage(cv,0,0,1024,1024);const d=q.getImageData(0,0,1024,1024).data;return(x,z)=>{const i=(((z/S+.5)*1024)|0)*1024+((x/S+.5)*1024|0);return d[i*4+2]>d[i*4]+30}})();
// Buildings.
const UN=[];const P=[],No=[],C=[],W=[];const pal=[[.98,.93,.84],[.95,.84,.76],[.97,.95,.91],[.91,.92,.92],[.96,.88,.72],[.88,.92,.95]],roofs=[[.97,.96,.93],[.90,.88,.85],[.90,.72,.62]];
const put=(x,y,z,n,c,u,v,k)=>{P.push(x,y,z);No.push(...n);C.push(...c);W.push(u,v,k)};
for(const[h0,b0,ps]of m.buildings){const r=rnd();let col=pal[(rnd()*pal.length)|0];const H=h0||V.h*(.65+.8*r);{const o=ps[0][0];if(id==='newyork'&&H>60&&Math.hypot(o[0],o[1])<200){col=[.68,.86,.84];UN.push([o[0]/2,H+ground(o[0]/2,o[1]/2),o[1]/2])}}const rc=H<22&&rnd()<.55?roofs[2]:roofs[rnd()<.6?0:1];
for(const a of ps){let cx=0,cz=0;const o=a[0];for(let i=0;i<o.length;i+=2){cx+=o[i];cz+=o[i+1]}cx/=o.length;cz/=o.length;const gy=ground(cx,cz),y1=gy+H,y0=gy+b0-(b0?0:4);
const R=a.map((l)=>{const q=[];for(let i=0;i<l.length;i+=2)q.push(new T.Vector2(l[i]/2,l[i+1]/2));return q});
R.forEach((q,hi)=>{const ccw=T.ShapeUtils.area(q)>0;const L=(ccw!==!!hi)?q:q.slice().reverse();let u=0;for(let i=0;i<L.length;i++){const A=L[i],B=L[(i+1)%L.length],dx=B.x-A.x,dz=B.y-A.y,l=Math.hypot(dx,dz);if(l<.05)continue;const n=[dz/l,0,-dx/l];
const f=[[A.x,y0,A.y,u],[B.x,y0,B.y,u+l],[B.x,y1,B.y,u+l],[A.x,y1,A.y,u]];for(const k of[0,2,1,0,3,2])put(f[k][0],f[k][1],f[k][2],n,col,f[k][3],y1-f[k][1],1);u+=l}});
const all=R.flat();for(const t of T.ShapeUtils.triangulateShape(R[0],R.slice(1)))for(const k of t)put(all[k].x,y1,all[k].y,[0,1,0],rc,0,0,0)}}
const bg=new T.BufferGeometry();bg.setAttribute("position",new T.Float32BufferAttribute(P,3));bg.setAttribute("normal",new T.Float32BufferAttribute(No,3));bg.setAttribute("tint",new T.Float32BufferAttribute(C,3));bg.setAttribute("wall",new T.Float32BufferAttribute(W,3));
const gg=new T.PlaneGeometry(S,S,G-1,G-1);gg.rotateX(-Math.PI/2);{const p=gg.attributes.position;for(let i=0;i<p.count;i++)p.setY(i,m.h[i])}gg.computeVertexNormals();
// Trees stand only where the map has a park or a wood; each one's spot is drawn in.
const inside=(x,z,r)=>{let c=false;for(let i=0,j=r.length-2;i<r.length;j=i,i+=2)if((r[i+1]>z)!==(r[j+1]>z)&&x<(r[j]-r[i])*(z-r[i+1])/(r[j+1]-r[i+1])+r[i])c=!c;return c};
const spots=[];for(const[as,dens]of[[m.green,190],[m.wood,85]])for(const a of as){const r=a[0];let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;for(let i=0;i<r.length;i+=2){x0=Math.min(x0,r[i]);x1=Math.max(x1,r[i]);z0=Math.min(z0,r[i+1]);z1=Math.max(z1,r[i+1])}const n=Math.min(500,(x1-x0)*(z1-z0)/4/dens);for(let i=0;i<n&&spots.length<9000;i++){const x=x0+rnd()*(x1-x0),z=z0+rnd()*(z1-z0);if(a.reduce((s,q)=>s!==inside(x,z,q),false))spots.push([x/2,z/2])}}
const tg=new T.IcosahedronGeometry(1,2);{const p=tg.attributes.position,v=new T.Vector3();for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);const k=1+.2*Math.sin(v.x*7+v.y*5)*Math.cos(v.z*6-v.y*4);p.setXYZ(i,v.x*k,v.y*k*1.12,v.z*k)}tg.computeVertexNormals()}
const L=new T.Vector3(...V.sun).normalize();
const lc=new T.OrthographicCamera(-1300,1300,1300,-1300,10,6000);lc.position.copy(L).multiplyScalar(3000).add(new T.Vector3(V.at[0],0,V.at[2]));lc.lookAt(V.at[0],0,V.at[2]);lc.updateMatrixWorld();
const sm=new T.WebGLRenderTarget(4096,4096,{type:T.FloatType,format:T.RedFormat,minFilter:T.NearestFilter,magFilter:T.NearestFilter});
const uni={map:{value:gt},S:{value:S},sh:{value:sm.texture},lm:{value:new T.Matrix4().multiplyMatrices(lc.projectionMatrix,lc.matrixWorldInverse)},L:{value:L}};
const vs=`#ifdef BLD\nin vec3 tint,wall;\n#endif\nout vec3 n,w,t,q;out float d;void main(){vec4 p=vec4(position,1.);vec3 nn=normal;
#ifdef USE_INSTANCING
p=instanceMatrix*p;nn=normalize(mat3(instanceMatrix)*nn);
#endif
#ifdef BLD
t=tint;q=wall;
#else
t=vec3(.66,.79,.5);q=vec3(0.);
#endif
w=p.xyz;n=nn;vec4 e=viewMatrix*p;d=-e.z;gl_Position=projectionMatrix*e;}`;
const fs=`precision highp float;layout(location=0)out vec4 A;layout(location=1)out vec4 B;in vec3 n,w,t,q;in float d;uniform sampler2D map,sh;uniform float S;uniform mat4 lm;uniform vec3 L;
void main(){vec3 N=normalize(n),c=t;float ink=0.;
#ifdef GND
c=texture(map,w.xz/S+.5).rgb;if(abs(w.x)>S*.5-2.||abs(w.z)>S*.5-2.)discard;
#endif
#ifdef BLD
if(q.z>.5){vec2 k=q.xy/vec2(3.4,3.7),f=fract(k),e=fwidth(k);float r=max(e.x,e.y);vec2 a=smoothstep(vec2(.28),vec2(.28)+e,f)*smoothstep(vec2(.78)+e,vec2(.78),f);float win=a.x*a.y;ink=mix(win,.25,smoothstep(.28,.8,r))*step(1.2,q.y);}
#endif
vec4 l=lm*vec4(w+N*1.6,1.);vec3 s=l.xyz*.5+.5;float lit=0.;vec2 px=vec2(1./4096.);for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)lit+=step(s.z-.0006,texture(sh,s.xy+px*vec2(i,j)).r);lit/=9.;
float f=max(dot(N,L),0.);float shade=lit*smoothstep(0.,.35,f);
#ifdef TREE
shade=lit*smoothstep(-.1,.7,dot(N,L))*.9;
#endif
A=vec4(N,d);B=vec4(c*(1.-ink*.0),floor(shade*255.)+ink*.9);}`;
const mat=(D)=>new T.ShaderMaterial({glslVersion:T.GLSL3,uniforms:uni,vertexShader:vs,fragmentShader:fs,defines:D,side:T.DoubleSide});
const scene=new T.Scene(),bld=new T.Mesh(bg,mat({BLD:1})),gnd=new T.Mesh(gg,mat({GND:1})),tr=new T.InstancedMesh(tg,mat({TREE:1}),spots.length);
const o=new T.Object3D();spots.forEach(([x,z],i)=>{const s=3.4+rnd()*3.2;o.position.set(x,ground(x*2/2,z)+s*1.15,z);o.rotation.y=rnd()*6;o.scale.setScalar(s);o.updateMatrix();tr.setMatrixAt(i,o.matrix)});scene.add(gnd,bld,tr);[bld,tr,gnd].forEach((x)=>x.frustumCulled=false);
const r=new T.WebGLRenderer({canvas:document.getElementById("c"),antialias:false,preserveDrawingBuffer:true});r.outputColorSpace=T.LinearSRGBColorSpace;
const dep=new T.ShaderMaterial({glslVersion:T.GLSL3,vertexShader:`void main(){vec4 p=vec4(position,1.);
#ifdef USE_INSTANCING
p=instanceMatrix*p;
#endif
gl_Position=projectionMatrix*viewMatrix*p;}`,fragmentShader:`precision highp float;out vec4 o;void main(){o=vec4(gl_FragCoord.z);}`,side:T.DoubleSide});
r.setRenderTarget(sm);r.setClearColor(0xffffff,1);r.clear();scene.overrideMaterial=dep;gnd.visible=false;r.render(scene,lc);gnd.visible=true;scene.overrideMaterial=null;
const cam=new T.PerspectiveCamera(V.fov,1,5,9000);let rt;
const comp=new T.ShaderMaterial({glslVersion:T.GLSL3,uniforms:{A:{value:null},B:{value:null},px:{value:new T.Vector2()},k:{value:1},go:{value:9},org:{value:new T.Vector2(.5,.4)},asp:{value:1.7},calm:{value:Q.has('calm')?1:0},phone:{value:phone?1:0}},vertexShader:`out vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}`,
fragmentShader:`precision highp float;in vec2 u;out vec4 o;uniform sampler2D A,B;uniform vec2 px;uniform float k,phone,go,asp,calm;uniform vec2 org;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fb(vec2 p){return ns(p)*.5+ns(p*2.03+7.)*.27+ns(p*4.1+3.)*.15+ns(p*8.3)*.08;}
float edge(vec2 p,float w){vec2 e=px*w;vec4 c=texture(A,p);if(c.w<=0.)c.w=9000.;float dd=0.,nn=0.;for(int i=0;i<4;i++){vec2 q=i==0?vec2(1,0):i==1?vec2(0,1):i==2?vec2(.7,.7):vec2(.7,-.7);vec4 a=texture(A,p+q*e),b=texture(A,p-q*e);if(a.w<=0.)a.w=9000.;if(b.w<=0.)b.w=9000.;dd=max(dd,abs(1./a.w+1./b.w-2./c.w)*c.w);if(a.w<8999.&&b.w<8999.)nn=max(nn,1.-dot(a.xyz,b.xyz));}
return max(smoothstep(.006,.02,dd),smoothstep(.12,.5,nn)*.75);}
void main(){vec2 s=u/px/k;// css pixels
vec2 wob=(vec2(ns(s*.035),ns(s*.035+40.))-.5)*2.2+(vec2(ns(s*.16+9.),ns(s*.16+70.))-.5)*.9;vec2 p=u+wob*px*k;
vec4 a=texture(A,p);float dist=a.w<=0.?9000.:a.w;float far=smoothstep(900.,3300.,dist);
float e=max(edge(p,k*.62),edge(p+px*k*(vec2(ns(s*.05+90.),ns(s*.05+20.))-.5)*2.6,k*.45)*.35);
vec2 bl=(vec2(fb(s*.03+3.),fb(s*.03+60.))-.5)*7.;vec4 b=texture(B,u+bl*px*k*.55);float sh=floor(b.a)/255.;float ink=fract(texture(B,p).a)/.9;
float has=step(.001,texture(A,u+bl*px*k*.55).w);float pig=fb(s*.012),gr=fb(s*.55);
vec3 paper=vec3(1.);vec3 c=mix(paper,b.rgb,has);c=mix(vec3(1.),c,(.74+.62*pig)*(.9+.2*gr));
vec3 shade=mix(vec3(.60,.66,.80),vec3(1.),smoothstep(.02,.75,sh+(pig-.5)*.35));c*=mix(vec3(1.),shade,has*(.92-.5*far));
c=mix(c,c*vec3(.50,.56,.68),ink*(.34+.3*(1.-sh))*(1.-far*.7)*has);
c=mix(c,vec3(1.),far*.62*has);
c=mix(c,vec3(dot(c,vec3(.3,.6,.1))),calm*.9);c=mix(c,vec3(1.),calm*.35);float rr=length((u-org)*vec2(asp,1.))+(fb(s*.012+31.)-.5)*.5;c=mix(vec3(1.),c,smoothstep(0.,.35,go-.75-rr));float inkGo=smoothstep(0.,.10,go-rr);vec3 I=mix(vec3(.10,.13,.21),vec3(.52,.58,.68),far);float press=.72+.5*ns(s*.02+11.);c=mix(c,I,clamp(e*press,0.,1.)*mix(.94,.55,far)*inkGo);
float n1=(fb(s*.008+2.)-.5)*.42+(fb(s*.05)-.5)*.10;vec2 v=u;
float mk=phone>.5?smoothstep(.02,.17,v.y+n1*.5)*smoothstep(.80,.60,v.y+n1*.4):smoothstep(-.02,.13,v.y+n1*.5)*smoothstep(.0,.13,v.x+n1*.42)*smoothstep(1.,.87,v.x-n1*.42)*1.;
c=mix(vec3(1.),c,mk);c-=(gr-.5)*.012*mk;o=vec4(c,1.);}`});
const quad=new T.Mesh(new T.PlaneGeometry(2,2),comp),qs=new T.Scene();quad.frustumCulled=false;qs.add(quad);
function draw(){const w=innerWidth,h=innerHeight,k=Math.max(2,devicePixelRatio);r.setPixelRatio(k);r.setSize(w,h,false);rt?.dispose();rt=new T.WebGLRenderTarget(w*k,h*k,{count:2,type:T.FloatType,minFilter:T.NearestFilter,magFilter:T.NearestFilter});
cam.aspect=w/h;const e=(Q.get("eye")||V.eye.join()).split(",").map(Number),t=(Q.get("at")||V.at.join()).split(",").map(Number);cam.fov=phone?46:V.fov;{const g0=id==='newyork'?0:ground(0,0);e[1]+=g0;t[1]+=g0}cam.position.set(...e);cam.lookAt(...t);cam.setViewOffset(w,h,0,phone?-h*.09:-h*(+Q.get("up")||V.up||.13),w,h);cam.updateProjectionMatrix();
r.setRenderTarget(rt);r.setClearColor(0,0);r.clear();r.render(scene,cam);comp.uniforms.A.value=rt.textures[0];comp.uniforms.B.value=rt.textures[1];comp.uniforms.px.value.set(1/(w*k),1/(h*k));comp.uniforms.k.value=k;r.setRenderTarget(null);r.render(qs,new T.Camera());
if(id==='newyork')V.mark=UN.sort((a,b)=>b[1]-a[1])[0];document.body.dataset.un=JSON.stringify(UN);if(V.mark){const v=new T.Vector3(...V.mark).project(cam),el=document.getElementById("mark");el.style.left=(v.x*.5+.5)*w+"px";el.style.top=(-v.y*.5+.5)*h+"px";el.hidden=false}document.body.dataset.ready=1}
draw();addEventListener("resize",draw);
if(Q.has("live")||window.LIVE){const v=V.mark?new T.Vector3(...V.mark).project(cam):new T.Vector3();comp.uniforms.org.value.set(v.x*.5+.5,v.y*.5+.4);comp.uniforms.asp.value=innerWidth/innerHeight;const c=new T.Camera();let t0;const el=document.getElementById("mark");el.style.opacity=0;
if(matchMedia("(prefers-reduced-motion:reduce)").matches)el.style.opacity=1;else requestAnimationFrame(function f(ms){t0??=ms;const x=Q.has('go')?+Q.get('go'):(ms-t0)/1000;comp.uniforms.go.value=x*.95;el.style.opacity=x>.5?1:0;r.setRenderTarget(null);r.render(qs,c);if(x<3.4)requestAnimationFrame(f)})}
