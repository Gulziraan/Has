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
  let transitionToken = 0;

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

    const token = ++transitionToken;
    const outgoing = !image.hidden && image.classList.contains("is-visible")
      ? image
      : (!video.hidden && video.classList.contains("is-visible") ? video : null);

    // Cancel any previous Web Animations and take control away from the CSS opacity transition.
    [image, video].forEach((el) => {
      if (typeof el.getAnimations === "function") el.getAnimations().forEach((animation) => animation.cancel());
      el.style.transition = "none";
    });

    if (outgoing && !prefersReducedMotion && typeof outgoing.animate === "function") {
      const fadeOut = outgoing.animate(
        [
          { opacity: 1, transform: "scale(1)", filter: "blur(0)" },
          { opacity: 0, transform: "scale(1.012)", filter: "blur(1.5px)" }
        ],
        { duration: 620, easing: "cubic-bezier(.4, 0, .2, 1)", fill: "forwards" }
      );
      try { await fadeOut.finished; } catch (_) {}
      if (token !== transitionToken) return;
      outgoing.style.opacity = "0";
      outgoing.style.transform = "scale(1)";
      outgoing.style.filter = "none";
      fadeOut.cancel();
    }

    if (token !== transitionToken) return;
    index = nextIndex;
    finalCard.hidden = true;
    empty.hidden = true;
    image.classList.remove("is-visible");
    video.classList.remove("is-visible");
    image.style.opacity = "0";
    video.style.opacity = "0";
    stopCurrentVideo();

    const item = items[index];
    let incoming;
    if (item.type === "video") {
      // Keep the stage empty until the next video has a decoded frame. This prevents
      // the browser from briefly painting the previous frame while the new source loads.
      video.pause();
      video.removeAttribute("src");
      video.load();
      video.poster = item.poster || "";
      video.muted = !videoHasAudio;
      video.src = item.src;
      video.hidden = false;
      image.hidden = true;
      incoming = video;
      await new Promise((resolve) => {
        if (video.readyState >= 2) return resolve();
        const done = () => { video.removeEventListener("loadeddata", done); video.removeEventListener("error", done); resolve(); };
        video.addEventListener("loadeddata", done, { once: true });
        video.addEventListener("error", done, { once: true });
        video.load();
      });
      if (token !== transitionToken) return;
      if (playing) {
        try { await video.play(); } catch (_) { playing = false; updateControls(); }
      }
      video.onended = () => { if (playing) showItem(index + 1); };
      video.onerror = () => { if (playing) showItem(index + 1); };
    } else {
      // Preload and decode the incoming photo BEFORE changing the visible img's src.
      // The old bitmap therefore cannot reappear during the browser's image swap.
      const preload = new Image();
      preload.src = item.src;
      try {
        if (typeof preload.decode === "function") await preload.decode();
        else await new Promise((resolve) => {
          if (preload.complete) return resolve();
          preload.onload = resolve;
          preload.onerror = resolve;
        });
      } catch (_) {
        // Continue on decode errors; the image element's error state remains visible to the user.
      }
      if (token !== transitionToken) return;
      image.src = item.src;
      image.alt = item.alt || `Наш момент ${index + 1}`;
      image.style.objectPosition = item.position || "center";
      image.hidden = false;
      video.hidden = true;
      incoming = image;
      if (playing) scheduleNext(Number(item.duration) > 0 ? Number(item.duration) : 4500);
    }

    // Start from a guaranteed transparent state, then fade in exactly once.
    incoming.style.opacity = "0";
    incoming.style.transform = "scale(1.025)";
    incoming.style.filter = "blur(1.5px)";
    incoming.classList.add("is-visible");
    void incoming.offsetWidth;

    if (!prefersReducedMotion && typeof incoming.animate === "function") {
      const fadeIn = incoming.animate(
        [
          { opacity: 0, transform: "scale(1.025)", filter: "blur(1.5px)" },
          { opacity: 1, transform: "scale(1)", filter: "blur(0)" }
        ],
        {
          duration: item.type === "video" ? 850 : 1250,
          easing: "cubic-bezier(.22, .61, .36, 1)",
          fill: "forwards"
        }
      );
      try { await fadeIn.finished; } catch (_) {}
      if (token === transitionToken) {
        incoming.style.opacity = "1";
        incoming.style.transform = "scale(1)";
        incoming.style.filter = "none";
        fadeIn.cancel();
      }
    } else {
      incoming.style.opacity = "1";
      incoming.style.transform = "scale(1)";
      incoming.style.filter = "none";
    }
    updateControls();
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

  function loadPlaylist() {
    const playlist = Array.isArray(window.OUR_STORY_ITEMS) ? window.OUR_STORY_ITEMS : [];
    items = playlist
      .filter((entry) => entry && (entry.type === "image" || entry.type === "video") && entry.file)
      .map((entry) => ({
        ...entry,
        src: `assets/memories/${entry.file}`
      }));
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
    transitionToken += 1;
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

  loadPlaylist();
})();
