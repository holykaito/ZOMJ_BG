/**
 * Hiệu ứng phủ của từng hệ trên thẻ thức thần / Boss (đợt 24, 25). Ảnh đứng yên, chỉ cộng sáng `a` và nhân tối `mul`.
 * Đợt 26: mỗi tổ hợp hệ là một shader nhỏ riêng (trước đây một shader lớn chứa cả 11 hệ, biên dịch lâu và nặng hơn).
 * v: 0..1; q: toạ độ đã sửa tỉ lệ; low: đậm dần ở nửa dưới (chân thẻ bị bảng tên che nên hiệu ứng dâng từ dưới bắt đầu cao hơn mép ảnh).
 */
const HELPERS = `
float h(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return n(p)*.55+n(p*2.1+7.)*.3+n(p*4.3+3.)*.15;}
vec2 rot(vec2 p,float a){float s=sin(a),c=cos(a);return vec2(c*p.x-s*p.y,s*p.x+c*p.y);}
// ô lưới hạt trôi theo dir: trả về vị trí trong ô (xy), số ngẫu nhiên (z), 0 nếu ô trống
vec3 cell(vec2 q,vec2 dir,float d,float T,float keep){vec2 g=q*d-dir*T;vec2 c=floor(g);float k=h(c+seed);
 vec2 o=vec2(h(c+1.7),h(c+5.1))*.5+.25;o.x+=sin(T*1.3+k*40.)*.12;return vec3(fract(g)-o,k>keep?k:0.);}
float dotm(vec2 q,vec2 dir,float d,float r,float T){vec3 c=cell(q,dir,d,T,.62);return c.z>0.?smoothstep(r,0.,length(c.xy))*(.55+.45*sin(T*3.+c.z*60.)):0.;}
// hạt hình lá / cánh hoa xoay
float leaf(vec2 q,vec2 dir,float d,vec2 r,float T){vec3 c=cell(q,dir,d,T,.6);if(c.z<=0.)return 0.;vec2 p=rot(c.xy,T*1.6+c.z*50.);p.x*=1.+.6*sin(T*2.4+c.z*30.);
 p.y+=p.x*p.x*2.;return smoothstep(1.,.55,length(p/r));}
float bolt(vec2 p,float x0,float s){float x=x0+(n(vec2(p.y*6.,s))-.5)*.42+(n(vec2(p.y*21.,s+4.))-.5)*.13;float d=abs(p.x-x);return .010/(d+.006)+.05*smoothstep(.12,0.,d);}`;

