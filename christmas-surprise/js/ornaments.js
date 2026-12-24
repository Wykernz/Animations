/**
 * ornaments.js
 * Responsibility: Fine-grained SVG stroke drawing (Anime.js v4)
 * for hero ribbon accent, holly-ribbon divider, and surprise card corners.
 */

export function createOrnamentAnimator({ reducedMotion = false } = {}) {
  let animeModule = null;
  let activeAnimations = [];
  let hasDrawn = false;

  async function init() {
    if (reducedMotion) return;
    try {
      animeModule = await import("animejs");
    } catch {
      animeModule = null;
    }
  }

  function drawAll() {
    if (reducedMotion || hasDrawn || !animeModule) return;
    const paths = document.querySelectorAll(".filigree-path");
    if (!paths.length) return;
    hasDrawn = true;

    try {
      const { animate, svg, stagger } = animeModule;
      const drawables = svg.createDrawable(paths);
      const anim = animate(drawables, {
        draw: ["0 0", "0 1"],
        ease: "inOutQuad",
        duration: 1350,
        delay: stagger(90),
      });
      if (anim) activeAnimations.push(anim);
    } catch {
      // Leave SVG strokes visible at full opacity if Anime.js API differs.
    }
  }

  function pauseAll() {
    activeAnimations.forEach((a) => {
      if (a && typeof a.pause === "function") a.pause();
    });
  }

  function playAll() {
    activeAnimations.forEach((a) => {
      if (a && typeof a.play === "function") a.play();
    });
  }

  return { init, drawAll, pauseAll, playAll };
}
