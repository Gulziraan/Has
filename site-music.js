(() => {
  "use strict";
  const STORAGE_KEY = "worthy-archive-main-music";
  const FADE_MS = 1100;
  const audio = document.getElementById("siteMainMusic");
  const toggle = document.getElementById("siteMusicToggle");
  const mute = document.getElementById("siteMusicMute");
  const status = document.getElementById("siteMusicStatus");
  if (!audio || !toggle || !mute) return;

  let started = false;
  let fadeTimer = null;
  let targetVolume = 0.42;
  let muted = false;

  function readState() {
    try { return JSON.parse(sessionStorage.getItem(STORAGE_KEY) || "null"); }
    catch (_) { return null; }
  }
  function saveState() {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({
        started: started || !audio.paused,
        currentTime: Number.isFinite(audio.currentTime) ? audio.currentTime : 0,
        volume: targetVolume,
        muted
      }));
    } catch (_) {}
  }
  function render() {
    toggle.textContent = audio.paused ? "▶" : "Ⅱ";
    toggle.setAttribute("aria-label", audio.paused ? "Включить музыку" : "Поставить музыку на паузу");
    mute.textContent = muted ? "♫̸" : "♫";
    mute.setAttribute("aria-label", muted ? "Включить звук" : "Выключить звук");
    if (status) status.textContent = audio.paused ? "МУЗЫКА ВЫКЛЮЧЕНА" : "МУЗЫКА ИГРАЕТ";
  }
  function fadeTo(value, duration = FADE_MS, pauseAtEnd = false) {
    if (fadeTimer) window.clearInterval(fadeTimer);
    const from = audio.volume;
    return new Promise((resolve) => {
    const steps = Math.max(1, Math.round(duration / 50));
    let step = 0;
    fadeTimer = window.setInterval(() => {
      step += 1;
      audio.volume = Math.max(0, Math.min(1, from + (value - from) * (step / steps)));
      if (step >= steps) {
        window.clearInterval(fadeTimer);
        fadeTimer = null;
        if (pauseAtEnd) audio.pause();
        render();
        saveState();
        resolve();
      }
    }, 50);
    });
  }
  async function start() {
    started = true;
    audio.volume = 0;
    try {
      await audio.play();
      fadeTo(muted ? 0 : targetVolume, 1500);
    } catch (_) {
      // Playback can be blocked by browser policy; the persistent control remains available.
    }
    render();
    saveState();
  }
  function pause() {
    if (fadeTimer) window.clearInterval(fadeTimer);
    audio.pause();
    render();
    saveState();
  }
  async function duckForFilm() {
    if (!audio.paused) await fadeTo(0, 1300, true);
    try { sessionStorage.setItem(STORAGE_KEY + "-film", "yes"); } catch (_) {}
  }
  async function resumeAfterFilm() {
    let filmWasActive = false;
    try { filmWasActive = sessionStorage.getItem(STORAGE_KEY + "-film") === "yes"; sessionStorage.removeItem(STORAGE_KEY + "-film"); } catch (_) {}
    if (!filmWasActive || !started) return;
    audio.volume = 0;
    try { await audio.play(); fadeTo(muted ? 0 : targetVolume, 1000); } catch (_) {}
    render();
  }

  toggle.addEventListener("click", async () => {
    if (audio.paused) {
      started = true;
      try { await audio.play(); fadeTo(muted ? 0 : targetVolume, 500); } catch (_) {}
    } else pause();
    render(); saveState();
  });
  mute.addEventListener("click", () => {
    muted = !muted;
    audio.muted = muted;
    if (!muted && !audio.paused) fadeTo(targetVolume, 350);
    render(); saveState();
  });
  audio.addEventListener("play", render);
  audio.addEventListener("pause", render);
  audio.addEventListener("volumechange", () => { if (!audio.muted && audio.volume > 0) targetVolume = audio.volume; });
  window.addEventListener("pagehide", saveState);
  window.addEventListener("beforeunload", saveState);
  window.addEventListener("worthy:film-start", duckForFilm);
  window.addEventListener("worthy:film-exit", resumeAfterFilm);

  const saved = readState();
  if (saved && saved.started) {
    started = true;
    targetVolume = Number.isFinite(saved.volume) ? Math.max(0, Math.min(1, saved.volume)) : targetVolume;
    muted = Boolean(saved.muted);
    audio.muted = muted;
    try { if (saved.currentTime > 0) audio.currentTime = saved.currentTime; } catch (_) {}
    // Navigation to chapter two follows an explicit user action in chapter one.
    audio.play().then(() => { audio.volume = muted ? 0 : targetVolume; render(); }).catch(() => render());
  }
  render();

  window.SiteMusic = { start, pause, duckForFilm, resumeAfterFilm };
})();
