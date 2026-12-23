// All GPU programs. One projection serves every view: k = 1 is a wide sky view, k = 0 is an ordinary camera.
const HEAD = `#version 300 es
precision highp float; precision highp int;
#define PI 3.14159265359
`;
const PROJECT = `
uniform vec3 uRight, uUp, uFwd; uniform float uK, uFocal, uAspect, uShift;
vec4 project(vec3 dir){
  vec3 d = vec3(dot(dir,uRight), dot(dir,uUp), dot(dir,uFwd));
  float w = uK + d.z; if (w < .06 || (uK < .5 && d.z < .02)) return vec4(9.,9.,9.,1.);
  vec2 q = d.xy * (1.+uK) / w * uFocal; return vec4(q.x/uAspect, q.y+uShift, 0., 1.);
}`;
const UNPROJECT = `
uniform vec3 uRight, uUp, uFwd; uniform float uK, uFocal, uAspect, uShift;
vec3 ray(vec2 ndc){
  vec2 q = (ndc-vec2(0.,uShift))*vec2(uAspect,1.)/uFocal/(1.+uK); float R2 = dot(q,q);
  float c = (-R2*uK + sqrt(max(0.,1.+R2*(1.-uK*uK))))/(1.+R2);
  vec2 s = q*(uK+c); return normalize(uRight*s.x + uUp*s.y + uFwd*c);
}`;
export const FULL = HEAD + `out vec2 vP; void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2)*2.-1.; vP=p; gl_Position=vec4(p,0.,1.); }`;

// Air: Rayleigh, Mie and ozone, after Hillaire 2020. Heights in km.
const AIR = `
const float RG = 6371., RT = 6471.;
const vec3 RAY = vec3(5.802,13.558,33.1)*1e-3, OZO = vec3(.650,1.881,.085)*1e-3; const float MIE = 3.996e-3, MIEX = 8.396e-3;
void medium(float h, out vec3 r, out float m, out vec3 ext){
  float dr = exp(-h/8.), dm = exp(-h/1.2), dz = max(0.,1.-abs(h-25.)/15.);
  r = RAY*dr; m = MIE*dm; ext = r + vec3(MIEX*dm) + OZO*dz;
}
float hit(vec3 o, vec3 d, float R){ float b=dot(o,d), c=dot(o,o)-R*R, D=b*b-c; if(D<0.) return -1.; D=sqrt(D); float t=-b-D; return t>0.?t:(-b+D>0.?-b+D:-1.); }
vec2 lutUV(float h, float mu){ return vec2(.5+.5*mu, clamp(h/100.,0.,1.)); }`;

export const TRANSMIT = HEAD + AIR + `in vec2 vP; out vec4 o; void main(){
  vec2 uv = vP*.5+.5; float mu = uv.x*2.-1., h = uv.y*100.; vec3 p = vec3(0.,RG+max(h,.02),0.), d = vec3(sqrt(max(0.,1.-mu*mu)),mu,0.);
  if (hit(p,d,RG)>0. && mu<0.) { float dip = -sqrt(max(0.,1.-RG*RG/dot(p,p))); if (mu < dip) { o = vec4(0.,0.,0.,1.); return; } }
  float L = hit(p,d,RT); vec3 od = vec3(0.); const int N = 40;
  for(int i=0;i<N;i++){ float t=(float(i)+.5)/float(N); t*=t; float dt = L*2.*sqrt(t)/float(N); vec3 q=p+d*L*t; vec3 r,e; float m; medium(length(q)-RG,r,m,e); od += e*dt; }
  o = vec4(exp(-od),1.); }`;

