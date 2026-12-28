// The landing page's particle wave: plain WebGL 1. The vertex shader works out where every grain goes; this
// file only sends it a few numbers per frame. The rules (which shape, how fast, how many grains) are in motion.ts.
import { followDrift, newPace, nextBurst, smoothstep, stepShape, timeFrame, tuneGrains, waveDrift, type Grains, type Shape } from "./motion";
import { digitPoints, PHONE_WEIGHT } from "./digits";
import { palettes, type Mode } from "./palettes";

export type WaveEngine = { setMode(mode: Mode): void; destroy(): void };

// zone: 0 wave, 1 three pulses, 2 week of slots, 3 level bars, 4 flat line, 5 the digits 404. R: each zone's box on screen.
const VERTEX = /* glsl */ `
precision highp float;
attribute vec4 s; attribute vec2 a; attribute vec2 dig;
uniform vec2 view; uniform vec4 R[6]; uniform float zone,w,glow,calm,t,energy,dpr,narrow,H[13];
uniform vec4 ptr;      // x, y, presence, speed
uniform vec3 tap;      // x, y, age
uniform vec3 burst[3]; // the same, for the clicks that scatter the grains (404 page)
uniform vec3 C[4];
uniform float born;    // the 404: seconds since it opened
uniform vec2 seed;     // different on every visit, so no two 404s are worn the same way
const float DUST=.22, WORN=.65, TORN=.17; // the 404: how far grains stray, how thin the bare patches get, how uneven the bars are
varying vec3 col; varying float al;

// pow() of a negative number is undefined in GLSL: some phones return nothing at all.
float sq(float x){ return x*x; }
float rnd(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(rnd(i),rnd(i+vec2(1.,0.)),f.x),mix(rnd(i+vec2(0.,1.)),rnd(i+1.),f.x),f.y); }
vec3 pal(float k){ k=clamp(k,0.,1.)*3.; return k<1.?mix(C[0],C[1],k):k<2.?mix(C[1],C[2],k-1.):mix(C[2],C[3],k-2.); }

// Every shape returns: xy in pixels, z = level (colour), w = light
vec4 shape(int i){
  if(i==0){
    vec4 r=R[0]; float n=floor(r.z/mix(9.,6.,narrow)); float x=(floor(a.x*n)+.5)/n;
    float px=r.x+x*r.z;
    float near=exp(-sq((px-ptr.x)/150.))*ptr.z;
    float env=.42+.58*pow(max(sin(3.1416*x),0.),.8);
    float body=.5+.5*sin(x*8.+t*.8)*sin(x*21.-t*1.1);
    float spike=pow(abs(sin(x*63.+t*.9)*sin(x*39.-t*1.3)),1.3);
    float amp=calm*env*(.15+.46*body*body+.6*spike*body)*(.84+energy*.4)+near*(.12+ptr.w*.26)*(.4+spike);
    amp=min(amp,1.08);
    if(s.w<.26){                       // loose strands around the waveform
      float k=floor(s.x*6.); float y=sin(a.x*(5.+k*.6)+t*(.45+k*.06)+k*.8)*env*calm*(.5+energy*.2);
      return vec4(r.x+a.x*r.z, r.y+r.w*(.5+.5*y)+(s.y-.5)*5., abs(y)*1.1, .4);
    }
    return vec4(px+(s.x-.5)*3., r.y+r.w*(.5+.48*a.y*amp), abs(a.y)*amp*1.25, .45+.4*abs(a.y));
  }
  if(i==1){
    vec4 r=R[1]; float x=a.x; float b=0.;
    b+=.35*exp(-sq((x-.1)*15.)); b+=.62*exp(-sq((x-.44)*13.)); b+=.95*exp(-sq((x-.78)*11.));
    float w=sin(x*190.-t*3.)*b*(.75+energy*.5);
    float y=w*mix(1.,a.y,step(.5,s.w))*.48+sin(x*7.+t)*.02;
    return vec4(r.x+x*r.z, r.y+r.w*(.5+y)+(s.y-.5)*3., abs(y)*2.1, .42);
  }
  if(i==2){
    vec4 r=R[2]; float id=floor(s.x*28.); float lit=step(s.w,.13); id=mix(id,19.,lit);
    float own=step(abs(id-19.),.1);
    vec2 c=vec2(mod(id,7.),floor(id/7.)); vec2 sz=vec2(r.z/7.,r.w/4.); vec2 h=sz*.5-mix(6.,3.,narrow);
    float taken=step(fract(sin((id+3.)*12.9898)*43758.5453),.34)*(1.-own);
    vec2 q; float e=s.y*4.; float m=fract(e)*2.-1.;
    if(e<1.)q=vec2(m,-1.);else if(e<2.)q=vec2(1.,m);else if(e<3.)q=vec2(m,1.);else q=vec2(-1.,m);
    float fill=max(own*step(.25,s.z),taken*step(.45,s.z));
    q=mix(q,vec2(a.x*2.-1.,a.y),fill);
    vec2 g=sign(q)*max(abs(q)*h-(h-9.),0.); // round the corners
    vec2 o=q*h; if(min(abs(g.x),abs(g.y))>0.&&length(g)>9.) o=sign(q)*(h-9.)+g/length(g)*9.;
    float beat=.5+.5*sin(t*2.2);
    return vec4(r.xy+(c+.5)*sz+o+(a-.5)*1.4, own>.5?.8+.2*beat:mod(c.x+c.y,4.)*.09, own>.5?.5+.25*beat:mix(.4,.12,taken*fill));
  }
  if(i==3){
    vec4 r=R[3]; float id=floor(s.x*13.); float hh=0.;
    for(int j=0;j<13;j++) if(abs(float(j)-id)<.5) hh=H[j];
    hh*=.86+.14*sin(t*(2.+mod(id,3.))+id*1.7)+energy*.12;
    float sg=20.; float y=s.y*hh; y=(floor(y*sg)+.14+.66*fract(y*sg))/sg; y=min(y,1.05);
    float bw=r.z/13.;
    return vec4(r.x+(id+.5)*bw+(a.x-.5)*bw*.66, r.y+r.w*(1.-y), y*1.05, .42);
  }
  if(i==5){                            // the digits, and what runs out of their sides
    vec4 r=R[5]; float bar=view.x/floor(view.x/mix(9.,6.,narrow)); float mid=r.y+r.w*.5;
    if(s.w<.15){                     // curved lines, wide inside the number, then as thin as the bar of the 4 they leave from
      float px=a.x*view.x; float u=(px-r.x)/r.z; float gone=max(max(-u,u-1.),0.)*r.z/r.w;
      float in5=pow(max(sin(3.1416*clamp(u,0.,1.)),0.),.8); float k=floor(s.x*6.);
      float y=sin(a.x*(8.+k*1.1)+t*(.45+k*.06)*(k<3.?1.:-1.)+k*1.8);
      float v=mix(.395,0.,in5)+y*(mix(.15,.86,in5)+.3*(1.-exp(-gone*1.3)));
      float loose=(s.y-.5)*mix(3.,r.w*.1,exp(-gone*7.)*step(.0001,gone));
      return vec4(px,mid+r.w*.5*v+loose,abs(v)*.98,.5);
    }
    float px=(floor((r.x+dig.x*r.z)/bar)+.5)*bar; float x=px/view.x;
    float near=exp(-sq((px-ptr.x)/150.))*ptr.z;
    float spike=pow(abs(sin(x*63.+t*.9)*sin(x*39.-t*1.3)),1.3);
    float calmer=mix(1.,.72,narrow);   // small digits: less wear, or they stop reading as a number
    float pull=noise(vec2(px/bar*.55,t*.35)+seed)-.5;   // each bar is a little longer or shorter than its neighbours
    float v=(dig.y*2.-1.)*(.97+.07*spike+pull*TORN*2.*calmer+near*(.03+ptr.w*.12));
    vec2 at=vec2(px,v*r.w*.5)/r.w;
    float rough=noise(at*5.+seed+t*.06); float bare=smoothstep(.5,.78,noise(at*9.+seed.yx-t*.04));
    // Most grains stay close, a few stray far: a fuzzy edge, thicker in some places than others.
    float far=fract(s.y*57.3); float turn=fract(s.x*91.7)*6.2832+t*.15;
    float stray=(.12*far+.3*pow(far,4.)+1.5*pow(far,22.))*DUST*calmer*(.3+2.4*rough*rough)*r.w;
    return vec4(px+(s.x-.5)*bar*.95+cos(turn)*stray,mid+r.w*.5*v+sin(turn)*stray*1.25,
      abs(v)*.98,.88*(1.-WORN*calmer*bare)/(1.+stray/(r.w*.05)));
  }
  vec4 r=R[4]; float x=a.x; float p0=fract(t*.16)*1.5-.25; float d=x-p0;
  float y=exp(-d*d*260.)*sin(d*95.)*(.8+energy*.4);
  return vec4(r.x+x*r.z, r.y+r.w*(.5-.46*y*mix(1.,a.y*.5+.5,step(.6,s.w)))+(s.y-.5)*2.6, abs(y)*1.15, .42);
}
void main(){
  // Every grain leaves the wave for the shape, then comes back to it.
  float d=s.z*.42; float f=clamp((w-d)/.58,0.,1.); f=f*f*f*(f*(f*6.-15.)+10.);
  vec4 A; vec4 B;
  if(zone>4.5){ A=shape(5); B=A; f=1.; }
  else{ A=shape(0); A.w*=glow; B=A;
    if(f>0.){ if(zone<1.5)B=shape(1);else if(zone<2.5)B=shape(2);else if(zone<3.5)B=shape(3);else B=shape(4); }
  }
  vec4 p=mix(A,B,f);
  float mid=sin(3.1416*f);
  // Neighbours drift together, so the change reads as a current, not a burst.
  p.xy+=vec2(sin(A.y*.011+t*.6+s.z*1.5),cos(A.x*.007+t*.5+s.z*1.5))*mid*mix(58.,30.,narrow);
  p.xy+=vec2(sin(t*.7+s.x*50.),cos(t*.6+s.y*50.))*.8;
  vec2 away=p.xy-ptr.xy; float L=length(away); float n=exp(-L*L/7000.)*ptr.z;
  p.xy+=away/max(L,1.)*n*(3.+7.*ptr.w);
  float ring=exp(-sq((length(p.xy-tap.xy)-tap.z*620.)/46.))*exp(-tap.z*2.4);
  p.xy+=normalize(p.xy-tap.xy+.01)*ring*10.;
  // A click throws the grains outwards, each at its own speed, and they drift home. They start and end at rest.
  float fly=0.;
  if(zone>4.5&&born<4.){               // the page opens on that same scatter, and the number pulls itself together
    vec4 r=R[5]; vec2 o=p.xy-r.xy-r.zw*.5; float open=1.-clamp((born-.2-s.z*.55)/1.7,0.,1.); open=open*open*open;
    float turn=s.x*6.2832-open*1.4;
    p.xy+=(normalize(o+.01)*(.3+s.y*s.y*1.5)+vec2(cos(turn),sin(turn))*.7)*open*mix(520.,270.,narrow);
    fly=open;
  }
  for(int j=0;j<3;j++) if(burst[j].z<4.){
    vec2 o=p.xy-burst[j].xy; float age=burst[j].z; float push=exp(-dot(o,o)/mix(300000.,60000.,narrow));
    float go=(1.-exp(-age*9.))*exp(-age*(1.5+s.z*1.3))*(1.-smoothstep(3.,4.,age));
    float turn=s.x*6.2832+age*1.6;
    p.xy+=(normalize(o+.01)*(.25+s.y*s.y*1.5)+vec2(cos(turn),sin(turn))*.45)*push*go*mix(420.,230.,narrow);
    fly=max(fly,push*go);
  }
  gl_Position=vec4(p.x/view.x*2.-1.,1.-p.y/view.y*2.,0.,1.);
  gl_PointSize=dpr*(1.+.35*f*step(4.5,zone))*(1.1+s.y*1.1+n*.9+ring*1.5);
  col=pal(p.z+n*.25+ring*.6);
  al=p.w*(1.-.12*mid)*(1.+fly*.5)*(1.+n*.8+ring*1.4)*(.8+.2*sin(t*2.+s.x*60.));
}
`;

