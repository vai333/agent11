"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import gsap from "gsap";
import { RING_COLORS } from "@/lib/story";

export type RingPhase = "intro" | "story" | "home";

const vert = /* glsl */ `
varying vec2 vPos;
void main(){
  vPos = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const frag = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uTint;
uniform float uTintMix;
uniform float uReveal;
uniform float uOffset;
uniform float uOpacity;
varying vec2 vPos;
void main(){
  float a = atan(vPos.y, vPos.x) / 6.28318530718 + 0.5;
  a = fract(a + uOffset);
  if (a > uReveal) discard;
  vec3 col = mix(uColor, uTint, uTintMix);
  gl_FragColor = vec4(col, uOpacity);
}`;

const RINGS = 22;

type Ring = {
  mesh: THREE.Mesh<THREE.RingGeometry, THREE.ShaderMaterial>;
  baseR: number;
  bowlY: number;
};

/**
 * WebGL rings:
 *  intro  – thick colour ribbons sweep across, settle into a 3D bowl of rings.
 *  story  – camera rises to top-down (concentric circles) and dives through.
 *  home   – rings open into wide orbit lines behind the chapter portrait.
 */
export default function RingsScene({
  phase,
  tint,
  level,
}: {
  phase: RingPhase;
  tint: string;
  level: React.RefObject<number>;
}) {
  const mount = useRef<HTMLDivElement>(null);
  const api = useRef<{
    toPhase: (p: RingPhase) => void;
    setTint: (c: string) => void;
  } | null>(null);

  useEffect(() => {
    const el = mount.current;
    if (!el) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5)); // lines stay crisp; far fewer pixels to shade
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.setClearColor(0x000000, 0);
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, el.clientWidth / el.clientHeight, 0.05, 100);
    const cam = { x: 0, y: 3.0, z: 9.6, ty: -1.15 };

    const group = new THREE.Group();
    scene.add(group);

    const tintColor = new THREE.Color("#ffffff");
    const rings: Ring[] = [];
    for (let i = 0; i < RINGS; i++) {
      const r = 0.32 + i * 0.07;
      const w = 0.012 + i * 0.0004;
      const geo = new THREE.RingGeometry(r, r + w, 160, 1);
      const mat = new THREE.ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          uColor: { value: new THREE.Color(RING_COLORS[i % RING_COLORS.length]) },
          uTint: { value: tintColor },
          uTintMix: { value: 0 },
          uReveal: { value: 0 },
          uOffset: { value: 0.55 + (i % 5) * 0.02 },
          uOpacity: { value: 1 },
        },
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      const depth = 1.86 - r;
      const bowlY = -Math.pow(depth, 1.35) * 0.55;
      group.add(mesh);
      rings.push({ mesh, baseR: r, bowlY });
    }

    // Ribbon start state: oversized, close to camera, swept above the frame
    const setIntroStart = () => {
      rings.forEach((ring, i) => {
        const m = ring.mesh;
        const s = 3.8 + i * 0.05;
        m.scale.setScalar(s);
        m.position.set(0.6, 3.4 - i * 0.03, 3.2);
        m.rotation.z = -0.5;
        m.material.uniforms.uReveal.value = 0;
        m.material.uniforms.uTintMix.value = 0;
        m.material.uniforms.uOpacity.value = 1;
      });
    };
    setIntroStart();
    camera.position.set(cam.x, cam.y, cam.z);

    let tl: gsap.core.Timeline | null = null;
    const killTl = () => {
      tl?.kill();
      tl = null;
    };

    const toPhase = (p: RingPhase) => {
      killTl();
      tl = gsap.timeline();
      if (p === "intro") {
        setIntroStart();
        Object.assign(cam, { x: 0, y: 3.0, z: 9.6, ty: -1.15 });
        rings.forEach((ring, i) => {
          const m = ring.mesh;
          const d = i * 0.045;
          tl!.to(m.material.uniforms.uReveal, { value: 1, duration: 2.2, ease: "power2.inOut" }, d);
          tl!.to(m.scale, { x: 1, y: 1, z: 1, duration: 3.2, ease: "expo.inOut" }, 0.5 + d);
          tl!.to(m.position, { x: 0, y: ring.bowlY, z: 0, duration: 3.2, ease: "expo.inOut" }, 0.5 + d);
          tl!.to(m.rotation, { z: 0, duration: 3.2, ease: "expo.inOut" }, 0.5 + d);
        });
      }
      if (p === "story") {
        // flatten to top-down concentric circles, then dive through
        tl.to(cam, { x: 0, y: 6.2, z: 0.001, ty: 0, duration: 2.0, ease: "expo.inOut" }, 0);
        rings.forEach((ring, i) => {
          tl!.to(ring.mesh.position, { y: 0, duration: 2.0, ease: "expo.inOut" }, 0);
          tl!.to(ring.mesh.scale, { x: 9 + i * 0.2, y: 9 + i * 0.2, z: 1, duration: 1.6, ease: "expo.in" }, 2.1 + (RINGS - i) * 0.012);
          tl!.to(ring.mesh.material.uniforms.uOpacity, { value: 0, duration: 0.6 }, 3.2);
        });
      }
      if (p === "home") {
        Object.assign(cam, { x: 0, y: 0.35, z: 6.5, ty: 0 });
        rings.forEach((ring, i) => {
          const m = ring.mesh;
          const keep = i % 4 === 0 || i === RINGS - 1;
          m.position.set(0, (i - RINGS / 2) * 0.012, 0);
          m.rotation.set(-Math.PI / 2 + 0.3, 0, 0.05);
          m.scale.setScalar(0.2);
          m.material.uniforms.uReveal.value = 0;
          m.material.uniforms.uOffset.value = Math.random();
          m.material.uniforms.uTintMix.value = i % 8 === 0 ? 0.0 : 1.0;
          m.material.uniforms.uOpacity.value = keep ? 0.9 : 0;
          const s = 1.15 + i * 0.035;
          tl!.to(m.scale, { x: s, y: s, z: 1, duration: 2.4, ease: "expo.out" }, i * 0.02);
          tl!.to(m.material.uniforms.uReveal, { value: 0.45 + Math.random() * 0.5, duration: 2.6, ease: "expo.out" }, i * 0.02);
        });
      }
    };

    const setTint = (c: string) => {
      const target = new THREE.Color(c);
      gsap.to(tintColor, { r: target.r, g: target.g, b: target.b, duration: 1.2, ease: "power2.out" });
    };

    api.current = { toPhase, setTint };

    const mouse = new THREE.Vector2();
    const tgt = new THREE.Vector2();
    const onMove = (e: PointerEvent) =>
      tgt.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    window.addEventListener("pointermove", onMove);

    const onResize = () => {
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(el.clientWidth, el.clientHeight);
    };
    window.addEventListener("resize", onResize);

    let raf = 0;
    let lv = 0;
    const clock = new THREE.Clock();
    const loop = () => {
      if (document.hidden) {
        raf = requestAnimationFrame(loop); // idle cheaply while the tab is in the background
        return;
      }
      const t = clock.getElapsedTime();
      mouse.lerp(tgt, 0.04);
      lv += ((level.current ?? 0) - lv) * 0.08;
      // narrow screens: pull the camera back a little
      const fit = Math.max(1, 0.9 / camera.aspect);
      camera.position.set(cam.x + mouse.x * 0.25, cam.y + mouse.y * 0.15, cam.z * fit);
      camera.lookAt(0, cam.ty, 0);
      group.rotation.y = t * 0.06;
      rings.forEach((ring, i) => {
        // gentle breathing; speech makes the rings ripple
        const wob = Math.sin(t * 1.6 - i * 0.35) * 0.012 * (1 + lv * 3);
        ring.mesh.position.y += (wob - (ring.mesh.userData.w ?? 0));
        ring.mesh.userData.w = wob;
      });
      renderer.render(scene, camera);
      raf = requestAnimationFrame(loop);
    };
    loop();

    return () => {
      cancelAnimationFrame(raf);
      killTl();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("resize", onResize);
      rings.forEach((r) => {
        r.mesh.geometry.dispose();
        r.mesh.material.dispose();
      });
      renderer.dispose();
      el.removeChild(renderer.domElement);
      api.current = null;
    };
  }, [level]);

  useEffect(() => {
    api.current?.toPhase(phase);
  }, [phase]);

  useEffect(() => {
    api.current?.setTint(tint);
  }, [tint]);

  return <div ref={mount} className="rings" aria-hidden />;
}
