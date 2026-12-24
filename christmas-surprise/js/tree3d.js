/**
 * tree3d.js
 * Responsibility: Lightweight stylized 3D Christmas tree centerpiece (Three.js)
 * with glowing fairy lights, floating ornaments, star topper, gentle cursor easing,
 * mobile DPR cap, reduced-motion / WebGL SVG fallback, and clean resource disposal.
 */

export function createTree3D({ isMobile = false, reducedMotion = false } = {}) {
  const wrap = document.getElementById("tree-3d-wrap");
  const canvas = document.getElementById("tree-3d-canvas");

  if (!wrap || !canvas) {
    return { init: async () => {}, setPointer() {}, pause() {}, play() {}, dispose() {} };
  }

  let renderer = null;
  let scene = null;
  let camera = null;
  let treeGroup = null;
  let starMesh = null;
  let fairyLights = [];
  let dustPoints = null;
  let rafId = null;
  let isPaused = false;
  let isDisposed = false;
  let pointerX = 0;
  let pointerY = 0;
  let currentRotY = 0;
  let currentCamX = 0;
  let currentCamY = 2.05;
  let elapsed = 0;
  let lastTime = 0;
  let resizeTimer = null;

  const disposableGeoms = [];
  const disposableMats = [];

  const activateFallback = () => {
    wrap.classList.add("use-fallback");
  };

  async function init() {
    if (reducedMotion) {
      activateFallback();
      return;
    }

    let THREE;
    try {
      THREE = await import("three");
    } catch {
      activateFallback();
      return;
    }

    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: !isMobile,
        powerPreference: "high-performance",
      });
    } catch {
      activateFallback();
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);
    renderer.setPixelRatio(dpr);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;

    scene = new THREE.Scene();

    const width = Math.max(wrap.clientWidth, 240);
    const height = Math.max(wrap.clientHeight, 300);
    renderer.setSize(width, height, false);

    camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 40);
    camera.position.set(0, 2.05, 6.2);
    camera.lookAt(0, 1.85, 0);

    // Warm candlelight illumination
    const ambient = new THREE.AmbientLight(0xf6ecd8, 0.55);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffe7be, 1.45);
    keyLight.position.set(3.5, 5.2, 4.2);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xb8485a, 0.65);
    rimLight.position.set(-4.0, 2.5, -2.5);
    scene.add(rimLight);

    const starLight = new THREE.PointLight(0xffe4a1, 2.4, 8);
    starLight.position.set(0, 4.05, 0.4);
    scene.add(starLight);

    treeGroup = new THREE.Group();
    scene.add(treeGroup);

    const segments = isMobile ? 7 : 9;

    // Sculpted walnut trunk
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.24, 0.72, 12);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3021, roughness: 0.85 });
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 0.36;
    treeGroup.add(trunk);
    disposableGeoms.push(trunkGeo);
    disposableMats.push(trunkMat);

    // Champagne-gold velvet plinth ring
    const baseGeo = new THREE.CylinderGeometry(0.95, 1.05, 0.14, 24);
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x6c1622, roughness: 0.55, metalness: 0.15 });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = 0.06;
    treeGroup.add(base);
    disposableGeoms.push(baseGeo);
    disposableMats.push(baseMat);

    const rimGeo = new THREE.TorusGeometry(0.98, 0.025, 10, 40);
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xd4b475, metalness: 0.85, roughness: 0.25 });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.13;
    treeGroup.add(rim);
    disposableGeoms.push(rimGeo);
    disposableMats.push(rimMat);

    // Five layered pine tiers
    const tiers = [
      { y: 1.08, r: 1.38, h: 1.15, color: 0x0f3222 },
      { y: 1.66, r: 1.14, h: 1.08, color: 0x133c29 },
      { y: 2.22, r: 0.90, h: 0.98, color: 0x174731 },
      { y: 2.74, r: 0.68, h: 0.88, color: 0x1c543a },
      { y: 3.22, r: 0.45, h: 0.78, color: 0x226143 },
    ];

    tiers.forEach((tier, idx) => {
      const geo = new THREE.ConeGeometry(tier.r, tier.h, segments);
      const mat = new THREE.MeshStandardMaterial({
        color: tier.color,
        roughness: 0.76,
        metalness: 0.06,
        flatShading: true,
      });
      const cone = new THREE.Mesh(geo, mat);
      cone.position.y = tier.y;
      cone.rotation.y = idx * 0.45;
      treeGroup.add(cone);
      disposableGeoms.push(geo);
      disposableMats.push(mat);
    });

    // Spiral glowing fairy lights
    const lightCount = isMobile ? 30 : 48;
    const bulbGeo = new THREE.SphereGeometry(0.036, 8, 8);
    disposableGeoms.push(bulbGeo);
    const bulbColors = [0xfff0c4, 0xffd782, 0xfbeed5, 0xf6c2b4];

    for (let i = 0; i < lightCount; i++) {
      const t = i / (lightCount - 1);
      const y = 0.68 + t * 2.86;
      const radius = (1 - t * 0.82) * 1.24 + 0.05;
      const angle = t * Math.PI * 10.5;
      const color = bulbColors[i % bulbColors.length];
      const mat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 1.5,
        roughness: 0.2,
      });
      const bulb = new THREE.Mesh(bulbGeo, mat);
      bulb.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      bulb.userData = { phase: i * 0.65, baseIntensity: 1.15 + (i % 3) * 0.35 };
      treeGroup.add(bulb);
      fairyLights.push(bulb);
      disposableMats.push(mat);
    }

    // Glossy burgundy & champagne-gold ornaments
    const ornGeo = new THREE.SphereGeometry(0.078, 14, 14);
    const burgMat = new THREE.MeshStandardMaterial({ color: 0x8b1e2b, metalness: 0.55, roughness: 0.22 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xd9bc82, metalness: 0.85, roughness: 0.2 });
    disposableGeoms.push(ornGeo);
    disposableMats.push(burgMat, goldMat);

    const ornCount = isMobile ? 12 : 18;
    for (let i = 0; i < ornCount; i++) {
      const t = (i + 0.35) / ornCount;
      const y = 0.78 + t * 2.45;
      const r = (1 - t * 0.8) * 1.18 + 0.08;
      const angle = i * 2.39996; // Golden angle distribution
      const mesh = new THREE.Mesh(ornGeo, i % 2 === 0 ? burgMat : goldMat);
      mesh.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
      mesh.scale.setScalar(0.85 + (i % 3) * 0.14);
      treeGroup.add(mesh);
    }

    // Radiant champagne-gold star topper
    const starGeo = new THREE.OctahedronGeometry(0.24, 0);
    const starMat = new THREE.MeshStandardMaterial({
      color: 0xf7e8c2,
      emissive: 0xe3ba63,
      emissiveIntensity: 1.25,
      metalness: 0.9,
      roughness: 0.15,
    });
    starMesh = new THREE.Mesh(starGeo, starMat);
    starMesh.position.set(0, 3.82, 0);
    starMesh.scale.set(1, 1.28, 0.55);
    treeGroup.add(starMesh);
    disposableGeoms.push(starGeo);
    disposableMats.push(starMat);

    // Subtle orbiting golden dust motes
    const moteCount = isMobile ? 28 : 54;
    const positions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 1.25 + Math.random() * 1.45;
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = 0.3 + Math.random() * 3.8;
      positions[i * 3 + 2] = Math.sin(angle) * radius;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const dustMat = new THREE.PointsMaterial({
      color: 0xefe0be,
      size: 0.045,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    dustPoints = new THREE.Points(dustGeo, dustMat);
    scene.add(dustPoints);
    disposableGeoms.push(dustGeo);
    disposableMats.push(dustMat);

    window.addEventListener("resize", handleResize, { passive: true });
    lastTime = performance.now();
    loop(lastTime);
  }

  function handleResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (!renderer || !camera || isDisposed) return;
      const width = Math.max(wrap.clientWidth, 240);
      const height = Math.max(wrap.clientHeight, 300);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    }, 150);
  }

  function loop(now) {
    if (isPaused || isDisposed || !renderer || !scene || !camera) {
      rafId = null;
      return;
    }

    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    elapsed += dt;

    // Gentle tree rotation + eased pointer offset
    currentRotY += dt * 0.16;
    treeGroup.rotation.y = currentRotY + pointerX * 0.28;

    currentCamX += (pointerX * 0.45 - currentCamX) * 0.04;
    currentCamY += (2.05 - pointerY * 0.22 - currentCamY) * 0.04;
    camera.position.x = currentCamX;
    camera.position.y = currentCamY;
    camera.lookAt(0, 1.85, 0);

    if (starMesh) {
      starMesh.rotation.y = elapsed * 0.75;
    }

    if (dustPoints) {
      dustPoints.rotation.y = -elapsed * 0.08;
      dustPoints.position.y = Math.sin(elapsed * 0.6) * 0.08;
    }

    // Breathing fairy lights
    for (let i = 0; i < fairyLights.length; i++) {
      const bulb = fairyLights[i];
      const pulse = 0.55 + 0.45 * Math.sin(elapsed * 2.1 + bulb.userData.phase);
      bulb.material.emissiveIntensity = bulb.userData.baseIntensity * (0.55 + pulse * 0.85);
    }

    renderer.render(scene, camera);
    rafId = requestAnimationFrame(loop);
  }

  function setPointer(nx, ny) {
    pointerX = Math.max(-1, Math.min(1, nx));
    pointerY = Math.max(-1, Math.min(1, ny));
  }

  function pause() {
    isPaused = true;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function play() {
    if (isDisposed || reducedMotion || !renderer) return;
    isPaused = false;
    lastTime = performance.now();
    if (!rafId) {
      rafId = requestAnimationFrame(loop);
    }
  }

  function dispose() {
    isDisposed = true;
    pause();
    window.removeEventListener("resize", handleResize);
    clearTimeout(resizeTimer);
    disposableGeoms.forEach((g) => g.dispose());
    disposableMats.forEach((m) => m.dispose());
    disposableGeoms.length = 0;
    disposableMats.length = 0;
    if (renderer) {
      renderer.dispose();
      renderer = null;
    }
    scene = null;
    camera = null;
  }

  return { init, setPointer, pause, play, dispose };
}
