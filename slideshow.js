(() => {
  const $ = (id) => document.getElementById(id);
  const root = $("ourStoryFilm");
  if (!root) return;

  const intro = $("ourStoryIntro");
  const player = $("ourStoryPlayer");
  const stage = $("ourStoryStage");
  const image = $("ourStoryImage");
  const video = $("ourStoryVideo");
  const finalCard = $("ourStoryFinal");
  const empty = $("ourStoryEmpty");
  const music = $("ourStoryMusic");
  const startButton = $("startOurStory");
  const progress = $("ourStoryProgress");
  const counter = $("ourStoryCounter");
  const playPause = $("storyPlayPause");
  const muteButton = $("storyMute");
  const volume = $("storyVolume");
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let items = [];
  let index = 0;
  let playing = false;
  let timer = null;
  let videoHasAudio = false;
  let musicAvailable = false;

  const supported = (item) => item && (item.type === "image" || item.type === "video") && item.src;
  const clearTimer = () => { if (timer) window.clearTimeout(timer); timer = null; };

  function updateControls() {
    playPause.textContent = playing ? "Ⅱ" : "▶";
    playPause.setAttribute("aria-label", playing ? "Пауза" : "Продолжить");
    muteButton.textContent = music.muted || music.volume === 0 ? "♫̸" : "♫";
    counter.textContent = items.length ? `${Math.min(index + 1, items.length)} / ${items.length}` : "0 / 0";
    progress.style.width = items.length ? `${((index + 1) / items.length) * 100}%` : "0%";
  }

  function stopCurrentVideo() {
    video.pause();
    video.removeAttribute("src");
    video.load();
    video.hidden = true;
    videoHasAudio = false;
  }

  function showFinal() {
    clearTimer();
    playing = false;
    video.pause();
    image.hidden = items.length === 0;
    finalCard.hidden = false;
    if (items.length) image.classList.add("is-visible");
    const startVolume = music.volume;
    const fadeSteps = 12;
    let step = 0;
    const fade = () => {
      step += 1;
      music.volume = Math.max(0, startVolume * (1 - step / fadeSteps));
      if (step < fadeSteps) window.setTimeout(fade, 100);
      else { music.pause(); music.currentTime = 0; music.volume = Number(volume.value); }
    };
    if (!music.paused && startVolume > 0) fade();
    updateControls();
  }

  function scheduleNext(ms) {
    clearTimer();
    if (!playing) return;
    timer = window.setTimeout(() => showItem(index + 1), ms);
  }

  async function showItem(nextIndex) {
    clearTimer();
    if (!items.length) {
      image.hidden = true;
      video.hidden = true;
      empty.hidden = false;
      updateControls();
      return;
    }
    if (nextIndex >= items.length) { showFinal(); return; }
    if (nextIndex < 0) nextIndex = items.length - 1;
    index = nextIndex;
    finalCard.hidden = true;
    empty.hidden = true;
    image.classList.remove("is-visible");
    video.classList.remove("is-visible");
    stopCurrentVideo();

    const item = items[index];
    const transitionDelay = prefersReducedMotion ? 0 : 220;
    window.setTimeout(async () => {
      if (item.type === "video") {
        video.src = item.src;
        video.poster = item.poster || "";
        video.muted = !videoHasAudio;
        video.hidden = false;
        image.hidden = true;
        video.classList.add("is-visible");
        if (playing) {
          try { await video.play(); } catch (_) { playing = false; updateControls(); }
        }
        video.onended = () => { if (playing) showItem(index + 1); };
        video.onerror = () => { if (playing) showItem(index + 1); };
      } else {
        image.src = item.src;
        image.alt = item.alt || `Наш момент ${index + 1}`;
        image.style.objectPosition = item.position || "center";
        image.hidden = false;
        image.classList.add("is-visible");
        if (playing) scheduleNext(Number(item.duration) > 0 ? Number(item.duration) : 4500);
      }
      updateControls();
    }, transitionDelay);
  }

  async function startFilm() {
    if (!items.length) {
      empty.hidden = false;
      player.hidden = false;
      intro.hidden = true;
      return;
    }
    intro.hidden = true;
    player.hidden = false;
    finalCard.hidden = true;
    index = 0;
    playing = true;
    music.muted = false;
    music.volume = Number(volume.value);
    try {
      await music.play();
      musicAvailable = true;
    } catch (_) {
      musicAvailable = false; // Music file is optional; slideshow still works without it.
    }
    showItem(0);
    updateControls();
  }

  async function loadManifest() {
    try {
      const response = await fetch(`memories-manifest.json?v=${Date.now()}`, { cache: "no-store" });
      if (!response.ok) throw new Error("manifest missing");
      const data = await response.json();
      items = Array.isArray(data.items) ? data.items.filter(supported) : [];
    } catch (_) {
      items = [];
    }
    updateControls();
  }

  startButton.addEventListener("click", startFilm);
  $("replayOurStory").addEventListener("click", () => {
    finalCard.hidden = true;
    startFilm();
  });
  playPause.addEventListener("click", () => {
    if (!items.length) return;
    playing = !playing;
    if (playing) {
      if (items[index]?.type === "video") video.play().catch(() => { playing = false; updateControls(); });
      else scheduleNext(Number(items[index]?.duration) > 0 ? Number(items[index].duration) : 4500);
      if (musicAvailable && music.paused) music.play().catch(() => {});
    } else {
      clearTimer();
      video.pause();
      music.pause();
    }
    updateControls();
  });
  $("storyNext").addEventListener("click", () => { playing = true; showItem(index + 1); });
  $("storyPrev").addEventListener("click", () => { playing = true; showItem(index - 1); });
  $("storyExit").addEventListener("click", () => {
    clearTimer(); playing = false; video.pause(); music.pause();
    player.hidden = true; intro.hidden = false; finalCard.hidden = true;
    updateControls();
  });
  muteButton.addEventListener("click", () => { music.muted = !music.muted; updateControls(); });
  volume.addEventListener("input", () => { music.volume = Number(volume.value); if (music.volume > 0) music.muted = false; updateControls(); });
  video.addEventListener("click", () => {
    videoHasAudio = !videoHasAudio;
    video.muted = !videoHasAudio;
  });
  music.addEventListener("error", () => { musicAvailable = false; });
  music.addEventListener("canplay", () => { musicAvailable = true; });

  loadManifest();
})();
