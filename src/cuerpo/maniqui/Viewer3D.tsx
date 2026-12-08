/** Lienzo three.js: escultura gris que se gira con el dedo; la fecha anterior, translúcida encima. */
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { FitView } from './fitClient';

function geometry(v: FitView): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(v.positions, 3));
  g.setIndex(new THREE.BufferAttribute(v.tris, 1));
  g.computeVertexNormals();
  return g;
}

export default function Viewer3D({ current, previous }: { current: FitView; previous?: FitView | null }) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<{ body: THREE.Mesh; ghost: THREE.Mesh; ghostDepth: THREE.Mesh } | null>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(renderer.domElement);

    const s = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
    camera.position.set(0.7, 1.15, 3.7);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.9, 0);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.minDistance = 1.6;
    controls.maxDistance = 6;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = Math.PI / 2 + 0.1;

    s.add(new THREE.HemisphereLight(0xffffff, 0xb8bdb0, 1.1));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(2.2, 3.5, 2.5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -1.2, right: 1.2, top: 2.3, bottom: -0.2 });
    key.shadow.bias = -0.0005;
    s.add(key);
    const rim = new THREE.DirectionalLight(0xcfe9e5, 1.4);
    rim.position.set(-2.5, 2.2, -2.5);
    s.add(rim);
    const fill = new THREE.DirectionalLight(0xffffff, 0.5);
    fill.position.set(-2, 1, 2.5);
    s.add(fill);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(1.2, 64), new THREE.ShadowMaterial({ opacity: 0.16 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    s.add(ground);

    const body = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: 0xd9d4cc, roughness: 0.62, metalness: 0 }));
    body.castShadow = true;
    s.add(body);
    // La fecha anterior va en su propia capa, encima del cuerpo: un velo translúcido de una sola capa
    // (primero su profundidad, luego su color), sin parpadeos donde las dos superficies coinciden.
    const ghostScene = new THREE.Scene();
    ghostScene.add(new THREE.HemisphereLight(0xffffff, 0xb8bdb0, 1.2));
    const gKey = new THREE.DirectionalLight(0xffffff, 1.6);
    gKey.position.set(2.2, 3.5, 2.5);
    ghostScene.add(gKey);
    const ghostDepth = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ colorWrite: false }));
    ghostDepth.renderOrder = 0;
    const ghost = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.6, transparent: true, opacity: 0.22, depthWrite: false, depthFunc: THREE.LessEqualDepth }));
    ghost.renderOrder = 1;
    ghostScene.add(ghostDepth, ghost);
    scene.current = { body, ghost, ghostDepth };
    renderer.autoClear = false;

    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();
    renderer.setAnimationLoop(() => {
      controls.update();
      renderer.clear();
      renderer.render(s, camera);
      if (ghost.visible) { renderer.clearDepth(); renderer.render(ghostScene, camera); }
    });

    return () => {
      renderer.setAnimationLoop(null);
      ro.disconnect();
      controls.dispose();
      body.geometry.dispose();
      ghost.geometry.dispose();
      renderer.dispose();
      el.removeChild(renderer.domElement);
      scene.current = null;
    };
  }, []);

  useEffect(() => {
    const sc = scene.current;
    if (!sc) return;
    sc.body.geometry.dispose();
    sc.body.geometry = geometry(current);
    sc.ghost.geometry.dispose();
    sc.ghost.geometry = previous ? geometry(previous) : new THREE.BufferGeometry();
    sc.ghostDepth.geometry = sc.ghost.geometry;
    sc.ghost.visible = !!previous;
  }, [current, previous]);

  return <div ref={host} className="mq-stage" aria-label="Maniquí 3D. Arrastra para girarlo." role="img" />;
}
