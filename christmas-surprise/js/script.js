/**
 * script.js — Master Orchestrator (GSAP)
 * Single source of truth for the luxury Christmas surprise experience.
 */

const CANVA_LINK = "https://www.canva.com/d/66bMTJZTZui94w_";
const UNLOCK_PREVIEW = new URLSearchParams(window.location.search).get("unlock") === "1";

import { createParticleSystem } from "./particles.js";
import { createTree3D } from "./tree3d.js";
import { createOrnamentAnimator } from "./ornaments.js";
import { createLottieAccents } from "./lottie-accents.js";
import { createAudioPlayer } from "./audio-player.js";

const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
const isMobile = window.innerWidth < 768 || window.matchMedia("(pointer: coarse)").matches;
const reducedMotion = reducedMotionQuery.matches;

const particles = createParticleSystem({ isMobile, reducedMotion });
const tree3D = createTree3D({ isMobile, reducedMotion });
const ornaments = createOrnamentAnimator({ reducedMotion });
const lottieAccents = createLottieAccents({ reducedMotion });
const audioPlayer = createAudioPlayer();

let countdownTimer = null;
let experienceEntered = false;
let currentUnlockStatus = { unlocked: false, days: 0, hours: 0, mins: 0, secs: 0, targetYear: 2026 };
let ampaoOpened = false;

/* --------------------------------------------------------------------------
   1. Countdown & 12:00 AM Christmas Midnight Unlock Logic
   -------------------------------------------------------------------------- */
function getUnlockStatus(now = new Date()) {
  if (UNLOCK_PREVIEW) {
    return { unlocked: true, preview: true, days: 0, hours: 0, mins: 0, secs: 0, targetYear: now.getFullYear() };
  }

  const year = now.getFullYear();
  const month = now.getMonth(); // 11 = December
  const date = now.getDate();

  // Unlocked at 12:00 AM Midnight on Dec 25 and stays unlocked through Dec 31
  if (month === 11 && date >= 25) {
    return { unlocked: true, preview: false, days: 0, hours: 0, mins: 0, secs: 0, targetYear: year };
  }

  const target = new Date(year, 11, 25, 0, 0, 0);
  const diff = Math.max(0, target.getTime() - now.getTime());

  return {
    unlocked: false,
    preview: false,
    days: Math.floor(diff / (1000 * 60 * 60 * 24)),
    hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
    mins: Math.floor((diff / (1000 * 60)) % 60),
    secs: Math.floor((diff / 1000) % 60),
    targetYear: year,
  };
}

function syncAmpaoLockUI(status) {
  const ampaoBtn = document.getElementById("ampao-btn");
  const actionLabel = document.getElementById("ampao-action-label");
  const inlineCountdown = document.getElementById("ampao-countdown-inline");
  if (!ampaoBtn) return;

  const pad = (n) => String(n).padStart(2, "0");

  if (status.unlocked) {
    ampaoBtn.classList.remove("is-locked");
    ampaoBtn.classList.add("is-unlocked");
    if (actionLabel) {
      actionLabel.textContent = "Open Your Christmas Surprise 🎁";
    }
    if (inlineCountdown) {
      inlineCountdown.textContent = status.preview
        ? "Preview unlocked"
        : "Ready to open";
    }
  } else {
    ampaoBtn.classList.add("is-locked");
    ampaoBtn.classList.remove("is-unlocked");
    if (actionLabel) {
      actionLabel.textContent = "Sealed until 12:00 AM";
    }
    if (inlineCountdown) {
      const parts = [];
      if (status.days > 0) parts.push(`${status.days}d`);
      parts.push(`${pad(status.hours)}h ${pad(status.mins)}m ${pad(status.secs)}s`);
      inlineCountdown.textContent = parts.join(" ");
    }
  }
}

function updateCountdown() {
  const labelEl = document.getElementById("countdown-label");
  const gridEl = document.getElementById("countdown-grid");
  const holidayMsgEl = document.getElementById("countdown-holiday-msg");
  const daysEl = document.getElementById("cd-days");
  const hoursEl = document.getElementById("cd-hours");
  const minsEl = document.getElementById("cd-mins");
  const secsEl = document.getElementById("cd-secs");

  const now = new Date();
  const status = getUnlockStatus(now);
  currentUnlockStatus = status;

  if (labelEl && gridEl && holidayMsgEl) {
    if (status.unlocked) {
      labelEl.textContent = status.preview ? "Preview" : "December 25";
      gridEl.hidden = true;
      holidayMsgEl.textContent = "Merry Christmas!";
      holidayMsgEl.hidden = false;
    } else {
      labelEl.textContent = "Unlocks at Midnight";
      gridEl.hidden = false;
      holidayMsgEl.hidden = true;

      const pad = (n) => String(n).padStart(2, "0");
      if (daysEl) daysEl.textContent = pad(status.days);
      if (hoursEl) hoursEl.textContent = pad(status.hours);
      if (minsEl) minsEl.textContent = pad(status.mins);
      if (secsEl) secsEl.textContent = pad(status.secs);
    }
  }

  syncAmpaoLockUI(status);
}

