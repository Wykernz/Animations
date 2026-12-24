/**
 * particles.js
 * Responsibility: Silky, multi-depth falling snowfall (tsParticles v4 slim)
 * with a delta-time smoothed 2D bokeh snow fallback if offline, plus a
 * lightweight canvas golden sparkle burst for gift reveals and Ampao CTA.
 */

export function createParticleSystem({ isMobile = false, reducedMotion = false } = {}) {
  let snowContainer = null;
  let burstCanvas = null;
  let burstCtx = null;
  let burstParticles = [];
  let burstRaf = null;

  // Fallback smooth 2D bokeh snow state (used only if tsParticles CDN is unavailable)
  let fallbackCanvas = null;
  let fallbackCtx = null;
  let fallbackFlakes = [];
  let fallbackRaf = null;
  let fallbackLastTime = 0;

  let isPaused = false;
  let resizeTimer = null;

  const resizeBurstCanvas = () => {
    if (!burstCanvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);
    burstCanvas.width = Math.floor(window.innerWidth * dpr);
    burstCanvas.height = Math.floor(window.innerHeight * dpr);
    burstCanvas.style.width = `${window.innerWidth}px`;
    burstCanvas.style.height = `${window.innerHeight}px`;
    if (burstCtx) {
      burstCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  };

  const resizeFallbackCanvas = () => {
    if (!fallbackCanvas || !fallbackCtx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);
    fallbackCanvas.width = Math.floor(window.innerWidth * dpr);
    fallbackCanvas.height = Math.floor(window.innerHeight * dpr);
    fallbackCanvas.style.width = `${window.innerWidth}px`;
    fallbackCanvas.style.height = `${window.innerHeight}px`;
    fallbackCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  function seedFallbackFlakes() {
    const count = isMobile ? 48 : 110;
    const w = window.innerWidth;
    const h = window.innerHeight;
    fallbackFlakes = Array.from({ length: count }, (_, i) => {
      const depth = (i % 3) / 2; // 0 (far), 0.5 (mid), 1 (near)
      const jitter = Math.random() * 0.25;
      const layer = Math.min(1, depth + jitter);
      return {
        x: Math.random() * w,
        y: Math.random() * h,
        r: 1.2 + layer * (isMobile ? 2.6 : 3.6),
        vy: 18 + layer * 42,
        swayAmp: 12 + layer * 22,
        swayFreq: 0.45 + Math.random() * 0.55,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.25 + layer * 0.58,
        tint: i % 9 === 0 ? "239, 224, 190" : i % 3 === 0 ? "251, 246, 236" : "255, 255, 255",
      };
    });
  }

  function stepFallback(now) {
    if (!fallbackCtx || !fallbackCanvas || isPaused) {
      fallbackRaf = null;
      return;
    }
    const dt = Math.min((now - fallbackLastTime) / 1000, 0.05);
    fallbackLastTime = now;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const t = now * 0.001;

    fallbackCtx.clearRect(0, 0, w, h);

    for (let i = 0; i < fallbackFlakes.length; i++) {
      const f = fallbackFlakes[i];
      f.y += f.vy * dt;
      const xDraw = f.x + Math.sin(t * f.swayFreq + f.phase) * f.swayAmp;

      if (f.y > h + 12) {
        f.y = -12;
        f.x = Math.random() * w;
      }

      const grad = fallbackCtx.createRadialGradient(xDraw, f.y, 0, xDraw, f.y, f.r * 1.45);
      grad.addColorStop(0, `rgba(${f.tint}, ${f.alpha})`);
      grad.addColorStop(0.55, `rgba(${f.tint}, ${f.alpha * 0.45})`);
      grad.addColorStop(1, `rgba(${f.tint}, 0)`);

      fallbackCtx.fillStyle = grad;
      fallbackCtx.beginPath();
      fallbackCtx.arc(xDraw, f.y, f.r * 1.45, 0, Math.PI * 2);
      fallbackCtx.fill();
    }

    fallbackRaf = requestAnimationFrame(stepFallback);
  }

  function startFallbackSnow() {
    const host = document.getElementById("snow-canvas");
    if (!host || fallbackCanvas) return;
    fallbackCanvas = document.createElement("canvas");
    fallbackCanvas.setAttribute("aria-hidden", "true");
    fallbackCanvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;";
    host.appendChild(fallbackCanvas);
    fallbackCtx = fallbackCanvas.getContext("2d");
    resizeFallbackCanvas();
    seedFallbackFlakes();
    fallbackLastTime = performance.now();
    fallbackRaf = requestAnimationFrame(stepFallback);
  }

  async function initSnow() {
    burstCanvas = document.getElementById("sparkle-burst-layer");
    if (burstCanvas) {
      burstCtx = burstCanvas.getContext("2d");
      resizeBurstCanvas();
      window.addEventListener("resize", handleResize, { passive: true });
    }

    if (reducedMotion) return;

    if (typeof window.tsParticles === "undefined" || typeof window.loadSlim !== "function") {
      startFallbackSnow();
      return;
    }

    try {
      await window.loadSlim(window.tsParticles);
      snowContainer = await window.tsParticles.load({
        id: "snow-canvas",
        options: {
          fullScreen: { enable: false },
          detectRetina: true,
          fpsLimit: isMobile ? 45 : 60,
          background: { color: "transparent" },
          particles: {
            number: {
              value: isMobile ? 48 : 115,
              density: { enable: true, width: 1200, height: 800 },
            },
            color: {
              value: ["#FFFFFF", "#FFFFFF", "#FBF6EC", "#FBF6EC", "#F6EFE2", "#EFE0BE"],
            },
            shape: { type: "circle" },
            opacity: {
              value: { min: 0.25, max: 0.88 },
              animation: {
                enable: true,
                speed: 0.35,
                sync: false,
              },
            },
            size: {
              value: { min: 1.4, max: isMobile ? 4.2 : 5.6 },
            },
            zIndex: {
              value: { min: 0, max: 100 },
              opacityRate: 0.45,
              sizeRate: 1.35,
              velocityRate: 1.5,
            },
            move: {
              enable: true,
              direction: "bottom",
              speed: { min: 0.55, max: 1.85 },
              drift: 0.25,
              straight: false,
              random: true,
              outModes: { default: "out" },
            },
            wobble: {
              enable: true,
              distance: 12,
              speed: { angle: 1.4, move: 1.8 },
            },
          },
          interactivity: {
            events: {
              onHover: { enable: false },
              onClick: { enable: false },
              resize: { enable: true },
            },
          },
        },
      });
    } catch {
      startFallbackSnow();
    }
  }

  function handleResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      resizeBurstCanvas();
      resizeFallbackCanvas();
    }, 150);
  }

  function stepBurst() {
    if (!burstCtx || !burstCanvas || isPaused) {
      burstRaf = null;
      return;
    }

    burstCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    const alive = [];
    for (const p of burstParticles) {
      p.life -= p.decay;
      if (p.life <= 0) continue;
      p.vy += p.gravity;
      p.x += p.vx;
      p.y += p.vy;
      p.rotation += p.spin;

      burstCtx.save();
      burstCtx.globalAlpha = Math.max(0, p.life);
      burstCtx.translate(p.x, p.y);
      burstCtx.rotate(p.rotation);
      burstCtx.fillStyle = p.color;

      // Delicate 4-point star sparkle
      const r = p.size;
      burstCtx.beginPath();
      for (let i = 0; i < 4; i++) {
        const angle = (i * Math.PI) / 2;
        const inner = angle + Math.PI / 4;
        if (i === 0) burstCtx.moveTo(Math.cos(angle) * r, Math.sin(angle) * r);
        else burstCtx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
        burstCtx.lineTo(Math.cos(inner) * r * 0.34, Math.sin(inner) * r * 0.34);
      }
      burstCtx.closePath();
      burstCtx.fill();
      burstCtx.restore();
      alive.push(p);
    }

    burstParticles = alive;
    if (burstParticles.length > 0) {
      burstRaf = requestAnimationFrame(stepBurst);
    } else {
      burstCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      burstRaf = null;
    }
  }

  function burstAtElement(el, count = 28) {
    if (reducedMotion || !el || !burstCtx) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const palette = ["#EFE0BE", "#D4B475", "#FBF6EC", "#FFFFFF", "#F0C878"];
    const total = isMobile ? Math.round(count * 0.7) : count;

    for (let i = 0; i < total; i++) {
      const angle = (Math.PI * 2 * i) / total + (Math.random() - 0.5) * 0.45;
      const speed = 2.2 + Math.random() * 4.8;
      burstParticles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.6,
        gravity: 0.09,
        size: 3.5 + Math.random() * 5.2,
        color: palette[i % palette.length],
        life: 1,
        decay: 0.015 + Math.random() * 0.014,
        rotation: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 0.14,
      });
    }

    if (!burstRaf && !isPaused) {
      burstRaf = requestAnimationFrame(stepBurst);
    }
  }

  function pause() {
    isPaused = true;
    if (snowContainer && typeof snowContainer.pause === "function") {
      snowContainer.pause();
    }
    if (fallbackRaf) {
      cancelAnimationFrame(fallbackRaf);
      fallbackRaf = null;
    }
    if (burstRaf) {
      cancelAnimationFrame(burstRaf);
      burstRaf = null;
    }
  }

  function play() {
    isPaused = false;
    if (!reducedMotion && snowContainer && typeof snowContainer.play === "function") {
      snowContainer.play();
    }
    if (!reducedMotion && fallbackCanvas && !fallbackRaf) {
      fallbackLastTime = performance.now();
      fallbackRaf = requestAnimationFrame(stepFallback);
    }
    if (burstParticles.length > 0 && !burstRaf) {
      burstRaf = requestAnimationFrame(stepBurst);
    }
  }

  function destroy() {
    window.removeEventListener("resize", handleResize);
    clearTimeout(resizeTimer);
    if (fallbackRaf) {
      cancelAnimationFrame(fallbackRaf);
      fallbackRaf = null;
    }
    if (burstRaf) {
      cancelAnimationFrame(burstRaf);
      burstRaf = null;
    }
    if (snowContainer && typeof snowContainer.destroy === "function") {
      snowContainer.destroy();
      snowContainer = null;
    }
    if (fallbackCanvas && fallbackCanvas.parentNode) {
      fallbackCanvas.parentNode.removeChild(fallbackCanvas);
      fallbackCanvas = null;
      fallbackCtx = null;
    }
  }

  return { init: initSnow, burstAtElement, pause, play, destroy };
}
