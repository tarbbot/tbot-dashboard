import React, { useEffect, useRef } from 'react';
import { reducedMotion } from '../lib/fx';

// The landing page's particles (src/components/site/Spores.tsx there), without the shapes it draws with them:
// they pour out of the Z of the logo, some keep flowing out of it, and drift behind the panels with the scroll
// and around the cursor. Positions are computed on the GPU, in screen pixels.
const VERT = `
attribute vec4 a_seed;
uniform vec2 u_res, u_logo, u_mouse;
uniform float u_time, u_dpr, u_scroll;
varying vec3 v_col;
varying float v_a;
const float TAU = 6.2831853;
const float PI = 3.14159265;

vec2 arcTo(vec2 a, vec2 b, float q, float bend) {
  vec2 d = b - a;
  return mix(a, b, q) + vec2(-d.y, d.x) * sin(q * PI) * bend;
}

void main() {
  // where each one lives: spread over the screen, rising slowly, nearer ones moving more with the scroll
  float span = u_res.y + 160.0;
  float depth = 0.25 + a_seed.z * 0.75;
  float sy = mod(a_seed.y * span - u_scroll * 0.14 * depth - u_time * (4.0 + 10.0 * a_seed.w), span) - 80.0;
  float sx = a_seed.x * u_res.x + sin(u_time * 0.15 + a_seed.w * TAU) * 40.0 * depth + sin(sy * 0.004 + a_seed.z * TAU) * 30.0;

  // most leave the logo once, in the first seconds, and stay; the rest keep flowing out of it and fade as they arrive
  float stream = step(0.6, a_seed.w);
  float birth = a_seed.y * 3.2;
  float once = clamp((u_time - birth) / (1.4 + 1.8 * a_seed.x), 0.0, 1.0);
  float T = 5.0 + 5.0 * a_seed.x;
  float ph = fract((u_time + a_seed.y * T) / T);
  float q = mix(once, clamp(ph / 0.7, 0.0, 1.0), stream);
  float e = 1.0 - pow(1.0 - q, 2.2);
  vec2 jet = u_logo + vec2(cos(a_seed.z * TAU), sin(a_seed.z * TAU)) * 4.0;
  vec2 p = arcTo(jet, vec2(sx, sy), e, (a_seed.z - 0.5) * 0.7);
  float born = mix(step(birth, u_time), 1.0, stream);
  float loop = mix(1.0, smoothstep(1.0, 0.7, ph) * smoothstep(0.0, 0.05, ph), stream);

  // cursor: a pull with a swirl
  vec2 dm = p - u_mouse;
  float d2 = dot(dm, dm);
  float f = exp(-d2 / (2.0 * 110.0 * 110.0)) * e;
  vec2 dn = dm / (sqrt(d2) + 0.001);
  p += -dn * f * 22.0 + vec2(-dn.y, dn.x) * f * 16.0;

  gl_Position = vec4(p.x / u_res.x * 2.0 - 1.0, 1.0 - p.y / u_res.y * 2.0, 0.0, 1.0);
  gl_PointSize = (2.0 + 3.2 * a_seed.z * a_seed.z) * mix(1.25, 1.0, e) * u_dpr * (1.0 + 0.5 * f);

  // one accent, white as they leave the logo, some grey dust
  vec3 col = mix(vec3(1.0), vec3(0.21, 0.88, 0.93), smoothstep(0.0, 0.5, e));
  v_col = mix(col, vec3(0.55, 0.6, 0.64), step(0.35, a_seed.w) * (1.0 - stream) * 0.85 * e);
  float twinkle = 0.7 + 0.3 * sin(u_time * (1.0 + 3.0 * a_seed.x) + a_seed.y * TAU);
  float edge = mix(1.0, smoothstep(-80.0, 40.0, sy) * smoothstep(u_res.y + 80.0, u_res.y - 40.0, sy), step(0.999, e));
  v_a = mix(1.0, 0.5, smoothstep(0.0, 0.6, e)) * edge * born * loop * twinkle;
}`;

const FRAG = `
precision mediump float;
varying vec3 v_col;
varying float v_a;
void main() {
  float a = (1.0 - smoothstep(0.0, 1.0, length(gl_PointCoord - 0.5) * 2.0)) * v_a;
  gl_FragColor = vec4(v_col * a * 1.3, a);
}`;