/* --------------------------------------------------------------------------
   2. Opening Gate & Master GSAP Entrance Timeline
   -------------------------------------------------------------------------- */
function openExperience() {
  if (experienceEntered) return;
  experienceEntered = true;

  const gate = document.getElementById("opening-gate");
  const openBtn = document.getElementById("open-experience-btn");
  const hasGsap = typeof window.gsap !== "undefined";

  // Safe audio start on direct user gesture
  audioPlayer.startOnInteraction();
  if (openBtn) particles.burstAtElement(openBtn, 26);

  document.body.classList.remove("gate-active");

  if (!hasGsap || reducedMotion) {
    if (gate) gate.classList.add("is-hidden");
    ornaments.drawAll();
    return;
  }

  const gsap = window.gsap;
  const master = gsap.timeline({
    defaults: { ease: "power3.out" },
    onComplete: () => {
      if (gate) gate.classList.add("is-hidden");
    },
  });

  master
    .to(".gate-frame", { y: -18, opacity: 0, scale: 0.97, duration: 0.55 })
    .to(gate, { opacity: 0, duration: 0.45 }, "-=0.3")
    .fromTo(
      ".hero-reveal",
      { y: 24, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.85, stagger: 0.09, clearProps: "transform" },
      "-=0.22"
    )
    .call(() => ornaments.drawAll(), null, "-=0.55");
}

function replayEntrance() {
  experienceEntered = false;
  const gate = document.getElementById("opening-gate");
  window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
  if (gate) {
    gate.classList.remove("is-hidden");
    if (typeof window.gsap !== "undefined" && !reducedMotion) {
      window.gsap.set(gate, { opacity: 1 });
      window.gsap.set(".gate-frame", { opacity: 1, y: 0, scale: 1 });
      window.gsap.fromTo(gate, { opacity: 0 }, { opacity: 1, duration: 0.45 });
    }
  }
  document.body.classList.add("gate-active");
}

/* --------------------------------------------------------------------------
   3. Scroll Reveals (GSAP ScrollTrigger)
   -------------------------------------------------------------------------- */
function setupScrollReveals() {
  if (reducedMotion || typeof window.gsap === "undefined") return;
  const gsap = window.gsap;
  if (typeof window.ScrollTrigger !== "undefined") {
    gsap.registerPlugin(window.ScrollTrigger);
  }

  gsap.from(".surprise-card", {
    y: 30,
    opacity: 0,
    duration: 0.88,
    ease: "power2.out",
    clearProps: "transform",
    scrollTrigger: {
      trigger: "#surprise",
      start: "top 82%",
      once: true,
    },
  });
}

/* --------------------------------------------------------------------------
   4. Single Midnight-Locked Ampao & Canva Redirect Experience
   -------------------------------------------------------------------------- */
