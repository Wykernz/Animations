/**
 * lottie-accents.js
 * Responsibility: Crisp animated Christmas vector accents via lottie-web
 * with clean inline SVG fallbacks so nothing ever renders blank.
 */

export function createLottieAccents({ reducedMotion = false } = {}) {
  const instances = [];

  const configs = [
    { id: "lottie-bells", path: "./assets/lottie/christmas-bells.json" },
    { id: "lottie-gift-sparkle", path: "./assets/lottie/gift-sparkle.json" },
    { id: "lottie-surprise-star", path: "./assets/lottie/winter-star.json" },
  ];

  function init() {
    if (typeof window.lottie === "undefined" || typeof window.lottie.loadAnimation !== "function") {
      return;
    }

    configs.forEach(({ id, path }) => {
      const container = document.getElementById(id);
      if (!container) return;
      const fallback = container.querySelector(".lottie-fallback-svg");

      try {
        const anim = window.lottie.loadAnimation({
          container,
          renderer: "svg",
          loop: true,
          autoplay: !reducedMotion,
          path,
        });

        anim.addEventListener("DOMLoaded", () => {
          if (fallback) fallback.style.display = "none";
          if (reducedMotion && typeof anim.goToAndStop === "function") {
            anim.goToAndStop(0, true);
          }
        });

        anim.addEventListener("data_failed", () => {
          if (fallback) fallback.style.display = "block";
        });

        instances.push(anim);
      } catch {
        if (fallback) fallback.style.display = "block";
      }
    });
  }

  function pauseAll() {
    instances.forEach((a) => {
      if (a && typeof a.pause === "function") a.pause();
    });
  }

  function playAll() {
    if (reducedMotion) return;
    instances.forEach((a) => {
      if (a && typeof a.play === "function") a.play();
    });
  }

  function destroyAll() {
    instances.forEach((a) => {
      if (a && typeof a.destroy === "function") a.destroy();
    });
    instances.length = 0;
  }

  return { init, pauseAll, playAll, destroyAll };
}
