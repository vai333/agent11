"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

/* Ashima 3D simplex noise */
const NOISE = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0);const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.0-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857;vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z);vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0;vec4 s1=floor(b1)*2.0+1.0;vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}`;

const orbVertex = /* glsl */ `
uniform float uTime;
uniform float uVoice;
uniform float uScroll;
uniform vec2 uMouse;
varying vec3 vNormal;
varying vec3 vView;
varying float vDisp;
${NOISE}
void main(){
  vec3 p = position;
  float slow = uTime * 0.18;
  float n = snoise(p * 1.15 + vec3(slow, slow * 0.7, -slow));
  float ripple = sin(p.y * 9.0 - uTime * 3.2) * 0.5 + 0.5;
  float d = n * (0.16 + uVoice * 0.22) + ripple * uVoice * 0.06;
  d += snoise(p * 3.5 + uTime * 0.4) * 0.03;
  d += dot(normalize(p.xy), uMouse) * 0.05;
  vDisp = d;
  p += normal * d;
  p *= 1.0 - uScroll * 0.25;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vView = normalize(-mv.xyz);
  vNormal = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * mv;
}`;

const orbFragment = /* glsl */ `
uniform float uTime;
uniform float uVoice;
varying vec3 vNormal;
varying vec3 vView;
varying float vDisp;
void main(){
  vec3 gold = vec3(0.788, 0.663, 0.431);
  vec3 ivory = vec3(0.957, 0.949, 0.929);
  vec3 deep = vec3(0.04, 0.035, 0.045);
  float fres = pow(1.0 - max(dot(vNormal, vView), 0.0), 2.4);
  float bands = smoothstep(0.35, 0.65, sin(vDisp * 38.0 + uTime * 0.6) * 0.5 + 0.5);
  vec3 col = mix(deep, gold * 0.55, bands * 0.35);
  col = mix(col, gold, fres * 0.95);
  col += ivory * pow(fres, 5.0) * (0.6 + uVoice * 0.8);
  float alpha = 0.18 + fres * 0.82;
  gl_FragColor = vec4(col, alpha);
}`;

const pointsVertex = /* glsl */ `
uniform float uTime;
uniform float uScroll;
uniform float uPixel;
attribute float aSeed;
attribute float aRing;
varying float vAlpha;
${NOISE}
void main(){
  vec3 p = position;
  float t = uTime * 0.05 + aSeed * 6.28;
  // drift
  p += 0.12 * vec3(snoise(p + t), snoise(p.yzx - t), snoise(p.zxy + t * 0.5));
  // on scroll, particles collapse into three orbiting "call" rings
  float ang = aSeed * 6.2831 + uTime * (0.15 + aRing * 0.05);
  float r = 2.2 + aRing * 0.55;
  vec3 ring = vec3(cos(ang) * r, sin(ang * 2.0) * 0.08 + (aRing - 1.0) * 0.35, sin(ang) * r);
  float k = smoothstep(0.15, 0.75, uScroll);
  p = mix(p, ring, k);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = (1.4 + aSeed * 2.2) * uPixel * (5.0 / -mv.z);
  vAlpha = 0.25 + aSeed * 0.6;
  gl_Position = projectionMatrix * mv;
}`;

const pointsFragment = /* glsl */ `
varying float vAlpha;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d) * vAlpha;
  gl_FragColor = vec4(0.86, 0.75, 0.53, a);
}`;

export default function VoiceOrb({ speaking }: { speaking: React.RefObject<number> }) {
  const mount = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = mount.current;
    if (!el) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    const dpr = Math.min(window.devicePixelRatio, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.setClearColor(0x000000, 0);
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, el.clientWidth / el.clientHeight, 0.1, 100);
    camera.position.set(0, 0, 7.5);

    const isMobile = window.innerWidth < 768;

    // ---- Orb
    const orbUniforms = {
      uTime: { value: 0 },
      uVoice: { value: 0 },
      uScroll: { value: 0 },
      uMouse: { value: new THREE.Vector2() },
    };
    const orb = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.35, isMobile ? 48 : 96),
      new THREE.ShaderMaterial({
        vertexShader: orbVertex,
        fragmentShader: orbFragment,
        uniforms: orbUniforms,
        transparent: true,
        depthWrite: false,
      }),
    );
    scene.add(orb);

    // wireframe halo
    const halo = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.9, 2),
      new THREE.MeshBasicMaterial({ color: 0xc9a96e, wireframe: true, transparent: true, opacity: 0.05 }),
    );
    scene.add(halo);

    // ---- Particles
    const COUNT = isMobile ? 2200 : 5200;
    const pos = new Float32Array(COUNT * 3);
    const seed = new Float32Array(COUNT);
    const ring = new Float32Array(COUNT);
    for (let i = 0; i < COUNT; i++) {
      const u = Math.random() * 2 - 1;
      const th = Math.random() * Math.PI * 2;
      const r = 2.0 + Math.pow(Math.random(), 0.6) * 3.2;
      const s = Math.sqrt(1 - u * u);
      pos[i * 3] = r * s * Math.cos(th);
      pos[i * 3 + 1] = r * u;
      pos[i * 3 + 2] = r * s * Math.sin(th);
      seed[i] = Math.random();
      ring[i] = i % 3;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    pGeo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    pGeo.setAttribute("aRing", new THREE.BufferAttribute(ring, 1));
    const pUniforms = { uTime: { value: 0 }, uScroll: { value: 0 }, uPixel: { value: dpr } };
    const points = new THREE.Points(
      pGeo,
      new THREE.ShaderMaterial({
        vertexShader: pointsVertex,
        fragmentShader: pointsFragment,
        uniforms: pUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    scene.add(points);

    // ---- Interaction
    const mouse = new THREE.Vector2();
    const target = new THREE.Vector2();
    const onMove = (e: PointerEvent) => {
      target.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    };
    window.addEventListener("pointermove", onMove);

    const onResize = () => {
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(el.clientWidth, el.clientHeight);
    };
    window.addEventListener("resize", onResize);

    const clock = new THREE.Clock();
    let voice = 0;
    let scroll = 0;
    let raf = 0;
    const tick = () => {
      const t = clock.getElapsedTime();
      mouse.lerp(target, 0.05);

      // idle "breathing speech" rhythm + boost when the UI says the agent is speaking
      const speech = Math.max(0, Math.sin(t * 2.1) * Math.sin(t * 5.3 + 1.0)) * 0.35;
      const want = speech + (speaking.current ?? 0);
      voice += (want - voice) * 0.08;

      const max = document.documentElement.scrollHeight - window.innerHeight;
      const sp = max > 0 ? Math.min(window.scrollY / (window.innerHeight * 1.4), 1) : 0;
      scroll += (sp - scroll) * 0.06;

      orbUniforms.uTime.value = t;
      orbUniforms.uVoice.value = voice;
      orbUniforms.uScroll.value = scroll;
      orbUniforms.uMouse.value.copy(mouse);
      pUniforms.uTime.value = t;
      pUniforms.uScroll.value = scroll;

      orb.rotation.y = t * 0.08 + mouse.x * 0.3;
      orb.rotation.x = mouse.y * 0.2;
      halo.rotation.y = -t * 0.03;
      halo.rotation.z = t * 0.02;
      points.rotation.y = t * 0.02 + mouse.x * 0.08;

      camera.position.x += (mouse.x * 0.35 - camera.position.x) * 0.04;
      camera.position.y += (mouse.y * 0.25 - camera.position.y) * 0.04;
      camera.position.z = 7.5 + scroll * 1.6;
      camera.lookAt(0, 0, 0);

      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("resize", onResize);
      renderer.dispose();
      orb.geometry.dispose();
      (orb.material as THREE.Material).dispose();
      halo.geometry.dispose();
      (halo.material as THREE.Material).dispose();
      pGeo.dispose();
      (points.material as THREE.Material).dispose();
      el.removeChild(renderer.domElement);
    };
  }, [speaking]);

  return <div ref={mount} className="webgl" aria-hidden />;
}
