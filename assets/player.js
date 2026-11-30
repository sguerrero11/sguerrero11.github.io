/**
 * Site-wide sticky music bar for sguerrero11.github.io
 * Persists last track across navigations (incl. bfcache) via sessionStorage.
 */
(function () {
  "use strict";

  var STORAGE_KEY = "viagens-player-v1";
  var TRACKS = {
    home: {
      id: "home",
      src: "/assets/espera.mp3",
      title: "Espera · Bossa",
      loop: true
    },
    norte: {
      id: "norte",
      src: "/norte/carnaval.mp3",
      title: "Carnaval · Norte",
      loop: true
    },
    floripa: {
      id: "floripa",
      src: "/floripa/musica.mp3",
      title: "Floripa · Sul",
      loop: true
    },
    lele: {
      id: "lele",
      src: "/magalenha.mp3",
      title: "Lelê",
      loop: false
    }
  };
  var DEFAULT_TRACK_ID = "norte";
  var HOME_TRACK_ID = "home";

  var state = {
    id: null,
    src: null,
    title: "",
    t: 0,
    wantPlaying: false
  };

  var audio = null;
  var bar = null;
  var titleEl = null;
  var btnEl = null;
  var progEl = null;
  var syncingLocal = false;
  var persistTimer = null;
  var hadStoredState = false;
  var unmuteOnGestureBound = false;
  var unlockPlayOnGestureBound = false;
  /** Explicit user pause of home elevator this session — not leave-home stop */
  var homePausedByUser = false;
  /** Suppress pause-handler clearing wantPlaying during muted autoplay recovery */
  var autoplayRecovering = false;
  var homeAutoplayReadyBound = false;

  function isHomePath() {
    var p = location.pathname || "/";
    return p === "/" || p === "/index.html";
  }

  function defaultTrackId() {
    return isHomePath() ? HOME_TRACK_ID : DEFAULT_TRACK_ID;
  }

  function loadState() {
    try {
      var raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return;
      hadStoredState = true;
      if (parsed.id && TRACKS[parsed.id]) {
        state.id = parsed.id;
        state.src = TRACKS[parsed.id].src;
        state.title = TRACKS[parsed.id].title;
      } else if (parsed.src && parsed.title) {
        state.id = parsed.id || null;
        state.src = parsed.src;
        state.title = parsed.title;
      }
      state.t = typeof parsed.t === "number" && parsed.t >= 0 ? parsed.t : 0;
      state.wantPlaying = !!parsed.wantPlaying;
      homePausedByUser = !!parsed.homePausedByUser;
    } catch (e) {
      /* ignore corrupt storage */
    }
  }

  function saveState() {
    try {
      sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          id: state.id,
          src: state.src,
          title: state.title,
          t: state.t,
          wantPlaying: state.wantPlaying,
          homePausedByUser: homePausedByUser
        })
      );
    } catch (e) {
      /* quota / private mode */
    }
  }

  function schedulePersist() {
    if (persistTimer) clearTimeout(persistTimer);
    persistTimer = setTimeout(function () {
      persistTimer = null;
      if (audio && !audio.paused) {
        state.t = audio.currentTime || 0;
      }
      saveState();
    }, 250);
  }

  function ensureAudio() {
    if (audio) return audio;
    audio = document.createElement("audio");
    audio.setAttribute("preload", "metadata");
    audio.setAttribute("playsinline", "");
    audio.style.display = "none";
    document.body.appendChild(audio);

    audio.addEventListener("timeupdate", function () {
      state.t = audio.currentTime || 0;
      updateProgress();
      schedulePersist();
    });
    audio.addEventListener("play", function () {
      state.wantPlaying = true;
      updateUI();
      notifyLocals();
      saveState();
    });
    audio.addEventListener("pause", function () {
      /* pagehide / autoplay-recovery paths keep wantPlaying armed */
      if (!document.hidden && !autoplayRecovering) {
        state.wantPlaying = false;
      }
      state.t = audio.currentTime || 0;
      updateUI();
      notifyLocals();
      saveState();
    });
    audio.addEventListener("ended", function () {
      if (!audio.loop) {
        state.wantPlaying = false;
        state.t = 0;
        updateUI();
        notifyLocals();
        saveState();
      }
    });
    return audio;
  }

  function applyTrack(track) {
    ensureAudio();
    var same =
      state.src === track.src &&
      audio.src &&
      (audio.getAttribute("src") === track.src ||
        audio.src.indexOf(track.src) !== -1);
    state.id = track.id;
    state.src = track.src;
    state.title = track.title;
    if (!same) {
      audio.src = track.src;
      audio.loop = !!track.loop;
    } else {
      audio.loop = !!track.loop;
    }
    if (titleEl) titleEl.textContent = track.title;
  }

  function seekIfNeeded(t) {
    if (!audio || typeof t !== "number" || t <= 0) return;
    var apply = function () {
      try {
        if (Math.abs((audio.currentTime || 0) - t) > 0.35) {
          audio.currentTime = t;
        }
      } catch (e) {
        /* not seekable yet */
      }
    };
    if (audio.readyState >= 1) apply();
    else audio.addEventListener("loadedmetadata", apply, { once: true });
  }

  function playTrack(trackId, opts) {
    opts = opts || {};
    var track = TRACKS[trackId];
    if (!track) return Promise.reject(new Error("unknown track: " + trackId));
    applyTrack(track);
    if (typeof opts.t === "number") {
      state.t = opts.t;
      seekIfNeeded(opts.t);
    }
    state.wantPlaying = true;
    if (trackId === HOME_TRACK_ID) {
      homePausedByUser = false;
    }
    saveState();
    updateUI();
    return playAudible({ allowMutedFallback: false });
  }

  function pause() {
    if (!audio) return;
    state.t = audio.currentTime || 0;
    state.wantPlaying = false;
    if (isHomePath() && state.id === HOME_TRACK_ID) {
      homePausedByUser = true;
    }
    audio.pause();
    saveState();
    updateUI();
    notifyLocals();
  }

  function removeGestureListeners(handler) {
    document.removeEventListener("pointerdown", handler, true);
    document.removeEventListener("keydown", handler, true);
    document.removeEventListener("touchstart", handler, true);
  }

  function addGestureListeners(handler) {
    document.addEventListener("pointerdown", handler, true);
    document.addEventListener("keydown", handler, true);
    document.addEventListener("touchstart", handler, true);
  }

  function bindUnmuteOnGesture() {
    if (unmuteOnGestureBound || !audio) return;
    unmuteOnGestureBound = true;
    var unmute = function () {
      if (!audio) return;
      try {
        audio.muted = false;
      } catch (e) {
        /* ignore */
      }
      removeGestureListeners(unmute);
      unmuteOnGestureBound = false;
      updateUI();
    };
    addGestureListeners(unmute);
  }

  function bindUnlockPlayOnGesture() {
    if (unlockPlayOnGestureBound || !audio) return;
    unlockPlayOnGestureBound = true;
    var unlock = function () {
      if (!audio) return;
      removeGestureListeners(unlock);
      unlockPlayOnGestureBound = false;
      if (!state.wantPlaying) {
        updateUI();
        return;
      }
      audio.muted = false;
      var p = audio.play();
      if (p && typeof p.then === "function") {
        p.then(function () {
          try {
            audio.muted = false;
          } catch (e) {
            /* ignore */
          }
          updateUI();
          notifyLocals();
          saveState();
        }).catch(function () {
          /* still blocked — re-arm once */
          unlockPlayOnGestureBound = false;
          bindUnlockPlayOnGesture();
        });
      }
    };
    addGestureListeners(unlock);
  }

  function afterMutedAutoplaySuccess() {
    state.wantPlaying = true;
    /* Stay in recovering until unmute settle finishes (policy may pause briefly) */
    autoplayRecovering = true;
    updateUI();
    notifyLocals();
    saveState();
    /* Brief muted settle, then audible unmute; remute if policy pauses */
    window.setTimeout(function () {
      if (!audio || audio.paused || !state.wantPlaying) {
        autoplayRecovering = false;
        return;
      }
      try {
        audio.muted = false;
      } catch (e) {
        /* ignore */
      }
      window.setTimeout(function () {
        if (!audio || !state.wantPlaying) {
          autoplayRecovering = false;
          return;
        }
        if (audio.paused) {
          /* Unmute tripped autoplay policy — keep playing muted + gesture unmute */
          audio.muted = true;
          var remutePlay = audio.play();
          var done = function () {
            autoplayRecovering = false;
            bindUnmuteOnGesture();
            updateUI();
            notifyLocals();
            saveState();
          };
          if (remutePlay && typeof remutePlay.then === "function") {
            remutePlay.then(done).catch(function () {
              autoplayRecovering = false;
              bindUnlockPlayOnGesture();
              updateUI();
              notifyLocals();
              saveState();
            });
          } else {
            done();
          }
          return;
        }
        autoplayRecovering = false;
        bindUnmuteOnGesture();
        updateUI();
        notifyLocals();
        saveState();
      }, 80);
    }, 120);
  }

  /**
   * Muted-first autoplay with canplay/loadeddata retries.
   * Never leaves wantPlaying=true + paused with muted forced false after a race.
   */
  function playMutedFirstWithRetry(opts) {
    opts = opts || {};
    ensureAudio();
    var maxAttempts = typeof opts.maxAttempts === "number" ? opts.maxAttempts : 8;
    var attempt = 0;
    autoplayRecovering = true;
    state.wantPlaying = true;
    try {
      audio.preload = "auto";
      if (audio.readyState < 2 && typeof audio.load === "function") {
        audio.load();
      }
    } catch (e) {
      /* ignore */
    }

    function finishBlocked() {
      /* Keep muted + wantPlaying; gesture unlock is backup — do not unmute-failed */
      try {
        if (audio) audio.muted = true;
      } catch (e) {
        /* ignore */
      }
      autoplayRecovering = false;
      bindUnlockPlayOnGesture();
      updateUI();
      notifyLocals();
      saveState();
    }

    function armReadyRetry() {
      if (homeAutoplayReadyBound || !audio) return;
      homeAutoplayReadyBound = true;
      var onReady = function () {
        homeAutoplayReadyBound = false;
        audio.removeEventListener("canplay", onReady);
        audio.removeEventListener("loadeddata", onReady);
        if (state.wantPlaying && audio.paused && !homePausedByUser) {
          tryPlay();
        }
      };
      audio.addEventListener("canplay", onReady);
      audio.addEventListener("loadeddata", onReady);
    }

    function tryPlay() {
      if (!audio || !state.wantPlaying || homePausedByUser) {
        autoplayRecovering = false;
        return Promise.resolve();
      }
      if (!audio.paused) {
        afterMutedAutoplaySuccess();
        return Promise.resolve();
      }
      attempt += 1;
      audio.muted = true;
      var p = audio.play();
      if (!p || typeof p.then !== "function") {
        if (!audio.paused) {
          afterMutedAutoplaySuccess();
        } else if (attempt < maxAttempts) {
          armReadyRetry();
        } else {
          finishBlocked();
        }
        return Promise.resolve();
      }
      return p
        .then(function () {
          afterMutedAutoplaySuccess();
        })
        .catch(function () {
          /* Race before ready: keep muted + wantPlaying; retry on media events */
          try {
            audio.muted = true;
          } catch (e) {
            /* ignore */
          }
          state.wantPlaying = true;
          if (attempt < maxAttempts) {
            armReadyRetry();
            window.setTimeout(function () {
              if (state.wantPlaying && audio && audio.paused && !homePausedByUser) {
                tryPlay();
              }
            }, 150 * Math.min(attempt, 4));
          } else {
            finishBlocked();
          }
        });
    }

    if (audio.readyState < 2) {
      armReadyRetry();
    }
    return tryPlay();
  }

  function playAudible(opts) {
    opts = opts || {};
    ensureAudio();
    var preferMutedFirst = !!opts.preferMutedFirst;

    if (preferMutedFirst && opts.allowMutedFallback) {
      return playMutedFirstWithRetry({ maxAttempts: 8 });
    }

    audio.muted = false;
    var p = audio.play();
    if (p && typeof p.then === "function") {
      return p
        .then(function () {
          updateUI();
          notifyLocals();
        })
        .catch(function () {
          if (!opts.allowMutedFallback) {
            /* keepWantOnBlock: cross-page resume — leave sticky bar armed */
            if (!opts.keepWantOnBlock) {
              state.wantPlaying = false;
            } else {
              state.wantPlaying = true;
              bindUnlockPlayOnGesture();
            }
            updateUI();
            notifyLocals();
            saveState();
            return;
          }
          /* Autoplay policy: muted start with retries, then unmute (or gesture) */
          return playMutedFirstWithRetry({ maxAttempts: 8 });
        });
    }
    return Promise.resolve();
  }

  function toggle() {
    ensureAudio();
    if (!state.src && state.id && TRACKS[state.id]) {
      applyTrack(TRACKS[state.id]);
    }
    if (!state.src) {
      return playTrack(defaultTrackId());
    }
    if (audio.paused) {
      seekIfNeeded(state.t);
      state.wantPlaying = true;
      saveState();
      return playAudible({ allowMutedFallback: false });
    }
    pause();
    return Promise.resolve();
  }

  function isPlaying() {
    return !!(audio && !audio.paused);
  }

  function updateProgress() {
    if (!progEl || !audio || !audio.duration || !isFinite(audio.duration)) {
      if (progEl) progEl.style.width = "0%";
      return;
    }
    var pct = Math.min(100, Math.max(0, (audio.currentTime / audio.duration) * 100));
    progEl.style.width = pct + "%";
  }

  function updateUI() {
    if (!bar) return;
    var hasTrack = !!(state.title || state.src);
    bar.classList.toggle("is-empty", !hasTrack);
    bar.classList.toggle("is-playing", isPlaying());
    if (titleEl) {
      titleEl.textContent = hasTrack ? state.title : "Música";
    }
    if (btnEl) {
      var playing = isPlaying();
      btnEl.textContent = playing ? "Pausar" : "Tocar";
      btnEl.setAttribute(
        "aria-label",
        playing ? "Pausar música" : "Tocar música"
      );
    }
    updateProgress();
    measureOffset();
  }

  function notifyLocals() {
    if (syncingLocal) return;
    syncingLocal = true;
    try {
      document.querySelectorAll("[data-viagens-play]").forEach(function (el) {
        var id = el.getAttribute("data-viagens-play");
        var playing = isPlaying() && state.id === id;
        el.textContent = playing ? "Pausar" : "Tocar";
        el.setAttribute(
          "aria-pressed",
          playing ? "true" : "false"
        );
      });
    } finally {
      syncingLocal = false;
    }
  }

  function measureOffset() {
    if (!bar) return;
    var h = Math.ceil(bar.getBoundingClientRect().height);
    document.documentElement.style.setProperty(
      "--viagens-player-offset",
      h + "px"
    );
  }

  function freezeForNav(opts) {
    opts = opts || {};
    if (!audio) {
      saveState();
      return;
    }
    var wasPlaying = !audio.paused;
    state.t = audio.currentTime || state.t || 0;
    if (wasPlaying) {
      /* Leaving homepage elevator music: stop and do not resume on trip pages */
      if (opts.stopHomeElevator && state.id === HOME_TRACK_ID) {
        state.wantPlaying = false;
        /* Not an explicit user pause — fresh `/` visits may autoplay again */
        homePausedByUser = false;
      } else {
        state.wantPlaying = true;
      }
      audio.pause();
    } else if (opts.stopHomeElevator && state.id === HOME_TRACK_ID) {
      state.wantPlaying = false;
      homePausedByUser = false;
    }
    saveState();
  }

  function tryResume() {
    /* Never auto-start homepage elevator music off `/` */
    if (state.id === HOME_TRACK_ID && !isHomePath()) {
      state.wantPlaying = false;
      if (audio && !audio.paused) {
        try {
          audio.pause();
        } catch (e) {
          /* ignore */
        }
      }
      updateUI();
      notifyLocals();
      saveState();
      return;
    }
    if (!state.wantPlaying || !state.src) {
      updateUI();
      notifyLocals();
      return;
    }
    var track =
      (state.id && TRACKS[state.id]) ||
      Object.keys(TRACKS)
        .map(function (k) {
          return TRACKS[k];
        })
        .find(function (t) {
          return t.src === state.src;
        });
    if (track) applyTrack(track);
    else {
      ensureAudio();
      audio.src = state.src;
      if (titleEl) titleEl.textContent = state.title || "Música";
    }
    seekIfNeeded(state.t);
    playAudible({ allowMutedFallback: false, keepWantOnBlock: true });
  }

  function tryHomeAutoplay() {
    if (!isHomePath()) return;
    /* Resume a non-home track the user already wanted */
    if (state.wantPlaying && state.id && state.id !== HOME_TRACK_ID) {
      return;
    }
    /* Only skip when the user explicitly paused home this session */
    if (homePausedByUser && state.id === HOME_TRACK_ID) {
      updateUI();
      notifyLocals();
      return;
    }
    var home = TRACKS[HOME_TRACK_ID];
    if (!home) return;
    applyTrack(home);
    if (!(hadStoredState && state.id === HOME_TRACK_ID && state.t > 0)) {
      state.t = 0;
    }
    seekIfNeeded(state.t);
    homePausedByUser = false;
    state.wantPlaying = true;
    saveState();
    updateUI();
    notifyLocals();
    /* Muted-first + canplay retries: Chrome allows muted autoplay; then unmute */
    playMutedFirstWithRetry({ maxAttempts: 8 });
  }

  function injectBar() {
    if (document.getElementById("viagens-player-bar")) return;

    var style = document.createElement("style");
    style.id = "viagens-player-style";
    style.textContent =
      ":root{--viagens-player-offset:0px}" +
      "html.viagens-player-on{scroll-padding-top:calc(var(--viagens-player-offset) + 16px)}" +
      "html.viagens-player-on body{padding-top:var(--viagens-player-offset)!important}" +
      "html.viagens-player-on .topbar{top:var(--viagens-player-offset)!important}" +
      "#viagens-player-bar{" +
      "position:fixed;top:0;left:0;right:0;z-index:10000;" +
      "display:flex;align-items:center;gap:10px;" +
      "padding:8px 14px calc(8px);padding-top:calc(8px + env(safe-area-inset-top,0px));" +
      "background:rgba(6,18,22,.92);color:#e8f6f2;" +
      "backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);" +
      "border-bottom:1px solid rgba(158,240,216,.18);" +
      "font:600 13px/1.2 system-ui,-apple-system,sans-serif;" +
      "box-shadow:0 8px 28px rgba(0,0,0,.28)" +
      "}" +
      "#viagens-player-bar.is-empty #viagens-player-title{opacity:.55}" +
      "#viagens-player-mark{" +
      "flex:0 0 auto;width:28px;height:28px;border-radius:9px;" +
      "display:grid;place-items:center;font-size:13px;" +
      "background:linear-gradient(145deg,#1ec8b0,#0a7f72);color:#04151a" +
      "}" +
      "#viagens-player-bar.is-playing #viagens-player-mark{" +
      "animation:viagens-pulse 1.4s ease-in-out infinite" +
      "}" +
      "@keyframes viagens-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.06)}}" +
      "#viagens-player-meta{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}" +
      "#viagens-player-title{" +
      "white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" +
      "letter-spacing:.02em" +
      "}" +
      "#viagens-player-track{" +
      "height:3px;border-radius:999px;background:rgba(231,246,242,.12);overflow:hidden" +
      "}" +
      "#viagens-player-progress{" +
      "display:block;height:100%;width:0%;" +
      "background:linear-gradient(90deg,#9ef0d8,#1ec8b0,#ff7a45);" +
      "transition:width .2s linear" +
      "}" +
      "#viagens-player-btn{" +
      "flex:0 0 auto;cursor:pointer;" +
      "padding:8px 14px;border-radius:999px;" +
      "border:1px solid rgba(158,240,216,.35);" +
      "background:rgba(158,240,216,.12);color:#9ef0d8;" +
      "font:700 12px/1 system-ui,-apple-system,sans-serif;" +
      "letter-spacing:.08em;text-transform:uppercase" +
      "}" +
      "#viagens-player-btn:hover{background:rgba(158,240,216,.22)}" +
      "#viagens-player-btn:focus-visible{outline:2px solid #9ef0d8;outline-offset:2px}" +
      "@media(prefers-reduced-motion:reduce){" +
      "#viagens-player-bar.is-playing #viagens-player-mark{animation:none}" +
      "#viagens-player-progress{transition:none}" +
      "}" +
      "@media print{#viagens-player-bar{display:none!important}" +
      "html.viagens-player-on body{padding-top:0!important}" +
      "html.viagens-player-on .topbar{top:0!important}}";
    document.head.appendChild(style);

    bar = document.createElement("div");
    bar.id = "viagens-player-bar";
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "Controle de música");
    bar.innerHTML =
      '<span id="viagens-player-mark" aria-hidden="true">♪</span>' +
      '<div id="viagens-player-meta">' +
      '<div id="viagens-player-title">Música</div>' +
      '<div id="viagens-player-track" aria-hidden="true">' +
      '<span id="viagens-player-progress"></span>' +
      "</div></div>" +
      '<button type="button" id="viagens-player-btn">Tocar</button>';

    document.body.prepend(bar);
    document.documentElement.classList.add("viagens-player-on");

    titleEl = document.getElementById("viagens-player-title");
    btnEl = document.getElementById("viagens-player-btn");
    progEl = document.getElementById("viagens-player-progress");

    btnEl.addEventListener("click", function () {
      toggle();
    });

    window.addEventListener("resize", measureOffset);
    measureOffset();
  }

  function wireLocalButtons() {
    document.querySelectorAll("[data-viagens-play]").forEach(function (el) {
      if (el.__viagensWired) return;
      el.__viagensWired = true;
      el.addEventListener("click", function () {
        var id = el.getAttribute("data-viagens-play");
        if (!id || !TRACKS[id]) return;
        if (isPlaying() && state.id === id) {
          pause();
        } else {
          playTrack(id, { t: state.id === id ? state.t : 0 });
        }
      });
    });
  }

  function onPageHide() {
    freezeForNav({
      stopHomeElevator: isHomePath() && state.id === HOME_TRACK_ID
    });
  }

  function onVisibility() {
    if (document.visibilityState === "hidden") {
      /* Tab blur only — keep wantPlaying so homepage elevator can resume */
      freezeForNav({ stopHomeElevator: false });
    } else if (document.visibilityState === "visible" && state.wantPlaying) {
      tryResume();
    }
  }

  function ensureDefaultTrack() {
    if (state.src || (state.id && TRACKS[state.id])) return;
    var def = TRACKS[defaultTrackId()];
    if (!def) return;
    state.id = def.id;
    state.src = def.src;
    state.title = def.title;
    state.t = 0;
    state.wantPlaying = false;
  }

  function init() {
    loadState();
    ensureDefaultTrack();
    injectBar();
    wireLocalButtons();
    updateUI();
    notifyLocals();

    window.addEventListener("pagehide", onPageHide);
    document.addEventListener("visibilitychange", onVisibility);

    /* bfcache restore only — initial load handled below (avoid double autoplay) */
    window.addEventListener("pageshow", function (ev) {
      if (!ev.persisted) return;
      loadState();
      ensureDefaultTrack();
      if (audio) {
        try {
          audio.pause();
        } catch (e) {
          /* ignore */
        }
      }
      if (
        isHomePath() &&
        !(state.wantPlaying && state.id && state.id !== HOME_TRACK_ID)
      ) {
        tryHomeAutoplay();
      } else {
        tryResume();
      }
    });

    if (isHomePath()) {
      tryHomeAutoplay();
    } else {
      tryResume();
    }
  }

  window.ViagensPlayer = {
    tracks: TRACKS,
    play: function (trackId) {
      return playTrack(trackId);
    },
    pause: pause,
    toggle: toggle,
    isPlaying: isPlaying,
    getState: function () {
      return {
        id: state.id,
        src: state.src,
        title: state.title,
        t: audio ? audio.currentTime || state.t : state.t,
        wantPlaying: state.wantPlaying,
        playing: isPlaying()
      };
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
