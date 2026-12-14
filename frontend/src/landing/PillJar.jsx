import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

const COLORS = [0xffb08a, 0x7fd6c2, 0xf6d365, 0xc7b2ff, 0xf4f0ea];

function Fallback() {
  return (
    <svg viewBox="0 0 200 260" className="dd-jar" role="img" aria-label="Medicine jar filled with tablets">
      <rect x="55" y="15" width="90" height="28" rx="8" fill="#e9dfd3" />
      <rect x="35" y="45" width="130" height="200" rx="34" fill="#ffffff14" stroke="#ffffff66" />
      {Array.from({ length: 30 }, (_, i) => (
        <ellipse key={i} cx={56 + (i % 6) * 18} cy={228 - Math.floor(i / 6) * 17} rx="10" ry="7"
          fill={["#ffb08a", "#7fd6c2", "#f6d365", "#c7b2ff"][i % 4]} />
      ))}
    </svg>
  );
}

export default function PillJar() {
  const host = useRef(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = host.current;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = env.texture;
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    const key = new THREE.DirectionalLight(0xffffff, 2);
    key.position.set(3, 5, 4);
    scene.add(key);

    const profile = [[0, -2], [1.25, -2], [1.42, -1.82], [1.42, 1.25], [1.3, 1.5], [1, 1.7], [1, 2.05], [1.08, 2.1]]
      .map(([x, y]) => new THREE.Vector2(x, y));
    const glassShape = new THREE.LatheGeometry(profile, 96);
    const glass = new THREE.Mesh(glassShape, new THREE.MeshPhysicalMaterial({
      transparent: true, opacity: 0.12, roughness: 0.02, clearcoat: 1, ior: 1.5,
      envMapIntensity: 2.5, side: THREE.DoubleSide, depthWrite: false,
    }));
    // Fresnel shell: edges catch light and the centre stays clear, like real glass.
    const rim = new THREE.Mesh(glassShape, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec3 n; varying vec3 v;
        void main() { vec4 m = modelViewMatrix * vec4(position, 1.0);
        n = normalize(normalMatrix * normal); v = -m.xyz; gl_Position = projectionMatrix * m; }`,
      fragmentShader: `varying vec3 n; varying vec3 v;
        void main() { float f = pow(1.0 - abs(dot(normalize(n), normalize(v))), 2.5);
        gl_FragColor = vec4(0.7, 0.95, 1.0, f * 0.65); }`,
    }));
    scene.add(glass, rim);
    const edge = new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.45, roughness: 0.05, clearcoat: 1, envMapIntensity: 3 });
    for (const [radius, y] of [[1.08, 2.1], [1.02, 1.8], [1.27, -1.98]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.045, 12, 96), edge);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = y;
      scene.add(ring);
    }

    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext("2d");
    const fade = ctx.createRadialGradient(64, 64, 10, 64, 64, 64);
    fade.addColorStop(0, "rgba(0,0,0,.6)");
    fade.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 128, 128);
    const blur = new THREE.CanvasTexture(canvas);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6),
      new THREE.MeshBasicMaterial({ map: blur, transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -2.07;
    scene.add(shadow);

    // Two-tone gelatin capsules: one coloured half, one ivory half.
    const capsule = new THREE.CapsuleGeometry(0.15, 0.28, 10, 24);
    const pos = capsule.attributes.position;
    const tint = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) tint.set(pos.getY(i) > 0 ? [1, 1, 1] : [0.85, 0.82, 0.76], i * 3);
    capsule.setAttribute("color", new THREE.BufferAttribute(tint, 3));
    // Bevelled, slightly domed tablets with a score line.
    const tablet = new THREE.LatheGeometry(
      [[0, -0.09], [0.15, -0.08], [0.22, -0.05], [0.235, 0], [0.22, 0.05], [0.15, 0.08], [0, 0.09]]
        .map(([x, y]) => new THREE.Vector2(x, y)), 40);
    const score = new THREE.BoxGeometry(0.32, 0.008, 0.022);
    const groove = new THREE.MeshStandardMaterial({ color: 0x8d857c, roughness: 0.8 });
    const gel = COLORS.map((color) => new THREE.MeshPhysicalMaterial({ color, vertexColors: true, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.1 }));
    const chalk = COLORS.map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.6 }));

    // Each pill has a fixed resting slot, so the pile never jitters or overlaps badly.
    const pills = Array.from({ length: 96 }, (_, i) => {
      const layer = Math.floor(i / 12);
      const slot = i % 12;
      const radius = slot < 8 ? 1.05 : 0.45;
      const angle = (slot < 8 ? slot / 8 : (slot - 8) / 4) * Math.PI * 2 + layer * 0.4;
      const isCapsule = i % 3 !== 0;
      const mesh = new THREE.Mesh(isCapsule ? capsule : tablet, (isCapsule ? gel : chalk)[i % COLORS.length]);
      if (!isCapsule) {
        const line = new THREE.Mesh(score, groove);
        line.position.y = 0.088;
        mesh.add(line);
      }
      const end = new THREE.Vector3(Math.cos(angle) * radius, -1.8 + layer * 0.29, Math.sin(angle) * radius);
      const rest = new THREE.Euler(isCapsule ? Math.PI / 2 : (Math.random() - 0.5) * 0.5, 0, Math.random() * Math.PI);
      mesh.visible = false;
      scene.add(mesh);
      return { mesh, end, rest, delay: i * 0.09, y: 3.4, v: 0, done: false };
    });

    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still) pills.forEach((p) => {
      p.mesh.visible = true;
      p.mesh.position.copy(p.end);
      p.mesh.rotation.copy(p.rest);
    });

    const render = () => {
      const scroll = Math.min(scrollY / innerHeight, 1);
      camera.position.set(scroll * 2, 0.9 + scroll * 2, 11.5);
      camera.lookAt(0, 0.1, 0);
      renderer.render(scene, camera);
    };

    let frame = 0, last = 0, time = 0;
    const tick = (now) => {
      const dt = Math.min((now - last) / 1000 || 0, 0.033);
      last = now;
      time += dt;
      for (const p of pills) {
        if (p.done || time < p.delay) continue;
        p.mesh.visible = true;
        p.v -= 12 * dt;
        p.y += p.v * dt;
        if (p.y <= p.end.y) {
          p.y = p.end.y;
          p.v = -p.v * 0.25;
          if (p.v < 0.5) p.done = true;
        }
        // Fall through the narrow neck first, then spread out to the slot.
        const spread = THREE.MathUtils.clamp((1.4 - p.y) / 1.2, 0, 1);
        p.mesh.position.set(p.end.x * spread, p.y, p.end.z * spread);
        if (p.done) p.mesh.rotation.copy(p.rest);
        else p.mesh.rotation.set(time * 3 + p.delay, 0, time * 2);
      }
      render();
      frame = requestAnimationFrame(tick);
    };

    const resize = new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = el;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      render();
    });
    resize.observe(el);

    const visible = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      last = 0;
      if (entry.isIntersecting && !still) frame = requestAnimationFrame(tick);
    });
    visible.observe(el);

    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      visible.disconnect();
      scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
      [capsule, tablet, score].forEach((g) => g.dispose());
      [...gel, ...chalk, groove].forEach((m) => m.dispose());
      blur.dispose();
      env.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return failed ? <Fallback /> : <div ref={host} className="dd-jar" role="img" aria-label="Glass jar filled with medicine" />;
}
