(() => {
  const $ = (id) => document.getElementById(id);
  const root = $("ourStoryFilm");
  if (!root) return;

  const intro = $("ourStoryIntro");
  const player = $("ourStoryPlayer");
  const stage = $("ourStoryStage");
  const image = $("ourStoryImage");
  let video = $("ourStoryVideo");
  // Double-buffer video playback: prepare the next clip on a second element
  // while the current clip keeps playing, then crossfade only after a frame exists.
  let standbyVideo = document.createElement("video");
  standbyVideo.className = video.className;
  standbyVideo.playsInline = true;
  standbyVideo.preload = "auto";
  standbyVideo.muted = true;
  standbyVideo.hidden = true;
  standbyVideo.setAttribute("aria-hidden", "true");
  video.parentElement.appendChild(standbyVideo);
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
    standbyVideo.pause();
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

  // Prepare the following video in the inactive player while the current
  // video is still moving. The next transition can then begin before the
  // outgoing clip reaches its final frame.
  function prepareNextVideo() {
    const nextItem = items[(index + 1) % items.length];
    if (!nextItem || nextItem.type !== "video" || !nextItem.src) return;
    const target = standbyVideo;
    if (target.dataset.preloadedSrc === nextItem.src && target.readyState >= 2) return;
    target.pause();
    target.removeAttribute("src");
    target.removeAttribute("poster");
    target.load();
    target.dataset.preloadedSrc = nextItem.src;
    target.preload = "auto";
    target.muted = true;
    target.playsInline = true;
    target.src = nextItem.src;
    target.load();
  }

  async function showItem(nextIndex) {
    clearTimer();
    if (!items.length) {
      image.hidden = true;
      video.hidden = true;
      standbyVideo.hidden = true;
      empty.hidden = false;
      updateControls();
      return;
    }
    if (nextIndex >= items.length) { showFinal(); return; }
    if (nextIndex < 0) nextIndex = items.length - 1;

    const token = ++transitionToken;
    const item = items[nextIndex];

    // Photos are decoded before the switch. For video, the next clip is loaded
    // into the inactive video element while the outgoing slide remains visible
    // (and, if it is a video, continues playing).
    if (item.type === "image") await preloadImage(item.src);
    if (token !== transitionToken) return;

    const outgoing = !image.hidden && image.classList.contains("is-visible")
      ? image
      : (!video.hidden && video.classList.contains("is-visible") ? video : null);
    const outgoingVideo = outgoing instanceof HTMLVideoElement ? outgoing : null;

    // Preserve the exact outgoing frame as a temporary overlay during the fade.
    const stage = player.querySelector(".our-story-stage");
    let outgoingLayer = null;
    if (outgoing) {
      try {
        // Keep outgoing videos live during the crossfade. A canvas snapshot
        // freezes the last decoded frame and makes the end of each clip look stuck.
        // Still images can safely use a static transition layer.
        if (!outgoingVideo && outgoing === image && image.complete && image.naturalWidth) {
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

    index = nextIndex;
    finalCard.hidden = true;
    empty.hidden = true;

    let incoming;
    let previousVideo = video;
    if (item.type === "video") {
      incoming = standbyVideo;
      const alreadyPrepared = incoming.dataset.preloadedSrc === item.src && incoming.readyState >= 2;
      incoming.pause();
      if (!alreadyPrepared) {
        incoming.removeAttribute("src");
        incoming.removeAttribute("poster");
        incoming.load();
        incoming.dataset.preloadedSrc = item.src;
        incoming.preload = "auto";
        incoming.src = item.src;
      }
      incoming.poster = item.poster || "";
      incoming.muted = !videoHasAudio;
      incoming.playsInline = true;
      incoming.preload = "auto";
      incoming.hidden = false;
      incoming.style.opacity = "0";
      incoming.classList.remove("is-visible");

      await new Promise((resolve) => {
        if (incoming.readyState >= 2) return resolve();
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          incoming.removeEventListener("loadeddata", finish);
          incoming.removeEventListener("canplay", finish);
          incoming.removeEventListener("error", finish);
          resolve();
        };
        incoming.addEventListener("loadeddata", finish, { once: true });
        incoming.addEventListener("canplay", finish, { once: true });
        incoming.addEventListener("error", finish, { once: true });
        incoming.load();
      });
      if (token !== transitionToken) return;

      // Start decoding/playback before the fade. The old slide remains visible
      // until this new video has a usable frame, preventing a frozen blank gap.
      if (playing) {
        try { await incoming.play(); } catch (_) { playing = false; updateControls(); }
      }
      if (token !== transitionToken) return;
      let advanceStarted = false;
      const activeVideo = incoming;
      const advance = () => {
        if (advanceStarted || !playing) return;
        advanceStarted = true;
        showItem(index + 1);
      };
      // Start the crossfade during the final second, not after the clip has
      // ended. If loading is unexpectedly slow, the current clip keeps playing.
      activeVideo.ontimeupdate = () => {
        if (!playing || advanceStarted || !Number.isFinite(activeVideo.duration)) return;
        const remaining = activeVideo.duration - activeVideo.currentTime;
        if (remaining <= 0.9) advance();
      };
      activeVideo.onended = advance;
      activeVideo.onerror = () => { if (playing) advance(); };

      video = incoming;
      standbyVideo = previousVideo;
      image.hidden = true;
      // Do not hide/pause the outgoing video yet: it must remain moving
      // underneath the incoming clip until the crossfade has completed.
      previousVideo.style.zIndex = "1";
      incoming.style.zIndex = "2";
    } else {
      incoming = image;
      image.src = item.src;
      image.alt = item.alt || `Наш момент ${index + 1}`;
      image.style.objectPosition = item.position || "center";
      image.hidden = false;
      // When transitioning from video to photo, keep the video playing
      // beneath the incoming photo until its fade-in finishes.
      if (outgoingVideo) {
        outgoingVideo.style.zIndex = "1";
        image.style.zIndex = "2";
      } else {
        video.pause();
        video.hidden = true;
        image.style.zIndex = "";
      }
      if (playing) scheduleNext(Math.max(0, (Number(item.duration) > 0 ? Number(item.duration) : 4500) - IMAGE_TRANSITION_MS));
      const nextItem = items[(nextIndex + 1) % items.length];
      if (nextItem?.type === "image") preloadImage(nextItem.src);
    }

    [image, video, standbyVideo].forEach((el) => {
      if (typeof el.getAnimations === "function") el.getAnimations().forEach((animation) => animation.cancel());
    });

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
      if (outgoingVideo && outgoingVideo !== incoming) {
        outgoingVideo.pause();
        outgoingVideo.removeAttribute("src");
        outgoingVideo.removeAttribute("poster");
        outgoingVideo.load();
        delete outgoingVideo.dataset.preloadedSrc;
        outgoingVideo.classList.remove("is-visible");
        outgoingVideo.hidden = true;
        outgoingVideo.style.zIndex = "";
      }
      incoming.style.zIndex = "";
      if (item.type === "video" && playing && video === incoming) {
        prepareNextVideo();
      }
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
      standbyVideo.pause();
      music.pause();
    }
    updateControls();
  });
  $("storyNext").addEventListener("click", () => { playing = true; showItem(index + 1); });
  $("storyPrev").addEventListener("click", () => { playing = true; showItem(index - 1); });
  $("storyExit").addEventListener("click", () => {
    transitionToken += 1;
    clearTimer(); playing = false; video.pause(); standbyVideo.pause(); music.pause();
    player.hidden = true; intro.hidden = false; finalCard.hidden = true;
    window.dispatchEvent(new CustomEvent("worthy:film-exit"));
    updateControls();
  });
  muteButton.addEventListener("click", () => { music.muted = !music.muted; updateControls(); });
  volume.addEventListener("input", () => { music.volume = Number(volume.value); if (music.volume > 0) music.muted = false; updateControls(); });
  [video, standbyVideo].forEach((videoElement) => videoElement.addEventListener("click", () => {
    videoHasAudio = !videoHasAudio;
    video.muted = !videoHasAudio;
    standbyVideo.muted = !videoHasAudio;
  }));
  music.addEventListener("error", () => { musicAvailable = false; });
  music.addEventListener("canplay", () => { musicAvailable = true; });

  loadPlaylist();
})();