export const MULTI = HEAD + AIR + `in vec2 vP; out vec4 o; uniform sampler2D uT; void main(){
  vec2 uv=vP*.5+.5; float mu=uv.x*2.-1., h=max(uv.y*100.,.02); vec3 p=vec3(0.,RG+h,0.), s=vec3(sqrt(max(0.,1.-mu*mu)),mu,0.);
  vec3 L2=vec3(0.), F=vec3(0.); const int A=8;
  for(int i=0;i<A;i++)for(int j=0;j<A;j++){
    float th=PI*(float(i)+.5)/float(A), ph=acos(1.-2.*(float(j)+.5)/float(A)); vec3 d=vec3(cos(th)*sin(ph),cos(ph),sin(th)*sin(ph));
    float g=hit(p,d,RG), Z=g>0.?g:hit(p,d,RT); vec3 T=vec3(1.), l=vec3(0.), f=vec3(0.);
    for(int k=0;k<20;k++){ float dt=Z/20.; vec3 q=p+d*(float(k)+.3)*dt; float R=length(q); vec3 r,e; float m; medium(R-RG,r,m,e); vec3 a=exp(-e*dt), sc=r+m;
      vec3 sun=texture(uT,lutUV(R-RG,dot(q/R,s))).rgb*sc/(4.*PI); l+=T*(sun-sun*a)/e; f+=T*(sc-sc*a)/e; T*=a; }
    if(g>0.){ vec3 q=p+d*g; float c=dot(normalize(q),s); if(c>0.) l+=T*texture(uT,lutUV(0.,c)).rgb*.3/PI*c; }
    L2+=l/64.; F+=f/64.; }
  o=vec4(L2/(1.-F),1.); }`;

export const SKY = HEAD + AIR + UNPROJECT + `in vec2 vP; out vec4 o; uniform sampler2D uT,uM; uniform vec3 uCam,uSun; uniform float uExpose; void main(){
  vec3 d=ray(vP), p=uCam; float R0=length(p); if(R0<RG+.3){ vec3 up=p/R0; d=normalize(d+up*max(0.,.003-dot(d,up))); }
  if (R0>RT){ float t=hit(p,d,RT); if(t<0.){ o=vec4(0.,0.,0.,1.); return; } p+=d*t; }
  float g=hit(p,d,RG), Z=g>0.?g:hit(p,d,RT); if (R0<RG+30.) Z=min(Z,900.);
  float c=dot(d,uSun), pr=3./(16.*PI)*(1.+c*c), G=.8, pm=3./(8.*PI)*(1.-G*G)*(1.+c*c)/((2.+G*G)*pow(1.+G*G-2.*G*c,1.5));
  vec3 T=vec3(1.), L=vec3(0.); const int N=26; float last=0.;
  for(int i=0;i<N;i++){ float u=float(i+1)/float(N), t=(R0<RG+100.? u*u:u)*Z, dt=t-last; vec3 q=p+d*(last+dt*.4); last=t;
    float R=length(q), h=R-RG; vec3 r,e; float m; medium(h,r,m,e); vec3 a=exp(-e*dt); float mu=dot(q/R,uSun);
    vec3 sun=texture(uT,lutUV(h,mu)).rgb, ms=texture(uM,lutUV(h,mu)).rgb;
    vec3 S=sun*(r*pr+m*pm)+ms*(r+m); L+=T*(S-S*a)/e; T*=a; }
  o=vec4(sqrt(max(L*uExpose,0.)), dot(T,vec3(.33333))); }`;

