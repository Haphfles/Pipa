// Sky and clouds, rendered to a panorama
import * as THREE from 'three';

export const SUN = new THREE.Vector3(0.3, 0.2, -0.93).normalize();

export const PANO_GLSL = /* glsl */ `
const float TAU2 = 6.2831853;
vec2 panoUV(vec3 d){ return vec2(atan(d.x, -d.z)/TAU2 + .5, sqrt(clamp(asin(clamp(d.y,0.,1.))/1.5707963, 0., 1.))); }
vec3 panoDir(vec2 uv){ float a=(uv.x-.5)*TAU2, e=uv.y*uv.y*1.5707963; return vec3(sin(a)*cos(e), sin(e), -cos(a)*cos(e)); }
`;

function noise3D(N) {
  // R: soft billows, G: fine worley. Tiles in every direction.
  const data = new Uint8Array(N * N * N * 4);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const mkW = (c) => ({ c, pts: Float32Array.from({ length: c * c * c * 3 }, rnd) });
  const W = [4, 8, 16].map(mkW);
  const worley = ({ c, pts }, x, y, z) => {
    x *= c;
    y *= c;
    z *= c;
    const X = Math.floor(x),
      Y = Math.floor(y),
      Z = Math.floor(z);
    let m = 9;
    for (let k = -1; k < 2; k++)
      for (let j = -1; j < 2; j++)
        for (let i = -1; i < 2; i++) {
          const a = X + i,
            b = Y + j,
            d = Z + k,
            q = ((((d + c) % c) * c + ((b + c) % c)) * c + ((a + c) % c)) * 3;
          const dx = a + pts[q] - x,
            dy = b + pts[q + 1] - y,
            dz = d + pts[q + 2] - z,
            s = dx * dx + dy * dy + dz * dz;
          if (s < m) m = s;
        }
    return 1 - Math.min(1, Math.sqrt(m));
  };
  const V = [4, 8, 16].map((c) => ({ c, v: Float32Array.from({ length: c * c * c }, rnd) }));
  const val = ({ c, v }, x, y, z) => {
    x *= c;
    y *= c;
    z *= c;
    const X = Math.floor(x),
      Y = Math.floor(y),
      Z = Math.floor(z);
    const s = (t) => t * t * (3 - 2 * t),
      u = s(x - X),
      w = s(y - Y),
      t = s(z - Z),
      g = (i, j, k) => v[(((Z + k) % c) * c + ((Y + j) % c)) * c + ((X + i) % c)];
    const L = (a, b, f) => a + (b - a) * f;
    return L(
      L(L(g(0, 0, 0), g(1, 0, 0), u), L(g(0, 1, 0), g(1, 1, 0), u), w),
      L(L(g(0, 0, 1), g(1, 0, 1), u), L(g(0, 1, 1), g(1, 1, 1), u), w),
      t,
    );
  };
  let o = 0;
  for (let z = 0; z < N; z++)
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const a = x / N,
          b = y / N,
          c = z / N;
        const w0 = worley(W[0], a, b, c),
          w1 = worley(W[1], a, b, c),
          w2 = worley(W[2], a, b, c);
        const v = val(V[0], a, b, c) * 0.55 + val(V[1], a, b, c) * 0.3 + val(V[2], a, b, c) * 0.15;
        data[o++] = 255 * Math.min(1, Math.max(0, v * 0.5 + (w0 * 0.6 + w1 * 0.4) * 0.5));
        data[o++] = 255 * (w0 * 0.3 + w1 * 0.4 + w2 * 0.3);
        data[o++] = 255 * v;
        data[o++] = 255;
      }
  const t = new THREE.Data3DTexture(data, N, N, N);
  t.format = THREE.RGBAFormat;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

