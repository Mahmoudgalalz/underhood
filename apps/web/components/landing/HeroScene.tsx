"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import { Bloom, EffectComposer } from "@react-three/postprocessing";
import { tokens } from "@underhood/ui/tokens";

const C = tokens.color;
const T = tokens.three;
const glow = (hex: string, k = 2.4) => new THREE.Color(hex).multiplyScalar(k);

/** Deterministic pseudo-random, so the skyline is the same on every visit. */
const rnd = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

type Tower = { x: number; z: number; w: number; d: number; h: number; incident: boolean };
function useTowers(): Tower[] {
  return useMemo(() => {
    const out: Tower[] = [];
    for (let gx = -2; gx <= 2; gx++)
      for (let gz = -2; gz <= 2; gz++) {
        const i = (gx + 2) * 5 + (gz + 2);
        if (rnd(i) < 0.18 || (gx === 0 && gz === 0)) continue;
        // The street along x = 0.9 stays empty for the data conveyor.
        if (gz === 1) continue;
        out.push({ x: gx * 1.8 + (rnd(i + 9) - 0.5) * 0.3, z: gz * 1.8, w: 0.9 + rnd(i + 3) * 0.5, d: 0.9 + rnd(i + 5) * 0.5, h: 0.8 + rnd(i + 7) * 2.6, incident: i === 17 });
      }
    return out;
  }, []);
}

/** Lit windows on the two faces the camera sees, as one instanced mesh. */
function Windows({ towers }: { towers: Tower[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const spots = useMemo(() => {
    const s: { p: THREE.Vector3; ry: number; amber: boolean; phase: number }[] = [];
    towers.forEach((t, ti) => {
      for (let y = 0.35; y < t.h - 0.2; y += 0.32)
        for (let k = 0; k < 3; k++) {
          const n = ti * 97 + Math.round(y * 10) * 7 + k;
          if (rnd(n) < 0.55) continue;
          const side = rnd(n + 1) < 0.5;
          const off = (k - 1) * (side ? t.d : t.w) * 0.28;
          s.push(
            side
              ? { p: new THREE.Vector3(t.x + t.w / 2 + 0.002, y, t.z + off), ry: Math.PI / 2, amber: rnd(n + 2) < 0.7, phase: rnd(n + 3) * 6 }
              : { p: new THREE.Vector3(t.x + off, y, t.z + t.d / 2 + 0.002), ry: 0, amber: rnd(n + 2) < 0.7, phase: rnd(n + 3) * 6 },
          );
        }
    });
    return s;
  }, [towers]);
  useEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new THREE.Object3D();
    const amber = glow(T["emissive-street"], 2.2);
    const cyan = glow(T["emissive-data"], 2);
    spots.forEach((s, i) => {
      o.position.copy(s.p);
      o.rotation.set(0, s.ry, 0);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, s.amber ? amber : cyan);
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [spots]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, spots.length]}>
      <planeGeometry args={[0.12, 0.09]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}

function Towers({ towers }: { towers: Tower[] }) {
  const flicker = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(({ clock }) => {
    const m = flicker.current;
    if (!m) return;
    const t = clock.elapsedTime;
    // Mostly steady, with a short stutter every few seconds: the building that's failing.
    const on = Math.sin(t * 1.3) > -0.2 || Math.sin(t * 31) > 0;
    m.emissiveIntensity = on ? 1.6 : 0.25;
  });
  return (
    <>
      {towers.map((t, i) => (
        <mesh key={i} position={[t.x, t.h / 2, t.z]}>
          <boxGeometry args={[t.w, t.h, t.d]} />
          {t.incident ? (
            <meshStandardMaterial ref={flicker} color={C.bg.raised} emissive={C.status.incident} emissiveIntensity={1.6} roughness={0.8} />
          ) : (
            <meshStandardMaterial color={C.bg.raised} roughness={0.85} metalness={0.1} />
          )}
        </mesh>
      ))}
    </>
  );
}

/** Data packets moving down the street, the city's traffic. */
function Traffic() {
  const group = useRef<THREE.Group>(null);
  const n = 9;
  useFrame((_, dt) => {
    group.current?.children.forEach((c, i) => {
      c.position.x += dt * (0.7 + (i % 3) * 0.15);
      if (c.position.x > 5) c.position.x = -5;
    });
  });
  return (
    <group ref={group}>
      {Array.from({ length: n }, (_, i) => (
        <mesh key={i} position={[-5 + (i * 10) / n, 0.12, 1.8 + (i % 2 ? 0.18 : -0.18)]} rotation={[0, Math.PI / 4, 0]}>
          <boxGeometry args={[0.16, 0.16, 0.16]} />
          <meshBasicMaterial color={glow(T["emissive-data"], 2.6)} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

/** Echo's core: a violet crystal hovering over the middle of the city. */
function EchoCore() {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    m.rotation.y = clock.elapsedTime * 0.5;
    m.position.y = 3.2 + Math.sin(clock.elapsedTime * 1.1) * 0.12;
  });
  return (
    <>
      <mesh ref={ref} position={[0, 3.2, 0]}>
        <octahedronGeometry args={[0.45, 0]} />
        <meshStandardMaterial color={T["emissive-echo"]} emissive={glow(T["emissive-echo"], 1.4)} roughness={0.3} flatShading />
      </mesh>
      <pointLight position={[0, 3.2, 0]} color={T["emissive-echo"]} intensity={6} distance={6} />
    </>
  );
}

function Rig() {
  const group = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (group.current) group.current.rotation.y += dt * 0.05;
  });
  const towers = useTowers();
  return (
    <group ref={group}>
      <mesh rotation-x={-Math.PI / 2}>
        <planeGeometry args={[14, 14]} />
        <meshStandardMaterial color={C.bg.surface} roughness={1} />
      </mesh>
      <gridHelper args={[14, 28, C.border.default, C.border.default]} position={[0, 0.002, 0]} />
      <Towers towers={towers} />
      <Windows towers={towers} />
      <Traffic />
      <EchoCore />
    </group>
  );
}

/**
 * The landing hero: The Loop at night in a slow orbit. Decorative only (aria-hidden, no pointer
 * events) and paused while the hero is off-screen.
 */
export default function HeroScene() {
  const wrap = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(!!e?.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={wrap} className="pointer-events-none absolute inset-0" aria-hidden>
      <Canvas frameloop={visible ? "always" : "never"} dpr={[1, 1.75]} camera={{ position: [10.5, 9.5, 11.5], fov: 34 }} onCreated={({ camera }) => camera.lookAt(0, 1, 0)} gl={{ antialias: true, powerPreference: "high-performance" }}>
        <color attach="background" args={[C.bg.base]} />
        <fog attach="fog" args={[C.bg.base, 12, 26]} />
        <ambientLight intensity={0.35} />
        <directionalLight position={[5, 9, 4]} intensity={0.9} />
        <Rig />
        <EffectComposer>
          <Bloom luminanceThreshold={1} intensity={0.9} mipmapBlur />
        </EffectComposer>
      </Canvas>
    </div>
  );
}