export const BACK = HEAD + AIR + UNPROJECT + `in vec2 vP; out vec4 o;
uniform sampler2D uSky,uT,uDay,uNight,uMilky,uLand; uniform vec3 uCam,uSun,uMoon,uZenith,uNorth,uEast; uniform mat3 uStars; uniform float uTurn,uGround,uGlow,uMilk,uDark,uSunSize,uEarthLight,uTime,uDayness;
vec3 tone(vec3 c){ return 1.-exp(-c); }
float grain(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main(){
  vec3 d=ray(vP); vec2 uv=vP*.5+.5; vec4 sky=texture(uSky,uv); vec3 air=sky.rgb*sky.rgb; float see=sky.a, R0=length(uCam);
  float el=asin(clamp(dot(d,uZenith),-1.,1.)), az=atan(dot(d,uEast),dot(d,uNorth)); vec3 col=vec3(0.);
  float g=hit(uCam,d,RG), near=-dot(uCam,d), graze=length(cross(uCam,d)), w=max(fwidth(graze),1e-4); float cover=near>0.?(uGround>0.?step(graze,RG):1.-smoothstep(RG-w,RG+w,graze)):0.;
  if(g<0.) g=near; vec3 space=vec3(0.);
  if(cover<1.){
    vec3 s=transpose(uStars)*d; vec2 m=vec2(atan(s.y,s.x)/(2.*PI), .5-asin(clamp(s.z,-1.,1.))/PI); m.x=fract(m.x);
    vec3 mw=textureLod(uMilky,m,0.).rgb; mw=max(mw-.09,0.)*1.09; mw*=mw; col+=mix(mw,vec3(dot(mw,vec3(.3,.5,.2)))*vec3(.8,.9,1.2),.45)*uMilk*see;
    float a=acos(clamp(dot(d,uSun),-1.,1.)); vec3 st=texture(uT,lutUV(max(R0-RG,.0),dot(normalize(uCam),uSun))).rgb;
    col+=(smoothstep(uSunSize,uSunSize*.86,a)*7.+exp(-a*26.)*.5+exp(-a*7.)*.10)*mix(st,vec3(1.,.95,.85),clamp((R0-RT)/50.,0.,1.));
    float b=acos(clamp(dot(d,uMoon),-1.,1.)), mr=.0125; if(b<mr*1.4){ vec3 e=normalize(d-uMoon*dot(d,uMoon)+1e-6); vec3 n=normalize(e*(b/mr)-uMoon*sqrt(max(0.,1.-b*b/mr/mr))); float l=smoothstep(-.06,.12,dot(n,uSun)); col+=smoothstep(mr,mr*.93,b)*(l*.95+.018)*vec3(1.,.97,.9)*see; } col+=exp(-b*38.)*.05*(1.-dot(uMoon,uSun))*see*(1.-uDayness);
    space=col; col=vec3(0.); }
  if(cover>0.){
    vec3 p=uCam+d*g, n=normalize(p); float lon=atan(n.y,n.x)-uTurn, u=fract(lon/(2.*PI)+.5); vec2 e=vec2(u,.5-asin(n.z)/PI);
    vec2 dx=dFdx(e), dy=dFdy(e); dx.x=fract(dx.x+.5)-.5; dy.x=fract(dy.x+.5)-.5;
    vec3 day=textureGrad(uDay,e,dx,dy).rgb; day*=day; vec3 night=textureGrad(uNight,e,dx,dy).rgb; night=vec3(max(night.r-night.b*.42-.05,0.)*1.5); night*=night;
    float c=dot(n,uSun); vec3 sun=texture(uT,lutUV(.5,c)).rgb;
    float sea=smoothstep(.0,.12,day.b-day.r)*step(day.r,.12); float spec=pow(max(0.,dot(reflect(d,n),uSun)),60.)*sea;
    vec3 lit=day*1.15*sun*max(c,0.)+spec*sun*.55; float dk=smoothstep(.06,-.14,c);
    col=(lit*uEarthLight+(night*vec3(1.9,1.3,.72)*7.5+day*vec3(.02,.028,.06)+vec3(.0006,.0012,.003))*dk)*mix(1.,see,.8);
  }
  col=mix(space,col,cover);
  float tw=(1.-uDayness)*uGround*smoothstep(-.02,.9,el+.25); col+=mix(air,air*vec3(.55,.86,1.5),tw);
  float low=exp(-max(el,0.)*5.5); col+=uGlow*uGround*(low*vec3(.125,.064,.030)+exp(-max(el,0.)*1.6)*vec3(.011,.010,.017))*(1.-uDayness);
  col+=uGround*(1.-uDayness)*vec3(.004,.0085,.022);
  if(uGround>0.){
    float H=radians(15.), v=1.-(el+radians(3.))/(H+radians(3.)); vec2 lp=vec2(fract(az/(2.*PI)),v);
    vec4 land=v<0.?vec4(0.):v>1.?vec4(1.,0.,0.,1.):textureLod(uLand,lp,0.); if(el<radians(-2.9)) land=vec4(1.,0.,0.,1.);
    float depth=land.r; vec3 hz=texture(uSky,uv+vec2(0.,.0)).rgb; hz*=hz; vec3 body=mix(vec3(.004,.006,.012),vec3(.05,.07,.10),uDayness)+hz*.10*(1.-depth*.5);
    float tk=.75+.25*sin(uTime*1.7+land.g*900.); body+=land.g*vec3(1.,.70,.36)*1.1*(1.-uDayness)*tk+land.b*vec3(1.,.16,.10)*(.5+.5*sin(uTime*2.2+lp.x*400.))*(1.-uDayness*.7);
    body=mix(body,vec3(.0015,.002,.005),smoothstep(0.,-.35,el)*(1.-uDayness*.6)); col=mix(col,body,land.a*uGround);
  }
  col=tone(col*1.25); col=pow(col,vec3(1./2.2)); col+=(grain(gl_FragCoord.xy+fract(uTime))-.5)/160.; o=vec4(col,1.); }`;