const FRAGMENT = /* glsl */ `
precision mediump float; varying vec3 col; varying float al; uniform mediump float light;
void main(){ float d=length(gl_PointCoord-.5); float k=min(1.,al*1.35)*(1.-smoothstep(.2,.5,d)); gl_FragColor=vec4(col*k,k*mix(.82,1.,light)); }
`;

const UNIFORMS = ["view", "R", "zone", "w", "glow", "calm", "light", "t", "energy", "dpr", "narrow", "H", "ptr", "tap", "burst", "seed", "born", "C"] as const;
/** Bar heights, 10:00 to 22:00: tall when booked, matching the sample list beside them. */
const HOURS = [0.72, 0.9, 0.66, 0.1, 0.6, 0.84, 0.74, 0.56, 0.1, 0.8, 1, 0.92, 0.7];
/** How far the wave travels behind the text, in screen heights (waveDrift). */
const REACH = 0.22;
/** Within this many pixels of the page's end, the last shape completes even if it can't reach the middle. */
const END = 60;

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
/** Four colours, the background, then 1 for light mode: one list, so a mode change fades all of it. */
const look = (m: Mode) => [...palettes[m].stops.flatMap(rgb), ...rgb(palettes[m].bg), m === "light" ? 1 : 0];

/**
 * Starts the wave on a canvas. Null when WebGL is missing or the shaders don't compile.
 * @param boxes the places where a shape forms, in page order
 * @param o.digits the 404 page: one box and no wave: the grains gather into it, and clicks scatter it
 * @param o.still reduced motion: draw only when something changes, with time frozen
 */
