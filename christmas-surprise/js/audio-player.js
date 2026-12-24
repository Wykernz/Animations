/**
 * audio-player.js
 * Responsibility: Background music player for "Christmas Won't Be the Same Without You".
 * - Never autoplays before user interaction.
 * - Uses ./assets/music/christmas-song.mp3 when present with smooth volume fade.
 * - If the MP3 is not yet provided, seamlessly plays a gentle built-in Web Audio
 *   celesta music-box preview with ZERO console errors.
 */

const MP3_PATH = "./assets/music/christmas-song.mp3";
const TARGET_VOLUME = 0.65;

export function createAudioPlayer() {
  const playerEl = document.getElementById("music-player");
  const toggleBtn = document.getElementById("music-toggle-btn");
  const stateEl = document.getElementById("music-state");

  let mode = "unknown"; // "mp3" | "synth" | "unknown"
  let isPlaying = false;
  let audioEl = null;
  let fadeTimer = null;

  // Gentle Web Audio fallback state
  let audioCtx = null;
  let masterGain = null;
  let synthTimer = null;
  let noteIndex = 0;

  // Warm winter waltz notes (Hz) — peaceful music-box motif
  const melody = [
    { f: 523.25, d: 0.65 }, { f: 659.25, d: 0.65 }, { f: 783.99, d: 0.95 },
    { f: 698.46, d: 0.55 }, { f: 659.25, d: 0.65 }, { f: 587.33, d: 1.05 },
    { f: 440.00, d: 0.65 }, { f: 523.25, d: 0.65 }, { f: 659.25, d: 0.95 },
    { f: 587.33, d: 0.55 }, { f: 523.25, d: 0.65 }, { f: 493.88, d: 1.10 },
    { f: 392.00, d: 0.65 }, { f: 493.88, d: 0.65 }, { f: 587.33, d: 0.95 },
    { f: 659.25, d: 0.55 }, { f: 523.25, d: 0.65 }, { f: 523.25, d: 1.20 },
  ];

  function updateUI(playing) {
    isPlaying = playing;
    if (playerEl) playerEl.classList.toggle("is-playing", playing);
    if (toggleBtn) toggleBtn.setAttribute("aria-pressed", String(playing));
    if (stateEl) {
      stateEl.textContent = playing ? "Playing" : "Paused";
    }
  }

  function clearFade() {
    if (fadeTimer) {
      clearInterval(fadeTimer);
      fadeTimer = null;
    }
  }

  function fadeAudioVolume(el, target, durationMs, onDone) {
    clearFade();
    const steps = 18;
    const startVol = el.volume;
    const stepTime = durationMs / steps;
    let step = 0;
    fadeTimer = setInterval(() => {
      step += 1;
      const ratio = Math.min(step / steps, 1);
      el.volume = Math.max(0, Math.min(1, startVol + (target - startVol) * ratio));
      if (ratio >= 1) {
        clearFade();
        if (onDone) onDone();
      }
    }, stepTime);
  }

  function ensureSynth() {
    if (audioCtx) return true;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return false;
    audioCtx = new Ctx();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.0001;
    masterGain.connect(audioCtx.destination);
    return true;
  }

  function playBellNote(freq, dur) {
    if (!audioCtx || !masterGain || !isPlaying) return;
    const now = audioCtx.currentTime;

    const osc = audioCtx.createOscillator();
    const overtone = audioCtx.createOscillator();
    const env = audioCtx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);
    overtone.type = "triangle";
    overtone.frequency.setValueAtTime(freq * 2, now);

    const overGain = audioCtx.createGain();
    overGain.gain.value = 0.14;

    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(0.24, now + 0.028);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur * 1.45);

    osc.connect(env);
    overtone.connect(overGain);
    overGain.connect(env);
    env.connect(masterGain);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + dur * 1.5);
    overtone.stop(now + dur * 1.5);
  }

  function scheduleNextNote() {
    if (!isPlaying || mode !== "synth") return;
    const note = melody[noteIndex % melody.length];
    noteIndex += 1;
    playBellNote(note.f, note.d);
    synthTimer = setTimeout(scheduleNextNote, note.d * 1000);
  }

  async function startSynth() {
    if (!ensureSynth()) {
      updateUI(false);
      return;
    }
    mode = "synth";
    if (audioCtx.state === "suspended") {
      await audioCtx.resume().catch(() => {});
    }
    updateUI(true);
    const now = audioCtx.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setValueAtTime(Math.max(masterGain.gain.value, 0.0001), now);
    masterGain.gain.exponentialRampToValueAtTime(0.28, now + 0.8);
    clearTimeout(synthTimer);
    scheduleNextNote();
  }

  function pauseSynth() {
    clearTimeout(synthTimer);
    synthTimer = null;
    if (audioCtx && masterGain) {
      const now = audioCtx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(Math.max(masterGain.gain.value, 0.0001), now);
      masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    }
    updateUI(false);
  }

  async function detectMp3Availability() {
    try {
      const res = await fetch(MP3_PATH, { method: "HEAD" });
      return res.ok;
    } catch {
      return false;
    }
  }

  async function play() {
    if (isPlaying) return;

    if (mode === "unknown") {
      const hasMp3 = await detectMp3Availability();
      if (hasMp3) {
        mode = "mp3";
        audioEl = new Audio(MP3_PATH);
        audioEl.loop = true;
        audioEl.preload = "auto";
        audioEl.volume = 0;
      } else {
        await startSynth();
        return;
      }
    }

    if (mode === "mp3" && audioEl) {
      try {
        audioEl.volume = 0;
        await audioEl.play();
        updateUI(true);
        fadeAudioVolume(audioEl, TARGET_VOLUME, 900);
      } catch {
        await startSynth();
      }
    } else if (mode === "synth") {
      await startSynth();
    }
  }

  function pause() {
    if (!isPlaying) return;
    if (mode === "mp3" && audioEl) {
      fadeAudioVolume(audioEl, 0, 380, () => {
        audioEl.pause();
        updateUI(false);
      });
    } else {
      pauseSynth();
    }
  }

  function toggle() {
    if (isPlaying) pause();
    else play();
  }

  function init() {
    if (toggleBtn) {
      toggleBtn.addEventListener("click", toggle);
    }
  }

  function destroy() {
    clearFade();
    clearTimeout(synthTimer);
    if (audioEl) {
      audioEl.pause();
      audioEl.src = "";
      audioEl = null;
    }
    if (audioCtx) {
      audioCtx.close().catch(() => {});
      audioCtx = null;
    }
  }

  return { init, startOnInteraction: play, play, pause, toggle, destroy };
}
