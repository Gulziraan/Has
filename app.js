(() => {
  "use strict";

  const C = window.BIRTHDAY_CONTENT;
  if (!C) {
    document.body.innerHTML = "<p>Не удалось загрузить content.js. Проверь, что файл находится рядом с index.html.</p>";
    return;
  }

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const PAGE = document.body.dataset.page || "chapter-one";
  const IS_CHAPTER_TWO = PAGE === "chapter-two";
  const CHAPTER_TWO_KEY = "hasan-chapter-two-unlocked";
  if (IS_CHAPTER_TWO && localStorage.getItem(CHAPTER_TWO_KEY) !== "yes") { window.location.replace("index.html?chapter=locked"); return; }
  const STATE_KEY = "hasan-birthday-experience-v2";
  const LEGACY_PROGRESS_KEY = "hasan-chapter-24-progress";
  const LEGACY_RIDDLE_KEY = "hasan-chapter-24-riddle-progress";
  const ASSET_KEY = "hasan-chapter-24-assets";

  const RIDDLE_ORDER = ["sight", "sound", "taste", "touch", "scent"];
  // Порядок прохождения заданий не меняется. Для финального слова буквы
  // собираются в отдельном порядке: В-Е-Ч-Н-О.
  const CODE_ORDER = ["taste", "touch", "sight", "scent", "sound"];
  const RIDDLE_LETTERS = {
    sight: "Ч",
    sound: "О",
    taste: "В",
    touch: "Е",
    scent: "Н"
  };
  const FINAL_CODE = "ВЕЧНО";

  const RIDDLES = window.CHAPTER_TWO_RIDDLES || {};;

  let assets = {};
  let riddleState = {
    solved: [],
    sightFound: [],
    sensesOpened: false,
    unlocked: false,
    hammerDone: false
  };
  let currentScene = "welcome";
  let personalMessageCompleted = IS_CHAPTER_TWO;

  // Восстанавливаем состояние до первой отрисовки. Старые ключи читаются
  // только для миграции; далее используется один версионируемый ключ.
  try {
    const current = JSON.parse(localStorage.getItem(STATE_KEY) || "null");
    if (current && current.version === 2) {
      riddleState = {
        solved: Array.isArray(current.solved)
          ? RIDDLE_ORDER.filter(id => current.solved.includes(id))
          : [],
        sightFound: Array.isArray(current.sightFound)
          ? [1, 2, 3].filter(n => current.sightFound.includes(n))
          : [],
        sensesOpened: current.sensesOpened === true,
        unlocked: current.unlocked === true,
        hammerDone: current.hammerDone === true
      };
    } else {
      const legacyRiddles = JSON.parse(localStorage.getItem(LEGACY_RIDDLE_KEY) || "{}");
      const legacyProgress = JSON.parse(localStorage.getItem(LEGACY_PROGRESS_KEY) || "[]");
      const legacySolved = Array.isArray(legacyRiddles.solved) ? legacyRiddles.solved : [];
      const legacySet = new Set([...legacySolved, ...(Array.isArray(legacyProgress) ? legacyProgress : [])]);
      riddleState = {
        solved: RIDDLE_ORDER.filter(id => legacySet.has(id)),
        sightFound: legacySet.has("sight") ? [1, 2, 3] : [],
        sensesOpened: legacyRiddles.unlocked === true || legacySet.size > 0,
        unlocked: legacyRiddles.unlocked === true,
        hammerDone: legacySet.has("mjolnir-lifted")
      };
      if (current || (legacyRiddles && Array.isArray(legacyRiddles.solved) && legacyRiddles.solved.length) || (Array.isArray(legacyProgress) && legacyProgress.length)) {
        // Миграция выполняется только после успешного чтения старых данных.
        localStorage.setItem(STATE_KEY, JSON.stringify({
          version: 2,
          ...riddleState
        }));
      }
    }
  } catch (error) {
    console.warn("Не удалось прочитать сохранённый прогресс. Запускаем чистое состояние.", error);
    riddleState = {
      solved: [],
      sightFound: [],
      sensesOpened: false,
      unlocked: false,
      hammerDone: false
    };
  }

  // Успешное поднятие Мьёльнира сохраняется между загрузками и устройствами одного браузера.
  // Единая вертикальная страница: следующие разделы открываются только действием пользователя.
  const scenes = IS_CHAPTER_TWO ? ["senses", "letter"] : ["welcome", "profile", "admire", "hammer", "style"];

  function persistState() {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify({
        version: 2,
        solved: RIDDLE_ORDER.filter(id => riddleState.solved.includes(id)),
        letters: RIDDLE_ORDER.filter(id => riddleState.solved.includes(id)).map(id => RIDDLE_LETTERS[id]),
        sightFound: [1, 2, 3].filter(n => riddleState.sightFound.includes(n)),
        sensesOpened: riddleState.sensesOpened === true,
        unlocked: riddleState.unlocked === true,
        hammerDone: riddleState.hammerDone === true
      }));
    } catch (error) {
      console.error("Не удалось сохранить прогресс в localStorage.", error);
      toast("Не удалось сохранить прогресс. Проверь настройки браузера.");
    }
    updateProgress();
  }

  function saveRiddles() {
    persistState();
  }

  function saveAssets() {
    // Пользовательские загрузки не должны перезаписывать исходные материалы.
    return true;
  }

  function showScene(id) {
    const targetIndex = scenes.indexOf(id);
    if (targetIndex < 0) return;
    if (id === "style" && !riddleState.hammerDone) return;
    if (id === "senses" && !personalMessageCompleted) return;

    if (id === "senses") {
      riddleState.sensesOpened = true;
      persistState();
      const sensesSection = document.getElementById("senses");
      if (sensesSection) {
        sensesSection.hidden = false;
        sensesSection.classList.add("is-unlocked", "opened");
      }
      renderSenses();
    }

    if (id === "letter") {
      const finalSection = document.getElementById("letter");
      if (finalSection) {
        finalSection.hidden = false;
        finalSection.classList.add("is-unlocked", "opened");
      }
      renderPersonalLetter();
      renderMemoryGallery();
    }

    currentScene = id;
    if (id === "style") document.body.classList.add("post-hammer-gate");
    if (id === "senses") document.body.classList.remove("post-hammer-gate");
    const target = document.getElementById(id);
    if (target) {
      target.classList.add("opened");
      if (id === "senses") {
        document.getElementById("challenges")?.classList.add("opened");
      }
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    }
  }

  // КИНОПЕРЕХОД К МЬЁЛЬНИРУ. Существующая навигация и механика молота не меняются.
  if (!IS_CHAPTER_TWO) {
    const hammerScene = $("#hammer");
    const storyTransition = $("#hammerStoryTransition");
    const storyLines = storyTransition ? $$(".hammer-story-line", storyTransition) : [];
    const hammerIntro = $("#hammerIntro");
    const hammerArena = $("#hammerArena");
    const hammerInstruction = $("#hammerInstruction");
    const reduceStoryMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let storyStarted = false;
    let storyTimers = [];

    function revealStoryLine(index) {
      if (!storyLines[index]) return;
      storyLines[index].classList.add("is-visible");
    }

    function startHammerStory() {
      if (storyStarted || !storyTransition) return;
      storyStarted = true;
      hammerScene?.classList.add("is-storytelling");
      const timings = reduceStoryMotion
        ? [0, 100, 200, 300, 400]
        : [250, 1550, 3050, 5650, 7350];
      timings.forEach((delay, index) => {
        storyTimers.push(window.setTimeout(() => revealStoryLine(index), delay));
      });

      const fadeLastLineAt = reduceStoryMotion ? 250 : 4750;
      storyTimers.push(window.setTimeout(() => {
        storyLines[2]?.classList.add("is-fading");
      }, fadeLastLineAt));

      const revealHammerAt = reduceStoryMotion ? 850 : 10100;
      storyTimers.push(window.setTimeout(() => {
        storyTransition.classList.add("is-complete");
        storyTransition.setAttribute("aria-hidden", "true");
        hammerScene?.classList.add("hammer-revealed");
        hammerIntro?.classList.add("is-revealed");
        hammerArena?.classList.add("is-revealed");
        hammerInstruction?.classList.add("is-revealed");
      }, revealHammerAt));
    }

    if (hammerScene && storyTransition) {
      const storyObserver = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= 0.22)) {
          startHammerStory();
          storyObserver.disconnect();
        }
      }, { threshold: [0.22, 0.4] });
      storyObserver.observe(hammerScene);
    }
  }


  function toast(message) {
    const element = $("#toast");
    if (!element) return;

    element.textContent = message;
    element.classList.add("show");

    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => {
      element.classList.remove("show");
    }, 2800);
  }

  function updateProgress() {
    const count = RIDDLE_ORDER.filter(id => riddleState.solved.includes(id)).length;
    const countEl = $("#progressCount");
    const fill = $("#progressFill");

    if (countEl) {
      countEl.textContent = `${count} ИЗ 5 РАЗГАДАНО`;
    }

    if (fill) {
      fill.style.width = `${count * 20}%`;
    }

    $$("#progressSymbols span").forEach((el, i) => {
      el.classList.toggle(
        "done",
        !!RIDDLE_ORDER[i] && riddleState.solved.includes(RIDDLE_ORDER[i])
      );
    });

    const finalButton = $("#finalAccess");
    if (finalButton) finalButton.disabled = count !== 5;
    const challenge = $("#challenges");
    if (challenge) {
      challenge.classList.toggle("is-complete", count === 5);
      // Keep the five-stop route visible after the final answer; only close the active task.
      const detail = $(".puzzle-route-detail", challenge);
      if (count === 5 && detail) detail.hidden = true;
      $$("[data-route-open]", challenge).forEach((stop, index) => {
        const id = stop.dataset.routeOpen;
        const solved = riddleState.solved.includes(id);
        stop.classList.toggle("is-solved", solved);
        const status = $(".puzzle-map-copy small", stop);
        if (status) status.textContent = solved ? "ЗАВЕРШЕНО ✓" : "ОТКРЫТЬ ИСПЫТАНИЕ ↗";
        stop.setAttribute("aria-label", `Этап ${index + 1}: ${stop.querySelector(".puzzle-map-copy strong")?.textContent || id}${solved ? ", завершено" : ""}`);
      });
    }
    if (count === 5) renderCipher();
  }

  function openModal(kicker, title, body) {
    $("#modalKicker").textContent = kicker || "";
    $("#modalTitle").textContent = title || "";
    $("#modalBody").innerHTML = body || "";
    $("#detailModal").classList.add("visible");
    $("#detailModal").setAttribute("aria-hidden", "false");
  }

  function closeModal() {
    $("#detailModal").classList.remove("visible");
    $("#detailModal").setAttribute("aria-hidden", "true");
  }

  function photoMarkup(key, className = "memory-photo") {
    // Поддерживаем оба варианта:
    // 1) ключи загруженных в браузере файлов (например, "sight-0");
    // 2) прямые пути к изображениям в папке проекта (например, "assets/11.PNG").
    const isFilePath = typeof key === "string" &&
      /^(assets\/|\.\/|https?:\/\/)/i.test(key);
    const src = assets[key] || (isFilePath ? key : C.media?.[key]) || "";

    if (src) {
      return `<div class="${className}"><img src="${src}" alt="Фотография Хасана"></div>`;
    }

    return `
      <div class="${className}">
        <div class="photo-placeholder">
          <b>♡</b>
          <span>МЕСТО ДЛЯ ФОТО</span>
        </div>
      </div>`;
  }

  function uploadControl(label, accept, key) {
    return `
      <label class="upload-control">
        ${label}
        <input type="file" accept="${accept}" data-upload="${key}" hidden>
      </label>`;
  }

  function renderStats() {
    const root = $("#stats");
    if (!root) return;

    root.innerHTML = C.stats.map((s, i) => `
      <button class="stat-row" data-stat="${i}" type="button" aria-label="${s.name}: подробнее">
        <span class="stat-name">${s.name}</span>
        <span class="stat-meter" aria-hidden="true"><i style="--level:100%"></i></span>
      </button>
    `).join("");
  }

  function renderQualities() {
    const root = $("#noteGrid");
    if (!root) return;

    root.innerHTML = C.qualities.map((q, i) => `
      <article class="quality-card">
        <div class="quality-photo">${photoMarkup(q.photo, "quality-image")}</div>
        <div class="quality-copy">
          <span class="quality-index">${String(i + 1).padStart(2, "0")} / 05</span>
          <p class="eyebrow">${q.tag}</p>
          <h3>${q.title}</h3>
          <p>${q.text}</p>
          <p class="quality-caption">${q.caption}</p>
          ${uploadControl("＋ ДОБАВИТЬ ФОТО", "image/*", q.photo)}
        </div>
      </article>
    `).join("");
  }

  const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[ch]));

  // ПЯТЬ ГЛАВ И ИХ ИСХОДНЫЙ КОНТЕНТ

  function fingerprintSvg(side) {
    // Графика построена из органичных линий папиллярного узора:
    // не эллипсы и не пунктир, а непрерывные дуги с естественными окончаниями.
    const ridges = [];
    for (let i = 0; i < 17; i++) {
      const inset = i * 4.15;
      const left = 24 + inset * 0.72;
      const right = 176 - inset * 0.72;
      const top = 18 + inset * 0.78;
      const bottom = 208 - inset * 0.58;
      const crown = 8 + inset * 0.92;
      const wobble = (i % 3 - 1) * 1.6;
      // Каждая гряда — открытая арка с мягко загнутыми концами.
      ridges.push(`<path d="M ${left + 5} ${bottom - 8}
        C ${left - 2} ${bottom - 48}, ${left + 1 + wobble} ${top + 44}, 100 ${crown}
        C ${right - 1 + wobble} ${top + 42}, ${right + 3} ${bottom - 50}, ${right - 5} ${bottom - 8}" />`);
    }
    // Центральный завиток и короткие разветвляющиеся гряды делают рисунок
    // похожим на реальный петлевой отпечаток, а не на набор концентрических овалов.
    const core = [
      'M 68 139 C 57 111 68 77 96 67 C 124 58 146 79 145 105 C 144 128 126 145 105 143 C 87 141 79 126 84 111 C 88 99 102 94 113 101',
      'M 59 151 C 43 112 62 66 96 54 C 135 41 160 72 157 108 C 155 139 132 160 104 157',
      'M 78 153 C 65 130 69 103 86 88 C 105 71 132 81 137 103 C 141 121 128 137 111 137',
      'M 45 130 C 38 91 59 48 94 39',
      'M 155 145 C 174 119 174 83 159 59',
      'M 34 164 C 22 126 25 91 42 65',
      'M 166 166 C 184 137 185 103 177 79'
    ];
    const ink = '#29272a';
    const highlight = '#494449';
    const ridgeMarkup = ridges.map((d, i) => `<path d="${d.replace(/\s+/g, ' ')}" stroke="${i % 4 === 0 ? highlight : ink}" stroke-width="${i % 5 === 0 ? 2.15 : 1.75}"/>`).join('');
    const coreMarkup = core.map((d, i) => `<path d="${d}" stroke="${i % 3 === 0 ? highlight : ink}" stroke-width="1.8"/>`).join('');
    return `<svg class="fingerprint-svg" viewBox="0 0 200 230" aria-hidden="true" focusable="false">
      <g fill="none" stroke-linecap="round" stroke-linejoin="round">${ridgeMarkup}${coreMarkup}
        <path d="M 52 176 C 42 188 42 199 49 207 M 148 176 C 158 188 158 199 151 207" stroke="${ink}" stroke-width="1.7"/>
      </g>
    </svg>`;
  }

  function renderSenses() {
    const root = $("#senseList");
    if (!root) return;

    const audioTracks = C.audioTracks || [
      { id: "hasan", title: "ТВОЁ ПЕРВОЕ ГОЛОСОВОЕ", description: "Одно из первых сообщений, которое я до сих пор хочу сохранить.", src: "assets/audio/hasan-first-voice.mp3", tone: "plum" },
      { id: "mine", title: "МОЁ ПЕРВОЕ ГОЛОСОВОЕ", description: "Мой голос из того времени, когда мы только начинали узнавать друг друга.", src: "assets/audio/my-first-voice.mp3", tone: "rose" },
      { id: "song", title: "НАША ПЕСНЯ", description: "Музыка, которая теперь ассоциируется у меня с нами.", src: "assets/audio/our-song.mp3", tone: "record" }
    ];

    // Не позволяем одной повреждённой главе оборвать отрисовку всего раздела.
    // Данные проверяем отдельно, чтобы ошибка была видна в консоли, а не превращалась
    // в пустой экран после вводной части.
    const senseItems = Array.isArray(C.senses) ? C.senses : [];
    if (!senseItems.length) {
      console.error("Не удалось отрисовать «Пять чувств»: content.js не содержит массив senses.", C);
      root.innerHTML = '<p class="sense-render-error">Не удалось загрузить главы. Обнови страницу и проверь файл content.js.</p>';
      return;
    }

    root.innerHTML = senseItems.map(s => {
      try {
      // Состояние главы вычисляется до построения её визуального содержимого.
      // Это необходимо, в частности, для шаблона игры «Найди три отличия».
      const solved = riddleState.solved.includes(s.id);
      let content = "";

      if (s.kind === "photos") {
        const photos = [
          { src: "assets/F2.PNG", title: s.memories[0]?.title || "01", cls: "is-featured" },
          { src: "assets/F1.PNG", title: s.memories[1]?.title || "02", cls: "" },
          { src: "assets/F3.PNG", title: s.memories[2]?.title || "03", cls: "" }
        ];
        content = `<figure class="sight-memory-hero"><img src="assets/m4.JPG" alt="Совместное воспоминание — глава «Зрение»" loading="lazy"><figcaption>ТОТ САМЫЙ ВЗГЛЯД, С КОТОРОГО ВСЁ НАЧАЛОСЬ</figcaption></figure>
        <div class="sight-editorial-gallery">${photos.map(photo => `
          <figure class="sight-photo ${photo.cls}"><img src="${photo.src}" alt="${photo.title}" loading="lazy"><figcaption>${photo.title}</figcaption></figure>
        `).join("")}</div>
        <section class="spot-difference" data-spot-game>
          <div class="spot-difference-heading"><span>МАЛЕНЬКАЯ ПРОВЕРКА ВНИМАНИЯ</span><h4>НАЙДИ ТРИ ОТЛИЧИЯ</h4><p>В одной из версий фотографии спрятаны три небольших изменения. Нажимай на них на нижнем снимке.</p></div>
          <div class="spot-difference-pair">
            <figure><figcaption>ОРИГИНАЛ</figcaption><img src="assets/O1.jpg" alt="Оригинальная фотография" loading="lazy"></figure>
            <figure class="spot-target"><figcaption>НАЙДИ ОТЛИЧИЯ</figcaption><div class="spot-image-wrap"><img src="assets/O2.jpg" alt="Изменённая версия фотографии" loading="lazy">
              <button type="button" class="spot-hit ${riddleState.sightFound.includes(1) ? "is-found" : ""}" data-difference="1" style="--x:39.2%;--y:40.9%" aria-label="Найти первое отличие" ${riddleState.sightFound.includes(1) ? "disabled" : ""}></button>
              <button type="button" class="spot-hit ${riddleState.sightFound.includes(2) ? "is-found" : ""}" data-difference="2" style="--x:84.1%;--y:3.6%" aria-label="Найти второе отличие" ${riddleState.sightFound.includes(2) ? "disabled" : ""}></button>
              <button type="button" class="spot-hit ${riddleState.sightFound.includes(3) ? "is-found" : ""}" data-difference="3" style="--x:4.4%;--y:57.5%" aria-label="Найти третье отличие" ${riddleState.sightFound.includes(3) ? "disabled" : ""}></button>
            </div></figure>
          </div>
          <div class="spot-progress"><span>НАЙДЕНО</span><strong data-spot-count>${riddleState.sightFound.length}/3</strong></div>
          <p class="spot-feedback" data-spot-feedback aria-live="polite">${riddleState.solved.includes("sight") ? "Все три отличия найдены!" : riddleState.sightFound.length ? "Отличия сохранены. Продолжай искать." : "Найди все три отличия."}</p>
          ${solved ? `<div class="earned-letter"><span>ТВОЯ БУКВА</span><strong>${RIDDLE_LETTERS.sight}</strong></div>` : ''}
        </section>`;
      }

      if (s.id === "sound") {
        content = `
          <section class="riddle-panel sound-reverse-panel ${solved ? "is-solved" : ""}" data-riddle="sound">
            <div class="riddle-panel-top"><span class="riddle-index">АУДИОЗАГАДКА</span><span class="riddle-status">${solved ? "РАЗГАДАНО ✓" : "ПРИСЛУШАЙСЯ"}</span></div>
            <p class="eyebrow">Прислушайся…</p>
            <p class="riddle-intro">Я спрятала для тебя одно слово. Оно звучит немного необычно, поэтому придётся внимательно прислушаться. Включай запись и попробуй понять, что я сказала.</p>
            <div class="reverse-audio-player" data-reverse-audio>
              <button type="button" class="reverse-audio-toggle" data-audio-toggle="hearing-reversed" aria-label="Воспроизвести" disabled>▶</button>
              <div class="reverse-audio-body">
                <div class="reverse-audio-wave" aria-hidden="true">${Array.from({length:31},(_,i)=>`<i style="--bar:${18+((i*19+7)%72)}%"></i>`).join("")}</div>
                <input class="reverse-audio-seek" type="range" min="0" max="100" value="0" step="0.1" data-audio-seek="hearing-reversed" aria-label="Прогресс аудиозаписи" disabled>
                <div class="reverse-audio-times"><span data-audio-current="hearing-reversed">00:00</span><span data-audio-duration="hearing-reversed">00:00</span></div>
              </div>
              <audio preload="metadata" data-audio-element="hearing-reversed" src="assets/audio/hearing-reversed.mp3"></audio>
            </div>
            <p class="audio-missing reverse-audio-error" data-audio-missing="hearing-reversed" hidden>Не удалось загрузить аудиозапись. Проверь файл assets/audio/hearing-reversed.mp3.</p>
            ${solved ? `<p class="riddle-feedback is-correct" id="feedback-sound">Половиночка. ❤️ Думаю, ты и сам знаешь, почему именно это слово</p><div class="earned-letter"><span>ТВОЯ БУКВА</span><strong>${RIDDLE_LETTERS.sound}</strong></div>` : `<div class="riddle-answer-row"><input class="riddle-input" type="text" maxlength="40" autocomplete="off" spellcheck="false" placeholder="Какое слово ты услышал?" data-riddle-answer="sound"><button class="riddle-submit" type="button" data-riddle-check="sound">Проверить</button></div><p class="riddle-feedback" id="feedback-sound" aria-live="polite"></p>`}
          </section>`;
      }

      if (s.kind === "cards") {
        content = `
          <div class="cafe-scene">
            <div class="cafe-photo-art" aria-hidden="true"><div class="cafe-window-light"></div><div class="cafe-table"></div><div class="cafe-cup"><i></i></div><div class="cafe-dessert"><i></i><b></b></div><span class="cafe-caption">A SLOW MOMENT, JUST FOR US</span></div>
            <div class="cafe-scene-title"><span>МАЛЕНЬКАЯ ИСТОРИЯ О ЗАБОТЕ</span><h4>НАШ МАЛЕНЬКИЙ ЗАКАЗ</h4></div>
          </div>`;
      }

      if (s.kind === "letter") {
        content = `
          <section class="riddle-panel touch-photo-panel ${solved ? "is-solved" : ""}" data-riddle="touch">
            <div class="riddle-panel-top"><span class="riddle-index">МАЛЕНЬКОЕ ИСПЫТАНИЕ</span><span class="riddle-status">${solved ? "ВЫБРАНО ✓" : "ВЫБЕРИ ФОТОГРАФИЮ"}</span></div>
            <p class="eyebrow">Можно я кое-что спрошу? 🙊</p>
            <p class="riddle-intro">Из всех твоих объятий, прикосновений и маленьких привычек у меня есть одно особенно любимое место. Как думаешь, какое?</p>
            <div class="touch-collage-wrap" data-touch-collage>
              <img class="touch-collage-image" src="assets/images/touch-collage.jpg" alt="Коллаж из шести фотографий с моментами прикосновений" loading="eager" decoding="async">
              <svg class="touch-collage-map" viewBox="0 0 1536 1024" preserveAspectRatio="none" role="group" aria-label="Выбери одну из шести фотографий">
                <polygon points="32,0 590,0 600,265 92,530" data-touch-choice="top-left" tabindex="0" role="button" aria-label="Верхняя левая фотография"></polygon>
                <polygon points="520,0 1025,0 1020,530 515,480" data-touch-choice="top-middle" tabindex="0" role="button" aria-label="Верхняя центральная фотография"></polygon>
                <polygon points="1000,0 1536,0 1536,500 1020,550" data-touch-choice="top-right" tabindex="0" role="button" aria-label="Верхняя правая фотография"></polygon>
                <polygon points="70,500 570,480 560,970 100,980" data-touch-choice="bottom-left" tabindex="0" role="button" aria-label="Нижняя левая фотография"></polygon>
                <polygon points="550,500 1080,500 1060,1024 520,1024" data-touch-choice="bottom-middle" tabindex="0" role="button" aria-label="Нижняя центральная фотография"></polygon>
                <polygon points="1050,500 1480,480 1536,1024 1080,1024" data-touch-choice="bottom-right" tabindex="0" role="button" aria-label="Нижняя правая фотография"></polygon>
              </svg>
            </div>
            <p class="touch-collage-feedback riddle-feedback ${solved ? "is-correct" : ""}" data-touch-feedback aria-live="polite">${solved ? "Дааа, именно там. Теперь ты знаешь ещё один мой маленький секрет ❤️" : "Выбери фотографию и нажми «Проверить»."}</p>
            ${solved ? `<div class="earned-letter"><span>ТВОЯ БУКВА</span><strong>${RIDDLE_LETTERS.touch}</strong></div>` : `<button class="riddle-submit touch-collage-submit" type="button" data-touch-verify disabled>Проверить</button>`}
          </section>`;
      }

      if (s.id === "scent") {
        content = `
          <section class="riddle-panel scent-search-panel ${solved ? "is-solved" : ""}" data-riddle="scent">
            <div class="riddle-panel-top"><span class="riddle-index">ВИЗУАЛЬНЫЙ ПОИСК</span><span class="riddle-status">${solved ? "НАЙДЕНО ✓" : "ИЩИ ВНИМАТЕЛЬНО"}</span></div>
            <p class="eyebrow">С чем ты у меня ассоциируешься?</p>
            <p class="riddle-intro">У каждого человека есть свой запах, который почему-то остаётся в памяти. Я тоже связала тебя с одним из них. Посмотри внимательно на картинку — найдёшь его?</p>
            <div class="scent-search-image-wrap" data-scent-search>
              <img class="scent-search-image" src="assets/images/scent-search.jpg" alt="Множество предметов, связанных с разными ароматами" loading="eager" decoding="async">
              <button type="button" class="scent-coffee-hit" data-scent-coffee aria-label="Выбрать предмет на картинке" ${solved ? "disabled" : ""}></button>
              ${solved ? '<span class="scent-coffee-found" aria-hidden="true">✓</span>' : ""}
            </div>
            <p class="riddle-feedback ${solved ? "is-correct" : ""}" id="feedback-scent" aria-live="polite">${solved ? "Кофе. Теперь ты знаешь, какой аромат напоминает мне о тебе ☕" : ""}</p>
            ${solved ? `<div class="earned-letter"><span>ТВОЯ БУКВА</span><strong>${RIDDLE_LETTERS.scent}</strong></div>` : ""}
          </section>`;
      }

      const riddle = RIDDLES[s.id];
      const tasteReceipt = s.id === "taste" ? `
        <div class="cafe-receipt">
          <div class="receipt-top"><span>МАЛЕНЬКИЕ РАДОСТИ · ОСОБЕННЫЙ ЗАКАЗ</span></div>
          <div class="receipt-rule"></div>
          <div class="receipt-rule receipt-dashed"></div><h4>КАКОЙ ЕДОЙ Я УГОСТИЛА ТЕБЯ ВПЕРВЫЕ?</h4>
          ${renderRiddleControl(s.id, solved)}
          <button class="riddle-hint" type="button" data-hint="taste">ПОДСКАЗКА</button>
          <p class="riddle-feedback" id="feedback-taste" aria-live="polite">${solved ? RIDDLES.taste.success : ""}</p>
          ${solved ? `<div class="earned-letter receipt-earned"><span>ТВОЯ БУКВА</span><strong>${RIDDLE_LETTERS.taste}</strong></div><div class="receipt-stamp">ОПЛАЧЕНО · ✓</div><p class="receipt-after">Кажется, у этого заказа есть кое-что поважнее цены. Мне всегда нравилось, что ты умел радовать меня такими простыми вещами.</p>` : ''}
        </div>` : "";
      const standardRiddle = ["taste", "sight", "sound", "touch", "scent"].includes(s.id) ? "" : `
        ${s.id === "touch" ? '<div class="touch-braille-label">МАЛЕНЬКОЕ ИСПЫТАНИЕ · ШРИФТ БРАЙЛЯ</div>' : ''}
        <section class="riddle-panel ${solved ? "is-solved" : ""}" data-riddle="${s.id}">
          <div class="riddle-panel-top"><span class="riddle-index">СЕКРЕТНЫЙ УРОВЕНЬ</span><span class="riddle-status">${solved ? "РАЗГАДАНО ✓" : "ОЖИДАЕТ РЕШЕНИЯ"}</span></div>
          <p class="eyebrow">${riddle.title}</p><p class="riddle-intro">${riddle.intro}</p><h4 class="riddle-question">${riddle.question}</h4>
          ${renderRiddleControl(s.id, solved)}
          <button class="riddle-hint" type="button" data-hint="${s.id}">ПОЛУЧИТЬ ПОДСКАЗКУ</button>
          <p class="riddle-feedback" id="feedback-${s.id}" aria-live="polite">${solved ? riddle.success : ""}</p>
          ${solved ? `<div class="earned-letter"><span>ТВОЯ БУКВА</span><strong>${RIDDLE_LETTERS[s.id]}</strong></div>` : ""}
        </section>`;

      return `
        <article class="sense-chapter sense-${s.id}" id="chapter-${s.id}">
          <div class="sense-number">${s.number}</div><div class="sense-main">
            <div class="sense-heading"><div><p class="eyebrow">${s.theme}</p><h3>${s.name}</h3>${s.tagline ? `<p class="sense-tagline">${s.tagline}</p>` : ""}</div><span class="sense-symbol">${s.symbol}</span></div>
            <p class="sense-description" ${s.description ? "" : "hidden"}>${s.description}</p><div class="sense-content">${content}</div>
            ${tasteReceipt}${standardRiddle}
          </div>
        </article>`;
      } catch (error) {
        console.error(`Ошибка при отрисовке главы «${s?.id || "без id"}»:`, error);
        return `<article class="sense-chapter sense-render-error"><div class="sense-number">${s?.number || "—"}</div><div class="sense-main"><div class="sense-heading"><h3>${s?.name || "Глава"}</h3></div><p>Не удалось отобразить эту главу. Остальные задания доступны ниже.</p></div></article>`;
      }
    }).join("") + `
      <div class="unlock-final"><p class="eyebrow">КОГДА БУДУТ СОБРАНЫ ВСЕ ПЯТЬ БУКВ</p><h3>ОСТАЛОСЬ<br><em>КОЕ-ЧТО ЕЩЁ.</em></h3><button class="button button-light" id="finalAccess" ${riddleState.solved.length === 5 ? "" : "disabled"}>ПЕРЕЙТИ К ШИФРУ ↗</button></div>`;

    buildChapterGalleries();
    setupAudioPlayers();
    setupTouchScene();
    setupScentScene();
    updateProgress();
  }

  function buildChapterGalleries() {
    const senses = $("#senses");
    const list = $("#senseList");
    if (!senses || !list) return;

    const priorPuzzleIndex = Number($("#challenges .puzzle-gallery")?.dataset.active || 0);
    $("#chapterTransition")?.remove();
    $("#challenges")?.remove();
    $("#senseGallery")?.remove();
    const articles = $$(".sense-chapter", list);
    const progress = $(".progress", senses);
    if (progress) progress.remove();

    // Пять чувств теперь представлены единым редакционным маршрутом,
    // а не пятью перелистываемыми карточками.
    const gallery = document.createElement("section");
    gallery.id = "senseGallery";
    gallery.className = "sense-route";
    gallery.setAttribute("aria-label", "Пять чувств — единый маршрут нашей истории");
    gallery.innerHTML = `
      <div class="sense-route-heading">
        <p class="eyebrow">ПЯТЬ ЧУВСТВ · ОДНА ИСТОРИЯ</p>
        <h3>ПЯТЬ МОМЕНТОВ,<br><em>КОТОРЫЕ Я ЧУВСТВУЮ.</em></h3>
        <p>Каждое чувство хранит свою часть нашей истории.</p>
      </div>
      <div class="sense-route-track" aria-label="Пять чувств — единый иллюстрированный путь">
        <svg class="sense-route-line" viewBox="0 0 1000 1500" preserveAspectRatio="none" aria-hidden="true">
          <path d="M455 105 C250 145 205 205 240 285 C275 365 690 350 755 455 C820 560 330 575 245 690 C160 805 690 830 760 940 C830 1050 340 1080 245 1195 C150 1310 360 1370 455 1425" />
        </svg>
      </div>
    `;
    const track = gallery.querySelector(".sense-route-track");
    const puzzleNodes = [];
    articles.forEach((article, index) => {
      const id = article.id.replace("chapter-", "");
      const puzzle = article.querySelector(id === "sight" ? "[data-spot-game]" : id === "taste" ? ".cafe-receipt" : ".riddle-panel");
      if (puzzle) { puzzleNodes.push({id, node:puzzle}); puzzle.remove(); }
      // На маршруте пяти чувств оставляем только номер, тему, название,
      // символ и авторский текст. Фото/аудио/вложения не входят в эту композицию.
      article.querySelector(".sense-content")?.remove();
      article.querySelector(".sense-heading .sense-tagline")?.remove();
      article.classList.add("sense-route-step", index % 2 === 0 ? "route-left" : "route-right");
      article.dataset.routeStep = String(index + 1);
      track.appendChild(article);
    });
    list.before(gallery);
    gallery.appendChild(track);
    list.hidden = true;

    const transition = document.createElement("section");
    transition.className = "scene chapter-transition";
    transition.id = "chapterTransition";
    if (riddleState.sensesOpened || riddleState.solved.length) transition.classList.add("opened");
    transition.innerHTML = `<div class="chapter-transition-inner"><p class="eyebrow">ГЛАВА II · ТВОЙ ХОД</p><span class="transition-mark">✦</span><h2>А ТЕПЕРЬ —<br><em>ТВОЯ ОЧЕРЕДЬ.</em></h2><p>Ты увидел пять чувств. Теперь попробуй разгадать, что скрывается за каждым из них.</p><p>Пройди все задания, собери пять букв — и откроешь следующую главу.</p><button type="button" class="text-link" id="beginChallenges">ПЕРЕЙТИ К ИСПЫТАНИЯМ →</button></div>`;
    senses.after(transition);

    const challenge = document.createElement("section");
    challenge.className = "scene challenge-gallery";
    challenge.id = "challenges";
    if (riddleState.sensesOpened || riddleState.solved.length) challenge.classList.add("opened");
    challenge.innerHTML = `<div class="challenge-heading"><p class="eyebrow">ГЛАВА II · ПЯТЬ ИСПЫТАНИЙ</p><h2>СОБЕРИ ПЯТЬ <em>БУКВ.</em></h2><p>Пройди пять небольших испытаний, чтобы открыть следующую часть истории.</p></div><div class="progress challenge-progress"><div><span>ТВОЯ ИСТОРИЯ</span><b id="progressCount">0 ИЗ 5 РАЗГАДАНО</b></div><div class="progress-track"><i id="progressFill"></i></div><div class="progress-numbers" id="progressSymbols"><span>01</span><span>02</span><span>03</span><span>04</span><span>05</span></div></div><div class="unlock-final"><p class="eyebrow">КОГДА БУДУТ СОБРАНЫ ВСЕ ПЯТЬ БУКВ</p><h3>ОСТАЛОСЬ<br><em>КОЕ-ЧТО ЕЩЁ.</em></h3><button class="button button-light" id="finalAccess" ${riddleState.solved.length === 5 ? "" : "disabled"}>ПЕРЕЙТИ К ШИФРУ ↗</button></div></section>`;
    transition.after(challenge);
    const puzzleNames = {sight:"ЗРЕНИЕ",sound:"ЗВУК",taste:"ВКУС",touch:"ПРИКОСНОВЕНИЕ",scent:"ЗАПАХ"};
    const puzzleIcons = {sight:"◉",sound:"∿",taste:"✧",touch:"♡",scent:"⋆"};
    const order = ["sight","sound","taste","touch","scent"];
    const map = document.createElement("div");
    map.className = "puzzle-route-map";
    map.setAttribute("aria-label", "Карта пяти испытаний");
    map.innerHTML = `
      <svg class="puzzle-map-line" viewBox="0 0 1000 920" preserveAspectRatio="none" aria-hidden="true">
        <path d="M500 42 C650 92 670 170 500 218 C330 266 320 350 500 398 C680 446 680 530 500 578 C320 626 330 710 500 758 C620 792 610 842 500 878" />
      </svg>
      <div class="puzzle-map-stops"></div>
    `;
    const stops = map.querySelector(".puzzle-map-stops");
    const storage = document.createElement("div");
    storage.className = "puzzle-route-storage";
    storage.hidden = true;
    const detail = document.createElement("section");
    detail.className = "puzzle-route-detail";
    detail.hidden = true;
    detail.innerHTML = `<div class="puzzle-route-detail-top"><span class="eyebrow">ТВОЁ ИСПЫТАНИЕ</span><button type="button" class="puzzle-route-close" aria-label="Свернуть задание">СВЕРНУТЬ ↑</button></div><div class="puzzle-route-detail-content"></div>`;

    order.forEach((id,index) => {
      const entry = puzzleNodes.find(x=>x.id===id);
      const solved = riddleState.solved.includes(id);
      const side = index % 2 === 0 ? "route-left" : "route-right";
      const stop = document.createElement("button");
      stop.type = "button";
      stop.className = `puzzle-map-stop ${side} ${solved ? "is-solved" : ""}`;
      stop.dataset.routeOpen = id;
      stop.setAttribute("aria-expanded", "false");
      stop.innerHTML = `
        <span class="puzzle-map-copy"><span class="puzzle-map-kicker">ЭТАП 0${index+1}</span><strong>${puzzleNames[id]}</strong><small>${solved ? "ЗАВЕРШЕНО ✓" : "ОТКРЫТЬ ИСПЫТАНИЕ ↗"}</small></span>
        <span class="puzzle-map-point"><i>${String(index+1).padStart(2,"0")}</i><b>${puzzleIcons[id]}</b></span>
      `;
      stops.appendChild(stop);
      if (entry?.node) {
        entry.node.dataset.routePuzzle = id;
        storage.appendChild(entry.node);
      }
    });

    const mapIntro = challenge.querySelector(".challenge-heading");
    mapIntro.insertAdjacentHTML("afterend", `<p class="puzzle-map-instruction">Выбери точку на маршруте. Каждое испытание откроет одну букву.</p>`);
    const progressBar = challenge.querySelector(".challenge-progress");
    if (progressBar) mapIntro.after(progressBar);
    (progressBar || mapIntro).after(map);
    map.after(detail);
    detail.after(storage);

    function closeRoutePuzzle() {
      const current = detail.querySelector("[data-route-puzzle]");
      if (current) storage.appendChild(current);
      detail.hidden = true;
      stops.querySelectorAll("[data-route-open]").forEach(button => {
        button.setAttribute("aria-expanded", "false");
        button.classList.remove("is-active");
      });
    }

    challenge.addEventListener("click", event => {
      const close = event.target.closest(".puzzle-route-close");
      if (close) { closeRoutePuzzle(); return; }
      const trigger = event.target.closest("[data-route-open]");
      if (!trigger) return;
      const id = trigger.dataset.routeOpen;
      const puzzle = storage.querySelector(`[data-route-puzzle="${id}"]`);
      if (!puzzle) return;
      closeRoutePuzzle();
      detail.querySelector(".puzzle-route-detail-content").appendChild(puzzle);
      detail.hidden = false;
      trigger.setAttribute("aria-expanded", "true");
      trigger.classList.add("is-active");
      detail.dataset.activePuzzle = id;
      detail.scrollIntoView({behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",block:"center"});
    });

    function activateRoute() {
      challenge.scrollIntoView({behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",block:"start"});
    }
    $("#beginChallenges")?.addEventListener("click", activateRoute);

  }

  function formatAudioTime(seconds) {
    if (!Number.isFinite(seconds)) return "00:00";
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function setupAudioPlayers() {
    const tracks = $$('[data-audio-element]');
    tracks.forEach(audio => {
      const id = audio.dataset.audioElement;
      const play = $(`[data-audio-toggle="${id}"]`);
      const seek = $(`[data-audio-seek="${id}"]`);
      const current = $(`[data-audio-current="${id}"]`);
      const duration = $(`[data-audio-duration="${id}"]`);
      const missing = $(`[data-audio-missing="${id}"]`);
      const ready = () => {
        if (!Number.isNaN(audio.duration) && audio.duration > 0) {
          play.disabled = false; seek.disabled = false;
          duration.textContent = formatAudioTime(audio.duration);
          missing.hidden = true;
        }
      };
      audio.addEventListener("loadedmetadata", ready);
      audio.addEventListener("durationchange", ready);
      audio.addEventListener("timeupdate", () => {
        current.textContent = formatAudioTime(audio.currentTime);
        if (Number.isFinite(audio.duration) && audio.duration > 0) seek.value = (audio.currentTime / audio.duration) * 100;
      });
      const playerShell = audio.closest(".audio-story-track, .reverse-audio-player");
      audio.addEventListener("play", () => { play.textContent = "Ⅱ"; play.setAttribute("aria-label", "Пауза"); playerShell?.classList.add("is-playing"); });
      const stop = () => { play.textContent = "▶"; play.setAttribute("aria-label", "Воспроизвести"); playerShell?.classList.remove("is-playing"); };
      audio.addEventListener("pause", stop); audio.addEventListener("ended", stop);
      audio.addEventListener("error", () => { play.disabled = true; seek.disabled = true; missing.hidden = false; });
      if (audio.readyState >= 1) ready();
      if (audio.error || !audio.currentSrc) missing.hidden = false;
      play.addEventListener("click", async () => {
        if (audio.paused) {
          tracks.forEach(other => { if (other !== audio) other.pause(); });
          try { await audio.play(); } catch (_) { missing.hidden = false; }
        } else audio.pause();
      });
      seek.addEventListener("input", () => { if (Number.isFinite(audio.duration)) audio.currentTime = (Number(seek.value) / 100) * audio.duration; });
    });
  }

  function setupTouchScene() {
    const stage = $("[data-touch-collage]");
    if (!stage) return;
    const panel = stage.closest('[data-riddle="touch"]');
    const feedback = $("[data-touch-feedback]", panel);
    const verify = $("[data-touch-verify]", panel);
    const solved = riddleState.solved.includes("touch");
    let selected = solved ? "bottom-right" : "";
    const choices = $$("[data-touch-choice]", stage);
    const selectChoice = polygon => {
      if (!polygon) return;
      selected = polygon.dataset.touchChoice;
      choices.forEach(item => item.classList.toggle("is-selected", item === polygon));
      if (verify) verify.disabled = false;
      if (!solved && feedback) {
        feedback.textContent = "Выбор сделан. Если хочешь, можешь выбрать другую фотографию.";
        feedback.className = "touch-collage-feedback riddle-feedback";
      }
    };
    choices.forEach(polygon => {
      polygon.addEventListener("click", () => selectChoice(polygon));
      polygon.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          selectChoice(polygon);
        }
      });
    });
    if (solved) {
      const correct = choices.find(item => item.dataset.touchChoice === "bottom-right");
      if (correct) correct.classList.add("is-selected", "is-correct");
      return;
    }
    verify?.addEventListener("click", () => {
      if (!selected) return;
      if (selected !== "bottom-right") {
        if (feedback) {
          feedback.textContent = "Не угадал 🙊 Попробуй ещё";
          feedback.className = "touch-collage-feedback riddle-feedback is-wrong";
        }
        return;
      }
      choices.forEach(item => item.classList.toggle("is-correct", item.dataset.touchChoice === "bottom-right"));
      if (feedback) {
        feedback.textContent = "Дааа, именно там. Теперь ты знаешь ещё один мой маленький секрет ❤️";
        feedback.className = "touch-collage-feedback riddle-feedback is-correct";
      }
      solveRiddle("touch");
    });
  }

  function setupScentScene() {
    const imageStage = $(`[data-scent-search]`);
    if (!imageStage) return;
    const coffee = $(`[data-scent-coffee]`, imageStage);
    const feedback = $("#feedback-scent");
    coffee?.addEventListener("click", () => {
      if (riddleState.solved.includes("scent")) return;
      imageStage.classList.add("is-found");
      if (feedback) {
        feedback.textContent = "Кофе. Теперь ты знаешь, какой аромат напоминает мне о тебе ☕";
        feedback.className = "riddle-feedback is-correct";
      }
      solveRiddle("scent");
    });
    imageStage.addEventListener("click", event => {
      if (event.target.closest("[data-scent-coffee]")) return;
      if (riddleState.solved.includes("scent")) return;
      if (feedback) {
        feedback.textContent = "Не этот аромат… Попробуй ещё раз";
        feedback.className = "riddle-feedback is-wrong";
      }
    });
  }

  function renderRiddleControl(id, solved) {
    if (solved) {
      return `<p class="riddle-already-solved">ЭТА ЗАГАДКА УЖЕ РАЗГАДАНА. БУКВА СОХРАНЕНА.</p>`;
    }

    const placeholders = {
      sound: "ВВЕДИ БУКВУ",
      taste: "ВВЕДИ ОТВЕТ",
      touch: "ВВЕДИ БУКВУ",
      scent: "ВВЕДИ ОТВЕТ"
    };

    return `
      <div class="riddle-answer-row">
        <input
          class="riddle-input"
          type="text"
          maxlength="30"
          autocomplete="off"
          spellcheck="false"
          placeholder="${placeholders[id]}"
          data-riddle-answer="${id}"
        >
        <button class="riddle-submit" type="button" data-riddle-check="${id}">ПРОВЕРИТЬ ↗</button>
      </div>`;
  }

  function normalizeAnswer(value) {
    return String(value || "")
      .trim()
      .toLocaleLowerCase("ru-RU")
      .replace(/ё/g, "е")
      .replace(/\s+/g, " ");
  }

  function solveRiddle(id) {
    if (!RIDDLE_ORDER.includes(id) || riddleState.solved.includes(id)) return;

    riddleState.solved.push(id);
    saveRiddles();

    renderSenses();
    toast(`Буква «${RIDDLE_LETTERS[id]}» найдена.`);

    // renderSenses rebuilds the chapter DOM, including the five-stop route.
    // Return the visitor to that freshly rendered route after every solved riddle.
    requestAnimationFrame(() => {
      const route = document.querySelector("#challenges .puzzle-route-map");
      if (!route) return;
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      route.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    });
  }

  function checkTextAnswer(id) {
    const input = $(`[data-riddle-answer="${id}"]`);
    const feedback = $(`#feedback-${id}`);
    if (!input || !feedback) return;

    const value = normalizeAnswer(input.value);
    const correct = RIDDLES[id].answer.some(answer => normalizeAnswer(answer) === value);

    if (!value) {
      feedback.textContent = "Сначала введи ответ.";
      feedback.className = "riddle-feedback is-wrong";
      return;
    }

    if (correct) {
      solveRiddle(id);
    } else {
      feedback.textContent = id === "sound" ? "Не совсем… Послушай ещё раз ❤️" : "Пока неверно. Попробуй ещё раз или воспользуйся подсказкой.";
      feedback.className = "riddle-feedback is-wrong";
    }
  }

  const scentSequences = new Map();

  function checkScentSequence() {
    const sequence = scentSequences.get("scent") || [];
    const feedback = $("#feedback-scent");

    if (sequence.length !== 3) {
      if (feedback) {
        feedback.textContent = "Нужно выбрать все три ноты.";
        feedback.className = "riddle-feedback is-wrong";
      }
      return;
    }

    const correct = ["citrus", "floral", "wood"];
    const isCorrect = sequence.every((value, index) => value === correct[index]);

    if (isCorrect) {
      solveRiddle("scent");
    } else if (feedback) {
      feedback.textContent = "Композиция не складывается. Попробуй другой порядок.";
      feedback.className = "riddle-feedback is-wrong";
    }
  }

  function renderCipher() {
    if (riddleState.solved.length !== 5) return;

    const root = $("#challenges");
    if (!root) return;

    let cipher = $("#riddleCipher");
    if (cipher) return;

    cipher = document.createElement("section");
    cipher.className = "riddle-cipher";
    cipher.id = "riddleCipher";

    cipher.innerHTML = `
      <p class="eyebrow">ПОСЛЕДНЕЕ ИСПЫТАНИЕ</p>
      <h2>СОБЕРИ <em>СООБЩЕНИЕ.</em></h2>
      <p class="cipher-description">
        Пять глав — пять букв. Вспомни порядок, в котором ты проходил чувства,
        и собери слово.
      </p>
      <div class="cipher-letters" aria-label="Пять букв">
        ${RIDDLE_ORDER.map((id, index) => `
          <div class="cipher-letter">
            <span>ГЛАВА 0${index + 1}</span>
            <b>${RIDDLE_LETTERS[id]}</b>
          </div>
        `).join("")}
      </div>
      <div class="cipher-inputs" aria-label="Поле для пяти букв">
        ${CODE_ORDER.map((_, index) => `
          <input
            class="cipher-input"
            type="text"
            maxlength="1"
            autocomplete="off"
            autocapitalize="characters"
            aria-label="Буква ${index + 1}"
            data-cipher-index="${index}"
          >
        `).join("")}
      </div>
      <button class="riddle-submit cipher-submit" type="button" id="checkCipher">РАСШИФРОВАТЬ ↗</button>
      <p class="riddle-feedback" id="cipherFeedback" aria-live="polite"></p>
    `;

    root.appendChild(cipher);
  }

  function checkCipher() {
    const inputs = $$(".cipher-input");
    const entered = inputs.map(input => normalizeAnswer(input.value).toUpperCase()).join("");
    const feedback = $("#cipherFeedback");

    if (entered.length !== 5) {
      feedback.textContent = "Заполни все пять ячеек.";
      feedback.className = "riddle-feedback is-wrong";
      return;
    }

    if (entered === FINAL_CODE) {
      riddleState.unlocked = true;
      riddleState.sensesOpened = true;
      saveRiddles();
      openSecretChapter(true);
    } else {
      feedback.textContent = "Пока не получилось. Проверь порядок букв.";
      feedback.className = "riddle-feedback is-wrong";
    }
  }

  function openSecretChapter(shouldScroll = true) {
    const letter = document.getElementById("letter");
    if (!letter) return;

    // Снимаем все возможные состояния блокировки секции.
    letter.hidden = false;
    letter.removeAttribute("hidden");
    letter.classList.remove("locked", "is-locked", "is-hidden");
    letter.classList.add("opened", "visible", "active", "is-active", "is-unlocked");
    letter.style.setProperty("display", "block", "important");
    letter.style.setProperty("visibility", "visible", "important");
    letter.style.setProperty("opacity", "1", "important");
    letter.style.setProperty("pointer-events", "auto", "important");

    if (shouldScroll) {
      // Дожидаемся обновления раскладки, чтобы Safari прокрутил уже открытый блок.
      requestAnimationFrame(() => {
        letter.scrollIntoView({
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
          block: "start"
        });
      });
      toast("Шифр разгадан. Открыто личное письмо.");
    }
  }

  function restoreRiddleState() {
    if (riddleState.sensesOpened || riddleState.solved.length) {
      riddleState.sensesOpened = true;
      const sensesSection = document.getElementById("senses");
      if (sensesSection) {
        sensesSection.hidden = false;
        sensesSection.classList.add("is-unlocked", "opened");
      }
      renderSenses();
    }
    if (riddleState.solved.length === 5) renderCipher();
    const letterSection = document.getElementById("letter");
    if (letterSection) {
      letterSection.hidden = !riddleState.unlocked;
      if (riddleState.unlocked && riddleState.solved.length === 5) {
        letterSection.removeAttribute("hidden");
        letterSection.classList.add("opened", "visible", "active", "is-active", "is-unlocked");
        letterSection.style.setProperty("display", "block", "important");
        letterSection.style.setProperty("visibility", "visible", "important");
      }
    }
    if (riddleState.unlocked && riddleState.solved.length === 5) openSecretChapter(false);
  }

  function compressImage(file, maxSide = 1500, quality = 0.78) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onerror = reject;

      reader.onload = () => {
        const image = new Image();

        image.onerror = reject;

        image.onload = () => {
          const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
          const canvas = document.createElement("canvas");

          canvas.width = Math.round(image.width * scale);
          canvas.height = Math.round(image.height * scale);

          const ctx = canvas.getContext("2d");
          ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

          resolve(canvas.toDataURL("image/jpeg", quality));
        };

        image.src = reader.result;
      };

      reader.readAsDataURL(file);
    });
  }

  async function handleUpload(input) {
    const file = input.files?.[0];
    if (!file) return;

    const key = input.dataset.upload;

    try {
      if (file.type.startsWith("image/")) {
        const data = await compressImage(file);

        if (key.endsWith("-upload")) {
          const chapter = key.replace("-upload", "");
          const oldIndex = Object.keys(assets).filter(
            k => k.startsWith(`${chapter}-`) && k !== key
          );
          const nextIndex = oldIndex.length;

          assets[`${chapter}-${Math.min(nextIndex, 2)}`] = data;
        } else {
          assets[key] = data;
        }
      } else if (file.type.startsWith("audio/")) {
        if (file.size > 8 * 1024 * 1024) {
          toast("Аудиофайл слишком большой. Выбери файл до 8 МБ.");
          return;
        }

        assets.audio = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });

        assets.audioName = file.name;
      } else {
        toast("Этот формат файла не поддерживается.");
        return;
      }

      if (!saveAssets()) return;

      if (key === "audio" || currentScene === "senses") {
        renderSenses();
      } else if (currentScene === "admire") {
        renderQualities();
      } else {
        applyFixedPhotos();
      }

      toast("Материал сохранён в этом браузере.");
    } catch (error) {
      console.error(error);
      toast("Не удалось загрузить файл. Попробуй другой.");
    } finally {
      input.value = "";
    }
  }

  function applyFixedPhotos() {
    $$("[data-photo]").forEach(element => {
      const key = element.dataset.photo;
      const src = assets[key] || C.media?.[key] || "";

      if (src) {
        element.innerHTML = `<img src="${src}" alt="Фотография Хасана">`;
      }
    });
  }

  function reset() {
    if (!confirm("Начать обе главы сначала? Весь прогресс, разблокировка второй главы и найденные буквы будут сброшены. Загруженные фотографии и аудио останутся сохранёнными.")) {
      return;
    }

    riddleState = {
      solved: [],
      sightFound: [],
      sensesOpened: false,
      unlocked: false,
      hammerDone: false
    };
    scentSequences.clear();

    localStorage.removeItem(STATE_KEY);
    localStorage.removeItem(CHAPTER_TWO_KEY);
    localStorage.removeItem(LEGACY_PROGRESS_KEY);
    localStorage.removeItem(LEGACY_RIDDLE_KEY);

    if (beginButton) {
      beginButton.innerHTML = 'ЭТА ИСТОРИЯ О ТЕБЕ <span>↓</span>';
    }

    $("#riddleCipher")?.remove();
    $("#secretChapter")?.remove();

    scenes.forEach((sceneId, index) => {
      const section = document.getElementById(sceneId);
      if (!section) return;
      section.classList.remove("locked", "opened", "active", "is-unlocked");
    });
    const sensesSection = document.getElementById("senses");
    const finalSection = document.getElementById("letter");
    if (sensesSection) sensesSection.hidden = true;
    if (finalSection) finalSection.hidden = true;
    window.location.reload();
  }

  // ОСНОВНЫЕ КНОПКИ И НАВИГАЦИЯ

  const beginButton = $("#beginBtn");
  beginButton?.addEventListener("click", () => showScene("profile"));

  $$("[data-next]").forEach(button => {
    button.addEventListener("click", () => showScene(button.dataset.next));
  });

  $$("[data-home]").forEach(link => {
    link.addEventListener("click", event => {
      event.preventDefault();
      showScene("welcome");
    });
  });

  const beliefEnvelope = $("#beliefEnvelope");
  $("#creatorHighlightsCard")?.addEventListener("click", () => {
    if (!riddleState.hammerDone) { toast("Сначала подними Мьёльнир."); return; }
    if (beliefEnvelope) { beliefEnvelope.hidden = false; document.body.classList.add("belief-envelope-open"); }
  });
  $("#closeBeliefEnvelope")?.addEventListener("click", () => {
    if (IS_CHAPTER_TWO || !riddleState.hammerDone) return;
    personalMessageCompleted = true;
    try { localStorage.setItem(CHAPTER_TWO_KEY, "yes"); persistState(); }
    catch (error) { toast("Не удалось сохранить переход. Разреши сохранение данных в браузере."); return; }
    if (beliefEnvelope) beliefEnvelope.hidden = true;
    document.body.classList.remove("belief-envelope-open");
    window.location.assign("chapter-two.html");
  });
  $("#openSensesButton")?.addEventListener("click", () => showScene("senses"));
  $("#openSensesFromLetter")?.addEventListener("click", () => showScene("senses"));

  $("#restartTop")?.addEventListener("click", reset);
  $("#restartFinal")?.addEventListener("click", reset);

  // Глава «О том, что я чувствую» всегда закрыта при загрузке.
  // Её можно открыть только после явного прочтения личного послания.
  const sensesSectionInitial = document.getElementById("senses");
  if (IS_CHAPTER_TWO && sensesSectionInitial) {
    riddleState.sensesOpened = true;
    sensesSectionInitial.hidden = false;
    sensesSectionInitial.classList.add("is-unlocked", "opened");
    $("#challenges")?.classList.add("opened");
    persistState();
  } else if (sensesSectionInitial) sensesSectionInitial.hidden = true;
  const finalSectionInitial = document.getElementById("letter");
  if (finalSectionInitial && !riddleState.unlocked) finalSectionInitial.hidden = true;

  // Ненавязчивое появление крупных элементов при обычной прокрутке.
  const revealTargets = $$(".scene h2, .scene h3, .scene .profile-hero, .scene .stats-section, .scene .quality-list, .scene .sense-chapter, .scene .personal-letter, .scene .letter-opening");
  revealTargets.forEach(element => element.classList.add("scroll-reveal"));
  if ("IntersectionObserver" in window) {
    const revealObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -5% 0px" });
    revealTargets.forEach(element => revealObserver.observe(element));
  } else {
    revealTargets.forEach(element => element.classList.add("is-visible"));
  }

  // МЬЁЛЬНИР: удержание, непрерывный shared-element переход и сохранённое состояние.
  (() => {
    const control = $("#mjolnirControl");
    if (!control) return;

    const arena = $("#hammerArena");
    const fill = $("#chargeFill");
    const caption = $("#chargeCaption");
    const instruction = $("#hammerInstruction");
    const styleScene = $("#style");
    const stylePerson = $("#style .style-person");
    const styleImage = $("#style .style-person img");
    const initialPortraitSrc = "assets/hasan-thor-before-hammer.PNG";
    const landedPortraitSrc = "assets/hasan-thor-cutout.png";
    // Preload the landed portrait as soon as this scene initializes, not at impact.
    // This keeps the photo ready before the hammer arrives and avoids a gray/dim frame
    // while a slow second network request is in progress.
    function preloadPortrait(src, maxAttempts = 8) {
      return new Promise(resolve => {
        let attempt = 0;
        const delays = [0, 350, 700, 1200, 1800, 2600, 3600, 5000];
        let settled = false;
        const finish = image => {
          if (settled) return;
          settled = true;
          resolve(image);
        };
        const tryLoad = () => {
          attempt += 1;
          const image = new Image();
          image.decoding = "async";
          image.onload = async () => {
            try { if (image.decode) await image.decode(); } catch (_) {}
            if (image.naturalWidth > 0) finish(image);
            else retry();
          };
          const retry = () => {
            if (attempt >= maxAttempts) {
              console.error("Could not preload Hasan's updated portrait:", src);
              finish(null);
              return;
            }
            window.setTimeout(tryLoad, delays[Math.min(attempt, delays.length - 1)]);
          };
          image.onerror = retry;
          // First request uses the canonical path; later attempts bypass a possibly stale failed cache entry.
          image.src = attempt === 1 ? src : `${src}${src.includes("?") ? "&" : "?"}retry=${attempt}`;
          if (image.complete && image.naturalWidth > 0) {
            Promise.resolve(image.decode?.()).catch(() => {}).finally(() => finish(image));
          }
        };
        tryLoad();
      });
    }
    const landedPortraitPromise = preloadPortrait(landedPortraitSrc);
    let landedPortraitReady = null;

    const highlights = $("#creatorHighlights");
    if (styleImage) {
      styleImage.src = initialPortraitSrc;
      styleImage.alt = "Хасан в образе Тора без Мьёльнира";
      styleImage.classList.remove("portrait-changing", "portrait-landed");
      stylePerson?.classList.remove("mjolnir-landed");
    }
    const replayButton = $("#replayHammerFlight");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

    const HOLD_DURATION = 1350;
    let holdStarted = 0;
    let holdFrame = 0;
    let isHolding = false;
    let transitioning = false;
    let flightFrame = 0;
    let flightNode = null;
    let activePointerId = null;
    let completed = riddleState.hammerDone === true;

    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
    const easeInOut = value => value < .5 ? 4 * value * value * value : 1 - Math.pow(-2 * value + 2, 3) / 2;

    function setCharge(value) {
      const amount = clamp(value, 0, 100);
      if (fill) fill.style.width = `${amount}%`;
      arena?.style.setProperty("--charge", amount / 100);
      if (caption) caption.textContent = amount < 30
        ? "ЭНЕРГИЯ МОЛОТА · ПРОБУЖДЕНИЕ"
        : amount < 70 ? "ЭНЕРГИЯ МОЛОТА · НАРАСТАЕТ" : "ЭНЕРГИЯ МОЛОТА · НА ПРЕДЕЛЕ";
    }

    function persistHammerCompletion() {
      riddleState.hammerDone = true;
      persistState();
    }

    function setHighlightsReady() {
      if (replayButton) replayButton.hidden = false;
      if (highlights) highlights.classList.add("is-unlocked");
    }

    if (completed) {
      control.classList.add("already-completed");
      control.setAttribute("aria-label", "Мьёльнир уже поднят. Можно повторить анимацию на следующем экране.");
      setCharge(100);
      if (caption) caption.textContent = "ИСПЫТАНИЕ ПРОЙДЕНО";
      if (instruction) instruction.hidden = true;
      setHighlightsReady();
    }

    function cancelHold(reset = true) {
      if (!isHolding) return;
      const pointerId = activePointerId;
      isHolding = false;
      activePointerId = null;
      cancelAnimationFrame(holdFrame);
      control.classList.remove("charging");
      arena?.classList.remove("surging");
      try {
        if (pointerId !== null && control.hasPointerCapture?.(pointerId)) control.releasePointerCapture(pointerId);
      } catch (_) {}
      if (reset && !completed) {
        setCharge(0);
        if (caption) caption.textContent = "ЭНЕРГИЯ МОЛОТА · ОЖИДАНИЕ";
      }
    }

    function updateHold() {
      if (!isHolding || completed || transitioning) return;
      const amount = clamp(((performance.now() - holdStarted) / HOLD_DURATION) * 100, 0, 100);
      setCharge(amount);
      arena?.classList.toggle("surging", amount >= 22);
      if (amount >= 100) {
        isHolding = false;
        cancelAnimationFrame(holdFrame);
        control.classList.remove("charging");
        beginFlight({ saveProgress: true });
        return;
      }
      holdFrame = requestAnimationFrame(updateHold);
    }

    function startHold(event) {
      if (completed || transitioning || isHolding) return;
      if (event.type === "pointerdown" && event.button !== undefined && event.button !== 0) return;
      event.preventDefault();
      isHolding = true;
      activePointerId = event.pointerId ?? null;
      holdStarted = performance.now();
      control.classList.add("charging");
      try { if (event.pointerId !== undefined) control.setPointerCapture(event.pointerId); } catch (_) {}
      holdFrame = requestAnimationFrame(updateHold);
    }

    function finishHold(event, cancelled = false) {
      if (!isHolding) return;
      if (event?.pointerId !== undefined && activePointerId !== null && event.pointerId !== activePointerId) return;
      const elapsed = performance.now() - holdStarted;
      cancelHold(false);
      if (!cancelled && elapsed >= HOLD_DURATION && !completed) beginFlight({ saveProgress: true });
      else if (!completed) {
        setCharge(0);
        if (caption) caption.textContent = "ЭНЕРГИЯ МОЛОТА · ОЖИДАНИЕ";
      }
    }

    function getStickyHeaderHeight() {
      const header = $(".site-header, header[role='banner'], header");
      if (!header) return 0;
      const style = getComputedStyle(header);
      return style.position === "sticky" || style.position === "fixed" ? header.getBoundingClientRect().height : 0;
    }

    function createFlightElement(startRect) {
      const clone = control.cloneNode(true);
      clone.removeAttribute("id");
      clone.removeAttribute("aria-label");
      clone.setAttribute("aria-hidden", "true");
      clone.className = "mjolnir-flight-clone";
      Object.assign(clone.style, {
        position: "fixed", left: `${startRect.left}px`, top: `${startRect.top}px`,
        width: `${startRect.width}px`, height: `${startRect.height}px`,
        margin: "0", padding: "0", border: "0", background: "transparent",
        display: "grid", placeItems: "center", zIndex: "99999", pointerEvents: "none",
        transform: "none", transformOrigin: "50% 85%", filter: "drop-shadow(0 18px 18px rgba(0,0,0,.48))",
        willChange: "left, top, width, height, transform, opacity"
      });
      clone.querySelector("svg")?.setAttribute("focusable", "false");
      document.body.appendChild(clone);
      return clone;
    }

    function addLandingImpact(x, y) {
      const impact = document.createElement("span");
      impact.className = "mjolnir-landing-impact";
      impact.setAttribute("aria-hidden", "true");
      Object.assign(impact.style, { position: "fixed", left: `${x}px`, top: `${y}px`, zIndex: "99998", pointerEvents: "none" });
      document.body.appendChild(impact);
      impact.addEventListener("animationend", () => impact.remove(), { once: true });
      setTimeout(() => impact.remove(), 1300);
    }

    function animateFlight() {
      return new Promise(resolve => {
        const sourceRect = control.getBoundingClientRect();
        const imageRect = styleImage?.getBoundingClientRect();
        if (!styleImage || !imageRect || !imageRect.width || !imageRect.height) {
          styleScene?.scrollIntoView({ behavior: reduced.matches ? "auto" : "smooth", block: "start" });
          setTimeout(resolve, reduced.matches ? 0 : 850);
          return;
        }

        const startScroll = window.scrollY;
        const headerHeight = getStickyHeaderHeight();
        const styleTop = styleScene.getBoundingClientRect().top + window.scrollY;
        const targetScroll = Math.max(0, styleTop - headerHeight - 8);
        const targetDocX = imageRect.left + window.scrollX + imageRect.width * .515;
        const targetDocY = imageRect.top + window.scrollY + imageRect.height * .485;
        const endWidth = clamp(imageRect.width * .19, 46, 104);
        const endHeight = endWidth * 1.5;
        const endX = targetDocX - endWidth / 2;
        const endY = targetDocY - endHeight / 2;
        const startX = sourceRect.left;
        const startY = sourceRect.top;
        const startW = sourceRect.width;
        const startH = sourceRect.height;
        const startTime = performance.now();
        const duration = reduced.matches ? 1 : 1450;
        flightNode = createFlightElement(sourceRect);
        control.style.visibility = "hidden";
        document.body.classList.add("mjolnir-flight-running");
        document.documentElement.classList.add("mjolnir-flight-running");

        if (reduced.matches) {
          window.scrollTo(0, targetScroll);
          Object.assign(flightNode.style, { left: `${endX}px`, top: `${endY}px`, width: `${endWidth}px`, height: `${endHeight}px`, transform: "rotate(42deg)" });
          finishFlight(targetDocX, targetDocY - targetScroll);
          resolve();
          return;
        }

        const tick = now => {
          const progress = clamp((now - startTime) / duration, 0, 1);
          const eased = easeInOut(progress);
          const scrollY = startScroll + (targetScroll - startScroll) * eased;
          window.scrollTo(0, scrollY);
          const viewportTargetY = targetDocY - scrollY;
          const x = startX + (endX - startX) * eased;
          const y = startY + (viewportTargetY - startY) * eased;
          const w = startW + (endWidth - startW) * eased;
          const h = startH + (endHeight - startH) * eased;
          flightNode.style.left = `${x}px`;
          flightNode.style.top = `${y}px`;
          flightNode.style.width = `${w}px`;
          flightNode.style.height = `${h}px`;
          // A small final turn makes the hammer settle naturally into Hasan's hands.
          const settlingTurn = progress > .78 ? 8 * Math.sin(((progress - .78) / .22) * Math.PI / 2) : 0;
          flightNode.style.transform = `rotate(${42 * eased + settlingTurn}deg)`;
          if (progress < 1) flightFrame = requestAnimationFrame(tick);
          else {
            // Hold the landing beat briefly before changing the portrait.
            window.setTimeout(() => {
              finishFlight(targetDocX, targetDocY - targetScroll);
              resolve();
            }, 260);
          }
        };
        flightFrame = requestAnimationFrame(tick);
      });
    }

    function finishFlight(x, y) {
      cancelAnimationFrame(flightFrame);
      flightNode?.remove();
      flightNode = null;
      control.style.visibility = "";
      document.body.classList.remove("mjolnir-flight-running");
      document.documentElement.classList.remove("mjolnir-flight-running");
      control.classList.add("already-completed");
      arena?.classList.add("released");
      if (caption) caption.textContent = "МЬЁЛЬНИР ПРИЗЕМЛИЛСЯ";
      if (stylePerson) {
        stylePerson.classList.add("mjolnir-landed");
        if (styleImage && landedPortraitReady) {
          // The landed portrait has already loaded and decoded before the flight starts.
          // Swap only after readiness, so the old portrait never flashes gray or blank.
          styleImage.src = landedPortraitReady.currentSrc || landedPortraitReady.src;
          styleImage.alt = "Хасан в образе Тора с Мьёльниром";
          styleImage.classList.remove("portrait-changing");
          styleImage.classList.add("portrait-landed");
        }
        const spark = document.createElement("span");
        spark.className = "mjolnir-hand-spark";
        spark.setAttribute("aria-hidden", "true");
        stylePerson.appendChild(spark);
        spark.addEventListener("animationend", () => spark.remove(), { once: true });
        setTimeout(() => spark.remove(), 1500);
      }
      addLandingImpact(x, y);
      setHighlightsReady();
      transitioning = false;
    }

    async function beginFlight({ saveProgress = false } = {}) {
      if (transitioning) return;
      transitioning = true;
      if (caption) caption.textContent = "ПОРТРЕТ ГОТОВИТСЯ К ПОЯВЛЕНИЮ";
      // Do not launch the hammer until the final image is actually available and decoded.
      // This makes the portrait swap part of the guaranteed landing sequence, not a background request.
      landedPortraitReady = await landedPortraitPromise;
      if (!landedPortraitReady || !landedPortraitReady.naturalWidth) {
        transitioning = false;
        if (caption) caption.textContent = "НЕ УДАЛОСЬ ЗАГРУЗИТЬ ПОРТРЕТ · ПОПРОБУЙ ЕЩЁ РАЗ";
        toast("Фото пока не загрузилось. Проверь подключение и попробуй ещё раз ❤️");
        return;
      }
      completed = true;
      if (saveProgress) persistHammerCompletion();
      if (instruction) instruction.hidden = true;
      if (styleImage && styleImage.getAttribute("src") !== initialPortraitSrc) {
        styleImage.src = initialPortraitSrc;
        styleImage.alt = "Хасан в образе Тора без Мьёльнира";
        styleImage.classList.remove("portrait-changing", "portrait-landed");
      }
      stylePerson?.classList.remove("mjolnir-landed");
      setCharge(100);
      control.classList.add("lifted");
      arena?.classList.add("released");
      if (caption) caption.textContent = "ЭНЕРГИЯ МОЛОТА · ВЫСВОБОЖДЕНА";
      await new Promise(resolve => setTimeout(resolve, reduced.matches ? 0 : 180));
      await animateFlight();
    }

    control.addEventListener("pointerdown", startHold);
    control.addEventListener("pointerup", event => finishHold(event, false));
    control.addEventListener("pointercancel", event => finishHold(event, true));
    control.addEventListener("lostpointercapture", event => finishHold(event, true));
    control.addEventListener("contextmenu", event => event.preventDefault());
    control.addEventListener("dragstart", event => event.preventDefault());
    control.addEventListener("keydown", event => {
      if ((event.key === " " || event.key === "Enter") && !event.repeat) startHold({ ...event, type: "keyboard", preventDefault: () => event.preventDefault() });
    });
    control.addEventListener("keyup", event => {
      if (event.key === " " || event.key === "Enter") finishHold(null, false);
    });
    control.addEventListener("blur", () => finishHold(null, true));
    window.addEventListener("blur", () => finishHold(null, true));
    document.addEventListener("visibilitychange", () => { if (document.hidden) finishHold(null, true); });
    window.addEventListener("pagehide", () => finishHold(null, true));

    replayButton?.addEventListener("click", async () => {
      if (transitioning) return;
      const hammerTop = $("#hammer").getBoundingClientRect().top + window.scrollY;
      window.scrollTo({ top: Math.max(0, hammerTop - getStickyHeaderHeight()), behavior: reduced.matches ? "auto" : "smooth" });
      await new Promise(resolve => setTimeout(resolve, reduced.matches ? 0 : 850));
      arena?.classList.remove("released", "surging");
      control.classList.remove("lifted");
      if (styleImage) {
        styleImage.src = initialPortraitSrc;
        styleImage.alt = "Хасан в образе Тора без Мьёльнира";
        styleImage.classList.remove("portrait-changing", "portrait-landed");
      }
      stylePerson?.classList.remove("mjolnir-landed");
      await beginFlight({ saveProgress: false });
    });
  })();

  // МОДАЛЬНЫЕ ОКНА И ДЕЙСТВИЯ

  document.addEventListener("click", event => {
    const sensesScroll = event.target.closest("[data-scroll-senses]");
    if (sensesScroll) {
      document.getElementById(sensesScroll.dataset.scrollSenses)?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "start"
      });
    }

    const stat = event.target.closest("[data-stat]");

    if (stat) {
      const item = C.stats[Number(stat.dataset.stat)];

      if (item) {
        openModal(
          "ХАРАКТЕРИСТИКА ПЕРСОНАЖА",
          item.name,
          `<p>${item.note}</p><p class="modal-note">ОЦЕНКА: ${item.value} / 100</p>`
        );
      }
    }

    const memory = event.target.closest("[data-memory-title]");

    if (memory) {
      openModal(
        "МАЛЕНЬКОЕ ВОСПОМИНАНИЕ",
        memory.dataset.memoryTitle,
        `<p>${memory.dataset.memoryText}</p>`
      );
    }

    const photo = event.target.closest("[data-memory]");

    if (photo) {
      const [chapter, index] = photo.dataset.memory.split("-");
      const item = C.senses.find(s => s.id === chapter)?.memories[Number(index)];

      if (item) {
        openModal(
          "МОМЕНТ, КОТОРЫЙ ХОЧЕТСЯ СОХРАНИТЬ",
          item.title,
          `<p>${item.text}</p>`
        );
      }
    }

    const difference = event.target.closest("[data-difference]");
    if (difference) {
      const game = difference.closest("[data-spot-game]");
      if (game && !difference.classList.contains("is-found")) {
        difference.classList.add("is-found");
        difference.disabled = true;
        const differenceNumber = Number(difference.dataset.difference);
        if ([1, 2, 3].includes(differenceNumber) && !riddleState.sightFound.includes(differenceNumber)) {
          riddleState.sightFound.push(differenceNumber);
          riddleState.sightFound.sort((a, b) => a - b);
          persistState();
        }
        const found = riddleState.sightFound.length;
        const count = game.querySelector("[data-spot-count]");
        const feedback = game.querySelector("[data-spot-feedback]");
        if (count) count.textContent = `${found}/3`;
        if (feedback) feedback.textContent = found === 3 ? "Все три отличия найдены!" : "Есть! Продолжай искать.";
        if (found === 3 && !riddleState.solved.includes("sight")) solveRiddle("sight");
      }
    }

    if (event.type === "keydown" && event.key === "Enter" && event.target.matches("[data-riddle-answer]")) {
      event.preventDefault();
      checkTextAnswer(event.target.dataset.riddleAnswer);
      return;
    }

    const riddleCheck = event.target.closest("[data-riddle-check]");

    if (riddleCheck) {
      checkTextAnswer(riddleCheck.dataset.riddleCheck);
    }

    const hint = event.target.closest("[data-hint]");

    if (hint) {
      const id = hint.dataset.hint;
      const feedback = $(`#feedback-${id}`);

      if (feedback) {
        feedback.textContent = RIDDLES[id].hint;
        feedback.className = "riddle-feedback is-hint";
      }
    }

    const scentNote = event.target.closest("[data-scent-note]");

    if (scentNote) {
      const sequence = scentSequences.get("scent") || [];

      if (sequence.length >= 3) return;

      const value = scentNote.dataset.scentNote;
      sequence.push(value);
      scentSequences.set("scent", sequence);

      scentNote.classList.add("selected");
      scentNote.disabled = true;

      const labels = {
        citrus: "ЦИТРУС",
        floral: "ЦВЕТЫ",
        wood: "ДРЕВЕСИНА"
      };

      const selected = $("#scentSelected");

      if (selected) {
        selected.textContent = `ВЫБРАНО: ${sequence.map(item => labels[item]).join(" → ")}`;
      }
    }

    if (event.target.closest("[data-scent-check]")) {
      checkScentSequence();
    }

    if (event.target.closest("[data-scent-reset]")) {
      scentSequences.set("scent", []);

      $$("[data-scent-note]").forEach(button => {
        button.disabled = false;
        button.classList.remove("selected");
      });

      const selected = $("#scentSelected");
      if (selected) selected.textContent = "ВЫБРАНО: —";

      const feedback = $("#feedback-scent");
      if (feedback) {
        feedback.textContent = "";
        feedback.className = "riddle-feedback";
      }
    }

    if (event.target.closest("#checkCipher")) {
      checkCipher();
    }

    if (event.target.closest("#finalAccess")) {
      if (riddleState.solved.length === 5) {
        renderCipher();
        $("#riddleCipher")?.scrollIntoView({
          behavior: "smooth",
          block: "center"
        });
      }
    }

    if (event.target.closest("[data-close]")) {
      closeModal();
    }

    if (event.target.closest("#openFinal")) {
      $("#finalEnvelope")?.classList.toggle("opened");
    }
  });

  // ВВОД БУКВ В ШИФРЕ

  document.addEventListener("keydown", event => {
    if (event.key !== "Enter" || !event.target.matches("[data-riddle-answer]")) return;
    event.preventDefault();
    checkTextAnswer(event.target.dataset.riddleAnswer);
  });

  document.addEventListener("input", event => {
    const input = event.target.closest("[data-cipher-index]");
    if (!input) return;

    input.value = input.value
      .replace(/[^а-яА-ЯёЁ]/g, "")
      .slice(0, 1)
      .toLocaleUpperCase("ru-RU");

    const index = Number(input.dataset.cipherIndex);

    if (input.value && index < 4) {
      $(`[data-cipher-index="${index + 1}"]`)?.focus();
    }
  });

  document.addEventListener("keydown", event => {
    const input = event.target.closest("[data-cipher-index]");
    if (!input) return;

    const index = Number(input.dataset.cipherIndex);

    if (event.key === "Backspace" && !input.value && index > 0) {
      $(`[data-cipher-index="${index - 1}"]`)?.focus();
    }

    if (event.key === "Enter") {
      checkCipher();
    }
  });

  document.addEventListener("paste", event => {
    const input = event.target.closest("[data-cipher-index]");
    if (!input) return;

    const pasted = event.clipboardData?.getData("text") || "";
    const letters = pasted
      .toLocaleUpperCase("ru-RU")
      .replace(/[^А-ЯЁ]/g, "")
      .slice(0, 5);

    if (letters.length > 1) {
      event.preventDefault();

      $$(".cipher-input").forEach((field, index) => {
        field.value = letters[index] || "";
      });

      $$(".cipher-input").at(-1)?.focus();
    }
  });

  $("#detailModal")?.addEventListener("click", event => {
    if (event.target.classList.contains("modal-backdrop")) {
      closeModal();
    }
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") closeModal();
  });

  // ЗАГРУЗКА ФАЙЛОВ

  document.addEventListener("change", event => {
    const input = event.target.closest("[data-upload]");
    if (input) handleUpload(input);
  });

  // ЛИЧНОЕ ПИСЬМО: текст редактируется в content.js, случайное письмо не подставляется.
  function renderPersonalLetter() {
    const letter = C.personalLetter || {};
    const salutation = $("#personalLetterSalutation");
    const body = $("#personalLetterBody");
    const signature = $("#personalLetterSignature");

    if (salutation) salutation.textContent = letter.salutation || "";
    if (signature) signature.textContent = letter.signature || "";

    if (body) {
      const paragraphs = String(letter.body || "")
        .split(/\n\s*\n/)
        .map(value => value.trim())
        .filter(Boolean);

      body.innerHTML = paragraphs.length
        ? paragraphs.map(value => `<p>${escapeHTML(value).replace(/\n/g, "<br>")}</p>`).join("")
        : "";
    }
  }

  // Галерея реальных фотографий из массива galleryPhotos в content.js.
  function renderMemoryGallery() {
    const grid = $("#memoryGalleryGrid");
    if (!grid) return;

    const photos = Array.isArray(C.galleryPhotos) ? C.galleryPhotos : [];
    const available = photos.filter(item => item && item.src);

    grid.innerHTML = available.map((item, index) => `
      <figure class="memory-gallery-item gallery-shape-${(index % 6) + 1}">
        <img src="${escapeHTML(item.src)}" alt="${escapeHTML(item.alt || `Наш момент ${index + 1}`)}" loading="lazy" decoding="async">
      </figure>
    `).join("");

    grid.querySelectorAll("img").forEach(img => {
      img.addEventListener("error", () => {
        img.closest(".memory-gallery-item")?.remove();
      }, { once: true });
    });
  }

  // НАЧАЛЬНАЯ ОТРИСОВКА

  if (!IS_CHAPTER_TWO) {
    renderStats();
    renderQualities();
    applyFixedPhotos();
  } else {
    renderSenses();
    renderPersonalLetter();
    renderMemoryGallery();
    updateProgress();
    restoreRiddleState();
  }
})();