export const STARS_V = HEAD + PROJECT + `layout(location=0) in float aRa; layout(location=1) in vec2 aMB; layout(location=2) in float aDec;
uniform mat3 uStars; uniform vec3 uZenith; uniform float uLimit,uGround,uPx,uTime,uGain; out vec4 vC; void main(){
  float ra=aRa*2.*PI, de=aDec*PI*.5, m=aMB.x*10.2-2., bv=aMB.y*3.-.5; vec3 d=uStars*vec3(cos(de)*cos(ra),cos(de)*sin(ra),sin(de));
  float el=dot(d,uZenith), air=1./(max(el,.03)+.05); float mm=m+uGround*.2*(air-1.);
  if((uGround>.5&&el<0.)||mm>uLimit){ gl_Position=vec4(9.); gl_PointSize=0.; return; }
  gl_Position=project(d); float b=clamp(uLimit-mm,0.,8.); gl_PointSize=uPx*(1.5+pow(b,1.25)*.72);
  vec3 c=bv<.4?mix(vec3(.62,.75,1.),vec3(1.),clamp((bv+.3)/.7,0.,1.)):mix(vec3(1.,.98,.94),vec3(1.,.66,.38),clamp((bv-.4)/1.3,0.,1.));
  float tw=1.+uGround*.22*(1.-el)*sin(uTime*(6.+fract(ra*77.)*5.)+ra*999.); vC=vec4(c,uGain*clamp(.16+b*.2,0.,1.)*tw); }`;
export const DOT_F = HEAD + `in vec4 vC; out vec4 o; void main(){ vec2 p=gl_PointCoord*2.-1.; float r=dot(p,p); if(r>1.) discard; float g=exp(-r*5.2)*.75+exp(-r*26.)*.9; o=vec4(vC.rgb*vC.a*g+vC.a*exp(-r*30.)*.35,0.); }`;

const PATH = `
layout(location=0) in vec3 aP0; layout(location=1) in vec3 aV0; layout(location=2) in vec3 aP1; layout(location=3) in vec3 aV1; layout(location=4) in vec4 aI;
uniform float uS,uH; uniform vec3 uCamKm,uSun; uniform float uRe;
vec3 at(float s){ float s2=s*s,s3=s2*s; return (2.*s3-3.*s2+1.)*aP0+(s3-2.*s2+s)*uH*aV0+(3.*s2-2.*s3)*aP1+(s3-s2)*uH*aV1; }
bool blocked(vec3 r){ vec3 d=r-uCamKm; float L=length(d); d/=L; float b=dot(uCamKm,d), c=dot(uCamKm,uCamKm)-uRe*uRe, D=b*b-c; if(D<0.||b>0.) return false; float t=-b-sqrt(D); return t>=-1. && t<L; }
float lit(vec3 r){ float a=dot(r,uSun); if(a>=0.) return 1.; float off=sqrt(max(0.,dot(r,r)-a*a)); return smoothstep(uRe+a*.0046,uRe-a*.0047,off); }`;