const bakeFrag = /* glsl */ `
precision highp float; precision highp sampler3D;
in vec2 vUv; out vec4 o;
uniform sampler3D N; uniform vec3 sun; uniform float time,mie,cover;
${PANO_GLSL}
const float RE=6360e3, RA=6420e3;
const vec3 BR=vec3(5.8,13.5,33.1)*1e-6, BO=vec3(.65,1.88,.085)*1e-6; 
#define BM (3.6e-6*mie)
vec2 sph(vec3 p, vec3 d, float r){ float b=dot(p,d), c=dot(p,p)-r*r, h=b*b-c; if(h<0.) return vec2(1e9,-1e9); h=sqrt(h); return vec2(-b-h,-b+h); }
vec3 sunT(vec3 p){ float t=sph(p,sun,RA).y, s=t/8.; vec3 a=vec3(0); for(int i=0;i<8;i++){ float h=max(0.,length(p+sun*s*(float(i)+.5))-RE); a+=(BR*exp(-h/8e3)+BM*1.1*exp(-h/1200.)+BO*max(0.,1.-abs(h-25e3)/15e3))*s; } return exp(-a); }
vec3 scatter(vec3 d, float tmax){
  vec3 p=vec3(0,RE+60.,0); float t=min(tmax,sph(p,d,RA).y), mu=dot(d,sun), g=.74; vec3 R=vec3(0),M=vec3(0),a=vec3(0); float prev=0.;
  for(int i=0;i<24;i++){ float f=(float(i)+1.)/24.; float x=t*f*f, s=x-prev; vec3 q=p+d*(prev+s*.5); prev=x; float h=max(0.,length(q)-RE);
    float hr=exp(-h/8e3), hm=exp(-h/1200.); a+=(BR*hr+BM*1.1*hm+BO*max(0.,1.-abs(h-25e3)/15e3))*s; vec3 T=sunT(q)*exp(-a); R+=T*hr*s; M+=T*hm*s; }
  float pr=.0597*(1.+mu*mu), pm=.1194*((1.-g*g)*(1.+mu*mu))/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5));
  return 22.*(R*BR*(pr+.022)+M*BM*(pm+.02));
}
const float C0=1050., C1=2500.;
float dens(vec3 p, bool fine){
  float h=(length(p)-RE-C0)/(C1-C0); if(h<0.||h>1.) return 0.;
  vec3 q=p-vec3(0,RE,0); q.z-=time*9.; q.x+=time*2.;
  float cov=texture(N,vec3(mat2(.8,.6,-.6,.8)*q.xz/21000.,.37)).b*.62+texture(N,vec3(mat2(.45,.89,-.89,.45)*q.xz/7600.,.71)).b*.38;
  cov=smoothstep(.36,.62,cov+cover);
  vec3 q1=mat3(.36,.48,-.8,-.8,.6,0.,.48,.64,.6)*q, q2=mat3(.6,0.,.8,.64,.6,-.48,-.48,.8,.36)*q;
  float base=texture(N,q1/5600.).r*.62+texture(N,q2/2900.).r*.38;
  float prof=smoothstep(0.,.09,h)*(1.-smoothstep(.25+.7*cov,.45+.75*cov,h));
  float d=base*prof-(1.-cov*.62); d=d/.42; if(d<=0.) return 0.;
  if(fine){ float e=texture(N,q1/1500.).g*.5+texture(N,q2/520.).g*.32+texture(N,q/190.).g*.18; d-=(1.-e)*.75*(1.-d*.55); }
  return clamp(d*2.6,0.,1.);
}
float hg(float m,float g){ return .0796*(1.-g*g)/pow(1.+g*g-2.*g*m,1.5); }
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){
  vec3 d=panoDir(vUv); d.y=max(d.y,.0008); d=normalize(d);
  vec3 sky=scatter(d,1e9), p=vec3(0,RE+60.,0); float mu=dot(d,sun);
  // high thin cirrus
  float tc=sph(p,d,RE+8000.).y; vec2 c=(p+d*tc).xz; c.y-=time*22.;
  vec2 cs=vec2(c.x+c.y*.35,c.y*.28); float ci=texture(N,vec3(cs/26000.,.2)).b*.6+texture(N,vec3(cs/7000.,.6)).b*.28+texture(N,vec3(cs/2300.,.9)).g*.2;
  ci=smoothstep(.5,.86,ci)*.5*exp(-tc/90000.);
  vec3 SC=sunT(vec3(0,RE+8000.,0))*7.;
  sky=mix(sky,SC*(.09+hg(mu,.72)*.5)+sky*.5,ci);
  float T=1.; vec3 L=vec3(0); float t0=sph(p,d,RE+C0).y, t1=sph(p,d,RE+C1).y; t1=min(t1,t0+16000.);
  float dist=t0;
  if(t0<60000.){
    vec3 lit=sunT(vec3(0,RE+1800.,0))*9.; vec3 amb=scatter(vec3(0,1,0),1e9)*1.5+vec3(.05,.06,.08); float ds=(t1-t0)/float(STEPS), t=t0+ds*h12(gl_FragCoord.xy); float acc=0.,wa=0.;
    float ph=mix(hg(mu,.82)*.95,hg(mu,-.12),.45)+.045;
    for(int i=0;i<STEPS;i++){
      vec3 q=p+d*t; float n=dens(q,true);
      if(n>0.){ float tau=0., s=70., x=0.; for(int j=0;j<6;j++){ x+=s; tau+=dens(q+sun*x,j<2)*s; s*=1.6; }
        float h=clamp((length(q)-RE-C0)/(C1-C0),0.,1.); tau*=.0065;
        vec3 e=lit*ph*(exp(-tau)+.35*exp(-tau*.28)+.12*exp(-tau*.08))*(1.-.6*exp(-n*5.)) + amb*(.25+.75*h)*.5;
        float a=1.-exp(-n*ds*.013); L+=T*a*e; acc+=T*a*t; wa+=T*a; T*=1.-a; if(T<.01) break; }
      t+=ds; }
    if(wa>0.) dist=acc/wa;
    float hz=exp(-dist/22000.); vec3 col=L*hz+sky*(1.-T)*(1.-hz); L=col; T=mix(1.,T,1.); 
  }
  o=vec4(sky*T+L, T*(1.-ci*.7));
}`;