/** Thứ tự khớp với FX trong LiveArt.tsx. */
const ELEMENT = [
  // Bách Tướng
  `// Bách Tướng: vòng ấn vàng xoay + cánh hoa
  vec2 p=(v-vec2(.5,.46))*vec2(1.,1./asp);float r=length(p),an=atan(p.y,p.x);
  float ring=smoothstep(.012,0.,abs(r-.47))+smoothstep(.007,0.,abs(r-.42))+smoothstep(.018,0.,abs(r-.445))*step(.55,fract((an+T*.35)*3.82))+smoothstep(.01,0.,abs(r-.52))*step(.7,fract((an-T*.25)*1.91));
  a+=vec3(1.,.8,.36)*ring*(.85+.2*sin(T*1.6));
  a+=vec3(1.,.66,.74)*(leaf(q,vec2(.35,.55),5.,vec2(.17,.1),T)+leaf(q+3.,vec2(.2,.8),8.,vec2(.15,.09),T))*.95;
`,
  // Hỏa
  `// Hoả: lưỡi lửa liếm từ dưới và hai mép + tàn lửa
  float y=max(.83-v.y,0.),sd=abs(v.x-.5)*2.;
  float nz=fbm(vec2(q.x*6.5,q.y*3.2+T*1.9))*.75+n(vec2(q.x*15.+sin(T+v.y*9.)*.3,q.y*6.+T*3.6))*.35;
  float f=.12+.34*sd*sd-y*(1.75-.7*sd*sd)+(nz-.5)*1.5;
  float o=smoothstep(.0,.16,f),i=smoothstep(.2,.38,f),co=smoothstep(.45,.8,f);
  a+=(vec3(.85,.13,.02)*o*(1.-i)*1.+vec3(1.,.45,.05)*i*(1.-co)*.85+vec3(1.,.78,.3)*co*.8)*(.55+.6*nz);
  a+=vec3(1.,.5,.12)*smoothstep(.05,0.,abs(f-.08))*.35;
  a+=vec3(1.,.55,.15)*(dotm(q,vec2(.12,-1.5),6.,.12,T)+dotm(q+3.,vec2(-.15,-2.3),10.,.13,T))*1.2;
`,
  // Thủy
  `// Thuỷ: hai lớp sóng dâng ở chân, vân nước, bọt khí
  float w1=.6+.035*sin(v.x*8.+T*1.8)+.02*sin(v.x*17.-T*2.3),w2=.7+.03*sin(v.x*10.-T*1.5+2.);
  a+=vec3(.05,.35,.62)*smoothstep(w1,w1+.03,v.y)*.55+vec3(.1,.5,.75)*smoothstep(w2,w2+.02,v.y)*.45;
  a+=vec3(.75,.97,1.)*(smoothstep(.014,0.,abs(v.y-w1))+smoothstep(.012,0.,abs(v.y-w2)));
  float c=abs(sin(q.x*13.+sin(q.y*11.+T)*1.6+T*.8)+sin(q.y*15.-T*1.1+sin(q.x*9.-T*.7)*1.5));
  a+=vec3(.35,.8,1.)*pow(max(1.-c*.75,0.),4.)*(.25+.6*low);
  vec3 b=cell(q,vec2(.05,-.8),6.,T,.6);if(b.z>0.){float r=length(b.xy),R=.07+.09*fract(b.z*9.);a+=vec3(.75,.95,1.)*(smoothstep(.028,0.,abs(r-R))+smoothstep(.05,0.,length(b.xy+R*.4))*.8);}
`,
  // Phong
  `// Phong: các dải gió cong + lá bay ngang
  for(int i=0;i<4;i++){float j=float(i);float y=.16+j*.23+.07*sin(v.x*3.4+T*.9+j*2.1)+.02*sin(v.x*9.-T*2.+j);float hd=fract(T*.34+j*.37)*1.9-.45;
   float s=smoothstep(.62,0.,hd-v.x)*smoothstep(0.,.05,hd-v.x);a+=vec3(.75,1.,.9)*(smoothstep(.016,0.,abs(v.y-y))+.55*smoothstep(.06,0.,abs(v.y-y-.022))+.5*smoothstep(.008,0.,abs(v.y-y+.03+.02*v.x)))*s*1.15;}
  a+=vec3(.6,1.,.6)*leaf(q,vec2(2.1,.45),6.,vec2(.2,.09),T)+vec3(.85,1.,.9)*leaf(q+4.,vec2(2.9,.2),9.,vec2(.13,.05),T)*.7;
`,
  // Mộc
  `// Mộc: lá rơi xoay, nắng xuyên tán, đom đóm
  a+=vec3(.42,.92,.25)*(leaf(q,vec2(.25,.6),5.,vec2(.2,.1),T)+leaf(q+5.,vec2(-.2,.85),8.,vec2(.17,.085),T));
  float g=v.x*1.2-v.y*.7;a+=vec3(.75,1.,.4)*pow(.5+.5*sin(g*15.+T*.4),4.)*(1.-v.y)*.3;
  a+=vec3(.4,.85,.3)*low*fbm(q*5.+vec2(0.,T*.25))*.45+vec3(.9,1.,.5)*dotm(q+2.,vec2(.1,-.4),7.,.11,T);
`,
  // Thổ
  `// Thổ: đá nứt phát sáng ở chân, đá vụn bay lên, bụi cát
  vec2 g=q*7.;vec2 i=floor(g),f=fract(g);float d1=9.,d2=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=vec2(float(x),float(y));vec2 r=o+vec2(h(i+o),h(i+o+9.))-f;float d=dot(r,r);if(d<d1){d2=d1;d1=d;}else if(d<d2)d2=d;}
  float cr=smoothstep(.09,.0,sqrt(d2)-sqrt(d1));a+=vec3(1.,.62,.18)*cr*smoothstep(.46,.8,v.y+.08*fbm(q*4.))*(.75+.35*sin(T*2.));
  vec3 b=cell(q,vec2(.08,-.55),4.,T,.35);if(b.z>0.){vec2 p=rot(b.xy,T*.8+b.z*30.);float s=.09+.09*fract(b.z*17.);float r=max(abs(p.x)+abs(p.y)*.55,abs(p.y)*1.15);mul*=1.-.6*smoothstep(s,s*.8,r);a+=vec3(.85,.6,.32)*smoothstep(s,s*.8,r)*(.45+.55*step(p.y,p.x*.4));}
  a+=vec3(.95,.75,.45)*fbm(vec2(q.x*3.-T*.5,q.y*7.))*low*.4+vec3(1.,.85,.5)*dotm(q,vec2(.6,-.2),11.,.12,T)*.8;
`,
  // Kim
  `// Kim: vệt thép quét, sao sáng bốn cánh
  float g=fract((v.x+v.y*.5)*.5-T*.22);a+=vec3(1.,.95,.75)*(smoothstep(.07,0.,abs(g-.5))*.6+smoothstep(.015,0.,abs(g-.62))*.5);
  for(int i=0;i<2;i++){float j=float(i);vec2 z=q*(4.+j*2.);vec2 c=floor(z);float r=h(c+seed+j*7.);float w=T*.9+r*20.;float r2=h(c+floor(w)+j);if(r2>.68){vec2 p=fract(z)-.5-(vec2(h(c+floor(w)*1.3),h(c+floor(w)*2.1))-.5)*.5;
   float s=sin(3.1416*fract(w));a+=vec3(1.,.93,.65)*s*(.012/(abs(p.x*p.y)*14.+.012))*smoothstep(.42,.0,length(p))*1.5;}}
  a+=vec3(1.,.8,.35)*dotm(q,vec2(.05,-.3),9.,.09,T);
`,
  // Lôi
  `// Lôi: tia sét phân nhánh, loé sáng, tia điện quanh mép
  float g=T*1.7,o=floor(g),f=fract(g);float on=step(.38,h(vec2(o,seed)));float dec=pow(1.-f,1.3)*on*(.65+.35*step(.5,fract(f*9.)));
  float x=.22+.56*h(vec2(o,3.));a+=vec3(.78,.7,1.)*(bolt(v,x,o)*.95+bolt(v,x+.16*(v.y-.2),o+9.)*.4*step(.35,v.y))*dec+vec3(.5,.42,.9)*dec*.18;
  float ed=min(min(v.x,1.-v.x),min(v.y,1.-v.y)),ar=n(vec2((v.x+v.y)*16.,floor(T*11.)))*.075;a+=vec3(.62,.6,1.)*smoothstep(.016,0.,abs(ed-ar))*step(.45,n(vec2((v.x-v.y)*4.,floor(T*7.))));
  a+=vec3(.8,.75,1.)*dotm(q,vec2(.3,-.9),10.,.1,T);
`,
  // Hàn
  `// Hàn: băng kết ở mép, bông tuyết sáu cánh, sương lạnh
  float ed=min(min(v.x,1.-v.x)*1.1,min(v.y+.04,1.-v.y));float cr=9.;for(int i=0;i<3;i++){vec2 z=rot(q+.03*n(q*6.),float(i)*1.047+.3)*(13.+float(i)*3.);z.x+=floor(z.y)*.37;cr=min(cr,min(abs(fract(z.x)-.5),abs(fract(z.y)-.5)+.25*step(.5,h(floor(z)))));}float fr=smoothstep(.17+.03*sin(T*.8),.0,ed-.09*fbm(q*9.));
  a+=vec3(.62,.86,1.)*fr*(.42+.75*smoothstep(.07,0.,cr));
  for(int i=0;i<2;i++){float j=float(i);vec3 c=cell(q+j*4.,vec2(.18-.3*j,.5+.3*j),5.+j*4.,T,.55);if(c.z>0.){vec2 p=rot(c.xy,T*.6+c.z*20.);float r=length(p),s=.15,an=abs(fract(atan(p.y,p.x)*.95493+.5)-.5)*r*1.05;
   a+=vec3(.95,.99,1.)*(smoothstep(.022,.0,an)*smoothstep(s,s*.8,r)+smoothstep(.02,0.,abs(r-s*.58))*step(an,.045)*.7+smoothstep(.04,0.,r));}}
  a+=vec3(.6,.8,.95)*fbm(vec2(q.x*3.+T*.3,q.y*5.))*low*.4;
`,
  // Ám
  `// Ám: khói đen tím cuộn từ mép, ma trơi
  float ed=max(abs(v.x-.5)*1.7,(v.y-.25)*1.15);float s=fbm(vec2(q.x*3.4+T*.25,q.y*3.4+T*.55)+fbm(q*3.-T*.2));float sm=smoothstep(.75,1.25,ed+s*.75);
  mul*=1.-.8*sm;a+=vec3(.42,.1,.72)*sm*s*1.05+vec3(.55,.2,.95)*smoothstep(.06,0.,abs(ed+s*.75-.88))*.45;
  vec3 c=cell(q,vec2(.1,-.7),4.,T,.6);if(c.z>0.){vec2 p=c.xy;p.x+=sin(p.y*16.+T*5.)*.025;float fl=smoothstep(.13,.0,length(vec2(p.x*1.5,p.y>0.?p.y*1.3:p.y*.55)));a+=mix(vec3(.5,.15,.95),vec3(.9,.75,1.),fl)*fl*1.1;}
`,
  // Quang
  `// Quang: tia nắng toả từ trên, hào quang, bụi sáng
  vec2 p=v-vec2(.5,-.12);float g=atan(p.x,p.y);float r=pow(.5+.5*sin(g*18.+T*.45)*sin(g*11.-T*.33+1.),2.);
  a+=vec3(1.,.92,.6)*r*smoothstep(1.15,.1,length(p))*.62;
  vec2 c=(v-vec2(.5,.27))*vec2(1.,1./asp);a+=vec3(1.,.9,.55)*(smoothstep(.02,0.,abs(length(c)-.36-.008*sin(T*1.7)))*.55+smoothstep(.09,0.,abs(length(c)-.36))*.2);
  a+=vec3(1.,.96,.72)*(dotm(q,vec2(.05,-.35),6.,.12,T)+dotm(q+3.,vec2(-.06,-.55),10.,.12,T))*1.15;
`,
];
/** Đợt 25: độ đậm từng hệ. Hoả và Bách Tướng vốn sáng và phủ rộng nhất nên hạ nhiều hơn. */
const gain = (k: number) => (k === 0 ? '.4' : k === 1 ? '.36' : '.62');

