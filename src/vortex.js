// The full-screen sauce whirlpool: it bursts from a point, floods the page,
// then a hole opens in the middle to show whatever changed underneath.

const VERT = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p,0.,1.); }`;

const FRAG = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 uRes, uC;
uniform float uT, uMax;
uniform vec3 uA, uB, uHi;

float hash(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float h1(float n){ return fract(sin(n*127.1)*43758.5453); }
float noise(vec3 p){
  vec3 i=floor(p), f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float smax(float a,float b,float k){ float h=clamp(.5+.5*(a-b)/k,0.,1.); return mix(b,a,h)+k*h*(1.-h); }

float gOut, gHole, gRot;

// How far inside the liquid a point is (negative = outside).
float body(vec2 p){
  float r=length(p)+1e-4, a=atan(p.y,p.x);
  float tw=a+1.5*log(r+.15)-gRot;
  vec2 c=vec2(cos(tw),sin(tw));
  float sp=noise(vec3(c*3.1,uT*1.5)); sp=pow(smoothstep(.38,.95,sp),1.4);
  float sp2=noise(vec3(c*7.,4.+uT)); sp2=pow(smoothstep(.55,1.,sp2),1.5);
  float d=gOut*(1.+.95*sp+.5*sp2)-r;
  if(d<.05 && gOut<uMax*1.1){
    for(int i=0;i<16;i++){
      float fi=float(i), a0=h1(fi+1.)*6.2831, sz=.008+.026*h1(fi+9.);
      float dist=gOut*(1.25+1.15*h1(fi+5.));
      float ang=a0-1.1*log(dist+.15)+gRot*.55;
      d=smax(d,sz-length(p-dist*vec2(cos(ang),sin(ang))),.035);
    }
  }
  float w=noise(vec3(c*1.7,8.+uT*2.))-.5, w2=noise(vec3(c*4.5,2.+uT*3.))-.5;
  float hole=r-gHole*(1.+.55*w+.22*w2);
  return gHole>0. ? min(d,hole) : d;
}

float relief(vec2 p){
  float r=length(p)+1e-4, a=atan(p.y,p.x), l=log(r+.1);
  float tw=a+2.1*l-gRot;
  vec2 c=vec2(cos(tw),sin(tw));
  float n1=noise(vec3(c*1.9,l*.9-uT*1.6));
  float n2=noise(vec3(c*4.6,l*1.6-uT*2.4+5.));
  float arms=.5+.5*sin(5.*tw+4.5*n1);
  return .5*arms+.34*n1+.22*n2;
}

float height(vec2 p){
  float d=body(p);
  float edge=sqrt(clamp(d/.09,0.,1.));
  return edge*(.085+.11*relief(p)*smoothstep(0.,.5,length(p)+.12));
}

void main(){
  vec2 p=(gl_FragCoord.xy-uC)/uRes.y;
  float grow=clamp(uT/.5,0.,1.), open=clamp((uT-.5)/.5,0.,1.);
  gOut=pow(grow,1.55)*uMax*1.3;
  gHole=open>0. ? .02+pow(open,2.1)*uMax*1.75 : 0.;
  gRot=uT*5.2+1.2*sin(uT*3.1);

  float d=body(p);
  if(d<0.){
    float sh=.38*exp(d*16.)*smoothstep(0.,.05,uT)*(1.-open*open);
    o=vec4(uA*.25*sh,sh); return;
  }
  float e=.0028;
  float h=height(p);
  vec3 n=normalize(vec3((h-height(p+vec2(e,0.)))/e,(h-height(p+vec2(0.,e)))/e,.95));

  float r=length(p), l=log(r+.1), tw=atan(p.y,p.x)+2.1*l-gRot;
  vec2 c=vec2(cos(tw),sin(tw));
  float rel=relief(p);
  float ribbon=smoothstep(.52,.72,noise(vec3(c*1.5+7.,l*.7-uT*1.2)));
  vec3 col=mix(uA,uB,smoothstep(.25,.95,rel));
  col=mix(col,uHi,ribbon*.72*smoothstep(.2,.8,rel));

  vec3 L=normalize(vec3(-.45,.72,.62));
  float diff=.5+.62*max(dot(n,L),0.);
  vec3 R=reflect(vec3(0.,0.,-1.),n);
  float spec=pow(max(dot(R,L),0.),46.);
  float strip=smoothstep(.3,.42,R.y)*smoothstep(.86,.62,R.y)*smoothstep(-.75,-.1,-abs(R.x+.15));
  float low=smoothstep(.45,.7,-R.y)*.14;
  float rim=pow(1.-n.z,2.5);
  col=col*diff+vec3(1.,.95,.88)*(spec*.85+strip*.3)+uHi*(low+rim*.22);

  float depth=gHole>0. ? smoothstep(0.,.3,r-gHole*.8) : smoothstep(0.,.34,r);
  col*=mix(.3,1.,depth);
  float aa=smoothstep(0.,1.6/uRes.y,d);
  o=vec4(col*aa,aa);
}`;

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