export class Sky {
  constructor(renderer, { width = 2048, steps = 72, strips = 64 } = {}) {
    this.r = renderer;
    this.w = width;
    this.h = width / 2;
    this.strips = strips;
    const mk = () =>
      new THREE.WebGLRenderTarget(this.w, this.h, {
        type: THREE.HalfFloatType,
        wrapS: THREE.RepeatWrapping,
        depthBuffer: false,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
      });
    this.t = [mk(), mk(), mk()]; // shown from, shown to, being painted
    this.scene = new THREE.Scene();
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.bake = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      defines: { STEPS: steps },
      fragmentShader: bakeFrag.replace(
        'precision highp float; precision highp sampler3D;',
        'precision highp sampler3D;',
      ),
      vertexShader: 'out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
      uniforms: { N: { value: noise3D(64) }, sun: { value: SUN }, time: { value: 0 }, mie: { value: 1 }, cover: { value: 0 } },
    });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.bake);
    q.frustumCulled = false;
    this.scene.add(q);
    this.strip = 0;
    this.epoch = 0;
    this.mix = 0;
    this.period = 26;
    this.ready = false;
    this.u = {
      panoA: { value: this.t[0].texture },
      panoB: { value: this.t[1].texture },
      panoMix: { value: 0 },
      air: { value: new THREE.Vector4(1.05, 0.95, 1.03, 1) },
    };
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(9000, 48, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: { ...this.u, sun: { value: SUN }, disc: { value: 1 } },
        vertexShader:
          'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
        fragmentShader: `varying vec3 vD; uniform sampler2D panoA,panoB; uniform float panoMix,disc; uniform vec3 sun; ${PANO_GLSL}
        void main(){ vec3 d=normalize(vD); vec2 uv=panoUV(d); vec4 c=mix(textureLod(panoA,uv,0.),textureLod(panoB,uv,0.),panoMix);
          float a=acos(clamp(dot(d,sun),-1.,1.)); float s=smoothstep(.0125,.0105,a)*34.+exp(-a*46.)*1.5+exp(-a*10.)*.12;
          c.rgb+=vec3(1.,.74,.42)*s*disc*c.a; if(d.y<0.) c.rgb*=mix(1.,.45,smoothstep(0.,-.25,d.y)); gl_FragColor=vec4(c.rgb,1.); }`,
      }),
    );
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
  }
  paint(target, i, time) {
    const r = this.r,
      old = r.getRenderTarget(),
      y0 = Math.floor((i * this.h) / this.strips),
      y1 = Math.floor(((i + 1) * this.h) / this.strips);
    this.bake.uniforms.time.value = time;
    target.scissorTest = true;
    target.scissor.set(0, y0, this.w, y1 - y0);
    const ac = r.autoClear;
    r.autoClear = false;
    r.setRenderTarget(target);
    r.render(this.scene, this.cam);
    r.setRenderTarget(old);
    r.autoClear = ac;
  }
  // another place, another sky: call first() again after this
  set({ sun, mie = 1, cover = 0, air = [1.05, 0.95, 1.03, 1] }) {
    SUN.set(...sun).normalize();
    this.bake.uniforms.mie.value = mie;
    this.bake.uniforms.cover.value = cover;
    this.u.air.value.set(...air);
    this.strip = 0;
    this.mix = 0;
    this.ready = false;
    this.u.panoA.value = this.t[0].texture;
    this.u.panoB.value = this.t[1].texture;
    this.u.panoMix.value = 0;
  }
  // first paint: returns progress 0..1
  first() {
    const n = this.strips,
      i = this.strip++;
    this.paint(this.t[i < n ? 0 : 1], i % n, i < n ? 0 : this.period);
    if (this.strip >= n * 2) {
      this.strip = 0;
      this.epoch = 2;
      this.ready = true;
    }
    return Math.min(1, i / (n * 2 - 1));
  }
  step(dt) {
    this.mix += dt / this.period;
    if (this.strip < this.strips && this.mix > (this.strip + 0.5) / (this.strips + 2))
      this.paint(this.t[2], this.strip++, this.epoch * this.period);
    if (this.mix >= 1 && this.strip >= this.strips) {
      this.t.push(this.t.shift());
      this.mix -= 1;
      this.strip = 0;
      this.epoch++;
      this.u.panoA.value = this.t[0].texture;
      this.u.panoB.value = this.t[1].texture;
    }
    this.u.panoMix.value = Math.min(1, this.mix);
  }
  environment() {
    // environment map
    const p = new THREE.PMREMGenerator(this.r),
      s = new THREE.Scene();
    this.dome.material.uniforms.disc.value = 0.03;
    const par = this.dome.parent;
    s.add(this.dome);
    const e = p.fromScene(s, 0.02, 1, 20000).texture;
    if (par) par.add(this.dome);
    this.dome.material.uniforms.disc.value = 1;
    return e;
  }
  // add distance haze to a material
  haze(mat, extra) {
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.u, { hSun: { value: SUN } });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vHz;')
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\n vec4 hz=vec4(transformed,1.);\n#ifdef USE_INSTANCING\n hz=instanceMatrix*hz;\n#endif\n vHz=(modelMatrix*hz).xyz;',
        );
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec3 vHz; uniform sampler2D panoA; uniform vec3 hSun;' +
            PANO_GLSL +
            HAZE,
        )
        .replace(
          '#include <opaque_fragment>',
          '#include <opaque_fragment>\n gl_FragColor.rgb=haze(gl_FragColor.rgb,vHz);',
        );
      extra?.(sh);
    };
    return mat;
  }
}
export const HAZE = /* glsl */ `
uniform vec4 air;
vec3 haze(vec3 c, vec3 w){ vec3 v=w-cameraPosition; float d=length(v); v/=d; float mu=max(0.,dot(v,hSun));
  float dn=exp(-max(0.,min(w.y,cameraPosition.y))/260.); float f=1.-exp(-pow(d*dn*air.w/5200.,.92)*(1.+1.6*pow(mu,6.)));
  vec3 k=textureLod(panoA,panoUV(normalize(vec3(v.x,.028+max(v.y,0.)*.25,v.z))),5.5).rgb*air.rgb; k+=vec3(1.,.66,.34)*pow(mu,14.)*.12; return mix(c,k*.92,f); }`;
