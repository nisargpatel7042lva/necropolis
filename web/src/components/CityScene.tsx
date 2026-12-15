'use client';

import { memo, Suspense, useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { AdaptiveDpr, Billboard, OrbitControls, Sparkles, Stars, Text, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CAUSE_COLOR, dexName, type Cause } from '@/lib/types';
import type { City, District, Grave } from '@/lib/cityLayout';

export interface Zoom { factor: number; key: number }
// from: optional view direction on the ground (x, z), e.g. to look at a gate head-on.
export interface Focus { x: number; z: number; y?: number; dist: number; key: number; pitch?: number; from?: [number, number] }

type OrbitControlsImpl = { target: THREE.Vector3; autoRotate: boolean; update: () => void };

const CAUSES: Cause[] = ['rug', 'pump_and_dump', 'stillborn', 'slow_bleed', 'vanished'];
const STONE_W = 0.56;
const PLINTH_H = 0.12;

// Phones and tablets get a lighter scene: no shadows, fewer trees, one mist layer.
const isLite = () => typeof window !== 'undefined' && (window.matchMedia('(pointer: coarse), (max-width: 640px)').matches
  || ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 4);

// The stones, fences and trees never move, so their shadows are drawn once and kept, not redrawn
// every frame (that was the biggest cost on a laptop GPU). Anything that changes the shadow casters
// (graves appearing, a filter toggled) asks for a short re-bake.
let bakeUntil = 0;
const bakeShadows = () => { bakeUntil = performance.now() + 1500; };
// True while the visitor is dragging or pinching: hover picking is skipped so the drag stays smooth.
let steering = false;
// Hover picking against thousands of stones is the costly part of a mouse move, so the result is
// reused for ~45 ms. A press, release or click always picks afresh, so a tap opens the right grave.
const PICK_MS = 45;
const picks = new WeakMap<THREE.InstancedMesh, { t: number; v: number; hits: THREE.Intersection[] }>();
const freshPick = { v: 0 };
if (typeof window !== 'undefined') {
  for (const type of ['pointerdown', 'pointerup', 'click']) window.addEventListener(type, () => { freshPick.v++; }, true);
}

function ShadowBake({ hidden }: { hidden: Set<Cause> }) {
  const gl = useThree((st) => st.gl);
  useEffect(() => { bakeShadows(); }, [hidden]);
  useFrame(() => { gl.shadowMap.autoUpdate = performance.now() < bakeUntil; });
  return null;
}

// Deterministic pseudo-random numbers so the scenery doesn't reshuffle on every render.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// Texture setup, applied once when each texture loads.
function setup(repeat: [number, number], offset: [number, number] = [0, 0], color = true, clamp = false) {
  return (t: THREE.Texture | THREE.Texture[]) => {
    for (const tex of Array.isArray(t) ? t : [t]) {
      if (color) tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
      tex.repeat.set(...repeat);
      tex.offset.set(...offset);
      tex.anisotropy = 4;
    }
  };
}
// Front-cap UVs of the headstone are shape coordinates (x in ±STONE_W/2, y in 0..1): fit the carved face to them.
const setupFace = setup([1 / STONE_W, 1], [0.5, 0]);
const setupSide = setup([0.8, 1.6]);
const setupSoil = setup([0.5, 0.5]);
const setupGround = setup([140, 140]);
const setupHorizon = setup([3, 1]);
const setupTree = setup([1, 1], [0, 0], false, true);
const setupMist = setup([6, 6], [0, 0], false);

// A classic arched headstone, 1 unit tall with its foot at y = 0, so an
// instance's y-scale is simply its height. Group 0 is the carved front and
// back, group 1 the sides.
function headstoneGeometry() {
  const w = STONE_W;
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(-w / 2, 1 - w / 2);
  s.absarc(0, 1 - w / 2, w / 2, Math.PI, 0, true);
  s.lineTo(w / 2, 0);
  s.lineTo(-w / 2, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 2, curveSegments: 12 });
  g.translate(0, 0, -0.06);
  return g;
}