export const SAT_V = HEAD + PROJECT + PATH + `uniform vec3 uColors[8]; uniform int uMask,uTrain; uniform float uPx,uLimit,uSpace,uGhost,uEyeOnly; uniform vec3 uZenith; out vec4 vC; flat out float vSeen; void main(){
  int kind=int(aI.y); gl_PointSize=0.; gl_Position=vec4(9.); vSeen=0.; if(aP0==vec3(0.)||(uMask&(1<<kind))==0) return;
  vec3 r=at(uS); if(blocked(r)) return; vec3 rel=r-uCamKm; float L=length(rel); vec3 d=rel/L; gl_Position=project(d); float l=lit(r); vec3 c=uColors[kind];
  if(uSpace>.5){ float s=clamp(26000./L,.75,2.6); float a=mix(.32,1.,l)*(kind==7?.75:.95); gl_PointSize=uPx*(1.5*s+1.1+(kind==0?3.:0.)); vC=vec4(c*mix(.55,1.,l),a*.95*uGhost); return; }
  float el=asin(clamp(dot(d,uZenith),-1.,1.)); float ph=acos(clamp(dot(uSun,-d),-1.,1.)); bool flat_=kind==1||kind==2;
  float f=max(.02,sin(ph)+(PI-ph)*cos(ph)); float air=1./(sin(max(el,.02))+.03); float m=aI.x+5.*log(L/1000.)/log(10.)-(flat_?0.:2.5*log(f)/log(10.))+.22*(air-1.)-2.5*log(max(l,.001))/log(10.);
  float edge=smoothstep(0.,.05,el); bool seen=m<uLimit&&el>.05; vSeen=seen?1.:0.;
  if(seen){ float b=clamp(uLimit-m,0.,7.); gl_PointSize=uPx*(9.+b*3.6); vC=vec4(mix(c,vec3(1.),.6),.85+b*.15); }
  else { if(uEyeOnly>.5){ gl_PointSize=0.; gl_Position=vec4(9.); return; } gl_PointSize=uPx*mix(5.6,4.4,smoothstep(600.,20000.,L)); vC=vec4(c,mix(.42,.8,l)*edge*uGhost); } }`;

export const TRAIL_V = HEAD + PROJECT + PATH + `uniform vec3 uColors[8]; uniform float uTail,uPx,uGhost,uEyeOnly; uniform vec2 uView; uniform vec3 uZenith; uniform int uMask; out vec4 vC; void main(){
  const int N=14; int seg=gl_VertexID/6, k=gl_VertexID%6; int e=(k==1||k==3||k==4)?1:0; float side=(k==0||k==1||k==3)?-1.:1.;
  int kind=int(aI.y); gl_Position=vec4(9.); if((uMask&(1<<kind))==0) return; if(uEyeOnly>.5&&aI.z<.5) return;
  float a=float(seg)/float(N), b=float(seg+1)/float(N); vec3 A=at(uS-a*uTail)-uCamKm, B=at(uS-b*uTail)-uCamKm; float ea=dot(normalize(A),uZenith), eb=dot(normalize(B),uZenith); if(ea<0.||eb<0.) return;
  vec4 pa=project(normalize(A)), pb=project(normalize(B)); if(pa.x>5.||pb.x>5.) return; vec2 q=(pb.xy-pa.xy)*uView; float ql=length(q); if(ql<.01||ql>900.) return; vec2 n=vec2(-q.y,q.x)/ql;
  float t=e==1?b:a; vec4 p=e==1?pb:pa; float seen=aI.z; float w=uPx*mix(.8,1.5,seen)*(1.-t*.6); p.xy+=n*side*w/uView; gl_Position=p; float l=lit(at(uS-t*uTail));
  vC=vec4(uColors[kind],(1.-t)*(1.-t)*mix(.34*mix(.5,1.,l),.85*l,seen)*uGhost*smoothstep(0.,.06,ea)); }`;
