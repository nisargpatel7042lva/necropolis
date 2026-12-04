'use client';

import { memo, Suspense, useMemo, useRef, useLayoutEffect } from 'react';
import { Canvas, useFrame, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls, Billboard, Text, Stars } from '@react-three/drei';
import * as THREE from 'three';
import { CAUSE_COLOR, type Corpse, type Living, type Necropolis } from '@/lib/types';

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const SPACING = 1.1;

interface District {
  dex: string;
  x: number;
  z: number;
  radius: number;
  births: number;
  corpses: Corpse[];
  living: Living[];
}

// Lay launchpads out on a spiral, biggest in the middle. Each district's
// size follows how many tokens it has buried and housed.
function layout(data: Necropolis): District[] {
  const dexes = Object.entries(data.launchpads).sort((a, b) => b[1].births - a[1].births);
  const out: District[] = [];
  let angle = 0;
  let ring = 0;
  dexes.forEach(([dex, pad], i) => {
    const corpses = data.corpses.filter((c) => c.dex === dex);
    const living = data.living.filter((l) => l.dex === dex);
    const radius = Math.max(2.5, Math.sqrt(corpses.length + 4) * SPACING * 0.75);
    if (i === 0) {
      out.push({ dex, x: 0, z: 0, radius, births: pad.births, corpses, living });
      ring = radius + 4;
      return;
    }
    const prev = out[out.length - 1];
    angle += (prev.radius + radius + 3) / ring;
    if (angle > Math.PI * 2) { angle = 0; ring += 14; }
    out.push({ dex, x: Math.cos(angle) * (ring + radius), z: Math.sin(angle) * (ring + radius), radius, births: pad.births, corpses, living });
  });
  return out;
}

function stoneHeight(c: Corpse) {
  const v = Math.max(1000, c.peak_fdv || 1000);
  return 0.5 + Math.min(4, Math.log10(v / 1000)) * 0.9;
}

function Tombstones({ districts, onPick, onHover }: {
  districts: District[];
  onPick: (c: Corpse) => void;
  onHover: (c: Corpse | null) => void;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const all = useMemo(() => districts.flatMap((d) => d.corpses.map((c, i) => ({ c, d, i }))), [districts]);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const color = new THREE.Color();
    all.forEach(({ c, d, i }, k) => {
      const r = Math.sqrt(i + 0.5) * SPACING * 0.75;
      const a = i * GOLDEN;
      const h = stoneHeight(c);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a + ((k * 7919) % 100) / 400);
      m.compose(new THREE.Vector3(d.x + Math.cos(a) * r, h / 2, d.z + Math.sin(a) * r), q, new THREE.Vector3(1, h, 1));
      mesh.setMatrixAt(k, m);
      mesh.setColorAt(k, color.set(CAUSE_COLOR[c.cause]));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [all]);

  if (!all.length) return null;
  return (
    <instancedMesh
      ref={ref}
      args={[undefined, undefined, all.length]}
      castShadow
      onClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); if (e.instanceId != null) onPick(all[e.instanceId].c); }}
      onPointerMove={(e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); if (e.instanceId != null) onHover(all[e.instanceId].c); }}
      onPointerOut={() => onHover(null)}
    >
      <boxGeometry args={[0.55, 1, 0.16]} />
      <meshStandardMaterial roughness={0.85} metalness={0.05} />
    </instancedMesh>
  );
}

// The living: small lights drifting over their launchpad, not yet buried.
function Souls({ districts }: { districts: District[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const seeds = useMemo(() => districts.flatMap((d) => d.living.map(() => ({
    d, a: Math.random() * Math.PI * 2, r: Math.random() * (d.radius + 1.5), y: 2 + Math.random() * 4, s: 0.2 + Math.random() * 0.5,
  }))), [districts]);
  const m = useMemo(() => new THREE.Matrix4(), []);

  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    const t = clock.elapsedTime;
    seeds.forEach((s, k) => {
      const a = s.a + t * s.s * 0.15;
      m.makeTranslation(s.d.x + Math.cos(a) * s.r, s.y + Math.sin(t * s.s + s.a) * 0.4, s.d.z + Math.sin(a) * s.r);
      mesh.setMatrixAt(k, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });

  if (!seeds.length) return null;
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, seeds.length]} raycast={() => null}>
      <sphereGeometry args={[0.07, 8, 8]} />
      <meshBasicMaterial color="#9ef0c9" transparent opacity={0.75} toneMapped={false} />
    </instancedMesh>
  );
}

function Plots({ districts }: { districts: District[] }) {
  return (
    <>
      {districts.map((d) => (
        <group key={d.dex} position={[d.x, 0, d.z]}>
          <mesh rotation-x={-Math.PI / 2} position-y={0.01} receiveShadow>
            <circleGeometry args={[d.radius + 1, 48]} />
            <meshStandardMaterial color="#1a1d1b" roughness={1} />
          </mesh>
          <Suspense fallback={null}>
          <Billboard position={[0, 0.6, d.radius + 1.8]}>
            <Text fontSize={0.55} color="#a1a1aa" anchorX="center" anchorY="middle" outlineWidth={0.03} outlineColor="#000">
              {`${d.dex} · ${d.corpses.length} dead / ${d.births}`}
            </Text>
          </Billboard>
          </Suspense>
        </group>
      ))}
    </>
  );
}

function CityScene({ data, onPick, onHover }: {
  data: Necropolis;
  onPick: (c: Corpse) => void;
  onHover: (c: Corpse | null) => void;
}) {
  const districts = useMemo(() => layout(data), [data]);
  return (
    <Canvas shadows camera={{ position: [28, 22, 28], fov: 45 }} dpr={[1, 2]}>
      <color attach="background" args={['#07090a']} />
      <fog attach="fog" args={['#07090a', 30, 110]} />
      <ambientLight intensity={0.25} />
      <hemisphereLight args={['#8fa3b8', '#0b0d0c', 0.35]} />
      <directionalLight position={[-20, 30, 10]} intensity={1.1} color="#c9d6ff" castShadow shadow-mapSize={[2048, 2048]} />
      <Stars radius={150} depth={40} count={2500} factor={3} fade speed={0.3} />
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[400, 400]} />
        <meshStandardMaterial color="#0d0f0e" roughness={1} />
      </mesh>
      <Plots districts={districts} />
      <Tombstones districts={districts} onPick={onPick} onHover={onHover} />
      <Souls districts={districts} />
      <OrbitControls makeDefault enableDamping maxPolarAngle={Math.PI / 2.15} minDistance={6} maxDistance={140} autoRotate autoRotateSpeed={0.25} />
    </Canvas>
  );
}

export default memo(CityScene);