export function createWave(canvas: HTMLCanvasElement, boxes: HTMLElement[], o: { mode: Mode; still: boolean; digits?: boolean }): WaveEngine | null {
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "high-performance" });
  if (!gl) return null;
  const { still, digits = false } = o;

  const program = gl.createProgram();
  const shaders = [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].map((type, i) => {
    const s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, i ? FRAGMENT : VERTEX);
    gl.compileShader(s);
    if (program) gl.attachShader(program, s);
    return s;
  });
  const buffers: WebGLBuffer[] = [];
  const release = () => {
    buffers.forEach((b) => gl.deleteBuffer(b));
    shaders.forEach((s) => gl.deleteShader(s));
    gl.deleteProgram(program);
  };
  if (program) gl.linkProgram(program);
  if (!program || !gl.getProgramParameter(program, gl.LINK_STATUS)) {
    release();
    return null;
  }
  gl.useProgram(program);

  const full = window.innerWidth < 700 ? 34_000 : 92_000;
  const seeds = new Float32Array(full * 4).map(() => Math.random());
  const places = new Float32Array(full * 2).map((_, i) => (i % 2 ? Math.random() * 2 - 1 : ((i / 2) * 0.6180339887) % 1));
  const attribute = (name: string, data: Float32Array, size: number) => {
    const b = gl.createBuffer();
    if (b) buffers.push(b);
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const at = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0);
  };
  attribute("s", seeds, 4);
  attribute("a", places, 2);
  if (digits) attribute("dig", digitPoints(places, window.innerWidth < 700 ? PHONE_WEIGHT : 1), 2);
  const U = Object.fromEntries(UNIFORMS.map((n) => [n, gl.getUniformLocation(program, n)])) as Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;
  gl.uniform1fv(U.H, HOURS);
  gl.uniform2f(U.seed, Math.random() * 90, Math.random() * 90);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.viewport(0, 0, canvas.width, canvas.height);

  let goal = look(o.mode);
  let now = goal;
  let shape: Shape = { zone: 1, w: 0, v: 0 };
  let grains: Grains = { count: full, cuts: 0, first: 0 };
  let drift: number | null = null;
  let hero = 1, calm = 1, energy = 0, t = 4, lastY = window.scrollY;
  const mouse = { x: -999, y: -999, toX: -999, toY: -999, on: 0, speed: 0, inside: false };
  const tap = { x: 0, y: 0, age: 9 };
  const bursts = [9, 9, 9].map((age) => ({ x: 0, y: 0, age }));
  let age = 0;

  function draw(dt: number) {
    if (!gl) return;
    const W = canvas.clientWidth, H = canvas.clientHeight;
    if (!W || !H) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.round(W * dpr), ph = Math.round(H * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
      gl.viewport(0, 0, pw, ph);
    }
    t += dt;
    age += dt;
    const narrow = W < 700;
    const ease = (speed: number) => (still ? 1 : Math.min(1, dt * speed));

    const rects = boxes.map((b) => b.getBoundingClientRect());
    const distances = rects.map((r) => Math.abs(r.top + r.height / 2 - H / 2) / H);
    if (window.scrollY + H >= document.documentElement.scrollHeight - END) distances[distances.length - 1] = 0;
    shape = digits ? { zone: 1, w: 1, v: 0 } : stepShape(shape, distances, dt, still);

    // The wave is at its biggest on the first screen, then calms down.
    hero += (1 - smoothstep(0.05, 0.8, window.scrollY / H) - hero) * ease(3.2);
    calm += ((shape.zone === 4 ? 1 - 0.88 * shape.w : 1 - 0.4 * shape.w) - calm) * ease(3.2);
    const tall = digits ? rects[0].height * 1.3 : H * (narrow ? 0.44 + 0.1 * hero : 0.52 + 0.16 * hero);
    const low = narrow ? 0.27 : 0.24;
    const place = still ? low * hero : waveDrift(rects.map((r) => window.scrollY + r.top + r.height / 2 - H / 2), window.scrollY, low, REACH);
    drift = drift === null || still ? place : followDrift(drift, place, (window.scrollY - lastY) / H, shape.w, dt);
    const middle = digits ? rects[0].top + rects[0].height / 2 : H * (0.5 + drift);

    const scrolled = Math.abs(window.scrollY - lastY) / Math.max(dt, 0.008);
    lastY = window.scrollY;
    if (!still) {
      const target = Math.min(1, scrolled / 2200);
      energy += (target - energy) * ease(target > energy ? 3.5 : 1.3);
      mouse.x += (mouse.toX - mouse.x) * ease(14);
      mouse.y += (mouse.toY - mouse.y) * ease(14);
      mouse.on += ((mouse.inside ? 1 : 0) - mouse.on) * ease(5);
      mouse.speed *= Math.exp(-dt * 2.2);
      tap.age += dt;
      for (const b of bursts) b.age += dt;
    }
    now = now.map((c, i) => c + (goal[i] - c) * ease(5));

    gl.uniform2f(U.view, W, H);
    gl.uniform4fv(U.R, [0, middle - tall / 2, W, tall, ...(digits ? new Array<number>(16).fill(0) : []), ...rects.flatMap((r) => [r.left, r.top, r.width, r.height])]);
    gl.uniform1f(U.zone, digits ? 5 : shape.zone);
    gl.uniform1f(U.w, shape.w);
    gl.uniform1f(U.calm, calm);
    gl.uniform1f(U.glow, 0.62 + 0.38 * hero);
    gl.uniform1f(U.t, t);
    gl.uniform1f(U.born, still ? 9 : Math.min(age, 9));
    gl.uniform1f(U.energy, energy);
    gl.uniform1f(U.dpr, dpr);
    gl.uniform1f(U.narrow, narrow ? 1 : 0);
    gl.uniform4f(U.ptr, mouse.x, mouse.y, mouse.on, mouse.speed);
    gl.uniform3f(U.tap, tap.x, tap.y, tap.age);
    gl.uniform3fv(U.burst, bursts.flatMap((b) => [b.x, b.y, b.age]));
    gl.uniform3fv(U.C, now.slice(0, 12));
    gl.uniform1f(U.light, now[15]);
    gl.clearColor(now[12], now[13], now[14], 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, grains.count);
  }

  const off = new AbortController();
  const listen = { passive: true, signal: off.signal };
  let frame = 0;

  if (still) {
    const redraw = () => draw(0);
    window.addEventListener("scroll", redraw, listen);
    window.addEventListener("resize", redraw, listen);
  } else {
    let last = 0, pace = newPace();
    const loop = (time: number) => {
      const real = last ? Math.max(0, time - last) / 1000 : 0;
      last = time;
      draw(Math.min(0.05, real));
      // A long gap is a pause, not a slow device.
      if (real > 0 && real < 0.25) {
        pace = timeFrame(pace, real);
        if (pace.average !== null) grains = tuneGrains(grains, full, pace.average);
      }
      frame = requestAnimationFrame(loop);
    };
    const run = () => {
      cancelAnimationFrame(frame);
      last = 0;
      if (!document.hidden) frame = requestAnimationFrame(loop);
    };
    document.addEventListener("visibilitychange", run, listen);

    window.addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch") return;
      if (!mouse.inside || mouse.on < 0.02) {
        mouse.x = e.clientX;
        mouse.y = e.clientY;
      }
      if (mouse.inside) mouse.speed = Math.min(1, mouse.speed + Math.hypot(e.clientX - mouse.toX, e.clientY - mouse.toY) / 260);
      mouse.toX = e.clientX;
      mouse.toY = e.clientY;
      mouse.inside = true;
    }, listen);
    document.documentElement.addEventListener("pointerleave", () => { mouse.inside = false; }, listen);
    // A click, not a press: on a phone every swipe starts with a press.
    window.addEventListener("click", (e) => {
      if (e.target instanceof Element && e.target.closest("a, button, dialog")) return;
      if (digits) {
        bursts[nextBurst(bursts.map((b) => b.age))] = { x: e.clientX, y: e.clientY, age: 0 };
        return;
      }
      tap.x = e.clientX;
      tap.y = e.clientY;
      tap.age = 0;
    }, listen);
    run();
  }
  draw(0);

  return {
    setMode(mode) {
      goal = look(mode);
      if (still) draw(0);
    },
    // The context itself is kept: the same canvas may be started again.
    destroy() {
      cancelAnimationFrame(frame);
      off.abort();
      release();
    },
  };
}