export const FLAT_F = HEAD + `in vec4 vC; out vec4 o; void main(){ o=vec4(vC.rgb*vC.a,0.); }`;

// Free lines and dots for lessons, orbits and constellations. Lines are strips of km positions or, with uFar, of directions.
export const LINE_V = HEAD + PROJECT + `layout(location=0) in vec3 aA; layout(location=1) in vec3 aB; layout(location=2) in vec2 aT; uniform vec3 uCamKm; uniform vec4 uColor; uniform float uFar,uW,uRe,uHide,uDash; uniform vec2 uView,uFade; out vec4 vC; out float vD;
bool blocked(vec3 r){ vec3 d=r-uCamKm; float L=length(d); d/=L; float b=dot(uCamKm,d), c=dot(uCamKm,uCamKm)-uRe*uRe, D=b*b-c; if(D<0.||b>0.) return false; float t=-b-sqrt(D); return t>=-1.&&t<L; }
void main(){ int k=gl_VertexID; float e=(k==1||k==3||k==4)?1.:0., side=(k==0||k==1||k==3)?-1.:1.; vec3 A=uFar>.5?aA:aA-uCamKm, B=uFar>.5?aB:aB-uCamKm; vec4 pa=project(normalize(A)), pb=project(normalize(B)); gl_Position=vec4(9.);
  if(pa.x>5.||pb.x>5.) return; vec2 q=(pb.xy-pa.xy)*uView; float ql=length(q); if(ql>uView.x*1.2||ql<1e-4) return; vec2 n=vec2(-q.y,q.x)/max(ql,1e-4); vec4 p=e>.5?pb:pa; p.xy+=n*side*uW/uView; gl_Position=p;
  float t=mix(aT.x,aT.y,e); float hide=uFar<.5&&blocked(e>.5?aB:aA)?uHide:1.; vC=vec4(uColor.rgb,uColor.a*hide*mix(uFade.x,uFade.y,t)); vD=t*uDash; }`;
export const LINE_F = HEAD + `in vec4 vC; in float vD; out vec4 o; void main(){ if(fract(vD)>.55&&vD>0.) discard; o=vec4(vC.rgb*vC.a,vC.a*.0); }`;
export const POINT_V = HEAD + PROJECT + `layout(location=0) in vec3 aP; layout(location=1) in vec4 aC; layout(location=2) in float aS; uniform vec3 uCamKm; uniform float uPx,uRe; out vec4 vC;
bool blocked(vec3 r){ vec3 d=r-uCamKm; float L=length(d); d/=L; float b=dot(uCamKm,d), c=dot(uCamKm,uCamKm)-uRe*uRe, D=b*b-c; if(D<0.||b>0.) return false; float t=-b-sqrt(D); return t>=-1.&&t<L; }
void main(){ gl_PointSize=0.; gl_Position=vec4(9.); if(blocked(aP)) return; gl_Position=project(normalize(aP-uCamKm)); gl_PointSize=uPx*aS; vC=aC; }`;
// The shadow Earth throws: a faint solid body, drawn from both sides.
export const CONE_V = HEAD + PROJECT + `uniform vec3 uCamKm,uSun; uniform float uRe,uLen; out float vT; void main(){
  const int N=48; int s=gl_VertexID/6, k=gl_VertexID%6; float e=(k==1||k==3||k==4)?1.:0., q=(k==0||k==1||k==3)?0.:1.; float a=(float(s)+q)/float(N)*2.*PI; vec3 x=normalize(cross(uSun,vec3(0.,0.,1.))), y=cross(uSun,x);
  vec3 p=(x*cos(a)+y*sin(a))*(uRe*(1.-e*uLen*.0046/uRe))-uSun*e*uLen; vT=e; gl_Position=project(normalize(p-uCamKm)); }`;
export const CONE_F = HEAD + `in float vT; out vec4 o; uniform float uA; void main(){ float a=uA*smoothstep(1.,.0,vT)*(1.-vT); o=vec4(vec3(.055,.085,.22)*a,a*.42); }`;