export function elementFrag(fx: number, fx2: number): string {
  const ks = [...new Set(fx2 >= 0 ? [fx, fx2] : [fx])];
  const fn = (k: number) => `void el${k}(vec2 q,float T,inout vec3 a,inout float mul){float low=smoothstep(.3,.85,v.y);\n${ELEMENT[k]}}\n`;
  const layer = (k: number, q: string, T: string) => `{vec3 e=vec3(0.);float m=1.;el${k}(${q},${T},e,m);a+=min(e,vec3(1.2))*${gain(k)};mul*=mix(1.,m,${gain(k)});}\n`;
  return `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v;uniform sampler2D tex;uniform float t,seed,asp;
${HELPERS}
${ks.map(fn).join('')}
void main(){
 vec3 c=texture2D(tex,v).rgb,a=vec3(0.);float mul=1.,T=t+seed*31.;vec2 q=vec2(v.x,v.y/asp);
 ${layer(fx, 'q', 'T')}${fx2 >= 0 ? layer(fx2, 'q+17.3', 'T+5.') + 'a*=.78;' : ''}
 // chừa khuôn mặt cho dễ nhìn
 a*=mix(.38,1.,smoothstep(.12,.42,length((v-vec2(.5,.36))*vec2(1.,.8))));
 gl_FragColor=vec4(1.-(1.-c*mul)*(1.-clamp(a,0.,1.)),1.);}`;
}