export class Vortex {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
    if (!gl) throw new Error('WebGL 2 is not available');
    this.gl = gl;
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(prog, s);
    }
    gl.linkProgram(prog);
    this.prog = prog;
    this.active = false;
  }

  /** Waits for the graphics driver to finish in the background, then sets up drawing. */
  async compile() {
    const { gl, prog } = this;
    const ext = gl.getExtension('KHR_parallel_shader_compile');
    while (ext && !gl.getProgramParameter(prog, ext.COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 15));
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'The whirlpool effect could not start');
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.u = Object.fromEntries(['uRes', 'uC', 'uT', 'uMax', 'uA', 'uB', 'uHi'].map((n) => [n, gl.getUniformLocation(prog, n)]));
  }

  /** Draws one tiny frame so the first whirlpool starts without a pause. */
  warmUp() {
    this.canvas.width = this.canvas.height = 8;
    Object.assign(this, { colors: [[0, 0, 0], [0, 0, 0], [0, 0, 0]], center: { x: 0.5, y: 0.5 }, t: 0.7 });
    this.draw();
    this.gl.readPixels(0, 0, 1, 1, this.gl.RGBA, this.gl.UNSIGNED_BYTE, new Uint8Array(4));
  }

  /** Plays once. onCovered fires while the liquid hides the whole page. */
  play({ colors, center, duration = 2.5, size = 1100, onCovered, onDone }) {
    const scale = Math.min(1, size / Math.max(innerWidth, innerHeight));
    this.canvas.width = Math.round(innerWidth * scale);
    this.canvas.height = Math.round(innerHeight * scale);
    Object.assign(this, { colors: colors.map(rgb), center, duration, onCovered, onDone, t: 0, covered: false, active: true });
    this.canvas.style.visibility = 'visible';
  }

  update(dt) {
    if (!this.active) return;
    this.t += dt / this.duration;
    if (!this.covered && this.t >= 0.5) {
      this.covered = true;
      this.t = 0.5; // never skip the fully covered frame, even after a slow one
      this.onCovered?.();
    }
    if (this.t >= 1) {
      this.active = false;
      this.canvas.style.visibility = 'hidden';
      this.onDone?.();
      return;
    }
    this.draw();
  }

  draw() {
    const { gl, u, canvas: { width: w, height: h } } = this;
    const cx = this.center.x * w;
    const cy = (1 - this.center.y) * h;
    const reach = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy)) / h;
    gl.viewport(0, 0, w, h);
    gl.uniform2f(u.uRes, w, h);
    gl.uniform2f(u.uC, cx, cy);
    gl.uniform1f(u.uT, this.t);
    gl.uniform1f(u.uMax, reach);
    gl.uniform3fv(u.uA, this.colors[0]);
    gl.uniform3fv(u.uB, this.colors[1]);
    gl.uniform3fv(u.uHi, this.colors[2]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
