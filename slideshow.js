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
  const IMAGE_FADE_OUT_MS = 0;
  const IMAGE_FADE_IN_MS = 900;
  const IMAGE_TRANSITION_MS = IMAGE_FADE_IN_MS;
  const imagePreloads = new Map();
  const videoPreloads = new Map();

  // Load and decode the next video in a detached element while the current
  // slide is still visible. This avoids fading to the empty stage and then
  // waiting for the next video to fetch its first frame.
  function preloadVideo(src) {
    if (videoPreloads.has(src)) return videoPreloads.get(src);
    const promise = new Promise((resolve) => {
      const preloaded = document.createElement("video");
      let settled = false;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        preloaded.removeEventListener("loadeddata", onReady);
        preloaded.removeEventListener("error", onError);
        resolve(ok);
      };
      const onReady = () => finish(true);
      const onError = () => finish(false);
      preloaded.preload = "auto";
      preloaded.muted = true;
      preloaded.playsInline = true;
      preloaded.addEventListener("loadeddata", onReady, { once: true });
      preloaded.addEventListener("error", onError, { once: true });
      preloaded.src = src;
      preloaded.load();
      if (preloaded.readyState >= 2) finish(true);
    });
    videoPreloads.set(src, promise);
    return promise;
  }

  function preloadImage(src) {
    if (imagePreloads.has(src)) return imagePreloads.get(src);
    const promise = new Promise((resolve) => {
      const preloaded = new Image();
      const finish = async () => {
        try {
          if (typeof preloaded.decode === "function") await preloaded.decode();
        } catch (_) {}
        resolve(preloaded);
      };
      preloaded.onload = finish;
      preloaded.onerror = () => resolve(preloaded);
      preloaded.src = src;
      if (preloaded.complete) finish();
    });
    imagePreloads.set(src, promise);
    return promise;
  }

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
    const item = items[nextIndex];

    // Prepare the next asset while the current slide is still visible.
    // In particular, a video must have its first frame ready before we hide
    // the outgoing slide; otherwise the viewer sees a blank stage.
    if (item.type === "image") await preloadImage(item.src);
    else await preloadVideo(item.src);
    if (token !== transitionToken) return;

    const outgoing = !image.hidden && image.classList.contains("is-visible")
      ? image
      : (!video.hidden && video.classList.contains("is-visible") ? video : null);

    // Keep the outgoing frame visible as a temporary overlay until the next
    // asset is actually ready. Then crossfade both layers together (no blank gap).
    const stage = player.querySelector(".our-story-stage");
    let outgoingLayer = null;
    if (outgoing) {
      try {
        if (outgoing === video && video.videoWidth && video.videoHeight) {
          const canvas = document.createElement("canvas");
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
          outgoingLayer = document.createElement("img");
          outgoingLayer.src = canvas.toDataURL("image/jpeg", 0.92);
        } else if (outgoing === image && image.complete && image.naturalWidth) {
          outgoingLayer = image.cloneNode(false);
          outgoingLayer.src = image.currentSrc || image.src;
        }
      } catch (_) { outgoingLayer = null; }
      if (outgoingLayer) {
        outgoingLayer.className = "our-story-transition-layer";
        outgoingLayer.alt = "";
        outgoingLayer.setAttribute("aria-hidden", "true");
        outgoingLayer.style.objectPosition = outgoing.style.objectPosition || "center";
        stage.appendChild(outgoingLayer);
      }
    }

    [image, video].forEach((el) => {
      if (typeof el.getAnimations === "function") el.getAnimations().forEach((animation) => animation.cancel());
      el.style.transition = "none";
    });

    if (token !== transitionToken) return;
    index = nextIndex;
    finalCard.hidden = true;
    empty.hidden = true;
    image.classList.remove("is-visible");
    video.classList.remove("is-visible");
    image.style.opacity = "0";
    video.style.opacity = "0";
    stopCurrentVideo();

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
      video.preload = "auto";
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
      // The next photo is already decoded; swap it immediately after the short fade-out.
      image.src = item.src;
      image.alt = item.alt || `Наш момент ${index + 1}`;
      image.style.objectPosition = item.position || "center";
      image.hidden = false;
      video.hidden = true;
      incoming = image;
      // `duration` is the complete slide slot, including the transition to the next photo.
      // Start the next transition early so fade-out + fade-in fit inside this duration.
      if (playing) scheduleNext(Math.max(0, (Number(item.duration) > 0 ? Number(item.duration) : 4500) - IMAGE_TRANSITION_MS));
      const nextItem = items[(nextIndex + 1) % items.length];
      if (nextItem?.type === "image") preloadImage(nextItem.src);
      else if (nextItem?.type === "video") preloadVideo(nextItem.src);
    }

    // Crossfade: the old frame stays on top while the new frame fades in.
    incoming.style.opacity = "0";
    incoming.style.transform = "scale(1.012)";
    incoming.style.filter = "none";
    incoming.classList.add("is-visible");
    void incoming.offsetWidth;

    const fadeDuration = prefersReducedMotion ? 1 : 900;
    const animations = [];
    if (typeof incoming.animate === "function") {
      animations.push(incoming.animate(
        [{ opacity: 0, transform: "scale(1.012)" }, { opacity: 1, transform: "scale(1)" }],
        { duration: fadeDuration, easing: "cubic-bezier(.22, .61, .36, 1)", fill: "forwards" }
      ));
    } else incoming.style.opacity = "1";

    if (outgoingLayer) {
      if (typeof outgoingLayer.animate === "function") {
        animations.push(outgoingLayer.animate(
          [{ opacity: 1 }, { opacity: 0 }],
          { duration: fadeDuration, easing: "cubic-bezier(.22, .61, .36, 1)", fill: "forwards" }
        ));
      } else outgoingLayer.style.opacity = "0";
    }
    await Promise.all(animations.map((animation) => animation.finished.catch(() => {})));
    if (token === transitionToken) {
      incoming.style.opacity = "1";
      incoming.style.transform = "scale(1)";
      incoming.style.filter = "none";
      if (outgoingLayer) outgoingLayer.remove();
    } else if (outgoingLayer) outgoingLayer.remove();
    updateControls();
  }

  async function startFilm() {
    await window.SiteMusic?.duckForFilm();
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
      else scheduleNext(Math.max(0, (Number(items[index]?.duration) > 0 ? Number(items[index].duration) : 4500) - IMAGE_TRANSITION_MS));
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
    window.dispatchEvent(new CustomEvent("worthy:film-exit"));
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