// Two crossed planes: reads as a tree from every angle without billboarding.
function treeGeometry() {
  const a = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const b = a.clone().rotateY(Math.PI / 2);
  return mergeGeometries([a, b])!;
}

const gateClear = (a: number, width: number) => Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < width;

interface Textures { face: THREE.Texture; side: THREE.Texture; soil: THREE.Texture }

function CauseGraves({ cause, graves, tex, visible, lite, onPick, onHover }: {
  cause: Cause; graves: Grave[]; tex: Textures; visible: boolean; lite: boolean;
  onPick: (g: Grave) => void; onHover: (g: Grave | null) => void;
}) {
  const stone = useRef<THREE.InstancedMesh>(null);
  const plinth = useRef<THREE.InstancedMesh>(null);
  const mound = useRef<THREE.InstancedMesh>(null);
  const candle = useRef<THREE.InstancedMesh>(null);
  const flame = useRef<THREE.MeshBasicMaterial>(null);
  const stoneGeo = useMemo(() => headstoneGeometry(), []);
  const ghost = cause === 'vanished';
  const color = CAUSE_COLOR[cause];
  const tint = useMemo(() => new THREE.Color('#d2d4d4').lerp(new THREE.Color(color), 0.1), [color]);

  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const e = new THREE.Euler();
    const q = new THREE.Quaternion();
    const qy = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const local = new THREE.Vector3();
    graves.forEach((g, k) => {
      qy.setFromAxisAngle(up, g.yaw);
      q.setFromEuler(e.set(g.tilt, g.yaw, 0, 'YXZ'));
      // Headstone stands on its plinth; rugged ones lean over.
      const w = 0.9 + (g.h - 0.65) * 0.35;
      m.compose(new THREE.Vector3(g.x, PLINTH_H, g.z), q, new THREE.Vector3(w, g.h, w));
      stone.current?.setMatrixAt(k, m);
      m.compose(new THREE.Vector3(g.x, PLINTH_H / 2, g.z), qy, new THREE.Vector3(w, 1, w));
      plinth.current?.setMatrixAt(k, m);
      // The grave itself: a low mound of earth in front of the stone.
      local.set(0, 0.04, 0.62).applyQuaternion(qy);
      m.compose(new THREE.Vector3(g.x + local.x, local.y, g.z + local.z), qy, new THREE.Vector3(1, 1, 1));
      mound.current?.setMatrixAt(k, m);
      // A candle at the foot, burning in the colour of the cause of death.
      local.set(0.22, PLINTH_H + 0.06, 0.2).applyQuaternion(qy);
      m.compose(new THREE.Vector3(g.x + local.x, local.y, g.z + local.z), qy, new THREE.Vector3(1, 1, 1));
      candle.current?.setMatrixAt(k, m);
    });
    for (const r of [stone, plinth, mound, candle]) {
      if (!r.current) continue;
      r.current.instanceMatrix.needsUpdate = true;
      r.current.computeBoundingSphere();
    }
    bakeShadows();
  }, [graves]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (flame.current) flame.current.opacity = 0.6 + Math.sin(t * 7 + cause.length) * 0.12 + Math.sin(t * 13) * 0.08;
  });

  if (!graves.length) return null;
  const n = graves.length;
  return (
    <group visible={visible}>
      <instancedMesh
        ref={stone}
        args={[stoneGeo, undefined, n]}
        castShadow={!ghost && !lite}
        receiveShadow={!lite}
        raycast={function raycastStones(this: THREE.InstancedMesh, rc: THREE.Raycaster, hits: THREE.Intersection[]) {
          if (steering) return;
          const now = performance.now();
          const prev = picks.get(this);
          if (prev && now - prev.t < PICK_MS && prev.v === freshPick.v) { hits.push(...prev.hits); return; }
          const found: THREE.Intersection[] = [];
          THREE.InstancedMesh.prototype.raycast.call(this, rc, found);
          picks.set(this, { t: now, hits: found, v: freshPick.v });
          hits.push(...found);
        }}
        // A finger dragging or pinching is moving the camera, not pointing at a stone: only a
        // tap opens a grave (a finger wobbles more than a mouse, so allow more travel), and
        // touch never counts as hovering.
        onClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); if (e.delta > ((e.nativeEvent as PointerEvent).pointerType === 'touch' ? 12 : 5)) return; if (e.instanceId != null && visible) onPick(graves[e.instanceId]); }}
        onPointerMove={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          if (e.pointerType === 'touch') return;
          if (e.instanceId != null && visible) { onHover(graves[e.instanceId]); document.body.style.cursor = 'pointer'; }
        }}
        onPointerOut={() => { onHover(null); document.body.style.cursor = ''; }}
      >
        {ghost ? (
          <meshStandardMaterial color="#c9d4ff" emissive={color} emissiveIntensity={0.9} transparent opacity={0.3} depthWrite={false} />
        ) : (
          <>
            <meshStandardMaterial attach="material-0" map={tex.face} bumpMap={tex.face} bumpScale={1.2} color={tint} roughness={0.95} emissive={color} emissiveIntensity={0.03} />
            <meshStandardMaterial attach="material-1" map={tex.side} color={tint} roughness={0.95} />
          </>
        )}
      </instancedMesh>
      <instancedMesh ref={plinth} args={[undefined, undefined, n]} castShadow={!lite} receiveShadow={!lite} raycast={() => null}>
        <boxGeometry args={[STONE_W + 0.2, PLINTH_H, 0.32]} />
        <meshStandardMaterial map={tex.side} color="#8d8f8e" roughness={1} transparent={ghost} opacity={ghost ? 0.35 : 1} />
      </instancedMesh>
      <instancedMesh ref={mound} args={[undefined, undefined, n]} receiveShadow={!lite} raycast={() => null}>
        <boxGeometry args={[0.6, 0.1, 0.95]} />
        <meshStandardMaterial map={tex.soil} color="#8a7258" roughness={1} />
      </instancedMesh>
      <instancedMesh ref={candle} args={[undefined, undefined, n]} raycast={() => null}>
        <sphereGeometry args={[0.04, 8, 6]} />
        <meshBasicMaterial ref={flame} color={color} transparent blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

