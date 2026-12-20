import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { Viseme } from '../voice';

/**
 * Realistic 3D person (GLB model with ARKit-style face targets). Eyes look around and follow the pointer, blinking, head turns, lip-sync from the speech visemes, soft studio light.
 * Loaded on demand (three.js is a separate chunk). If WebGL or the model is unavailable, `onFail` is called and the parent shows the flat avatar instead.
 */
export type Gaze3 = { x: number; y: number; lid: number };
const cache = new Map<string, Promise<THREE.Group>>();
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder as any);
const load = (url: string) => { let p = cache.get(url); if (!p) { p = loader.loadAsync(url).then((g) => g.scene); cache.set(url, p); } return p; };

const VIS: Record<string, Record<string, number>> = {
  open: { jawOpen: 0.38, viseme_aa: 0.55 }, wide: { viseme_E: 0.7, jawOpen: 0.16, mouthSmileLeft: 0.3, mouthSmileRight: 0.3 }, round: { viseme_O: 0.75, mouthFunnel: 0.4, jawOpen: 0.2 }, closed: { viseme_PP: 0.5, mouthClose: 0.4 },
};

export function Avatar3D({ url, size = 120, state = 'idle', viseme, gaze, onFail, still }: { url: string; size?: number; state?: string; viseme?: string; gaze: Gaze3; onFail?: () => void; still?: boolean }) {
  const host = useRef<HTMLDivElement>(null); const live = useRef({ gaze, state, viseme }); live.current = { gaze, state, viseme };
  useEffect(() => {
    const el = host.current; if (!el) return; let dead = false; let raf = 0; let renderer: THREE.WebGLRenderer | null = null;
    try { renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' }); } catch { onFail?.(); return; }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.setSize(size, size); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
    const cv = renderer.domElement; cv.style.display = 'block'; cv.style.borderRadius = '50%'; cv.setAttribute('aria-hidden', 'true'); el.appendChild(cv);
    const scene = new THREE.Scene(); const cam = new THREE.PerspectiveCamera(24, 1, 0.05, 20);
    scene.add(new THREE.HemisphereLight(0xfff4ec, 0xb9c2ff, 1.15));
    const key = new THREE.DirectionalLight(0xfff1e6, 2.1); key.position.set(0.8, 1.2, 1.4); scene.add(key);
    const rim = new THREE.DirectionalLight(0xbfd2ff, 1.0); rim.position.set(-1.2, 0.9, -0.8); scene.add(rim);
    const fill = new THREE.DirectionalLight(0xffe6dc, 0.6); fill.position.set(-1, 0.2, 1); scene.add(fill);
    let morphs: { mesh: THREE.Mesh; idx: Record<string, number> }[] = []; let head: THREE.Object3D | null = null; let neck: THREE.Object3D | null = null; const base = { hy: 0, hx: 0, nz: 0 }; const cur: Record<string, number> = {};
    load(url).then((src) => {
      if (dead) return; const model = cloneSkinned(src) as THREE.Group; scene.add(model);
      model.traverse((o: any) => { if (o.isMesh && o.morphTargetDictionary) morphs.push({ mesh: o, idx: o.morphTargetDictionary }); if (o.name === 'Head') head = o; if (o.name === 'Neck') neck = o; if (o.isMesh) o.frustumCulled = false; });
      // skinned meshes share the source skeleton when cloned this way, so rebuild it for this copy
      model.updateMatrixWorld(true); const hp = new THREE.Vector3(); (head ?? model).getWorldPosition(hp);
      cam.position.set(hp.x, hp.y + 0.1, hp.z + 1.2); cam.lookAt(hp.x, hp.y + 0.07, hp.z); if (head) { base.hy = head.rotation.y; base.hx = head.rotation.x; }
    }).catch(() => { if (!dead) onFail?.(); });
    const set = (name: string, v: number, k = 0.35) => { cur[name] = (cur[name] ?? 0) + (v - (cur[name] ?? 0)) * k; for (const m of morphs) { const i = m.idx[name]; if (i !== undefined && m.mesh.morphTargetInfluences) m.mesh.morphTargetInfluences[i] = cur[name]; } };
    let t0 = performance.now(), last = 0; const frame = (now: number) => {
      raf = requestAnimationFrame(frame); if (now - last < 33 || document.hidden) return; last = now; const { gaze: g, state: st, viseme: vz } = live.current; const t = (now - t0) / 1000;
      const x = g.x, y = g.y, blink = 1 - g.lid;   // blink 0..1
      // screen-right is the avatar's own left: left eye looks out, right eye looks in
      const gx = Math.max(0, x) * 0.85, gxn = Math.max(0, -x) * 0.85, up = Math.max(0, -y) * 0.6, down = Math.max(0, y) * 0.6;
      set('eyeLookOutLeft', gx); set('eyeLookInRight', gx); set('eyeLookInLeft', gxn); set('eyeLookOutRight', gxn); set('eyeLookUpLeft', up); set('eyeLookUpRight', up); set('eyeLookDownLeft', down); set('eyeLookDownRight', down);
      const rest = st === 'resting' ? 0.9 : 0; const b = Math.max(blink, rest); set('eyeBlinkLeft', b, 0.8); set('eyeBlinkRight', b, 0.8);
      const happy = st === 'happy' || st === 'celebrating' ? 0.55 : st === 'idle' ? 0.12 : 0; set('mouthSmileLeft', happy); set('mouthSmileRight', happy); set('browInnerUp', st === 'thinking' ? 0.5 : 0.08); set('eyeWideLeft', st === 'listening' ? 0.25 : 0); set('eyeWideRight', st === 'listening' ? 0.25 : 0);
      const tv = st === 'speaking' ? VIS[vz ?? 'open'] ?? VIS.open : {}; for (const n of ['jawOpen', 'viseme_aa', 'viseme_E', 'viseme_O', 'viseme_PP', 'mouthFunnel', 'mouthClose']) set(n, tv[n] ?? 0, 0.45);
      if (!tv.mouthSmileLeft && st === 'speaking') { set('mouthSmileLeft', 0.1); set('mouthSmileRight', 0.1); }
      if (head) { head.rotation.y = base.hy - x * 0.22 + Math.sin(t * 0.6) * 0.02; head.rotation.x = base.hx + y * 0.1 + Math.sin(t * 0.8) * 0.012; (head.rotation as any).z = Math.sin(t * 0.5) * 0.015; }
      if (neck) neck.rotation.y = -x * 0.08;
      renderer!.render(scene, cam);
    };
    raf = requestAnimationFrame(frame);
    // render one frame even when motion is still, so the picture appears
    return () => { dead = true; cancelAnimationFrame(raf); renderer?.dispose(); cv.remove(); };
  }, [url, size]);   // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={host} style={{ width: size, height: size, borderRadius: '50%', overflow: 'hidden', background: 'radial-gradient(circle at 50% 35%, #fff7f1, #e9e4ff)' }} data-testid="avatar3d" />;
}
export default Avatar3D;