const DRIFT_MAX = 3500; // px of scroll a second the dust follows; faster than that it would only flicker
const AWAY = -1e5;

const Particles: React.FC = () => {
  const host = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = host.current;
    const gl = canvas?.getContext('webgl', { antialias: false, premultipliedAlpha: true });
    if (!canvas || !gl) return; // the page keeps its plain ground
    const calm = reducedMotion();
    const small = window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 900;
    const count = small ? 2600 : 6500;
    const at = {} as Record<'u_res' | 'u_logo' | 'u_mouse' | 'u_time' | 'u_dpr' | 'u_scroll', WebGLUniformLocation | null>;

    const setup = () => {
      const program = gl.createProgram()!;
      for (const [type, src] of [
        [gl.VERTEX_SHADER, VERT],
        [gl.FRAGMENT_SHADER, FRAG],
      ] as const) {
        const shader = gl.createShader(type)!;
        gl.shaderSource(shader, src);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from({ length: count * 4 }, Math.random), gl.STATIC_DRAW);
      const seed = gl.getAttribLocation(program, 'a_seed');
      gl.enableVertexAttribArray(seed);
      gl.vertexAttribPointer(seed, 4, gl.FLOAT, false, 0, 0);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      for (const k of ['u_res', 'u_logo', 'u_mouse', 'u_time', 'u_dpr', 'u_scroll'] as const) at[k] = gl.getUniformLocation(program, k);
      return true;
    };
    if (!setup()) return;

    const measure = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(at.u_res, w, h);
      gl.uniform1f(at.u_dpr, dpr);
      // on phones the logo is inside the closed menu: they leave from the button that opens it
      const seen = ['.brand-mark', '.burger'].map((s) => document.querySelector(s)?.getBoundingClientRect()).find((r) => r && r.width > 0 && r.left >= 0);
      gl.uniform2f(at.u_logo, seen ? seen.left + seen.width / 2 : 40, seen ? seen.top + seen.height / 2 : 36);
    };

    let raf = 0;
    let time = calm ? 30 : 0; // with reduced motion, one still frame with every particle already out
    let last = performance.now();
    let lastY = window.scrollY;
    let drift = lastY;
    let speed = 0;
    const mouse = { x: AWAY, y: AWAY, tx: AWAY, ty: AWAY };

    const frame = (now: number) => {
      raf = 0;
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      if (!calm) time += dt;
      const y = window.scrollY;
      // the dust takes the scroll's speed, up to a limit, and coasts to a stop
      if (dt > 0) speed += (Math.max(-DRIFT_MAX, Math.min(DRIFT_MAX, (y - lastY) / dt)) - speed) * (1 - Math.exp(-dt / 0.12));
      lastY = y;
      if (!calm) drift += speed * dt;
      const ease = 1 - Math.exp(-dt / 0.1);
      mouse.x += (mouse.tx - mouse.x) * ease;
      mouse.y += (mouse.ty - mouse.y) * ease;
      gl.uniform1f(at.u_time, time);
      gl.uniform1f(at.u_scroll, drift);
      gl.uniform2f(at.u_mouse, mouse.x, mouse.y);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.POINTS, 0, count);
      if (!calm && !document.hidden) raf = requestAnimationFrame(frame);
    };
    const kick = () => {
      if (raf || document.hidden || gl.isContextLost()) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };
    const onResize = () => {
      measure();
      kick();
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (mouse.x < -1e4) {
        mouse.x = e.clientX;
        mouse.y = e.clientY;
      }
      mouse.tx = e.clientX;
      mouse.ty = e.clientY;
    };
    const onLeave = () => {
      mouse.x = mouse.y = mouse.tx = mouse.ty = AWAY;
    };
    const onLost = (e: Event) => {
      e.preventDefault(); // asks the browser to give it back
      cancelAnimationFrame(raf);
      raf = 0;
    };
    const onRestored = () => {
      if (setup()) onResize();
    };

    measure();
    kick();
    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onRestored);
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', kick);
    if (!calm) {
      window.addEventListener('pointermove', onMove, { passive: true });
      document.documentElement.addEventListener('pointerleave', onLeave);
    }
    return () => {
      cancelAnimationFrame(raf);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', kick);
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  return <canvas ref={host} className="particles" aria-hidden="true" />;
};

export default Particles;