function Graves({ city, hidden, lite, onPick, onHover }: {
  city: City; hidden: Set<Cause>; lite: boolean; onPick: (g: Grave) => void; onHover: (g: Grave | null) => void;
}) {
  const face = useTexture('/art/face.jpg', setupFace);
  const side = useTexture('/art/granite.jpg', setupSide);
  // A separate instance of the ground texture with its own tiling for the mounds.
  const soil = useTexture('/art/ground.jpg?soil', setupSoil);
  const tex = useMemo(() => ({ face, side, soil }), [face, side, soil]);
  const byCause = useMemo(() => {
    const out = Object.fromEntries(CAUSES.map((c) => [c, [] as Grave[]])) as Record<Cause, Grave[]>;
    city.graves.forEach((g) => out[g.c.cause].push(g));
    return out;
  }, [city]);
  return (
    <>
      {CAUSES.map((c) => (
        <CauseGraves key={c} cause={c} graves={byCause[c]} tex={tex} lite={lite} visible={!hidden.has(c)} onPick={onPick} onHover={onHover} />
      ))}
    </>
  );
}

// Ground, horizon, trees and mist: the graveyard around the graves.
function Surroundings({ city, span, lite, onGround }: { city: City; span: number; lite: boolean; onGround: (x: number, z: number) => void }) {
  const ground = useTexture('/art/ground.jpg', setupGround);
  const horizon = useTexture('/art/horizon.jpg', setupHorizon);
  const tree = useTexture('/art/tree.jpg', setupTree);
  const mist = useTexture('/art/mist.jpg', setupMist);
  const mistMat = useRef<THREE.MeshBasicMaterial>(null);
  const mistMat2 = useRef<THREE.MeshBasicMaterial>(null);

  // Drift the mist by moving the meshes, not the shared texture.
  const mistA = useRef<THREE.Mesh>(null);
  const mistB = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (mistA.current) { mistA.current.position.x = Math.sin(t * 0.02) * 6; mistA.current.position.z = Math.cos(t * 0.017) * 6; }
    if (mistB.current) { mistB.current.position.x = Math.cos(t * 0.015) * 8; mistB.current.rotation.z = t * 0.003; }
    if (mistMat.current) mistMat.current.opacity = 0.15 + Math.sin(t * 0.2) * 0.03;
    if (mistMat2.current) mistMat2.current.opacity = 0.08 + Math.cos(t * 0.15) * 0.02;
  });

  // Dead trees: a ring around each plot, plus a scattered forest beyond the city.
  const trees = useRef<THREE.InstancedMesh>(null);
  const treeGeo = useMemo(() => treeGeometry(), []);
  const placements = useMemo(() => {
    const r = rng(7);
    const out: { x: number; z: number; s: number; yaw: number }[] = [];
    city.districts.forEach((d) => {
      const count = Math.round((d.radius + 3) * (lite ? 0.6 : 1.1));
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + r() * 0.3;
        if (gateClear(a, 0.35)) continue;
        const rad = d.radius + 3.2 + r() * 2.5;
        out.push({ x: d.x + Math.cos(a) * rad, z: d.z + Math.sin(a) * rad, s: 2.5 + r() * 3, yaw: r() * Math.PI });
      }
    });
    const forest = lite ? 120 : 320;
    for (let i = 0; i < forest; i++) {
      const a = r() * Math.PI * 2;
      const rad = span + 8 + r() * 90;
      out.push({ x: Math.cos(a) * rad, z: Math.sin(a) * rad, s: 4 + r() * 6, yaw: r() * Math.PI });
    }
    return out;
  }, [city, span, lite]);

  useLayoutEffect(() => {
    const mesh = trees.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    placements.forEach((p, k) => {
      m.compose(new THREE.Vector3(p.x, 0, p.z), q.setFromAxisAngle(up, p.yaw), new THREE.Vector3(p.s, p.s, p.s));
      mesh.setMatrixAt(k, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    bakeShadows();
  }, [placements]);

  return (
    <>
      <mesh rotation-x={-Math.PI / 2} receiveShadow={!lite} onDoubleClick={(e) => { e.stopPropagation(); onGround(e.point.x, e.point.z); }}>
        <planeGeometry args={[700, 700]} />
        <meshStandardMaterial map={ground} color="#8f9a86" roughness={1} />
      </mesh>
      <mesh position-y={30}>
        <cylinderGeometry args={[330, 330, 120, 64, 1, true]} />
        <meshBasicMaterial map={horizon} side={THREE.BackSide} fog={false} toneMapped={false} />
      </mesh>
      <instancedMesh ref={trees} args={[treeGeo, undefined, placements.length]} raycast={() => null}>
        <meshBasicMaterial color="#0a0f0d" alphaMap={tree} alphaTest={0.45} side={THREE.DoubleSide} />
      </instancedMesh>
      <mesh ref={mistA} rotation-x={-Math.PI / 2} position-y={0.45} raycast={() => null}>
        <planeGeometry args={[span * 3, span * 3]} />
        <meshBasicMaterial ref={mistMat} color="#9fb4c0" alphaMap={mist} transparent opacity={0.15} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
      {!lite && (
        <mesh ref={mistB} rotation-x={-Math.PI / 2} position-y={1.3} raycast={() => null}>
          <planeGeometry args={[span * 3, span * 3]} />
          <meshBasicMaterial ref={mistMat2} color="#8aa3b3" alphaMap={mist} transparent opacity={0.08} depthWrite={false} blending={THREE.AdditiveBlending} />
        </mesh>
      )}
    </>
  );
}

// Each launchpad is a fenced plot with a stone path, a gate and two lanterns.
function Plots({ districts, lite, onDistrict }: { districts: District[]; lite: boolean; onDistrict: (d: District) => void }) {
  const posts = useRef<THREE.InstancedMesh>(null);
  const fence = useMemo(() => {
    const out: { x: number; z: number }[] = [];
    districts.forEach((d) => {
      const r = d.radius + 2.2;
      const n = Math.round((2 * Math.PI * r) / 0.45);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        if (gateClear(a, 1.1 / r)) continue;
        out.push({ x: d.x + Math.cos(a) * r, z: d.z + Math.sin(a) * r });
      }
    });
    return out;
  }, [districts]);

  useLayoutEffect(() => {
    const mesh = posts.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    fence.forEach((p, k) => { m.makeTranslation(p.x, 0.45, p.z); mesh.setMatrixAt(k, m); });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    bakeShadows();
  }, [fence]);

  return (
    <>
      <instancedMesh ref={posts} args={[undefined, undefined, fence.length]} castShadow={!lite} raycast={() => null}>
        <boxGeometry args={[0.04, 0.9, 0.04]} />
        <meshStandardMaterial color="#1c1f22" metalness={0.7} roughness={0.5} />
      </instancedMesh>
      {districts.map((d, i) => {
        const r = d.radius + 2.2;
        const gap = 1.1 / r;
        return (
          <group key={d.dex} position={[d.x, 0, d.z]}>
            <mesh rotation-x={-Math.PI / 2} position-y={0.012} receiveShadow={!lite}>
              <circleGeometry args={[d.radius + 1, 64]} />
              <meshStandardMaterial color="#15130f" roughness={1} transparent opacity={0.55} />
            </mesh>
            <mesh rotation-x={-Math.PI / 2} position-y={0.02} receiveShadow={!lite}>
              <ringGeometry args={[d.radius + 1.1, d.radius + 1.8, 96]} />
              <meshStandardMaterial color="#3d3f3c" roughness={1} />
            </mesh>
            {[0.3, 0.8].map((y) => (
              <mesh key={y} position-y={y} rotation-x={-Math.PI / 2} rotation-z={Math.PI / 2 + gap}>
                <torusGeometry args={[r, 0.015, 4, 128, Math.PI * 2 - gap * 2]} />
                <meshStandardMaterial color="#1c1f22" metalness={0.7} roughness={0.5} />
              </mesh>
            ))}
            {[-1, 1].map((side) => (
              <group key={side} position={[side * 0.95, 0, r]}>
                <mesh position-y={0.8} castShadow={!lite}>
                  <boxGeometry args={[0.1, 1.6, 0.1]} />
                  <meshStandardMaterial color="#1c1f22" metalness={0.6} roughness={0.5} />
                </mesh>
                <mesh position-y={1.7}>
                  <boxGeometry args={[0.2, 0.25, 0.2]} />
                  <meshBasicMaterial color="#ffcf7a" toneMapped={false} />
                </mesh>
                {/* Real lights only on the biggest plots, to keep phones smooth. */}
                {i < (lite ? 2 : 6) && side === 1 && <pointLight position-y={1.8} color="#ffb85c" intensity={8} distance={9} decay={1.6} />}
              </group>
            ))}
            <Suspense fallback={null}>
              <Signboard d={d} r={r} lite={lite} onDistrict={onDistrict} />
            </Suspense>
          </group>
        );
      })}
    </>
  );
}

// A wooden sign at each plot's gate: "pump.fun · graveyard". From far away the
// sign is too small to read, so a plain floating name takes over.
function Signboard({ d, r, lite, onDistrict }: { d: District; r: number; lite: boolean; onDistrict: (d: District) => void }) {
  const name = dexName(d.dex);
  const w = Math.max(3.2, name.length * 0.36 + 1.4);
  const far = useRef<THREE.Group>(null);
  const near = useRef<THREE.Group>(null);
  const spot = useMemo(() => new THREE.Vector3(d.x, 0, d.z + r + 1.6), [d.x, d.z, r]);
  useFrame(({ camera }) => {
    const dist = camera.position.distanceTo(spot);
    if (far.current) far.current.visible = dist > 45;
    if (near.current) near.current.visible = dist <= 70;
  });
  const click = (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); if (e.delta > 5) return; onDistrict(d); };
  const hover = (on: boolean) => () => { document.body.style.cursor = on ? 'pointer' : ''; };
  const face = (flip: boolean) => (
    <group rotation-y={flip ? Math.PI : 0} position-z={flip ? -0.05 : 0.05}>
      <Text position={[0, 0.2, 0]} fontSize={0.55} color="#f3e7c9" anchorX="center" anchorY="middle" maxWidth={w - 0.4} outlineWidth={0.012} outlineColor="#1a120b">
        {name}
      </Text>
      <Text position={[0, -0.32, 0]} fontSize={0.24} letterSpacing={0.35} color="#d9b77a" anchorX="center" anchorY="middle">
        GRAVEYARD
      </Text>
    </group>
  );
  return (
    <>
      <group ref={near} position={[0, 0, r + 1.6]}>
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * (w / 2 - 0.2), 1.25, 0]} castShadow={!lite}>
            <boxGeometry args={[0.14, 2.5, 0.14]} />
            <meshStandardMaterial color="#2a1d12" roughness={0.9} />
          </mesh>
        ))}
        <group position-y={2.15} onClick={click} onPointerOver={hover(true)} onPointerOut={hover(false)}>
          <mesh castShadow={!lite}>
            <boxGeometry args={[w, 1.15, 0.08]} />
            <meshStandardMaterial color="#4a3320" roughness={0.85} />
          </mesh>
          <mesh position-y={0.62}>
            <boxGeometry args={[w + 0.3, 0.1, 0.22]} />
            <meshStandardMaterial color="#2a1d12" roughness={0.9} />
          </mesh>
          {face(false)}
          {face(true)}
        </group>
        <Text position={[0, 0.55, 0.12]} fontSize={0.2} color="#a8a29e" anchorX="center" anchorY="middle">
          {`${d.births.toLocaleString()} launched here`}
        </Text>
      </group>
      <group ref={far} visible={false}>
        <Billboard position={[0, 5.5, r]}>
          <Text fontSize={2.4} color="#f3e7c9" anchorX="center" anchorY="middle" outlineWidth={0.12} outlineColor="#000" onClick={click} onPointerOver={hover(true)} onPointerOut={hover(false)}>
            {name}
          </Text>
        </Billboard>
      </group>
    </>
  );
}

