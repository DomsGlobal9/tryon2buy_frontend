import React, { useEffect, useRef, useState } from 'react';

/**
 * A slow, folding silk sheen drawn by a tiny WebGL shader: shown behind the Studio stage while a
 * try-on is being made. Plain WebGL instead of three.js because one full-screen quad does not need
 * a 600 KB scene graph, so phones load and run it cheaply. Falls back to nothing (the stage colour
 * shows) when WebGL is missing, and stays still when the device asks for reduced motion.
 */
const VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FRAG = `precision mediump float;uniform vec2 r;uniform float t;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){vec2 uv=gl_FragCoord.xy/r;vec2 q=uv*vec2(2.2,3.);float s=t*.12;
float w=n(q+vec2(s,-s*.6))*1.6+n(q*2.1-vec2(s*.8,s))*.6;
float fold=sin(uv.x*7.+w*3.2+t*.35)*.5+.5;float sheen=pow(fold,6.)*.55+pow(fold,1.5)*.25;
vec3 base=vec3(.925,.894,.847);vec3 warm=vec3(.761,.255,.047);
vec3 c=mix(base*.93,base*1.05,fold)+sheen*vec3(1.,.97,.92)*.35;c=mix(c,warm,.04+.05*fold);
gl_FragColor=vec4(c,1.);}`;

export default function SilkCanvas({ className = '' }) {
  const ref = useRef(null);
  const [ok, setOk] = useState(true);

  useEffect(() => {
    const canvas = ref.current;
    const gl = canvas && (canvas.getContext('webgl', { antialias: false, powerPreference: 'low-power' }));
    if (!gl) { setOk(false); return undefined; }
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { setOk(false); return undefined; }
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const uR = gl.getUniformLocation(prog, 'r');
    const uT = gl.getUniformLocation(prog, 't');
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let raf = 0;
    const start = performance.now();
    const draw = () => {
      // Half resolution: the sheen is soft, so nobody sees the difference and phones stay cool.
      const dpr = Math.min(window.devicePixelRatio || 1, 2) * 0.5;
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const hgt = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== hgt) { canvas.width = w; canvas.height = hgt; gl.viewport(0, 0, w, hgt); }
      gl.uniform2f(uR, w, hgt);
      gl.uniform1f(uT, still ? 4 : (performance.now() - start) / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!still) raf = requestAnimationFrame(draw);
    };
    draw();
    return () => {
      cancelAnimationFrame(raf);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, []);

  if (!ok) return null;
  return <canvas ref={ref} aria-hidden="true" className={`block w-full h-full ${className}`} />;
}
