"use client";
import { useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import { Html, OrbitControls } from "@react-three/drei";
import { Bloom, EffectComposer } from "@react-three/postprocessing";
import type { Frame, Item } from "@underhood/sim";
import { tokens } from "@underhood/ui/tokens";

const C = tokens.color;
const T = tokens.three;
/** Emissive colors are pushed past 1 so only they cross the bloom threshold. */
const glow = (hex: string, k = 2.2) => new THREE.Color(hex).multiplyScalar(k);

// Layout (world units). The arm (call stack) sits at the origin; the microtask conveyor feeds it
// from the front left, the macrotask conveyor from the back right. Finished work leaves by the chute.
const ARM_TOP = new THREE.Vector3(0, 1.75, 0);
const MICRO = { z: 1.6, from: -1.4, dir: -1 };
const MACRO = { z: -1.6, from: 1.4, dir: 1 };
const SPACING = 0.75;
const EXIT = new THREE.Vector3(0, 0.6, 4.2);
const KEEP_DONE = 6;

type Placed = { id: string; label: string; error: boolean; pos: THREE.Vector3; done: boolean; running: boolean; spawn: THREE.Vector3 };

function slot(q: "micro" | "macro", i: number) {
  const c = q === "micro" ? MICRO : MACRO;
  return new THREE.Vector3(c.from + c.dir * i * SPACING, 0.62, c.z);
}
const spawnOf = (q: Item["queue"]) => (q === "macro" ? slot("macro", 9) : q === "micro" ? slot("micro", 9) : ARM_TOP.clone().setY(3));

/** Which items to draw at frame i: everything active, plus what finished in the last few frames. */
function useItems(frames: Frame[], i: number): Placed[] {
  const life = useMemo(() => {
    const m = new Map<string, { first: number; last: number; queue: Item["queue"]; label: string }>();
    frames.forEach((f, n) => {
      for (const it of [...f.micro, ...f.macro, ...(f.running ? [f.running] : [])]) {
        const cur = m.get(it.id);
        if (cur) cur.last = n;
        else m.set(it.id, { first: n, last: n, queue: it.queue, label: it.label });
      }
    });
    return m;
  }, [frames]);
  return useMemo(() => {
    const f = frames[i];
    if (!f) return [];
    const out: Placed[] = [];
    f.micro.forEach((it, n) => out.push({ id: it.id, label: it.label, error: it.state === "error", pos: slot("micro", n), done: false, running: false, spawn: spawnOf("micro") }));
    f.macro.forEach((it, n) => out.push({ id: it.id, label: it.label, error: it.state === "error", pos: slot("macro", n), done: false, running: false, spawn: spawnOf("macro") }));
    if (f.running) out.push({ id: f.running.id, label: f.running.label, error: f.running.state === "error", pos: ARM_TOP.clone(), done: false, running: true, spawn: spawnOf(f.running.queue) });
    const active = new Set(out.map((o) => o.id));
    for (const [id, l] of life) {
      if (active.has(id) || l.first > i || l.last >= i || i - l.last > KEEP_DONE) continue;
      out.push({ id, label: l.label, error: false, pos: EXIT, done: true, running: false, spawn: ARM_TOP });
    }
    return out;
  }, [frames, i, life]);
}

function DataCube({ p, labels, overlay }: { p: Placed; labels: boolean; overlay: RefObject<HTMLDivElement | null> }) {
  const ref = useRef<THREE.Mesh>(null);
  const mat = useRef<THREE.MeshStandardMaterial>(null);
  const first = useRef(true);
  useFrame((_, dt) => {
    const m = ref.current;
    if (!m) return;
    if (first.current) {
      m.position.copy(p.spawn);
      first.current = false;
    }
    const k = 1 - Math.exp(-dt * 9);
    m.position.lerp(p.pos, k);
    const s = THREE.MathUtils.lerp(m.scale.x, p.done ? 0.001 : p.running ? 1.25 : 1, k);
    m.scale.setScalar(s);
    m.rotation.y += dt * (p.running ? 2.4 : 0.6);
    if (mat.current) mat.current.emissiveIntensity = p.running ? 1.4 : 0.9;
  });
  const color = p.error ? C.status.incident : T["emissive-data"];
  return (
    <mesh ref={ref} castShadow>
      <boxGeometry args={[0.42, 0.42, 0.42]} />
      <meshStandardMaterial ref={mat} color={C.bg.raised} emissive={glow(color)} toneMapped={false} flatShading roughness={0.6} />
      {labels && !p.done && (
        <Html portal={overlay as RefObject<HTMLElement>} position={[0, 0.45, 0]} center zIndexRange={[10, 0]}>
          <span className="pointer-events-none rounded-sm border border-data-cyan/60 bg-bg-base/80 px-1.5 py-0.5 font-mono text-[11px] whitespace-nowrap text-data-cyan">{p.label}</span>
        </Html>
      )}
    </mesh>
  );
}

/** A belt with slats that slide toward the arm while anything is queued on it. */
function Conveyor({ z, dir, busy }: { z: number; dir: number; busy: boolean }) {
  const slats = useRef<THREE.Group>(null);
  const len = 6.5;
  const x0 = dir < 0 ? -len / 2 - 1 : len / 2 + 1;
  useFrame((_, dt) => {
    if (!busy || !slats.current) return;
    for (const s of slats.current.children) {
      s.position.x += -dir * dt * 1.2;
      if (Math.abs(s.position.x) > len / 2) s.position.x = (dir * len) / 2;
    }
  });
  return (
    <group position={[x0, 0, z]}>
      <mesh position={[0, 0.2, 0]} receiveShadow>
        <boxGeometry args={[len, 0.4, 1]} />
        <meshStandardMaterial color={C.bg.raised} flatShading roughness={0.9} />
      </mesh>
      <group ref={slats} position={[0, 0.41, 0]}>
        {Array.from({ length: 13 }, (_, n) => (
          <mesh key={n} position={[-len / 2 + n * (len / 13), 0, 0]}>
            <boxGeometry args={[0.06, 0.02, 0.9]} />
            <meshStandardMaterial color={C.border.strong} />
          </mesh>
        ))}
      </group>
      {/* Edge light: the belt's status lamp */}
      <mesh position={[0, 0.42, 0.52 * Math.sign(z)]}>
        <boxGeometry args={[len, 0.03, 0.03]} />
        <meshBasicMaterial color={busy ? glow(T["emissive-data"], 1.6) : new THREE.Color(C.border.default)} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** The worker arm: one thing at a time. Its lamp is amber while it holds work, red on an error. */
function Arm({ busy, error }: { busy: boolean; error: boolean }) {
  const head = useRef<THREE.Group>(null);
  useFrame((s, dt) => {
    if (!head.current) return;
    const target = busy ? Math.sin(s.clock.elapsedTime * 3) * 0.25 : 0;
    head.current.rotation.y = THREE.MathUtils.damp(head.current.rotation.y, target, 6, dt);
  });
  const lamp = error ? C.status.incident : busy ? T["emissive-street"] : C.border.strong;
  return (
    <group>
      <mesh position={[0, 0.35, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.7, 0.85, 0.7, 6]} />
        <meshStandardMaterial color={C.border.default} flatShading roughness={0.8} />
      </mesh>
      <group ref={head}>
        <mesh position={[0, 0.95, 0]} castShadow>
          <cylinderGeometry args={[0.16, 0.2, 0.6, 6]} />
          <meshStandardMaterial color={C.border.default} flatShading />
        </mesh>
        <mesh position={[0, 1.32, 0]}>
          <torusGeometry args={[0.36, 0.05, 6, 6]} />
          <meshStandardMaterial color={C.bg.raised} emissive={busy || error ? glow(lamp, 1.8) : new THREE.Color(0)} toneMapped={false} flatShading />
        </mesh>
      </group>
    </group>
  );
}

/** Each console line drops an amber slab onto the printer's stack (at most 10 shown). */
function Printer({ logs, errors }: { logs: number; errors: number }) {
  const n = Math.min(10, logs);
  return (
    <group position={[2.8, 0, 2.3]}>
      <mesh position={[0, 0.3, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.9, 0.6, 0.9]} />
        <meshStandardMaterial color={C.bg.raised} flatShading />
      </mesh>
      {Array.from({ length: n }, (_, k) => (
        <mesh key={k} position={[0, 0.66 + k * 0.07, 0]}>
          <boxGeometry args={[0.6, 0.05, 0.4]} />
          <meshStandardMaterial color={C.bg.surface} emissive={glow(k === n - 1 ? T["emissive-street"] : C.brand["amber-press"], k === n - 1 ? 1.6 : 0.5)} toneMapped={false} />
        </mesh>
      ))}
      {errors > 0 && <pointLight position={[0, 1.4, 0]} color={C.status.incident} intensity={6} distance={4} />}
    </group>
  );
}

function Floor() {
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[18, 13]} />
        <meshStandardMaterial color={C.bg.base} roughness={1} />
      </mesh>
      <gridHelper args={[18, 18, C.border.default, C.bg.surface]} position={[0, 0.005, 0]} />
      {/* Exit chute toward the street */}
      <mesh position={[0, 0.05, 3.6]} receiveShadow>
        <boxGeometry args={[1.1, 0.1, 1.6]} />
        <meshStandardMaterial color={C.bg.surface} flatShading />
      </mesh>
      {/* Factory walls: low, matte, so the camera always sees in */}
      {[
        [0, -5.2, 18, 0.3],
        [-8.8, 0, 0.3, 10.4],
        [8.8, 0, 0.3, 10.4],
      ].map(([x, z, w, d], k) => (
        <mesh key={k} position={[x!, 0.6, z!]} receiveShadow>
          <boxGeometry args={[w!, 1.2, d!]} />
          <meshStandardMaterial color={C.bg.surface} flatShading roughness={1} />
        </mesh>
      ))}
      {/* Street lights along the back wall */}
      {[-6, -2, 2, 6].map((x) => (
        <mesh key={x} position={[x, 1.25, -5]}>
          <boxGeometry args={[0.5, 0.08, 0.08]} />
          <meshBasicMaterial color={glow(T["emissive-street"], 1.4)} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

/** Watches the real frame rate; under 30 fps for 5 s in a row, ask for the 2D view. */
function FpsGuard({ onSlow }: { onSlow: () => void }) {
  const off = useMemo(() => typeof localStorage !== "undefined" && localStorage.getItem("underhood.fpsguard") === "off", []);
  const acc = useRef({ t: 0, n: 0, slowFor: 0, warm: 0 });
  useFrame((_, dt) => {
    const a = acc.current;
    if (off) return;
    a.warm += dt;
    if (a.warm < 2) return;
    a.t += dt;
    a.n++;
    if (a.t >= 1) {
      const fps = a.n / a.t;
      a.slowFor = fps < 30 ? a.slowFor + a.t : 0;
      a.t = 0;
      a.n = 0;
      if (a.slowFor >= 5) onSlow();
    }
  });
  return null;
}

export default function Factory3D({ frames, i, labels, onSlow }: { frames: Frame[]; i: number; labels: boolean; onSlow: () => void }) {
  const overlay = useRef<HTMLDivElement>(null);
  const items = useItems(frames, i);
  const f = frames[i];
  return (
    <div className="relative h-full w-full">
      <Canvas shadows="percentage" dpr={[1, 2]} camera={{ position: [9.5, 9, 11.5], fov: 36 }} gl={{ antialias: true, powerPreference: "high-performance" }} aria-hidden>
        <color attach="background" args={[C.bg.base]} />
        <fog attach="fog" args={[C.bg.base, 22, 38]} />
        <hemisphereLight args={[C.text.secondary, C.bg.surface, 1.1]} />
        <ambientLight intensity={0.25} />
        <directionalLight position={[5, 9, 4]} intensity={2} castShadow shadow-mapSize={[1024, 1024]} shadow-camera-left={-9} shadow-camera-right={9} shadow-camera-top={7} shadow-camera-bottom={-7} />
        <Floor />
        <Arm busy={!!f?.running} error={!!f?.running && f.running.state === "error"} />
        <Conveyor z={MICRO.z} dir={MICRO.dir} busy={!!f?.micro.length} />
        <Conveyor z={MACRO.z} dir={MACRO.dir} busy={!!f?.macro.length} />
        <Printer logs={f?.logs.length ?? 0} errors={f?.errors.length ?? 0} />
        {items.map((p) => (
          <DataCube key={p.id} p={p} labels={labels} overlay={overlay} />
        ))}
        <OrbitControls makeDefault enablePan={false} minDistance={8} maxDistance={24} minPolarAngle={0.35} maxPolarAngle={1.25} target={[0, 0.6, 0]} enableDamping />
        <EffectComposer>
          <Bloom intensity={T["bloom-strength"]} luminanceThreshold={1} luminanceSmoothing={0.2} mipmapBlur />
        </EffectComposer>
        <FpsGuard onSlow={onSlow} />
      </Canvas>
      <div ref={overlay} className="pointer-events-none absolute inset-0 overflow-hidden" />
      <div className="pointer-events-none absolute bottom-3 left-4 flex gap-4 font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">
        <span>
          <span className="text-data-cyan">■</span> microtasks · front
        </span>
        <span>
          <span className="text-data-cyan">■</span> macrotasks · back
        </span>
        <span>
          <span className="text-brand-amber">■</span> console
        </span>
      </div>
    </div>
  );
}