// A glowing ring and light at the grave being looked at.
function Marker({ grave, strong }: { grave: Grave | null; strong: boolean }) {
  const ring = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (ring.current) ring.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 3) * 0.08);
  });
  if (!grave) return null;
  const color = CAUSE_COLOR[grave.c.cause];
  return (
    <group position={[grave.x, 0, grave.z]}>
      <mesh ref={ring} rotation-x={-Math.PI / 2} position-y={0.05}>
        <ringGeometry args={[0.75, strong ? 0.95 : 0.85, 48]} />
        <meshBasicMaterial color={color} transparent opacity={strong ? 0.9 : 0.55} toneMapped={false} />
      </mesh>
      <pointLight position={[0, grave.h + 0.8, 0.8]} color={strong ? '#fff4e0' : color} intensity={strong ? 7 : 3} distance={5} />
      {strong && <Sparkles count={24} scale={[1.2, grave.h + 1.2, 1.2]} position-y={(grave.h + 1.2) / 2} size={3} speed={0.5} color={color} />}
    </group>
  );
}

// The living: lights drifting over their launchpad, not yet buried.
function Souls({ districts }: { districts: District[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const seeds = useMemo(() => {
    const r = rng(11);
    return districts.flatMap((d) => d.living.map(() => ({
      d, a: r() * Math.PI * 2, r: r() * (d.radius + 1.5), y: 2.5 + r() * 4, s: 0.2 + r() * 0.5,
    })));
  }, [districts]);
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
      <sphereGeometry args={[0.08, 8, 8]} />
      <meshBasicMaterial color="#9ef0c9" transparent opacity={0.85} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
    </instancedMesh>
  );
}

const MOVE_KEYS: Record<string, [number, number]> = {
  w: [0, 1], arrowup: [0, 1], s: [0, -1], arrowdown: [0, -1],
  a: [-1, 0], arrowleft: [-1, 0], d: [1, 0], arrowright: [1, 0],
};

// Glides the camera to a focus point or zoom step, walks with WASD / arrow keys,
// and steps aside the moment the visitor grabs the controls themselves.
function CameraRig({ focus, zoom, interruptedRef }: {
  focus: Focus | null; zoom: Zoom | null; interruptedRef: RefObject<boolean>;
}) {
  const goal = useRef<{ target: THREE.Vector3; pos: THREE.Vector3 } | null>(null);
  const seen = useRef<number>(-1);
  const seenZoom = useRef<number>(-1);
  const keys = useRef(new Set<string>());

  useEffect(() => {
    const typing = (e: KeyboardEvent) => e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement;
    const down = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (typing(e) || !(k in MOVE_KEYS)) return;
      e.preventDefault();
      keys.current.add(k);
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    const clear = () => keys.current.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', clear); };
  }, []);

  // Read controls and camera from the frame state: three.js objects are mutated imperatively here.
  useFrame((state, dt) => {
    const controls = state.controls as unknown as OrbitControlsImpl | null;
    const camera = state.camera;
    if (!controls) return;
    if (interruptedRef.current) { interruptedRef.current = false; goal.current = null; }

    // Walking: move camera and target together across the ground.
    if (keys.current.size) {
      goal.current = null;
      controls.autoRotate = false;
      const fwd = controls.target.clone().sub(camera.position).setY(0).normalize();
      const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0));
      const move = new THREE.Vector3();
      keys.current.forEach((k) => { const [x, z] = MOVE_KEYS[k]; move.addScaledVector(right, x).addScaledVector(fwd, z); });
      const speed = Math.max(4, camera.position.distanceTo(controls.target)) * 0.9 * dt;
      move.normalize().multiplyScalar(speed);
      camera.position.add(move);
      controls.target.add(move);
      controls.update();
    }

    if (zoom && zoom.key !== seenZoom.current) {
      seenZoom.current = zoom.key;
      const target = goal.current?.target ?? controls.target.clone();
      const from = goal.current?.pos ?? camera.position.clone();
      goal.current = { target, pos: target.clone().add(from.sub(target).multiplyScalar(zoom.factor)) };
      controls.autoRotate = false;
    }
    if (focus && focus.key !== seen.current) {
      seen.current = focus.key;
      const target = new THREE.Vector3(focus.x, focus.y ?? 0.8, focus.z);
      const dir = focus.from ? new THREE.Vector3(focus.from[0], 0, focus.from[1]) : camera.position.clone().sub(controls.target).setY(0);
      if (dir.lengthSq() < 0.01) dir.set(1, 0, 1);
      dir.normalize();
      const pos = target.clone().add(dir.multiplyScalar(focus.dist)).setY(target.y + focus.dist * (focus.pitch ?? 0.6));
      goal.current = { target, pos };
      controls.autoRotate = false;
    }
    const g = goal.current;
    if (!g) return;
    const k = 1 - Math.pow(0.02, dt);
    controls.target.lerp(g.target, k);
    camera.position.lerp(g.pos, k);
    controls.update();
    if (camera.position.distanceTo(g.pos) < 0.05) goal.current = null;
  });
  return null;
}