function setupAmpaoExperience() {
  const ampaoBtn = document.getElementById("ampao-btn");
  const banner = document.getElementById("canva-status-banner");
  const statusText = document.getElementById("canva-status-text");
  const fallbackLink = document.getElementById("canva-fallback-link");

  if (!ampaoBtn) return;

  ampaoBtn.addEventListener("click", () => {
    const status = getUnlockStatus(new Date());
    currentUnlockStatus = status;
    syncAmpaoLockUI(status);

    const envelope = ampaoBtn.querySelector(".ampao-envelope");
    const seal = ampaoBtn.querySelector(".ampao-seal");
    const flap = ampaoBtn.querySelector(".ampao-flap");
    const letter = ampaoBtn.querySelector(".ampao-letter-card");
    const hasGsap = typeof window.gsap !== "undefined";

    // Strictly stay sealed before 12:00 AM Midnight on Christmas Day
    if (!status.unlocked) {
      if (fallbackLink) {
        fallbackLink.hidden = true;
        fallbackLink.setAttribute("href", "#");
      }
      if (banner && statusText) {
        statusText.textContent = "Unlocks at 12:00 AM Midnight.";
        banner.hidden = false;
      }
      if (hasGsap && !reducedMotion && envelope) {
        window.gsap.fromTo(
          envelope,
          { x: 0 },
          {
            keyframes: [
              { x: -7, duration: 0.06 },
              { x: 7, duration: 0.07 },
              { x: -5, duration: 0.06 },
              { x: 5, duration: 0.06 },
              { x: -2, duration: 0.05 },
              { x: 0, duration: 0.06 },
            ],
            ease: "power1.inOut",
          }
        );
        if (seal) {
          window.gsap.fromTo(
            seal,
            { scale: 1 },
            { scale: 1.12, duration: 0.16, yoyo: true, repeat: 1, ease: "power2.out" }
          );
        }
      }
      return;
    }

    // Unlocked: unwrap the crimson Ampao & open the Canva keepsake
    ampaoOpened = true;
    ampaoBtn.classList.add("is-opened");
    ampaoBtn.setAttribute("aria-expanded", "true");
    syncAmpaoLockUI(status);

    particles.burstAtElement(ampaoBtn, 40);

    if (hasGsap && !reducedMotion) {
      const gsap = window.gsap;
      const tl = gsap.timeline();
      if (seal) {
        tl.to(seal, { scale: 0.65, opacity: 0, duration: 0.25, ease: "power2.in" });
      }
      if (flap) {
        tl.to(flap, { rotationX: -165, duration: 0.62, ease: "power2.inOut" }, "-=0.1");
      }
      if (letter) {
        tl.to(letter, { y: -48, opacity: 1, duration: 0.58, ease: "back.out(1.4)" }, "-=0.25");
      }
    }

    if (fallbackLink) {
      fallbackLink.href = CANVA_LINK;
      fallbackLink.hidden = false;
    }
    if (banner && statusText) {
      statusText.textContent = "Opening your surprise...";
      banner.hidden = false;
    }

    // Open synchronously inside the click gesture so popup blockers allow it
    const opened = window.open(CANVA_LINK, "_blank", "noopener,noreferrer");
    if (!opened && statusText) {
      statusText.textContent = "Tap below to open your surprise:";
    }
  });
}

/* --------------------------------------------------------------------------
   5. Desktop Mouse Parallax (GSAP quickTo + Three.js camera easing)
   -------------------------------------------------------------------------- */
function setupParallax() {
  if (isMobile || reducedMotion || typeof window.gsap === "undefined") return;
  const gsap = window.gsap;
  const items = Array.from(document.querySelectorAll("[data-parallax]")).map((el) => ({
    depth: parseFloat(el.getAttribute("data-parallax")) || 0.25,
    xTo: gsap.quickTo(el, "x", { duration: 0.65, ease: "power3.out" }),
    yTo: gsap.quickTo(el, "y", { duration: 0.65, ease: "power3.out" }),
  }));

  if (!items.length) return;

  window.addEventListener(
    "pointermove",
    (e) => {
      if (document.hidden) return;
      const nx = (e.clientX / window.innerWidth - 0.5) * 2;
      const ny = (e.clientY / window.innerHeight - 0.5) * 2;
      tree3D.setPointer(nx, ny);
      items.forEach((item) => {
        item.xTo(nx * item.depth * 14);
        item.yTo(ny * item.depth * 10);
      });
    },
    { passive: true }
  );
}

/* --------------------------------------------------------------------------
   6. Lifecycle: Tab Visibility Pausing & Memory Cleanup
   -------------------------------------------------------------------------- */
function setupLifecycle() {
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      particles.pause();
      tree3D.pause();
      lottieAccents.pauseAll();
      ornaments.pauseAll();
      if (typeof window.gsap !== "undefined") window.gsap.globalTimeline.pause();
    } else {
      if (typeof window.gsap !== "undefined") window.gsap.globalTimeline.resume();
      particles.play();
      tree3D.play();
      lottieAccents.playAll();
      ornaments.playAll();
    }
  });

  window.addEventListener("pagehide", () => {
    clearInterval(countdownTimer);
    tree3D.dispose();
    particles.destroy();
    lottieAccents.destroyAll();
    audioPlayer.destroy();
  });
}

/* --------------------------------------------------------------------------
   Boot
   -------------------------------------------------------------------------- */
async function boot() {
  updateCountdown();
  countdownTimer = setInterval(updateCountdown, 1000);

  audioPlayer.init();
  lottieAccents.init();
  setupAmpaoExperience();
  setupScrollReveals();
  setupParallax();
  setupLifecycle();

  const openBtn = document.getElementById("open-experience-btn");
  if (openBtn) openBtn.addEventListener("click", openExperience);

  await Promise.allSettled([
    particles.init(),
    tree3D.init(),
    ornaments.init(),
  ]);
}

boot();