function CityScene({ city, hidden, selected, hovered, focus, zoom, onPick, onHover, onDistrict, onGround, onFail }: {
  city: City;
  hidden: Set<Cause>;
  selected: Grave | null;
  hovered: Grave | null;
  focus: Focus | null;
  zoom: Zoom | null;
  onPick: (g: Grave) => void;
  onHover: (g: Grave | null) => void;
  onDistrict: (d: District) => void;
  onGround: (x: number, z: number) => void;
  // The GPU gave up (context lost): the app switches to the flat graveyard.
  onFail?: () => void;
}) {
  const lite = useMemo(() => isLite(), []);
  // Set when the visitor starts dragging, scrolling or pinching: cancels any camera flight.
  const interrupted = useRef(false);
  const span = useMemo(() => Math.max(30, ...city.districts.map((d) => Math.hypot(d.x, d.z) + d.radius)), [city]);
  return (
    <Canvas shadows={!lite} camera={{ position: [span * 1.6, span * 1.3, span * 1.6], fov: lite ? 55 : 45, far: 1200 }} dpr={lite ? [1, 1.5] : [1, 1.75]} performance={{ min: 0.55, debounce: 250 }}
      onCreated={({ gl }) => gl.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); onFail?.(); }, { once: true })}>
      <color attach="background" args={['#101c22']} />
      <fog attach="fog" args={['#13222a', 35, lite ? 160 : 210]} />
      <ambientLight intensity={0.45} />
      <hemisphereLight args={['#9db6d4', '#2a2418', 0.8]} />
      <directionalLight position={[-40, 50, -50]} intensity={1.7} color="#cfdcfa" castShadow={!lite}
        shadow-mapSize={[2048, 2048]} shadow-camera-left={-70} shadow-camera-right={70} shadow-camera-top={70} shadow-camera-bottom={-70} shadow-bias={-0.0005} />
      <mesh position={[-120, 95, -170]}>
        <sphereGeometry args={[7, 32, 32]} />
        <meshBasicMaterial color="#eef3ff" toneMapped={false} fog={false} />
      </mesh>
      <Stars radius={260} depth={40} count={lite ? 1200 : 2500} factor={4} fade speed={0.3} />
      <Suspense fallback={null}>
        <Surroundings city={city} span={span} lite={lite} onGround={onGround} />
        <Graves city={city} hidden={hidden} lite={lite} onPick={onPick} onHover={onHover} />
      </Suspense>
      <Plots districts={city.districts} lite={lite} onDistrict={onDistrict} />
      <Sparkles count={lite ? 60 : 160} scale={[span * 2, 2, span * 2]} position-y={0.9} size={2.5} speed={0.25} opacity={0.5} color="#d8f7c4" />
      <Marker grave={selected} strong />
      {hovered && hovered !== selected && <Marker grave={hovered} strong={false} />}
      <Souls districts={city.districts} />
      {!lite && <ShadowBake hidden={hidden} />}
      {/* Drops the resolution while the camera moves and restores it the moment it stops. */}
      <AdaptiveDpr />
      {/* Zoom heads where the cursor points; panning slides along the ground, not the screen. */}
      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.12}
        rotateSpeed={0.9}
        zoomSpeed={1.15}
        regress
        zoomToCursor
        screenSpacePanning={false}
        panSpeed={1.4}
        maxPolarAngle={Math.PI / 2.1}
        minDistance={2.5}
        maxDistance={180}
        autoRotate
        autoRotateSpeed={0.25}
        onEnd={() => { steering = false; }}
        onStart={(e) => {
          steering = true;
          interrupted.current = true;
          const c = (e as unknown as { target?: OrbitControlsImpl } | undefined)?.target;
          if (c) c.autoRotate = false;
        }}
      />
      <CameraRig focus={focus} zoom={zoom} interruptedRef={interrupted} />
    </Canvas>
  );
}

export default memo(CityScene);
